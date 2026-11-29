// Small helpers shared by every screen.
export const $ = (id) => document.getElementById(id);

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}

// Titles and descriptions without emoji (keeps ©, ®, ™ and normal punctuation).
const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u200d\ufe0f\u20e3]/gu;
export function plain(s) {
  return String(s == null ? '' : s).replace(EMOJI, (m) => ('©®™'.includes(m) ? m : '')).replace(/[ \t]{2,}/g, ' ').replace(/^\s+|\s+$/g, '').replace(/\s+([|:;,.!?])(?=\s|$)/g, ' $1').replace(/ {2,}/g, ' ');
}

export function dayKey() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

export function fmtTime(s) {
  s = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(s / 60), x = s % 60, hr = Math.floor(m / 60);
  return (hr ? hr + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
}

// "12 min", "1 hr 5 min"
export function fmtLen(s) {
  if (!s) return '';
  s = Math.round(s);
  if (s < 60) return s + ' sec';
  const m = Math.round(s / 60);
  if (m < 60) return m + ' min';
  const hr = Math.floor(m / 60), r = m % 60;
  return hr + ' hr' + (r ? ' ' + r + ' min' : '');
}

export function ago(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!isFinite(s)) return '';
  const u = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [n, name] of u) if (s >= n) { const v = Math.floor(s / n); return v + ' ' + name + (v > 1 ? 's' : '') + ' ago'; }
  return 'just now';
}

export function greeting(d = new Date()) {
  const hr = d.getHours();
  return hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : hr < 21 ? 'Good evening' : 'Good night';
}
export const longDate = (d = new Date()) => d.toLocaleDateString('en-CA', { weekday: 'long', day: 'numeric', month: 'long' });

// Small (320px) images for lists; the big one only on a video's own page.
export const thumbUrl = (id, large) => 'https://i.ytimg.com/vi/' + id + (large ? '/hq720.jpg' : '/mqdefault.jpg');
export const thumbFallback = (id) => 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg';

export function thumbImg(id, large) {
  const img = h('img', { src: thumbUrl(id, large), alt: '', loading: 'lazy', decoding: 'async', width: large ? 1280 : 320, height: large ? 720 : 180 });
  if (large) {
    img.addEventListener('load', () => { if (img.naturalWidth <= 120) img.src = thumbFallback(id); }); // YouTube's tiny placeholder
    img.addEventListener('error', () => { if (!img.dataset.fb) { img.dataset.fb = 1; img.src = thumbFallback(id); } });
  }
  return img;
}
