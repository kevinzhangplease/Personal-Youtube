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
const validPin = (p) => /^\d{4,8}$/.test(String(p || ''));

function publicView(cfg) {
  const { pin, ...rest } = cfg;
  return { ...rest, hasPin: !!pin, pinRequired: PIN_REQUIRED };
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
    });
  }
  const favourites = [];
  const seenV = new Set();
  for (const f of (Array.isArray(body.favourites) ? body.favourites : []).slice(0, 500)) {
    if (!VID_ID.test(f.videoId || '') || seenV.has(f.videoId)) continue;
    seenV.add(f.videoId);
    favourites.push({ videoId: f.videoId, title: str(f.title, 200), channelTitle: str(f.channelTitle, 100), description: str(f.description, 600), published: str(f.published, 40) });
  }
  const dm = Math.round(Number(body.dailyMinutes));
  return {
    pin: old.pin,
    categories,
    channels,
    favourites,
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
