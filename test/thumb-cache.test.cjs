const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ThumbnailCache}=require('../src/thumb-cache.cjs');const png=Buffer.from([137,80,78,71,13,10,26,10,1]);
const tmp=path.join(__dirname,'../work/test-fixtures');fs.mkdirSync(tmp,{recursive:true});
test('thumbnail jobs are deduplicated, bounded and reusable from disk across restart',async()=>{const root=fs.mkdtempSync(path.join(tmp,'nest-thumbs-')),cache=new ThumbnailCache(root);let running=0,maximum=0;
 const jobs=Array.from({length:12},(_,i)=>cache.get(String(i%6),async()=>{running++;maximum=Math.max(maximum,running);await new Promise(r=>setTimeout(r,10));running--;return png;}));const results=await Promise.all(jobs);assert.equal(results.length,12);assert.equal(cache.stats().jobs,6);assert.equal(maximum,2);
 const next=new ThumbnailCache(root);assert.deepEqual(await next.get('0',()=>{throw new Error('Must use persisted thumbnail');}),png);assert.equal(next.stats().diskHits,1);
});
test('failed decoding releases queue capacity and permits a retry',async()=>{const root=fs.mkdtempSync(path.join(tmp,'nest-thumbs-')),cache=new ThumbnailCache(root,{concurrency:1});await assert.rejects(cache.get('bad',()=>{throw new Error('codec');}),/codec/);await new Promise(r=>setImmediate(r));assert.deepEqual(await cache.get('good',()=>png),png);});
test('memory and disk byte budgets evict old thumbnails and survive restart',async()=>{
 const root=fs.mkdtempSync(path.join(tmp,'nest-budget-')),cache=new ThumbnailCache(root,{concurrency:1,maxMemoryBytes:png.length*2,maxDiskBytes:png.length*3,maxEntries:3});
 for(let i=0;i<8;i++)await cache.get(String(i),()=>png);
 assert.ok(cache.stats().memoryBytes<=png.length*2);assert.ok(cache.stats().diskBytes<=png.length*3);assert.equal(cache.stats().memoryEntries,2);
 assert.ok(fs.readdirSync(root).filter(name=>name.endsWith('.png')).length<=3);
 const next=new ThumbnailCache(root,{maxMemoryBytes:png.length*2,maxDiskBytes:png.length*3,maxEntries:3});await next.ready;
 assert.deepEqual(await next.get('7',()=>{throw new Error('Newest thumbnail must remain cached');}),png);assert.equal(next.stats().diskHits,1);
 let regenerated=false;await next.get('0',()=>{regenerated=true;return png;});assert.equal(regenerated,true);assert.ok(next.stats().diskBytes<=png.length*3);
});
