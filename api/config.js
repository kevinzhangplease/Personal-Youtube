// The synced settings: categories, channels, favourites, daily limit, and the parent PIN.
// Anyone can READ the list (the TV needs it). Only someone with the PIN can CHANGE it.
const crypto = require('crypto');
const { readConfig, writeConfig } = require('./_store');

// Parent PIN is switched off for now. Set the REQUIRE_PIN=1 environment variable to turn it back on.
const PIN_REQUIRED = process.env.REQUIRE_PIN === '1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const CH_ID = /^UC[\w-]{22}$/;
const VID_ID = /^[\w-]{11}$/;

function hashPin(pin, salt) {
  return crypto.scryptSync(String(pin), salt, 32).toString('hex');
}
function pinOk(cfg, pin) {
  if (!cfg.pin || !pin) return false;
  const a = Buffer.from(hashPin(pin, cfg.pin.salt), 'hex');
  const b = Buffer.from(cfg.pin.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function makePin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashPin(pin, salt) };
}
const B = (v, d) => (typeof v === 'boolean' ? v : d);
const N = (v, d, lo, hi) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : d; };
const HM = /^\d{1,2}:\d{2}$/;
const DEFAULT_WORDS = ['live', 'livestream', '24/7', 'hour', 'hours', 'marathon', 'compilation'];

// Parent settings that apply to every device. Anything missing falls back to a default.
function cleanSettings(s) {
  const g = (k) => (s && typeof s[k] === 'object' && s[k]) || {};
  const words = (Array.isArray(g('marathon').words) ? g('marathon').words : DEFAULT_WORDS).map((w) => str(w, 40).trim()).filter(Boolean).slice(0, 40);
  const ranges = (Array.isArray(g('quiet').ranges) ? g('quiet').ranges : [{ from: '19:30', to: '07:00' }])
    .filter((r) => r && HM.test(r.from) && HM.test(r.to)).slice(0, 6).map((r) => ({ from: r.from, to: r.to }));
  return {
    marathon: { on: B(g('marathon').on, true), words, maxMinutes: N(g('marathon').maxMinutes, 30, 0, 600) },
    review: { on: B(g('review').on, false) },
    hideVideo: { on: B(g('hideVideo').on, true) },
    picks: { on: B(g('picks').on, true) },
    nextEpisode: { on: B(g('nextEpisode').on, true) },
    search: { on: B(g('search').on, true) },
    thumbs: { on: B(g('thumbs').on, true) },
    shows: { on: B(g('shows').on, true), perDay: N(g('shows').perDay, 3, 1, 20) },
    quiet: { on: B(g('quiet').on, true), ranges },
    breaks: { on: B(g('breaks').on, true), minutes: N(g('breaks').minutes, 2, 1, 15) },
    wind: { on: B(g('wind').on, true), minutesBefore: N(g('wind').minutesBefore, 30, 5, 180), volume: N(g('wind').volume, 70, 10, 100), hideThumbs: B(g('wind').hideThumbs, true) },
    books: { on: B(g('books').on, true) },
    prompts: { on: B(g('prompts').on, true), custom: lines(g('prompts').custom) },
    activities: { on: B(g('activities').on, true), custom: lines(g('activities').custom) },
    headsUp: warnings(g('headsUp')),
    lastShow: { on: B(g('lastShow').on, true) },
    themeDays: { on: B(g('themeDays').on, true), days: weekdays(g('themeDays').days) },
  };
}
// "Minutes left" warnings: a first (1-5 minutes) and an optional second (0 = none), always nearer the end than the first
function warnings(h) {
  const minutes = N(h.minutes, 3, 1, 5);
  let second = N(h.second, 1, 0, 4); if (second >= minutes) second = 0;
  return { on: B(h.on, true), minutes, second };
}
// categoryId -> a few short lines the parent wrote
function lines(o) {
  const out = {};
  if (!o || typeof o !== 'object') return out;
  for (const [k, v] of Object.entries(o).slice(0, 30)) {
    if (!Array.isArray(v)) continue;
    const l = v.map((x) => str(x, 160).trim()).filter(Boolean).slice(0, 12);
    if (l.length) out[str(k, 40)] = l;
  }
  return out;
}
// weekday (0-6) -> categoryId or 'none'
function weekdays(o) {
  const out = {};
  if (!o || typeof o !== 'object') return out;
  for (let d = 0; d < 7; d++) { const v = o[d]; if (typeof v === 'string' && v) out[d] = str(v, 40); }
  return out;
}

const validPin = (p) => /^\d{4,8}$/.test(String(p || ''));

function publicView(cfg) {
  const { pin, ...rest } = cfg;
  return { ...rest, approved: cfg.approved || [], hidden: cfg.hidden || [], picks: cfg.picks || [], together: cfg.together || [], settings: cleanSettings(cfg.settings), hasPin: !!pin, pinRequired: PIN_REQUIRED };
}

// Accept only the shapes we expect, trimmed to sane sizes.
function clean(body, old) {
  const categories = (Array.isArray(body.categories) ? body.categories : []).slice(0, 30).map((c) => ({
    id: str(c.id, 40) || crypto.randomBytes(4).toString('hex'),
    name: str(c.name, 40) || 'Untitled',
  }));
  const catIds = new Set(categories.map((c) => c.id));
  const seen = new Set();
  const channels = [];
  for (const c of (Array.isArray(body.channels) ? body.channels : []).slice(0, 200)) {
    if (!CH_ID.test(c.id || '') || seen.has(c.id)) continue;
    seen.add(c.id);
    channels.push({
      id: c.id,
      title: str(c.title, 100),
      avatar: /^https:\/\//.test(c.avatar || '') ? str(c.avatar, 500) : '',
      description: str(c.description, 400),
      checkedAt: Number(c.checkedAt) > 0 ? Number(c.checkedAt) : 0,
      categoryId: catIds.has(c.categoryId) ? c.categoryId : '',
      mode: c.mode === 'review' ? 'review' : 'auto',
      story: c.story === true,
    });
  }
  const favourites = [];
  const seenV = new Set();
  for (const f of (Array.isArray(body.favourites) ? body.favourites : []).slice(0, 500)) {
    if (!VID_ID.test(f.videoId || '') || seenV.has(f.videoId)) continue;
    seenV.add(f.videoId);
    favourites.push({ videoId: f.videoId, title: str(f.title, 200), channelTitle: str(f.channelTitle, 100), description: str(f.description, 600), published: str(f.published, 40) });
  }
  // Curation lists. A client that doesn't send one (an older cached page) must not wipe it.
  const approved = body.approved === undefined ? (old.approved || []) : [...new Set((Array.isArray(body.approved) ? body.approved : []).filter((x) => VID_ID.test(x || '')))].slice(0, 5000);
  const hidden = body.hidden === undefined ? (old.hidden || []) : (Array.isArray(body.hidden) ? body.hidden : []).filter((x) => x && VID_ID.test(x.videoId || '')).slice(0, 500).map((x) => ({ videoId: x.videoId, title: str(x.title, 200) }));
  const picks = body.picks === undefined ? (old.picks || []) : (Array.isArray(body.picks) ? body.picks : []).filter((x) => x && VID_ID.test(x.videoId || '')).slice(0, 60)
    .map((x) => ({ videoId: x.videoId, title: str(x.title, 200), channelTitle: str(x.channelTitle, 100), description: str(x.description, 600), published: str(x.published, 40) }));
  const together = body.together === undefined ? (old.together || []) : (Array.isArray(body.together) ? body.together : []).filter((x) => x && VID_ID.test(x.videoId || '')).slice(0, 200)
    .map((x) => ({ videoId: x.videoId, title: str(x.title, 200), channelTitle: str(x.channelTitle, 100) }));
  const settings = body.settings === undefined ? cleanSettings(old.settings) : cleanSettings(body.settings);
  const dm = Math.round(Number(body.dailyMinutes));
  return {
    pin: old.pin,
    categories,
    channels,
    favourites,
    approved, hidden, picks, together, settings,
    dailyMinutes: Number.isFinite(dm) ? Math.min(Math.max(dm, 0), 1440) : 0,
  };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const cfg = await readConfig();

    if (req.method === 'GET') return res.status(200).json(publicView(cfg));

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const action = (req.query && req.query.action) || '';

    if (req.method === 'POST' && action === 'setup') {
      if (cfg.pin) return res.status(409).json({ error: 'A PIN already exists.' });
      if (!validPin(body.pin)) return res.status(400).json({ error: 'PIN must be 4 to 8 digits.' });
      cfg.pin = makePin(body.pin);
      await writeConfig(cfg);
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'POST' && action === 'verify') {
      const ok = pinOk(cfg, body.pin);
      if (!ok) await sleep(1000);
      return res.status(ok ? 200 : 401).json({ ok });
    }

    if (req.method === 'PUT') {
      const pin = req.headers['x-pin'];
      if (PIN_REQUIRED && !pinOk(cfg, pin)) {
        await sleep(1000);
        return res.status(401).json({ error: 'Wrong PIN.' });
      }
      const next = clean(body, cfg);
      if (PIN_REQUIRED && body.newPin) {
        if (!validPin(body.newPin)) return res.status(400).json({ error: 'PIN must be 4 to 8 digits.' });
        next.pin = makePin(body.newPin);
      }
      await writeConfig(next);
      return res.status(200).json(publicView(next));
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error(e);
    if (e && e.code === 'NO_STORAGE') return res.status(500).json({ error: 'Storage is not set up yet: connect a private Blob store to the Vercel project, then redeploy.' });
    return res.status(500).json({ error: 'Server error' });
  }
};
