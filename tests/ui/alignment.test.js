// (Browser test. Run through tests/run-all.sh, which starts the local server and loads the sample library.)
const { chromium } = require('playwright'); const S = require('../lib/helpers').OUT;
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL ' + m); } };
const ROUTES = [['today', '#/'], ['channel-playlists', '#/channel/UCVzLLZkDuFGAE2BGdBuBNBg/playlists'], ['playlist', '#/playlist/UCVzLLZkDuFGAE2BGdBuBNBg/PLD_4-57QluMc'], ['library', '#/library'], ['channel', '#/channel/UCVzLLZkDuFGAE2BGdBuBNBg'], ['video', null], ['bookmarks', '#/bookmarks']];
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[2560, 1300], [1920, 1080], [1280, 800], [390, 844]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' }); const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await p.goto('http://localhost:3111/'); await p.waitForSelector('.row');
    let firstVideo = await p.locator('.row').first().getAttribute('href');
    for (const [name, hash] of ROUTES) {
      await p.evaluate((x) => { location.hash = x; }, hash || firstVideo); await p.waitForTimeout(500);
      if (/channel|video|playlist/.test(name)) await p.waitForTimeout(2200);
      const flow = w <= 820 || h <= 520;
      const r = await p.evaluate(() => {
        const edge = parseFloat(getComputedStyle(document.querySelector('.book')).paddingLeft);
        const q = (s) => document.querySelector(s), rect = (el) => el.getBoundingClientRect();
        const out = { edge, docW: document.documentElement.scrollWidth, vw: innerWidth, docH: document.documentElement.scrollHeight, vh: innerHeight };
        const lp = q('.lpane'), rp = q('.rpane'), stage = q('.rpane .pgstage');
        if (lp && rp) {
          out.lpLeft = rect(lp).left; out.ratio = rect(rp).width / rect(lp).width; out.same = Math.abs(rect(lp).top - rect(rp).top) < 40;
        }
        if (stage) {
          const sb = rect(stage).bottom + 1, sr = rect(stage).right + 1;
          out.overflow = [...stage.querySelectorAll('.pg:not(.probe) > *')].filter((e) => rect(e).bottom > sb || rect(e).right > sr).length;
        }
        const row = q('.rpane .row');
        if (row) { const cs = getComputedStyle(row); out.pad = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(parseFloat); }
        const cards = [...document.querySelectorAll('.rpane .card')];
        if (cards.length && stage) out.cardRatio = rect(cards[0]).width / rect(stage).width;
        const sel = q('.chitem[aria-current]'); out.selected = !!sel;
        return out;
      });
      const tag = `${w}px ${name}`;
      if (r.lpLeft != null) ok(Math.abs(r.lpLeft - r.edge) <= 1, `${tag}: left pane sits on the page edge (${r.lpLeft.toFixed(1)} vs ${r.edge.toFixed(1)})`);
      if (!flow && r.ratio != null) ok(Math.abs(r.ratio - 2) < 0.03, `${tag}: right pane is 2 × the left (one third : two thirds) (${r.ratio.toFixed(3)})`);
      if (!flow) ok(r.docH <= r.vh + 1, `${tag}: no vertical scrolling (page ${r.docH}px, window ${r.vh}px)`);
      if (!flow && r.overflow != null) ok(r.overflow === 0, `${tag}: nothing spills out of the sheet (${r.overflow} spilled)`);
      if (r.pad) ok(r.pad.every((v) => Math.abs(v - r.pad[0]) < 0.5 || Math.abs(v - r.pad[1]) < 0.5), `${tag}: row padding ${r.pad.join('/')}`);
      if (!flow && r.cardRatio != null) ok(r.cardRatio > 0.44 && r.cardRatio < 0.5, `${tag}: channel card is half the sheet width (${r.cardRatio.toFixed(2)})`);
      if (/^channel|playlist/.test(name)) ok(r.selected || name === 'channel-playlists' || name === 'playlist', `${tag}: current channel is highlighted on the left`);
      ok(r.docW <= r.vw + 1, `${tag}: no sideways scroll`);
    }
    // parent area (library + settings tabs)
    await p.evaluate(() => { location.hash = '#/'; }); await p.waitForTimeout(300);
    await p.click('#btnLock'); await p.waitForSelector('#parent:not([hidden])'); await p.waitForTimeout(400);
    for (const pane of ['library', 'settings']) {
      await p.click(`.ptabs button[data-pane=${pane}]`); await p.waitForTimeout(200);
      const q = await p.evaluate(() => { const edge = parseFloat(getComputedStyle(document.querySelector('.book')).paddingLeft); const L = (s) => { const el = [...document.querySelectorAll(s)].find((e) => e.offsetParent); if (!el) return null; const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().left; };
        return { edge, h1: L('.panel h1'), tabs: document.querySelector('.ptabs button').getBoundingClientRect().left, h2: L('.panel h2'), item: L('.item .name') || L('.panel p'), docW: document.documentElement.scrollWidth, vw: innerWidth }; });
      for (const k of ['h1', 'tabs', 'h2']) if (q[k] != null) ok(Math.abs(q[k] - q.edge) <= 1.5, `${w}px parent/${pane}: ${k} left=${q[k].toFixed(1)} expected ${q.edge.toFixed(1)}`);
      ok(q.docW <= q.vw + 1, `${w}px parent/${pane}: no sideways scroll`);
    }
    await ctx.close();
  }
  console.log(fails ? fails + ' problems' : 'ALIGNMENT AUDIT: all checks pass');
  await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
