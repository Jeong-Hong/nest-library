const {waitFor}=require('./wait.cjs');
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { _electron } = require('playwright-core');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'work', 'verification');
fs.mkdirSync(out, { recursive: true });
const wav = Buffer.alloc(44 + 16000);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write('data', 36); wav.writeUInt32LE(16000, 40);
const audioFile = path.join(out, 'silent-audio.wav'); fs.writeFileSync(audioFile, wav);
const textFile = path.join(out, 'text-preview.txt'); fs.writeFileSync(textFile, '개인 자료 텍스트 미리보기\n<script>document.body.textContent="unsafe"</script>');
const pdfFile = path.join(out, 'sample-document.pdf');
function standalonePDF() {
  const stream='BT /F1 18 Tf 72 720 Td (Nest Library independent PDF fixture) Tj ET\n';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'endstream'];
  let contents='%PDF-1.4\n',offsets=[0];
  objects.forEach((object,index)=>{offsets.push(Buffer.byteLength(contents));contents+=(index+1)+' 0 obj\n'+object+'\nendobj\n';});
  const offset=Buffer.byteLength(contents);contents+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(position=>String(position).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+offset+'\n%%EOF\n';return Buffer.from(contents);
}
fs.writeFileSync(pdfFile, standalonePDF()); // fixture is rebuilt from source in every clean clone

const env = { ...process.env, NEST_TEST_MODE: '1', NEST_TEST_RUN: 'media-' + Date.now() };
delete env.ELECTRON_RUN_AS_NODE;
let app, page;
const errors = [], results = [], diagnostics = [];
async function check(name, fn) { await fn(); results.push({ name, passed: true }); console.log('PASS ' + name); }
async function main() {
  app = await _electron.launch({ executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'), args: [root], env });
  page = await app.firstWindow();await page.waitForURL('app-ui://nest/index.html'); page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', message => { if (message.type() === 'error') diagnostics.push(message.text()); });
  page.on('requestfailed', request => diagnostics.push(request.url() + ': ' + request.failure()?.errorText));
  await waitFor(page,() => document.querySelectorAll('.item-card').length === 12);
  const pdfData = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.printToPDF({ printBackground: true })).toString('base64'));
  fs.writeFileSync(pdfFile, Buffer.from(pdfData, 'base64'));
  await app.evaluate(({ dialog }, files) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files }); }, [audioFile, textFile, pdfFile]);
  await page.locator('#import-button').click();
  await waitFor(page,() => document.querySelectorAll('.item-card').length === 15);
  const items = await page.evaluate(() => library.snapshot());
  const audioId = items.items.find(i => i.ext === 'wav').id;
  const pdfId = items.items.find(i => i.ext === 'pdf').id;
  const textId = items.items.find(i => i.ext === 'txt').id;
  await check('WAV preview loads duration and byte ranges', async () => {
    await page.locator('#card-' + audioId).dblclick();
    await waitFor(page,() => document.querySelector('#preview-content audio')?.readyState >= 1);
    assert.equal(await page.locator('#preview-content audio').evaluate(i => i.duration), 1);
    const response = await page.evaluate(async id => { const r = await fetch(library.mediaUrl(id), { headers: { Range: 'bytes=0-3' } }); return { status: r.status, range: r.headers.get('Content-Range'), body: await r.text() }; }, audioId);
    assert.equal(response.status, 206); assert.equal(response.body, 'RIFF');
    assert.equal(response.range, 'bytes 0-3/' + wav.length);
    await page.locator('#preview-close').click();
  });
  await check('text preview is inert and preserves markup literally', async () => {
    await page.locator('#card-' + textId).dblclick();
    await waitFor(page,() => document.querySelector('#preview-content pre')?.textContent.includes('<script>'));
    assert.equal(await page.locator('#preview-content script').count(), 0);
    assert.ok(await page.locator('#preview-content pre').textContent().then(t => t.startsWith('개인 자료')));
    await page.locator('#preview-close').click();
  });
  await check('PDF response and embedded viewer load', async () => {
    const signature = await page.evaluate(async id => (await (await fetch(library.mediaUrl(id))).text()).slice(0, 5), pdfId);
    assert.equal(signature, '%PDF-');
    await page.locator('#card-' + pdfId).dblclick();
    const iframe = page.locator('#preview-content iframe'); await iframe.waitFor();
    await waitFor(page,() => document.querySelector('#preview-content iframe')?.src.startsWith('media://library/'));
    // Chromium's PDF document creates an embedded PDF plug-in, then a viewer frame.
    await page.waitForTimeout(2000);
    const frames = [];
    for (const frame of page.frames()) {
      frames.push({ url: frame.url(), html: (await frame.content().catch(() => '')).slice(0, 10000) });
    }
    fs.writeFileSync(path.join(out, 'pdf-frame-observations.json'), JSON.stringify(frames, null, 2));
    assert.ok(frames.some(f => f.url.startsWith('chrome-extension:') || (f.url.startsWith('media:') && /application\/pdf|pdf-viewer/.test(f.html))), 'PDF viewer document must be present');
    const viewer = page.frames().find(frame => frame.url().startsWith('chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai'));
    assert.ok(viewer, 'built-in PDF viewer frame');
    await viewer.waitForFunction(() => !!document.querySelector('pdf-viewer')?.shadowRoot);
    await viewer.waitForFunction(() => !!document.querySelector('pdf-viewer')?.shadowRoot?.querySelector('embed'));
    await page.locator('#preview-close').click();
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(diagnostics, [], 'media resources must load without blocked requests');
}
main().then(() => fs.writeFileSync(path.join(out, 'media-results.json'), JSON.stringify({ passed: true, results, errors, diagnostics }, null, 2))).catch(error => { console.error(error); fs.writeFileSync(path.join(out, 'media-results.json'), JSON.stringify({ passed: false, results, errors, diagnostics, failure: error.stack }, null, 2)); process.exitCode = 1; }).finally(async () => { if (app) await app.close(); });
