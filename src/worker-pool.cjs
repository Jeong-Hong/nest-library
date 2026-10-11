'use strict';
const path=require('node:path'),{Worker}=require('node:worker_threads');
class WorkerPool{
 constructor({size=2,timeout=120000,maxQueued=512}={}){this.size=size;this.timeout=timeout;this.maxQueued=maxQueued;this.queue=[];this.slots=[];this.next=0;this.completed=0;this.failed=0;this.maxActive=0;this.closed=false;}
 run(action,payload,priority=0){if(this.closed)return Promise.reject(new Error('Background workers are closed'));if(this.queue.length>=this.maxQueued)return Promise.reject(new Error('Background queue is full; retry shortly'));return new Promise((resolve,reject)=>{this.queue.push({id:++this.next,action,payload,priority,resolve,reject});this.queue.sort((a,b)=>b.priority-a.priority||a.id-b.id);this.pump();});}
 create(){const slot={worker:new Worker(path.join(__dirname,'media-worker.cjs'),{resourceLimits:{maxOldGenerationSizeMb:256}}),job:null};slot.worker.unref();
  slot.worker.on('message',message=>{const job=slot.job;if(!job||job.id!==message.id)return;clearTimeout(slot.timer);slot.job=null;if(message.error){this.failed++;const error=new Error(message.error);if(message.partialResult)error.partialResult=message.partialResult;job.reject(error);}else{this.completed++;job.resolve(message.result);}this.pump();});
  slot.worker.on('error',error=>this.crash(slot,error));slot.worker.on('exit',code=>{if(!this.closed&&this.slots.includes(slot))this.crash(slot,new Error('Background worker exited: '+code));});this.slots.push(slot);return slot;
 }
 crash(slot,error){if(!this.slots.includes(slot))return;this.slots=this.slots.filter(x=>x!==slot);clearTimeout(slot.timer);if(slot.job){this.failed++;slot.job.reject(error);slot.job=null;}slot.worker.terminate().catch(()=>{});this.pump();}
 pump(){if(this.closed)return;while(this.queue.length){let slot=this.slots.find(x=>!x.job);if(!slot){if(this.slots.length>=this.size)break;slot=this.create();}const job=this.queue.shift();slot.job=job;slot.timer=setTimeout(()=>this.crash(slot,new Error('Background operation timed out')),this.timeout);slot.timer.unref();slot.worker.postMessage({id:job.id,action:job.action,payload:job.payload});this.maxActive=Math.max(this.maxActive,this.slots.filter(x=>x.job).length);}}
 stats(){return {workers:this.slots.length,active:this.slots.filter(x=>x.job).length,queued:this.queue.length,completed:this.completed,failed:this.failed,maxActive:this.maxActive};}
 async close(){if(this.closed)return;this.closed=true;this.queue.splice(0).forEach(job=>job.reject(new Error('Background workers closed')));const slots=this.slots.splice(0);for(const slot of slots){clearTimeout(slot.timer);slot.job?.reject(new Error('Background workers closed'));}await Promise.all(slots.map(slot=>slot.worker.terminate()));}
}
module.exports={WorkerPool};
