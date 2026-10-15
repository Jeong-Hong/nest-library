'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { _electron } = require('playwright-core');
const { waitFor } = require('./wait.cjs');
const { capturePage } = require('./screenshot.cjs');

const root = path.resolve(__dirname, '..');
const version = require('../package.json').version;
const packaged = process.argv.includes('--packaged');
const run = 'design-' + Date.now();
const out = path.join(root, 'work', 'verification');
fs.mkdirSync(out, { recursive:true });
const env = { ...process.env, NEST_TEST_MODE:'1', NEST_TEST_RUN:run, TEMP:path.join(root,'work','tmp'), TMP:path.join(root,'work','tmp') };
delete env.ELECTRON_RUN_AS_NODE;
const results = [], errors = [];
let app, page;
async function check(name, fn) { await fn(); results.push({ name, passed:true }); console.log('PASS ' + name); }
async function settle() { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); }
async function screenshot(name) {
  await settle();
  fs.writeFileSync(path.join(out, name + '.png'), await capturePage(app));
}
async function theme(value) {
  await page.click('#library-tools-button');
  await page.selectOption('#theme-select', value);
  await page.click('#dialog-submit');
  await waitFor(page, value => document.documentElement.dataset.theme === value, value);
  await settle();
  await page.evaluate(() => Promise.all(document.getAnimations().filter(animation => animation.effect.getComputedTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {}))));
}
async function bounds() {
  return page.evaluate(() => {
    const rect = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { x:r.x, y:r.y, right:r.right, bottom:r.bottom, width:r.width, height:r.height }; };
    return { ai:rect('#ai-button'), footer:rect('.sidebar-footer'), navigation:rect('.sidebar-navigation'), search:rect('.search-box'), toolbar:rect('.toolbar'), heading:rect('.workspace-heading'), headingActions:rect('.heading-actions'), title:rect('#view-title'), width:innerWidth, height:innerHeight, overflow:document.documentElement.scrollWidth > innerWidth };
  });
}
function readableLayout(value) {
  assert.equal(value.overflow, false, 'workspace must fit the window');
  assert.ok(value.ai.y >= 0 && value.ai.bottom <= value.navigation.y + 1, 'AI entry must stay above the scrolling navigation');
  assert.ok(value.footer.bottom <= value.height + 1, 'library controls must stay inside the window');
  assert.ok(value.navigation.bottom <= value.footer.y + 1, 'navigation must not cover the library controls');
  assert.ok(value.search.right <= value.toolbar.right + 1 && value.search.x >= value.toolbar.x, 'search must fit its toolbar');
  assert.ok(value.title.right <= value.headingActions.x + 1, 'heading actions must not overlap the title');
}
async function contrast() {
  return page.evaluate(() => {
    const rgb = value => value.match(/[\d.]+/g).slice(0,3).map(Number);
    const luminance = color => rgb(color).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126,.7152,.0722][i], 0);
    function ratio(fg, bg) { const a=luminance(fg), b=luminance(bg); return (Math.max(a,b)+.05)/(Math.min(a,b)+.05); }
    const samples = [['.ai-launch-copy strong','#ai-button'],['.ai-launch-copy small','#ai-button'],['.card-name','.item-card'],['.card-meta','.item-card'],['.card-tag','.card-tag'],['#import-button','#import-button']];
    return samples.map(([text,background]) => ({ selector:text, ratio:ratio(getComputedStyle(document.querySelector(text)).color,getComputedStyle(document.querySelector(background)).backgroundColor) }));
  });
}
(async () => {
  try {
    app = await _electron.launch({ executablePath:path.join(root, packaged?'desktop-v'+version+'/NestLibrary.exe':'node_modules/electron/dist/electron.exe'), args:packaged?[]:[root], env, timeout:30000 });
    page = await app.firstWindow();
    await page.waitForURL('app-ui://nest/index.html');
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    await waitFor(page, () => document.querySelectorAll('.item-card').length === 12);
    await waitFor(page, () => document.getElementById('analysis-pause').hidden);
    await check('UI verification uses an independent test library', async () => {
      const info = await page.evaluate(() => library.info());
      assert.equal(info.testMode, true);
      assert.ok(info.root.startsWith(path.join(root,'work','ui-tests',run)));
    });
    await check('AI entry remains visible when folders and tags scroll', async () => {
      const before = await bounds(); readableLayout(before);
      await page.evaluate(() => { const navigation=document.querySelector('.sidebar-navigation'); navigation.scrollTop=navigation.scrollHeight; });
      const after = await bounds(); readableLayout(after);
      assert.deepEqual(after.ai,before.ai); assert.deepEqual(after.footer,before.footer);
      await page.evaluate(() => document.querySelector('.sidebar-navigation').scrollTop=0);
      assert.equal(await page.locator('#analysis-pause').isVisible(), false);
    });
    for (const palette of ['dark','light']) {
      await theme(palette);
      await check(palette + ' text and AI button have readable contrast', async () => {
        for (const sample of await contrast()) assert.ok(sample.ratio >= 4.5, sample.selector + ' contrast ' + sample.ratio.toFixed(2));
      });
      for (const size of [[1450,930],[1050,650]]) {
        await app.evaluate(({ BrowserWindow },size) => BrowserWindow.getAllWindows()[0].setSize(...size),size);
        await settle();
        await check(palette + ' layouts fit a ' + size.join('×') + ' window', async () => {
          for (const layout of ['grid','waterfall','list']) {
            await page.click('#layout-'+layout); await settle(); readableLayout(await bounds());
            const overlaps = await page.evaluate(() => {
              const cards=[...document.querySelectorAll('.item-card')].map(node=>node.getBoundingClientRect());
              return cards.some((a,i)=>cards.slice(i+1).some(b=>a.x < b.right-1 && a.right > b.x+1 && a.y < b.bottom-1 && a.bottom > b.y+1));
            });
            assert.equal(overlaps,false,layout+' cards must not overlap');
          }
          await page.click('#layout-grid');
          await screenshot('ui-'+palette+'-'+size[0]);
        });
        await check(palette + ' AI dialog supports keyboard entry at ' + size.join('×'), async () => {
          await page.focus('#ai-button'); await page.keyboard.press('Enter');
          await waitFor(page,()=>document.getElementById('ai-dialog')?.open && document.activeElement.id===(document.getElementById('ai-install-section')?.open?'ai-install-button':'ai-query'));
          assert.equal(await page.getAttribute('#ai-button','aria-expanded'),'true');
          const formFits=await page.evaluate(()=>{const form=document.getElementById('ai-search-form'),r=form.getBoundingClientRect();return [...form.children].every(node=>{const c=node.getBoundingClientRect();return c.x>=r.x-1&&c.right<=r.right+1;});});
          assert.equal(formFits,true);
          assert.equal(await page.locator('#ai-settings').getAttribute('open'),null);
          await screenshot('ai-'+palette+'-'+size[0]);
          await page.keyboard.press('Escape');
          assert.equal(await page.getAttribute('#ai-button','aria-expanded'),'false');
          assert.equal(await page.evaluate(()=>document.activeElement.id),'ai-button');
        });
      }
    }
    await check('AI tools report the selection and preserve selected files', async () => {
      await page.locator('.item-card').first().click();
      const selected=await page.locator('.item-card.selected').getAttribute('data-item-id');
      await page.click('#ai-button');
      assert.equal(await page.textContent('#ai-selection-state'),'1개 자료 선택됨');
      await page.click('#ai-close');
      assert.equal(await page.locator('.item-card.selected').getAttribute('data-item-id'),selected);
    });
    assert.deepEqual(errors,[]);
  } catch (error) {
    errors.push(error.message); console.error(error); process.exitCode=1;
    if(page&&!page.isClosed())await screenshot('ui-design-failure').catch(()=>{});
  } finally {
    fs.writeFileSync(path.join(out,packaged?'ui-design-packaged-results.json':'ui-design-results.json'),JSON.stringify({ version,packaged,verifiedAt:new Date().toISOString(),passed:!errors.length,results,errors },null,2));
    await app?.close();
  }
})();
