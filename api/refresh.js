// Keeps channel names, pictures and descriptions fresh. Safe to call often: it only touches channels
// that have not been checked for a week (or have no description yet, retried daily), and only ever
// copies what YouTube itself says about that exact channel.
const { readConfig, writeConfig } = require('./_store');
const { channelFromPath } = require('./resolve');

const DAY = 864e5;
const isStale = (c, now) => !c.checkedAt || now - c.checkedAt > 7 * DAY || (!c.description && now - c.checkedAt > DAY);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST' && req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const cfg = await readConfig(), now = Date.now();
    const todo = cfg.channels.filter((c) => isStale(c, now)).slice(0, 6);
    if (!todo.length) return res.status(200).json({ updated: 0, checked: 0 });
    let updated = 0;
    await Promise.all(todo.map(async (c) => {
      try {
        const r = await channelFromPath('/channel/' + c.id);
        if (r && r.channelId === c.id) {
          if (r.title) c.title = r.title;
          if (r.avatar) c.avatar = r.avatar;
          c.description = r.description || c.description || '';
          c.checkedAt = now; updated++;
        } else c.checkedAt = now - 6 * DAY;      // try again tomorrow
      } catch { c.checkedAt = now - 6 * DAY; }
    }));
    await writeConfig(cfg);
    return res.status(200).json({ updated, checked: todo.length });
  } catch (e) { console.error(e); return res.status(500).json({ error: 'Server error' }); }
};
