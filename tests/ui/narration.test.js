// (Browser test. Run through tests/run-all.sh, which starts the local server and loads the sample library.)
const { chromium } = require('playwright'); const S = require('../lib/helpers').OUT;
const fake = require('fs').readFileSync(require('path').join(__dirname, '../lib/fakeyt.js'), 'utf8');
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
const MOCK = (ms, extra) => `
window.__spoken=[];window.__cancel=0;window.__ms=${ms};
window.__voices=[{name:'Microsoft David',lang:'en-US'},{name:'Daniel',lang:'en-GB'},{name:'Microsoft Aria Online (Natural)',lang:'en-US'},{name:'Samantha',lang:'en-US'},{name:'Amelie',lang:'fr-CA'},{name:'Zarvox',lang:'en-US'}];
Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class{constructor(t){this.text=t}}});
Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>window.__voices,addEventListener(){},cancel(){window.__cancel++;clearTimeout(window.__t)},resume(){},speak(u){window.__spoken.push({text:u.text,voice:u.voice&&u.voice.name,rate:u.rate});window.__t=setTimeout(()=>u.onend&&u.onend(),u.text.length*window.__ms)}}});
window.__speed=20;window.__err=0;${extra || ''}`;
async function run(b, ms, extra) {
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await p.addInitScript(MOCK(ms, extra));
  await p.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: fake }));
  await p.goto('http://localhost:3111/'); await p.waitForSelector('.row'); await p.waitForTimeout(500);
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.waitForTimeout(900);
  return p;
}
(async () => {
  const b = await chromium.launch();
  // A: short narration -> card still stays at least 10 seconds
  let p = await run(b, 12);
  const t0 = Date.now(); await p.click('.spread.video .btn');
  await p.waitForTimeout(2500);
  const sp = await p.evaluate(() => window.__spoken);
  ok(sp.length >= 1, `narration started (${sp.length} spoken chunks)`);
  ok(sp[0].voice === 'Microsoft Aria Online (Natural)', 'picked the natural female voice: ' + sp[0].voice);
  const all = sp.map((x) => x.text).join(' ');
  ok(/^Hello everyone, you're now watching /.test(all) && /, by Bluey/.test(all) && !/\|/.test(all), 'script: ' + all.slice(0, 140) + '…');
  ok(sp.every((x) => x.rate === 0.9), 'calm pace (0.9)');
  await p.click('#intro', { position: { x: 600, y: 500 }, force: true }).catch(() => {});
  await p.waitForTimeout(300);
  ok(await p.locator('#intro').isVisible(), 'tapping the card does NOT skip it');
  await p.waitForTimeout(14500);   // ~17.5s in
  ok(!(await p.evaluate(() => (window.__calls || []).includes('play'))), 'video has not started at ~17.5s (min 20s rule)');
  await p.waitForFunction(() => (window.__calls || []).includes('play'), null, { timeout: 20000 });
  const secsA = (await p.evaluate(() => window.__playAt) - t0) / 1000;
  ok(secsA >= 19.8 && secsA < 24, `short narration: video started after the 20s minimum (${secsA.toFixed(1)}s)`);
  const fullText = (await p.evaluate(() => window.__spoken)).map((x) => x.text).join(' ');
  ok(/^Hello everyone, you're now watching .+, by Bluey, Official Channel\. .+ Please enjoy the show\. Lastly, thank you Bah-Bah for making this app, and Mah-Mah for being awesome!$/.test(fullText), 'whole script ends with the thank-you');
  ok((await p.evaluate(() => window.__calls)).indexOf('cue') >= 0 && (await p.evaluate(() => window.__calls)).indexOf('cue') < (await p.evaluate(() => window.__calls)).indexOf('play'), 'video was loaded (cued) behind the card, then played only after it');
  await p.context().close();

  // B: long narration -> card waits for the whole thing
  p = await run(b, 90);
  const t1 = Date.now(); await p.click('.spread.video .btn');
  await p.waitForTimeout(1500);
  await p.waitForTimeout(11000);
  ok(!(await p.evaluate(() => (window.__calls || []).includes('play'))), 'still reading at 12.5s, video not started');
  await p.waitForFunction(() => (window.__calls || []).includes('play'), null, { timeout: 60000 });
  const secsB = (await p.evaluate(() => window.__playAt) - t1) / 1000;
  const total = (await p.evaluate(() => window.__spoken)).map((x) => x.text).join(' ').length;
  const speechEnd = 1.2 + (total * 90) / 1000;
  ok(secsB >= speechEnd && secsB < speechEnd + 4, `long narration: video started after the last word (${secsB.toFixed(1)}s; reading takes ~${speechEnd.toFixed(1)}s)`);
  await p.context().close();

  // C: Skip button cancels speech and starts the video
  p = await run(b, 90);
  await p.click('.spread.video .btn'); await p.waitForTimeout(3000);
  await p.click('#introSkip'); await p.waitForTimeout(600);
  ok((await p.evaluate(() => window.__cancel)) >= 1, 'Skip stops the voice');
  ok(await p.evaluate(() => (window.__calls || []).includes('play')), 'Skip starts the video');
  await p.context().close();

  // D: even if YouTube tries to autoplay after cueing, it is paused until the card ends
  p = await run(b, 60, 'window.__autoplayAfterCue=true;');
  await p.click('.spread.video .btn'); await p.waitForTimeout(3500);
  const calls = await p.evaluate(() => window.__calls || []);
  ok(calls.includes('pause') && !calls.includes('play'), 'accidental autoplay behind the card is stopped immediately');
  await p.context().close();

  // E: narration switched off -> silent, still 10s minimum
  p = await run(b, 60, "localStorage.setItem('kidsvideos.v1', JSON.stringify({narration:{on:false,voice:'',rate:0.9}}));");
  const t2 = Date.now(); await p.click('.spread.video .btn');
  await p.waitForFunction(() => (window.__calls || []).includes('play'), null, { timeout: 40000 });
  const secsE = (await p.evaluate(() => window.__playAt) - t2) / 1000;
  ok((await p.evaluate(() => window.__spoken.length)) === 0, 'narration off: nothing spoken');
  ok(secsE >= 19.8 && secsE < 24, `narration off: card still lasts the 20s minimum (${secsE.toFixed(1)}s)`);
  await p.context().close();
  // F: with breaks on, the whole end message is the heading and is spoken; with breaks off it is just "Well watched."
  const H = require('../lib/helpers');
  await H.withSettings({ breaks: { on: true, minutes: 1 } });
  p = await run(b, 12);
  await p.click('.spread.video .btn'); await p.waitForTimeout(2500); await p.click('#introSkip');
  await p.waitForSelector('#endcard:not([hidden])', { timeout: 25000 }); await p.waitForTimeout(2500);
  const said = await p.evaluate(() => window.__spoken);
  const last = said[said.length - 1];
  ok(last && last.text === "Well watched. Now everyone go take a break. The TV commands you to!", 'breaks on: end of show is read aloud: ' + (last && last.text));
  ok(last && last.voice === 'Microsoft Aria Online (Natural)' && last.rate === 0.9, 'in the same voice and pace');
  ok((await p.textContent('#endHeading')).trim() === 'Well watched. Now everyone go take a break. The TV commands you to!', 'and the whole message is the big heading');
  ok((await p.locator('#endcard .muted').count()) === 0 || !(await p.textContent('#endcard')).includes('Bluey'), 'the video that was just watched is not listed');
  await p.context().close();
  await H.withSettings({ breaks: { on: false } });
  p = await run(b, 12);
  await p.click('.spread.video .btn'); await p.waitForTimeout(2500); await p.click('#introSkip');
  await p.waitForSelector('#endcard:not([hidden])', { timeout: 25000 }); await p.waitForTimeout(600);
  const before = await p.evaluate(() => window.__spoken.length); await p.waitForTimeout(1800);
  ok((await p.textContent('#endHeading')).trim() === 'Well watched.' && (await p.evaluate(() => window.__spoken.length)) === before, 'breaks off: just “Well watched.” and nothing is spoken');
  await p.context().close();
  await H.withSettings({ breaks: { on: true, minutes: 1 } });
  p = await run(b, 12, "localStorage.setItem('kidsvideos.v1', JSON.stringify({narration:{on:false,voice:'',rate:0.9}}));");
  await p.click('.spread.video .btn'); await p.waitForTimeout(2500); await p.click('#introSkip');
  await p.waitForSelector('#endcard:not([hidden])', { timeout: 25000 }); await p.waitForTimeout(1500);
  ok((await p.evaluate(() => window.__spoken.length)) === 0, 'narration off: the end of the show is silent too');
  await p.context().close();
  await H.reset();
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
