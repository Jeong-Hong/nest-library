'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Library}=require('../src/store.cjs'),{Library:JSONLibrary}=require('../src/legacy-store.cjs');
function fixture(t){const base=path.resolve(__dirname,'../work/test-fixtures');fs.mkdirSync(base,{recursive:true});const root=fs.mkdtempSync(path.join(base,'sqlite-')),sources=path.join(root,'sources');fs.mkdirSync(sources);const opened=[];t.after(()=>{opened.reverse().forEach(lib=>lib.close());assert.ok(root.startsWith(base+path.sep));fs.rmSync(root,{recursive:true,force:true});});return {root,sources,open(legacy=false){const lib=new (legacy?JSONLibrary:Library)(path.join(root,'library'));opened.push(lib);return lib;},file(name){const file=path.join(sources,name);fs.writeFileSync(file,name);return file;}};}
test('SQLite is authoritative, bounded reads and single-row edits survive restart with exact undo',t=>{
 const f=fixture(t),lib=f.open(),folder=lib.createFolder({name:'Folder'}),items=lib.importFiles(Array.from({length:30},(_,i)=>f.file('Item'+i+'.txt')),{folderId:folder.id}).added;
 assert.equal(lib.count(),30);assert.equal(lib.fullReads,0);const page=lib.queryPage({sort:'name',order:'asc'},{offset:20,limit:5});assert.equal(page.items[0].name,'Item20');assert.equal(page.total,30);assert.equal(page.items.length,5);
 const writes=lib.rowsWritten;lib.updateItems([items[0].id],{name:'새 이름',tags:['태그'],notes:'문장 검색 needle'});assert.equal(lib.rowsWritten-writes,1);assert.equal(lib.fullReads,0);assert.equal(lib.queryPage({search:'needle'}).items[0].id,items[0].id);
 lib.undoMetadata();assert.equal(lib.getItem(items[0].id).name,'Item0');lib.redoMetadata();assert.equal(lib.getItem(items[0].id).name,'새 이름');assert.equal(lib.fullReads,0);
 const expected=lib.snapshot();lib.close();const reopened=f.open();assert.deepEqual(reopened.snapshot(),expected);assert.equal(reopened.catalog().items.length,0);assert.equal(reopened.catalog().counts.all,30);
});
test('legacy JSON migrates atomically and remains byte-for-byte unchanged after later SQLite edits',t=>{
 const f=fixture(t),old=f.open(true),item=old.importFiles([f.file('legacy.txt')]).added[0];old.updateItems([item.id],{tags:['Keep'],notes:'기존 메모'});const expected=old.snapshot(),before=fs.readFileSync(old.manifest);old.close();
 const migrated=f.open();assert.deepEqual(migrated.snapshot(),{...expected,linkedFolders:[]});migrated.updateItems([item.id],{rating:5});assert.deepEqual(fs.readFileSync(migrated.legacyManifest),before);assert.equal(migrated.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
});
test('catalog folder counts include descendants once and stay consistent after trash',t=>{
 const f=fixture(t),lib=f.open(),parent=lib.createFolder({name:'Parent'}),child=lib.createFolder({name:'Child',parentId:parent.id}),items=lib.importFiles([f.file('a.txt'),f.file('b.txt')],{folderId:child.id}).added;
 lib.updateItems([items[0].id],{folderIds:[parent.id,child.id]});assert.equal(lib.catalog().folderCounts[parent.id],2);assert.equal(lib.catalog().folderCounts[child.id],2);assert.equal(lib.queryPage({folderId:parent.id}).total,2);
 lib.trashItems([items[1].id]);assert.equal(lib.catalog().folderCounts[parent.id],1);assert.equal(lib.catalog().folderCounts[child.id],1);assert.equal(lib.catalog().counts.trash,1);assert.equal(lib.fullReads,0);
});
test('failed migration publishes no database and never rewrites the legacy source',t=>{
 const f=fixture(t),old=f.open(true);old.importFiles([f.file('owned.txt')]);const before=fs.readFileSync(old.manifest);old.close();const rename=fs.renameSync;fs.renameSync=(from,to)=>{if(to.endsWith('library.sqlite'))throw new Error('publish failure');return rename(from,to);};
 try{assert.throws(()=>f.open(),/publish failure/);}finally{fs.renameSync=rename;}assert.equal(fs.existsSync(path.join(f.root,'library/library.sqlite')),false);assert.deepEqual(fs.readFileSync(path.join(f.root,'library/library.json')),before);assert.equal(f.open().count(),1);
});
test('SQLite rollback retains metadata, FTS, copied-file inventory and undo on injected disk failure',t=>{
 const f=fixture(t),lib=f.open(),item=lib.importFiles([f.file('first.txt')]).added[0],before=lib.snapshot(),history=lib.getHistoryInfo(),write=lib._writeRows;
 lib._writeRows=function(db,items){write.call(this,db,items);throw new Error('disk failure');};assert.throws(()=>lib.updateItems([item.id],{name:'Changed'}),/disk failure/);assert.throws(()=>lib.importFiles([f.file('second.txt')]),/disk failure/);lib._writeRows=write;
 assert.deepEqual(lib.snapshot(),before);assert.deepEqual(lib.getHistoryInfo(),history);assert.equal(fs.readdirSync(lib.files).length,1);assert.equal(lib.queryPage({search:'first'}).total,1);assert.equal(lib.queryPage({search:'changed'}).total,0);
});
test('SQLite filters match the original semantics for Unicode, smart groups, dates, colors and manual ordering',t=>{
 const f=fixture(t),lib=f.open(),parent=lib.createFolder({name:'Parent'}),child=lib.createFolder({name:'Child',parentId:parent.id}),items=lib.importFiles(Array.from({length:8},(_,i)=>f.file('Asset'+i+'.txt'))).added;
 items.forEach((item,i)=>{lib.updateItems([item.id],{tags:i%2?['Blue','한국어']:['Red'],folderIds:i%3?[child.id]:[],rating:i%6,notes:i%2?'İstanbul Straße CAFÉ 😀ab':'violetshade percent 100% _literal'});lib.updateMediaMetadata(item.id,{width:100+i,height:50,duration:i,colors:i%2?['#0000ff']:['#ff0000']});});
 const smart=lib.createSmartFolder({name:'Smart',rules:{any:[{field:'tags',op:'contains',value:'Red'},{not:{field:'rating',op:'gte',value:3}}]}});lib.setFolderItemOrder(parent.id,[items[1].id,items[2].id]);
 const state=lib.exportState(),reference=Object.create(JSONLibrary.prototype);reference.state=state;reference.root=lib.root;reference.files=lib.files;reference.manifest=lib.manifest;reference._assertWritable=()=>{};reference._searchIndex=new (require('../src/search-index.cjs').SearchIndex)(lib.root,{assertSafePath:require('../src/store.cjs').assertSafePath,DatabaseSync:null});
 for(const filters of [{search:'한국'},{search:'😀ab'},{search:'İst'},{search:'100%'},{search:'violet -blue'},{search:'"not present"'},{folderId:parent.id},{includeFolders:[parent.id],excludeTags:['Blue']},{color:'#ff0000',colorTolerance:0},{minAspect:2,maxDuration:5},{smartFolderId:smart.id},{folderId:parent.id,sort:'manual'},{minRating:3},{untagged:true}]){
  const expected=reference.query({...filters,sort:filters.sort||'name',order:'asc'}).map(x=>x.id);assert.deepEqual(lib.queryPage({...filters,sort:filters.sort||'name',order:'asc'}).items.map(x=>x.id),expected,JSON.stringify(filters));}
});
