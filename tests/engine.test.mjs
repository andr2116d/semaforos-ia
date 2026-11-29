import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {Junction, generateDemand, runEpisode, phases, baseline, maskedBest} from '../web/engine.mjs';
import {dqnPolicy, shape} from '../web/network.mjs';
const model = JSON.parse(readFileSync(new URL('../web/model.json',import.meta.url)));

test('cuatro fases cubren los doce movimientos una sola vez', () => {
  assert.deepEqual(phases.flat().sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i));
});
test('demanda determinista y aumento del pico al segundo 1800', () => {
  const a = generateDemand('E5',30000), b = generateDemand('E5',30000);
  assert.deepEqual(a.arrivals,b.arrivals);
  assert.notDeepEqual(a.arrivals,generateDemand('E5',30001).arrivals);
  const total = array => array.reduce((sum,n)=>sum+n,0);
  assert.ok(total(a.arrivals.subarray(21600)) > 2*total(a.arrivals.subarray(0,21600)));
});
test('verde mínimo de 10 s, máximo de 60 s y cambio sin servicio con 3 s de ámbar y 2 de todo rojo', () => {
  const demand = {duration:80,rates:[1,1,1,1],arrivals:new Uint8Array(80*12).fill(1)};
  const junction = new Junction(demand);
  assert.throws(()=>junction.step(1),/inválida/);
  assert.equal(junction.mask(),1);
  junction.step(0);
  junction.step(0);
  assert.equal(junction.mask(),15);
  for (let i=0;i<10;i++) junction.step(0);
  assert.equal(junction.mask(),14);
  assert.throws(()=>junction.step(0),/inválida/);
  const departures = junction.departed, lights = [];
  junction.step(1,(_,light)=>lights.push(light));
  assert.deepEqual(lights,['Ámbar','Ámbar','Ámbar','Todo rojo','Todo rojo']);
  assert.equal(junction.departed,departures);
  assert.equal(junction.mask(),2);
  assert.equal(junction.green,0);
});
test('la observación recorta colas y la selección ignora acciones bloqueadas', () => {
  const junction = new Junction(generateDemand('E1',1));
  junction.lengths[0] = 100;
  assert.equal(junction.observation().length,17);
  assert.equal(junction.observation()[0],1);
  assert.equal(maskedBest([9,8,7,6],12),2);
});
test('checkpoint completo, inferencia determinista, acciones válidas y conservación', () => {
  assert.equal(Object.values(shape).reduce((sum,x)=>sum+x,0),5637);
  const dqn = dqnPolicy(model,true);
  const demand = generateDemand('E4',30000);
  const first = runEpisode(demand,dqn,true);
  const second = runEpisode(demand,dqn,true);
  assert.deepEqual(first,second);
  assert.equal(first.trace.length,3601);
  assert.equal(first.metrics.arrived,first.metrics.departed+first.metrics.residual);
  const result = runEpisode(demand,baseline('fixed',demand.rates));
  assert.equal(first.metrics.arrived,result.metrics.arrived);
  assert.ok(first.metrics.meanQueue >= 0 && first.metrics.meanWait >= 0);
  assert.throws(()=>dqnPolicy({weights:{}}),/Checkpoint/);
});
test('entradas inválidas se rechazan', () => {
  assert.throws(()=>generateDemand('E6',1),RangeError);
  assert.throws(()=>generateDemand('E1',-1),RangeError);
  assert.throws(()=>generateDemand('E1',10,false,3),RangeError);
});
