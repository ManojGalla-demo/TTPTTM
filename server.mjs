import http from 'node:http';
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {resolve,extname,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateGroup} from './public/ledger.js';
const root=dirname(fileURLToPath(import.meta.url));const data=resolve(process.env.DATA_DIR||resolve(root,'data'));await mkdir(data,{recursive:true,mode:0o700});
const assets=new Set(['index.html','styles.css','app.js','ledger.js','native.js','manifest.webmanifest','sw.js','icon.png']);const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'};
const send=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
async function body(req){let bytes=0,chunks=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>5*1024*1024)throw Object.assign(Error('Group exceeds the 5 MB sharing limit. Remove some receipts.'),{status:413});chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks));}catch{throw Object.assign(Error('Invalid JSON.'),{status:400});}}
const file=token=>resolve(data,token+'.json');
async function get(token){try{return JSON.parse(await readFile(file(token),'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
async function store(token,entry){const tmp=file(token)+'.'+randomBytes(8).toString('hex');await writeFile(tmp,JSON.stringify(entry),{mode:0o600});await rename(tmp,file(token));}
// Serialize writes per group so concurrent edits cannot silently overwrite one another.
const queues=new Map();async function locked(token,fn){const previous=queues.get(token)||Promise.resolve();const current=previous.catch(()=>{}).then(fn);queues.set(token,current);try{return await current;}finally{if(queues.get(token)===current)queues.delete(token);}}
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
 try {
 const url=new URL(req.url,'http://localhost');const path=url.pathname;
 // Only the bundled Android app origin may make cross-origin API requests.
 if(path.startsWith('/api/')&&req.headers.origin==='https://appassets.androidplatform.net'){
  res.setHeader('Access-Control-Allow-Origin','https://appassets.androidplatform.net');
  res.setHeader('Vary','Origin');
  res.setHeader('Access-Control-Allow-Methods','GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
 }
 if(path==='/api/health'&&req.method==='GET')return send(res,200,{ok:true});
 if(path==='/api/groups'&&req.method==='POST'){
   const {group}=await body(req);validateGroup(group);const token=randomBytes(32).toString('hex');const entry={version:1,group};await store(token,entry);return send(res,201,{token,...entry});
 }
 const match=path.match(/^\/api\/groups\/([a-f0-9]{64})$/);
 if(match){const token=match[1];if(req.method==='GET'){const entry=await get(token);return entry?send(res,200,entry):send(res,404,{error:'Group not found.'});}
 if(req.method==='PUT'){const {version,group}=await body(req);validateGroup(group);return await locked(token,async()=>{const old=await get(token);if(!old)return send(res,404,{error:'Group not found.'});if(old.version!==version)return send(res,409,{error:'Another device updated this group.',...old});if(old.group.id!==group.id||old.group.currency!==group.currency)return send(res,400,{error:'Group identity or currency cannot change.'});const next={version:old.version+1,group};await store(token,next);send(res,200,next);});}
 if(req.method==='DELETE')return send(res,405,{error:'Shared groups cannot be deleted remotely.'});}
 if(!['GET','HEAD'].includes(req.method))return send(res,405,{error:'Method not allowed.'});
 const name=path==='/'?'index.html':path.slice(1);if(!assets.has(name))return send(res,404,{error:'Not found.'});const content=await readFile(resolve(root,'public',name));res.writeHead(200,{'Content-Type':mime[extname(name)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:content);
 }catch(e){send(res,e.status||400,{error:e.message||'Request failed.'});}
});
server.listen(Number(process.env.PORT||3000),process.env.HOST||'0.0.0.0',()=>console.log('TTPTTM running on port '+server.address().port));
