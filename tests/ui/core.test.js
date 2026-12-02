// (Browser test. Run through tests/run-all.sh, which starts the local server and loads the sample library.)
const { chromium } = require('playwright'); const S = require('../lib/helpers').OUT;
const fake = require('fs').readFileSync(require('path').join(__dirname, '../lib/fakeyt.js'), 'utf8');
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.__speed=10;window.__err=0;' + fake }));
  await p.goto('http://localhost:3111/'); await p.waitForSelector('.row');
  ok(await p.locator('h1:has-text("Good")').count() === 1, 'Today greeting');
  ok(await p.locator('.rpane .row').count() <= 6, 'shelf has at most 6');
  // keyboard nav
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
  ok(await p.evaluate(() => document.activeElement.tagName) === 'A', 'arrow keys move focus');
  // go to video page, play
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video');
  ok((await p.url()).includes('#/video/'), 'video page route');
  await p.click('.spread.video .btn:has-text("Play")'); await p.waitForTimeout(800);
  ok(!(await p.locator('#player').isHidden()), 'player opens');
  ok(!(await p.evaluate(() => document.getElementById('cover').className)).includes('on'), 'video visible when playing');
  await p.click('#pBack'); await p.waitForTimeout(300);
  ok(await p.locator('#player').isHidden() && await p.locator('.spread.video').count() === 1, 'Back from player returns to video page');
  ok((await p.textContent('.spread.video .btn')).match(/Continue|Play/) !== null, 'button: ' + (await p.textContent('.spread.video .btn')));
  // play to end
  await p.click('.spread.video .btn'); await p.waitForTimeout(8000);
  ok(await p.locator('#endcard').isVisible(), 'End card after video finishes');
  await p.screenshot({ path: S + '/v2-end.png' });
  await p.click('#endBack'); await p.waitForTimeout(400);
  ok((await p.url()).endsWith('#/') || (await p.url()).endsWith('/'), 'End card -> Today');
  ok(await p.locator('.tag:has-text("Watched")').count() >= 0 && await p.locator('.rpane .row').count() >= 1, 'Today still lists others');
  // library -> channel -> sort
  await p.click('#nav a[data-route=library]'); await p.waitForSelector('.card');
  await p.screenshot({ path: S + '/v2-library.png' });
  await p.locator('.card').first().click(); await p.waitForSelector('.rhead');
  await p.click('.sortlinks button:has-text("Oldest")'); await p.waitForTimeout(200);
  const first = await p.locator('.rmeta').first().textContent();
  await p.click('.sortlinks button:has-text("Most watched")'); await p.waitForFunction(() => !document.body.textContent.includes('Getting the list'));
  ok(await p.locator('.rpane .row').count() >= 2, 'Most watched list loads (first: ' + first.trim() + ')');
  await p.goBack(); await p.waitForTimeout(300);
  ok((await p.url()).includes('#/library'), 'browser back works');
  // limit -> closed screen
  await p.request.put('http://localhost:3111/api/config', { data: { ...(await (await p.request.get('http://localhost:3111/api/config')).json()), dailyMinutes: 1 } });
  await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('kidsvideos.v1') || '{}'); const d = new Date(); m.usage = { date: d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(), secs: 61, extraMins: 0 }; localStorage.setItem('kidsvideos.v1', JSON.stringify(m)); });
  await p.reload(); await p.waitForSelector('#closed:not([hidden])');
  ok(await p.locator('#closed h1').textContent() === 'The library is resting.', 'Closed screen shows when limit reached');
  await p.screenshot({ path: S + '/v2-closed.png' });
  await p.request.put('http://localhost:3111/api/config', { data: { ...(await (await p.request.get('http://localhost:3111/api/config')).json()), dailyMinutes: 0 } });
  // parent area opens without PIN
  await p.reload(); await p.waitForSelector('.card, .row'); await p.click('#btnLock'); await p.waitForSelector('#parent:not([hidden])');
  ok(true, 'parent area opens'); await p.screenshot({ path: S + '/v2-parent.png', fullPage: false });
  await p.click('#pDone'); await p.waitForTimeout(800);
  // phone layout
  const m = await b.newContext({ viewport: { width: 390, height: 844 } }); const mp = await m.newPage();
  await mp.goto('http://localhost:3111/'); await mp.waitForSelector('.row'); await mp.screenshot({ path: S + '/v2-phone.png' });
  ok(await mp.evaluate(() => document.documentElement.scrollWidth <= 391), 'no horizontal scroll on phone');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
