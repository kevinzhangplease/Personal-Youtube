/* Kids Videos — plain JS, no build step. */
(() => {
'use strict';

/* ---------- tiny helpers ---------- */
const $ = (id) => document.getElementById(id);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}
const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const fmtTime = (s) => { s = Math.max(0, Math.floor(s || 0)); const m = Math.floor(s / 60), x = s % 60, hr = Math.floor(m / 60); return (hr ? hr + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
function ago(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!isFinite(s)) return '';
  const u = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [n, name] of u) if (s >= n) { const v = Math.floor(s / n); return v + ' ' + name + (v > 1 ? 's' : '') + ' ago'; }
  return 'just now';
}
const thumbUrl = (id) => 'https://i.ytimg.com/vi/' + id + '/hq720.jpg';
const thumbFallback = (id) => 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg';

/* ---------- on-device memory (watched, time used) ---------- */
const LS = 'kidsvideos.v1';
let mem = null;
function loadLocal() {
  try { mem = JSON.parse(localStorage.getItem(LS)) || {}; } catch { mem = {}; }
  mem.watched = mem.watched || {}; mem.blocked = mem.blocked || []; mem.hideWatched = !!mem.hideWatched;
  if (!mem.usage || mem.usage.date !== today()) mem.usage = { date: today(), secs: 0, extraMins: 0 };
}
function saveLocal() { try { localStorage.setItem(LS, JSON.stringify(mem)); } catch {} }
loadLocal();

/* ---------- state ---------- */
let cfg = { categories: [], channels: [], favourites: [], dailyMinutes: 0, hasPin: false };
let feeds = {};          // channelId -> [{id,title,published}]
let loadFailed = false;
let tab = 'all';         // 'all' | 'fav' | category id | 'other'
let openChan = '';       // channel id whose page is open (Channels tab)
let chanSort = 'new';    // 'new' | 'views' (inside a channel)
let chSort = 'name';     // 'name' | 'cat' | 'latest' (channel list)
let popular = {};        // channelId -> most-viewed videos (loaded on demand)
let shown = 48;
let pin = '';            // set while parent mode is unlocked
let idleTimer = 0;

async function api(path, opts) {
  const r = await fetch(path, opts);
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) throw Object.assign(new Error(j.error || 'Request failed'), { status: r.status });
  return j;
}

/* ---------- loading ---------- */
async function loadAll() {
  loadFailed = false;
  render();
  try {
    cfg = await api('/api/config');
    if (!cfg.categories.find((c) => c.id === tab) && !['all', 'fav', 'other', 'channels'].includes(tab)) tab = 'all';
    await loadFeeds();
  } catch (e) { loadFailed = true; }
  render();
  checkLimit();
}
async function loadFeeds() {
  const ids = cfg.channels.map((c) => c.id);
  feeds = {};
  for (let i = 0; i < ids.length; i += 40) {
    const part = ids.slice(i, i + 40);
    try {
      const j = await api('/api/feed?ids=' + part.join(','));
      Object.assign(feeds, j.feeds);
    } catch { loadFailed = ids.length > 0 && !Object.keys(feeds).length; }
  }
}

/* ---------- grid ---------- */
function otherChannels() { const ok = new Set(cfg.categories.map((c) => c.id)); return cfg.channels.filter((c) => !ok.has(c.categoryId)); }
function channelsForTab() {
  if (tab === 'all') return cfg.channels;
  if (tab === 'other') return otherChannels();
  return cfg.channels.filter((c) => c.categoryId === tab);
}
function currentItems() {
  const chById = Object.fromEntries(cfg.channels.map((c) => [c.id, c]));
  if (tab === 'fav') {
    return cfg.favourites.slice().reverse().map((f) => ({ id: f.videoId, title: f.title, chTitle: f.channelTitle, fav: true }));
  }
  let chs = channelsForTab();
  const items = [];
  for (const c of chs) for (const v of feeds[c.id] || []) items.push({ id: v.id, title: v.title, published: v.published, views: v.views, ch: chById[c.id] });
  items.sort((a, b) => new Date(b.published) - new Date(a.published));
  return items;
}

function render() {
  renderTabs();
  const grid = $('grid'), msg = $('message');
  grid.replaceChildren(); msg.hidden = true;
  $('btnHide').setAttribute('aria-pressed', String(mem.hideWatched));
  $('btnManage').hidden = !pin;
  $('btnLock').hidden = !!pin;
  $('btnLock').textContent = '🔒';
  if (loadFailed) {
    msg.hidden = false; msg.replaceChildren(h('div', {}, "Can't reach the video list right now."), h('button', { class: 'pill primary', onclick: loadAll }, 'Try again'));
    return;
  }
  if (!cfg.channels.length && !cfg.favourites.length) {
    msg.hidden = false;
    msg.replaceChildren(h('div', {}, 'No channels yet.'), h('div', { class: 'muted' }, 'Tap 🔒 (top right) to ' + 'add some.'));
    return;
  }
  if (tab === 'channels') { openChan && cfg.channels.some((c) => c.id === openChan) ? renderChannelPage(grid) : (openChan = '', renderChannelList(grid)); return; }
  const blocked = new Set(mem.blocked);
  let items = currentItems().filter((v) => !blocked.has(v.id));
  if (mem.hideWatched) items = items.filter((v) => !(mem.watched[v.id] && mem.watched[v.id].done));
  if (!items.length) {
    msg.hidden = false;
    msg.replaceChildren(h('div', {}, tab === 'fav' ? 'No favourites yet.' : mem.hideWatched ? 'You have watched everything! 🎉' : 'No videos here.'));
    return;
  }
  const frag = document.createDocumentFragment();
  items.slice(0, shown).forEach((v) => frag.append(card(v)));
  if (items.length > shown) frag.append(h('button', { id: 'more', class: 'pill big', onclick: () => { shown += 48; render(); } }, 'Show more'));
  grid.append(frag);
}

function card(v, opts = {}) {
  const w = mem.watched[v.id];
  const img = h('img', { src: thumbUrl(v.id), alt: '', loading: 'lazy' });
  img.addEventListener('load', () => { if (img.naturalWidth <= 120) img.src = thumbFallback(v.id); }); // YouTube's tiny placeholder
  img.addEventListener('error', () => { if (!img.dataset.fb) { img.dataset.fb = 1; img.src = thumbFallback(v.id); } });
  const thumb = h('div', { class: 'thumb' }, img,
    w && w.done ? h('span', { class: 'tick' }, '✓') : null,
    w && !w.done && w.d ? h('div', { class: 'prog' }, h('i', { style: 'width:' + Math.min(100, (w.t / w.d) * 100) + '%' })) : null);
  const play = h('button', { class: 'play', onclick: () => openPlayer(v) }, thumb, h('div', { class: 'vtitle', text: v.title }));
  const meta = h('div', { class: 'vmeta' },
    !opts.inChannel && v.ch && v.ch.avatar ? h('img', { src: v.ch.avatar, alt: '', loading: 'lazy' }) : null,
    opts.inChannel ? null : v.ch ? h('button', { title: 'Open this channel', onclick: () => openChannel(v.ch.id) }, v.ch.title) : h('span', { text: v.chTitle || '' }),
    v.published ? h('span', { text: (opts.inChannel ? '' : '· ') + ago(v.published) }) : null,
    opts.inChannel && v.views != null ? h('span', { text: '· ' + fmtViews(v.views) }) : null);
  const kids = [play, meta];
  if (pin) {
    const isFav = cfg.favourites.some((f) => f.videoId === v.id);
    kids.unshift(h('button', { class: 'star', 'aria-pressed': String(isFav), title: isFav ? 'Remove favourite' : 'Add to favourites', onclick: async (e) => {
      e.stopPropagation();
      await toggleFav({ videoId: v.id, title: v.title, channelTitle: v.ch ? v.ch.title : v.chTitle || '' });
      render();
    } }, '★'));
  }
  return h('div', { class: 'card-v' + (w && w.done ? ' done' : '') }, ...kids);
}

const fmtViews = (n) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M views' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K views' : n + (n === 1 ? ' view' : ' views');
const catName = (c) => (cfg.categories.find((k) => k.id === c.categoryId) || {}).name || '';
const latestOf = (c) => (feeds[c.id] && feeds[c.id][0] ? new Date(feeds[c.id][0].published).getTime() : 0);
function openChannel(id) { tab = 'channels'; openChan = id; chanSort = 'new'; shown = 48; render(); window.scrollTo(0, 0); }
function sortBar(label, options, current, set) {
  return h('div', { class: 'sortbar' }, h('span', { class: 'muted' }, label),
    ...options.map(([k, l]) => h('button', { class: 'pill', 'aria-pressed': String(current === k), onclick: () => set(k) }, l)));
}

function renderChannelList(grid) {
  const catIdx = (c) => { const i = cfg.categories.findIndex((k) => k.id === c.categoryId); return i < 0 ? 999 : i; };
  const list = cfg.channels.slice().sort((a, b) =>
    chSort === 'latest' ? latestOf(b) - latestOf(a) || a.title.localeCompare(b.title)
    : chSort === 'cat' ? catIdx(a) - catIdx(b) || a.title.localeCompare(b.title)
    : a.title.localeCompare(b.title));
  grid.append(h('div', { class: 'toolbar' }, sortBar('Sort by', [['name', 'A–Z'], ['cat', 'Category'], ['latest', 'Latest upload']], chSort, (k) => { chSort = k; render(); })));
  for (const c of list) {
    const last = latestOf(c);
    grid.append(h('button', { class: 'chcard', onclick: () => openChannel(c.id) },
      c.avatar ? h('img', { src: c.avatar, alt: '', loading: 'lazy' }) : h('div', { class: 'noavatar' }),
      h('div', { class: 'chname', text: c.title }),
      catName(c) ? h('div', { class: 'chcat', text: catName(c) }) : null,
      h('div', { class: 'muted small', text: last ? 'Latest: ' + ago(new Date(last).toISOString()) : 'No videos yet' })));
  }
}

function renderChannelPage(grid) {
  const c = cfg.channels.find((x) => x.id === openChan);
  grid.append(h('div', { class: 'chhead' },
    h('button', { class: 'pill', onclick: () => { openChan = ''; render(); window.scrollTo(0, 0); } }, '← All channels'),
    c.avatar ? h('img', { src: c.avatar, alt: '' }) : null,
    h('div', {}, h('h2', { text: c.title }), catName(c) ? h('div', { class: 'muted', text: catName(c) }) : null)));
  grid.append(h('div', { class: 'toolbar' }, sortBar('Sort by', [['new', 'Newest'], ['views', 'Most viewed']], chanSort, (k) => { chanSort = k; render(); }),
    h('span', { class: 'muted small', text: chanSort === 'views' ? "This channel's most-watched videos of all time" : 'Latest videos' })));
  let vids;
  if (chanSort === 'views') {
    if (!popular[c.id]) {
      grid.append(h('p', { class: 'muted wide', text: 'Loading…' }));
      const id = c.id;
      api('/api/feed?sort=popular&ids=' + id).then((j) => { popular[id] = j.feeds[id] || []; }).catch(() => { popular[id] = []; }).then(() => { if (openChan === id && chanSort === 'views') render(); });
      return;
    }
    vids = popular[c.id].slice().sort((a, b) => b.views - a.views);
  } else vids = (feeds[c.id] || []).slice().sort((a, b) => new Date(b.published) - new Date(a.published));
  const blocked = new Set(mem.blocked);
  vids = vids.filter((v) => !blocked.has(v.id) && !(mem.hideWatched && mem.watched[v.id] && mem.watched[v.id].done));
  if (!vids.length) { grid.append(h('p', { class: 'muted wide', text: 'No videos to show.' })); return; }
  for (const v of vids) grid.append(card({ ...v, ch: c }, { inChannel: true }));
}

function renderTabs() {
  const t = $('tabs'); t.replaceChildren();
  const add = (id, label) => t.append(h('button', { class: 'tab', role: 'tab', 'aria-selected': String(tab === id), onclick: () => { tab = id; openChan = ''; shown = 48; render(); } }, label));
  add('all', 'All');
  for (const c of cfg.categories) if (cfg.channels.some((x) => x.categoryId === c.id)) add(c.id, c.name);
  if (otherChannels().length && cfg.categories.length) add('other', 'Other');
  if (cfg.favourites.length) add('fav', '★ Favourites');
  if (cfg.channels.length) add('channels', 'Channels');
}

$('btnHide').addEventListener('click', () => { mem.hideWatched = !mem.hideWatched; saveLocal(); render(); });

/* ---------- time limit ---------- */
const limitSecs = () => (cfg.dailyMinutes > 0 ? (cfg.dailyMinutes + (mem.usage.extraMins || 0)) * 60 : Infinity);
function checkLimit() {
  $('tuParent').hidden = !cfg.pinRequired;  // without a PIN, kids could use it to skip the limit
  if (mem.usage.date !== today()) mem.usage = { date: today(), secs: 0, extraMins: 0 };
  const over = mem.usage.secs >= limitSecs();
  $('timeup').hidden = !over;
  return over;
}
$('tuParent').addEventListener('click', () => askPin(() => {
  if (cfg.dailyMinutes > 0 && confirm('Give 15 more minutes today?\n\nOK = yes, 15 more minutes\nCancel = open parent settings instead')) {
    mem.usage.extraMins = (mem.usage.extraMins || 0) + 15; saveLocal(); checkLimit();
  } else openManage();
}));

/* ---------- player ---------- */
let stall = 0, yt = null, ytReady = null, cur = null, ticker = 0, lastSave = 0, uiTimer = 0, warned = false, state = -1;

function loadYT() {
  if (ytReady) return ytReady;
  ytReady = new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => {
      yt = new YT.Player('yt', {
        host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
        playerVars: { controls: 0, rel: 0, iv_load_policy: 3, disablekb: 1, fs: 0, playsinline: 1, modestbranding: 1, autoplay: 1, origin: location.origin },
        events: { onReady: () => resolve(yt), onStateChange: onState, onError: onErr },
      });
    };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { ytReady = null; reject(new Error('yt')); };
    document.head.append(s);
  });
  return ytReady;
}

async function openPlayer(v) {
  if (checkLimit()) return;
  cur = v; warned = false; state = -1;
  const p = $('player');
  p.hidden = false; p.classList.remove('paused'); p.classList.add('ui');
  $('pmsg').hidden = true;
  $('title').textContent = v.title;
  $('coverImg').style.backgroundImage = 'url(' + thumbUrl(v.id) + ')';
  setCover(true, true);   // covered until the video is really playing
  clearTimeout(stall); stall = setTimeout(() => { if (cur && state !== 1) showMsg('Still loading… is the internet working?'); }, 25000);
  $('seekFill').style.width = '0';
  $('time').textContent = '0:00 / 0:00';
  bumpUI();
  try {
    const pl = await loadYT();
    const w = mem.watched[v.id];
    const start = w && !w.done && w.t > 10 ? Math.floor(w.t - 3) : 0;
    pl.loadVideoById({ videoId: v.id, startSeconds: start });
    clearInterval(ticker); ticker = setInterval(tick, 500);
  } catch { showMsg("Can't load the player. Check the internet connection."); }
}

function closePlayer() {
  clearInterval(ticker); clearTimeout(stall);
  try { if (yt && yt.stopVideo) yt.stopVideo(); } catch {}
  saveProgress(true);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('player').hidden = true; cur = null;
  render(); checkLimit();
}
function setCover(on, loading) { const c = $('cover'); c.classList.toggle('on', on); c.classList.toggle('loading', !!loading); }
function showMsg(t) { const m = $('pmsg'); m.textContent = t; m.hidden = false; setCover(true, false); }

function onState(e) {
  state = e.data;
  const S = YT.PlayerState, p = $('player');
  const playing = state === S.PLAYING || state === S.BUFFERING;
  p.classList.toggle('paused', !playing && state !== S.UNSTARTED);
  $('cPlay').textContent = playing ? '⏸' : '▶';
  // Hide the video whenever it is not actually playing, so YouTube's own overlays can never show.
  setCover(state !== S.PLAYING, state === S.BUFFERING || state === S.UNSTARTED);
  if (state === S.PLAYING) { clearTimeout(stall); $('pmsg').hidden = true; }
  if (state === S.ENDED) { markDone(); closePlayer(); }
}
function onErr(e) {
  if (!cur) return;
  const code = e.data;
  if ([100, 101, 150, 153].includes(code)) { if (!mem.blocked.includes(cur.id)) { mem.blocked.push(cur.id); saveLocal(); } showMsg("This video can't be played here."); setTimeout(() => cur && closePlayer(), 2500); }
  else showMsg('Something went wrong with this video.');
}

function markDone() { if (!cur) return; const w = mem.watched[cur.id] || {}; mem.watched[cur.id] = { ...w, done: true, t: 0, d: w.d || 0 }; saveLocal(); }
function saveProgress(force) {
  if (!cur || !yt || !yt.getCurrentTime) return;
  const now = Date.now(); if (!force && now - lastSave < 5000) return; lastSave = now;
  const t = yt.getCurrentTime(), d = yt.getDuration();
  if (!d) return;
  const w = mem.watched[cur.id] || {};
  mem.watched[cur.id] = { t, d, done: !!w.done || t / d >= 0.85 };
  saveLocal();
}
function tick() {
  if (!cur || !yt || !yt.getCurrentTime) return;
  const S = YT.PlayerState, t = yt.getCurrentTime() || 0, d = yt.getDuration() || 0;
  if (d) { $('seekFill').style.width = (t / d) * 100 + '%'; $('time').textContent = fmtTime(t) + ' / ' + fmtTime(d); }
  if (state === S.PLAYING) {
    mem.usage.secs += 0.5; saveProgress(false);
    const left = limitSecs() - mem.usage.secs;
    if (left <= 60 && left > 0 && !warned && isFinite(left)) { warned = true; showToast('1 minute left'); }
    if (left <= 0) { saveProgress(true); saveLocal(); closePlayer(); }
  }
}
function showToast(t) { const m = $('pmsg'); m.textContent = t; m.hidden = false; setTimeout(() => { if (m.textContent === t) m.hidden = true; }, 4000); }

function toggle() { if (!yt) return; state === YT.PlayerState.PLAYING || state === YT.PlayerState.BUFFERING ? yt.pauseVideo() : yt.playVideo(); }
function skip(s) { if (!yt) return; yt.seekTo(Math.max(0, yt.getCurrentTime() + s), true); }
function bumpUI() { const p = $('player'); p.classList.add('ui'); clearTimeout(uiTimer); uiTimer = setTimeout(() => p.classList.remove('ui'), 3000); }

$('glass').addEventListener('click', () => { toggle(); bumpUI(); });
$('coverPlay').addEventListener('click', () => { toggle(); bumpUI(); });
$('player').addEventListener('mousemove', bumpUI);
$('player').addEventListener('touchstart', bumpUI, { passive: true });
$('pBack').addEventListener('click', closePlayer);
$('cPlay').addEventListener('click', () => { toggle(); bumpUI(); });
$('cBack10').addEventListener('click', () => { skip(-10); bumpUI(); });
$('cFwd10').addEventListener('click', () => { skip(10); bumpUI(); });
$('cMute').addEventListener('click', () => { if (!yt) return; if (yt.isMuted()) { yt.unMute(); $('cMute').textContent = '🔊'; } else { yt.mute(); $('cMute').textContent = '🔇'; } });
$('cVol').addEventListener('input', (e) => { if (!yt) return; yt.setVolume(+e.target.value); if (yt.isMuted()) { yt.unMute(); $('cMute').textContent = '🔊'; } });
$('cFull').addEventListener('click', () => { document.fullscreenElement ? document.exitFullscreen() : $('player').requestFullscreen && $('player').requestFullscreen().catch(() => {}); });
$('seek').addEventListener('click', (e) => {
  if (!yt) return; const r = $('seek').getBoundingClientRect();
  yt.seekTo(((e.clientX - r.left) / r.width) * yt.getDuration(), true); bumpUI();
});
document.addEventListener('keydown', (e) => {
  if ($('player').hidden || !$('pinDlg').hidden) return;
  if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); bumpUI(); }
  else if (e.key === 'ArrowLeft') { skip(-10); bumpUI(); }
  else if (e.key === 'ArrowRight') { skip(10); bumpUI(); }
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = Math.min(100, Math.max(0, +$('cVol').value + (e.key === 'ArrowUp' ? 10 : -10))); $('cVol').value = v; yt && yt.setVolume(v); bumpUI(); }
  else if (e.key === 'f') $('cFull').click();
  else if (e.key === 'Escape' && !document.fullscreenElement || e.key === 'Backspace') closePlayer();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) saveProgress(true); });
window.addEventListener('pagehide', () => saveProgress(true));

/* ---------- PIN ---------- */
let pinThen = null, pinMode = 'verify';
function askPin(then) {
  if (!cfg.pinRequired) { if (!pin) { pin = '-'; armIdle(); render(); } return then(); }  // PIN switched off
  if (pin) return then();
  pinThen = then; pinMode = cfg.hasPin ? 'verify' : 'setup';
  $('pinTitle').textContent = pinMode === 'setup' ? 'Create a parent PIN' : 'Parent PIN';
  $('pinHelp').textContent = pinMode === 'setup' ? 'Choose 4–8 digits. You will need it to add channels or change settings.' : '';
  $('pin1').value = ''; $('pin2').value = ''; $('pin2').hidden = pinMode !== 'setup'; $('pinErr').textContent = '';
  $('pinDlg').hidden = false; $('pin1').focus();
}
$('pinCancel').addEventListener('click', () => { $('pinDlg').hidden = true; pinThen = null; });
$('pinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const p1 = $('pin1').value, err = $('pinErr'); err.textContent = '';
  try {
    if (pinMode === 'setup') {
      if (!/^\d{4,8}$/.test(p1)) return void (err.textContent = 'Use 4 to 8 digits.');
      if (p1 !== $('pin2').value) return void (err.textContent = "The PINs don't match.");
      await api('/api/config?action=setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: p1 }) });
      cfg.hasPin = true;
    } else {
      await api('/api/config?action=verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: p1 }) });
    }
    pin = p1; $('pinDlg').hidden = true; armIdle(); render();
    const f = pinThen; pinThen = null; if (f) f();
  } catch (ex) { err.textContent = ex.status === 401 ? 'Wrong PIN.' : ex.message; $('pin1').select(); }
});
function lock() { pin = ''; $('parent').hidden = true; clearTimeout(idleTimer); render(); checkLimit(); }
function armIdle() { clearTimeout(idleTimer); if (pin) idleTimer = setTimeout(lock, 10 * 60 * 1000); }
['mousemove', 'keydown', 'click', 'touchstart'].forEach((ev) => document.addEventListener(ev, () => { if (pin) armIdle(); }, { passive: true }));
$('btnLock').addEventListener('click', () => askPin(openManage));
$('btnManage').addEventListener('click', openManage);

/* ---------- saving config ---------- */
let saveTimer = 0, saveChain = Promise.resolve();
function setSaved(t, bad) { const s = $('saved'); s.textContent = t; s.style.color = bad ? 'var(--err)' : ''; }
function save(extra) {
  setSaved('Saving…');
  const body = JSON.stringify({ categories: cfg.categories, channels: cfg.channels, favourites: cfg.favourites, dailyMinutes: cfg.dailyMinutes, ...(extra || {}) });
  saveChain = saveChain.then(() => api('/api/config', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-pin': pin }, body }))
    .then(() => setSaved('Saved ✓'))
    .catch((e) => { setSaved(e.status === 401 ? 'PIN no longer valid — lock and unlock again.' : "Couldn't save: " + e.message, true); });
  return saveChain;
}
function toggleFav(f) {
  const i = cfg.favourites.findIndex((x) => x.videoId === f.videoId);
  if (i >= 0) cfg.favourites.splice(i, 1); else cfg.favourites.push(f);
  return save();
}

/* ---------- parent area ---------- */
function openManage() {
  $('parent').hidden = false; $('addResult').replaceChildren(); $('addQ').value = '';
  $('limit').value = cfg.dailyMinutes || 0;
  $('pinSection').hidden = !cfg.pinRequired;
  renderManage();
}
function renderManage() {
  // channels grouped by category
  const list = $('chList'); list.replaceChildren();
  if (!cfg.channels.length) list.append(h('p', { class: 'muted' }, 'No channels yet — paste a link above.'));
  const catSelect = (c) => {
    const sel = h('select', { 'aria-label': 'Category' }, h('option', { value: '' }, '(no category)'), ...cfg.categories.map((k) => h('option', { value: k.id }, k.name)));
    sel.value = cfg.categories.some((k) => k.id === c.categoryId) ? c.categoryId : '';
    sel.addEventListener('change', () => { c.categoryId = sel.value; save().then(renderManage); });
    return sel;
  };
  for (const c of cfg.channels) {
    list.append(h('div', { class: 'item' },
      c.avatar ? h('img', { src: c.avatar, alt: '' }) : null,
      h('div', { class: 'name', text: c.title }),
      catSelect(c),
      h('button', { class: 'pill danger', onclick: () => { if (confirm('Remove ' + c.title + '?')) { cfg.channels = cfg.channels.filter((x) => x !== c); delete feeds[c.id]; save().then(renderManage); } } }, 'Remove')));
  }
  // categories
  const cl = $('catList'); cl.replaceChildren();
  cfg.categories.forEach((c, i) => {
    const inp = h('input', { type: 'text', value: c.name, maxlength: '40', 'aria-label': 'Category name' });
    inp.addEventListener('change', () => { c.name = inp.value.trim() || c.name; inp.value = c.name; save(); });
    const mv = (d) => () => { const j = i + d; if (j < 0 || j >= cfg.categories.length) return; [cfg.categories[i], cfg.categories[j]] = [cfg.categories[j], cfg.categories[i]]; save().then(renderManage); };
    cl.append(h('div', { class: 'item' }, inp,
      h('button', { class: 'pill', title: 'Move left', onclick: mv(-1) }, '↑'),
      h('button', { class: 'pill', title: 'Move right', onclick: mv(1) }, '↓'),
      h('button', { class: 'pill danger', onclick: () => { if (confirm('Delete category "' + c.name + '"? Its channels stay, but become uncategorised.')) { cfg.categories.splice(i, 1); cfg.channels.forEach((x) => { if (x.categoryId === c.id) x.categoryId = ''; }); save().then(renderManage); } } }, 'Delete')));
  });
  if (!cfg.categories.length) cl.append(h('p', { class: 'muted' }, 'No categories yet (for example: Learning, Fun, Music).'));
  // favourites
  const fl = $('favList'); fl.replaceChildren();
  if (!cfg.favourites.length) fl.append(h('p', { class: 'muted' }, 'None. Paste a video link above, or tap ★ on a video while parent mode is on.'));
  for (const f of cfg.favourites.slice().reverse()) {
    fl.append(h('div', { class: 'item' }, h('img', { class: 'sq', src: thumbFallback(f.videoId), alt: '' }), h('div', { class: 'name', text: f.title + (f.channelTitle ? ' — ' + f.channelTitle : '') }),
      h('button', { class: 'pill danger', onclick: () => { cfg.favourites = cfg.favourites.filter((x) => x.videoId !== f.videoId); save().then(renderManage); } }, 'Remove')));
  }
  const used = Math.round(mem.usage.secs / 60);
  $('usage').textContent = 'Watched today on this device: ' + used + ' min' + (mem.usage.extraMins ? ' (+' + mem.usage.extraMins + ' min bonus granted)' : '') + '.';
}

$('addForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('addQ').value.trim(), out = $('addResult'); if (!q) return;
  out.replaceChildren(h('p', { class: 'muted' }, 'Looking up…'));
  try {
    const r = await api('/api/resolve?q=' + encodeURIComponent(q));
    if (r.kind === 'video') {
      out.replaceChildren(h('div', { class: 'result' },
        h('div', { class: 'item' }, h('img', { class: 'sq', src: thumbFallback(r.videoId), alt: '' }), h('div', { class: 'name', text: r.title + ' — ' + r.channelTitle })),
        h('button', { class: 'pill primary', onclick: async () => { if (!cfg.favourites.some((f) => f.videoId === r.videoId)) cfg.favourites.push({ videoId: r.videoId, title: r.title, channelTitle: r.channelTitle }); await save(); out.replaceChildren(h('p', {}, '★ Added to favourites.')); $('addQ').value = ''; renderManage(); } }, '★ Add to favourites')));
      return;
    }
    if (cfg.channels.some((c) => c.id === r.channelId)) { out.replaceChildren(h('p', {}, r.title + ' is already added.')); return; }
    const sel = h('select', { 'aria-label': 'Category' }, h('option', { value: '' }, '(no category)'), ...cfg.categories.map((k) => h('option', { value: k.id }, k.name)), h('option', { value: '__new' }, '+ New category…'));
    if (cfg.categories.length) sel.value = cfg.categories[0].id;
    out.replaceChildren(h('div', { class: 'result' },
      h('div', { class: 'item' }, r.avatar ? h('img', { src: r.avatar, alt: '' }) : null, h('div', { class: 'name', text: r.title })),
      h('div', { class: 'row' }, h('span', {}, 'Category:'), sel,
        h('button', { class: 'pill primary', onclick: async () => {
          let catId = sel.value;
          if (catId === '__new') {
            const name = (prompt('Name for the new category?') || '').trim(); if (!name) return;
            catId = 'c' + Math.random().toString(36).slice(2, 8); cfg.categories.push({ id: catId, name });
          }
          cfg.channels.push({ id: r.channelId, title: r.title, avatar: r.avatar, categoryId: catId });
          await save();
          try { const j = await api('/api/feed?ids=' + r.channelId); Object.assign(feeds, j.feeds); } catch {}
          out.replaceChildren(h('p', {}, '✓ Added ' + r.title + '.')); $('addQ').value = ''; renderManage();
        } }, 'Add channel'))));
  } catch (ex) { out.replaceChildren(h('p', { class: 'err', text: ex.message })); }
});
$('catForm').addEventListener('submit', (e) => {
  e.preventDefault(); const n = $('catName').value.trim(); if (!n) return;
  cfg.categories.push({ id: 'c' + Math.random().toString(36).slice(2, 8), name: n }); $('catName').value = ''; save().then(renderManage);
});
$('limit').addEventListener('change', () => { cfg.dailyMinutes = Math.max(0, Math.round(+$('limit').value || 0)); save(); });
$('resetToday').addEventListener('click', () => { mem.usage = { date: today(), secs: 0, extraMins: 0 }; saveLocal(); renderManage(); });
$('newPinForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const n = $('newPin').value;
  if (!/^\d{4,8}$/.test(n)) return setSaved('New PIN must be 4–8 digits.', true);
  await save({ newPin: n }); pin = n; $('newPin').value = ''; setSaved('PIN changed ✓');
});
$('pDone').addEventListener('click', () => {
  $('parent').hidden = true;
  checkLimit(); loadAll();
});
$('pLock').addEventListener('click', lock);

/* ---------- go ---------- */
loadAll();
})();
