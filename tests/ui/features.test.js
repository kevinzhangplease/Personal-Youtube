// The parent controls: filters, review, hide, picks, shows/day, quiet hours, breaks, wind-down, next episode, activity, TV mode.
const { chromium } = require('playwright');
const { BASE, ok, done, get, put, reset, withSettings, open, deviceInit, hm, openParent } = require('../lib/helpers');
const BLUEY = 'UCVzLLZkDuFGAE2BGdBuBNBg';
const tz = (p) => p.evaluate(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); });

(async () => {
  const b = await chromium.launch();
  await reset();
  const feed = await (await fetch(`${BASE}/api/feed?ids=${BLUEY}`)).json(); const vids = feed.feeds[BLUEY];
  const first = vids[0];

  // ---- 1. schema: defaults, and an old page that does not know the new fields can't wipe them
  let c = await get();
  ok(c.settings.shows.on === false && c.settings.hideVideo.on === true && c.settings.quiet.ranges.length === 1, 'defaults: restrictions off, hide/picks/next-episode buttons on');
  await put((x) => { x.approved = [first.id]; x.picks = [{ videoId: first.id, title: first.title, channelTitle: 'Bluey', description: '', published: first.published }]; x.settings = { shows: { on: true, perDay: 5 } }; });
  await fetch(BASE + '/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ categories: c.categories, channels: c.channels, favourites: c.favourites, dailyMinutes: 0 }) });
  c = await get();
  ok(c.approved.includes(first.id) && c.picks.length === 1 && c.settings.shows.perDay === 5, 'an older page that omits the new fields does not erase them');
  await reset();

  // ---- 2. filter marathons by title words
  const word = (first.title.match(/[A-Za-z]{5,}/) || ['Bluey'])[0];
  await withSettings({ marathon: { on: true, words: [word], maxMinutes: 0 } });
  let { p, ctx } = await open(b, { path: `/#/channel/${BLUEY}`, wait: '.rhead' });
  await p.waitForTimeout(800);
  let titles = await p.locator('.rtitle').allTextContents();
  ok(!titles.some((t) => t.toLowerCase().includes(word.toLowerCase())), `marathon filter hides titles containing "${word}" (${titles.length} left)`);
  await ctx.close(); await withSettings({ marathon: { on: false } });
  ({ p, ctx } = await open(b, { path: `/#/channel/${BLUEY}`, wait: '.rhead' })); await p.waitForTimeout(800);
  titles = await p.locator('.rtitle').allTextContents();
  ok(titles.some((t) => t.toLowerCase().includes(word.toLowerCase())), 'filter switched off: the video is back');
  await ctx.close();

  // ---- 3. review first: hidden until approved; approve and hide from the Curate tab
  await put((x) => { x.channels.find((ch) => ch.id === BLUEY).mode = 'review'; }); await withSettings({ review: { on: true } });
  ({ p, ctx } = await open(b, { path: `/#/channel/${BLUEY}`, wait: '.rhead' })); await p.waitForTimeout(800);
  ok((await p.locator('.rpane .row').count()) === 0, 'review-first channel shows nothing until approved');
  await p.goto(BASE + '/#/'); await p.waitForTimeout(600);
  ok(!(await p.locator('.row').allTextContents()).some((t) => t.includes('Bluey')), 'and nothing from it on Today');
  await openParent(p); await p.click('.ptabs button[data-pane=curate]'); await p.waitForTimeout(500);
  const waiting = await p.locator('#curateRoot .item.review').count(); ok(waiting >= 2, `Curate lists the videos waiting (${waiting})`);
  await p.locator('#curateRoot .item.review button:has-text("Approve")').first().click(); await p.waitForTimeout(900);
  await p.locator('#curateRoot .item.review button:has-text("Hide")').first().click(); await p.waitForTimeout(900);
  c = await get(); ok(c.approved.length === 1 && c.hidden.length === 1, 'Approve adds to approved; Hide adds to hidden');
  await p.click('#pDone'); await p.goto(BASE + `/#/channel/${BLUEY}`); await p.waitForTimeout(1200);
  ok((await p.locator('.rpane .row').count()) === 1, 'only the approved video reaches the channel page');
  await openParent(p); await p.click('.ptabs button[data-pane=curate]'); await p.waitForTimeout(500);
  await p.locator('#curateRoot .item:has-text("Unhide") button:has-text("Unhide")').first().click(); await p.waitForTimeout(900);
  c = await get(); ok(c.hidden.length === 0, 'Unhide brings it back to the review list');
  await p.click('#pDone'); await p.waitForTimeout(300);
  await ctx.close(); await reset();

  // ---- 4. hide a video from its page (parent mode); 5. pin it to Today
  ({ p, ctx } = await open(b, { path: `/#/video/${first.id}`, wait: '.spread.video' }));
  ok((await p.locator('.lpane button:has-text("Hide this video")').count()) === 0, 'no Hide button for kids (parent mode is off)');
  await openParent(p); await p.waitForTimeout(300); await p.click('#pDone'); await p.waitForTimeout(300);
  ok((await p.locator('.lpane button:has-text("Hide this video")').count()) === 1 && (await p.locator('.lpane button:has-text("Pin to Today")').count()) === 1, 'parent mode shows Hide and Pin buttons');
  await p.click('.lpane button:has-text("Pin to Today")'); await p.waitForTimeout(900);
  c = await get(); ok(c.picks.length === 1, 'Pin to Today saves a pick');
  await p.goto(BASE + '/#/'); await p.waitForTimeout(900);
  ok((await p.locator('.shead:has-text("Picked for you")').count()) === 1, 'Today shows “Picked for you”');
  await withSettings({ picks: { on: false } }); await p.reload(); await p.waitForSelector('h1'); await p.waitForTimeout(900);
  ok((await p.locator('.shead:has-text("Picked for you")').count()) === 0, 'picks switched off: the section is gone');
  await withSettings({ picks: { on: true } });
  await p.goto(BASE + `/#/video/${first.id}`); await p.waitForSelector('.spread.video'); await openParent(p); await p.click('#pDone'); await p.waitForTimeout(300);
  await p.click('.lpane button:has-text("Hide this video")'); await p.click('.dlg button:has-text("Hide it")'); await p.waitForTimeout(1200);
  c = await get(); ok(c.hidden.some((x) => x.videoId === first.id), 'Hide this video saves to the hidden list');
  await p.goto(BASE + `/#/channel/${BLUEY}`); await p.waitForTimeout(1200);
  ok(!(await p.locator('.rtitle').allTextContents()).some((t) => t.includes(first.title.slice(0, 12))), 'the hidden video is gone from the channel');
  await ctx.close(); await reset();

  // ---- 6. shows per day: dots, and the library rests after the last show
  await withSettings({ shows: { on: true, perDay: 2 } });
  ({ p, ctx } = await open(b, { init: deviceInit({ usage: { secs: 0, extraMins: 0, shows: 1, extraShows: 0 } }) }));
  ok((await p.textContent('.hello')).includes('●○'), 'Today shows the dots for one of two shows: ' + (await p.locator('.status').allTextContents()).join(' | '));
  await ctx.close();
  ({ p, ctx } = await open(b, { init: deviceInit({ usage: { secs: 0, extraMins: 0, shows: 2, extraShows: 0 } }), wait: '#closed:not([hidden])' }));
  ok((await p.textContent('#closedTitle')) === 'That was the last show.', 'all shows used: “That was the last show.”');
  await ctx.close(); await reset();

  // ---- 7. quiet hours (library rests; "rests at" line shown beforehand)
  ({ p, ctx } = await open(b)); const now = await tz(p); await ctx.close();
  await withSettings({ quiet: { on: true, ranges: [{ from: hm(now - 30), to: hm(now + 90) }] } });
  ({ p, ctx } = await open(b, { wait: '#closed:not([hidden])' }));
  const msg = await p.textContent('#closedMsg'); ok(/It opens again at \d{1,2}:\d{2} [ap]\.m\./.test(msg), 'quiet hours: library resting. ' + msg);
  ok((await p.textContent('#closedEyebrow')) === 'Quiet time', 'with the quiet-time label');
  await ctx.close();
  await withSettings({ quiet: { on: true, ranges: [{ from: hm(now + 45), to: hm(now + 240) }] } });
  ({ p, ctx } = await open(b));
  ok((await p.locator('#closed').isHidden()) && (await p.locator('.status').allTextContents()).some((t) => t.startsWith('The library rests at')), 'before quiet time: open, with a “rests at” line');
  await ctx.close();
  await withSettings({ quiet: { on: false } });
  ({ p, ctx } = await open(b)); ok(await p.locator('#closed').isHidden(), 'quiet hours switched off: always open'); await ctx.close();

  // ---- 8. evening wind-down (softer look + volume cap)
  await withSettings({ quiet: { on: true, ranges: [{ from: hm(now + 15), to: hm(now + 300) }] }, wind: { on: true, minutesBefore: 30, volume: 60 } });
  ({ p, ctx } = await open(b));
  ok((await p.evaluate(() => document.documentElement.dataset.wind)) === '1', 'wind-down: softer look begins 15 minutes before quiet time');
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(1500);
  ok((await p.getAttribute('#cVol', 'max')) === '60', 'volume slider capped at 60%');
  ok((await p.evaluate(() => window.__fake.vol)) <= 60, 'the player volume is held at or under the cap');
  await ctx.close();
  await withSettings({ wind: { on: false } });
  ({ p, ctx } = await open(b)); ok(!(await p.evaluate(() => document.documentElement.dataset.wind)), 'wind-down switched off: normal look'); await ctx.close(); await reset();

  // ---- 9. shows are counted after a minute, and recorded in the activity diary
  await withSettings({ shows: { on: true, perDay: 1 } });
  ({ p, ctx } = await open(b, { clock: true, speed: 0.6 }));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(800);
  await p.clock.runFor(30000);
  let mem = await p.evaluate(() => JSON.parse(localStorage.getItem('kidsvideos.v1')));
  ok((mem.usage.shows || 0) === 0, 'not counted before a minute of watching');
  await p.clock.runFor(40000);
  mem = await p.evaluate(() => JSON.parse(localStorage.getItem('kidsvideos.v1')));
  ok(mem.usage.shows === 1 && mem.activity.length === 1, 'counted after a minute, and written to the diary: ' + (mem.activity[0] && mem.activity[0].title.slice(0, 30)));
  await p.clock.runFor(50000); await p.waitForTimeout(800);
  ok((await p.locator('#endcard').isVisible()), 'end card after the video');
  await p.click('#endBack'); await p.waitForTimeout(500);
  ok((await p.locator('#closed').isVisible()) && (await p.textContent('#closedTitle')) === 'That was the last show.', 'last show used: the library rests');
  await ctx.close(); await reset();

  // ---- 10. break between shows (and it survives a reload)
  await withSettings({ breaks: { on: true, minutes: 1 } });
  ({ p, ctx } = await open(b, { clock: true, speed: 20 }));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(600);
  await p.clock.runFor(6000); await p.waitForTimeout(600);
  ok((await p.locator('#breakBox').isVisible()) && (await p.locator('#endActions').isHidden()), 'after a show: a break, and the Back button is held back');
  const t = await p.textContent('#breakTime'); ok(/^\d:\d\d left$/.test(t), 'with a countdown: ' + t);
  await p.reload(); await p.waitForSelector('#endcard:not([hidden])'); ok(await p.locator('#breakBox').isVisible(), 'reloading the page does not skip the break');
  await p.locator('.row').first().click({ force: true }).catch(() => {});
  await p.clock.runFor(65000); await p.waitForTimeout(500);
  ok((await p.locator('#breakBox').isHidden()) && (await p.locator('#endActions').isVisible()), 'when the minute is up the Back button appears');
  await ctx.close(); await reset();

  // ---- 11. next episode (a choice, never autoplay)
  const pls = await (await fetch(`${BASE}/api/playlists?channel=${BLUEY}`)).json(); const pl = pls.playlists.find((x) => x.kind === 'playlist' && x.count >= 3) || pls.playlists[0];
  ({ p, ctx } = await open(b, { path: `/#/playlist/${BLUEY}/${pl.id}`, wait: '.rpane .row', settle: 1200 }));
  await p.locator('.rpane .row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(600);
  await p.waitForSelector('#endcard:not([hidden])', { timeout: 15000 });
  ok(await p.locator('#endNext').isVisible(), 'end card offers: ' + (await p.textContent('#endNext')).slice(0, 60));
  ok((await p.evaluate(() => (window.__calls || []).filter((x) => x === 'play' || x === 'cue').length)) <= 1, 'the next video did not start by itself');
  await p.click('#endNext'); await p.waitForSelector('.spread.video'); ok((await p.url()).includes('/video/'), 'choosing it opens the next video’s page');
  await ctx.close();
  await withSettings({ nextEpisode: { on: false } });
  ({ p, ctx } = await open(b, { path: `/#/playlist/${BLUEY}/${pl.id}`, wait: '.rpane .row', settle: 1200 }));
  await p.locator('.rpane .row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn');
  await p.waitForSelector('#endcard:not([hidden])', { timeout: 15000 }); ok(await p.locator('#endNext').isHidden(), 'switched off: no next-episode suggestion');
  await ctx.close(); await reset();

  // ---- 12. activity diary pane
  const seed = Date.now();
  ({ p, ctx } = await open(b, { init: deviceInit({ activity: [{ id: 'a1', title: 'Rainy Day Songs', channel: 'Bluey', at: seed - 20e3, secs: 600 }, { id: 'a2', title: 'Counting to Ten', channel: 'SciShow Kids', at: seed - 36 * 3600e3, secs: 300 }] }) }));
  await openParent(p); await p.click('.ptabs button[data-pane=activity]'); await p.waitForTimeout(400);
  const act = await p.textContent('#activityRoot'); ok(act.includes('Rainy Day Songs') && act.includes('Today') && act.includes('Counting to Ten'), 'Activity tab lists shows by day');
  await p.click('#activityRoot button:has-text("Clear")'); await p.click('.dlg button:has-text("Clear the diary")'); await p.waitForTimeout(300);
  ok((await p.locator('#activityRoot .item').count()) === 0, 'Clear empties the diary');
  await ctx.close();

  // ---- 13. refresh when I come back
  ({ p, ctx } = await open(b, { clock: true })); const before = (await p.locator('.row').count());
  await put((x) => { x.picks = [{ videoId: first.id, title: 'A freshly pinned pick', channelTitle: 'Bluey', description: '', published: first.published }]; });
  await p.clock.runFor(130000); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await p.waitForTimeout(2500);
  ok((await p.locator('.shead:has-text("Picked for you")').count()) === 1, 'coming back to the page picked up a change made elsewhere');
  await ctx.close(); await reset();

  // ---- 14. TV mode: bigger focus, no parent lock, light effects, remote keys
  ({ p, ctx } = await open(b, { path: '/?tv=1' }));
  const flags = await p.evaluate(() => ({ tv: document.documentElement.dataset.tv, lite: document.documentElement.dataset.lite, lock: getComputedStyle(document.getElementById('btnLock')).display, shadow: getComputedStyle(document.querySelector('.rthumb')).boxShadow, keys: document.querySelectorAll('#keypad .key').length }));
  ok(flags.tv === '1' && flags.lite === '1' && flags.lock === 'none' && flags.shadow === 'none', 'TV mode: on, light effects on, parent lock hidden, shadows off');
  ok(flags.keys === 12, 'PIN number pad is built (12 keys)');
  ok((await p.evaluate(() => window.tvBack())) === false, 'Back on the home page: handed back to the app (so the TV app can exit)');
  await p.goto(BASE + '/?tv=1#/library'); await p.waitForTimeout(600);
  ok((await p.evaluate(() => window.tvBack())) === true, 'Back on another page: goes back');
  await p.locator('.card').first().click({ force: true }).catch(() => {}); await ctx.close();
  ({ p, ctx } = await open(b, { path: '/?tv=1' }));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(1500);
  await p.keyboard.press('MediaPlayPause'); await p.waitForTimeout(300);
  ok((await p.evaluate(() => window.__calls)).includes('pause'), 'remote play/pause key pauses');
  await p.keyboard.press('MediaPlayPause'); await p.waitForTimeout(300);
  ok((await p.evaluate(() => window.__fake.st)) === 1, 'and plays again');
  ok((await p.evaluate(() => window.tvBack())) === true && (await p.locator('#player').isHidden()), 'Back leaves the video');
  await ctx.close();
  ({ p, ctx } = await open(b, { path: '/?tv=1&x', init: deviceInit({ device: { tv: 'off', lite: 'off', hideLockOnTv: true, refreshOnReturn: true, record: true } }) }));
  ok(!(await p.evaluate(() => document.documentElement.dataset.tv)), 'TV mode can be switched off for this device'); await ctx.close();

  // ---- 15. the settings screens save every switch (clicking through the real controls)
  ({ p, ctx } = await open(b));
  await openParent(p); await p.click('.ptabs button[data-pane=settings]'); await p.waitForTimeout(500);
  const row = (name) => p.locator(`.srow:has(.slabel > div:first-child:has-text("${name}"))`).first();   // match the label only, not the hints
  await row('Shows per day').locator('button').first().click(); await p.waitForTimeout(700);
  await row('Shows per day').locator('input[type=number]').fill('4'); await row('Shows per day').locator('input[type=number]').press('Tab'); await p.waitForTimeout(700);
  await row('Quiet hours').locator('button').first().click(); await p.waitForTimeout(700);
  ok((await p.locator('.range input[type=time]').count()) === 2, 'quiet hours: a time range appears');
  await p.click('button:has-text("Add a quiet time")'); await p.waitForTimeout(500); ok((await p.locator('.range').count()) === 2, 'can add another');
  await p.locator('.range button:has-text("Remove")').last().click(); await p.waitForTimeout(600);
  await row('Break between shows').locator('button').first().click(); await p.waitForTimeout(500);
  await row('Evening wind-down').locator('button').first().click(); await p.waitForTimeout(500);
  await row('Filter long videos').locator('button').first().click(); await p.waitForTimeout(500);
  await p.locator('input[aria-label^="Words to filter"]').fill('live, foo'); await p.locator('input[aria-label^="Words to filter"]').press('Tab'); await p.waitForTimeout(600);
  await row('Review-first').locator('button').first().click(); await p.waitForTimeout(400);
  await row('Picks on Today').locator('button').first().click(); await p.waitForTimeout(400);
  await row('Suggest the next episode').locator('button').first().click(); await p.waitForTimeout(400);
  await row('Hide this video').locator('button').first().click(); await p.waitForTimeout(900);
  c = await get(); const s = c.settings;
  ok(s.shows.on && s.shows.perDay === 4 && s.quiet.on && s.quiet.ranges.length === 1 && s.breaks.on && s.wind.on && s.marathon.on && s.marathon.words.join() === 'live,foo' && s.review.on && !s.picks.on && !s.nextEpisode.on && !s.hideVideo.on, 'every switch and number was saved to the server');
  await row('TV mode').locator('select').selectOption('on'); await p.waitForTimeout(400);
  ok((await p.evaluate(() => document.documentElement.dataset.tv)) === '1', 'TV mode switch applies at once on this device');
  // channel review mode from the Library tab
  await p.click('.ptabs button[data-pane=library]'); await p.waitForTimeout(400);
  await p.locator('select[aria-label="Review mode"]').first().selectOption('review'); await p.click('.dlg button:has-text("Approve what is there now")'); await p.waitForTimeout(900);
  c = await get(); ok(c.channels[0].mode === 'review' && c.approved.length > 0, 'setting a channel to Review first (and approving what is there now) is saved');
  await ctx.close(); await reset();

  await b.close(); done();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
