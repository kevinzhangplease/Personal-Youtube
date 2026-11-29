// Shared state: the synced library (from the server) and per-device memory (watched, time used).
import { dayKey } from './ui.js';

export const S = {
  cfg: { categories: [], channels: [], favourites: [], dailyMinutes: 0, hasPin: false, pinRequired: false },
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
  const body = JSON.stringify({ categories: c.categories, channels: c.channels, favourites: c.favourites, dailyMinutes: c.dailyMinutes, ...(extra || {}) });
  saveChain = saveChain
    .then(() => api('/api/config', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-pin': S.pin }, body }))
    .then(() => onStatus('Saved ✓'))
    .catch((e) => onStatus(e.status === 401 ? 'PIN no longer valid — lock and unlock again.' : "Couldn't save: " + e.message, true));
  return saveChain;
}

/* ---------- this device ---------- */
const LS = 'kidsvideos.v1';
export function loadLocal() {
  let m; try { m = JSON.parse(localStorage.getItem(LS)); } catch {}
  m = m || {};
  m.watched = m.watched || {}; m.blocked = m.blocked || []; m.lengths = m.lengths || {}; m.hideWatched = !!m.hideWatched;
  m.narration = Object.assign({ on: true, voice: '', rate: 0.9 }, m.narration || {});
  if (!m.usage || m.usage.date !== dayKey()) m.usage = { date: dayKey(), secs: 0, extraMins: 0 };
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
  const f = S.cfg.favourites.find((x) => x.videoId === id);
  if (f) return { id, title: f.title, description: f.description || '', published: f.published || '', chTitle: f.channelTitle, ch: null };
  return null;
}

/* ---------- time limit (phase 3 grows this) ---------- */
export function limitSecs() { const c = S.cfg; return c.dailyMinutes > 0 ? (c.dailyMinutes + (S.mem.usage.extraMins || 0)) * 60 : Infinity; }
export function minutesLeft() { const l = limitSecs(); return isFinite(l) ? Math.max(0, Math.ceil((l - S.mem.usage.secs) / 60)) : null; }
export function overLimit() {
  if (S.mem.usage.date !== dayKey()) S.mem.usage = { date: dayKey(), secs: 0, extraMins: 0 };
  return S.mem.usage.secs >= limitSecs();
}
