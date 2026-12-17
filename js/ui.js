import { cleanDescription } from './explain.js';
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

/* ---------- calmer capitalisation ---------- */
const ACRO = new Set('TV UK US USA EU UN ABC BBC CBBC PBS NBC CBC CBS HD UHD ASMR DIY DNA STEM LEGO NASA AI PJ DJ OK ID CD DVD GPS FBI SOS CGI PE VR AR II III IV VI VII VIII IX XI XII ABCS'.split(' '));
const SMALL = new Set('a an the and but or for nor of in on at to by up as vs'.split(' '));
const COMMON = new Set('the and for not you all new big fun old day how why who can get got has had his her its our out one two six ten top win now see use way try say mix art car cat dog pig run sun toy bed box bus sea sky red her him she was are but off'.split(' '));

// SHOUTED TITLES -> Title Case. Short unknown caps (e.g. "BBC") are kept as acronyms in normal titles.
export function title(s) {
  s = plain(s);
  const letters = s.replace(/[^A-Za-z]/g, ''), upper = letters.replace(/[^A-Z]/g, '');
  const allCaps = letters.length >= 4 && upper.length / letters.length > 0.8;
  let first = true;
  return s.replace(/[A-Za-z][A-Za-z'’]*|[^A-Za-z]+/g, (tok) => {
    if (!/^[A-Za-z]/.test(tok)) { if (/[|:–—!?]|\s-\s/.test(tok)) first = true; return tok; }
    const core = tok.replace(/['’]/g, ''), wasFirst = first; first = false;
    if (core.length < 2 || core !== core.toUpperCase() || ACRO.has(core)) return tok;
    if (!allCaps && core.length <= 3 && !COMMON.has(core.toLowerCase()) && !SMALL.has(core.toLowerCase())) return tok;
    const lower = tok.toLowerCase();
    return SMALL.has(lower) && !wasFirst ? lower : lower[0].toUpperCase() + lower.slice(1);
  });
}

// Descriptions: SHOUTED words are calmed to a capital letter plus lowercase (names stay recognisable).
export function blurb(s) {
  return plain(s).replace(/[*_~]+/g, '').replace(/(\s*,){2,}/g, ',').replace(/\s+,/g, ',').replace(/[ \t]{2,}/g, ' ').replace(/[A-Za-z][A-Za-z'’]*/g, (w) => {
    const core = w.replace(/['’]/g, '');
    return core.length >= 4 && core === core.toUpperCase() && !ACRO.has(core) ? w[0] + w.slice(1).toLowerCase() : w;
  });
}

// A video's description with the plugs removed (sponsors, subscribe asks, links, credits): only what explains the video.
export const explain = (s) => blurb(cleanDescription(s));

// A short passage: tidy, one paragraph, ending at a sentence when one fits.
export function brief(text, max = 240) {
  let s = blurb(text || '').split('\n').map((x) => x.trim()).filter(Boolean).join(' ');
  s = s.replace(/[*_~]+/g, '').replace(/(\s*,){2,}/g, ',').replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > max * 0.4 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '').replace(/[,;:]$/, '') + '…';
}

// An on/off switch: green and slid right when on, grey and slid left when off, with the word beside it.
export function switchBtn(on, onToggle, label) {
  return h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(!!on), onclick: () => onToggle(!on) },
    h('span', { class: 'track', 'aria-hidden': 'true' }, h('i')),
    h('span', { class: 'lbl', text: label != null ? label : on ? 'On' : 'Off' }));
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

// A channel's picture. Asks for a small copy (lists show it at about 60px, not 900px), and if it still can't be
// loaded, shows a soft tile with the channel's first letter instead of a broken-image icon.
export const smallAvatar = (src) => String(src || '').replace(/=s\d+(?=-|$)/, '=s176');
export function avatarImg(src, name, cls = 'avatar') {
  const letter = () => h('div', { class: cls + ' blank', 'aria-hidden': 'true' }, h('span', { text: (title(name || '').match(/[A-Za-z0-9]/) || ['•'])[0].toUpperCase() }));
  if (!src) return letter();
  const img = h('img', { class: cls, src: smallAvatar(src), alt: '', loading: 'lazy', decoding: 'async' });
  let tries = 0;
  const swap = () => { if (img.isConnected) img.replaceWith(letter()); else if (++tries < 120) requestAnimationFrame(swap); };
  img.addEventListener('error', swap);
  return img;
}
