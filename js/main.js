import { $, title, blurb } from './ui.js';
import { S, api, loadAll, loadLocal, saveLocal, getTheme, overLimit } from './store.js';
import { renderToday, renderLibrary, renderChannel, renderPlaylist, renderVideo, renderBookmarks, setHooks } from './views.js';
import { openPlayer, closePlayer, initPlayerControls, isOpen } from './player.js';
import { THEMES } from './themes.js';
import { initAppearance, isOpen as themeOpen } from './appearance.js';
import { initParent, askPin, openManage, lockParent, setParentHooks } from './parent.js';

/* ---------- theme + clock ---------- */
function applyTheme() {
  const pref = getTheme(), d = new Date(), mins = d.getHours() * 60 + d.getMinutes();
  const evening = mins >= 17 * 60 + 30 || mins < 6 * 60 + 30;
  document.documentElement.dataset.theme = pref === 'auto' ? (evening ? 'evening' : 'paper') : THEMES.includes(pref) ? pref : 'paper';
  $('clock').textContent = d.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });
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
  $('btnManage').hidden = !S.pin; $('btnLock').hidden = !!S.pin;
  ({ today: renderToday, library: renderLibrary, channel: () => renderChannel(arg, arg2 === 'playlists' ? 'playlists' : 'videos'), playlist: () => renderPlaylist(arg, arg2), video: () => renderVideo(arg), bookmarks: renderBookmarks }[name] || renderToday)();
  syncClosed();
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEPTH = { today: 0, library: 1, bookmarks: 1, channel: 2, playlist: 3, video: 4 };
let lastName = route().name, navToken = 0;

// Lines of the new page appear one after another, like reading down a page.
function reveal() {
  const v = $('view'); if (reduced()) return;
  let i = 0;
  v.querySelectorAll('.hello > *, .chhead > *, .vpage > *, .shead, .row, .toolbar, .end, .note, .empty > *').forEach((el) => { el.classList.add('rise'); el.style.setProperty('--i', Math.min(i++, 9)); });
  v.classList.add('stagger');
  clearTimeout(reveal.t); reveal.t = setTimeout(() => { v.classList.remove('stagger'); v.querySelectorAll('.rise').forEach((el) => el.classList.remove('rise')); }, 2800);
}

// Turning a page: the old one slides away and fades, the new one arrives.
async function turnPage() {
  const token = ++navToken, v = $('view'), { name } = route();
  const d1 = DEPTH[name] ?? 0, d0 = DEPTH[lastName] ?? 0, back = d1 < d0, same = d1 === d0;
  lastName = name;
  if (reduced()) { render(); window.scrollTo(0, 0); return; }
  v.dataset.dir = same ? 'same' : back ? 'back' : 'fwd';
  v.classList.add('leaving');
  await new Promise((r) => setTimeout(r, 300));
  if (token !== navToken) return;
  render(); window.scrollTo(0, 0);
  v.classList.remove('leaving'); v.classList.add('pre'); void v.offsetWidth; v.classList.remove('pre');
  reveal();
}

const rerender = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };

/* ---------- limit / closed screen ---------- */
function syncClosed() {
  $('tuParent').hidden = !S.cfg.pinRequired;   // without a PIN, kids could use it to skip the limit
  $('closed').hidden = !(S.loaded && overLimit());
}
$('tuParent').addEventListener('click', () => askPin(() => {
  if (S.cfg.dailyMinutes > 0 && confirm('Give 15 more minutes today?\n\nOK = yes, 15 more minutes\nCancel = open parent settings instead')) {
    S.mem.usage.extraMins = (S.mem.usage.extraMins || 0) + 15; saveLocal(); syncClosed();
  } else openManage();
}));

/* ---------- playback ---------- */
function play(v) {
  openPlayer(v, (reason, vid) => {
    if (reason === 'ended') { $('endTitle').textContent = title(vid && vid.title); $('endcard').hidden = false; $('endBack').focus(); }
    rerender();
  });
}
$('endBack').addEventListener('click', () => { $('endcard').hidden = true; });

/* ---------- keyboard: arrows move through the page, Esc goes back ---------- */
document.addEventListener('keydown', (e) => {
  if (isOpen() || themeOpen() || !$('pinDlg').hidden || !$('parent').hidden || !$('closed').hidden) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const els = [...document.querySelectorAll('#nav a, #topright button, #view a, #view button')].filter((el) => !el.hidden && el.offsetParent !== null);
    if (!els.length) return;
    const i = els.indexOf(document.activeElement), dir = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1;
    els[Math.min(els.length - 1, Math.max(0, i + dir))].focus(); e.preventDefault();
  } else if ((e.key === 'Escape' || e.key === 'Backspace') && route().name !== 'today') { history.back(); e.preventDefault(); }
});

/* ---------- start ---------- */
loadLocal(); applyTheme(); setInterval(applyTheme, 30000);
initPlayerControls(); initParent(); initAppearance(applyTheme);
setHooks({ rerender, play });
setParentHooks({ changed: rerender, locked: rerender, theme: applyTheme });
$('btnLock').addEventListener('click', () => askPin(openManage));
$('btnManage').addEventListener('click', openManage);
window.addEventListener('hashchange', turnPage);
render();
// Channel names, pictures and descriptions refresh themselves (checked on open, then every few hours).
async function autoRefresh() {
  const now = Date.now(), stale = (c) => !c.checkedAt || now - c.checkedAt > 7 * 864e5 || (!c.description && now - c.checkedAt > 864e5);
  if (!S.cfg.channels.some(stale)) return;
  try { const j = await api('/api/refresh', { method: 'POST' }); if (j.updated) { S.cfg = await api('/api/config'); rerender(); } } catch {}
}
loadAll().then(() => { render(); reveal(); autoRefresh(); });
setInterval(autoRefresh, 6 * 3600 * 1000);
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('ready')));
