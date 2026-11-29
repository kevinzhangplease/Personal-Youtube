// Latest regular videos (no Shorts, no live streams) for one or more channels.
// YouTube's "UULF" playlist = a channel's Videos tab only. ~15 newest each.
const CH_ID = /^UC[\w-]{22}$/;

const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

function parse(xml) {
  const out = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const id = (e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1];
    const title = (e.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
    const published = (e.match(/<published>([^<]+)<\/published>/) || [])[1];
    const views = +((e.match(/<media:statistics views="(\d+)"/) || [])[1] || 0);
    if (id && title) out.push({ id, title: decode(title), published, views });
  }
  return out;
}

async function one(id, popular) {
  // UULF = latest regular videos; UUPV = the channel's most-viewed videos of all time
  const url = 'https://www.youtube.com/feeds/videos.xml?playlist_id=' + (popular ? 'UUPV' : 'UULF') + id.slice(2);
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (r.status === 404) return [];
  if (!r.ok) throw new Error('feed ' + r.status);
  return parse(await r.text());
}

module.exports = async (req, res) => {
  const ids = String((req.query && (req.query.ids || req.query.id)) || '')
    .split(',').filter(Boolean).slice(0, 60);
  if (!ids.length || !ids.every((i) => CH_ID.test(i))) return res.status(400).json({ error: 'Bad channel id' });
  const popular = (req.query && req.query.sort) === 'popular';
  const feeds = {};
  const failed = [];
  await Promise.all(ids.map(async (id) => {
    try { feeds[id] = await one(id, popular); } catch (e) { failed.push(id); }
  }));
  res.setHeader('Cache-Control', 'public, s-maxage=1200, stale-while-revalidate=3600');
  return res.status(200).json({ feeds, failed });
};
