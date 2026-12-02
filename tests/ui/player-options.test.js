// (Browser test. Run through tests/run-all.sh, which starts the local server and loads the sample library.)
const { chromium } = require('playwright'); const S = require('../lib/helpers').OUT;
const fake = require('fs').readFileSync(require('path').join(__dirname, '../lib/fakeyt.js'), 'utf8');
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await p.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.__speed=1;window.__err=0;' + fake }));
  await p.goto('http://localhost:3111/'); await p.waitForSelector('.row');
  const titles = (await p.locator('.rtitle').allTextContents()).join(' ');
  ok(!/\p{Extended_Pictographic}/u.test(titles), 'no emoji in any list title: ' + titles.slice(0, 80));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video');
  ok(!/\p{Extended_Pictographic}/u.test(await p.textContent('.rhead h1')), 'no emoji on the video page title');
  await p.click('.spread.video .btn'); await p.waitForTimeout(900);
  ok(!/\p{Extended_Pictographic}/u.test(await p.textContent('#title')), 'no emoji in the player title');
  const calls = () => p.evaluate(() => window.__calls || []);
  await p.click('#cCC'); await p.waitForTimeout(200);
  ok((await calls()).includes('load:captions') && (await p.getAttribute('#cCC', 'aria-pressed')) === 'true', 'CC button turns captions on');
  await p.keyboard.press('c'); await p.waitForTimeout(200);
  ok((await calls()).includes('unload:captions') && (await p.getAttribute('#cCC', 'aria-pressed')) === 'false', 'C key turns captions off');
  await p.keyboard.press('c');
  await p.click('#cOpts'); ok(await p.locator('#optsPanel').isVisible(), 'Options panel opens');
  ok(await p.locator('#ccLangRow').isVisible(), 'language list shown when captions are on');
  await p.selectOption('#ccLang', 'fr'); ok((await calls()).some((c) => c.includes('languageCode') && c.includes('fr')), 'language choice applied');
  await p.click('#rateSeg button:has-text("1.5")'); ok((await calls()).includes('rate:1.5'), 'speed 1.5x applied');
  await p.screenshot({ path: S + '/o-panel.png' });
  await p.waitForTimeout(3500); ok(await p.evaluate(() => document.getElementById('player').classList.contains('ui')), 'controls stay up while Options is open');
  await p.keyboard.press('Escape'); ok(await p.locator('#optsPanel').isHidden() && !(await p.locator('#player').isHidden()), 'Esc closes Options, not the video');
  await p.click('#pBack');
  // remembered on the next video
  await p.evaluate(() => { window.__calls = []; });
  await p.click('.spread.video .btn'); await p.waitForTimeout(900);
  const c2 = await calls();
  ok(c2.includes('load:captions') && c2.includes('rate:1.5'), 'captions + speed remembered for the next video');
  await p.keyboard.press('Backspace');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
