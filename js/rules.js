// The rules behind the parent controls. Pure functions (no page, no network) so they can be tested on their own.

export const DEFAULTS = {
  // Calm setup: on for a new library. (A library whose settings were already saved keeps them.)
  marathon: { on: true, words: ['live', 'livestream', '24/7', 'hour', 'hours', 'marathon', 'compilation'], maxMinutes: 30 },
  review: { on: false },
  hideVideo: { on: true },
  picks: { on: true },
  nextEpisode: { on: true },
  search: { on: true },
  thumbs: { on: true },
  shows: { on: true, perDay: 3 },
  quiet: { on: true, ranges: [{ from: '19:30', to: '07:00' }] },
  breaks: { on: true, minutes: 2 },
  wind: { on: true, minutesBefore: 30, volume: 70, hideThumbs: true },
  // Habits
  books: { on: true },                       // "Find a book about this" on the end card
  prompts: { on: true, custom: {} },         // one open question on the end card (categoryId -> own lines)
  activities: { on: true, custom: {} },      // an off-screen idea during the break
  headsUp: { on: true, minutes: 3, second: 1 }, // near the end of a video: black screen + a spoken reminder, at `minutes` left and again at `second` left (0 = no second)
  lastShow: { on: true },                    // "This is your last show today", then the library closes for the day
  themeDays: { on: true, days: {} },         // weekday (0-6) -> categoryId, 'none', or '' for automatic
};
// The values "Calm setup" switches on in one go.
export const CALM = { marathon: { on: true, maxMinutes: 30 }, shows: { on: true, perDay: 3 }, quiet: { on: true }, breaks: { on: true, minutes: 2 }, wind: { on: true, minutesBefore: 30, hideThumbs: true } };

// Fill anything missing with the defaults, so older saved settings keep working.
export function mergeSettings(raw) {
  const out = {};
  for (const [k, d] of Object.entries(DEFAULTS)) {
    const r = raw && typeof raw[k] === 'object' && raw[k] ? raw[k] : {};
    out[k] = { ...d, ...r };
    for (const [kk, dv] of Object.entries(d)) {
      if (Array.isArray(dv) && !Array.isArray(out[k][kk])) out[k][kk] = dv.slice();
      else if (dv && typeof dv === 'object' && !Array.isArray(dv) && (typeof out[k][kk] !== 'object' || !out[k][kk] || Array.isArray(out[k][kk]))) out[k][kk] = { ...dv };
    }
  }
  return out;
}

/* ---------- clock times ---------- */
export function parseHM(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''));
  if (!m) return NaN;
  return Math.min(+m[1], 24) * 60 + Math.min(+m[2], 59);
}
export function fmtClock(mins) {
  mins = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(mins / 60), m = mins % 60, h12 = h24 % 12 || 12;
  return h12 + ':' + String(m).padStart(2, '0') + ' ' + (h24 < 12 ? 'a.m.' : 'p.m.');
}

function inRange(m, a, b) { return a < b ? m >= a && m < b : m >= a || m < b; }   // a > b means it runs past midnight

// Is it quiet time at minute-of-day `m`? If so, when does the library open again?
export function quietNow(m, ranges) {
  const rs = (ranges || []).map((r) => [parseHM(r.from), parseHM(r.to)]).filter(([a, b]) => !isNaN(a) && !isNaN(b) && a !== b);
  const hit = rs.find(([a, b]) => inRange(m, a, b));
  if (!hit) return { active: false, opensAt: null };
  let end = hit[1] % 1440;
  for (let i = 0; i < rs.length; i++) {   // quiet times that run into each other count as one
    const next = rs.find(([a, b]) => inRange(end, a, b) && (a !== hit[0] || b !== hit[1]));
    if (!next) break;
    end = next[1] % 1440;
  }
  return { active: true, opensAt: fmtClock(end) };
}

// Minutes until quiet time next begins (0 if it already has; Infinity if none is set).
export function minutesToQuiet(m, ranges) {
  const starts = (ranges || []).map((r) => [parseHM(r.from), parseHM(r.to)]).filter(([a, b]) => !isNaN(a) && !isNaN(b) && a !== b);
  if (!starts.length) return Infinity;
  if (quietNow(m, ranges).active) return 0;
  return Math.min(...starts.map(([a]) => (a - m + 1440) % 1440));
}

// Evening wind-down: the stretch just before quiet time begins.
export function windActive(m, ranges, minutesBefore) {
  const left = minutesToQuiet(m, ranges);
  return left > 0 && left <= minutesBefore;
}

/* ---------- marathons ---------- */
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function isMarathon(title, lenSecs, cfg) {
  const t = String(title || '');
  for (const w of cfg.words || []) {
    const word = String(w).trim();
    if (!word) continue;
    const re = /^[\w ]+$/.test(word) ? new RegExp('\\b' + esc(word) + '\\b', 'i') : new RegExp(esc(word), 'i');
    if (re.test(t)) return true;
  }
  return !!(cfg.maxMinutes > 0 && lenSecs && lenSecs / 60 > cfg.maxMinutes);
}

/* ---------- small helpers ---------- */
export const dots = (used, total) => '●'.repeat(Math.min(used, total)) + '○'.repeat(Math.max(0, total - used));
export function nextAfter(list, id) {
  const i = list.findIndex((x) => x.id === id);
  return i >= 0 && i + 1 < list.length ? list[i + 1] : null;
}
