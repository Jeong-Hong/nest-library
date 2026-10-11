const {waitFor}=require('./wait.cjs');
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const {_electron}=require('playwright-core');
const {Library}=require('../src/store.cjs');
const root=path.resolve(__dirname,'..'),out=path.join(root,'work/verification'),run='tools-'+Date.now(),dataRoot=path.join(root,'work/ui-tests',run);const env={...process.env,NEST_TEST_MODE:'1',NEST_TEST_RUN:run};delete env.ELECTRON_RUN_AS_NODE;
let app,page;const errors=[],results=[];async function launch(){app=await _electron.launch({executablePath:path.join(root,'node_modules/electron/dist/electron.exe'),args:[root],env});page=await app.firstWindow();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));await page.locator('.item-card').first().waitFor();}
async function check(name,fn){await fn();results.push({name,passed:true});console.log('PASS '+name);}
async function main(){await launch();
 let saved,id,originalRoot;
 await check('backup/restore UI preserves current library and activates a separate verified copy',async()=>{
  originalRoot=(await page.evaluate(()=>library.info())).root;id=(await page.evaluate(()=>library.snapshot())).items[0].id;
  await page.locator('#library-tools-button').click();await page.locator('#create-backup-button').click();await waitFor(page,()=>document.querySelector('[data-backup-id]'));
  saved=(await page.evaluate(()=>library.listBackups()))[0];assert.equal(saved.valid,true);assert.equal(saved.itemCount,12);
  await page.evaluate(id=>library.updateItems([id],{name:'백업 후 바꾼 이름'}),id);
  await page.locator('[data-backup-id="'+saved.id+'"] [data-backup-restore]').click();await page.locator('#confirm-restore-button').click();await waitFor(page,()=>!document.getElementById('form-dialog').open);
  const current=await page.evaluate(()=>library.info());assert.ok(current.root.startsWith(path.join(dataRoot,'restored-libraries')));assert.notEqual(current.root,originalRoot);assert.notEqual((await page.evaluate(()=>library.snapshot())).items.find(x=>x.id===id).name,'백업 후 바꾼 이름');
  const preserved=new Library(originalRoot);try{assert.equal(preserved.getItem(id).name,'백업 후 바꾼 이름');}finally{preserved.close();}
 });
 await check('restored library remains selected after an actual restart',async()=>{await app.close();app=null;await launch();assert.ok((await page.evaluate(()=>library.info())).root.startsWith(path.join(dataRoot,'restored-libraries')));});
 await check('large result set loads 200 records, virtualizes cards and pages through every imported item',async()=>{
  const source=path.join(out,'pagination-fixtures');fs.mkdirSync(source,{recursive:true});const files=[];for(let n=0;n<250;n++){const f=path.join(source,'generated-'+n+'.svg');fs.writeFileSync(f,'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#334455"/><text>'+n+'</text></svg>');files.push(f);}
  await app.evaluate(({dialog},paths)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:paths});},files);await page.locator('#import-button').click();await waitFor(page,()=>document.getElementById('status-count').textContent.includes('262'));
  assert.equal((await page.evaluate(()=>nestScaleInfo())).loaded,200);assert.ok(await page.locator('.item-card').count()<100);await page.locator('#page-next').click();await waitFor(page,()=>nestScaleInfo().offset===200&&nestScaleInfo().loaded===62);await page.locator('#page-prev').click();await waitFor(page,()=>nestScaleInfo().offset===0);assert.ok(await page.locator('.item-card').count()<100);
  const paged=await page.evaluate(()=>library.queryPage({search:'generated'},{offset:200,limit:100}));assert.equal(paged.total,250);assert.equal(paged.items.length,50);
 });assert.deepEqual(errors,[]);
}
main().then(()=>fs.writeFileSync(path.join(out,'library-tools-results.json'),JSON.stringify({passed:true,results,errors},null,2))).catch(e=>{console.error(e);fs.writeFileSync(path.join(out,'library-tools-results.json'),JSON.stringify({passed:false,results,errors,failure:e.stack},null,2));process.exitCode=1;}).finally(async()=>{if(app)await app.close();});
