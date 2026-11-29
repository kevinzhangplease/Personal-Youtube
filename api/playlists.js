// The playlists (and series) a channel offers, read from the channel's public Playlists page.
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const HDRS = { 'User-Agent': UA, 'Accept-Language': 'en', Cookie: 'CONSENT=YES+1; SOCS=CAI' };
const CH_ID = /^UC[\w-]{22}$/;
const PL_ID = /^PL[\w-]{6,50}$/;

function pageData(html) {
  const key = 'var ytInitialData = ', i = html.indexOf(key);
  if (i < 0) return null;
  const start = i + key.length, end = html.indexOf(';</script>', start);
  try { return JSON.parse(html.slice(start, end)); } catch { return null; }
}
function walk(o, fn) {
  if (Array.isArray(o)) { for (const x of o) walk(x, fn); return; }
  if (o && typeof o === 'object') { fn(o); for (const k of Object.keys(o)) walk(o[k], fn); }
}

module.exports = async (req, res) => {
  const id = req.query && req.query.channel;
  if (!CH_ID.test(id || '')) return res.status(400).json({ error: 'Bad channel id' });
  try {
    const r = await fetch('https://www.youtube.com/channel/' + id + '/playlists', { headers: HDRS });
    if (!r.ok) return res.status(502).json({ error: 'Could not load playlists' });
    const data = pageData(await r.text());
    if (!data) return res.status(502).json({ error: 'Could not read playlists' });
    const out = [], seen = new Set();
    walk(data, (o) => {
      const v = o.lockupViewModel;
      if (v && PL_ID.test(v.contentId || '') && !seen.has(v.contentId)) {
        const meta = v.metadata && v.metadata.lockupMetadataViewModel;
        const title = meta && meta.title && meta.title.content;
        if (!title) return;
        seen.add(v.contentId);
        const s = JSON.stringify(v);
        const count = (s.match(/"text":"(\d[\d,]*) videos?"/) || [])[1];
        const thumb = (s.match(/i\.ytimg\.com\/vi\/([\w-]{11})\//) || [])[1];
        out.push({ id: v.contentId, title, count: count ? +count.replace(/,/g, '') : null, thumb: thumb || '', kind: v.contentType === 'LOCKUP_CONTENT_TYPE_SHOW' ? 'series' : 'playlist' });
      }
      const g = o.gridPlaylistRenderer;   // older page format
      if (g && PL_ID.test(g.playlistId || '') && !seen.has(g.playlistId)) {
        seen.add(g.playlistId);
        const t = g.title && (g.title.simpleText || (g.title.runs && g.title.runs[0] && g.title.runs[0].text));
        const c = g.videoCountText && (g.videoCountText.simpleText || (g.videoCountText.runs && g.videoCountText.runs.map((x) => x.text).join('')));
        const th = JSON.stringify(g.thumbnail || {}).match(/i\.ytimg\.com\/vi\/([\w-]{11})\//);
        if (t) out.push({ id: g.playlistId, title: t, count: c && /\d/.test(c) ? +c.replace(/[^\d]/g, '') : null, thumb: th ? th[1] : '', kind: 'playlist' });
      }
    });
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400');
    return res.status(200).json({ playlists: out.slice(0, 40) });
  } catch (e) { console.error(e); return res.status(502).json({ error: 'Could not load playlists' }); }
};
