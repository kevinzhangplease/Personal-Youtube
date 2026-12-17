// The December 2026 design review: picture fallbacks, video page, phone layout, icons, in-app questions with Undo,
// timer face, search magnifier on phones, hold to skip the break, hold Parent on the resting screen, end-card heading.
// Uses a stand-in channel feed (so it runs even when YouTube is slow), plus the stand-in player.
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const { BASE, OUT, ok, done, get, put, reset, withSettings } = require('../lib/helpers');
const fake = fs.readFileSync(path.join(__dirname, '..', 'lib', 'fakeyt.js'), 'utf8');

const feedsFor = (ids) => ({ feeds: Object.fromEntries(ids.map((id, c) => [id, Array.from({ length: 6 }, (_, i) => ({
  id: 'vid' + String(c).padStart(3, '0') + 'x' + i + 'yz', title: ['A Walk in the Woods', 'Counting Snowflakes', 'The Quiet Cricket', 'Why Is the Sky Blue?', 'Making Music with Pots', 'Bingo at the Beach'][i],
  published: new Date(Date.now() - (i * 2 + c) * 36e5 * 7).toISOString(), views: 1000 - i, channelId: id, author: '',
  description: 'A gentle story about friendship and trying new things.' }))])) });

async function open(b, { phone = false, path: p = '/', dur = 60, init = '' } = {}) {
  const ctx = await b.newContext({ ...(phone ? devices['iPhone 13'] : { viewport: { width: 1440, height: 900 } }), reducedMotion: 'reduce' });
  await ctx.addInitScript("try{localStorage.setItem('kidsvideos.theme','paper')}catch(e){}" + init);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('dialog', (d) => { console.log('FAIL a browser pop-up appeared: ' + d.message()); d.dismiss(); });
  await page.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.__speed=20;window.__dur=${dur};window.__err=0;` + fake }));
  await page.route('**/api/feed**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(feedsFor((new URL(r.request().url()).searchParams.get('ids') || '').split(',').filter(Boolean))) }));
  await page.route('**/api/refresh**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await page.route('https://yt3.googleusercontent.com/**', (r) => r.fulfill({ status: 404, body: '' }));   // every channel picture fails
  await page.goto(BASE + p); await page.waitForSelector('#view h1', { timeout: 30000 }); await page.waitForTimeout(900);
  return { p: page, ctx };
}

(async () => {
  const b = await chromium.launch();
  await reset();
  // give every channel a picture address (they will all fail to load)
  await put((c) => { c.channels.forEach((ch) => { ch.avatar = 'https://yt3.googleusercontent.com/abc=s900-c-k-c0x00ffffff-no-rj'; }); });
  let { p, ctx } = await open(b, { path: '/#/library' });

  // 1. pictures that can't load become letter tiles, and small copies are asked for
  await p.waitForTimeout(800);
  ok((await p.locator('.card img.avatar').count()) === 0 && (await p.locator('.card .avatar.blank span').count()) > 0, 'channel pictures that fail show a letter tile, not a broken image');
  const req = await p.evaluate(() => import('/js/ui.js').then((m) => m.smallAvatar('https://yt3.googleusercontent.com/abc=s900-c-k-c0x00ffffff-no-rj')));
  ok(req.includes('=s176-'), 'a small copy of the picture is asked for (' + req.slice(-30) + ')');

  // 2. video page: the picture plays, Play button with an icon
  await p.goto(BASE + '/#/channel/UCVzLLZkDuFGAE2BGdBuBNBg'); await p.waitForSelector('#view a.row');
  const href = await p.getAttribute('#view a.row', 'href');
  await p.goto(BASE + '/' + href); await p.waitForSelector('.vplay');
  ok(await p.locator('.vplay .vmark svg').isVisible() && (await p.locator('.lpane .btn.big svg').count()) === 1, 'video page: play mark on the picture and a bigger Play button');
  const order = await p.evaluate(() => { const l = [...document.querySelector('.lpane').children]; return l.indexOf(document.querySelector('.lpane .actions')) - l.indexOf(document.querySelector('.lpane .vplay')); });
  ok(order === 1, 'the Play button sits right under the picture');
  await p.click('.vplay'); await p.waitForSelector('#player:not([hidden])');
  ok(true, 'tapping the picture opens the player');
  await p.mouse.move(500, 400);
  ok((await p.locator('#cPlay svg, #cMute svg, #cFull svg, #cBack10 svg, #cFwd10 svg').count()) === 5, 'player buttons are drawn icons');
  ok(!/[⏸▶🔊🔇⛶]/u.test(await p.textContent('#row')), 'no emoji or font symbols left in the player bar');
  await p.click('#pBack'); await p.waitForTimeout(600);
  await ctx.close();

  // 3–6, 12: phones
  ({ p, ctx } = await open(b, { phone: true }));
  const top = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return Math.abs(r('.brand').top - r('#btnLock').top) < 20; });
  ok(top, 'phone: brand and buttons share one line');
  ok(await p.locator('#searchForm').isHidden() && await p.locator('#btnSearch').isVisible(), 'phone: search is a magnifier');
  await p.click('#btnSearch'); await p.waitForTimeout(400);
  ok(await p.locator('#searchQ').isVisible() && await p.evaluate(() => document.activeElement.id === 'searchQ'), 'tapping it unfolds the box, ready to type');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(await p.locator('#searchForm').isHidden(), 'Escape folds it away again');
  // no line of a row's details starts with a stray dot: the dot of an item that starts a line sits in the clipped-off strip
  const stray = await p.evaluate(() => [...document.querySelectorAll('.rmeta.dots')].some((m) => {
    const left = m.getBoundingClientRect().left;
    return getComputedStyle(m).clipPath === 'none' || [...m.children].some((k) => k.getBoundingClientRect().left < left - 1);
  }));
  ok(!stray, 'phone: details lines never start with a stray dot');
  const small = await p.evaluate(() => [...document.querySelectorAll('#nav a, #topright button')].filter((e) => e.offsetParent).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).map((e) => e.textContent.trim() || e.id));
  ok(small.length === 0, 'phone: top bar targets are at least 44px ' + small.join(','));
  await p.goto(BASE + '/#/library'); await p.waitForSelector('.vtab'); await p.waitForTimeout(500);
  const pills = await p.evaluate(() => [...document.querySelectorAll('.vtab')].every((t) => getComputedStyle(t).borderTopStyle !== 'none' && parseFloat(getComputedStyle(t).borderTopWidth) > 0 && t.getBoundingClientRect().height >= 44));
  ok(pills, 'phone: every category tab looks tappable and is at least 44px');
  await p.goto(BASE + '/#/channel/UCVzLLZkDuFGAE2BGdBuBNBg'); await p.waitForSelector('.chitem'); await p.waitForTimeout(500);
  const chips = await p.evaluate(() => [...document.querySelectorAll('.lpane .chitem')].every((c) => c.getBoundingClientRect().right <= window.innerWidth));
  ok(chips, 'phone: the category’s channels wrap instead of running off the screen');
  const href2 = await p.getAttribute('#view a.row', 'href');
  await p.goto(BASE + '/' + href2); await p.waitForSelector('.lpane .vhead h1');
  const before = await p.evaluate(() => document.querySelector('.lpane .vhead').compareDocumentPosition(document.querySelector('.lpane .vplay')) & Node.DOCUMENT_POSITION_FOLLOWING);
  ok(!!before, 'phone video page: the title comes before the picture and Play');
  await p.screenshot({ path: path.join(OUT, 'refine-phone-video.png') });
  await ctx.close();

  // 8. parent: Remove is immediate with Undo; questions are in-app panels
  ({ p, ctx } = await open(b));
  await p.click('#btnLock'); await p.waitForSelector('#parent:not([hidden])');
  const ids = (await get()).channels.map((c) => c.id).join();
  await p.locator('#chList .item').first().locator('button.danger').click(); await p.waitForTimeout(900);
  ok((await get()).channels.length === ids.split(',').length - 1 && await p.locator('.toast-undo').isVisible(), 'Remove channel: gone at once, with an Undo note');
  await p.click('.toast-undo'); await p.waitForTimeout(900);
  ok((await get()).channels.map((c) => c.id).join() === ids, 'Undo puts the channel back where it was');
  await p.locator('select[aria-label="Review mode"]').first().selectOption('review'); await p.waitForSelector('.dlg');
  ok(await p.locator('.dlg[role=alertdialog]').isVisible(), 'Review first asks in the app’s own panel');
  await p.keyboard.press('ArrowRight'); ok(await p.evaluate(() => document.activeElement.closest('.dlg') !== null), 'arrow keys move between its buttons (TV remote)');
  await p.evaluate(() => window.tvBack()); await p.waitForTimeout(300);
  ok((await p.locator('.dlg').count()) === 0, 'the remote’s Back button closes the panel');
  await p.locator('select[aria-label="Review mode"]').first().selectOption('auto'); await p.waitForTimeout(600);
  await ctx.close();

  // 10, 13, 15: timer face; end card; hold to skip the break
  await reset(); await withSettings({ breaks: { on: true, minutes: 1 } });
  await put((c) => { c.dailyMinutes = 30; });
  ({ p, ctx } = await open(b, { dur: 4 }));
  ok(await p.evaluate(() => { const e = document.querySelector('.pie'); return !!e && getComputedStyle(e, '::before').content !== 'none'; }), 'Today: the time left is a timer face with ticks');
  await p.goto(BASE + '/#/channel/UCVzLLZkDuFGAE2BGdBuBNBg'); await p.waitForSelector('#view a.row');
  await p.goto(BASE + '/' + await p.getAttribute('#view a.row', 'href')); await p.waitForSelector('.vplay');
  await p.click('.lpane .btn.big'); await p.waitForSelector('#endcard:not([hidden])', { timeout: 30000 }); await p.waitForTimeout(500);
  ok(await p.locator('#endHeading.long').count() === 1, 'end card: the long message uses the calmer heading size');
  ok((await p.textContent('#breakSkip')).includes('Hold'), 'no PIN: the skip button asks to be held');
  await p.click('#breakSkip'); await p.waitForTimeout(400);
  ok(await p.locator('#breakBox').isVisible(), 'a quick tap does not skip the break');
  const bb = await p.locator('#breakSkip').boundingBox();
  await p.mouse.move(bb.x + 15, bb.y + 10); await p.mouse.down(); await p.waitForTimeout(1000); await p.mouse.up(); await p.waitForTimeout(300);
  ok(await p.locator('#breakBox').isVisible(), 'letting go early cancels');
  await p.mouse.down(); await p.waitForTimeout(3300); await p.mouse.up(); await p.waitForTimeout(500);
  ok(await p.locator('#breakBox').isHidden() && await p.locator('#endBack').isVisible(), 'holding for 3 seconds skips the break');
  await ctx.close();

  // Quiet time: with the PIN off, the Parent button on the resting screen has to be held for 3 seconds
  for (const phone of [false, true]) {
    const tag = phone ? 'phone' : 'desktop';
    await reset(); await withSettings({ quiet: { on: true, ranges: [{ from: '00:00', to: '23:59' }] } });
    ({ p, ctx } = await open(b, { phone }));
    ok(await p.locator('#closed').isVisible(), tag + ': quiet time shows the resting screen');
    ok(await p.locator('#tuParent').isVisible() && (await p.textContent('#tuParent')).includes('Hold'), tag + ': no PIN: the resting screen offers a Parent button to hold');
    await p.click('#tuParent'); await p.waitForTimeout(400);
    ok(await p.locator('#parent').isHidden() && await p.locator('#closed').isVisible(), tag + ': a quick tap does not open parent settings');
    const rb = await p.locator('#tuParent').boundingBox();
    await p.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2); await p.mouse.down(); await p.waitForTimeout(1000); await p.mouse.up(); await p.waitForTimeout(300);
    ok(await p.locator('#parent').isHidden(), tag + ': letting go early cancels');
    await p.mouse.down(); await p.waitForTimeout(3300); await p.mouse.up(); await p.waitForTimeout(600);
    ok(await p.locator('#parent').isVisible() && await p.locator('#closed').isHidden(), tag + ': holding for 3 seconds opens parent settings');
    if (!phone) await p.screenshot({ path: path.join(OUT, 'refine-rest-parent.png') });
    await p.click('#pDone'); await p.waitForTimeout(800);
    ok(await p.locator('#parent').isHidden() && await p.locator('#closed').isVisible(), tag + ': Done in parent settings brings the resting screen back');
    await ctx.close();
  }

  await reset();
  await b.close();
  done();
})();
