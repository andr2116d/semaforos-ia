import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../web',import.meta.url));
const types = {'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'};
const port = Number(process.env.PORT ?? 4173);
createServer(async (req,res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const path = resolve(root,'.'+(pathname === '/' ? '/index.html' : pathname));
    if (!path.startsWith(root+sep)) {res.writeHead(403).end(); return;}
    const bytes = await readFile(path);
    res.writeHead(200,{'content-type':types[extname(path)] ?? 'application/octet-stream','cache-control':'no-store'}).end(bytes);
  } catch {
    res.writeHead(404).end('Archivo no encontrado');
  }
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
