// (Browser test. Run through tests/run-all.sh, which starts the local server and loads the sample library.)
const { chromium } = require('playwright'); const S = require('../lib/helpers').OUT;
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await p.addInitScript(() => localStorage.setItem('kidsvideos.theme', 'paper'));
  await p.goto('http://localhost:3111/#/channel/UCVzLLZkDuFGAE2BGdBuBNBg'); await p.waitForSelector('.chhead'); await p.waitForTimeout(1800);
  ok(await p.locator('.ctabs a').count() === 2, 'channel page has Videos and Playlists tabs');
  ok((await p.getAttribute('.ctabs a:has-text("Videos")', 'aria-current')) === 'page', 'Videos tab is current');
  await p.click('.ctabs a:has-text("Playlists")');
  await p.waitForTimeout(150);
  ok(await p.evaluate(() => document.getElementById('view').dataset.dir) === 'same', 'switching tabs fades in place (no sideways slide)');
  await p.waitForSelector('.plrow', { timeout: 20000 }); await p.waitForTimeout(1500);
  const n = await p.locator('.plrow').count(); ok(n >= 5, `playlists listed (${n})`);
  const titles = await p.locator('.plrow .rtitle').allTextContents(); ok(!titles.some((t) => /\p{Extended_Pictographic}/u.test(t)), 'playlist titles have no emoji: ' + titles[0]);
  ok((await p.getAttribute('.ctabs a:has-text("Playlists")', 'aria-current')) === 'page' && (await p.getAttribute('#nav a[data-route=library]', 'aria-current')) === 'page', 'Playlists tab + Library nav highlighted');
  await p.screenshot({ path: S + '/pl-list.png' });
  await p.locator('.plrow').first().click(); await p.waitForSelector('.row:not(.plrow)', { timeout: 20000 }); await p.waitForTimeout(1800);
  ok((await p.url()).includes('#/playlist/UCVzLLZkDuFGAE2BGdBuBNBg/PL'), 'playlist page route');
  const vcount = await p.locator('.shelf .row').count(); ok(vcount >= 3, `playlist shows its videos (${vcount})`);
  console.log('   heading:', (await p.textContent('.chhead h1')).trim(), '|', (await p.textContent('.chhead .date')).trim(), '|', (await p.textContent('.end')).trim());
  await p.screenshot({ path: S + '/pl-page.png' });
  await p.locator('.shelf .row').first().click(); await p.waitForSelector('.vpage'); await p.waitForTimeout(1200);
  ok(await p.locator('.vinfo h1').count() === 1, 'a video from a playlist opens its own page');
  ok((await p.textContent('.vpage .btn')).trim() === 'Play', 'with a Play button');
  console.log('   back link:', (await p.textContent('.back')).trim());
  await p.goBack(); await p.waitForSelector('.shelf .row'); await p.goBack(); await p.waitForSelector('.plrow');
  ok((await p.url()).endsWith('/playlists'), 'browser back returns to the playlists tab');
  // channel with few/no playlists still fine
  await p.goto('http://localhost:3111/#/channel/UCRFIPG2u1DxKLNuE3y2SjHA/playlists'); await p.waitForSelector('.chhead'); await p.waitForTimeout(2500);
  ok((await p.locator('.plrow').count()) > 0 || (await p.locator('.note').count()) > 0, 'second channel shows playlists or a friendly note');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
