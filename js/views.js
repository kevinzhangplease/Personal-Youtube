// The screens: Today, Library, Channel, Video, Bookmarks.
import { $, h, ago, fmtLen, greeting, longDate, thumbImg, title, blurb } from './ui.js';
import { S, channelById, categoryName, lengthOf, isBlocked, isDone, findVideo, loadPopular, minutesLeft, saveLocal, save } from './store.js';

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
export function renderChannel(id) {
  if (!S.loaded) return loading();
  const c = channelById(id);
  if (!c) return mount(h('div', { class: 'empty' }, h('h1', { text: 'That channel isn’t here.' }), h('a', { class: 'btn', href: '#/library' }, 'Back to the library')));
  const sorts = [['new', 'Newest'], ['old', 'Oldest'], ['top', 'Most watched']];
  const bar = h('div', { class: 'toolbar' },
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Sort videos' }, ...sorts.map(([k, l]) => h('button', { 'aria-pressed': String(chSort === k), onclick: () => { chSort = k; hooks.rerender(); } }, l))),
    h('button', { class: 'quiet', 'aria-pressed': String(S.mem.hideWatched), onclick: () => { S.mem.hideWatched = !S.mem.hideWatched; saveLocal(); hooks.rerender(); } }, S.mem.hideWatched ? 'Showing unwatched' : 'Hide watched'));
  const head = h('header', { class: 'chhead' },
    h('a', { class: 'back', href: '#/library' }, '← Library'),
    h('div', { class: 'chtitle' }, c.avatar ? h('img', { class: 'avatar big', src: c.avatar, alt: '' }) : null,
      h('div', {}, h('h1', { text: title(c.title) }), categoryName(c) ? h('p', { class: 'date', text: categoryName(c) }) : null)),
    c.description ? h('p', { class: 'lede', text: blurb(c.description) }) : null);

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
