// Suggest channels while a parent types a name. Asks YouTube's own search (channels only), which already forgives typos.
// Only the typed words are sent, to youtube.com.
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const HDRS = { 'User-Agent': UA, 'Accept-Language': 'en', Cookie: 'CONSENT=YES+1; SOCS=CAI' };
const text = (o) => (o && (o.simpleText || (o.runs || []).map((r) => r.text).join(''))) || '';

function channels(data) {
  const out = [];
  (function walk(o) {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== 'object') return;
    if (o.channelRenderer && /^UC[\w-]{22}$/.test(o.channelRenderer.channelId || '')) out.push(o.channelRenderer);
    for (const v of Object.values(o)) walk(v);
  })(data);
  return out;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'public, s-maxage=3600, max-age=600');
  const q = String((req.query && req.query.q) || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (q.length < 2) return res.status(200).json({ results: [] });
  try {
    const r = await fetch('https://www.youtube.com/results?search_query=' + encodeURIComponent(q) + '&sp=EgIQAg%253D%253D', { headers: HDRS });
    if (!r.ok) return res.status(502).json({ error: 'Search is unavailable right now.', results: [] });
    const html = await r.text();
    const m = html.match(/var ytInitialData = (\{[^]*?\});<\/script>/);
    if (!m) return res.status(200).json({ results: [] });
    const seen = new Set();
    const results = channels(JSON.parse(m[1])).filter((c) => !seen.has(c.channelId) && seen.add(c.channelId)).slice(0, 6).map((c) => {
      const a = text(c.subscriberCountText), b = text(c.videoCountText);      // YouTube swaps these two: one is the @handle, one the audience size
      const handle = [a, b].find((x) => x.startsWith('@')) || '', subs = [a, b].find((x) => /subscriber/i.test(x)) || '';
      let avatar = ((c.thumbnail && c.thumbnail.thumbnails) || []).slice(-1)[0];
      avatar = avatar ? (avatar.url.startsWith('//') ? 'https:' + avatar.url : avatar.url) : '';
      if (!/^https:\/\/[\w.-]*(ggpht|googleusercontent)\.com\//.test(avatar)) avatar = '';
      return { channelId: c.channelId, title: text(c.title), handle, subscribers: subs.replace(/ subscribers?/i, ''), description: text(c.descriptionSnippet).slice(0, 160), avatar };
    });
    return res.status(200).json({ results });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Search failed.', results: [] });
  }
};
