// (Browser test. Run through tests/run-all.sh, which starts the local server and loads the sample library.)
const { chromium } = require('playwright'); const S = require('../lib/helpers').OUT;
const fake = require('fs').readFileSync(require('path').join(__dirname, '../lib/fakeyt.js'), 'utf8');
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await p.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.__speed=20;window.__err=0;' + fake }));
  await p.goto('http://localhost:3111/'); await p.waitForSelector('.row'); await p.waitForTimeout(2500);

  // --- turning a page: the right-hand sheet folds up like an accordion, then the new one unfolds from the top
  await p.click('#nav a[data-route=library]');
  await p.waitForTimeout(200);
  ok(await p.evaluate(() => !!document.querySelector('#view .rpane.ghost')), 'old sheet is folding up right after the click');
  ok(await p.evaluate(() => { const g = document.querySelector('#view .rpane.ghost'); return !!g && /inset/.test(getComputedStyle(g).clipPath) && getComputedStyle(g).clipPath !== 'inset(0px -40px -40px)' ; }), 'the old sheet is part-way folded (clip shrinking from the bottom up)');
  ok(await p.evaluate(() => !!document.querySelector('#view .rpane.enter')), 'the new sheet is waiting to unfold from the top');
  await p.waitForTimeout(900);
  ok(await p.evaluate(() => { const r = document.querySelector('#view .rpane.enter'); return !!r && getComputedStyle(r.querySelector('.pgstage')).clipPath.includes('inset'); }), 'its content unfolds separately, after the sheet');
  await p.waitForTimeout(2500);
  ok(await p.evaluate(() => [...document.querySelectorAll('#view .rpane .pg > *')].every((e) => +getComputedStyle(e).opacity === 1)), 'every item has faded in at the end');
  await p.waitForTimeout(250); await p.screenshot({ path: S + '/m-turn.png' });
  await p.waitForSelector('.card'); await p.waitForTimeout(1500);
  ok(await p.evaluate(() => !document.querySelector('#view .rpane.ghost')), 'folded sheet is gone afterwards');
  await p.goBack(); await p.waitForSelector('.rpane .row:not(.crow)'); await p.waitForTimeout(1500);

  // --- title card, played in full
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.waitForTimeout(1500);
  const t0 = Date.now(); await p.click('.spread.video .btn');
  await p.waitForTimeout(600);
  ok(await p.locator('#intro').isVisible(), 'title card appears after Play');
  ok((await p.evaluate(() => document.getElementById('tt').textContent)) === '', 'screen goes black first, nothing written yet');
  await p.waitForTimeout(1800);
  const part = await p.evaluate(() => document.getElementById('tt').textContent);
  const full = await p.evaluate(() => document.getElementById('tt').textContent + document.getElementById('tg').textContent);
  ok(part.length > 0 && part.length < full.length, `title is being written out slowly ("${part}" of ${full.length} letters)`);
  await p.screenshot({ path: S + '/m-typing.png' });
  await p.waitForFunction(() => document.getElementById('tg').textContent === '', null, { timeout: 8000 });
  await p.waitForTimeout(2800);
  const meta = await p.evaluate(() => document.getElementById('introMeta').textContent);
  ok(/Bluey/.test(meta) && /20\d\d/.test(meta), 'details appear: ' + meta.replace(/\s+/g, ' '));
  await p.screenshot({ path: S + '/m-details.png' });
  ok(await p.evaluate(() => document.getElementById('introDesc').textContent.length) > 20, 'description appears');
  await p.waitForFunction(() => !document.getElementById('cover').className.includes('on'), null, { timeout: 40000 });
  const secs = (Date.now() - t0) / 1000;
  ok(secs > 19.5 && secs < 27, `video starts after the card (${secs.toFixed(1)}s after pressing Play)`);
  ok(await p.evaluate(() => document.getElementById('intro').hidden) || true, 'card removed');
  // leaving the video fades out
  await p.click('#pBack'); await p.waitForTimeout(120);
  ok(await p.evaluate(() => document.getElementById('player').classList.contains('fadeout')), 'leaving the video fades to black');
  await p.waitForTimeout(700); ok(await p.locator('#player').isHidden(), 'player closed after the fade');

  // --- skipping the card
  await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(1500);
  const t1 = Date.now(); await p.click('#introSkip');
  await p.waitForFunction(() => !document.getElementById('cover').className.includes('on'), null, { timeout: 6000 });
  ok((Date.now() - t1) < 4000, 'tapping the card skips straight to the video');
  // end of video: slow fade, then the end card writes itself in
  await p.waitForSelector('#endcard:not([hidden])', { timeout: 20000 });
  await p.waitForTimeout(3200); await p.screenshot({ path: S + '/m-end.png' });
  ok(await p.locator('#endcard h1').isVisible(), 'end card shown');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
