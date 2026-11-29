// Appearance picker: available on every page, no parent lock.
import { $, h } from './ui.js';
import { getTheme, setTheme } from './store.js';
import { THEME_INFO } from './themes.js';

let onChange = () => {};

function render() {
  const cur = getTheme(), grid = $('themeGrid'); grid.replaceChildren();
  for (const t of THEME_INFO) {
    const sw = t.id === 'auto'
      ? h('span', { class: 'swatch', style: 'background:linear-gradient(135deg,#F6F1E7 50%,#1C1A17 50%)' }, h('i', { style: 'background:#B0502F' }))
      : h('span', { class: 'swatch', style: 'background:' + t.bg + ';color:' + t.ink + ';border-color:' + t.line }, h('b', { text: 'Aa' }), h('i', { style: 'background:' + t.accent }));
    grid.append(h('button', { class: 'theme', role: 'radio', 'aria-checked': String(cur === t.id), title: t.note || '', onclick: () => { setTheme(t.id); onChange(); render(); } }, sw, h('span', { class: 'tname', text: t.name })));
  }
}

export const isOpen = () => !$('themePop').hidden;
export function closePop() { $('themePop').hidden = true; $('btnTheme').setAttribute('aria-expanded', 'false'); }

export function initAppearance(changed) {
  onChange = changed;
  $('btnTheme').addEventListener('click', (e) => {
    e.stopPropagation();
    const open = $('themePop').hidden;
    if (open) { render(); $('themePop').hidden = false; } else $('themePop').hidden = true;
    $('btnTheme').setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (e) => { if (isOpen() && !$('themeWrap').contains(e.target)) closePop(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { closePop(); $('btnTheme').focus(); } });
}
