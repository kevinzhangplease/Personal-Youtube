// (Browser test. Run through tests/run-all.sh, which starts the local server and loads the sample library.)
const { chromium } = require('playwright'); const S = require('../lib/helpers').OUT;
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
(async () => {
  const b = await chromium.launch();
  for (const [w, hgt, tag] of [[2560, 1300, 'wide'], [1920, 1080, 'tv'], [390, 844, 'phone']]) {
    const p = await (await b.newContext({ viewport: { width: w, height: hgt } })).newPage();
    p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await p.goto('http://localhost:3111/'); await p.waitForSelector('.row'); await p.waitForTimeout(1200);
    const bw = await p.evaluate(() => document.querySelector('.book').getBoundingClientRect().width);
    ok(bw >= w - 2, `${tag}: page uses full width (${Math.round(bw)} of ${w})`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${tag}: no sideways scroll`);
    if (tag === 'tv') {
      // appearance from any page, no lock
      await p.click('#btnTheme'); ok(await p.locator('#themePop').isVisible(), 'appearance opens without parent lock');
      await p.screenshot({ path: S + '/w-pop.png' });
      await p.click('.theme:has-text("Sage")'); await p.waitForTimeout(300);
      ok((await p.evaluate(() => document.documentElement.dataset.theme)) === 'sage', 'theme changes from the popover');
      await p.keyboard.press('Escape'); ok(await p.locator('#themePop').isHidden(), 'Esc closes it');
      await p.click('#nav a[data-route=library]'); await p.waitForSelector('.crow'); await p.click('#btnTheme');
      ok(await p.locator('#themePop').isVisible(), 'also available on the Library page');
      await p.click('.theme:has-text("Paper")'); await p.click('body', { position: { x: 300, y: 600 } });
      ok(await p.locator('#themePop').isHidden(), 'click outside closes it');
      await p.click('#btnLock'); await p.click('.ptabs button[data-pane=settings]');
      ok(await p.locator('.theme').count() === 0 || !(await p.locator('#paneSettings .theme').count()), 'parent Settings no longer has Appearance');
    } else await p.screenshot({ path: `${S}/w-${tag}.png` });
    if (tag === 'tv') { await p.keyboard.press('Escape'); }
    await p.close();
  }
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
