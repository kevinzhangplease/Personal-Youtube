// The name, the search box, and that every kind of control looks different from the others.
const { chromium } = require('playwright');
const { BASE, ok, done, get, put, reset, withSettings, open, deviceInit, openParent } = require('../lib/helpers');
const BLUEY = 'UCVzLLZkDuFGAE2BGdBuBNBg';
const rgb = (s) => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);

(async () => {
  const b = await chromium.launch(); await reset();
  const feed = (await (await fetch(`${BASE}/api/feed?ids=${BLUEY}`)).json()).feeds[BLUEY];

  // ---- name
  let { p, ctx } = await open(b);
  ok((await p.title()) === 'Calm YouTube', 'page title is “Calm YouTube”');
  ok((await p.textContent('.brand')).replace(/\s+/g, ' ').trim() === 'Calm YouTube', 'the name is shown at the top left');
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.brand'); await p.waitForTimeout(600);
  ok((await p.url()).endsWith('#/') || (await p.url()).endsWith('/'), 'clicking the name goes home');

  // ---- search
  await p.fill('#searchQ', 'bingo'); await p.waitForSelector('.rpane .shead:has-text("Videos")', { timeout: 20000 }); await p.waitForTimeout(2500);
  ok((await p.url()).includes('#/search/bingo'), 'typing searches (address #/search/bingo)');
  const head = await p.textContent('.hello .date'); ok(/\d+ videos? and \d+ channels? for “bingo”/.test(head), 'result summary: ' + head);
  const titles = await p.locator('.rpane .row:not(.crow) .rtitle').allTextContents();
  ok(titles.length >= 1 && (await p.locator('.rpane .shead:has-text("Videos")').count()) === 1, `video results listed (${titles.length} on this page)`);
  ok((await p.locator('.rpane .crow .rtitle').allTextContents()).some((t) => /Bluey/.test(t)), 'channel results listed (Bluey’s description mentions Bingo)');
  await p.fill('#searchQ', 'zzzxqj'); await p.waitForTimeout(1200);
  ok((await p.textContent('#view')).includes('Nothing found'), 'a search with no match says so kindly');
  await p.fill('#searchQ', 'bingo'); await p.waitForTimeout(1200);
  await p.locator('.rpane .row:not(.crow)').first().click(); await p.waitForSelector('.spread.video');
  ok(await p.locator('.spread.video').count() === 1, 'a result opens its video page');
  await p.goBack(); await p.waitForTimeout(900); ok((await p.inputValue('#searchQ')) === 'bingo', 'Back returns to the results, search still filled in');
  await p.keyboard.press('Escape'); await p.focus('#searchQ'); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  ok((await p.inputValue('#searchQ')) === '', 'Escape clears the box');
  await p.goto(BASE + '/#/'); await p.waitForTimeout(600); await p.keyboard.press('/'); ok(await p.evaluate(() => document.activeElement.id) === 'searchQ', '“/” jumps to the search box');
  await ctx.close();

  // hidden videos never appear in search; the box can be switched off
  const target = feed.find((v) => /bingo/i.test(v.title)) || feed[0]; const key = target.title.split(/\s+/).find((w) => w.length > 5) || 'bluey';
  await put((c) => { c.hidden = [{ videoId: target.id, title: target.title }]; });
  ({ p, ctx } = await open(b, { path: '/#/search/' + encodeURIComponent(target.title.slice(0, 30)), wait: '.hello .date', settle: 3500 }));
  ok(!(await p.locator('.rtitle').allTextContents()).some((t) => t.includes(target.title.slice(0, 20))), 'a hidden video is never found by search');
  await ctx.close(); await reset();
  await withSettings({ search: { on: false } });
  ({ p, ctx } = await open(b, { path: '/#/search/bingo' }));
  ok(await p.locator('#searchForm').isHidden(), 'search switched off in Settings: the box is gone'); ok((await p.textContent('.hello h1')).startsWith('Good'), 'and the address falls back to Today');
  await ctx.close(); await reset();

  // ---- controls look different from each other
  ({ p, ctx } = await open(b)); await openParent(p); await p.click('.ptabs button[data-pane=settings]'); await p.waitForTimeout(500);
  const sw = p.locator('.srow:has-text("Shows per day") .switch').first();
  const style = async (loc) => loc.evaluate((e) => ({ bg: getComputedStyle(e.querySelector('.track')).backgroundColor, checked: e.getAttribute('aria-checked'), label: e.querySelector('.lbl').textContent, knob: e.querySelector('i').getBoundingClientRect().left - e.querySelector('.track').getBoundingClientRect().left }));
  const off = await style(sw); await sw.click(); await p.waitForTimeout(900); const on = await style(p.locator('.srow:has-text("Shows per day") .switch').first());
  ok(off.checked === 'false' && off.label === 'Off' && on.checked === 'true' && on.label === 'On', `switch label and state change: ${off.label} → ${on.label}`);
  const [r1, g1, b1] = rgb(off.bg), [r2, g2, b2] = rgb(on.bg);
  ok(g2 > r2 && g2 > b2 && Math.abs(g2 - g1) + Math.abs(r2 - r1) > 40, `ON is green (${on.bg}), OFF is grey (${off.bg})`);
  ok(on.knob > off.knob + 15, 'and the knob slides right when on');
  ok((await p.locator('#narrOn').getAttribute('aria-checked')) === 'true' && (await p.locator('#narrOn .lbl').textContent()).startsWith('Narration: On'), 'the narration switch is a switch too');
  await p.click('#narrOn'); await p.waitForTimeout(300); ok((await p.locator('#narrOn .lbl').textContent()).startsWith('Narration: Off'), 'and flips to Off');
  await p.click('#narrOn');
  ok((await p.locator('.switch').count()) >= 10, `settings use switches throughout (${await p.locator('.switch').count()})`);
  await ctx.close();

  ({ p, ctx } = await open(b, { path: `/#/channel/${BLUEY}`, wait: '.rhead', init: deviceInit({ watched: { [feed[0].id]: { done: true, t: 0, d: 60 }, [feed[1].id]: { done: false, t: 30, d: 100 } } }), settle: 1500 }));
  const seg = await p.evaluate(() => { const a = document.querySelector('.sortlinks button[aria-pressed=true]'), n = document.querySelector('.sortlinks button[aria-pressed=false]'); return { a: getComputedStyle(a).color, n: getComputedStyle(n).color, aw: getComputedStyle(a).fontWeight, nw: getComputedStyle(n).fontWeight, bg: getComputedStyle(a).backgroundColor }; });
  ok(seg.a !== seg.n && +seg.aw > +seg.nw && /rgba\(0, 0, 0, 0\)|transparent/.test(seg.bg), `selected sort option is darker and bolder, with no heavy box (${seg.a} bold ${seg.aw} vs ${seg.n})`);
  const tags = await p.evaluate(() => { const w = document.querySelector('.tag.watched'), s = document.querySelector('.tag.started'); return w && s ? { w: getComputedStyle(w).color, s: getComputedStyle(s).color, wt: w.textContent, st: s.textContent } : null; });
  ok(tags && tags.w !== tags.s && tags.wt.includes('✓'), `“Watched” (green, ✓) looks different from “Started” (accent): ${tags && tags.wt} / ${tags && tags.st}`);
  const hw = p.locator('.toolbar .ltoggle'); const hwBefore = await hw.getAttribute('aria-checked'); await hw.click(); await p.waitForTimeout(600);
  ok(hwBefore === 'false' && (await p.locator('.toolbar .ltoggle').getAttribute('aria-checked')) === 'true', '“Hide watched” is a switch and turns on');
  ok((await p.locator('.row.done').count()) === 0, 'and hides the watched video');
  await ctx.close();

  // hide watched, with real motion: the row fades away, the rows below rise, and switching off reverses it
  ({ p, ctx } = await open(b, { path: `/#/channel/${BLUEY}`, wait: '.rpane .row', reduced: false, init: deviceInit({ watched: { [feed[0].id]: { done: true, t: 0, d: 60 } } }), settle: 5000 }));
  const topIds = async () => p.locator('.rpane .pgstage .row').evaluateAll((rs) => rs.map((r) => r.getAttribute('href')));
  const before = await topIds(); const y1 = await p.locator('.rpane .row').nth(1).evaluate((e) => e.getBoundingClientRect().top);
  await p.click('.ltoggle'); await p.waitForTimeout(500);
  const op = await p.locator('.row.done').first().evaluate((e) => +getComputedStyle(e).opacity); ok(op < 1 && op > 0, 'Hide watched: the watched video is slowly fading (' + op.toFixed(2) + ')');
  await p.waitForTimeout(550);
  const mid = await p.locator('.rpane .row').nth(1).evaluate((e) => e.getBoundingClientRect().top); ok(mid < y1, 'Hide watched: the videos below are rising to fill the space');
  await p.waitForTimeout(1800);
  ok((await p.locator('.row.done').count()) === 0 && (await topIds()).length >= 2, 'Hide watched: the watched video is gone and the list is full');
  await p.click('.ltoggle'); await p.waitForTimeout(250);
  const back = await p.locator('.row.done').first().evaluate((e) => e.getBoundingClientRect().height);
  await p.waitForTimeout(2600);
  const fullH = await p.locator('.row.done').first().evaluate((e) => e.getBoundingClientRect().height); ok(back < fullH * 0.7, `Show watched again: the space opens gradually (${back.toFixed(0)}px of ${fullH.toFixed(0)}px)`);
  ok(JSON.stringify(await topIds()) === JSON.stringify(before), 'Show watched again: the list is back as it was');
  await ctx.close();

  // ---- thumbnails off
  await withSettings({ thumbs: { on: false } });
  ({ p, ctx } = await open(b));
  ok((await p.locator('.rthumb:visible').count()) === 0 && (await p.locator('.row').count()) > 0, 'thumbnails off: no pictures on the list');
  const cn = await p.locator('.row .chname').first().evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e.closest('.rmeta')).color]);
  ok(cn[0] !== cn[1], 'thumbnails off: channel name is a different colour from the rest of the line');
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video');
  ok((await p.locator('.vstill:visible').count()) === 0 && (await p.locator('.spread.video .chname').count()) === 1, 'thumbnails off: video page has no picture, channel name in colour');
  await ctx.close();
  await withSettings({ thumbs: { on: true } });
  ({ p, ctx } = await open(b));
  ok((await p.locator('.rthumb:visible').count()) > 0, 'thumbnails on again: pictures are back');
  await ctx.close();

  await b.close(); done();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
