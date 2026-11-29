// Turn something a parent pastes (channel link, @handle, or video link) into a channel or video.
// We only ever contact youtube.com, building the address ourselves from validated pieces.
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const HDRS = { 'User-Agent': UA, 'Accept-Language': 'en', Cookie: 'CONSENT=YES+1; SOCS=CAI' };
const SAFE = /^[\w.\-]{1,60}$/;

const decode = (s) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

function classify(qRaw) {
  const q = String(qRaw || '').trim();
  if (!q) return null;
  if (/^UC[\w-]{22}$/.test(q)) return { kind: 'channel', path: '/channel/' + q };
  if (/^@[\w.\-]{1,60}$/.test(q)) return { kind: 'channel', path: '/' + q };
  let u;
  try { u = new URL(/^https?:\/\//i.test(q) ? q : 'https://' + q); } catch { return null; }
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1).split('/')[0];
    return /^[\w-]{11}$/.test(id) ? { kind: 'video', id } : null;
  }
  if (host !== 'youtube.com') return null;
  const p = u.pathname.split('/').filter(Boolean);
  if (u.searchParams.get('v') && /^[\w-]{11}$/.test(u.searchParams.get('v'))) return { kind: 'video', id: u.searchParams.get('v') };
  if (p[0] === 'shorts') return { kind: 'short' };
  if ((p[0] === 'embed' || p[0] === 'live') && /^[\w-]{11}$/.test(p[1] || '')) return { kind: 'video', id: p[1] };
  if (p[0] && p[0].startsWith('@') && SAFE.test(p[0].slice(1))) return { kind: 'channel', path: '/' + p[0] };
  if (p[0] === 'channel' && /^UC[\w-]{22}$/.test(p[1] || '')) return { kind: 'channel', path: '/channel/' + p[1] };
  if ((p[0] === 'c' || p[0] === 'user') && SAFE.test(p[1] || '')) return { kind: 'channel', path: '/' + p[0] + '/' + p[1] };
  return null;
}

async function channelFromPath(path) {
  const r = await fetch('https://www.youtube.com' + path, { headers: HDRS, redirect: 'follow' });
  if (!r.ok) return null;
  const html = await r.text();
  const id =
    (html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) || [])[1] ||
    (html.match(/"externalId":"(UC[\w-]{22})"/) || [])[1] ||
    (html.match(/"channelId":"(UC[\w-]{22})"/) || [])[1];
  if (!id) return null;
  const title = (html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || '';
  const avatar = (html.match(/<meta property="og:image" content="([^"]*)"/) || [])[1] || '';
  // The channel's own "About" text is fuller than the short preview tag; fall back to the tag.
  const full = (html.match(/"channelMetadataRenderer":\{[^]*?"description":"((?:[^"\\]|\\.)*)"/) || [])[1];
  let description = '';
  try { description = full ? JSON.parse('"' + full + '"') : ''; } catch {}
  if (!description) description = decode((html.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || '');
  description = description.replace(/https?:\/\/\S+/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 400);
  return { kind: 'channel', channelId: id, title: decode(title), avatar: decode(avatar), description };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const c = classify(req.query && req.query.q);
    if (!c) return res.status(400).json({ error: "That doesn't look like a YouTube channel or video link." });
    if (c.kind === 'short') return res.status(400).json({ error: 'Shorts are not allowed here.' });

    if (c.kind === 'video') {
      const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + c.id), { headers: HDRS });
      if (!r.ok) return res.status(404).json({ error: "Couldn't find that video (it may be private or not embeddable)." });
      const j = await r.json();
      return res.status(200).json({ kind: 'video', videoId: c.id, title: j.title, channelTitle: j.author_name });
    }

    const ch = await channelFromPath(c.path);
    if (!ch) return res.status(404).json({ error: "Couldn't find that channel." });
    return res.status(200).json(ch);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Lookup failed. Try again.' });
  }
};
module.exports.channelFromPath = channelFromPath;
