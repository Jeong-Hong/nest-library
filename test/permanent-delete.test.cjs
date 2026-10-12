'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Library}=require('../src/store.cjs'),{AIService}=require('../src/ai.cjs'),{permanentlyDelete}=require('../src/permanent-delete.cjs');
function fixture(t){
 const base=path.resolve(__dirname,'../work/test-fixtures');fs.mkdirSync(base,{recursive:true});const root=fs.mkdtempSync(path.join(base,'delete-'));
 const lib=new Library(path.join(root,'library')),ai=new AIService(root,()=>lib),db=ai._db(),vector=Buffer.from(Float32Array.from({length:768},(_,i)=>i===0?1:0).buffer);
 const put=db.prepare('INSERT OR REPLACE INTO embeddings VALUES (?,?,?,?,?,?,?)');
 t.after(()=>{ai.close();lib.close();assert.equal(path.dirname(root),base);fs.rmSync(root,{recursive:true,force:true});});
 return {root,lib,ai,db,add(name='photo.png'){const source=path.join(root,name);fs.writeFileSync(source,'fixture '+name);const item=lib.importFiles([source]).added[0];put.run(lib.meta.libraryId,item.id,'current','signature',vector,vector,'now');return {item,source,file:lib.resolveItemFile(item.id)};},put(id,library=lib.meta.libraryId,model='old-model'){put.run(library,id,model,'signature',vector,vector,'now');},remove(ids,extra={}){return permanentlyDelete(lib,ids,{dbFile:ai.dbFile,...extra});}};
}
test('trash and restore retain vectors; permanent deletion removes owned files, all model vectors and relational metadata only for this library',t=>{
 const f=fixture(t),a=f.add(),b=f.add('keep.png'),folder=f.lib.createFolder({name:'folder'});f.put(b.item.id,'another-library');
 f.lib.updateItems([a.item.id],{tags:['needle-tag'],notes:'permanentneedle',folderIds:[folder.id]});f.lib.updateItems([b.item.id],{folderIds:[folder.id]});f.lib.updateMediaMetadata(a.item.id,{colors:['#ff0000']});f.lib.setFolderItemOrder(folder.id,[a.item.id,b.item.id]);
 const vectorBefore=f.db.prepare('SELECT image,document FROM embeddings WHERE item=?').get(a.item.id);
 f.lib.trashItems([a.item.id]);assert.deepEqual(f.db.prepare('SELECT image,document FROM embeddings WHERE item=?').get(a.item.id),vectorBefore);
 f.lib.restoreItems([a.item.id]);assert.deepEqual(f.db.prepare('SELECT image,document FROM embeddings WHERE item=?').get(a.item.id),vectorBefore);
 f.lib.trashItems([a.item.id]);f.put(a.item.id,f.lib.meta.libraryId);f.put(a.item.id,'another-library');
 assert.equal(f.remove([a.item.id,a.item.id]).deletedCount,1);assert.equal(fs.existsSync(a.file),false);assert.equal(fs.existsSync(a.source),true);assert.equal(fs.existsSync(b.file),true);
 assert.throws(()=>f.lib.getItem(a.item.id),/Unknown/);assert.equal(f.lib.count(),1);assert.equal(f.db.prepare('SELECT count(*) AS n FROM embeddings WHERE library=? AND item=?').get(f.lib.meta.libraryId,a.item.id).n,0);
 assert.equal(f.db.prepare('SELECT count(*) AS n FROM embeddings WHERE library=? AND item=?').get('another-library',a.item.id).n,1);assert.equal(f.db.prepare('SELECT count(*) AS n FROM embeddings WHERE item=?').get(b.item.id).n,2);
 for(const table of ['asset_tags','asset_folders','asset_colors','manual_orders'])assert.equal(f.lib.db.prepare('SELECT count(*) AS n FROM '+table+' WHERE item=?').get(a.item.id).n,0);
 assert.equal(f.lib.queryPage({trash:'all',search:'permanentneedle'}).total,0);assert.equal(f.lib.getHistoryInfo().canUndo,false);assert.equal(f.lib.getHistoryInfo().canRedo,false);assert.equal(f.lib.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(f.lib.fullReads,0);
 f.lib.close();const reopened=new Library(f.lib.root);try{assert.equal(reopened.count(),1);assert.equal(reopened.queryPage({trash:true}).total,0);}finally{reopened.close();}
});
test('mixed active/trashed IDs, unknown IDs and invalid input reject the entire request before deletion',t=>{
 const f=fixture(t),a=f.add(),b=f.add('active.png');f.lib.trashItems([a.item.id]);const history=f.lib.getHistoryInfo();
 for(const ids of [[a.item.id,b.item.id],[a.item.id,'unknown'],[],null,[3]])assert.throws(()=>f.remove(ids));
 assert.equal(fs.existsSync(a.file),true);assert.equal(f.db.prepare('SELECT count(*) AS n FROM embeddings').get().n,2);assert.deepEqual(f.lib.getHistoryInfo(),history);assert.equal(f.lib.db.prepare('SELECT count(*) AS n FROM permanent_deletions').get().n,0);
});
test('locked file leaves durable intents, blocks restoration, and recovery completes after reopening',t=>{
 const f=fixture(t),a=f.add(),b=f.add('locked.png');f.lib.trashItems([a.item.id,b.item.id]);const unlink=fs.unlinkSync;
 fs.unlinkSync=file=>{if(file===b.file)throw new Error('locked fixture');return unlink(file);};
 try{assert.throws(()=>f.remove([a.item.id,b.item.id]),/정리가 완료되지/);}finally{fs.unlinkSync=unlink;}
 assert.equal(fs.existsSync(a.file),false);assert.equal(fs.existsSync(b.file),true);assert.equal(f.lib.db.prepare('SELECT count(*) AS n FROM permanent_deletions').get().n,2);assert.throws(()=>f.lib.restoreItems([b.item.id]),/정리 중/);assert.throws(()=>f.lib.updateItems([b.item.id],{notes:'late edit'}),/정리 중/);
 f.lib.close();const reopened=new Library(f.lib.root);try{assert.equal(permanentlyDelete(reopened,null,{dbFile:f.ai.dbFile,recover:true}).deletedCount,2);assert.equal(reopened.count(),0);assert.equal(fs.existsSync(b.file),false);assert.equal(reopened.db.prepare('SELECT count(*) AS n FROM permanent_deletions').get().n,0);assert.equal(permanentlyDelete(reopened,null,{dbFile:f.ai.dbFile,recover:true}).deletedCount,0);}finally{reopened.close();}
});
test('multi-link file guard rejects before mutation and a missing vector DB is not created',t=>{
 const f=fixture(t),a=f.add();f.lib.trashItems([a.item.id]);const lstat=fs.lstatSync;
 fs.lstatSync=(file,...args)=>{const stat=lstat(file,...args);if(file===a.file)stat.nlink=2;return stat;};
 try{assert.throws(()=>f.remove([a.item.id]),/링크/);}finally{fs.lstatSync=lstat;}
 assert.equal(fs.existsSync(a.file),true);assert.equal(f.db.prepare('SELECT count(*) AS n FROM embeddings').get().n,1);
 const missing=path.join(f.root,'absent.sqlite');assert.equal(f.remove([a.item.id],{dbFile:missing}).deletedCount,1);assert.equal(fs.existsSync(missing),false);
});
test('missing source file and interrupted metadata transaction can be safely retried',t=>{
 const f=fixture(t),a=f.add();f.lib.trashItems([a.item.id]);fs.unlinkSync(a.file);
 f.lib.db.exec("CREATE TRIGGER fail_delete BEFORE DELETE ON assets BEGIN SELECT RAISE(ABORT,'injected commit failure'); END;");
 assert.throws(()=>f.remove([a.item.id]),/injected commit failure/);assert.equal(f.lib.count(),1);assert.equal(f.lib.db.prepare('SELECT count(*) AS n FROM permanent_deletions').get().n,1);
 f.lib.db.exec('DROP TRIGGER fail_delete');assert.equal(f.remove([a.item.id]).deletedCount,1);assert.equal(f.lib.count(),0);
 require('../src/seed.cjs').seedLibrary(f.lib,f.root);assert.equal(f.lib.count(),0);assert.equal(fs.existsSync(path.join(f.root,'samples')),false);
});
test('thumbnail removal waits for an in-flight producer and removes disk and RAM entries',async t=>{
 const f=fixture(t),{ThumbnailCache}=require('../src/thumb-cache.cjs'),cache=new ThumbnailCache(path.join(f.root,'cache'));let finish;
 const task=cache.get('fixture',()=>new Promise(resolve=>finish=resolve));while(!finish)await new Promise(resolve=>setImmediate(resolve));
 const removal=cache.remove('fixture');finish(Buffer.from([137,80,78,71,13,10,26,10]));await task;await removal;
 assert.equal(cache.stats().memoryEntries,0);assert.equal(cache.stats().diskEntries,0);assert.equal(fs.readdirSync(cache.root).length,0);
});
test('background deletion handles more than 1000 items without a full metadata read',async t=>{
 const f=fixture(t),files=[];for(let n=0;n<1001;n++){const file=path.join(f.root,'fixture-'+n+'.txt');fs.writeFileSync(file,'unique '+n);files.push(file);}
 const ids=f.lib.importFiles(files).added.map(item=>item.id);f.lib.bulkTrash(ids,true);
 const {WorkerPool}=require('../src/worker-pool.cjs'),pool=new WorkerPool({size:1});try{const result=await pool.run('permanentlyDelete',{root:f.lib.root,ids,dbFile:f.ai.dbFile});assert.equal(result.deletedCount,1001);f.lib.refresh();assert.equal(f.lib.count(),0);assert.equal(f.lib.fullReads,0);assert.equal(fs.readdirSync(f.lib.files).length,0);}finally{await pool.close();}
});
