// Forgiving matching for search: misspellings, missing/extra letters, swapped letters, plurals, run-together or split words.
export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’`]/g, '').replace(/&/g, ' and ');
export const words = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);

// edit distance counting a swap of two neighbouring letters as one slip; gives up early past `max`
export function distance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2 = [], prev = [], cur = [];
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i; let low = i;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      if (cur[j] < low) low = cur[j];
    }
    if (low > max) return max + 1;
    for (let j = 0; j <= b.length; j++) { prev2[j] = prev[j]; prev[j] = cur[j]; }
  }
  return prev[b.length];
}
const allowed = (t, w) => t.length <= 3 ? 0 : t.length === 4 ? 1 : t.length === 5 ? (t[0] === w[0] ? 2 : 1) : 2;     // short words must be right; longer ones may slip

// How well one typed word matches a list of words: 3 exact/starts-with, 2 contains, 1 close spelling, 0 none.
function wordScore(t, ws) {
  let best = 0;
  const stem = t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t;
  for (const w of ws) {
    if (w === t || w.startsWith(t) || w === stem || w.startsWith(stem)) return 3;
    if (t.length >= 3 && w.includes(t)) best = Math.max(best, 2);
    const k = allowed(t, w);
    if (k && best < 1) {
      if (distance(t, w, k) <= k) best = 1;
      else if (w.length > t.length && distance(t, w.slice(0, t.length), k) <= k) best = 1;   // misspelt start of a longer word
    }
  }
  return best;
}

// Score a typed query against some text: 0 = no match. Every typed word has to match something.
export function fuzzyScore(query, text) {
  const qs = words(query), ws = words(text);
  if (!qs.length) return 0;
  const one = match(qs, ws);
  if (one || qs.length < 2) return one;
  return Math.min(match([qs.join('')], ws), 2);      // "blue y" typed for "bluey"
}
function match(qs, ws) {
  let total = 0;
  for (const t of qs) {
    let s = wordScore(t, ws);
    if (!s) {   // "super simple" typed as "supersimple", or "blue y": try the neighbouring words glued together
      const glued = [];
      for (let i = 0; i < ws.length - 1; i++) glued.push(ws[i] + ws[i + 1]);
      s = Math.min(wordScore(t, glued), 2);
    }
    if (!s) return 0;
    total += s;
  }
  return total / qs.length;
}
export const fuzzyHit = (query, text) => fuzzyScore(query, text) > 0;
