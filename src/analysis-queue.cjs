'use strict';
const {SPECIAL,isImageItem}=require('./image-formats.cjs');
class AnalysisQueue{
 constructor(getLibrary,pool,{onChanged=()=>{},onAnalyzed=()=>{},concurrency=2}={}){this.getLibrary=getLibrary;this.pool=pool;this.onChanged=onChanged;this.onAnalyzed=onAnalyzed;this.concurrency=concurrency;this.pending=new Map();this.running=new Set();this.completed=0;this.failed=0;this.total=0;this.paused=false;this.closed=false;}
 enqueue(items,target=this.getLibrary(),automaticAI=true){for(const item of items){if(item.source?.missing||(!isImageItem(item)&&item.ext!=='wav'))continue;const key=target.root+':'+item.id;if(this.pending.has(key)||this.running.has(key))continue;this.pending.set(key,{id:item.id,target,automaticAI});this.total++;}this.pump();}
 resumePending(){if(this.closed||this.paused)return;const target=this.getLibrary(),rows=target.db.prepare(`SELECT data FROM assets WHERE trashedAt IS NULL AND (kind='image' OR ext IN (${['wav',...SPECIAL].map(e=>"'"+e+"'").join(',')})) AND coalesce(json_extract(data,'$.analysisStatus'),CASE WHEN json_extract(data,'$.perceptualHash') IS NOT NULL OR (ext='wav' AND json_extract(data,'$.duration') IS NOT NULL) THEN 'ready' WHEN json_extract(data,'$.previewStatus') IN ('unsupported','error') THEN 'unsupported' ELSE 'pending' END)='pending' LIMIT 100`).all();this.enqueue(rows.map(row=>JSON.parse(row.data)),target);}
 pump(){if(this.closed||this.paused)return;while(this.running.size<this.concurrency&&this.pending.size){const [key,job]=this.pending.entries().next().value;this.pending.delete(key);if(job.target!==this.getLibrary())continue;this.running.add(key);
  this.pool.run('inspect',{root:job.target.root,itemId:job.id},0).then(metadata=>{if(this.closed||job.target!==this.getLibrary())return;this.apply(job.target,job.id,{...metadata,previewStatus:'ready',analysisStatus:'ready'});this.completed++;}).catch(error=>{if(this.closed||job.target!==this.getLibrary())return;try{this.apply(job.target,job.id,{previewStatus:'unsupported',analysisStatus:'unsupported',mediaError:error.message});}catch{}this.failed++;}).finally(()=>{this.running.delete(key);if(this.closed)return;if(job.automaticAI&&job.target===this.getLibrary())this.onAnalyzed(job.target.getItem(job.id),job.target);this.onChanged('analysis');this.pump();if(!this.pending.size&&!this.running.size)this.resumePending();}).catch(()=>{this.failed++;});}
 }
 apply(target,id,metadata){for(let attempt=0;attempt<3;attempt++){try{target.refresh();return target.updateMediaMetadata(id,metadata);}catch(error){if(!error.message.includes('changed concurrently')||attempt===2)throw error;}}}
 status(){return {total:this.total,completed:this.completed,failed:this.failed,queued:this.pending.size,active:this.running.size,paused:this.paused};}
 pause(paused=true){this.paused=!!paused;if(!this.paused){this.resumePending();this.pump();}return this.status();}
 close(){this.closed=true;this.pending.clear();}
}
module.exports={AnalysisQueue};
