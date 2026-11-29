export const phases = [[1, 2, 7, 8], [0, 6], [4, 5, 10, 11], [3, 9]];
export const phaseNames = ['Norte–Sur · recto y derecha', 'Norte–Sur · izquierda', 'Este–Oeste · recto y derecha', 'Este–Oeste · izquierda'];
export const scenarioNames = {E1:'Valle', E2:'Demanda media', E3:'Hora punta', E4:'Demanda desbalanceada', E5:'Pico súbito'};
export const controllers = {dqn:'Agente DQN', fixed:'Tiempo fijo', webster:'Webster', actuated:'Actuado'};
export const centralRates = {E1:[300,300,300,300], E2:[550,550,550,550], E3:[850,850,850,850], E4:[800,375,800,375], E5:[450,450,450,450]};
export const horizon = 3600;
export const warmup = 300;
const moveShares = [0.15,0.7,0.15];
const service = [8,10,9]; // twentieths of a vehicle per second of green
const windows = {E1:[[200,400],[200,400]], E2:[[400,700],[400,700]], E3:[[700,1000],[700,1000]], E4:[[700,900],[300,450]]};

export function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDemand(scenario, seed, randomize = false, duration = horizon) {
  if (!Object.hasOwn(centralRates, scenario) || !Number.isInteger(seed) || seed < 0 || seed > 4294967295
      || !Number.isInteger(duration) || duration < 5 || duration > horizon || duration % 5 !== 0) {
    throw new RangeError('Escenario, semilla o duración inválidos.');
  }
  const random = rng(seed);
  const rates = [...centralRates[scenario]];
  if (randomize && scenario !== 'E5') {
    for (let i = 0; i < 4; i++) {
      const [min,max] = windows[scenario][i % 2];
      rates[i] = min + (max - min) * random();
    }
  }
  const arrivals = new Uint8Array(duration * 12);
  const thresholds = Array.from({length:12}, (_, i) => Math.exp(-rates[Math.floor(i/3)] * moveShares[i % 3] / 3600));
  const peak = moveShares.map(share => Math.exp(-1100 * share / 3600));
  for (let t = 0; t < duration; t++) {
    for (let i = 0; i < 12; i++) {
      let product = random(), count = 0;
      const limit = scenario === 'E5' && t >= 1800 ? peak[i % 3] : thresholds[i];
      while (product > limit) {
        product *= random();
        count++;
      }
      arrivals[t * 12 + i] = count;
    }
  }
  return {duration, rates, arrivals};
}

export class Junction {
  constructor(demand) {
    this.demand = demand;
    this.t = 0;
    this.phase = 0;
    this.green = 0;
    this.queues = Array.from({length:12}, () => []);
    this.heads = new Int32Array(12);
    this.lengths = new Int32Array(12);
    this.credit = new Int32Array(12);
    this.arrived = 0;
    this.departed = 0;
    this.outWindow = 0;
    this.inWindow = 0;
    this.totalWait = 0;
    this.queueArea = 0;
    this.maxQueue = 0;
    this.return = 0;
    this.switches = 0;
  }

  // Bit i is set when phase i may be requested.
  mask() {
    if (this.green < 10) return 1 << this.phase;
    if (this.green >= 60) return 15 ^ (1 << this.phase);
    return 15;
  }

  observation() {
    const state = new Float32Array(17);
    for (let i = 0; i < 12; i++) state[i] = Math.min(this.lengths[i] / 50, 1);
    state[12 + this.phase] = 1;
    state[16] = this.green / 60;
    return state;
  }

  step(action, onSecond) {
    if (!Number.isInteger(action) || action < 0 || action > 3 || !(this.mask() & (1 << action))) {
      throw new Error('Acción de fase inválida.');
    }
    if (this.t >= this.demand.duration) throw new Error('Episodio terminado.');
    const changing = action !== this.phase;
    if (changing) {
      this.switches++;
      this.credit.fill(0);
    }
    let area = 0;
    for (let second = 0; second < 5; second++) {
      const t = this.t;
      const window = t >= warmup;
      for (let i = 0; i < 12; i++) {
        const count = this.demand.arrivals[t * 12 + i];
        for (let n = 0; n < count; n++) this.queues[i].push(t);
        this.lengths[i] += count;
        this.arrived += count;
        if (window) this.inWindow += count;
      }
      if (!changing) {
        for (const i of phases[this.phase]) {
          if (this.lengths[i] === 0) continue;
          this.credit[i] += service[i % 3];
          if (this.credit[i] < 20) continue;
          this.credit[i] -= 20;
          const arrivalTime = this.queues[i][this.heads[i]++];
          this.lengths[i]--;
          this.departed++;
          if (window) {
            this.outWindow++;
            this.totalWait += t - arrivalTime;
          }
          if (this.lengths[i] === 0) this.credit[i] = 0;
        }
      }
      const total = this.lengths.reduce((sum, q) => sum + q, 0);
      area += total;
      if (window) {
        this.queueArea += total;
        this.maxQueue = Math.max(this.maxQueue,total);
      }
      this.t++;
      onSecond?.(this, changing ? (second < 3 ? 'Ámbar' : 'Todo rojo') : 'Verde', action, total, !changing ? this.green + second + 1 : 0);
    }
    this.phase = action;
    this.green = changing ? 0 : this.green + 5;
    const reward = -Math.min(area / 3000, 1);
    this.return += reward;
    return reward;
  }

  metrics() {
    const measured = Math.max(this.t - warmup, 0);
    return {
      meanQueue: measured ? this.queueArea / measured : null,
      meanWait: this.outWindow ? this.totalWait / this.outWindow : null,
      departuresPerHour: measured ? this.outWindow * 3600 / measured : null,
      residual: this.arrived - this.departed,
      maxQueue: this.maxQueue,
      arrived: this.arrived,
      departed: this.departed,
      switches: this.switches,
      return: this.return,
      exposure: this.inWindow ? this.queueArea / this.inWindow : null,
    };
  }
}

function websterGreens(rates) {
  const critical = phases.map(group => Math.max(...group.map(i => rates[Math.floor(i/3)] * moveShares[i%3] / (service[i%3] * 180))));
  const total = critical.reduce((sum, value) => sum + value, 0);
  const cycle = total < 1 ? 35 / (1 - total) : 180;
  return critical.map(value => Math.max(10, Math.min(60, Math.round((cycle - 20) * value / total / 5) * 5)));
}

export function baseline(name, rates) {
  if (!['fixed','webster','actuated'].includes(name)) throw new Error('Controlador inválido.');
  const greens = name === 'webster' ? websterGreens(rates) : [25,25,25,25];
  return env => {
    const {phase, green} = env;
    if (green < 10) return phase;
    const next = (phase + 1) % 4;
    if (name !== 'actuated') return green < greens[phase] ? phase : next;
    const counts = phases.map(group => group.reduce((sum,i) => sum + env.lengths[i], 0));
    if (green < 60 && counts[phase] >= 2) return phase;
    for (let offset = 1; offset < 4; offset++) {
      const candidate = (phase + offset) % 4;
      if (counts[candidate] > 0) return candidate;
    }
    return green < 60 ? phase : next;
  };
}

export function maskedBest(q, mask) {
  let best = -1;
  for (let i = 0; i < 4; i++) {
    if (mask & (1 << i) && (best === -1 || q[i] > q[best])) best = i;
  }
  return best;
}

export function runEpisode(demand, strategy, record = false) {
  const env = new Junction(demand);
  const trace = record ? [{t:0, light:'Verde', phase:0, target:0, total:0, green:0, lengths:Array(12).fill(0), departed:0, q:null}] : null;
  while (env.t < demand.duration) {
    const decision = strategy(env);
    const action = typeof decision === 'number' ? decision : decision.action;
    if (!record) {
      env.step(action);
      continue;
    }
    env.step(action, (current, light, target, total, green) => {
      trace.push({t:current.t, light, phase:current.phase, target,total,green,
        lengths:[...current.lengths], departed:current.departed, q:decision.q ?? null});
    });
  }
  const metrics = env.metrics();
  if (metrics.residual !== env.lengths.reduce((sum,q) => sum + q,0)) throw new Error('Conservación vehicular incumplida.');
  return {metrics, trace};
}
