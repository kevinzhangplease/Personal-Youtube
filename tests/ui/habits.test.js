// Habits: Calm setup, the end-card question and library book, break ideas, last-show goodbye, listen mode,
// watch together, theme days, the time-left circle, heads-up, words-only evenings and the parents' week.
const { chromium } = require('playwright');
const { ok, done, get, put, reset, withSettings, open, deviceInit, openParent, hm } = require('../lib/helpers');

(async () => {
  const b = await chromium.launch();

  // ---- 1. a new library starts with Calm setup on
  await put((c) => { c.settings = {}; });
  const st = (await get()).settings;
  ok(st.shows.on && st.shows.perDay === 3 && st.breaks.on && st.breaks.minutes === 2 && st.quiet.on && st.wind.on && st.wind.hideThumbs && st.marathon.on && st.marathon.maxMinutes === 30, 'new library: Calm setup is on');
  ok(st.books.on && st.prompts.on && st.activities.on && st.headsUp.on && st.headsUp.minutes === 2 && st.lastShow.on && st.themeDays.on, 'new library: the habit features are on');

  // ---- 2. the Calm setup button turns it all on from a library that had it off
  await reset();
  let { p, ctx } = await open(b);
  await openParent(p); await p.click('.ptabs button[data-pane=settings]'); await p.waitForTimeout(300);
  ok(await p.locator('#settingsExtra h2', { hasText: 'Habits' }).count() === 1, 'Settings has a Habits section');
  await p.click('#settingsExtra button:has-text("Turn on Calm setup")'); await p.waitForTimeout(800);
  const st2 = (await get()).settings;
  ok(st2.shows.on && st2.breaks.on && st2.quiet.on && st2.wind.on && st2.marathon.on && st2.marathon.maxMinutes === 30, 'Calm setup button switches everything on');
  await ctx.close(); await reset();

  // ---- 3. end of a show: a question, a library book, and an idea for the break
  await withSettings({ breaks: { on: true, minutes: 1 }, prompts: { on: true }, books: { on: true }, activities: { on: true } });
  ({ p, ctx } = await open(b, { clock: true, speed: 20 }));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(600);
  await p.clock.runFor(6000); await p.waitForTimeout(600);
  const prompt = await p.textContent('#endPrompt');
  ok(await p.locator('#endPrompt').isVisible() && prompt.length > 8, 'end card asks one open question: ' + prompt);
  const idea = await p.textContent('#breakMsg');
  ok(await p.locator('#breakBox').isVisible() && !/stretch and sip/.test(idea) && idea.length > 5, 'the break suggests an off-screen idea: ' + idea);
  const href = await p.getAttribute('#endBook', 'href');
  ok(/^https:\/\/nvdplib\.ca\.iiivega\.com\/search\?query=[^&]+&/.test(href || ''), 'a library search link for the topic: ' + (await p.textContent('#endBookTopic')));
  await p.clock.runFor(65000); await p.waitForTimeout(500);
  ok(await p.locator('#endBook').isVisible() && await p.getAttribute('#endBook', 'target') === '_blank', 'after the break: the book link sits under Back to today');
  await ctx.close(); await reset();

  // ---- 4. the last show: a notice first, then the library closes like a book
  await withSettings({ shows: { on: true, perDay: 1 }, lastShow: { on: true } });
  ({ p, ctx } = await open(b, { clock: true, speed: 0.6 }));          // a show counts after a minute of watching
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video');
  ok((await p.textContent('.lpane')).includes('This will be your last show today'), 'video page says it will be the last show');
  await p.click('.spread.video .actions .btn');
  ok(await p.locator('.lastnote').isVisible() && await p.locator('#player').isHidden(), 'Play first shows “This is your last show today”');
  await p.click('.actions .btn:has-text("Start my last show")'); await p.waitForTimeout(800);
  await p.clock.runFor(70000); await p.clock.runFor(60000); await p.waitForTimeout(800);
  ok(await p.locator('#endcard.closing').isVisible() && (await p.textContent('#endHeading')).includes('closing'), 'afterwards: the library is closing for today');
  ok((await p.textContent('#endBack')) === 'Goodnight, library' && await p.locator('#breakBox').isHidden(), 'a goodnight button, no break and no way back to the shelf');
  await p.click('#endBack'); await p.waitForTimeout(500);
  ok(await p.locator('#closed').isVisible(), 'then the resting screen');
  await ctx.close(); await reset();

  // ---- 5. story channels can be listened to; marked videos say "watch together"
  const cfg = await get(); const ch = cfg.channels[0];
  const feed = await (await fetch(require('../lib/helpers').BASE + '/api/feed?ids=' + ch.id)).json(); const vid = feed.feeds[ch.id][0];
  await put((c) => { c.channels[0].story = true; c.together = [{ videoId: vid.id, title: vid.title, channelTitle: ch.title }]; });
  ({ p, ctx } = await open(b, { path: '/#/video/' + vid.id, wait: '.spread.video' }));
  ok(await p.locator('.actions .listen').isVisible(), 'story channel: a “Just listen” button');
  ok(await p.locator('.together').isVisible(), 'marked video: “Watch this one with a grown-up”');
  await p.click('.actions .listen'); await p.waitForTimeout(1500);
  ok(await p.locator('#player.listen').isVisible() && await p.locator('#cover.on').count() === 1, 'listening: the picture stays a still');
  await ctx.close(); await reset();
  await put((c) => { c.channels.forEach((x) => { x.story = false; }); });
  ({ p, ctx } = await open(b, { path: '/#/video/' + vid.id, wait: '.spread.video' }));
  ok(await p.locator('.actions .listen').count() === 0 && await p.locator('.together').count() === 0, 'other channels: no listen button, no note');
  await ctx.close();

  // ---- 6. theme days, the time-left circle and the heads-up
  const orig = await get();
  await put((c) => { c.categories = [{ id: 'a', name: 'Stories' }, { id: 'b', name: 'Science' }]; c.channels[0].categoryId = 'a'; c.channels[1].categoryId = 'b'; c.dailyMinutes = 10; c.settings.themeDays = { on: true, days: {} }; });
  ({ p, ctx } = await open(b, { init: deviceInit({ usage: { secs: 9 * 60, shows: 0, extraMins: 0, extraShows: 0 } }) }));
  ok(/^Today is (stories|science) day\.$/.test(await p.textContent('.lpane .themeday')), 'Today names the theme: ' + await p.textContent('.lpane .themeday'));
  const pp = await p.locator('.lpane .pie').getAttribute('style');
  ok(pp === '--p:10', 'a circle shows the time left (' + pp + ')');
  await ctx.close();
  await put((c) => { c.categories = orig.categories; c.channels = orig.channels; c.dailyMinutes = 0; });
  await reset();

  // ---- 6b. near the end of a video: black screen, "2 minutes left", then the show carries on
  await withSettings({ headsUp: { on: true, minutes: 2 } });
  ({ p, ctx } = await open(b, { clock: true, speed: 20, dur: 400 }));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(800);
  let shown = false;
  for (let i = 0; i < 40 && !shown; i++) { await p.clock.runFor(2000); await p.waitForTimeout(80); shown = await p.locator('#warn.on').count() === 1; }
  ok(shown && (await p.textContent('#warnText')) === '2 minutes left.', 'two minutes from the end: a black screen that says “2 minutes left.”');
  ok(await p.evaluate(() => window.__fake.st !== 1), 'the video is paused while the screen is black');
  let gone = false;
  for (let i = 0; i < 30 && !gone; i++) { await p.clock.runFor(1000); await p.waitForTimeout(80); gone = await p.locator('#warn').isHidden(); }
  ok(gone && await p.evaluate(() => window.__fake.st === 1), 'then it fades back and the video carries on');
  const t1 = await p.evaluate(() => window.__fake.t); await p.clock.runFor(8000); await p.waitForTimeout(100);
  ok(await p.evaluate((t) => window.__fake.t > t, t1) && await p.locator('#warn').isHidden(), 'and it only says it once');
  await ctx.close(); await reset();
  await withSettings({ headsUp: { on: true, minutes: 1 } });
  ({ p, ctx } = await open(b, { clock: true, speed: 20, dur: 400 }));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(800);
  shown = false; for (let i = 0; i < 40 && !shown; i++) { await p.clock.runFor(2000); await p.waitForTimeout(80); shown = await p.locator('#warn.on').count() === 1; }
  ok(shown && (await p.textContent('#warnText')) === 'One minute left.', 'set to 1 minute: “One minute left.”');
  await ctx.close(); await reset();
  await withSettings({ headsUp: { on: false } });
  ({ p, ctx } = await open(b, { clock: true, speed: 20, dur: 400 }));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(800);
  for (let i = 0; i < 20; i++) { await p.clock.runFor(3000); await p.waitForTimeout(40); if (await p.locator('#warn.on').count()) break; }
  ok(await p.locator('#warn.on').count() === 0, 'switched off: no warning');
  await ctx.close(); await reset();

  // ---- 7. evening wind-down shows words only
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  await withSettings({ quiet: { on: true, ranges: [{ from: hm(m + 10), to: hm(m + 20) }] }, wind: { on: true, minutesBefore: 30, hideThumbs: true } });
  ({ p, ctx } = await open(b));
  ok(await p.evaluate(() => document.documentElement.dataset.nothumbs === '1' && document.documentElement.dataset.wind === '1'), 'wind-down: lists switch to words only');
  await ctx.close(); await reset();

  // ---- 8. the parents' week
  const t = Date.now();
  ({ p, ctx } = await open(b, { init: deviceInit({ activity: [{ id: 'a1', title: 'Why Do Volcanoes Erupt? | SciShow Kids', channel: 'SciShow Kids', at: t - 30e3, secs: 420 }, { id: 'a2', title: 'My Scared Monster | Khan Academy Kids', channel: 'Khan Academy Kids', at: t - 2 * 864e5, secs: 240 }] }) }));
  await openParent(p); await p.click('.ptabs button[data-pane=activity]'); await p.waitForTimeout(400);
  const wk = await p.textContent('#activityRoot .week');
  ok(wk.includes('2 shows') && wk.includes('11 minutes') && wk.includes('Volcanoes Erupt') && wk.includes('Ask about'), 'Activity: this week, with conversation starters');
  await p.click('.ptabs button[data-pane=curate]'); await p.waitForTimeout(300);
  ok(await p.locator('#curateRoot h2', { hasText: 'Watch together' }).count() === 1, 'Curate lists “Watch together” videos');
  await ctx.close(); await reset();

  await b.close(); done();
})();
