// The app's own small question panel (instead of the browser's OK/Cancel box), and a short note with Undo.
// Both work with a mouse, a touch screen, a keyboard and a TV remote (arrows move between buttons, Back cancels).
import { h } from './ui.js';

let open = null;   // the panel on screen: { el, finish }
export const dialogOpen = () => !!open;
export function closeDialog() { if (open) open.finish(null); }

// ask({ title, text, buttons: [{ label, value, kind: 'primary' | 'danger' | 'quiet' }], input: { placeholder, value, maxlength } })
// Resolves with the chosen button's value (and the typed text as .text when there is a field), or null when cancelled.
export function ask({ title, text = '', buttons = [], input = null }) {
  if (open) open.finish(null);
  return new Promise((resolve) => {
    const prev = document.activeElement;
    const field = input ? h('input', { type: 'text', class: 'dlg-field', placeholder: input.placeholder || '', maxlength: String(input.maxlength || 40), value: input.value || '', 'aria-label': title }) : null;
    const btns = buttons.map((b) => h('button', { type: b.submit ? 'submit' : 'button', class: b.kind === 'primary' ? 'btn' : 'quiet' + (b.kind === 'danger' ? ' danger' : ''), onclick: (e) => { if (!b.submit) { e.preventDefault(); finish(b.value); } } }, b.label));
    const form = h('form', { class: 'sheet dlg', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'dlgTitle', 'aria-describedby': text ? 'dlgText' : null, onsubmit: (e) => { e.preventDefault(); const s = buttons.find((b) => b.submit); finish(s ? s.value : null); } },
      h('h2', { id: 'dlgTitle', text: title }),
      text ? h('p', { id: 'dlgText', class: 'muted', text }) : null,
      field,
      h('div', { class: 'btns dlg-btns' }, ...btns));
    const el = h('section', { class: 'modal dlg-wrap', onclick: (e) => { if (e.target === el) finish(null); } }, form);
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack') { e.preventDefault(); e.stopPropagation(); finish(null); return; }
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') && document.activeElement !== field) {
        const i = btns.indexOf(document.activeElement), d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
        btns[(i + d + btns.length) % btns.length].focus(); e.preventDefault(); e.stopPropagation();
      }
      if (e.key === 'Tab') {   // keep the keyboard inside the panel
        const f = [field, ...btns].filter(Boolean), i = f.indexOf(document.activeElement);
        e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
      e.stopPropagation();
    };
    function finish(value) {
      if (!open || open.el !== el) return;
      document.removeEventListener('keydown', onKey, true);
      el.remove(); open = null;
      if (prev && prev.focus && prev.isConnected) prev.focus();
      resolve(value == null ? null : field ? { value, text: field.value.trim() } : value);
    }
    open = { el, finish };
    document.addEventListener('keydown', onKey, true);
    document.body.append(el);
    (field || btns.find((b, i) => buttons[i].kind === 'primary') || btns[0]).focus();
  });
}

// A short note at the bottom of the screen, optionally with an Undo button. New notes stack above older ones.
export function toast(text, { undo = null, ms = 8000 } = {}) {
  let stack = document.getElementById('toasts');
  if (!stack) { stack = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(stack); }
  let timer = 0;
  const gone = () => { clearTimeout(timer); if (!t.isConnected) return; t.classList.add('out'); setTimeout(() => t.remove(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 250); };
  const t = h('div', { class: 'toast' }, h('span', { text }),
    undo ? h('button', { type: 'button', class: 'toast-undo', onclick: () => { gone(); undo(); } }, 'Undo') : null,
    h('button', { type: 'button', class: 'toast-x', 'aria-label': 'Dismiss', onclick: gone }, '×'));
  stack.append(t);
  timer = setTimeout(gone, ms);
  return gone;
}
