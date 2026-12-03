// Two-pane pages with no scrolling: layout, page fades, library tabs, channel pane. (Run through run-all.sh.)
const { chromium } = require('playwright');
const { BASE, ok, done, put, reset, open } = require('../lib/helpers');
const BLUEY = 'UCVzLLZkDuFGAE2BGdBuBNBg', SCI = 'UCRFIPG2u1DxKLNuE3y2SjHA';

(async () => {
  const b = await chromium.launch(); await reset();
  // two categories so the library has tabs
  await put((c) => { c.categories = [{ id: 'a', name: 'stories' }, { id: 'b', name: 'science' }]; c.channels.find((x) => x.id === SCI).categoryId = 'b'; });

  // ---- Today: greeting on the left, videos on the right
  let { p, ctx } = await open(b, { wait: '.rpane .row' });
  ok(await p.locator('.lpane h1').count() === 1 && (await p.textContent('.lpane')).match(/\d{1,2}/) !== null, 'Today: greeting and date are in the left pane');
  ok(await p.locator('.rpane .row').count() >= 1 && await p.locator('.lpane .row').count() === 0, 'Today: the videos are in the right pane');
  const sz = await p.evaluate(() => { const l = document.querySelector('.lpane').getBoundingClientRect(), r = document.querySelector('.rpane').getBoundingClientRect(); return { l: l.width, r: r.width, scroll: document.documentElement.scrollHeight - innerHeight }; });
  ok(Math.abs(sz.r / sz.l - 2) < 0.03, `Today: right pane is twice the left (${(sz.r / sz.l).toFixed(3)})`);
  ok(sz.scroll <= 1, 'Today: page does not scroll');
  await ctx.close();

  // ---- Library: categories as tabs on the left, channel cards (half width) on the right
  ({ p, ctx } = await open(b, { path: '/#/library', wait: '.card' }));
  ok(await p.locator('.lpane .vtab').count() === 2, 'Library: two category tabs on the left');
  ok((await p.getAttribute('.vtab >> nth=0', 'aria-selected')) === 'true', 'Library: first category is selected');
  const t1 = await p.locator('.card .rtitle').allTextContents(); ok(t1.length === 1 && /Bluey/.test(t1[0]), 'Library: right pane shows that category’s channels as cards: ' + t1.join('|'));
  await p.click('.vtab >> nth=1'); await p.waitForTimeout(500);
  const t2 = await p.locator('.card .rtitle').allTextContents(); ok(t2.length === 1 && /SciShow/.test(t2[0]), 'Library: clicking a tab changes the cards: ' + t2.join('|'));
  ok((await p.getAttribute('.vtab >> nth=1', 'aria-selected')) === 'true', 'Library: clicked tab is highlighted');
  const cw = await p.evaluate(() => { const c = document.querySelector('.card').getBoundingClientRect(), s = document.querySelector('.rpane .pgstage').getBoundingClientRect(); return c.width / s.width; });
  ok(cw > 0.44 && cw < 0.5, `Library: a card is half the width of the right pane (${cw.toFixed(2)})`);

  // ---- choosing a channel: its category's channels move to the left, selected one highlighted, videos on the right
  await p.click('.vtab >> nth=0'); await p.waitForTimeout(400);
  await p.locator('.card').first().click(); await p.waitForSelector('.chitem'); await p.waitForTimeout(500);
  ok(await p.locator('.lpane .chitem').count() >= 1 && (await p.textContent('.lpane .chitem[aria-current]')).includes('Bluey'), 'Channel: the category’s channels are on the left with Bluey highlighted');
  ok(await p.locator('.rpane .row').count() >= 1 && (await p.textContent('.rhead h1')).includes('Bluey'), 'Channel: its videos are on the right');
  await ctx.close();

  // ---- two channels in one category: switching from the left pane
  await put((c) => { c.channels.find((x) => x.id === SCI).categoryId = 'a'; });
  ({ p, ctx } = await open(b, { path: '/#/channel/' + BLUEY, wait: '.chitem' }));
  ok(await p.locator('.lpane .chitem').count() === 2, 'Channel: both channels of the category are listed on the left');
  await p.click('.chitem:not([aria-current])'); await p.waitForTimeout(800);
  ok((await p.textContent('.rhead h1')).includes('SciShow') && (await p.textContent('.lpane .chitem[aria-current]')).includes('SciShow'), 'Channel: picking another channel on the left switches the right pane and the highlight');
  await ctx.close();

  // ---- page turning (with real motion): the page folds up and unfolds, keys work, Back button remembers the page
  ({ p, ctx } = await open(b, { path: '/#/channel/' + BLUEY, wait: '.rpane .row', reduced: false, settle: 1500 }));
  const num = () => p.textContent('.rpane .pgnum');
  const first = () => p.locator('.rpane .pgstage .row .rtitle').first().textContent();
  const n0 = await num(); ok(/Page 1 of \d+/.test(n0) && !/of 1$/.test(n0), 'Pages: a long list is cut into pages: ' + n0);
  const total = +n0.match(/of (\d+)/)[1];
  ok(await p.locator('.rpane .pgstage .row').count() < 15, 'Pages: only a page worth of rows is shown at once');
  const t0 = await first();
  await p.click('.rpane .turn'); await p.waitForTimeout(350);
  ok(await p.evaluate(() => document.querySelector('.rpane .pgstage').getAnimations().some((a) => a.playState === 'running')), 'Pages: the old page is folding up (accordion)');
  await p.waitForTimeout(450);
  ok(await p.locator('.rpane .paged.turning').count() === 1, 'Pages: then the new page unfolds from the top');
  const op = await p.evaluate(() => [...document.querySelectorAll('.rpane .pg > *')].map((e) => +getComputedStyle(e).opacity));
  ok(op.length > 1 && op.some((o) => o < 1), 'Pages: its items are fading in (not all visible yet)');
  await p.waitForTimeout(2800);
  ok((await num()) === 'Page 2 of ' + total && (await first()) !== t0 && await p.locator('.rpane .paged.turning').count() <= 1, 'Pages: now on page 2 with different videos');
  await p.keyboard.press('PageUp'); await p.waitForTimeout(3300);
  ok((await first()) === t0, 'Pages: PageUp goes back to page 1');
  await p.keyboard.press('PageDown'); await p.waitForTimeout(3300);
  await p.keyboard.press('PageDown'); await p.waitForTimeout(3300);
  ok((await num()) === 'Page 3 of ' + total, 'Pages: PageDown twice reaches page 3');
  const t3 = await first();
  await p.locator('.rpane .row').first().click(); await p.waitForSelector('.spread.video'); await p.waitForTimeout(1500);
  await p.goBack(); await p.waitForSelector('.rpane .row'); await p.waitForTimeout(1500);
  ok((await num()) === 'Page 3 of ' + total && (await first()) === t3, 'Pages: Back from a video returns to the same page');
  // last page: Turn the page disabled, Back enabled
  for (let i = 3; i < total; i++) { await p.keyboard.press('PageDown'); await p.waitForTimeout(3300); }
  ok(await p.locator('.rpane .turn').isDisabled() && await p.locator('.rpane button[aria-label="Previous page"]').isEnabled(), 'Pages: on the last page “Turn the page” is off');
  ok(await p.evaluate(() => document.documentElement.scrollHeight - innerHeight) <= 1, 'Pages: the browser page never scrolls');
  await ctx.close();

  // ---- Videos <-> Playlists: the sheet and title stay, only the content below folds up and unfolds
  ({ p, ctx } = await open(b, { path: '/#/channel/' + BLUEY, wait: '.rpane .row', reduced: false, settle: 1500 }));
  await p.evaluate(() => { document.querySelector('.lpane').dataset.same = '1'; document.querySelector('.rhead .chtitle').dataset.same = '1'; });
  await p.click('.ctabs a:has-text("Playlists")'); await p.waitForTimeout(250);
  ok(await p.evaluate(() => document.querySelector('.lpane').dataset.same === '1' && document.querySelector('.rhead .chtitle').dataset.same === '1' && !document.querySelector('.lpane').classList.contains('slide-in')), 'Tabs: the left pane and channel title are the very same elements, untouched');
  ok(await p.locator('#ghosts .ghost-content').count() === 1 && await p.locator('#ghosts .ghost').count() === 0 && await p.locator('#view .rpane.enter').count() === 0, 'Tabs: only the content folds up; the sheet and title do not animate');
  await p.waitForTimeout(3500);
  ok(await p.locator('.rpane .plrow').count() > 0 && await p.locator('#ghosts > *').count() === 0, 'Tabs: the playlists have arrived');
  await ctx.close();

  // ---- no lingering or flashing: change page twice in quick succession, then watch it settle
  ({ p, ctx } = await open(b, { path: '/#/library', wait: '.card', reduced: false, settle: 800 }));
  await p.locator('.card').first().click(); await p.waitForTimeout(300);
  await p.click('.chitem:not([aria-current])'); await p.waitForTimeout(200);
  const ghostInfo = await p.evaluate(() => [...document.querySelectorAll('#ghosts > *')].map((g) => ({ enter: g.classList.contains('enter') || g.classList.contains('reveal'), anims: g.querySelectorAll('.reveal, .enter, .turning').length })));
  ok(ghostInfo.every((g) => !g.enter && g.anims === 0), 'Quick clicks: the folding copy of the old page is a still picture (no half-finished animations replaying)');
  await p.waitForTimeout(3800);
  ok(await p.locator('#ghosts > *').count() === 0 && (await p.textContent('.rhead h1')).includes('SciShow') && await p.evaluate(() => [...document.querySelectorAll('.rpane .pg > *')].every((e) => +getComputedStyle(e).opacity === 1)), 'Quick clicks: after the animation only the new page is left, fully shown');
  // the page must not rebuild itself (and replay its fades) when its size changes by a few pixels
  const same = await p.evaluate(async () => { const row = document.querySelector('.rpane .pg > *'); const stage = document.querySelector('.rpane .pgstage'); stage.style.marginBottom = '3px'; await new Promise((r) => setTimeout(r, 400)); const row2 = document.querySelector('.rpane .pg > *'); stage.style.marginBottom = ''; return row === row2; });
  ok(same, 'A small size change does not rebuild the page');
  await ctx.close();

  // ---- phones: one column that scrolls (no flipping)
  const m = await b.newContext({ viewport: { width: 390, height: 844 } }); const mp = await m.newPage();
  await mp.goto(BASE + '/#/channel/' + BLUEY); await mp.waitForSelector('.rpane .row'); await mp.waitForTimeout(1200);
  ok(await mp.locator('.rpane .pager:visible').count() === 0 && await mp.locator('.rpane .row').count() > 8, 'Phone: no page flipping, the whole list is there');
  ok(await mp.evaluate(() => document.documentElement.scrollHeight > innerHeight && document.documentElement.scrollWidth <= 391), 'Phone: scrolls down, not sideways');
  await m.close();

  await reset(); await put((c) => { c.categories = [{ id: 'a', name: 'stories' }]; c.channels.forEach((x) => { x.categoryId = 'a'; }); });
  await b.close(); done();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
