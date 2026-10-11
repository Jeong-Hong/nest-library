'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
class ThumbnailCache{
 constructor(root,{concurrency=2,maxEntries=512}={}){this.root=root;this.concurrency=concurrency;this.maxEntries=maxEntries;this.active=0;this.maxActive=0;this.queue=[];this.pending=new Map();this.memory=new Map();this.hits=0;this.diskHits=0;this.jobs=0;fs.mkdirSync(root,{recursive:true});this.guard();}
 guard(){let p=path.parse(path.resolve(this.root)).root;for(const part of path.resolve(this.root).slice(p.length).split(path.sep).filter(Boolean)){p=path.join(p,part);if(fs.lstatSync(p).isSymbolicLink())throw new Error('Thumbnail cache links are forbidden');}}
 async get(identity,producer){this.guard();const key=crypto.createHash('sha256').update('thumb-640-v2:'+identity).digest('hex');if(this.memory.has(key)){this.hits++;return this.memory.get(key);}if(this.pending.has(key))return this.pending.get(key);
 const file=path.join(this.root,key+'.png');if(fs.existsSync(file)){const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw new Error('Invalid thumbnail cache file');if(stat.size<=8*1024*1024){const data=fs.readFileSync(file);if(data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){this.diskHits++;this.remember(key,data);return data;}}}
 const task=new Promise((resolve,reject)=>this.queue.push({key,file,producer,resolve,reject}));this.pending.set(key,task);this.pump();return task;
 }
 remember(key,data){if(this.memory.size>=128)this.memory.delete(this.memory.keys().next().value);this.memory.set(key,data);}
 pump(){while(this.active<this.concurrency&&this.queue.length){const job=this.queue.shift();this.active++;this.jobs++;this.maxActive=Math.max(this.maxActive,this.active);Promise.resolve().then(job.producer).then(data=>{if(data){this.guard();const tmp=path.join(this.root,job.key+'.'+crypto.randomUUID()+'.tmp');fs.writeFileSync(tmp,data,{flag:'wx'});fs.renameSync(tmp,job.file);this.remember(job.key,data);this.prune();}job.resolve(data);},job.reject).catch(job.reject).finally(()=>{this.active--;this.pending.delete(job.key);this.pump();});}}
 prune(){const entries=fs.readdirSync(this.root).filter(n=>/^[a-f0-9]{64}\.png$/.test(n)).map(n=>({name:n,time:fs.lstatSync(path.join(this.root,n)).mtimeMs}));if(entries.length>this.maxEntries)for(const entry of entries.sort((a,b)=>a.time-b.time).slice(0,entries.length-this.maxEntries)){const file=path.join(this.root,entry.name);if(fs.lstatSync(file).isSymbolicLink())throw new Error('Invalid thumbnail cache link');fs.unlinkSync(file);}}
 stats(){return {active:this.active,queued:this.queue.length,maxActive:this.maxActive,jobs:this.jobs,memoryHits:this.hits,diskHits:this.diskHits,memoryEntries:this.memory.size};}
}
module.exports={ThumbnailCache};
