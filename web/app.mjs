import {baseline, generateDemand, runEpisode, phaseNames, scenarioNames, controllers, centralRates} from './engine.mjs';
import {dqnPolicy} from './network.mjs';
import {drawRoad, drawHistory, colors} from './graphics.mjs';

const byId = id => document.getElementById(id);
const text = (id,value) => {byId(id).textContent=value;};
const number = (value,digits=1) => value == null ? '—' : new Intl.NumberFormat('es-PE',{maximumFractionDigits:digits,minimumFractionDigits:digits}).format(value);
const clock = t => [Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':');
const $config=byId('configuration'), $scenario=byId('scenario'), $controller=byId('controller'), $seek=byId('seek');
const keys=Object.keys(controllers);
const names=['Norte','Este','Sur','Oeste'];
let model, simulation, time=0, animation=null, videoUrl;
function create(tag,value,klass) {
  const node=document.createElement(tag);
  if (value!=null) node.textContent=value;
  if (klass) node.className=klass;
  return node;
}
function fillRows(id,rows) {
  const target=byId(id);
  target.replaceChildren(...rows.map(([title,...values])=>{
    const row=create('tr');
    const label=create('th',title);
    label.scope='row';
    row.append(label,...values.map(value=>{
      const cell=create('td');
      if (value instanceof HTMLElement) cell.append(value);
      else cell.textContent=value;
      return cell;
    }));
    return row;
  }));
}
function demandHint() {
  const id=$scenario.value;
  const [n,e,s,o]=centralRates[id];
  text('demand',id==='E5' ? '450 veh/h por acceso; sube a 1 100 en el minuto 30.' : `N ${n} · E ${e} · S ${s} · O ${o} veh/h.`);
}
function stop() {
  if (animation!==null) cancelAnimationFrame(animation);
  animation=null;
  text('play','Reproducir');
}
function render() {
  if (!simulation) return;
  const name=$controller.value;
  const frame=simulation.results[name].trace[time];
  drawRoad(byId('road'),frame);
  drawHistory(byId('history'),simulation.results,time,simulation.scenario);
  text('clock',clock(time)+' / 60:00');
  $seek.value=time;
  $seek.setAttribute('aria-valuetext',clock(time));
  text('activeController',controllers[name]);
  const signal=byId('signal');
  signal.textContent=frame.light;
  signal.className='signal'+(frame.light==='Ámbar'?' amber':frame.light==='Todo rojo'?' red':'');
  text('phaseName',phaseNames[frame.phase]);
  text('phaseTime',frame.light==='Verde'?frame.green+' s de verde':'Cambio de fase');
  text('liveQueue',frame.total);
  text('liveDeparted',frame.departed);
  byId('road').setAttribute('aria-label',`Colas por acceso: ${names.map((label,i)=>label+' '+frame.lengths.slice(i*3,i*3+3).reduce((a,b)=>a+b,0)).join(', ')}. ${frame.light}. ${phaseNames[frame.phase]}.`);
  fillRows('queueRows',names.map((label,i)=>[label,...frame.lengths.slice(i*3,i*3+3)]));
  text('action',time===0?'Avanza el reloj para inspeccionar una decisión.':`Fase solicitada: ${phaseNames[frame.target]}.`);
  const values=byId('qValues');
  values.replaceChildren();
  if (frame.q) {
    frame.q.forEach((q,i)=>{
      const row=create('div',null,i===frame.target?'selected':null);
      row.append(create('dt',phaseNames[i]),create('dd',q===null?'Bloqueada':number(q,3)));
      values.append(row);
    });
  } else if (time>0) {
    const row=create('div');
    row.append(create('dt','Control basado en reglas'),create('dd','Sin valores Q'));
    values.append(row);
  }
}
function compare() {
  stop();
  const scenario=$scenario.value,seed=Number(byId('seed').value);
  const start=performance.now();
  const demand=generateDemand(scenario,seed);
  const results=Object.fromEntries(keys.map(name=>[name,runEpisode(demand,name==='dqn'?dqnPolicy(model,true):baseline(name,demand.rates),true)]));
  simulation={scenario,seed,results};
  time=0;
  for (const id of ['seek','play','peak','download']) byId(id).disabled=false;
  text('message',`Cuatro controladores ejecutados en ${number(performance.now()-start,0)} ms.`);
  text('comparisonLabel',`${scenario} · ${scenarioNames[scenario]} · Semilla ${seed}. Los cuatro controladores recibieron las mismas llegadas.`);
  fillRows('pairRows',keys.map(name=>{
    const m=results[name].metrics;
    return [controllers[name],number(m.meanQueue),number(m.meanWait),number(m.departuresPerHour,0),number(m.residual,0)];
  }));
  render();
}
function initLegend() {
  for (const name of keys) {
    const group=create('span'),swatch=create('i');
    swatch.style.background=colors[name];
    group.append(swatch,document.createTextNode(controllers[name]));
    byId('legend').append(group);
  }
}
function showEvaluation(data) {
  text('benchmarkLabel',`${data.n} semillas por escenario · ${data.episodes} episodios · pesos congelados.`);
  fillRows('benchRows',Object.entries(data.scenarios).map(([id,row])=>{
    const values=keys.map(name=>row.values[name].meanQueue);
    const best=Math.min(...values);
    return [id+' · '+scenarioNames[id],...values.map(value=>value===best?create('strong',number(value)):number(value))];
  }));
}
function downloadCsv() {
  if (!simulation) return;
  const columns=['controlador','segundo','fase','fase_solicitada','estado','verde_s','cola_total','N-I','N-R','N-D','E-I','E-R','E-D','S-I','S-R','S-D','O-I','O-R','O-D','salidas_acumuladas','Q0','Q1','Q2','Q3'];
  const rows=keys.flatMap(name=>simulation.results[name].trace.map(f=>[name,f.t,f.phase,f.target,f.light,f.green,f.total,...f.lengths,f.departed,...(f.q??[null,null,null,null])].join(',')));
  const blob=new Blob(['\ufeff'+[columns.join(','),...rows].join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const link=create('a');
  link.href=url;
  link.download=`semaforos-${simulation.scenario}-${simulation.seed}.csv`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$config.addEventListener('submit',event=>{
  event.preventDefault();
  try {compare();}
  catch(error){text('message','No se completó la simulación. '+error.message);}
});
$scenario.addEventListener('change',demandHint);
$controller.addEventListener('change',render);
$seek.addEventListener('input',()=>{stop();time=Number($seek.value);render();});
byId('peak').addEventListener('click',()=>{stop();time=1800;render();});
byId('play').addEventListener('click',()=>{
  if (animation!==null) {stop();return;}
  if (time===3600) time=0;
  let previous=performance.now(), fraction=0;
  text('play','Pausar');
  const tick=now=>{
    fraction+=Math.min((now-previous)/1000,0.15)*Number(byId('speed').value);
    previous=now;
    const seconds=Math.floor(fraction);
    if (seconds>0) {fraction-=seconds;time=Math.min(3600,time+seconds);render();}
    if (time<3600) animation=requestAnimationFrame(tick);
    else stop();
  };
  animation=requestAnimationFrame(tick);
});
byId('download').addEventListener('click',downloadCsv);
window.addEventListener('resize',()=>{if(simulation) drawHistory(byId('history'),simulation.results,time,simulation.scenario);});
byId('videoFile').addEventListener('change',event=>{
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  const file=event.target.files[0], video=byId('trafficVideo');
  video.hidden=!file;
  if (!file) {video.removeAttribute('src');text('videoStatus','');return;}
  videoUrl=URL.createObjectURL(file);
  video.src=videoUrl;
  text('videoStatus',file.name);
});
byId('trafficVideo').addEventListener('error',()=>text('videoStatus','El navegador no pudo reproducir el archivo. Prueba MP4 con H.264.'));

async function resources() {
  const manifest = document.getElementById('embedded-data');
  if (manifest) return JSON.parse(manifest.textContent);
  const read = async name => {
    const response = await fetch('./'+name+'.json');
    if (!response.ok) throw new Error('Recurso no disponible');
    return response.json();
  };
  const [weights,evaluation] = await Promise.all([read('model'),read('evaluation')]);
  return {weights,evaluation};
}
demandHint();
initLegend();
drawRoad(byId('road'),{phase:0,light:'Verde',lengths:Array(12).fill(0)});
try {
  const {weights,evaluation}=await resources();
  model=weights;
  showEvaluation(evaluation);
  const dataDownload = byId('dataDownload');
  dataDownload.href=URL.createObjectURL(new Blob([JSON.stringify(evaluation,null,2)],{type:'application/json'}));
  dataDownload.download='evaluacion-semaforos.json';
  byId('run').disabled=false;
  compare();
} catch (error) {
  text('message','No se pudo cargar el modelo o la evaluación. '+error.message);
  text('benchmarkLabel','Resultados no disponibles.');
}
