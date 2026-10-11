'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {_electron}=require('playwright-core'),{encodePNG}=require('../src/media.cjs');
const root=path.resolve(__dirname,'..'),out=path.join(root,'work/verification'),env={...process.env,NEST_TEST_MODE:'1',NEST_TEST_RUN:'capture-ui-'+Date.now()};delete env.ELECTRON_RUN_AS_NODE;
let app,page,server;const errors=[],results=[];async function check(name,fn){await fn();results.push({name,passed:true});console.log('PASS '+name);}
async function main(){
 server=http.createServer((_req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Own capture fixture</title><body style="margin:0;background:#2455b8;height:1500px;color:white"><h1>Own web capture fixture</h1></body>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 app=await _electron.launch({executablePath:path.join(root,'node_modules/electron/dist/electron.exe'),args:[root],env});page=await app.firstWindow();page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));await page.waitForFunction(()=>document.querySelectorAll('.item-card').length===12);
 await check('web bookmark and separate sandbox page screenshot preserve their source URLs',async()=>{
  const a=await page.evaluate(url=>library.capture({mode:'bookmark',url,title:'Own bookmark'}),url);assert.equal(a.added.length,1);
  const b=await page.evaluate(url=>library.capture({mode:'screenshot',url}),url);assert.equal(b.added.length,1);const item=(await page.evaluate(()=>library.snapshot())).items.find(x=>x.id===b.added[0].id);assert.equal(item.ext,'png');assert.equal(item.width,1280);assert.ok(item.height>=1500);assert.equal(item.url,url+'/');
 });
 const pixels=Buffer.alloc(64*48*4);for(let y=0;y<48;y++)for(let x=0;x<64;x++){const i=(y*64+x)*4;pixels[i]=x*3;pixels[i+1]=y*4;pixels[i+2]=80;pixels[i+3]=255;}const png=encodePNG({width:64,height:48,data:pixels});
 await check('clipboard command imports a PNG and URL using mocked reads without changing the system clipboard',async()=>{
  await app.evaluate(({clipboard,nativeImage},bytes)=>{clipboard.readImage=()=>nativeImage.createFromBuffer(Buffer.from(bytes));clipboard.readText=()=>'';},Array.from(png));await page.locator('#paste-button').click();await page.waitForFunction(()=>document.querySelector('#status-count').textContent.includes('15'));
  await app.evaluate(({clipboard,nativeImage})=>{clipboard.readImage=()=>nativeImage.createEmpty();clipboard.readText=()=> 'https://example.com/own-clipboard-bookmark';});await page.locator('#paste-button').click();await page.waitForFunction(()=>document.querySelector('#status-count').textContent.includes('16'));
 });
 await check('similarity detects independently encoded image variants and preserves files during soft trash',async()=>{
  pixels[0]=2;const png2=encodePNG({width:64,height:48,data:pixels});const imported=await page.evaluate(imageData=>library.capture({mode:'image',imageData,title:'Own variant'}),png2.toString('base64'));const id=imported.added[0].id;
  const visual=await page.evaluate(()=>library.findSimilar({maxDistance:6}));assert.ok(visual.groups.some(g=>g.items.some(x=>x.id===id)&&g.items.length>=2));assert.ok(visual.unprocessed>=12);
  const item=(await page.evaluate(()=>library.snapshot())).items.find(x=>x.id===id),info=await page.evaluate(()=>library.info());const file=path.join(info.root,'files',item.fileName);assert.ok(fs.existsSync(file));await page.evaluate(id=>library.trashItems([id]),id);assert.ok(fs.existsSync(file));assert.ok(!(await page.evaluate(()=>library.findSimilar({}))).groups.some(g=>g.items.some(x=>x.id===id)));
 });
 await check('loopback API UI starts, refreshes imported data in the app, and stops',async()=>{
  await page.locator('#integration-button').click();await page.locator('#start-api-button').click();await page.waitForFunction(()=>document.getElementById('stop-api-button')&&!document.getElementById('stop-api-button').disabled);
  const info=await page.evaluate(()=>library.apiInfo());assert.equal(info.running,true);const response=await fetch(info.url+'/api/capture',{method:'POST',headers:{Authorization:'Bearer '+info.token,'Content-Type':'application/json'},body:JSON.stringify({mode:'text',text:'Own live API capture '+Date.now()})});assert.equal(response.status,200);
  await page.locator('#stop-api-button').click();await page.waitForFunction(()=>!document.getElementById('start-api-button').disabled);assert.equal((await page.evaluate(()=>library.apiInfo())).running,false);
  await page.locator('#dialog-cancel').click();await page.locator('#search-input').fill('Own live API capture');await page.waitForFunction(()=>document.querySelectorAll('.item-card').length===1);
 });assert.deepEqual(errors,[]);
}
main().then(()=>fs.writeFileSync(path.join(out,'capture-ui-results.json'),JSON.stringify({passed:true,results,errors},null,2))).catch(e=>{console.error(e);fs.writeFileSync(path.join(out,'capture-ui-results.json'),JSON.stringify({passed:false,results,errors,failure:e.stack},null,2));process.exitCode=1;}).finally(async()=>{if(app)await app.close();if(server)await new Promise(r=>server.close(r));});
