'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
class LocalAPI{
 constructor(root,getLibrary,capture,onChange=()=>{},queue=null){this.root=root;this.getLibrary=getLibrary;this.capture=capture;this.onChange=onChange;this.queue=queue;this.server=null;const file=path.join(root,'api-config.json');
   if(fs.existsSync(file)){const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw new Error('Invalid API config file');const config=JSON.parse(fs.readFileSync(file,'utf8'));if(config.application!=='nest-library-api'||!/^[a-f0-9]{64}$/.test(config.token))throw new Error('Invalid API identity');this.token=config.token;this.enabled=config.enabled===true;}
   else{this.token=crypto.randomBytes(32).toString('hex');fs.writeFileSync(file,JSON.stringify({application:'nest-library-api',token:this.token}),{flag:'wx',mode:0o600});}
 }
 info(){return {running:!!this.server,url:this.server?'http://127.0.0.1:'+this.server.address().port:'http://127.0.0.1:41597',token:this.token,version:1};}
 saveEnabled(enabled){const file=path.join(this.root,'api-config.json');let parent=path.parse(path.resolve(this.root)).root;for(const part of path.resolve(this.root).slice(parent.length).split(path.sep).filter(Boolean)){parent=path.join(parent,part);if(fs.lstatSync(parent).isSymbolicLink())throw new Error('API directory links are forbidden');}const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw new Error('Invalid API config');const temporary=path.join(this.root,'api-config-'+crypto.randomUUID()+'.tmp');try{fs.writeFileSync(temporary,JSON.stringify({application:'nest-library-api',token:this.token,enabled}),{flag:'wx',mode:0o600});fs.renameSync(temporary,file);this.enabled=enabled;}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}}
 async start(port=41597){if(this.server)return this.info();if(!Number.isInteger(port)||port<0||port>65535)throw new Error('Invalid API port');const server=http.createServer((req,res)=>this.handle(req,res));server.requestTimeout=30000;server.headersTimeout=10000;await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});this.server=server;try{this.saveEnabled(true);}catch(error){this.server=null;await new Promise(resolve=>server.close(resolve));throw error;}return this.info();}
 async stop(preserve=false){if(this.server){const server=this.server;this.server=null;await new Promise(resolve=>server.close(resolve));}if(!preserve)this.saveEnabled(false);return this.info();}
 async handle(req,res){
  const origin=req.headers.origin;
  if(origin&&!/^chrome-extension:\/\/[a-p]{32}$/.test(origin)){res.writeHead(403);res.end();return;}
  if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Authorization,Content-Type');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');}
  if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
  const supplied=String(req.headers.authorization||'').replace(/^Bearer /,'');
  if(!/^[a-f0-9]{64}$/.test(supplied)||!crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(this.token))){res.writeHead(401);res.end();return;}
  const send=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  try{
   const url=new URL(req.url,'http://127.0.0.1'),library=this.getLibrary();let result;
   if(req.method==='GET'&&url.pathname==='/api/status')result={application:'Nest Library',version:1,itemCount:library.count(),videoCapture:!!this.queue,xVideoCapture:!!this.queue};
   else if(req.method==='GET'&&url.pathname==='/api/items')result=library.queryPage({search:url.searchParams.get('search')||''},{offset:Number(url.searchParams.get('offset')||0),limit:Number(url.searchParams.get('limit')||200)});
   else if(req.method==='GET'&&url.pathname==='/api/folders')result=library.catalog().folders;
   else if(req.method==='GET'&&url.pathname==='/api/capture/jobs'&&this.queue)result=this.queue.list();
   else if(req.method==='POST'){
    let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>30*1024*1024)throw new Error('Request body limit: 30 MiB');chunks.push(chunk);}const body=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');
    if(url.pathname==='/api/capture/jobs'&&this.queue)result=this.queue.enqueue(body);
    else if(/^\/api\/capture\/jobs\/[a-f0-9-]{36}\/(retry|cancel)$/.test(url.pathname)&&this.queue){const [,id,action]=url.pathname.match(/^\/api\/capture\/jobs\/([a-f0-9-]{36})\/(retry|cancel)$/);result=this.queue[action](id);}
    else if(url.pathname==='/api/capture')result=await this.capture.capture(body);
    else if(url.pathname==='/api/items/import'){if(!Array.isArray(body.paths)||body.paths.length>1000)throw new Error('Select at most 1000 files');result=library.importFiles(body.paths,{folderId:body.folderId||null,tags:body.tags||[]});}
    else if(url.pathname==='/api/items/update')result=library.updateItems(body.ids,body.patch);
    else if(url.pathname==='/api/folders/create')result=library.createFolder(body);
    else {send(404,{error:'Unknown API route'});return;}
    if(!url.pathname.startsWith('/api/capture/jobs'))await this.onChange(result);
   }else{send(404,{error:'Unknown API route'});return;}
   send(200,result);
  }catch(error){send(400,{error:String(error.message).slice(0,2048)});}
 }
}
module.exports={LocalAPI};
