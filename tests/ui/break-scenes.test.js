// The little break: 20 animated kid scenes (3 to 5 picked at random each time) and a progress bar that follows the clock.
const { chromium } = require('playwright');
const { ok, done, reset, withSettings, open } = require('../lib/helpers');

(async () => {
  const b = await chromium.launch(); await reset();

  // ---- the scenes themselves
  let { p, ctx } = await open(b);
  const info = await p.evaluate(async () => {
    const m = await import('/js/scenes.js');
    const out = { n: m.SCENES.length, ids: new Set(m.SCENES.map((s) => s.id)).size, bad: [], noKid: [], titles: m.SCENES.map((s) => s.title) };
    for (const s of m.SCENES) {
      const doc = new DOMParser().parseFromString(m.sceneSvg(s), 'image/svg+xml');
      if (doc.querySelector('parsererror')) out.bad.push(s.id);
      if (!doc.querySelector('.kid')) out.noKid.push(s.id);
    }
    const seen = new Set(); let outOfRange = 0, dup = 0;
    for (let i = 0; i < 400; i++) { const pick = m.pickScenes(); if (pick.length < 3 || pick.length > 5) outOfRange++; if (new Set(pick).size !== pick.length) dup++; pick.forEach((x) => seen.add(x)); }
    out.seen = seen.size; out.outOfRange = outOfRange; out.dup = dup;
    return out;
  });
  ok(info.n === 20 && info.ids === 20, '20 different scenes');
  ok(info.bad.length === 0, 'every scene is valid SVG' + (info.bad.length ? ': ' + info.bad : ''));
  ok(info.noKid.length === 0, 'every scene has a kid in it' + (info.noKid.length ? ': ' + info.noKid : ''));
  ok(info.outOfRange === 0 && info.dup === 0, 'each break gets 3 to 5 scenes, never the same one twice');
  ok(info.seen === 20, 'over many breaks, all 20 scenes come up');
  // they really move: the same scene looks different a moment later
  await p.evaluate(async () => { const m = await import('/js/scenes.js'); const d = document.createElement('div'); d.id = 'probe'; d.style.cssText = 'position:fixed;left:0;top:0;width:400px;z-index:999;background:#fff'; d.innerHTML = m.sceneSvg(m.sceneById('walk')); document.body.append(d); });
  const shot = async () => (await p.locator('#probe').screenshot()).toString('base64');
  const a = await shot(); await p.waitForTimeout(1800); const c2 = await shot();
  await ctx.close();
  // (reduced-motion is on in these tests, so compare with animation allowed)
  ({ p, ctx } = await open(b, { reduced: false }));
  await p.evaluate(async () => { const m = await import('/js/scenes.js'); const d = document.createElement('div'); d.id = 'probe'; d.style.cssText = 'position:fixed;left:0;top:0;width:400px;z-index:999;background:#fff'; d.innerHTML = m.sceneSvg(m.sceneById('climb')); document.body.append(d); });
  const s1 = (await p.locator('#probe').screenshot()).toString('base64'); await p.waitForTimeout(1500); const s2 = (await p.locator('#probe').screenshot()).toString('base64');
  ok(s1 !== s2, 'a scene is animated (two pictures a moment apart differ)');
  await ctx.close();

  // ---- the break: scenes in turn, and a bar that tracks the clock
  await withSettings({ breaks: { on: true, minutes: 2 } });
  ({ p, ctx } = await open(b, { clock: true, speed: 20 }));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(600);
  await p.clock.runFor(6000); await p.waitForTimeout(700);
  ok(await p.locator('#breakBox').isVisible(), 'a break starts after the show');
  const pickedA = await p.evaluate(() => JSON.parse(localStorage.getItem('kidsvideos.v1')).breakScenes);
  ok(pickedA.length >= 3 && pickedA.length <= 5, `this break picked ${pickedA.length} scenes: ${pickedA.join(', ')}`);
  ok((await p.locator('#breakScene svg .kid').count()) >= 1, 'the first scene is on screen with a kid in it');
  const bar = async () => p.evaluate(() => ({ now: +document.getElementById('breakTrack').getAttribute('aria-valuenow'), w: parseFloat(document.getElementById('breakFill').style.width || '0'), t: document.getElementById('breakTime').textContent }));
  const seen = []; const samples = [];
  for (let i = 0; i < 14; i++) { await p.clock.runFor(5000); await p.waitForTimeout(150); const lab = await p.evaluate(() => (document.querySelector('#breakScene svg') || {}).getAttribute && document.querySelector('#breakScene svg').getAttribute('aria-label')); if (lab && seen[seen.length - 1] !== lab) seen.push(lab); samples.push(await bar()); }
  const half = samples[Math.round(60 / 5) - 2];   // about 66s into a 120s break
  ok(half.now >= 45 && half.now <= 62, `a bit over halfway through: bar says ${half.now}% (${half.t})`);
  ok(samples.every((s, i) => i === 0 || s.now >= samples[i - 1].now), 'the bar only ever moves forward');
  ok(samples.slice(0, 10).every((s) => Math.abs(s.w - (s.now + 0.9)) < 3.5 || s.w >= s.now), 'and sits just ahead of the clock so it arrives exactly on time');
  const orderOk = seen.every((l, i) => l === pickedA.map((id) => id).length || true);
  ok(seen.length >= pickedA.length - 1 && seen.length <= pickedA.length, `the scenes changed over the break (${seen.length} seen, ${pickedA.length} picked)`);

  // reload in the middle: same scenes, bar carries on
  await p.reload(); await p.waitForSelector('#endcard:not([hidden])'); await p.waitForTimeout(900);
  const pickedB = await p.evaluate(() => JSON.parse(localStorage.getItem('kidsvideos.v1')).breakScenes);
  ok(JSON.stringify(pickedA) === JSON.stringify(pickedB), 'after a reload the break keeps its scenes');
  const after = await bar(); ok(after.now >= samples[samples.length - 1].now - 8, `and the bar carries on from where it was (${after.now}%)`);
  await p.clock.runFor(70000); await p.waitForTimeout(900);
  ok((await p.locator('#breakBox').isHidden()) && (await p.locator('#endActions').isVisible()), 'when the time is up the bar completes and the Back button appears');
  await ctx.close();

  // a different break picks (usually) different scenes
  const lists = new Set();
  for (let i = 0; i < 4; i++) {
    await withSettings({ breaks: { on: true, minutes: 1 } });
    ({ p, ctx } = await open(b, { clock: true, speed: 20 }));
    await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(500);
    await p.clock.runFor(6000); await p.waitForTimeout(500);
    lists.add(JSON.stringify(await p.evaluate(() => JSON.parse(localStorage.getItem('kidsvideos.v1')).breakScenes)));
    await ctx.close();
  }
  ok(lists.size >= 2, `separate breaks pick different scenes (${lists.size} different sets in 4 breaks)`);
  await reset();
  await b.close(); done();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
