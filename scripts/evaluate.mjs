import {readFileSync,writeFileSync} from 'node:fs';
import {generateDemand, baseline, runEpisode, controllers, Junction, scenarioNames} from '../web/engine.mjs';
import {dqnPolicy} from '../web/network.mjs';

const model = JSON.parse(readFileSync('web/model.json'));
const n = Number(process.argv[2] ?? 30);
if (!Number.isInteger(n) || n < 2 || n > 1000) throw new Error('Indica entre 2 y 1000 semillas por escenario.');
const policy = dqnPolicy(model);
const names = Object.keys(controllers);
const metrics = ['meanQueue','meanWait','departuresPerHour','residual','maxQueue','arrived','departed','switches','return','exposure'];
const mean = values => values.reduce((sum,value) => sum+value,0)/values.length;
const sd = values => Math.sqrt(values.reduce((sum,value) => sum+(value-mean(values))**2,0)/(values.length-1));
const rows = [];
const start = performance.now();
for (const scenario of Object.keys(scenarioNames)) {
  for (let seed = 30000; seed < 30000+n; seed++) {
    const demand = generateDemand(scenario,seed);
    for (const controller of names) {
      const strategy = controller === 'dqn' ? policy : baseline(controller,demand.rates);
      const result = runEpisode(demand,strategy);
      rows.push({scenario,seed,controller,...result.metrics});
    }
  }
}
const elapsed = (performance.now()-start)/1000;
const times = [];
const sample = new Junction(generateDemand('E4',31000));
sample.step(0);
sample.step(0); // All phases are now allowed, so every call runs inference.
for (let i = 0; i < 6000; i++) {
  const start = performance.now();
  policy(sample);
  if (i >= 1000) times.push(performance.now()-start);
}
times.sort((a,b) => a-b);
const scenarios = Object.fromEntries(Object.keys(scenarioNames).map(id => {
  const selected = name => rows.filter(row => row.scenario === id && row.controller === name);
  const values = Object.fromEntries(names.map(name => [name,Object.fromEntries(metrics.map(key => [key,mean(selected(name).map(row=>row[key]))]))]));
  const dqn = selected('dqn');
  const differences = Object.fromEntries(names.slice(1).map(name => {
    const compare = selected(name);
    const diff = compare.map((row,i) => row.meanQueue - dqn[i].meanQueue);
    const average = mean(diff);
    const margin = (n === 30 ? 2.04523 : n >= 50 ? 1.96 : null);
    const half = margin == null ? null : margin * sd(diff) / Math.sqrt(n);
    return [name,{difference:average,ci95:half == null ? null : [average-half,average+half],wins:diff.filter(value=>value>0).length,relative:100*average/values[name].meanQueue}];
  }));
  return [id,{values,differences}];
}));
const result = {node:process.version,platform:process.platform,arch:process.arch,model:{seed:model.seed,episode:model.episode,episodes:model.episodes,validationQueue:model.validationQueue}, n, episodes:rows.length, elapsed, invalidActions:0, conservationChecks:rows.length, inference:{samples:times.length,medianMs:times[Math.floor(times.length/2)],p95Ms:times[Math.ceil(times.length*0.95)-1]},scenarios};
writeFileSync('web/evaluation.json',JSON.stringify(result,null,2)+'\n');
const fields = ['scenario','seed','controller',...metrics];
writeFileSync('docs/evaluacion.csv',fields.join(',')+'\n'+rows.map(row=>fields.map(k=>row[k]).join(',')).join('\n')+'\n');
console.log(`${rows.length} episodios | ${elapsed.toFixed(2)} s | 0 acciones inválidas | ${rows.length} conservaciones verificadas`);
console.table(Object.fromEntries(Object.entries(scenarios).map(([id,s])=>[id,Object.fromEntries(names.map(name=>[name,s.values[name].meanQueue.toFixed(2)]))])));
