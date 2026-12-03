// Shared state: the synced library (from the server) and per-device memory (watched, time used).
import { dayKey } from './ui.js';
import { mergeSettings, quietNow, windActive, isMarathon } from './rules.js';

export const S = {
  cfg: { categories: [], channels: [], favourites: [], dailyMinutes: 0, approved: [], hidden: [], picks: [], together: [], settings: null, hasPin: false, pinRequired: false },
  playCtx: '',      // playlist the current video was opened from (for "next episode")
  feeds: {},        // channelId -> newest videos
  popular: {},      // channelId -> most-watched videos (loaded on demand)
  playlists: {},    // channelId -> playlists on that channel (loaded on demand)
  plVideos: {},     // playlistId -> its videos, in playlist order (loaded on demand)
  loaded: false,
  loadFailed: false,
  pin: '',          // non-empty while parent mode is unlocked
  mem: {},
};

/* ---------- server ---------- */
export async function api(path, opts) {
  const r = await fetch(path, opts);
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) throw Object.assign(new Error(j.error || 'Request failed'), { status: r.status });
  return j;
}

export async function loadAll() {
  S.loadFailed = false;
  try {
    S.cfg = await api('/api/config');
    await loadFeeds();
  } catch { S.loadFailed = true; }
  S.loaded = true;
}

export async function loadFeeds() {
  const ids = S.cfg.channels.map((c) => c.id);
  S.feeds = {};
  for (let i = 0; i < ids.length; i += 40) {
    try {
      const j = await api('/api/feed?ids=' + ids.slice(i, i + 40).join(','));
      Object.assign(S.feeds, j.feeds);
    } catch { if (!Object.keys(S.feeds).length) S.loadFailed = true; }
  }
}

export async function loadPopular(id) {
  if (S.popular[id]) return S.popular[id];
  try { const j = await api('/api/feed?sort=popular&ids=' + id); S.popular[id] = j.feeds[id] || []; }
  catch { S.popular[id] = []; }
  return S.popular[id];
}

export async function loadPlaylists(id) {
  if (S.playlists[id]) return S.playlists[id];
  try { const j = await api('/api/playlists?channel=' + id); S.playlists[id] = j.playlists || []; } catch { S.playlists[id] = []; }
  return S.playlists[id];
}
export async function loadPlaylistVideos(pid) {
  if (S.plVideos[pid]) return S.plVideos[pid];
  try { const j = await api('/api/feed?playlist=' + pid); S.plVideos[pid] = j.videos || []; } catch { S.plVideos[pid] = []; }
  return S.plVideos[pid];
}

let saveChain = Promise.resolve();
export function save(extra, onStatus = () => {}) {
  onStatus('Saving…');
  const c = S.cfg;
  const body = JSON.stringify({ categories: c.categories, channels: c.channels, favourites: c.favourites, dailyMinutes: c.dailyMinutes, approved: c.approved, hidden: c.hidden, picks: c.picks, together: c.together || [], settings: c.settings, ...(extra || {}) });
  saveChain = saveChain
    .then(() => api('/api/config', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-pin': S.pin }, body }))
    .then(() => onStatus('Saved ✓'))
    .catch((e) => onStatus(e.status === 401 ? 'PIN no longer valid — lock and unlock again.' : "Couldn't save: " + e.message, true));
  return saveChain;
}

/* ---------- this device ---------- */
export const freshUsage = () => ({ date: dayKey(), secs: 0, extraMins: 0, shows: 0, extraShows: 0 });
const LS = 'kidsvideos.v1';
export function loadLocal() {
  let m; try { m = JSON.parse(localStorage.getItem(LS)); } catch {}
  m = m || {};
  m.watched = m.watched || {}; m.blocked = m.blocked || []; m.lengths = m.lengths || {}; m.hideWatched = !!m.hideWatched;
  m.narration = Object.assign({ on: true, voice: '', rate: 0.9 }, m.narration || {});
  m.device = Object.assign({ tv: 'auto', lite: 'auto', hideLockOnTv: true, refreshOnReturn: true, record: true }, m.device || {});
  m.activity = Array.isArray(m.activity) ? m.activity : [];
  if (!m.usage || m.usage.date !== dayKey()) m.usage = freshUsage();
  S.mem = m;
}
export function saveLocal() { try { localStorage.setItem(LS, JSON.stringify(S.mem)); } catch {} }

export function getTheme() { try { return localStorage.getItem('kidsvideos.theme') || 'auto'; } catch { return 'auto'; } }
export function setTheme(v) { try { localStorage.setItem('kidsvideos.theme', v); } catch {} }

/* ---------- lookups ---------- */
export const channelById = (id) => S.cfg.channels.find((c) => c.id === id);
export const categoryName = (ch) => (S.cfg.categories.find((k) => k.id === ch.categoryId) || {}).name || '';
export const lengthOf = (id) => S.mem.lengths[id] || (S.mem.watched[id] && S.mem.watched[id].d) || 0;
export const isBlocked = (id) => S.mem.blocked.includes(id);
export const isDone = (id) => !!(S.mem.watched[id] && S.mem.watched[id].done);

// Everything we know about one video, from whichever list it's in.
export function findVideo(id) {
  for (const c of S.cfg.channels) {
    const v = (S.feeds[c.id] || []).find((x) => x.id === id) || (S.popular[c.id] || []).find((x) => x.id === id);
    if (v) return { ...v, ch: c };
  }
  for (const vids of Object.values(S.plVideos)) {
    const v = vids.find((x) => x.id === id);
    if (v) return { ...v, ch: channelById(v.channelId) || null, chTitle: v.author };
  }
  const f = S.cfg.favourites.find((x) => x.videoId === id) || (S.cfg.picks || []).find((x) => x.videoId === id);
  if (f) return { id, title: f.title, description: f.description || '', published: f.published || '', chTitle: f.channelTitle, ch: null };
  return null;
}

/* ---------- parent settings + what the kids may see ---------- */
export const settings = () => mergeSettings(S.cfg.settings);

// Is this video allowed on the kids' screens? `curated` = a parent picked it, so the marathon and review filters don't apply.
export function allowed(v, { curated = false } = {}) {
  if (!v || isBlocked(v.id)) return false;
  const st = settings();
  if (S.cfg.hidden.some((x) => x.videoId === v.id)) return false;      // hidden videos stay hidden (the switch only controls the Hide button)
  if (curated) return true;
  if (st.review.on) {
    const ch = channelById(v.channelId) || v.ch;
    if (ch && ch.mode === 'review' && !S.cfg.approved.includes(v.id)) return false;
  }
  if (st.marathon.on && isMarathon(v.title, lengthOf(v.id), st.marathon)) return false;
  return true;
}
export const needsReview = (v) => { const ch = channelById(v.channelId) || v.ch; return !!(ch && ch.mode === 'review' && !S.cfg.approved.includes(v.id) && !S.cfg.hidden.some((x) => x.videoId === v.id) && !isBlocked(v.id)); };

/* ---------- time, shows and quiet hours ---------- */
const nowMins = (d = new Date()) => d.getHours() * 60 + d.getMinutes();
export function limitSecs() { const c = S.cfg; return c.dailyMinutes > 0 ? (c.dailyMinutes + (S.mem.usage.extraMins || 0)) * 60 : Infinity; }
export function minutesLeft() { const l = limitSecs(); return isFinite(l) ? Math.max(0, Math.ceil((l - S.mem.usage.secs) / 60)) : null; }
export const showsUsed = () => S.mem.usage.shows || 0;
export const showsAllowed = () => settings().shows.perDay + (S.mem.usage.extraShows || 0);

// Is the library closed right now, and why? ('quiet' | 'minutes' | 'shows')
export function closedState(now = new Date()) {
  if (S.mem.usage.date !== dayKey()) S.mem.usage = freshUsage();
  const st = settings();
  if (st.quiet.on) { const q = quietNow(nowMins(now), st.quiet.ranges); if (q.active) return { closed: true, reason: 'quiet', opensAt: q.opensAt }; }
  if (S.mem.usage.secs >= limitSecs()) return { closed: true, reason: 'minutes' };
  if (st.shows.on && showsUsed() >= showsAllowed()) return { closed: true, reason: 'shows' };
  return { closed: false };
}
export const overLimit = () => closedState().closed;
export const quietStartsSoon = (now = new Date()) => { const st = settings(); return st.quiet.on && !quietNow(nowMins(now), st.quiet.ranges).active; };
export const windNow = (now = new Date()) => { const st = settings(); return st.wind.on && st.quiet.on && windActive(nowMins(now), st.quiet.ranges, st.wind.minutesBefore); };

/* ---------- activity diary (this device) ---------- */
export function logShow(v) {
  if (S.mem.device.record === false) return null;
  const e = { id: v.id, title: v.title || '', channel: (v.ch && v.ch.title) || v.chTitle || '', at: Date.now(), secs: 60 };
  S.mem.activity.push(e);
  if (S.mem.activity.length > 400) S.mem.activity.splice(0, S.mem.activity.length - 400);
  return e;
}
