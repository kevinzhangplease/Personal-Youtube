// The locked-down player: YouTube's own player underneath, our own glass and controls on top.
import { $, fmtTime, fmtLen, thumbUrl, title, blurb, brief, explain } from './ui.js';
import { S, saveLocal, limitSecs, overLimit, closedState, settings, windNow, logShow } from './store.js';
import { speak, supported as speechSupported, buildScript, briefDesc } from './narrator.js';
import { setIcon } from './icons.js';

let yt = null, ytReady = null, cur = null, onClose = () => {};
let ticker = 0, lastSave = 0, uiTimer = 0, warned = false, state = -1, stall = 0, applied = false;
let played = 0, counted = false, actEntry = null, quietNoted = false;
let listening = false, headsDone = new Set(), warnRun = 0, warning = false, warnNarr = null;
let introRun = 0, introActive = false, ready = false, started = false, closing = false, resumeAt = 0, narr = null, userMuted = false;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const RATES = [0.75, 1, 1.25, 1.5];
const PLAYING = 1, PAUSED = 2, BUFFERING = 3, ENDED = 0, UNSTARTED = -1;

function loadYT() {
  if (ytReady) return ytReady;
  ytReady = new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => {
      yt = new YT.Player('yt', {
        host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
        playerVars: { controls: 0, rel: 0, iv_load_policy: 3, disablekb: 1, fs: 0, playsinline: 1, modestbranding: 1, autoplay: 0, origin: location.origin },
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

// v: {id, title, ...}; closeCb(reason) with reason 'back' | 'ended' | 'limit'
// opts.listen: sound only; the picture stays a still, so the child imagines it (story channels).
export async function openPlayer(v, closeCb, opts = {}) {
  if (overLimit()) return closeCb('limit');
  listening = !!opts.listen; headsDone = new Set(); stopWarn();
  cur = v; onClose = closeCb; warned = false; state = UNSTARTED; applied = false; ready = false; started = false; closing = false;
  played = 0; counted = false; actEntry = null; quietNoted = false;
  closeOpts(); syncOptsUI();
  const w = S.mem.watched[v.id];
  resumeAt = w && !w.done && w.t > 10 ? Math.floor(w.t - 3) : 0;
  const p = $('player');
  p.classList.remove('paused', 'fadeout'); p.classList.toggle('listen', listening); p.hidden = false; p.classList.add('ui', 'entering'); void p.offsetWidth; p.classList.remove('entering');   // fade up from black
  $('pmsg').hidden = true;
  $('title').textContent = title(v.title);
  $('coverImg').style.backgroundImage = 'url(' + thumbUrl(v.id) + ')';
  setCover(true, true);
  $('seekFill').style.width = '0'; $('time').textContent = '0:00 / 0:00';
  bumpUI();
  const useIntro = !reduced();
  if (useIntro) runIntro(v);
  try {
    const pl = await loadYT();
    if (cur !== v) return;
    ready = true;
    if (useIntro) { try { pl.mute(); } catch {} pl.cueVideoById({ videoId: v.id, startSeconds: resumeAt }); }   // buffers silently behind the title card; cannot start until the card ends
    maybeStart();
  } catch { endIntro(true); showMsg("Can't load the player. Check the internet connection."); }
}

// Playback begins only when the player is ready AND the title card has finished (or was skipped).
function maybeStart() {
  if (!cur || started || !ready || introActive) return;
  started = true;
  if (reduced()) yt.loadVideoById({ videoId: cur.id, startSeconds: resumeAt });
  else { try { if (!userMuted) yt.unMute(); } catch {} yt.playVideo(); }
  applyVolumeCap();
  clearInterval(ticker); ticker = setInterval(tick, 500);
  clearTimeout(stall); stall = setTimeout(() => { if (cur && state !== PLAYING) showMsg('Still loading… is the internet working?'); }, 25000);
}

/* ---------- the title card: black, then the title is written out slowly, then the details ---------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const longDate = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-CA', { day: 'numeric', month: 'long', year: 'numeric' }); };
function shortBlurb(text) {
  const first = explain(text || '').split('\n').find((x) => x.trim()) || '';
  return first.length > 260 ? first.slice(0, 260).replace(/\s+\S*$/, '') + '…' : first;
}

const MIN_CARD_MS = 20000;   // the card always stays at least this long

async function runIntro(v) {
  const run = ++introRun, el = $('intro');
  introActive = true;
  const alive = () => run === introRun && introActive;
  const t0 = Date.now();
  const nm = title(v.title), chName = title(v.ch ? v.ch.title : v.chTitle);
  const brief = briefDesc(v.description);
  const script = buildScript({ title: v.title, channel: v.ch ? v.ch.title : v.chTitle, description: v.description, resume: !!resumeAt });
  const chars = Array.from(nm);
  const typed = $('tt'), ghost = $('tg');
  typed.textContent = ''; ghost.textContent = chars.join('');          // the unwritten part is invisible but holds its space
  $('introMeta').textContent = [chName, v.published && longDate(v.published), fmtLen(S.mem.lengths[v.id] || (S.mem.watched[v.id] && S.mem.watched[v.id].d))].filter(Boolean).join('   ·   ')
    + (resumeAt ? '\nContinuing from ' + fmtTime(resumeAt) : '');
  const words = brief.split(' ').filter(Boolean), dEl = $('introDesc');
  dEl.setAttribute('aria-label', brief);
  dEl.replaceChildren(...words.map((w, i) => { const s = document.createElement('span'); s.className = 'w'; s.textContent = w + (i < words.length - 1 ? ' ' : ''); return s; }));   // words appear one at a time
  el.className = ''; el.hidden = false; void el.offsetWidth; el.classList.add('i-show');
  await sleep(1200); if (!alive()) return;
  const n = S.mem.narration || {};
  // Follow-along: each word of the description lights up as it is read aloud, so early readers can follow.
  const flat = brief.replace(/\s+/g, ' '), descAt = flat ? script.indexOf(flat) : -1, offs = []; { let o = 0; for (const w of words) { offs.push(o); o += w.replace(/\s+/g, ' ').length + 1; } }
  const onWord = descAt < 0 ? null : (pos) => {
    if (!alive()) return;
    const rel = pos - descAt; if (rel < 0 || rel >= flat.length) { dEl.querySelectorAll('.now').forEach((x) => x.classList.remove('now')); return; }
    let i = 0; while (i + 1 < offs.length && offs[i + 1] <= rel) i++;
    [...dEl.children].forEach((x, k) => { if (k <= i) x.classList.add('on'); x.classList.toggle('now', k === i); });
  };
  if (n.on !== false && speechSupported()) narr = speak(script, { voiceName: n.voice, rate: n.rate || 0.9, onWord });
  await sleep(300); if (!alive()) return;
  // Slow, even reveal: title written out over ~6s, then the line, the details, then the description word by word.
  const per = Math.max(70, Math.min(150, 6000 / Math.max(chars.length, 1)));
  for (let i = 1; i <= chars.length; i++) {
    typed.textContent = chars.slice(0, i).join(''); ghost.textContent = chars.slice(i).join('');
    await sleep(per); if (!alive()) return;
  }
  await sleep(1000); if (!alive()) return;
  el.classList.add('i-rule'); await sleep(2000); if (!alive()) return;
  el.classList.add('i-meta'); await sleep(2500); if (!alive()) return;
  const step = Math.max(120, Math.min(320, 5500 / Math.max(words.length, 1)));
  for (const w of dEl.children) { w.classList.add('on'); await sleep(step); if (!alive()) return; }
  // The card stays until everything has been read out AND at least 20 seconds have passed, whichever is longer.
  while (alive() && (Date.now() - t0 < MIN_CARD_MS || (narr && !narr.finished))) await sleep(120);
  if (!alive()) return;
  if (narr) { await sleep(900); if (!alive()) return; }
  endIntro();
}

function endIntro(immediate) {
  if (!introActive && $('intro').hidden) return;
  introRun++; introActive = false;
  if (narr) { narr.cancel(); narr = null; }
  const el = $('intro');
  if (immediate || reduced()) { el.hidden = true; el.className = ''; }
  else { el.classList.add('i-out'); setTimeout(() => { if (!introActive) { el.hidden = true; el.className = ''; } }, 1100); }
  maybeStart();
}

export function closePlayer(reason = 'back') {
  const p = $('player');
  if (closing || p.hidden) return;
  closing = true; introRun++; introActive = false; stopWarn();
  if (narr) { narr.cancel(); narr = null; }
  clearInterval(ticker); clearTimeout(stall);
  try { if (yt && yt.stopVideo) yt.stopVideo(); } catch {}
  saveProgress(true);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  const v = cur;
  const finish = () => { p.hidden = true; p.classList.remove('fadeout'); $('intro').hidden = true; $('intro').className = ''; cur = null; closing = false; onClose(reason, v); };
  if (reduced()) return finish();
  p.style.setProperty('--fo', reason === 'ended' ? '1000ms' : '450ms'); p.classList.add('fadeout');
  setTimeout(finish, reason === 'ended' ? 1000 : 450);
}

function setCover(on, loading) { const c = $('cover'); c.classList.toggle('on', on); c.classList.toggle('loading', !!loading); }
function showMsg(t) { const m = $('pmsg'); m.textContent = t; m.hidden = false; setCover(true, false); }
function showToast(t) { const m = $('pmsg'); m.textContent = t; m.hidden = false; setTimeout(() => { if (m.textContent === t) m.hidden = true; }, 4000); }

function onState(e) {
  state = e.data;
  // Safety net: nothing may play while the title card is still being read.
  if (state === PLAYING && (introActive || !started || warning)) { try { yt.pauseVideo(); } catch {} return; }
  const p = $('player'), playing = state === PLAYING || state === BUFFERING;
  p.classList.toggle('paused', !playing && state !== UNSTARTED);
  setIcon($('cPlay'), playing ? 'pause' : 'play'); $('cPlay').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  // Keep the video hidden unless it is really playing, so YouTube's own overlays never show.
  setCover(state !== PLAYING || listening, state === BUFFERING || state === UNSTARTED);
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
    S.mem.usage.secs += 0.5; played += 0.5; saveProgress(false);
    if (!counted && played >= 60) { counted = true; S.mem.usage.shows = (S.mem.usage.shows || 0) + 1; actEntry = logShow(cur); saveLocal(); }
    if (actEntry) actEntry.secs = Math.round(played);
    if (Math.round(played * 2) % 20 === 0) applyVolumeCap();
    if (!quietNoted && closedState().reason === 'quiet') { quietNoted = true; showToast('Quiet time has started. This is the last show for now.'); }
    const left = limitSecs() - S.mem.usage.secs;
    maybeWarn(t, d);
    if (isFinite(left) && left <= 60 && left > 0 && !warned) { warned = true; showToast('One minute left today'); }
    if (left <= 0) { saveLocal(); closePlayer('limit'); }
  }
}


/* ---------- "N minutes left in the video": the screen goes black, a voice says it, then the show carries on ---------- */
function maybeWarn(t, d) {
  const hu = settings().headsUp;
  if (!hu.on || warning || introActive || !d) return;
  // up to two warnings (e.g. 3 minutes left and 1 minute left); each is said once per video
  const list = [hu.minutes, hu.second].filter((m) => m > 0).sort((a, b) => b - a);
  const left = d - t;
  const due = list.filter((m) => !headsDone.has(m) && d >= m * 60 + 30 && left <= m * 60 && left > 8);
  if (!due.length) return;
  const m = Math.min(...due);                                  // if both are due at once (jumped ahead), say only the nearest
  for (const x of list) if (x >= m) headsDone.add(x);
  announceLeft(m);
}
async function announceLeft(mins) {
  const run = ++warnRun, el = $('warn');
  warning = true;
  const text = 'Hi, just a friendly reminder, this video has ' + (mins === 1 ? 'one minute' : mins + ' minutes') + ' left.';
  $('warnText').textContent = text; el.hidden = false; void el.offsetWidth; el.classList.add('on');
  try { yt.pauseVideo(); } catch {}
  const n = S.mem.narration || {}, t0 = Date.now();
  if (n.on !== false && speechSupported()) warnNarr = speak(text, { voiceName: n.voice, rate: n.rate || 0.9 });
  const alive = () => run === warnRun && warning;
  await sleep(900); if (!alive()) return;
  while (alive() && (Date.now() - t0 < 4500 || (warnNarr && !warnNarr.finished))) await sleep(120);   // at least a few calm seconds, and until the words are said
  if (!alive()) return;
  el.classList.remove('on'); await sleep(reduced() ? 0 : 700); if (!alive()) return;
  stopWarn(); try { yt.playVideo(); } catch {}
}
function stopWarn() {
  warnRun++; warning = false;
  if (warnNarr) { warnNarr.cancel(); warnNarr = null; }
  const el = $('warn'); if (el) { el.classList.remove('on'); el.hidden = true; }
}

// Evening wind-down: the volume slider can't go above the cap.
export function applyVolumeCap() {
  const cap = windNow() ? settings().wind.volume : 100;
  $('cVol').max = String(cap);
  if (+$('cVol').value > cap) $('cVol').value = String(cap);
  try { if (yt && yt.getVolume && yt.getVolume() > cap) yt.setVolume(cap); } catch {}
}
// The remote's Back button: close the options panel first, otherwise leave the video.
export function playerBack() { if (optsOpen()) { closeOpts(); return true; } if (!isOpen()) return false; closePlayer('back'); return true; }

const toggle = () => { if (!yt || warning) return; state === PLAYING || state === BUFFERING ? yt.pauseVideo() : yt.playVideo(); };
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

const muteIcon = (m) => { setIcon($('cMute'), m ? 'muted' : 'sound'); $('cMute').setAttribute('aria-label', m ? 'Sound off. Turn sound on' : 'Mute'); };
export function initPlayerControls() {
  setIcon($('cPlay'), 'pause'); setIcon($('coverPlay'), 'play'); setIcon($('cBack10'), 'back', '10'); setIcon($('cFwd10'), 'fwd', '10'); muteIcon(false); setIcon($('cFull'), 'full');
  $('introSkip').addEventListener('click', (e) => { e.stopPropagation(); endIntro(); });
  $('glass').addEventListener('click', () => { toggle(); bumpUI(); });
  $('coverPlay').addEventListener('click', () => { toggle(); bumpUI(); });
  $('player').addEventListener('mousemove', bumpUI);
  $('player').addEventListener('touchstart', bumpUI, { passive: true });
  $('pBack').addEventListener('click', () => closePlayer('back'));
  $('cPlay').addEventListener('click', () => { toggle(); bumpUI(); });
  $('cBack10').addEventListener('click', () => { skip(-10); bumpUI(); });
  $('cFwd10').addEventListener('click', () => { skip(10); bumpUI(); });
  $('cMute').addEventListener('click', () => { if (!yt) return; if (yt.isMuted()) { userMuted = false; yt.unMute(); muteIcon(false); } else { userMuted = true; yt.mute(); muteIcon(true); } });
  $('cVol').addEventListener('input', (e) => { if (!yt) return; applyVolumeCap(); yt.setVolume(Math.min(+e.target.value, +$('cVol').max)); if (yt.isMuted()) { yt.unMute(); muteIcon(false); } });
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
    if (introActive && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); endIntro(); return; }
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); bumpUI(); }
    else if (e.key === 'ArrowLeft') { skip(-10); bumpUI(); }
    else if (e.key === 'ArrowRight') { skip(10); bumpUI(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = Math.min(100, Math.max(0, +$('cVol').value + (e.key === 'ArrowUp' ? 10 : -10))); $('cVol').value = v; yt && yt.setVolume(v); bumpUI(); }
    else if (e.key === 'MediaPlayPause') { e.preventDefault(); toggle(); bumpUI(); }
    else if (e.key === 'MediaPlay') { e.preventDefault(); if (yt) yt.playVideo(); bumpUI(); }
    else if (e.key === 'MediaPause') { e.preventDefault(); if (yt) yt.pauseVideo(); bumpUI(); }
    else if (e.key === 'MediaRewind' || e.key === 'MediaTrackPrevious') { e.preventDefault(); skip(-10); bumpUI(); }
    else if (e.key === 'MediaFastForward' || e.key === 'MediaTrackNext') { e.preventDefault(); skip(10); bumpUI(); }
    else if (e.key === 'MediaStop') { e.preventDefault(); closePlayer('back'); }
    else if (e.key === 'f') $('cFull').click();
    else if (e.key === 'c') { toggleCC(); bumpUI(); }
    else if (e.key === 'Escape' && optsOpen()) { closeOpts(); bumpUI(); }
    else if ((e.key === 'Escape' && !document.fullscreenElement) || e.key === 'Backspace') closePlayer('back');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveProgress(true); });
  window.addEventListener('pagehide', () => saveProgress(true));
}
