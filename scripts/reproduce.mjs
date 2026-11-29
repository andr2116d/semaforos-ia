import {spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const folder=mkdtempSync(join(tmpdir(),'semaforos-reproduce-'));
function run(script,args=[],env=process.env) {
  const result=spawnSync(process.execPath,[script,...args],{stdio:'inherit',env});
  if (result.error || result.status!==0) throw result.error ?? new Error('Falló '+script);
}
try {
  const results=[];
  for (const seed of [2026,2149,9341]) {
    const modelPath=join(folder,String(seed),'model.json');
    const historyPath=join(folder,String(seed),'entrenamiento.json');
    run('scripts/train.mjs',['1000',String(seed)],{...process.env,SEMAFOROS_MODEL:modelPath,SEMAFOROS_HISTORY:historyPath});
    const {episode,validationQueue}=JSON.parse(readFileSync(modelPath));
    const {seconds}=JSON.parse(readFileSync(historyPath));
    results.push({seed,episode,validationQueue,seconds,modelPath,historyPath});
  }
  const winner=results.reduce((best,item)=>item.validationQueue<best.validationQueue?item:best);
  mkdirSync('docs',{recursive:true});
  copyFileSync(winner.modelPath,'web/model.json');
  copyFileSync(winner.historyPath,'docs/entrenamiento.json');
  writeFileSync('docs/seleccion.json',JSON.stringify({
    selected:winner.seed,
    candidates:results.map(({seed,episode,validationQueue,seconds})=>({seed,episode,validationQueue,seconds})),
  },null,2)+'\n');
  run('scripts/evaluate.mjs');
  run('scripts/build.mjs');
} finally {
  rmSync(folder,{recursive:true,force:true});
}
