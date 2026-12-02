// Pages instead of scrolling. A "pager" takes a list of blocks (rows, cards, headings), measures how many fit
// in the space it is given, and lays them out as pages that fold up and unfold like an accordion.
import { h } from './ui.js';

const FLOW = '(max-width:820px), (max-height:520px)';          // phones and very short screens just scroll
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const flowMode = () => matchMedia(FLOW).matches;

const live = new Set();            // pagers currently on screen
const memory = new Map();          // which page each list was on, so Back returns to the same page

export function paged(rawBlocks, opts = {}) {
  const blocks = rawBlocks.flat().filter(Boolean);
  const stage = h('div', { class: 'pgstage' });
  const bar = h('nav', { class: 'pager', 'aria-label': opts.label || 'Pages' });
  const prev = h('button', { class: 'quiet', type: 'button', 'aria-label': 'Previous page', onclick: () => go(st.cur - 1) }, '‹ Back');
  const status = h('span', { class: 'pgnum', 'aria-live': 'polite' });
  const next = h('button', { class: 'quiet turn', type: 'button', 'aria-label': 'Turn the page', onclick: () => go(st.cur + 1) }, 'Turn the page ›');
  bar.append(prev, status, next);
  const el = h('div', { class: 'paged' + (opts.cls ? ' ' + opts.cls : '') }, stage, bar);
  const st = { blocks, pages: [], els: [], cur: 0, busy: false, w: 0, h: 0, key: opts.key || '' };
  el._pager = st;

  const pageEl = (items) => { const d = h('div', { class: 'pg ' + (opts.pgClass || '') }); d.append(...items); return d; };

  function updateBar() {
    const n = st.pages.length;
    bar.hidden = n <= 1;
    status.textContent = 'Page ' + (st.cur + 1) + ' of ' + n;
    prev.disabled = st.cur <= 0; next.disabled = st.cur >= n - 1;
  }

  // Cut the measured items into pages: returns [start, end) index ranges.
  function breakInto(items) {
    const H = stage.clientHeight - 2;
    const rects = items.map((b) => b.getBoundingClientRect());
    const pages = []; let start = 0, top = rects.length ? rects[0].top : 0;
    for (let i = 0; i < items.length; i++) {
      if (i > start && rects[i].bottom - top > H) {
        let j = i;
        while (j - 1 > start && Math.abs(rects[j - 1].top - rects[i].top) < 2) j--;          // keep a row of cards together
        while (j - 1 > start && blocks[j - 1].classList.contains('shead')) j--;               // never end a page on a heading
        pages.push([start, j]); start = j; top = rects[j].top; i = j - 1;
      }
    }
    if (start < items.length || !pages.length) pages.push([start, items.length]);
    return pages;
  }

  function layout() {
    if (!el.isConnected) { live.delete(el); return; }
    const flow = flowMode();
    el.classList.toggle('flow', flow);
    st.w = stage.clientWidth; st.h = stage.clientHeight;
    const first = !st.els.length;
    if (flow) { if (!first && st.sig === 'flow') return; st.sig = 'flow'; st.pages = [blocks]; }
    else {
      if (!st.h) return;
      // The first time the real blocks are measured; later only copies are, so nothing on screen is moved or restarted.
      const items = first ? blocks : blocks.map((b) => b.cloneNode(true));
      const probe = pageEl([]); probe.classList.add('probe');
      if (first) stage.replaceChildren(probe); else stage.append(probe);
      probe.append(...items);
      const ranges = breakInto(items);
      if (!first) probe.remove();
      const sig = ranges.map(([a, b]) => b - a).join(',');
      if (!first && sig === st.sig) return;                 // same pages as before: leave the screen alone
      st.sig = sig; st.pages = ranges.map(([a, b]) => blocks.slice(a, b));
    }
    st.els = st.pages.map(pageEl);
    if (st.start == null) {
      const mem = memory.get(st.key);
      let n = mem != null ? mem : 0;
      if (mem == null && opts.startAt) { const i = blocks.findIndex((b) => b.matches && b.matches(opts.startAt)); if (i >= 0) n = st.pages.findIndex((p) => p.includes(blocks[i])); }
      st.cur = Math.max(0, n); st.start = st.cur;
    }
    st.cur = Math.min(st.cur, st.pages.length - 1);
    stage.replaceChildren(st.els[st.cur]);
    st.busy = false; updateBar();
  }

  function go(n) {
    n = Math.max(0, Math.min(st.pages.length - 1, n));
    if (n === st.cur || st.busy) return;
    const forward = n > st.cur, from = st.els[st.cur], to = st.els[n];
    st.cur = n; if (st.key) memory.set(st.key, n);
    updateBar();
    if (document.activeElement && document.activeElement.disabled) (forward ? prev : next).focus();
    if (reduced()) { stage.replaceChildren(to); return; }
    st.busy = true;
    // The old page folds up from the bottom (accordion), then the new page unfolds from the top
    // with its items fading in one at a time. (Timed by the animation itself, never by an event that might not arrive.)
    clearTimeout(st.tClean); clearTimeout(st.tBusy); el.classList.remove('turning'); el.style.removeProperty('--d');
    stage.replaceChildren(from);
    const fold = stage.animate([{ clipPath: 'inset(0 -40px -40px -40px)' }, { clipPath: 'inset(0 -40px 100% -40px)' }], { duration: 450, easing: 'ease-in', fill: 'forwards' });
    let went = false;
    const unfold = () => {
      if (went) return; went = true; fold.cancel();
      stage.replaceChildren(st.els[st.cur]);
      el.style.setProperty('--d', '250ms'); el.classList.add('turning');
      st.tBusy = setTimeout(() => { st.busy = false; }, 800);
      st.tClean = setTimeout(() => { el.classList.remove('turning'); el.style.removeProperty('--d'); }, 3200);
    };
    fold.finished.then(unfold, unfold);
    setTimeout(unfold, 900);
  }

  st.layout = layout; st.go = go;
  live.add(el);
  new ResizeObserver(() => { if (stage.clientWidth !== st.w || stage.clientHeight !== st.h) layout(); }).observe(stage);
  return el;
}

// Called after the screen is put on the page, so the pagers can measure themselves.
export function layoutPagers() { for (const el of [...live]) el._pager.layout(); }
document.fonts && document.fonts.ready.then(layoutPagers);

// PageDown / PageUp turn the page of the main list.
document.addEventListener('keydown', (e) => {
  if ((e.key !== 'PageDown' && e.key !== 'PageUp') || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  const pl = document.getElementById('player'); if (pl && !pl.hidden) return;
  const p = document.querySelector('#view .rpane .paged') || document.querySelector('#view .paged');
  if (!p || !p._pager) return;
  p._pager.go(p._pager.cur + (e.key === 'PageDown' ? 1 : -1)); e.preventDefault();
});
