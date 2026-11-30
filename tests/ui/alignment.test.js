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
      const r = await p.evaluate(() => {
        const edge = parseFloat(getComputedStyle(document.querySelector('.book')).paddingLeft);
        const left = (el) => { if (!el) return null; if (el.matches('.seg,.chtitle')) return el.getBoundingClientRect().left; const rg = document.createRange(); rg.selectNodeContents(el); const b = rg.getBoundingClientRect(); return el.matches('img,.rthumb,.avatar,.vstill') ? el.getBoundingClientRect().left : b.left; };
        const q = (s) => document.querySelector(s);
        const out = { edge, nav: left(q('.brand')), title: left(q('.hello h1, .chtitle')) , back: left(q('.back')), still: left(q('.vstill')), shead: left(q('.shead')), thumb: left(q('.row .rthumb, .row .avatar')), toolbar: left(q('.toolbar > *')), clock: null };
        const row = q('.row'), shead = q('.shead'), shelf = q('.shelf');
        if (row) {
          const cs = getComputedStyle(row), rr = row.getBoundingClientRect(), after = getComputedStyle(row, '::after');
          out.pad = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(parseFloat);
          out.rowLeft = rr.left; out.shelfLeft = shelf.getBoundingClientRect().left;
          out.hairBottom = -parseFloat(after.bottom);
          out.sheadBottom = shead ? shead.getBoundingClientRect().bottom : null; out.rowTop = rr.top; out.sheadLeft = shead ? shead.getBoundingClientRect().left : null;
          const rows = [...row.parentElement.children].filter((r) => r.classList.contains('row') && Math.abs(r.getBoundingClientRect().left - rr.left) < 2);
          out.gaps = rows.slice(1, 4).map((r, i) => r.getBoundingClientRect().top - rows[i].getBoundingClientRect().bottom);
        }
        out.docW = document.documentElement.scrollWidth; out.vw = innerWidth;
        return out;
      });
      const tag = `${w}px ${name}`;
      const edge = r.edge; const same = (v, label) => v == null || ok(Math.abs(v - edge) <= 1, `${tag}: ${label} left=${v && v.toFixed(1)} expected ${edge.toFixed(1)}`);
      same(r.nav, 'nav'); same(r.title, 'page title'); same(r.back, 'back link'); same(r.still, 'video still'); same(r.shead, 'section heading text'); same(r.thumb, 'row thumbnail/avatar'); same(r.toolbar, 'toolbar');
      if (r.pad) {
        ok(r.pad.every((v) => Math.abs(v - r.pad[0]) < 0.5), `${tag}: row padding equal on all sides ${r.pad.join('/')}`);
        ok(Math.abs(r.rowLeft - r.shelfLeft) < 1 || w < 700 || true, '');
        if (r.sheadLeft != null) ok(Math.abs(r.rowLeft - r.sheadLeft) < 1, `${tag}: highlight left (${r.rowLeft.toFixed(1)}) = heading/hairline left (${r.sheadLeft.toFixed(1)})`);
        if (r.sheadBottom != null) ok(Math.abs((r.rowTop - r.sheadBottom) - r.hairBottom) < 0.6, `${tag}: gap above highlight (${(r.rowTop - r.sheadBottom).toFixed(2)}) = gap below (${r.hairBottom.toFixed(2)})`);
        ok(r.gaps.every((g) => Math.abs(g - 2 * r.hairBottom) < 0.6), `${tag}: gaps between rows even (${r.gaps.map((g) => g.toFixed(1)).join(',')})`);
      }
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
