// Shared helpers for the browser tests.
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE_URL || 'http://localhost:3111';
const fake = fs.readFileSync(path.join(__dirname, 'fakeyt.js'), 'utf8');
const OUT = process.argv[2] || path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });

let failures = 0;
const ok = (c, m) => { if (!c) failures++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const done = () => { console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0); };

const get = async () => (await fetch(BASE + '/api/config')).json();
async function put(mutate) {
  const c = await get(); mutate(c);
  const body = { categories: c.categories, channels: c.channels, favourites: c.favourites, dailyMinutes: c.dailyMinutes, approved: c.approved, hidden: c.hidden, picks: c.picks, together: c.together, settings: c.settings };
  return (await fetch(BASE + '/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
}
// Put everything back to a known starting point.
// The older tests start with Calm setup and the habit features switched off; tests for those switch them on.
const OFF = {"marathon": {"on": false, "maxMinutes": 0}, "shows": {"on": false}, "quiet": {"on": false}, "breaks": {"on": false}, "wind": {"on": false, "hideThumbs": false}, "books": {"on": false}, "prompts": {"on": false}, "activities": {"on": false}, "headsUp": {"on": false}, "lastShow": {"on": false}, "themeDays": {"on": false}};
const reset = () => put((c) => { c.approved = []; c.hidden = []; c.picks = []; c.settings = JSON.parse(JSON.stringify(OFF)); c.dailyMinutes = 0; c.together = []; c.channels.forEach((ch) => { ch.mode = 'auto'; }); });
const withSettings = (patch) => put((c) => { c.settings = { ...c.settings }; for (const [k, v] of Object.entries(patch)) c.settings[k] = { ...(c.settings[k] || {}), ...v }; });

// Open the app with the stand-in YouTube player. Options: reduced (default true), speed, clock, path, init (script run before the page).
async function open(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, reducedMotion: o.reduced === false ? 'no-preference' : 'reduce' });
  await ctx.addInitScript("try{if(!localStorage.getItem('kidsvideos.theme'))localStorage.setItem('kidsvideos.theme','paper')}catch(e){}");
  if (o.init) await ctx.addInitScript(o.init);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.__speed=${o.speed || 20};window.__dur=${o.dur || 60};window.__err=0;` + fake }));
  if (o.clock) await p.clock.install();
  await p.goto(BASE + (o.path || '/'));
  await p.waitForSelector(o.wait || '#view h1', { timeout: 30000 });
  await p.waitForTimeout(o.settle ?? 600);
  return { p, ctx };
}
// Seed this device's memory before the page loads (today's date is filled in for you).
const deviceInit = (obj) => `(() => { const d = new Date(), k = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); const o = ${JSON.stringify(obj)}; if (o.usage) o.usage.date = k; try { localStorage.setItem('kidsvideos.v1', JSON.stringify(o)); } catch (e) {} })();`;
// Open the parent area (the lock before parent mode is on; Manage afterwards).
const openParent = async (p) => { if (await p.locator('#btnLock').isVisible()) await p.click('#btnLock'); else await p.click('#btnManage'); await p.waitForSelector('#parent:not([hidden])'); };
const hm = (mins) => { mins = ((mins % 1440) + 1440) % 1440; return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0'); };

module.exports = { OFF, BASE, OUT, ok, done, get, put, reset, withSettings, open, deviceInit, hm, openParent };
