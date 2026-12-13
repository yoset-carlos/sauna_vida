import https from 'node:https';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const raiz=resolve('.runtime/s03-web');
const tipos={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
const servidor=https.createServer({key:await readFile('.runtime/s03/local.key'),cert:await readFile('.runtime/s03/local.crt')},async(req,res)=>{
 if(req.url.startsWith('/api/')) { const proxy=http.request({hostname:'127.0.0.1',port:8013,path:req.url,method:req.method,headers:{...req.headers,'x-forwarded-proto':'https'}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});proxy.on('error',()=>{res.writeHead(502);res.end();});req.pipe(proxy);return; }
 const url=new URL(req.url,'https://localhost');const destino=resolve(raiz,'.'+decodeURIComponent(url.pathname));
 if(!destino.startsWith(raiz+'/')&&!destino.startsWith(raiz+'\\')&&destino!==raiz){res.writeHead(403);res.end();return;}
 const fichero=extname(destino)?destino:resolve(raiz,'index.html');
 try{res.setHeader('Content-Type',tipos[extname(fichero)]||'application/octet-stream');res.setHeader('Content-Security-Policy-Report-Only',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'self'");res.end(await readFile(fichero));}catch{res.writeHead(404);res.end();}
});servidor.listen(8443,'127.0.0.1',()=>console.log('Prueba HTTPS local en https://localhost:8443'));
