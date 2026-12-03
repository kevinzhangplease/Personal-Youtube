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
  ok(st.books.on && st.prompts.on && st.activities.on && st.headsUp.on && st.headsUp.minutes === 3 && st.headsUp.second === 1 && st.lastShow.on && st.themeDays.on, 'new library: the habit features are on');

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

  // ---- 6b. near the end of a video: black screen and a spoken reminder, up to twice
  await withSettings({ headsUp: { on: true, minutes: 3, second: 1 } });
  ({ p, ctx } = await open(b, { clock: true, speed: 20, dur: 400 }));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(800);
  const waitWarn = async () => { for (let i = 0; i < 60; i++) { await p.clock.runFor(2000); await p.waitForTimeout(60); if (await p.locator('#warn.on').count() === 1) return true; } return false; };
  const waitGone = async () => { for (let i = 0; i < 40; i++) { await p.clock.runFor(1000); await p.waitForTimeout(60); if (await p.locator('#warn').isHidden()) return true; } return false; };
  ok(await waitWarn() && (await p.textContent('#warnText')) === 'Hi, just a friendly reminder, this video has 3 minutes left.', 'first reminder: “Hi, just a friendly reminder, this video has 3 minutes left.”');
  ok(await p.evaluate(() => window.__fake.st !== 1), 'the video is paused while the screen is black');
  ok(await waitGone() && await p.evaluate(() => window.__fake.st === 1), 'then it fades back and the video carries on');
  ok(await waitWarn() && (await p.textContent('#warnText')) === 'Hi, just a friendly reminder, this video has one minute left.', 'second reminder: “…this video has one minute left.”');
  await waitGone();
  const t1 = await p.evaluate(() => window.__fake.t); await p.clock.runFor(6000); await p.waitForTimeout(100);
  ok(await p.evaluate((t) => window.__fake.t > t, t1) && await p.locator('#warn').isHidden(), 'each reminder is said only once');
  await ctx.close(); await reset();
  await withSettings({ headsUp: { on: true, minutes: 2, second: 0 } });
  ({ p, ctx } = await open(b, { clock: true, speed: 20, dur: 400 }));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(800);
  ok(await waitWarn() && (await p.textContent('#warnText')).includes('2 minutes left'), 'one reminder only (second set to None): 2 minutes left');
  await waitGone();
  let again = false; for (let i = 0; i < 12 && !again; i++) { await p.clock.runFor(3000); await p.waitForTimeout(40); again = await p.locator('#warn.on').count() === 1; }
  ok(!again, 'with the second set to None there is no second reminder');
  await ctx.close(); await reset();
  await withSettings({ headsUp: { on: false } });
  ({ p, ctx } = await open(b, { clock: true, speed: 20, dur: 400 }));
  await p.locator('.row').first().click(); await p.waitForSelector('.spread.video'); await p.click('.spread.video .btn'); await p.waitForTimeout(800);
  for (let i = 0; i < 40; i++) { await p.clock.runFor(3000); await p.waitForTimeout(40); if (await p.locator('#warn.on').count()) break; }
  ok(await p.locator('#warn.on').count() === 0, 'switched off: no reminders');
  await ctx.close(); await reset();
  // the settings: a second reminder can only be nearer the end than the first
  await reset(); await withSettings({ headsUp: { on: true, minutes: 3, second: 1 } }); ({ p, ctx } = await open(b));
  await openParent(p); await p.click('.ptabs button[data-pane=settings]'); await p.waitForTimeout(400);
  const second = p.locator('.srow:has(.slabel > div:first-child:has-text("Second reminder")) select');
  ok(await second.locator('option').allTextContents().then((t) => t.join('|') === 'None|2 minutes left|1 minute left'), 'Settings: the second reminder offers only times nearer the end than the first');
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
