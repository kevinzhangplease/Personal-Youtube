// Latest regular videos (no Shorts, no live streams) for one or more channels.
// YouTube's "UULF" playlist = a channel's Videos tab only. ~15 newest each.
const CH_ID = /^UC[\w-]{22}$/;

const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// Tidy a video description for display: no links, hashtags or noise, and a sensible length.
function tidy(s) {
  s = decode(s || '').replace(/https?:\/\/\S+/g, '').replace(/(^|\s)#\w+/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  const NOISE = /subscribe|follow (us|bluey)|click here|©|copyright|all rights|full episodes|available (on|at)|visit|download|shop |merch|business enquir|sponsor/i;
  const para = s.split(/\n{2,}|\n/).map((x) => x.trim()).filter((x) => x.length > 2 && !NOISE.test(x));
  s = para.join('\n');
  return s.length > 600 ? s.slice(0, 600).replace(/\s+\S*$/, '') + '…' : s;
}

function parse(xml) {
  const out = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const id = (e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1];
    const title = (e.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
    const published = (e.match(/<published>([^<]+)<\/published>/) || [])[1];
    const views = +((e.match(/<media:statistics views="(\d+)"/) || [])[1] || 0);
    const channelId = (e.match(/<yt:channelId>(UC[\w-]{22})<\/yt:channelId>/) || [])[1] || '';
    const author = decode((e.match(/<author>\s*<name>([^<]*)<\/name>/) || [])[1] || '');
    const description = tidy((e.match(/<media:description>([\s\S]*?)<\/media:description>/) || [])[1]);
    if (id && title) out.push({ id, title: decode(title), published, views, description, channelId, author });
  }
  return out;
}

async function fetchPlaylist(playlistId) {
  const r = await fetch('https://www.youtube.com/feeds/videos.xml?playlist_id=' + playlistId, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (r.status === 404) return [];
  if (!r.ok) throw new Error('feed ' + r.status);
  return parse(await r.text());
}
// UULF = a channel's latest regular videos; UUPV = its most-viewed videos of all time
const one = (id, popular) => fetchPlaylist((popular ? 'UUPV' : 'UULF') + id.slice(2));

const PL_ID = /^PL[\w-]{6,50}$/;

module.exports = async (req, res) => {
  const pl = req.query && req.query.playlist;
  if (pl) {   // one playlist, in playlist order (YouTube's feed gives up to 15)
    if (!PL_ID.test(pl)) return res.status(400).json({ error: 'Bad playlist id' });
    try {
      const videos = await fetchPlaylist(pl);
      res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
      return res.status(200).json({ videos });
    } catch (e) { return res.status(502).json({ error: 'Could not load that playlist' }); }
  }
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
