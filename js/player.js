// The locked-down player: YouTube's own player underneath, our own glass and controls on top.
import { $, fmtTime, thumbUrl, title, blurb } from './ui.js';
import { S, saveLocal, limitSecs, overLimit } from './store.js';

let yt = null, ytReady = null, cur = null, onClose = () => {};
let ticker = 0, lastSave = 0, uiTimer = 0, warned = false, state = -1, stall = 0, applied = false;
const RATES = [0.75, 1, 1.25, 1.5];
const PLAYING = 1, PAUSED = 2, BUFFERING = 3, ENDED = 0, UNSTARTED = -1;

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
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytReady = null; reject(new Error('yt')); };
    document.head.append(s);
  });
  return ytReady;
}

export const isOpen = () => !$('player').hidden;

// v: {id, title}; closeCb(reason) with reason 'back' | 'ended' | 'limit'
export async function openPlayer(v, closeCb) {
  if (overLimit()) return closeCb('limit');
  cur = v; onClose = closeCb; warned = false; state = UNSTARTED; applied = false;
  closeOpts(); syncOptsUI();
  const p = $('player');
  p.hidden = false; p.classList.remove('paused'); p.classList.add('ui');
  $('pmsg').hidden = true;
  $('title').textContent = title(v.title);
  $('coverImg').style.backgroundImage = 'url(' + thumbUrl(v.id) + ')';
  setCover(true, true);
  clearTimeout(stall); stall = setTimeout(() => { if (cur && state !== PLAYING) showMsg('Still loading… is the internet working?'); }, 25000);
  $('seekFill').style.width = '0'; $('time').textContent = '0:00 / 0:00';
  bumpUI();
  try {
    const pl = await loadYT();
    const w = S.mem.watched[v.id];
    const start = w && !w.done && w.t > 10 ? Math.floor(w.t - 3) : 0;
    pl.loadVideoById({ videoId: v.id, startSeconds: start });
    clearInterval(ticker); ticker = setInterval(tick, 500);
  } catch { showMsg("Can't load the player. Check the internet connection."); }
}

export function closePlayer(reason = 'back') {
  clearInterval(ticker); clearTimeout(stall);
  try { if (yt && yt.stopVideo) yt.stopVideo(); } catch {}
  saveProgress(true);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('player').hidden = true;
  const v = cur; cur = null;
  onClose(reason, v);
}

function setCover(on, loading) { const c = $('cover'); c.classList.toggle('on', on); c.classList.toggle('loading', !!loading); }
function showMsg(t) { const m = $('pmsg'); m.textContent = t; m.hidden = false; setCover(true, false); }
function showToast(t) { const m = $('pmsg'); m.textContent = t; m.hidden = false; setTimeout(() => { if (m.textContent === t) m.hidden = true; }, 4000); }

function onState(e) {
  state = e.data;
  const p = $('player'), playing = state === PLAYING || state === BUFFERING;
  p.classList.toggle('paused', !playing && state !== UNSTARTED);
  $('cPlay').textContent = playing ? '⏸' : '▶';
  // Keep the video hidden unless it is really playing, so YouTube's own overlays never show.
  setCover(state !== PLAYING, state === BUFFERING || state === UNSTARTED);
  if (state === PLAYING) {
    clearTimeout(stall); $('pmsg').hidden = true;
    if (!applied) { applied = true; applyCaptions(); applyRate(); }
    try { const d = yt.getDuration(); if (d && cur) { S.mem.lengths[cur.id] = Math.round(d); saveLocal(); } } catch {}
  }
  if (state === ENDED) { markDone(); closePlayer('ended'); }
}
function onErr(e) {
  if (!cur) return;
  if ([100, 101, 150, 153].includes(e.data)) {
    if (!S.mem.blocked.includes(cur.id)) { S.mem.blocked.push(cur.id); saveLocal(); }
    showMsg("This video can't be played here."); setTimeout(() => cur && closePlayer('back'), 2500);
  } else showMsg('Something went wrong with this video.');
}

function markDone() { if (!cur) return; const w = S.mem.watched[cur.id] || {}; S.mem.watched[cur.id] = { ...w, done: true, t: 0, d: w.d || 0 }; saveLocal(); }
function saveProgress(force) {
  if (!cur || !yt || !yt.getCurrentTime) return;
  const now = Date.now(); if (!force && now - lastSave < 5000) return; lastSave = now;
  const t = yt.getCurrentTime(), d = yt.getDuration();
  if (!d) return;
  const w = S.mem.watched[cur.id] || {};
  S.mem.watched[cur.id] = { t, d, done: !!w.done || t / d >= 0.85 };
  saveLocal();
}
function tick() {
  if (!cur || !yt || !yt.getCurrentTime) return;
  const t = yt.getCurrentTime() || 0, d = yt.getDuration() || 0;
  if (d) { $('seekFill').style.width = (t / d) * 100 + '%'; $('time').textContent = fmtTime(t) + ' / ' + fmtTime(d); }
  if (state === PLAYING) {
    S.mem.usage.secs += 0.5; saveProgress(false);
    const left = limitSecs() - S.mem.usage.secs;
    if (isFinite(left) && left <= 60 && left > 0 && !warned) { warned = true; showToast('One minute left today'); }
    if (left <= 0) { saveLocal(); closePlayer('limit'); }
  }
}

const toggle = () => { if (!yt) return; state === PLAYING || state === BUFFERING ? yt.pauseVideo() : yt.playVideo(); };
const skip = (s) => { if (yt) yt.seekTo(Math.max(0, yt.getCurrentTime() + s), true); };
function bumpUI() { const p = $('player'); p.classList.add('ui'); clearTimeout(uiTimer); if (!optsOpen()) uiTimer = setTimeout(() => p.classList.remove('ui'), 3000); }

/* ---------- options: captions, language, speed (remembered on this device) ---------- */
const optsOpen = () => !$('optsPanel').hidden;
function closeOpts() { $('optsPanel').hidden = true; $('cOpts').setAttribute('aria-expanded', 'false'); }
function applyCaptions() {
  if (!yt) return;
  try {
    if (S.mem.cc) { yt.loadModule('captions'); if (S.mem.ccLang) yt.setOption('captions', 'track', { languageCode: S.mem.ccLang }); }
    else yt.unloadModule('captions');
  } catch {}
}
function applyRate() { try { if (yt) yt.setPlaybackRate(S.mem.rate || 1); } catch {} }
function syncOptsUI() {
  const on = !!S.mem.cc;
  $('cCC').setAttribute('aria-pressed', String(on)); $('oCC').setAttribute('aria-pressed', String(on)); $('oCC').textContent = on ? 'On' : 'Off';
  $('rateSeg').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.rate === (S.mem.rate || 1))));
  // language list is only known once captions are running
  let tracks = [];
  try { if (on && yt) tracks = yt.getOption('captions', 'tracklist') || []; } catch {}
  $('ccLangRow').hidden = !(on && tracks.length > 1); $('ccHint').hidden = on;
  if (tracks.length > 1) {
    const sel = $('ccLang'); sel.replaceChildren();
    for (const t of tracks) { const o = document.createElement('option'); o.value = t.languageCode; o.textContent = t.displayName || t.languageName || t.languageCode; sel.append(o); }
    let curLang = ''; try { curLang = (yt.getOption('captions', 'track') || {}).languageCode || ''; } catch {}
    sel.value = S.mem.ccLang || curLang || tracks[0].languageCode;
  }
}
function toggleCC() {
  S.mem.cc = !S.mem.cc; saveLocal(); applyCaptions(); syncOptsUI();
  showToast(S.mem.cc ? 'Captions on' : 'Captions off');
}

export function initPlayerControls() {
  $('glass').addEventListener('click', () => { toggle(); bumpUI(); });
  $('coverPlay').addEventListener('click', () => { toggle(); bumpUI(); });
  $('player').addEventListener('mousemove', bumpUI);
  $('player').addEventListener('touchstart', bumpUI, { passive: true });
  $('pBack').addEventListener('click', () => closePlayer('back'));
  $('cPlay').addEventListener('click', () => { toggle(); bumpUI(); });
  $('cBack10').addEventListener('click', () => { skip(-10); bumpUI(); });
  $('cFwd10').addEventListener('click', () => { skip(10); bumpUI(); });
  $('cMute').addEventListener('click', () => { if (!yt) return; if (yt.isMuted()) { yt.unMute(); $('cMute').textContent = '🔊'; } else { yt.mute(); $('cMute').textContent = '🔇'; } });
  $('cVol').addEventListener('input', (e) => { if (!yt) return; yt.setVolume(+e.target.value); if (yt.isMuted()) { yt.unMute(); $('cMute').textContent = '🔊'; } });
  $('cFull').addEventListener('click', () => { document.fullscreenElement ? document.exitFullscreen() : $('player').requestFullscreen && $('player').requestFullscreen().catch(() => {}); });
  $('cCC').addEventListener('click', () => { toggleCC(); bumpUI(); });
  $('oCC').addEventListener('click', () => { toggleCC(); bumpUI(); });
  $('cOpts').addEventListener('click', () => { const open = $('optsPanel').hidden; $('optsPanel').hidden = !open; $('cOpts').setAttribute('aria-expanded', String(open)); if (open) syncOptsUI(); bumpUI(); });
  $('ccLang').addEventListener('change', (e) => { S.mem.ccLang = e.target.value; saveLocal(); applyCaptions(); });
  for (const r of RATES) {
    const b = document.createElement('button'); b.dataset.rate = r; b.textContent = r + '×';
    b.addEventListener('click', () => { S.mem.rate = r; saveLocal(); applyRate(); syncOptsUI(); bumpUI(); });
    $('rateSeg').append(b);
  }
  $('seek').addEventListener('click', (e) => { if (!yt) return; const r = $('seek').getBoundingClientRect(); yt.seekTo(((e.clientX - r.left) / r.width) * yt.getDuration(), true); bumpUI(); });
  document.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); bumpUI(); }
    else if (e.key === 'ArrowLeft') { skip(-10); bumpUI(); }
    else if (e.key === 'ArrowRight') { skip(10); bumpUI(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = Math.min(100, Math.max(0, +$('cVol').value + (e.key === 'ArrowUp' ? 10 : -10))); $('cVol').value = v; yt && yt.setVolume(v); bumpUI(); }
    else if (e.key === 'f') $('cFull').click();
    else if (e.key === 'c') { toggleCC(); bumpUI(); }
    else if (e.key === 'Escape' && optsOpen()) { closeOpts(); bumpUI(); }
    else if ((e.key === 'Escape' && !document.fullscreenElement) || e.key === 'Backspace') closePlayer('back');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveProgress(true); });
  window.addEventListener('pagehide', () => saveProgress(true));
}
