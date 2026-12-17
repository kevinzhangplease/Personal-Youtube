import { $, title, blurb } from './ui.js';
import { S, api, loadAll, loadLocal, saveLocal, getTheme, closedState, settings, windNow, channelById, allowed } from './store.js';
import { nextAfter } from './rules.js';
import { topicOf, bookUrl, listFor, pickFor, STARTER_PROMPTS, STARTER_ACTIVITIES } from './habits.js';
import { pickScenes, sceneById, sceneSvg } from './scenes.js';
import { speak, supported as speechSupported, END_LINE } from './narrator.js';
import { applyDeviceMode } from './tv.js';
import { setSettingsHooks } from './settings-ui.js';
import { renderToday, renderLibrary, renderChannel, renderPlaylist, renderVideo, renderBookmarks, renderSearch, setHooks, keepLeftPane } from './views.js';
import { openPlayer, closePlayer, initPlayerControls, isOpen, playerBack, applyVolumeCap } from './player.js';
import { THEMES } from './themes.js';
import { flowMode } from './pager.js';
import { initAppearance, isOpen as themeOpen, closePop } from './appearance.js';
import { initParent, askPin, openManage, lockParent, setParentHooks } from './parent.js';
import { setIcon } from './icons.js';
import { ask, dialogOpen, closeDialog } from './dialog.js';

/* ---------- theme + clock ---------- */
function applyTheme() {
  const pref = getTheme(), d = new Date(), mins = d.getHours() * 60 + d.getMinutes();
  const evening = mins >= 17 * 60 + 30 || mins < 6 * 60 + 30;
  document.documentElement.dataset.theme = pref === 'auto' ? (evening ? 'evening' : 'paper') : THEMES.includes(pref) ? pref : 'paper';
  $('clock').textContent = d.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });
  const wordsOnly = S.cfg && (!settings().thumbs.on || (windNow(d) && settings().wind.hideThumbs));   // evening wind-down can switch pictures off
  if (wordsOnly) document.documentElement.dataset.nothumbs = '1'; else delete document.documentElement.dataset.nothumbs;
  if (windNow(d)) document.documentElement.dataset.wind = '1'; else delete document.documentElement.dataset.wind;   // evening wind-down
}

/* ---------- routing ---------- */
function route() {
  const [, name = '', arg = '', arg2 = ''] = location.hash.replace(/^#/, '').split('/');
  return { name: name || 'today', arg, arg2 };
}
function render() {
  const { name, arg, arg2 } = route();
  document.querySelectorAll('#nav a').forEach((a) => {
    const on = a.dataset.route === name || ((name === 'channel' || name === 'playlist') && a.dataset.route === 'library') || (name === 'video' && a.dataset.route === 'today' && false);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  $('navBookmarks').hidden = !S.cfg.favourites.length;
  const searchOn = settings().search.on; $('searchForm').hidden = !searchOn; $('btnSearch').hidden = !searchOn;
  setSearchOpen(name === 'search' || document.activeElement === $('searchQ'));
  if (name === 'search' && document.activeElement !== $('searchQ')) { try { $('searchQ').value = decodeURIComponent(arg); } catch {} } else if (name !== 'search' && document.activeElement !== $('searchQ')) $('searchQ').value = '';
  $('btnManage').hidden = !S.pin; $('btnLock').hidden = !!S.pin;
  ({ today: renderToday, library: renderLibrary, channel: () => renderChannel(arg, arg2 === 'playlists' ? 'playlists' : 'videos'), playlist: () => renderPlaylist(arg, arg2), video: () => renderVideo(arg, arg2), bookmarks: renderBookmarks, search: () => (searchOn ? renderSearch(arg) : renderToday()) }[name] || renderToday)();
  syncClosed();
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEPTH = { today: 0, library: 1, bookmarks: 1, search: 1, channel: 2, playlist: 3, video: 4 };
let lastName = route().name, lastArg = route().arg, navToken = 0;

// Changing page. A copy of the old sheet is laid over the new screen and folded up (accordion) while the new sheet
// waits; then the new sheet's background unfolds from the top, its title fades in, its content unfolds and its items
// fade in one at a time. When only the content changes (Videos <-> Playlists, library tabs) the sheet and title stay and
// only the content below folds up and unfolds again.
function sheetTransition(fn, { slide = false, contentOnly = false, keepLeft = false } = {}) {
  const v = $('view'), old = v.querySelector('.rpane'), live = !reduced() && !flowMode();
  let ghost = null;
  const src = live && old ? old : null;
  if (src) {
    const r = src.getBoundingClientRect();
    ghost = src.cloneNode(true); ghost.classList.add(contentOnly ? 'ghost-content' : 'ghost');
    // content-only: the whole sheet is copied (so every row keeps the sheet's own styling and nothing shifts), but only the list is visible
    if (contentOnly) for (const k of ghost.children) if (!k.classList.contains('paged')) k.style.visibility = 'hidden'; ghost.setAttribute('aria-hidden', 'true');
    // the copy is a still picture of the old page: strip any animation state it was caught in
    for (const e of [ghost, ...ghost.querySelectorAll('*')]) e.classList.remove('reveal', 'enter', 'turning');
    ghost.style.removeProperty('--d');
    Object.assign(ghost.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: '0' });
  }
  keepLeftPane(keepLeft ? v.querySelector('.lpane') : null);
  fn();
  if (ghost) {
    // it lives in its own layer, so refreshing the screen underneath can't disturb it
    let layer = document.getElementById('ghosts'); if (!layer) { layer = document.createElement('div'); layer.id = 'ghosts'; document.body.append(layer); }
    layer.append(ghost);
    const gone = () => ghost.remove();
    (contentOnly ? ghost.querySelector(':scope > .paged') || ghost : ghost).animate([{ clipPath: 'inset(0 -40px -40px -40px)' }, { clipPath: 'inset(0 -40px 100% -40px)' }], { duration: contentOnly ? 450 : 650, easing: 'ease-in', fill: 'forwards' }).finished.then(gone, gone);
    setTimeout(gone, 1500);
  }
  const nr = v.querySelector('.rpane');
  if (live && nr) {
    const target = contentOnly && ghost ? nr.querySelector(':scope > .paged') : nr;
    if (target) {
      target.style.setProperty('--d', ghost ? (contentOnly ? '450ms' : '650ms') : '0ms');
      target.classList.add('reveal'); if (target === nr) target.classList.add('enter');
      setTimeout(() => { target.classList.remove('reveal', 'enter'); target.style.removeProperty('--d'); }, 4200);
    }
  }
  const lp = v.querySelector('.lpane');
  if (slide && lp && live) lp.classList.add('slide-in');
}

async function turnPage() {
  const { name, arg } = route(), same = name === lastName;
  const contentOnly = same && name === 'channel' && arg === lastArg;
  lastName = name; lastArg = arg; ++navToken; keepLeftPane(null);
  if (reduced() || (same && name === 'search')) { render(); return; }
  sheetTransition(render, { slide: !same, contentOnly, keepLeft: contentOnly });
}

const rerender = () => { const y = window.scrollY; render(); if (flowMode()) window.scrollTo(0, y); };

/* ---------- the library resting (quiet hours, daily limits) ---------- */
const CLOSED_TEXT = {
  quiet: (s) => ({ eyebrow: 'Quiet time', title: 'The library is resting.', msg: 'It opens again at ' + s.opensAt + '.' }),
  minutes: () => ({ eyebrow: 'For today', title: 'The library is resting.', msg: 'That’s enough for today. See you tomorrow.' }),
  shows: () => ({ eyebrow: 'For today', title: 'That was the last show.', msg: 'You’ve watched all of today’s shows. See you tomorrow.' }),
};
let closedReason = '';
function syncClosed() {
  restHold.label();   // without a PIN it has to be held, so a child can't use it to skip the limit
  const s = S.loaded ? closedState() : { closed: false };
  closedReason = s.closed ? s.reason : '';
  if (s.closed) { const t = CLOSED_TEXT[s.reason](s); $('closedEyebrow').textContent = t.eyebrow; $('closedTitle').textContent = t.title; $('closedMsg').textContent = t.msg; }
  $('closed').hidden = !(s.closed && $('endcard').hidden && !isOpen() && $('parent').hidden);   // the end card, the break and the parent area come first
}
const manageFromRest = () => { openManage(); syncClosed(); };   // the resting screen steps aside while the parent area is open
const openFromRest = () => askPin(async () => {
  const minutes = closedReason === 'minutes' && S.cfg.dailyMinutes > 0, shows = closedReason === 'shows';
  if (!minutes && !shows) return manageFromRest();
  const pick = await ask({
    title: minutes ? 'Today’s time is used up' : 'Today’s shows are used up',
    text: minutes ? 'You can give a little more time, or change the limits in the parent area.' : 'You can allow one more show, or change the limits in the parent area.',
    buttons: [{ label: minutes ? 'Add 15 minutes' : 'Allow one more show', value: 'more', kind: 'primary' }, { label: 'Open parent settings', value: 'settings' }, { label: 'Cancel', value: null }] });
  if (pick === 'more') {
    if (minutes) S.mem.usage.extraMins = (S.mem.usage.extraMins || 0) + 15; else S.mem.usage.extraShows = (S.mem.usage.extraShows || 0) + 1;
    saveLocal(); syncClosed();
  } else if (pick === 'settings') manageFromRest();
});

/* ---------- playback, the end of a show, and the little break ---------- */
const fmtMS = (ms) => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const breakLeft = () => Math.max(0, (S.mem.breakUntil || 0) - Date.now());
let breakTimer = 0;

// Each break shows 3–5 small animated scenes of kids at play (picked at random), one after another,
// with a bar that fills in step with the time that has passed.
let shownScene = '';
function showScene(id) {
  if (id === shownScene) return;
  const first = !shownScene; shownScene = id;
  const el = $('breakScene'), apply = () => { el.innerHTML = sceneSvg(sceneById(id)); el.classList.remove('swap'); };
  if (first || reduced()) apply(); else { el.classList.add('swap'); setTimeout(apply, 650); }
}
function runBreak() {
  clearInterval(breakTimer);
  shownScene = '';
  if (!Array.isArray(S.mem.breakScenes) || S.mem.breakScenes.length < 3) { S.mem.breakScenes = pickScenes(); saveLocal(); }
  const ids = S.mem.breakScenes, until = S.mem.breakUntil || 0;
  const total = Math.max(1000, until - (S.mem.breakStart || until - 120000));
  const step = () => {
    const left = breakLeft(), frac = Math.min(1, Math.max(0, 1 - left / total));
    if (left > 0) {
      $('breakBox').hidden = false; $('endActions').hidden = true; $('breakTime').textContent = fmtMS(left) + ' left';
      showScene(ids[Math.min(ids.length - 1, Math.floor(frac * ids.length))]);
      $('breakTrack').setAttribute('aria-valuenow', String(Math.round(frac * 100)));
      $('breakFill').style.width = Math.min(100, (1 - Math.max(0, left - 1000) / total) * 100) + '%';   // one second ahead, so the slide into place ends exactly on time
    } else { clearInterval(breakTimer); $('breakFill').style.width = '100%'; $('breakBox').hidden = true; $('endActions').hidden = false; $('endBack').focus(); }
  };
  step();
  if (breakLeft() > 0) { holdReset(); holdLabel(); $('breakSkip').hidden = false; breakTimer = setInterval(step, 1000); }
}

// The end-of-show line is read aloud in the same voice as the title card (if narration is on).
let endSpeech = null, endSpeechTimer = 0;
function stopEndSpeech() { clearTimeout(endSpeechTimer); if (endSpeech) { endSpeech.cancel(); endSpeech = null; } }
function sayEnd() {
  stopEndSpeech();
  const n = S.mem.narration || {};
  if (n.on === false || !speechSupported()) return;
  endSpeechTimer = setTimeout(() => { endSpeech = speak(END_LINE, { voiceName: n.voice, rate: n.rate || 0.9 }); }, 600);
}

// The kind of show it was (its category), for the question and the break idea.
function catOf(v) { const ch = v && (v.ch || channelById(v.channelId)); const k = ch && S.cfg.categories.find((x) => x.id === ch.categoryId); return { id: k ? k.id : '_all', name: k ? k.name : '' }; }

function showEnd(vid) {
  const st = settings(), cat = catOf(vid), key = vid ? vid.id : '';
  // After the day's last show the library closes like a book, instead of going back to the shelf.
  const closing = st.lastShow.on && closedState().closed;
  $('endcard').classList.toggle('closing', closing);
  $('endEyebrow').textContent = closing ? 'That was the last show' : 'That’s the end';
  // One open question, and a library book about the same topic.
  const q = st.prompts.on ? pickFor(listFor(st.prompts.custom, cat.id, cat.name, STARTER_PROMPTS), key) : '';
  $('endPrompt').hidden = !q; $('endPrompt').textContent = q;
  const topic = st.books.on && vid ? topicOf(vid.title, vid.ch ? vid.ch.title : vid.chTitle) : '';
  $('endBook').hidden = !topic;
  if (topic) { $('endBook').href = bookUrl(topic); $('endBookTopic').textContent = topic; }
  // An off-screen idea for the break.
  $('breakMsg').textContent = st.activities.on ? pickFor(listFor(st.activities.custom, cat.id, cat.name, STARTER_ACTIVITIES), key + 'b') : 'A little break: stretch and sip some water.';
  $('endBack').textContent = closing ? 'Goodnight, library' : 'Back to today';
  if (closing) {
    $('endNext').hidden = true; setEndHeading('The library is closing for today.');
    S.mem.breakUntil = 0; saveLocal(); stopEndSpeech();
    $('endcard').hidden = false; runBreak(); return;
  }
  const nx = $('endNext'); nx.hidden = true;                    // a suggestion the child must choose; never plays by itself
  if (st.nextEpisode.on && S.playCtx && vid) {
    const list = S.plVideos[S.playCtx] || [];
    let next = nextAfter(list, vid.id);
    while (next && !allowed({ ...next, ch: channelById(next.channelId) })) next = nextAfter(list, next.id);
    if (next) { nx.hidden = false; nx.textContent = 'Next in this playlist: ' + title(next.title); nx.href = '#/video/' + next.id + '/' + S.playCtx; }
  }
  if (st.breaks.on) { S.mem.breakStart = Date.now(); S.mem.breakUntil = S.mem.breakStart + st.breaks.minutes * 60000; S.mem.breakScenes = pickScenes(); saveLocal(); }
  // With breaks on, the whole message is the big heading and is read aloud; with breaks off it is just "Well watched."
  setEndHeading(st.breaks.on ? END_LINE : 'Well watched.');
  $('endcard').hidden = false; runBreak();
  if (st.breaks.on) sayEnd(); else stopEndSpeech();
}
const setEndHeading = (t) => { $('endHeading').textContent = t; $('endHeading').classList.toggle('long', t.length > 40); };
const closeEnd = () => { stopEndSpeech(); $('endcard').hidden = true; syncClosed(); };
$('endBack').addEventListener('click', closeEnd);
$('endNext').addEventListener('click', closeEnd);
const skipBreak = () => askPin(() => { S.mem.breakUntil = 0; saveLocal(); runBreak(); });
// Without a PIN, a child could get past a parent-only button with one tap, so it has to be held for 3 seconds.
// Used by "Skip break" on the end card and "Parent" on the resting screen.
const HOLD_MS = 3000;
const holdNeeded = () => !S.cfg.pinRequired;
function holdButton(btn, action, labels) {
  let t = 0, start = 0, raf = 0;
  const reset = () => { clearTimeout(t); cancelAnimationFrame(raf); start = 0; btn.style.setProperty('--hold', '0'); btn.classList.remove('holding'); };
  const label = () => { btn.querySelector('.hold-lbl').textContent = holdNeeded() ? labels.hold : labels.tap; btn.classList.toggle('hold', holdNeeded()); };
  const begin = (e) => {
    if (!holdNeeded() || start) return;
    if (e) e.preventDefault();
    start = performance.now(); btn.classList.add('holding');
    const draw = () => { if (!start) return; btn.style.setProperty('--hold', String(Math.min(1, (performance.now() - start) / HOLD_MS))); raf = requestAnimationFrame(draw); };
    draw();
    t = setTimeout(() => { reset(); action(); }, HOLD_MS);
  };
  btn.addEventListener('pointerdown', (e) => { if (e.button === 0) begin(e); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, () => { if (start) reset(); });
  btn.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (holdNeeded()) begin(); else if (!e.repeat) action(); } });
  btn.addEventListener('keyup', (e) => { if ((e.key === ' ' || e.key === 'Enter') && start) reset(); });
  btn.addEventListener('click', (e) => { if (!holdNeeded() && e.detail !== 0) action(); });
  btn.addEventListener('contextmenu', (e) => { if (start) e.preventDefault(); });
  return { reset, label };
}
const breakHold = holdButton($('breakSkip'), skipBreak, { hold: 'Hold to skip the break (parent)', tap: 'Skip break (parent)' });
const holdReset = breakHold.reset, holdLabel = breakHold.label;
const restHold = holdButton($('tuParent'), openFromRest, { hold: 'Hold for parent settings', tap: 'Parent' });

function play(v, plId = '', opts = {}) {
  stopEndSpeech();
  if (breakLeft() > 0) { setEndHeading(END_LINE); $('endcard').hidden = false; runBreak(); return; }   // still on a break
  S.playCtx = plId;
  $('endcard').classList.remove('closing');
  openPlayer(v, (reason, vid) => {
    if (reason === 'ended') showEnd(vid);
    rerender();
  }, opts);
}

/* ---------- the remote's Back button (also used by the Android TV app) ---------- */
window.tvBack = () => {
  if (dialogOpen()) { closeDialog(); return true; }
  if (themeOpen()) { closePop(); return true; }
  if (!$('pinDlg').hidden) { $('pinCancel').click(); return true; }
  if (!$('parent').hidden) { $('pDone').click(); return true; }
  if (isOpen()) return playerBack();
  if (!$('endcard').hidden) { if (breakLeft() <= 0) closeEnd(); return true; }
  if (route().name !== 'today') { history.back(); return true; }
  return false;   // already home: let the app decide (the TV app exits)
};
document.addEventListener('keydown', (e) => { if (e.key === 'GoBack' || e.key === 'BrowserBack') { if (window.tvBack()) e.preventDefault(); } });

/* ---------- search ---------- */
// On phones the search is a magnifier that unfolds into the full box (on wider screens the box is always there).
function setSearchOpen(on) { $('searchForm').classList.toggle('open', !!on); $('btnSearch').setAttribute('aria-expanded', String(!!on)); }
$('btnSearch').addEventListener('click', () => {
  if ($('searchForm').classList.contains('open') && !$('searchQ').value.trim()) { setSearchOpen(false); return; }   // tap again to fold it away
  setSearchOpen(true); $('searchQ').focus();
});
$('searchQ').addEventListener('blur', () => setTimeout(() => { if (!$('searchQ').value.trim() && route().name !== 'search' && document.activeElement !== $('searchQ')) setSearchOpen(false); }, 150));
let searchTimer = 0;
function goSearch(value) {
  const q = value.trim();
  if (!q) { if (route().name === 'search') { history.replaceState(null, '', '#/search/'); render(); } return; }
  const hash = '#/search/' + encodeURIComponent(q);
  if (route().name === 'search') { history.replaceState(null, '', hash); const y = window.scrollY; render(); window.scrollTo(0, y); }
  else location.hash = hash;
}
$('searchQ').addEventListener('input', (e) => { clearTimeout(searchTimer); searchTimer = setTimeout(() => goSearch(e.target.value), 250); });
$('searchForm').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(searchTimer); goSearch($('searchQ').value); $('searchQ').blur(); });
$('searchQ').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('searchQ').value = ''; goSearch(''); $('searchQ').blur(); e.stopPropagation(); } });
document.addEventListener('keydown', (e) => {   // "/" jumps to the search box
  if (e.key !== '/' || e.ctrlKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  if (isOpen() || !$('parent').hidden || !$('pinDlg').hidden || $('searchForm').hidden) return;
  e.preventDefault(); setSearchOpen(true); $('searchQ').focus();
});

/* ---------- keyboard: arrows move through the page, Esc goes back ---------- */
document.addEventListener('keydown', (e) => {
  if (dialogOpen() || isOpen() || themeOpen() || !$('pinDlg').hidden || !$('parent').hidden || !$('closed').hidden || !$('endcard').hidden) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const els = [...document.querySelectorAll('#nav a, #topright button, #view a, #view button')].filter((el) => !el.hidden && el.offsetParent !== null);
    if (!els.length) return;
    const i = els.indexOf(document.activeElement), dir = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1;
    els[Math.min(els.length - 1, Math.max(0, i + dir))].focus(); e.preventDefault();
  } else if ((e.key === 'Escape' || e.key === 'Backspace') && route().name !== 'today') { history.back(); e.preventDefault(); }
});

/* ---------- start ---------- */
loadLocal(); applyDeviceMode(); applyTheme(); setInterval(() => { applyTheme(); syncClosed(); applyVolumeCap(); }, 30000);
initPlayerControls(); initParent(); initAppearance(applyTheme);
// When a list arrives late (playlists, most-watched), the content unfolds as it appears.
function loadedReveal() {
  rerender();
  const pg = $('view').querySelector('.rpane > .paged');
  if (pg && !reduced() && !flowMode()) { pg.style.setProperty('--d', '0ms'); pg.classList.add('reveal'); setTimeout(() => { pg.classList.remove('reveal'); pg.style.removeProperty('--d'); }, 4000); }
}
setHooks({ rerender, play, flip: (fn) => sheetTransition(fn, { contentOnly: true }), loaded: loadedReveal });
setParentHooks({ changed: rerender, locked: rerender, theme: applyTheme });
setSettingsHooks({ deviceChanged: () => { applyDeviceMode(); render(); }, settingsChanged: () => { applyTheme(); applyVolumeCap(); syncClosed(); } });
setIcon($('btnLock'), 'lock'); setIcon($('btnSearch'), 'search');
$('btnLock').addEventListener('click', () => askPin(openManage));
$('btnManage').addEventListener('click', openManage);
window.addEventListener('hashchange', turnPage);
matchMedia('(max-width:820px), (max-height:520px)').addEventListener('change', () => { if (S.loaded) rerender(); });
render();
// Channel names, pictures and descriptions refresh themselves (checked on open, then every few hours).
async function autoRefresh() {
  const now = Date.now(), stale = (c) => !c.checkedAt || now - c.checkedAt > 7 * 864e5 || (!c.description && now - c.checkedAt > 864e5);
  if (!S.cfg.channels.some(stale)) return;
  try { const j = await api('/api/refresh', { method: 'POST' }); if (j.updated) { S.cfg = await api('/api/config'); rerender(); } } catch {}
}
let lastLoad = Date.now();
loadAll().then(() => { lastLoad = Date.now(); applyTheme(); applyVolumeCap(); sheetTransition(render); autoRefresh(); if (breakLeft() > 0) { setEndHeading(END_LINE); $('endcard').hidden = false; runBreak(); } });

// Coming back to the page after a while: fetch the latest list (switchable per device).
function refreshOnReturn() {
  if (document.hidden || S.mem.device.refreshOnReturn === false || Date.now() - lastLoad < 120000 || isOpen() || !$('parent').hidden) return;
  lastLoad = Date.now();
  loadAll().then(rerender);
}
document.addEventListener('visibilitychange', refreshOnReturn);
window.addEventListener('focus', refreshOnReturn);
setInterval(autoRefresh, 6 * 3600 * 1000);
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('ready')));
