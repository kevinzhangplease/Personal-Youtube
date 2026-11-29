// The screens: Today, Library, Channel, Video, Bookmarks.
import { $, h, ago, fmtLen, greeting, longDate, thumbImg, title, blurb, brief } from './ui.js';
import { S, channelById, categoryName, lengthOf, isBlocked, isDone, findVideo, loadPopular, loadPlaylists, loadPlaylistVideos, minutesLeft, saveLocal, save } from './store.js';

const hooks = { rerender: () => {}, play: () => {} };
export const setHooks = (o) => Object.assign(hooks, o);

const mount = (...nodes) => { $('view').replaceChildren(...nodes.flat().filter(Boolean)); };
const note = (text) => h('p', { class: 'muted note', text });
const loading = () => mount(note('Getting the library ready…'));
const emptyLibrary = () => mount(h('div', { class: 'empty' }, h('h1', { text: 'The library is empty.' }), note('A parent can add channels with the lock at the top right.')));

/* ---------- pieces ---------- */
function statusTag(id) {
  const w = S.mem.watched[id];
  if (!w) return null;
  if (w.done) return h('span', { class: 'tag', text: 'Watched' });
  if (w.d && w.t / w.d > 0.05) return h('span', { class: 'tag', text: 'Started' });
  return null;
}

// One video as a line in a book's contents.
function videoRow(v, { channel = true } = {}) {
  const w = S.mem.watched[v.id];
  const meta = [channel && title(v.ch ? v.ch.title : v.chTitle), fmtLen(lengthOf(v.id)), v.published && ago(v.published)].filter(Boolean).join(' · ');
  return h('a', { class: 'row' + (w && w.done ? ' done' : ''), href: '#/video/' + v.id },
    h('div', { class: 'rthumb' }, thumbImg(v.id)),
    h('div', { class: 'rbody' },
      h('h3', { class: 'rtitle', text: title(v.title) }),
      h('div', { class: 'rmeta' }, meta, statusTag(v.id)),
      v.description ? h('p', { class: 'rdesc', text: blurb(v.description) }) : null));
}

const section = (title, ...kids) => h('section', { class: 'shelf' }, title ? h('h2', { class: 'shead', text: title }) : null, ...kids);
const byNewest = (a, b) => new Date(b.published) - new Date(a.published);

/* ---------- Today ---------- */
function todaysShelf() {
  const all = [];
  for (const c of S.cfg.channels) for (const v of (S.feeds[c.id] || [])) all.push({ ...v, ch: c });
  const cont = all.filter((v) => { const w = S.mem.watched[v.id]; return w && !w.done && w.t > 30 && !isBlocked(v.id); }).sort(byNewest).slice(0, 2);
  const contIds = new Set(cont.map((v) => v.id));
  const fresh = [];
  for (const c of S.cfg.channels) {
    const next = (S.feeds[c.id] || []).slice().sort(byNewest).find((v) => !isBlocked(v.id) && !isDone(v.id) && !contIds.has(v.id));
    if (next) fresh.push({ ...next, ch: c });
  }
  fresh.sort(byNewest);
  return { cont, fresh: fresh.slice(0, 6) };
}

export function renderToday() {
  if (!S.loaded) return loading();
  if (S.loadFailed) return mount(h('div', { class: 'empty' }, h('h1', { text: "Can't reach the library." }), note('Check the internet connection.'), h('button', { class: 'btn', onclick: () => location.reload() }, 'Try again')));
  if (!S.cfg.channels.length && !S.cfg.favourites.length) return emptyLibrary();
  const { cont, fresh } = todaysShelf();
  const left = minutesLeft();
  mount(
    h('header', { class: 'hello' },
      h('h1', { text: greeting() }),
      h('p', { class: 'date', text: longDate() }),
      left != null ? h('p', { class: 'status', text: left > 0 ? 'About ' + left + (left === 1 ? ' minute' : ' minutes') + ' left today.' : 'No time left today.' }) : null),
    cont.length ? section('Pick up where you left off', cont.map((v) => videoRow(v))) : null,
    section('Today’s shelf', fresh.length ? fresh.map((v) => videoRow(v)) : note('Nothing new today.')),
    h('p', { class: 'end' }, 'That’s today’s shelf. ', h('a', { href: '#/library' }, 'Browse the library →')));
}

/* ---------- Library ---------- */
function channelRow(c) {
  const feed = S.feeds[c.id] || [];
  const fresh = feed.filter((v) => Date.now() - new Date(v.published) < 7 * 864e5).length;
  const latest = feed.slice().sort(byNewest)[0];
  const line = fresh ? fresh + ' new this week' : latest ? 'Latest video ' + ago(latest.published) : 'No videos yet';
  return h('a', { class: 'row crow', href: '#/channel/' + c.id },
    c.avatar ? h('img', { class: 'avatar', src: c.avatar, alt: '', loading: 'lazy' }) : h('div', { class: 'avatar blank' }),
    h('div', { class: 'rbody' },
      h('h3', { class: 'rtitle', text: title(c.title) }),
      h('div', { class: 'rmeta', text: line }),
      c.description ? h('p', { class: 'rdesc', text: blurb(c.description) }) : null));
}

export function renderLibrary() {
  if (!S.loaded) return loading();
  if (!S.cfg.channels.length) return emptyLibrary();
  const known = new Set(S.cfg.categories.map((k) => k.id));
  const groups = S.cfg.categories.map((k) => [k.name, S.cfg.channels.filter((c) => c.categoryId === k.id)]);
  const other = S.cfg.channels.filter((c) => !known.has(c.categoryId));
  if (other.length) groups.push([S.cfg.categories.length ? 'Other' : '', other]);
  mount(
    h('header', { class: 'hello' }, h('h1', { text: 'Library' }), h('p', { class: 'date', text: S.cfg.channels.length + (S.cfg.channels.length === 1 ? ' channel' : ' channels') })),
    groups.filter(([, chs]) => chs.length).map(([name, chs]) => section(name, chs.slice().sort((a, b) => title(a.title).localeCompare(title(b.title))).map(channelRow))));
}

/* ---------- Channel ---------- */
let chSort = 'new';
const hereIs = (hash) => location.hash === hash;

function channelHead(c, tab) {
  const tabs = [['videos', 'Videos', '#/channel/' + c.id], ['playlists', 'Playlists', '#/channel/' + c.id + '/playlists']];
  return h('header', { class: 'chhead' },
    h('a', { class: 'back', href: '#/library' }, '← Library'),
    h('div', { class: 'chtitle' }, c.avatar ? h('img', { class: 'avatar big', src: c.avatar, alt: '' }) : null,
      h('div', {}, h('h1', { text: title(c.title) }), categoryName(c) ? h('p', { class: 'date', text: categoryName(c) }) : null)),
    c.description ? h('p', { class: 'lede', text: brief(c.description, 300) }) : null,
    h('nav', { class: 'ctabs', 'aria-label': 'Channel sections' }, ...tabs.map(([k, label, href]) => h('a', { href, 'aria-current': tab === k ? 'page' : null }, label))));
}

export function renderChannel(id, tab = 'videos') {
  if (!S.loaded) return loading();
  const c = channelById(id);
  if (!c) return mount(h('div', { class: 'empty' }, h('h1', { text: 'That channel isn’t here.' }), h('a', { class: 'btn', href: '#/library' }, 'Back to the library')));
  const head = channelHead(c, tab);
  if (tab === 'playlists') return renderChannelPlaylists(c, head);
  const sorts = [['new', 'Newest'], ['old', 'Oldest'], ['top', 'Most watched']];
  const bar = h('div', { class: 'toolbar' },
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Sort videos' }, ...sorts.map(([k, l]) => h('button', { 'aria-pressed': String(chSort === k), onclick: () => { chSort = k; hooks.rerender(); } }, l))),
    h('button', { class: 'quiet', 'aria-pressed': String(S.mem.hideWatched), onclick: () => { S.mem.hideWatched = !S.mem.hideWatched; saveLocal(); hooks.rerender(); } }, S.mem.hideWatched ? 'Showing unwatched' : 'Hide watched'));

  let list;
  if (chSort === 'top') {
    if (!S.popular[id]) {
      const here = location.hash;
      loadPopular(id).then(() => { if (location.hash === here) hooks.rerender(); });
      return mount(head, bar, note('Getting the list…'));
    }
    list = S.popular[id].slice().sort((a, b) => b.views - a.views);
  } else {
    list = (S.feeds[id] || []).slice().sort(byNewest);
    if (chSort === 'old') list.reverse();
  }
  list = list.filter((v) => !isBlocked(v.id) && !(S.mem.hideWatched && isDone(v.id)));
  mount(head, bar,
    section('', list.length ? list.map((v) => videoRow({ ...v, ch: c }, { channel: false })) : note('No videos to show.')),
    h('p', { class: 'end', text: chSort === 'top' ? 'These are this channel’s most-watched videos of all time.' : 'These are the channel’s latest videos.' }));
}

/* ---------- Playlists (on a channel page) ---------- */
function playlistRow(c, p) {
  const kind = p.kind === 'series' ? 'Series' : 'Playlist';
  const meta = [kind, p.count != null ? p.count + (p.count === 1 ? ' video' : ' videos') : ''].filter(Boolean).join(' · ');
  return h('a', { class: 'row plrow', href: '#/playlist/' + c.id + '/' + p.id },
    h('div', { class: 'rthumb' }, p.thumb ? thumbImg(p.thumb) : null),
    h('div', { class: 'rbody' },
      h('h3', { class: 'rtitle', text: title(p.title) }),
      h('div', { class: 'rmeta', text: meta })));
}

function renderChannelPlaylists(c, head) {
  const here = location.hash;
  if (!S.playlists[c.id]) {
    loadPlaylists(c.id).then(() => { if (location.hash === here) hooks.rerender(); });
    return mount(head, note('Getting the playlists…'));
  }
  const pls = S.playlists[c.id];
  mount(head,
    section('', pls.length ? pls.map((p) => playlistRow(c, p)) : note('This channel has no playlists.')),
    pls.length ? h('p', { class: 'end', text: 'These are the playlists on this channel.' }) : null);
}

export function renderPlaylist(chId, plId) {
  if (!S.loaded) return loading();
  const c = channelById(chId);
  if (!c) return mount(h('div', { class: 'empty' }, h('h1', { text: 'That channel isn’t here.' }), h('a', { class: 'btn', href: '#/library' }, 'Back to the library')));
  const here = location.hash;
  if (!S.playlists[chId] || !S.plVideos[plId]) {
    Promise.all([loadPlaylists(chId), loadPlaylistVideos(plId)]).then(() => { if (location.hash === here) hooks.rerender(); });
    return mount(h('a', { class: 'back', href: '#/channel/' + chId + '/playlists' }, '← ' + title(c.title) + ' · Playlists'), note('Getting the playlist…'));
  }
  const p = S.playlists[chId].find((x) => x.id === plId) || { id: plId, title: 'Playlist', count: null, kind: 'playlist' };
  const vids = S.plVideos[plId].filter((v) => !isBlocked(v.id) && !(S.mem.hideWatched && isDone(v.id)));
  const total = p.count || S.plVideos[plId].length;
  mount(
    h('header', { class: 'chhead' },
      h('a', { class: 'back', href: '#/channel/' + chId + '/playlists' }, '← ' + title(c.title) + ' · Playlists'),
      h('h1', { text: title(p.title) }),
      h('p', { class: 'date', text: [p.kind === 'series' ? 'Series' : 'Playlist', total ? total + (total === 1 ? ' video' : ' videos') : ''].filter(Boolean).join(' · ') })),
    section('', vids.length ? vids.map((v) => videoRow({ ...v, ch: channelById(v.channelId) || c, chTitle: v.author }, { channel: false })) : note('No videos to show.')),
    h('p', { class: 'end', text: total > S.plVideos[plId].length ? 'Showing the first ' + S.plVideos[plId].length + ' of ' + total + ' videos in this playlist.' : 'That’s the end of the playlist.' }));
}

/* ---------- Video ---------- */
export function renderVideo(id) {
  if (!S.loaded) return loading();
  const v = findVideo(id);
  if (!v) return mount(h('div', { class: 'empty' }, h('h1', { text: 'That video isn’t here.' }), h('a', { class: 'btn', href: '#/' }, 'Back to today')));
  const w = S.mem.watched[id];
  const len = lengthOf(id), left = minutesLeft();
  const chName = title(v.ch ? v.ch.title : v.chTitle);
  const meta = [chName, fmtLen(len), v.published && ago(v.published)].filter(Boolean).join(' · ');
  const tooLong = left != null && len && len / 60 > left;
  const isFav = S.cfg.favourites.some((f) => f.videoId === id);
  const act = [h('button', { class: 'btn', onclick: () => hooks.play(v) }, w && !w.done && w.t > 10 ? 'Continue' : w && w.done ? 'Watch again' : 'Play')];
  if (S.pin) act.push(h('button', { class: 'quiet', onclick: async () => {
    const i = S.cfg.favourites.findIndex((f) => f.videoId === id);
    if (i >= 0) S.cfg.favourites.splice(i, 1); else S.cfg.favourites.push({ videoId: id, title: v.title, channelTitle: chName || '', description: v.description || '', published: v.published || '' });
    await save(); hooks.rerender();
  } }, isFav ? '★ Remove bookmark' : '☆ Bookmark'));
  mount(
    h('a', { class: 'back', href: v.ch ? '#/channel/' + v.ch.id : '#/' }, '← ' + (v.ch ? title(v.ch.title) : 'Today')),
    h('article', { class: 'vpage' },
      h('div', { class: 'vstill' }, thumbImg(id, true)),
      h('div', { class: 'vinfo' },
        h('h1', { text: title(v.title) }),
        h('p', { class: 'rmeta', text: meta }),
        tooLong ? h('p', { class: 'status', text: 'This one is longer than the time left today.' }) : left != null ? h('p', { class: 'status', text: 'About ' + left + (left === 1 ? ' minute' : ' minutes') + ' left today.' }) : null,
        h('div', { class: 'actions' }, act),
        v.description ? h('div', { class: 'desc' }, blurb(v.description).split('\n').map((p) => h('p', { text: p }))) : null)));
}

/* ---------- Bookmarks ---------- */
export function renderBookmarks() {
  if (!S.loaded) return loading();
  const items = S.cfg.favourites.slice().reverse().map((f) => findVideo(f.videoId)).filter(Boolean).filter((v) => !isBlocked(v.id));
  mount(
    h('header', { class: 'hello' }, h('h1', { text: 'Bookmarks' }), h('p', { class: 'date', text: 'Videos a parent saved for you.' })),
    section('', items.length ? items.map((v) => videoRow(v)) : note('Nothing bookmarked yet.')));
}
