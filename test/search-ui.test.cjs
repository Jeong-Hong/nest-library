const {waitFor}=require('./wait.cjs');
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {_electron}=require('playwright-core');const root=path.resolve(__dirname,'..'),out=path.join(root,'work/verification');
const env={...process.env,NEST_TEST_MODE:'1',NEST_TEST_RUN:'search-'+Date.now()};delete env.ELECTRON_RUN_AS_NODE;
let app,page;const errors=[],results=[];
async function check(name,fn){await fn();results.push({name,passed:true});console.log('PASS '+name);}
const cards=count=>waitFor(page,n=>document.querySelectorAll('.item-card').length===n,count);
async function main(){
 app=await _electron.launch({executablePath:path.join(root,'node_modules/electron/dist/electron.exe'),args:[root],env});page=await app.firstWindow();await page.waitForURL('app-ui://nest/index.html');page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));await cards(12);
 await page.locator('#filter-button').click();await page.locator('#advanced-filters summary').click();
 await check('advanced resolution/date/tag filters compose and reset',async()=>{
   await page.locator('#filter-min-width').fill('421');await cards(0);await page.locator('#filter-min-width').fill('');await cards(12);
   await page.locator('#filter-max-height').fill('400');await cards(6);await page.locator('#filter-max-height').fill('');await cards(12);
   await page.locator('#filter-added-after').fill('2030-01-01');await cards(0);await page.locator('#filter-added-after').fill('');await cards(12);
   await page.locator('#filter-include-tags').fill('design');await cards(3);await page.locator('#filter-exclude-tags').fill('샘플');await cards(0);
   await page.locator('#reset-filters').click();await cards(12);
 });
 await page.locator('#filter-button').click();
 await check('smart folder editing and nested rules persist',async()=>{
   const sf=await page.evaluate(()=>library.createSmartFolder({name:'중첩 검증',rules:{all:[{field:'tags',op:'contains',value:'샘플'},{any:[{field:'rating',op:'gte',value:4},{field:'height',op:'lte',value:360}]}]}}));
   await page.reload();await cards(12);await page.locator('[data-smart-folder-id="'+sf.id+'"]').click();await cards(6);
   await page.locator('[data-smart-folder-id="'+sf.id+'"]').click({button:'right'});await page.locator('#smart-context-edit').click();await page.locator('#new-smart-name').fill('편집한 스마트');await page.locator('#dialog-submit').click();
   await waitFor(page,()=>!document.getElementById('form-dialog').open);await cards(6);
   const actual=await page.evaluate(id=>library.snapshot().then(s=>s.smartFolders.find(x=>x.id===id)),sf.id);assert.equal(actual.name,'편집한 스마트');assert.ok(actual.rules.all[1].any);
   await page.locator('[data-smart-folder-id="'+sf.id+'"]').click({button:'right'});await page.locator('#smart-context-delete').click();await page.locator('#dialog-submit').click();await waitFor(page,()=>!document.getElementById('form-dialog').open);await page.locator('#nav-all').click();await cards(12);
 });assert.deepEqual(errors,[]);
}
main().then(()=>fs.writeFileSync(path.join(out,'search-ui-results.json'),JSON.stringify({passed:true,results,errors},null,2))).catch(e=>{console.error(e);fs.writeFileSync(path.join(out,'search-ui-results.json'),JSON.stringify({passed:false,results,errors,failure:e.stack},null,2));process.exitCode=1;}).finally(async()=>{if(app)await app.close();});
