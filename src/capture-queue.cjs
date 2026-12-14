'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {assertSafePath}=require('./store.cjs');
const {checkedURL}=require('./capture.cjs');
const {isImageItem}=require('./image-formats.cjs');
const MAX_PENDING=128,MAX_BYTES=128*1024*1024;
function validate(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||!['bookmark','download','video','image','screenshot'].includes(input.mode))throw new Error('Invalid browser capture');
 const allowed=new Set(['mode','url','title','tags','folderId','imageData','sourcePageUrl','sourceImageUrl','requestId']);if(Object.keys(input).some(k=>!allowed.has(k)))throw new Error('Unknown capture property');
 const out={mode:input.mode,url:checkedURL(input.url),title:String(input.title||'').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,255),tags:input.tags||[],folderId:input.folderId||null};
 if(!Array.isArray(out.tags)||out.tags.length>200||out.tags.some(t=>typeof t!=='string'||!t.trim()||t.length>128))throw new Error('Invalid tags');
 if(out.folderId!==null&&(typeof out.folderId!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(out.folderId)))throw new Error('Invalid folder');
 if(input.sourcePageUrl)out.sourcePageUrl=checkedURL(input.sourcePageUrl);if(input.sourceImageUrl)out.sourceImageUrl=checkedURL(input.sourceImageUrl);
 if(out.mode==='image'){if(typeof input.imageData!=='string'||input.imageData.length>28e6||!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(input.imageData))throw new Error('Invalid PNG capture');out.imageData=input.imageData;}
 if(Buffer.byteLength(JSON.stringify(out))>30*1024*1024)throw new Error('Capture body limit: 30 MiB');
 return out;
}
class CaptureQueue{
 constructor(root,getLibrary,capture,{onSaved=async()=>{},processing=()=>({}),autoStart=true}={}){
  this.root=assertSafePath(root);this.getLibrary=getLibrary;this.capture=capture;this.onSaved=onSaved;this.processing=processing;this.closed=false;this.active=null;this.autoStart=autoStart;this.file=assertSafePath(path.join(root,'capture-queue.sqlite'));fs.mkdirSync(root,{recursive:true});
  if(fs.existsSync(this.file)){const s=fs.lstatSync(this.file);if(!s.isFile()||s.nlink!==1)throw new Error('Invalid capture queue file');}
  this.db=new DatabaseSync(this.file,{allowExtension:false});this.db.exec("PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;CREATE TABLE IF NOT EXISTS capture_jobs(id TEXT PRIMARY KEY,library TEXT NOT NULL,request TEXT NOT NULL,payload TEXT NOT NULL,state TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL,result TEXT,error TEXT,UNIQUE(library,request));CREATE INDEX IF NOT EXISTS capture_job_state ON capture_jobs(library,state,created);");
  if(!this.db.prepare('PRAGMA table_info(capture_jobs)').all().some(c=>c.name==='summary')){this.db.exec("ALTER TABLE capture_jobs ADD COLUMN summary TEXT NOT NULL DEFAULT '{}'");const update=this.db.prepare('UPDATE capture_jobs SET summary=? WHERE id=?');for(const row of this.db.prepare('SELECT id,payload,result FROM capture_jobs').all()){const value=JSON.parse(row.result||row.payload||'{}');update.run(JSON.stringify({mode:value.mode,title:value.title,url:value.url}),row.id);}}
  this.db.prepare("UPDATE capture_jobs SET state='failed',error='앱이 종료되어 중단됐습니다. 다시 시도할 수 있습니다.',updated=? WHERE state='running'").run(new Date().toISOString());
  if(autoStart){this.timer=setInterval(()=>this.drain().catch(()=>{}),1000);this.timer.unref();queueMicrotask(()=>this.drain().catch(()=>{}));}
 }
 owner(){const lib=this.getLibrary();lib.refresh?.();return {lib,id:lib.state.libraryId};}
 enqueue(input){
  if(this.closed)throw new Error('Capture queue closed');const {lib,id}=this.owner(),request=input?.requestId||crypto.randomUUID();if(typeof request!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(request))throw new Error('Invalid request identity');
  const old=this.db.prepare('SELECT * FROM capture_jobs WHERE library=? AND request=?').get(id,request);if(old)return this.dto(old,lib);
  const value=validate(input);if(value.folderId&&!lib.catalog().folders.some(f=>f.id===value.folderId))throw new Error('Unknown target folder');
  const payload=JSON.stringify(value),count=this.db.prepare("SELECT count(*) n,coalesce(sum(length(CAST(payload AS BLOB))),0) bytes FROM capture_jobs WHERE state IN ('queued','running','failed')").get();if(count.n>=MAX_PENDING||count.bytes+Buffer.byteLength(payload)>MAX_BYTES)throw new Error('수집 대기열이 가득 찼습니다. 완료·실패 자료를 정리한 뒤 다시 시도하세요.');
  const jobId=crypto.randomUUID(),now=new Date().toISOString();this.db.prepare("INSERT INTO capture_jobs (id,library,request,payload,state,created,updated,result,error,summary) VALUES (?,?,?,?,'queued',?,?,NULL,NULL,?)").run(jobId,id,request,payload,now,now,JSON.stringify({mode:value.mode,title:value.title,url:value.url}));
  this.db.prepare("DELETE FROM capture_jobs WHERE id IN (SELECT id FROM capture_jobs WHERE state IN ('saved','cancelled') ORDER BY created DESC LIMIT -1 OFFSET 100)").run();
  const result=this.get(jobId);if(this.autoStart)queueMicrotask(()=>this.drain().catch(()=>{}));return result;
 }
 dto(row,lib){const payload=JSON.parse(row.summary||'{}'),result=row.result?JSON.parse(row.result):null,items=[];for(const id of result?.ids||[]){try{const item=lib.getItem(id);if(item)items.push(item);}catch{}}return {id:row.id,requestId:row.request,mode:payload.mode||result?.mode,title:payload.title||result?.title||payload.url||'수집 자료',url:payload.url||result?.url,state:row.state,created:row.created,updated:row.updated,error:row.error,result,analysis:{total:items.filter(i=>isImageItem(i)).length,done:items.filter(i=>i.analysisStatus==='ready').length,failed:items.filter(i=>i.analysisStatus==='unsupported').length}};}
 get(id){const owner=this.owner(),row=this.db.prepare('SELECT id,request,summary,state,created,updated,result,error FROM capture_jobs WHERE id=? AND library=?').get(id,owner.id);if(!row)throw new Error('Unknown capture job');return this.dto(row,owner.lib);}
 list(){const owner=this.owner();return {jobs:this.db.prepare("SELECT id,request,summary,state,created,updated,result,error FROM capture_jobs WHERE library=? AND (state IN ('queued','running','failed') OR id IN (SELECT id FROM capture_jobs WHERE library=? AND state IN ('saved','cancelled') ORDER BY created DESC LIMIT 100)) ORDER BY created DESC").all(owner.id,owner.id).map(r=>this.dto(r,owner.lib)),processing:this.processing()};}
 retry(id){const job=this.get(id);if(job.state!=='failed')throw new Error('Only failed jobs can be retried');const pending=this.db.prepare("SELECT count(*) n FROM capture_jobs WHERE state IN ('queued','running')").get().n;if(pending>=MAX_PENDING)throw new Error('Queue is full');this.db.prepare("UPDATE capture_jobs SET state='queued',error=NULL,updated=? WHERE id=?").run(new Date().toISOString(),id);if(this.autoStart)queueMicrotask(()=>this.drain().catch(()=>{}));return this.get(id);}
 cancel(id){const job=this.get(id);if(job.state==='running'){this.active?.id===id&&this.active.controller.abort();return this.get(id);}if(!['queued','failed'].includes(job.state))throw new Error('Job already finished');this.db.prepare("UPDATE capture_jobs SET state='cancelled',payload='{}',error=NULL,updated=? WHERE id=?").run(new Date().toISOString(),id);return this.get(id);}
 async drain(){
  if(this.closed||this.active)return;const {lib,id}=this.owner(),row=this.db.prepare("SELECT * FROM capture_jobs WHERE library=? AND state='queued' ORDER BY created LIMIT 1").get(id);if(!row)return;
  const controller=new AbortController();this.active={id:row.id,controller};this.db.prepare("UPDATE capture_jobs SET state='running',updated=? WHERE id=?").run(new Date().toISOString(),row.id);
  try{const payload=JSON.parse(row.payload),result=await this.capture.capture(payload,{signal:controller.signal,library:lib});await this.onSaved(result,lib);if(!this.closed)this.db.prepare("UPDATE capture_jobs SET state='saved',payload='{}',result=?,error=NULL,updated=? WHERE id=?").run(JSON.stringify({ids:[...(result.added||[]),...(result.duplicates||[])].map(i=>i.id).filter(Boolean),added:result.added.length,duplicates:result.duplicates.length,mode:payload.mode,title:payload.title,url:payload.url}),new Date().toISOString(),row.id);}
  catch(error){if(!this.closed)this.db.prepare("UPDATE capture_jobs SET state=?,error=?,payload=CASE WHEN ? THEN '{}' ELSE payload END,updated=? WHERE id=?").run(controller.signal.aborted?'cancelled':'failed',controller.signal.aborted?null:String(error.message).slice(0,500),controller.signal.aborted?1:0,new Date().toISOString(),row.id);}
  finally{this.active=null;if(this.autoStart&&!this.closed)queueMicrotask(()=>this.drain().catch(()=>{}));}
 }
 close(){this.closed=true;clearInterval(this.timer);this.active?.controller.abort();this.db.close();}
}
module.exports={CaptureQueue,validate,MAX_PENDING,MAX_BYTES};
