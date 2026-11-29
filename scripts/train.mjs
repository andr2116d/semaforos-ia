import {writeFileSync, mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {generateDemand, Junction, runEpisode, rng, maskedBest} from '../web/engine.mjs';
import {shape, workspace, forward, dqnPolicy} from '../web/network.mjs';

const episodes = Number(process.argv[2] ?? 120);
const seed = Number(process.argv[3] ?? 2026);
if (!Number.isInteger(episodes) || episodes < 1 || episodes > 10000 || !Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new Error('Usa: node scripts/train.mjs [episodios] [semilla entera].');
const batch = 64, capacity = 100000;
const rand = rng(seed);
const init = () => Object.fromEntries(Object.entries(shape).map(([key,length]) => [key,new Float32Array(length)]));
const online = init(), target = init(), grad = init(), mean = init(), variance = init();
for (const [key, fanIn] of [['w1',17],['w2',64],['wa',64],['wv',64]]) {
  for (let i = 0; i < online[key].length; i++) online[key][i] = (rand()*2 - 1) / Math.sqrt(fanIn);
}
function sync() {
  for (const key of Object.keys(shape)) target[key].set(online[key]);
}
sync();
const before = new Float32Array(capacity * 17), after = new Float32Array(capacity * 17);
const actions = new Uint8Array(capacity), masks = new Uint8Array(capacity), rewards = new Float32Array(capacity);
const current = workspace(), nextOnline = workspace(), nextTarget = workspace();
const delta1 = new Float32Array(64), delta2 = new Float32Array(64);
let seen = 0, updates = 0, loss = 0;
const keys = Object.keys(shape);

function optimize() {
  for (const key of keys) grad[key].fill(0);
  let batchLoss = 0;
  for (let sample = 0; sample < batch; sample++) {
    const row = Math.floor(rand() * Math.min(seen,capacity));
    const state = before.subarray(row*17, row*17+17);
    const future = after.subarray(row*17, row*17+17);
    const chosen = actions[row];
    const nextAction = maskedBest(forward(online, future, nextOnline), masks[row]);
    const expected = rewards[row] + 0.99 * forward(target, future, nextTarget)[nextAction];
    const error = forward(online, state, current)[chosen] - expected;
    const magnitude = Math.abs(error);
    batchLoss += magnitude < 1 ? error*error/2 : magnitude - 0.5;
    const output = Math.max(-1, Math.min(1,error)) / batch;
    const {h1,h2} = current;
    grad.bv[0] += output;
    for (let i = 0; i < 64; i++) {
      grad.wv[i] += output * h2[i];
      delta2[i] = output * online.wv[i];
    }
    for (let a = 0; a < 4; a++) {
      const delta = output * (a === chosen ? 0.75 : -0.25);
      grad.ba[a] += delta;
      for (let i = 0; i < 64; i++) {
        grad.wa[a*64+i] += delta * h2[i];
        delta2[i] += delta * online.wa[a*64+i];
      }
    }
    delta1.fill(0);
    for (let j = 0; j < 64; j++) {
      if (h2[j] === 0) continue;
      const delta = delta2[j];
      grad.b2[j] += delta;
      for (let i = 0; i < 64; i++) {
        grad.w2[j*64+i] += delta * h1[i];
        delta1[i] += delta * online.w2[j*64+i];
      }
    }
    for (let j = 0; j < 64; j++) {
      if (h1[j] === 0) continue;
      const delta = delta1[j];
      grad.b1[j] += delta;
      for (let i = 0; i < 17; i++) grad.w1[j*17+i] += delta * state[i];
    }
  }
  updates++;
  const correctMean = 1 - 0.9 ** updates, correctVariance = 1 - 0.999 ** updates;
  let normSquared = 0;
  for (const key of keys) for (const value of grad[key]) normSquared += value * value;
  const scale = Math.min(1, 10 / Math.sqrt(normSquared));
  for (const k of keys) {
    const w = online[k], g = grad[k], m = mean[k], v = variance[k];
    for (let i = 0; i < w.length; i++) {
      const value = g[i] * scale;
      m[i] = 0.9*m[i] + 0.1*value;
      v[i] = 0.999*v[i] + 0.001*value*value;
      w[i] -= 0.001 * (m[i]/correctMean) / (Math.sqrt(v[i]/correctVariance) + 1e-8);
    }
  }
  if (updates % 500 === 0) sync();
  loss = batchLoss / batch;
}

const scenarios = ['E1','E2','E3','E4'];
const validationSeeds = [20000,20001,20002,20003,20004];
const history = [];
let best = Infinity;
const start = performance.now();
const modelPath = resolve(process.env.SEMAFOROS_MODEL ?? 'web/model.json');
const historyPath = resolve(process.env.SEMAFOROS_HISTORY ?? 'docs/entrenamiento.json');
for (const path of [modelPath,historyPath]) mkdirSync(dirname(path),{recursive:true});
for (let i = 0; i < episodes; i++) {
  const scenario = scenarios[Math.floor(rand() * scenarios.length)];
  const env = new Junction(generateDemand(scenario,i,true));
  const epsilon = Math.max(0.05, 1 - 0.95*i/(episodes*0.8));
  while (env.t < env.demand.duration) {
    const state = env.observation(), mask = env.mask();
    let action;
    if ((mask & (mask - 1)) === 0) {
      action = 31 - Math.clz32(mask);
    } else if (rand() < epsilon) {
      const allowed = [0,1,2,3].filter(a => mask & (1 << a));
      action = allowed[Math.floor(rand() * allowed.length)];
    } else {
      action = maskedBest(forward(online,state,current),mask);
    }
    const row = seen++ % capacity;
    before.set(state,row*17);
    actions[row] = action;
    rewards[row] = env.step(action);
    after.set(env.observation(),row*17);
    masks[row] = env.mask(); // Time-limit truncation retains bootstrap.
    if (seen >= 2000 && seen % 4 === 0) optimize();
  }
  let validationQueue = null;
  const episode = i + 1;
  if (episode % 10 === 0 || episode === episodes) {
    const weights = Object.fromEntries(keys.map(key => [key,[...online[key]]]));
    const policy = dqnPolicy({weights});
    const scores = scenarios.flatMap(id => validationSeeds.map(s => runEpisode(generateDemand(id,s),policy).metrics.meanQueue));
    validationQueue = scores.reduce((sum,value) => sum + value,0) / scores.length;
    if (validationQueue < best) {
      best = validationQueue;
      const model = {architecture:'Double Dueling DQN 17–64–64–(1+4)',seed,episode,episodes,updates,validationQueue,validationSeeds,weights};
      writeFileSync(modelPath,JSON.stringify(model));
    }
    console.log(`Ep. ${episode}/${episodes} | validación: ${validationQueue.toFixed(2)} veh | mejor: ${best.toFixed(2)} veh`);
  }
  history.push({episode,scenario,epsilon,loss,validationQueue,...env.metrics()});
}
const seconds = (performance.now() - start) / 1000;
writeFileSync(historyPath,JSON.stringify({episodes,seed,seconds,updates,validationSeeds,history},null,2)+'\n');
console.log(`Entrenamiento: ${seconds.toFixed(2)} s, ${seen} transiciones y ${updates} actualizaciones.`);
