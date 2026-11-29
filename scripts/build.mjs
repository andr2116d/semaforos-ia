import {readFileSync,writeFileSync} from 'node:fs';

const source = file => readFileSync('web/'+file,'utf8');
const html = source('index.html');
const modules = ['engine.mjs','network.mjs','graphics.mjs','app.mjs'].map(file =>
  source(file).replace(/^import .+ from .+;\r?\n/gm,'').replace(/^export /gm,''));
const data = JSON.stringify({weights:JSON.parse(source('model.json')),evaluation:JSON.parse(source('evaluation.json'))}).replaceAll('<','\\u003c');
const standalone = html
  .replace('<link rel="stylesheet" href="./style.css">',()=>'<style>\n'+source('style.css')+'</style>')
  .replace('<script type="module" src="./app.mjs"></script>',()=>'<script type="application/json" id="embedded-data">'+data+'</script>\n<script type="module">\n'+modules.join('\n')+'\n</script>');
writeFileSync('index.html',standalone);
console.log('index.html generado. Se puede abrir sin servidor ni conexión.');
