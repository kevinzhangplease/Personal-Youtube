import { $, title, blurb } from './ui.js';
import { S, loadAll, loadLocal, saveLocal, getTheme, overLimit } from './store.js';
import { renderToday, renderLibrary, renderChannel, renderVideo, renderBookmarks, setHooks } from './views.js';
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
  const [, name = '', arg = ''] = location.hash.replace(/^#/, '').split('/');
  return { name: name || 'today', arg };
}
function render() {
  const { name, arg } = route();
  document.querySelectorAll('#nav a').forEach((a) => {
    const on = a.dataset.route === name || (name === 'channel' && a.dataset.route === 'library') || (name === 'video' && a.dataset.route === 'today' && false);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  $('navBookmarks').hidden = !S.cfg.favourites.length;
  $('btnManage').hidden = !S.pin; $('btnLock').hidden = !!S.pin;
  ({ today: renderToday, library: renderLibrary, channel: () => renderChannel(arg), video: () => renderVideo(arg), bookmarks: renderBookmarks }[name] || renderToday)();
  syncClosed();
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
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
render();
loadAll().then(render);
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('ready')));
