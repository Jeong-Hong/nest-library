'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readClipboardCapture}=require('../src/clipboard.cjs');
const item=payload=>({types:Object.keys(payload),async getType(type){return payload[type];}});
const clipboard=items=>({async read(){return items;},async readText(){return '';}});
const png=Buffer.from([137,80,78,71,13,10,26,10,1,2,3]);
const decoder={createFromBuffer(bytes){assert.ok(bytes.length);return{isEmpty:()=>false,toPNG:()=>png};}};

test('async ClipboardItems import image before the accompanying browser URL and HTML',async()=>{
  const source=clipboard([item({'text/plain':new Blob(['https://example.com/image.png']),'text/html':new Blob(['<img src="https://example.com/image.png">']),'image/png':new Blob([png])})]);
  assert.equal(source.readImage,undefined);
  const result=await readClipboardCapture(source,decoder);assert.equal(result.mode,'image');assert.equal(result.imageData,png.toString('base64'));
});
test('JPEG ClipboardItems are normalized to the PNG capture format',async()=>{
  const result=await readClipboardCapture(clipboard([item({'image/jpeg':new Blob(['own JPEG fixture'])})]),decoder);assert.equal(result.mode,'image');assert.equal(result.imageData,png.toString('base64'));
});
test('UTF-8 text stays text and HTTP URLs become bookmarks',async()=>{
  const text='한국어 웹 메모\n<script>plain text</script>';
  assert.deepEqual(await readClipboardCapture(clipboard([item({'text/plain':new Blob([text])})]),decoder),{mode:'text',text});
  assert.deepEqual(await readClipboardCapture(clipboard([item({'text/plain':new Blob([' https://example.com/reference '])})]),decoder),{mode:'bookmark',url:'https://example.com/reference'});
});
test('Electron bookmark payloads preserve their title and reject nonweb URLs',async()=>{
  assert.deepEqual(await readClipboardCapture(clipboard([item({'electron application/bookmark':{title:'웹 제목',url:'https://example.com/'}})]),decoder),{mode:'bookmark',title:'웹 제목',url:'https://example.com/'});
  await assert.rejects(readClipboardCapture(clipboard([item({'electron application/bookmark':{url:'file:///private'}})]),decoder),/HTTP\/HTTPS/);
});
test('plain-text fallback awaits the current async readText API',async()=>{
  const source=clipboard([]);source.readText=async()=>{await new Promise(resolve=>setImmediate(resolve));return '비동기 텍스트';};assert.equal((await readClipboardCapture(source,decoder)).text,'비동기 텍스트');
});
test('empty, oversized, and unreadable clipboard content fails before capture',async()=>{
  await assert.rejects(readClipboardCapture(clipboard([]),decoder),/이미지나 텍스트/);
  await assert.rejects(readClipboardCapture(clipboard([item({'text/plain':new Blob(['x'.repeat(1024*1024+1)])})]),decoder),/1 MiB/);
  const large={size:21*1024*1024,arrayBuffer(){throw new Error('Must not read oversized payload');}};await assert.rejects(readClipboardCapture(clipboard([item({'image/png':large})]),decoder),/20 MiB/);
  await assert.rejects(readClipboardCapture(clipboard([item({'image/png':new Blob([png])})]),{createFromBuffer:()=>({isEmpty:()=>true})}),/이미지를 읽을 수/);
});
test('clipboard access failures propagate without writing or clearing user clipboard',async()=>{
  let changed=false;const source={async read(){throw new Error('Clipboard busy');},write(){changed=true;},clear(){changed=true;}};await assert.rejects(readClipboardCapture(source,decoder),/Clipboard busy/);assert.equal(changed,false);
});
