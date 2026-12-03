// The screens: Today, Library, Channel, Video, Bookmarks.
import { $, h, ago, fmtLen, greeting, longDate, thumbImg, title, blurb, brief, explain, switchBtn } from './ui.js';
import { S, channelById, categoryName, lengthOf, isDone, findVideo, loadPopular, loadPlaylists, loadPlaylistVideos, minutesLeft, saveLocal, save, allowed, settings, showsUsed, showsAllowed, quietStartsSoon, limitSecs } from './store.js';
import { norm, fuzzyScore } from './fuzzy.js';
import { dots, fmtClock, minutesToQuiet, parseHM } from './rules.js';
import { themeFor, timeShare } from './habits.js';
import { paged, layoutPagers } from './pager.js';

const hooks = { rerender: () => {}, play: () => {}, flip: (fn) => fn(), loaded: () => {} };
export const setHooks = (o) => Object.assign(hooks, o);

let keptLeft = null, keptTitle = null;
// Same channel, other tab: screens drawn until the next navigation reuse this very left pane (no redraw, no animation).
export const keepLeftPane = (el) => { keptLeft = el; keptTitle = el ? $('view').querySelector('.rhead .chtitle') : null; };
const mount = (...nodes) => {
  const v = $('view'); v.replaceChildren(...nodes.flat().filter(Boolean));
  const nl = v.querySelector('.lpane');
  if (keptLeft && nl && nl !== keptLeft) nl.replaceWith(keptLeft);
  const nt = v.querySelector('.rhead .chtitle');
  if (keptTitle && nt && nt !== keptTitle) nt.replaceWith(keptTitle);
  layoutPagers();
};
// Every page is a spread: a narrow left pane and a wider right pane (1 : 2). The right pane is a sheet that fades between pages.
const spread = (left, right, cls = '') => h('div', { class: 'spread' + (cls ? ' ' + cls : '') }, h('aside', { class: 'lpane' }, ...[left].flat().filter(Boolean)), h('section', { class: 'rpane' }, ...[right].flat().filter(Boolean)));
const pagedKey = (extra = '') => location.hash + '|' + extra + '|' + (S.mem.hideWatched ? 'hw' : '');
// Rows and headings that make up a list; the pager cuts them into pages.
const shelfBlocks = (title, items) => [title ? h('h2', { class: 'shead', text: title }) : null, ...items];
const note = (text) => h('p', { class: 'muted note', text });
const loading = () => mount(note('Getting the library ready…'));
const emptyLibrary = () => mount(h('div', { class: 'empty' }, h('h1', { text: 'The library is empty.' }), note('A parent can add channels with the lock at the top right.')));

/* ---------- pieces ---------- */
function statusTag(id) {
  const w = S.mem.watched[id];
  if (!w) return null;
  if (w.done) return h('span', { class: 'tag watched', text: '✓ Watched' });
  if (w.d && w.t / w.d > 0.05) return h('span', { class: 'tag started', text: 'Started' });
  return null;
}

// One video as a line in a book's contents.
function videoRow(v, { channel = true, plId = '' } = {}) {
  const w = S.mem.watched[v.id];
  const chName = channel && title(v.ch ? v.ch.title : v.chTitle);
  const rest = [fmtLen(lengthOf(v.id)), v.published && ago(v.published)].filter(Boolean).join(' · ');
  return h('a', { class: 'row' + (w && w.done ? ' done' : ''), href: '#/video/' + v.id + (plId ? '/' + plId : '') },
    h('div', { class: 'rthumb' }, thumbImg(v.id)),
    h('div', { class: 'rbody' },
      h('h3', { class: 'rtitle', text: title(v.title) }),
      h('div', { class: 'rmeta' }, chName ? h('span', { class: 'chname', text: chName }) : null, rest ? (chName ? '· ' : '') + rest : null, statusTag(v.id)),
      explain(v.description) ? h('p', { class: 'rdesc', text: explain(v.description) }) : null));
}

const section = (title, ...kids) => h('section', { class: 'shelf' }, title ? h('h2', { class: 'shead', text: title }) : null, ...kids);
const byNewest = (a, b) => new Date(b.published) - new Date(a.published);

/* ---------- Today ---------- */
function todaysShelf() {
  const all = [];
  for (const c of S.cfg.channels) for (const x of (S.feeds[c.id] || [])) all.push({ ...x, ch: c });
  const ok = all.filter((x) => allowed(x));
  const cont = ok.filter((x) => { const w = S.mem.watched[x.id]; return w && !w.done && w.t > 30; }).sort(byNewest).slice(0, 2);
  const contIds = new Set(cont.map((x) => x.id));
  const fresh = [];
  for (const c of S.cfg.channels) {
    const next = ok.filter((x) => x.ch === c).sort(byNewest).find((x) => !isDone(x.id) && !contIds.has(x.id));
    if (next) fresh.push(next);
  }
  fresh.sort(byNewest);
  const theme = todaysTheme();
  if (theme) fresh.sort((a, b) => (b.ch.categoryId === theme.id) - (a.ch.categoryId === theme.id));   // today's theme leads (still newest first within it)
  const picks = settings().picks.on ? S.cfg.picks.map((p) => ({ id: p.videoId, title: p.title, description: p.description, published: p.published, chTitle: p.channelTitle, ch: null })).filter((x) => allowed(x, { curated: true })).slice(0, 3) : [];
  const pickIds = new Set(picks.map((x) => x.id));
  return { picks, cont: cont.filter((x) => !pickIds.has(x.id)), fresh: fresh.filter((x) => !pickIds.has(x.id)).slice(0, 6) };
}

// Theme days: one category leads on Today (only when there is more than one category to choose from).
function todaysTheme() {
  const st = settings();
  if (!st.themeDays.on || S.cfg.categories.length < 2) return null;
  const t = themeFor(new Date(), S.cfg.categories, st.themeDays.days);
  return t && S.cfg.channels.some((c) => c.categoryId === t.id) ? t : null;
}

// How much time is left, as a shrinking circle (young kids read it better than numbers). Null when no limit is near.
function minsToQuietNow() {
  const st = settings(); if (!st.quiet.on) return Infinity;
  const d = new Date(); return minutesToQuiet(d.getHours() * 60 + d.getMinutes(), st.quiet.ranges);
}
function timePie() {
  const lim = limitSecs(), share = timeShare({ limitMins: isFinite(lim) ? lim / 60 : 0, usedSecs: S.mem.usage.secs, minsToQuiet: minsToQuietNow() });
  if (share == null) return null;
  return h('div', { class: 'pie', role: 'img', 'aria-label': 'Time left today', style: '--p:' + Math.round(share * 100) });
}
// "Two minutes until the library rests" on the pages between shows.
function headsUpLine() {
  const st = settings(); if (!st.headsUp.on) return null;
  const left = minutesLeft(), q = minsToQuietNow();
  const n = Math.min(left == null ? Infinity : left, q);
  if (!(n > 0 && n <= st.headsUp.minutes)) return null;
  return h('p', { class: 'status headsup', text: (n <= 1 ? 'About one minute' : 'About ' + n + ' minutes') + ' until the library rests.' });
}

// Gentle status lines for the top of Today: minutes, shows (as dots) and when the library next rests.
function statusLines() {
  const lines = [], left = minutesLeft(), st = settings();
  if (left != null) lines.push(left > 0 ? 'About ' + left + (left === 1 ? ' minute' : ' minutes') + ' left today.' : 'No time left today.');
  if (st.shows.on) { const total = showsAllowed(); lines.push('Shows today  ' + dots(showsUsed(), total)); }
  if (quietStartsSoon()) {
    const d = new Date(), m = d.getHours() * 60 + d.getMinutes(), mins = minutesToQuiet(m, st.quiet.ranges);
    if (isFinite(mins) && mins <= 180) lines.push('The library rests at ' + fmtClock((m + mins) % 1440) + '.');
  }
  return lines;
}

export function renderToday() {
  if (!S.loaded) return loading();
  if (S.loadFailed) return mount(h('div', { class: 'empty' }, h('h1', { text: "Can't reach the library." }), note('Check the internet connection.'), h('button', { class: 'btn', onclick: () => location.reload() }, 'Try again')));
  if (!S.cfg.channels.length && !S.cfg.favourites.length) return emptyLibrary();
  const { picks, cont, fresh } = todaysShelf();
  const blocks = [
    ...(picks.length ? shelfBlocks('Picked for you', picks.map((x) => videoRow(x))) : []),
    ...(cont.length ? shelfBlocks('Pick up where you left off', cont.map((x) => videoRow(x))) : []),
    ...shelfBlocks('Today’s shelf', fresh.length ? fresh.map((x) => videoRow(x)) : [note('Nothing new today.')]),
    h('p', { class: 'end' }, 'That’s today’s shelf. ', h('a', { href: '#/library' }, 'Browse the library →'))];
  mount(spread(
    h('header', { class: 'hello' },
      h('h1', { text: greeting() }),
      h('p', { class: 'date', text: longDate() }),
      todaysTheme() ? h('p', { class: 'themeday', text: 'Today is ' + todaysTheme().name.toLowerCase() + ' day.' }) : null,
      h('div', { class: 'timeleft' }, timePie(), h('div', {}, ...statusLines().map((t) => h('p', { class: 'status', text: t })))),
      headsUpLine()),
    paged(blocks, { key: pagedKey('today'), label: 'Today’s shelf' })));
}

/* ---------- Library ---------- */
// Channels grouped by category (a category with no channels is left out; strays go under "Other").
function groups() {
  const known = new Set(S.cfg.categories.map((k) => k.id));
  const g = S.cfg.categories.map((k) => ({ id: k.id, name: k.name, channels: S.cfg.channels.filter((c) => c.categoryId === k.id) }));
  const other = S.cfg.channels.filter((c) => !known.has(c.categoryId));
  if (other.length) g.push({ id: '_other', name: S.cfg.categories.length ? 'Other' : 'All channels', channels: other });
  const byTitle = (a, b) => title(a.title).localeCompare(title(b.title));
  return g.filter((x) => x.channels.length).map((x) => ({ ...x, channels: x.channels.slice().sort(byTitle) }));
}
const groupOf = (c) => groups().find((g) => g.channels.includes(c));
let libCat = '';

function channelCard(c) {
  const feed = (S.feeds[c.id] || []).filter((x) => allowed({ ...x, ch: c }));
  const fresh = feed.filter((v) => Date.now() - new Date(v.published) < 7 * 864e5).length;
  const latest = feed.slice().sort(byNewest)[0];
  const line = fresh ? fresh + ' new this week' : latest ? 'Latest video ' + ago(latest.published) : 'No videos yet';
  return h('a', { class: 'card', href: '#/channel/' + c.id },
    c.avatar ? h('img', { class: 'avatar', src: c.avatar, alt: '', loading: 'lazy' }) : h('div', { class: 'avatar blank' }),
    h('div', { class: 'rbody' },
      h('h3', { class: 'rtitle', text: title(c.title) }),
      h('div', { class: 'rmeta', text: line }),
      c.description ? h('p', { class: 'rdesc', text: blurb(c.description) }) : null));
}
// A channel as a result in a list (used by search).
function channelRow(c) {
  const feed = (S.feeds[c.id] || []).filter((x) => allowed({ ...x, ch: c }));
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
  const gs = groups();
  let cur = gs.find((g) => g.id === libCat) || gs[0]; libCat = cur.id;
  const tabs = h('nav', { class: 'vtabs', role: 'tablist', 'aria-label': 'Categories' },
    ...gs.map((g) => h('button', { class: 'vtab', role: 'tab', type: 'button', 'aria-selected': String(g.id === cur.id), onclick: () => { if (g.id !== libCat) hooks.flip(() => { libCat = g.id; hooks.rerender(); }); } },
      h('span', { text: g.name }), h('span', { class: 'count', text: String(g.channels.length) }))));
  mount(spread(
    [h('header', { class: 'hello' }, h('h1', { text: 'Library' }), h('p', { class: 'date', text: S.cfg.channels.length + (S.cfg.channels.length === 1 ? ' channel' : ' channels') })), tabs],
    paged(cur.channels.map(channelCard), { key: pagedKey('lib:' + cur.id), pgClass: 'cards', label: cur.name })));
}

/* ---------- Channel ---------- */
let chSort = 'new';

// "Hide watched": watched videos slowly fade away and the ones below rise to fill the space; switching off reverses it.
const rowsNow = () => [...document.querySelectorAll('#view .rpane .pgstage .row')];
function rowFrames(r, shown) {
  const cs = getComputedStyle(r), h = r.getBoundingClientRect().height, gap = parseFloat(getComputedStyle(r.parentElement).rowGap) || 0;
  const full = { height: h + 'px', paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, marginBottom: '0px' };
  const none = { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginBottom: (-gap) + 'px' };
  return shown
    ? [{ ...none, opacity: 0 }, { ...full, opacity: 0, offset: 0.5 }, { ...full, opacity: 1 }]     // space opens, then the row fades in
    : [{ ...full, opacity: 1 }, { ...full, opacity: 0, offset: 0.5 }, { ...none, opacity: 0 }];    // row fades out, then the space closes
}
async function toggleHideWatched(on) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(max-width:820px), (max-height:520px)').matches;
  const before = new Set(rowsNow().map((r) => r.getAttribute('href')));
  if (on && !reduce) {
    const gone = rowsNow().filter((r) => r.classList.contains('done'));
    await Promise.all(gone.map((r) => { r.style.overflow = 'hidden'; return r.animate(rowFrames(r, false), { duration: 1400, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {}); }));
  }
  S.mem.hideWatched = on; saveLocal(); hooks.rerender();
  if (reduce) return;
  for (const r of rowsNow().filter((x) => !before.has(x.getAttribute('href')))) {
    if (on) r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: 'ease-out' });
    else { r.style.overflow = 'hidden'; r.animate(rowFrames(r, true), { duration: 1400, easing: 'ease-in-out' }).finished.then(() => { r.style.overflow = ''; }).catch(() => {}); }
  }
}

// The left pane of a channel page: the other channels in the same category, this one highlighted.
function channelsPane(c) {
  const g = groupOf(c) || { name: '', channels: [c] };
  libCat = g.id || libCat;
  const items = g.channels.map((x) => h('a', { class: 'chitem', href: '#/channel/' + x.id, 'aria-current': x === c ? 'page' : null },
    x.avatar ? h('img', { class: 'avatar sm', src: x.avatar, alt: '', loading: 'lazy' }) : h('div', { class: 'avatar sm blank' }),
    h('span', { class: 'chn', text: title(x.title) })));
  return [
    h('a', { class: 'back', href: '#/library' }, '← Library'),
    h('header', { class: 'hello' }, h('h1', { class: 'cat', text: g.name || 'Channels' })),
    paged(items, { key: pagedKey('chs:' + g.id), pgClass: 'chlist', startAt: '[aria-current]', label: 'Channels' })];
}

function channelHead(c, tab) {
  const tabs = [['videos', 'Videos', '#/channel/' + c.id], ['playlists', 'Playlists', '#/channel/' + c.id + '/playlists']];
  return h('header', { class: 'rhead' },
    h('div', { class: 'chtitle' }, c.avatar ? h('img', { class: 'avatar big', src: c.avatar, alt: '' }) : null, h('h1', { text: title(c.title) })),
    h('div', { class: 'rbar' }, h('nav', { class: 'ctabs', 'aria-label': 'Channel sections' }, ...tabs.map(([k, label, href]) => h('a', { href, 'aria-current': tab === k ? 'page' : null }, label)))));
}

export function renderChannel(id, tab = 'videos') {
  if (!S.loaded) return loading();
  const c = channelById(id);
  if (!c) return mount(h('div', { class: 'empty' }, h('h1', { text: 'That channel isn’t here.' }), h('a', { class: 'btn', href: '#/library' }, 'Back to the library')));
  const head = channelHead(c, tab);
  if (tab === 'playlists') return renderChannelPlaylists(c, head);
  const sorts = [['new', 'Newest'], ['old', 'Oldest'], ['top', 'Most watched']];
  const bar = h('div', { class: 'toolbar' },
    h('div', { class: 'sortlinks', role: 'group', 'aria-label': 'Sort videos' }, ...sorts.map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(chSort === k), onclick: () => { chSort = k; hooks.rerender(); } }, l))),
    h('button', { class: 'ltoggle', type: 'button', role: 'switch', 'aria-checked': String(!!S.mem.hideWatched), onclick: () => toggleHideWatched(!S.mem.hideWatched) },
      h('span', { class: 'box', 'aria-hidden': 'true' }), h('span', { text: 'Hide watched' })));
  head.querySelector('.rbar').append(bar);
  const left = channelsPane(c);

  let list;
  if (chSort === 'top') {
    if (!S.popular[id]) {
      const here = location.hash;
      loadPopular(id).then(() => { if (location.hash === here) hooks.loaded(); });
      return mount(spread(left, [head, note('Getting the list…')]));
    }
    list = S.popular[id].slice().sort((a, b) => b.views - a.views);
  } else {
    list = (S.feeds[id] || []).slice().sort(byNewest);
    if (chSort === 'old') list.reverse();
  }
  list = list.filter((x) => allowed({ ...x, ch: c }) && !(S.mem.hideWatched && isDone(x.id)));
  mount(spread(left, [head, paged([
    ...(list.length ? list.map((v) => videoRow({ ...v, ch: c }, { channel: false })) : [note('No videos to show.')]),
    h('p', { class: 'end', text: chSort === 'top' ? 'These are this channel’s most-watched videos of all time.' : 'These are the channel’s latest videos.' })], { key: pagedKey('ch:' + id + chSort), label: 'Videos' })]));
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
    loadPlaylists(c.id).then(() => { if (location.hash === here) hooks.loaded(); });
    return mount(spread(channelsPane(c), [head]));
  }
  const pls = S.playlists[c.id];
  mount(spread(channelsPane(c), [head, paged([
    ...(pls.length ? pls.map((p) => playlistRow(c, p)) : [note('This channel has no playlists.')]),
    pls.length ? h('p', { class: 'end', text: 'These are the playlists on this channel.' }) : null], { key: pagedKey('pls:' + c.id), label: 'Playlists' })]));
}

export function renderPlaylist(chId, plId) {
  if (!S.loaded) return loading();
  const c = channelById(chId);
  if (!c) return mount(h('div', { class: 'empty' }, h('h1', { text: 'That channel isn’t here.' }), h('a', { class: 'btn', href: '#/library' }, 'Back to the library')));
  const here = location.hash;
  if (!S.playlists[chId] || !S.plVideos[plId]) {
    Promise.all([loadPlaylists(chId), loadPlaylistVideos(plId)]).then(() => { if (location.hash === here) hooks.loaded(); });
    return mount(spread(channelsPane(c), []));
  }
  const p = S.playlists[chId].find((x) => x.id === plId) || { id: plId, title: 'Playlist', count: null, kind: 'playlist' };
  const vids = S.plVideos[plId].filter((x) => allowed({ ...x, ch: channelById(x.channelId) || c }) && !(S.mem.hideWatched && isDone(x.id)));
  const total = p.count || S.plVideos[plId].length;
  mount(spread(channelsPane(c), [
    h('header', { class: 'rhead' },
      h('a', { class: 'back', href: '#/channel/' + chId + '/playlists' }, '← ' + title(c.title) + ' · Playlists'),
      h('h1', { text: title(p.title) }),
      h('p', { class: 'date', text: [p.kind === 'series' ? 'Series' : 'Playlist', total ? total + (total === 1 ? ' video' : ' videos') : ''].filter(Boolean).join(' · ') })),
    paged([
      ...(vids.length ? vids.map((v) => videoRow({ ...v, ch: channelById(v.channelId) || c, chTitle: v.author }, { channel: false, plId })) : [note('No videos to show.')]),
      h('p', { class: 'end', text: total > S.plVideos[plId].length ? 'Showing the first ' + S.plVideos[plId].length + ' of ' + total + ' videos in this playlist.' : 'That’s the end of the playlist.' })], { key: pagedKey('pl:' + plId), label: 'Videos' })]));
}

/* ---------- Video ---------- */
export function renderVideo(id, plId = '') {
  if (!S.loaded) return loading();
  const v = findVideo(id);
  if (!v) return mount(h('div', { class: 'empty' }, h('h1', { text: 'That video isn’t here.' }), h('a', { class: 'btn', href: '#/' }, 'Back to today')));
  const w = S.mem.watched[id];
  const len = lengthOf(id), left = minutesLeft();
  const chName = title(v.ch ? v.ch.title : v.chTitle);
  const rest = [fmtLen(len), v.published && ago(v.published)].filter(Boolean).join(' · ');
  const tooLong = left != null && len && len / 60 > left;
  const isFav = S.cfg.favourites.some((f) => f.videoId === id);
  const st0 = settings(), ch = v.ch || channelById(v.channelId);
  const lastOne = st0.lastShow.on && st0.shows.on && showsUsed() === showsAllowed() - 1;
  const playLabel = w && !w.done && w.t > 10 ? 'Continue' : w && w.done ? 'Watch again' : 'Play';
  const actions = h('div', { class: 'actions' });
  // Before the last show of the day, one gentle extra step.
  const start = (opts) => {
    if (!lastOne) return hooks.play(v, plId, opts);
    actions.replaceChildren(h('p', { class: 'lastnote', text: 'This is your last show today. After it, the library closes until tomorrow.' }),
      h('button', { class: 'btn', onclick: () => hooks.play(v, plId, opts) }, 'Start my last show'),
      h('button', { class: 'quiet', onclick: () => hooks.rerender() }, 'Not yet'));
    actions.querySelector('.btn').focus();
  };
  const act = [h('button', { class: 'btn', onclick: () => start({}) }, playLabel)];
  if (ch && ch.story) act.push(h('button', { class: 'quiet listen', title: 'Only the sound; the picture stays still, so you can imagine it', onclick: () => start({ listen: true }) }, '♪ Just listen'));
  if (S.pin) act.push(h('button', { class: 'quiet', onclick: async () => {
    const i = S.cfg.favourites.findIndex((f) => f.videoId === id);
    if (i >= 0) S.cfg.favourites.splice(i, 1); else S.cfg.favourites.push({ videoId: id, title: v.title, channelTitle: chName || '', description: v.description || '', published: v.published || '' });
    await save(); hooks.rerender();
  } }, isFav ? '★ Remove bookmark' : '☆ Bookmark'));
  const st = settings();
  if (S.pin && st.picks.on) {
    const picked = S.cfg.picks.some((p) => p.videoId === id);
    act.push(h('button', { class: 'quiet', onclick: async () => {
      const i = S.cfg.picks.findIndex((p) => p.videoId === id);
      if (i >= 0) S.cfg.picks.splice(i, 1); else S.cfg.picks.unshift({ videoId: id, title: v.title, channelTitle: chName || '', description: v.description || '', published: v.published || '' });
      await save(); hooks.rerender();
    } }, picked ? 'Unpin from Today' : 'Pin to Today'));
  }
  const together = (S.cfg.together || []).some((x) => x.videoId === id);
  if (S.pin) act.push(h('button', { class: 'quiet', onclick: async () => {
    S.cfg.together = (S.cfg.together || []).filter((x) => x.videoId !== id);
    if (!together) S.cfg.together.push({ videoId: id, title: v.title, channelTitle: chName || '' });
    await save(); hooks.rerender();
  } }, together ? 'Unmark “watch together”' : 'Mark “watch together”'));
  if (S.pin && st.hideVideo.on) {
    act.push(h('button', { class: 'quiet danger', onclick: async () => {
      if (!confirm('Hide "' + title(v.title) + '" for good? You can bring it back in the parent area (Curate).')) return;
      S.cfg.hidden.push({ videoId: id, title: v.title });
      await save(); history.back();
    } }, 'Hide this video'));
  }
  const usesShow = st.shows.on && showsUsed() < showsAllowed() ? 'This will use 1 of today’s ' + showsAllowed() + ' shows.' : null;
  const paras = explain(v.description).split('\n').filter(Boolean);
  mount(spread(
    [h('a', { class: 'back', href: plId && v.ch ? '#/playlist/' + v.ch.id + '/' + plId : v.ch ? '#/channel/' + v.ch.id : '#/' }, '← ' + (plId ? 'Playlist' : v.ch ? title(v.ch.title) : 'Today')),
      h('div', { class: 'vstill' }, thumbImg(id, true)),
      tooLong ? h('p', { class: 'status', text: 'This one is longer than the time left today.' }) : left != null ? h('p', { class: 'status', text: 'About ' + left + (left === 1 ? ' minute' : ' minutes') + ' left today.' }) : null,
      usesShow ? h('p', { class: 'status', text: lastOne ? 'This will be your last show today.' : usesShow }) : null,
      headsUpLine(),
      together ? h('p', { class: 'together', text: 'Watch this one with a grown-up.' }) : null,
      (actions.append(...act), actions)],
    [h('header', { class: 'rhead' },
        h('h1', { text: title(v.title) }),
        h('p', { class: 'rmeta' }, chName ? h('span', { class: 'chname', text: chName }) : null, rest ? (chName ? '· ' : '') + rest : null)),
      paged(paras.length ? paras.map((p) => h('p', { class: 'dpara', text: p })) : [note('There is no description for this video.')], { key: pagedKey('v:' + id), pgClass: 'prose', label: 'Description' })], 'video'));
}

/* ---------- Bookmarks ---------- */
export function renderBookmarks() {
  if (!S.loaded) return loading();
  const items = S.cfg.favourites.slice().reverse().map((f) => findVideo(f.videoId)).filter(Boolean).filter((x) => allowed(x, { curated: true }));
  mount(spread(
    h('header', { class: 'hello' }, h('h1', { text: 'Bookmarks' }), h('p', { class: 'date', text: 'Videos a parent saved for you.' })),
    paged(items.length ? items.map((v) => videoRow(v)) : [note('Nothing bookmarked yet.')], { key: pagedKey('bm'), label: 'Bookmarks' })));
}

/* ---------- Search (only what is in your library) ---------- */
function everyVideo() {
  const seen = new Map();
  const add = (x, ch, curated) => { if (!x || seen.has(x.id)) return; const v = { ...x, ch: ch || channelById(x.channelId) || null }; if (allowed(v, { curated })) seen.set(x.id, v); };
  for (const c of S.cfg.channels) {
    for (const x of S.feeds[c.id] || []) add(x, c);
    for (const x of S.popular[c.id] || []) add(x, c);
  }
  for (const list of Object.values(S.plVideos)) for (const x of list) add(x);
  for (const f of [...S.cfg.picks, ...S.cfg.favourites]) add({ id: f.videoId, title: f.title, description: f.description || '', published: f.published || '', chTitle: f.channelTitle }, null, true);
  return [...seen.values()];
}

export function runSearch(query) {
  // Channels: forgiving (misspellings, swapped letters, plurals, run-together words), best matches first.
  const channels = S.cfg.channels.map((c) => {
    const name = fuzzyScore(query, title(c.title)), more = fuzzyScore(query, c.description + ' ' + categoryName(c));
    return { c, score: name ? name + 1 : more ? more * 0.5 : 0 };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.c);
  // Videos: exact words anywhere (title, channel, description), or a close spelling in the title or channel name.
  const tokens = norm(query).split(/\s+/).filter(Boolean);
  const exact = (hay) => tokens.every((t) => hay.includes(t));
  const videos = everyVideo().map((v) => {
    const t = norm(title(v.title)), ch = norm(title(v.ch ? v.ch.title : v.chTitle));
    if (exact(t + ' ' + ch + ' ' + norm(explain(v.description)))) return { v, score: tokens.every((x) => t.includes(x)) ? 3 : tokens.every((x) => (t + ' ' + ch).includes(x)) ? 2 : 1 };
    const f = fuzzyScore(query, title(v.title) + ' ' + title(v.ch ? v.ch.title : v.chTitle));
    return f ? { v, score: 0.5 + f / 10 } : null;
  }).filter(Boolean).sort((a, b) => b.score - a.score || byNewest(a.v, b.v)).map((x) => x.v);
  return { channels, videos };
}

export function renderSearch(q) {
  if (!S.loaded) return loading();
  let query = ''; try { query = decodeURIComponent(q || '').trim(); } catch { query = String(q || ''); }
  const head = h('header', { class: 'hello' }, h('h1', { text: 'Search' }));
  if (!query) return mount(spread(head, [note('Type in the box at the top to look through your library.')]));
  // The first search also loads each channel's most-watched list, so more of the library can be found.
  const missing = S.cfg.channels.filter((c) => !S.popular[c.id]);
  if (missing.length) { const here = location.hash; Promise.all(missing.map((c) => loadPopular(c.id))).then(() => { if (location.hash === here) hooks.rerender(); }); }
  const { channels, videos } = runSearch(query);
  const shown = videos.slice(0, 40);
  head.append(h('p', { class: 'date', text: (videos.length + channels.length ? videos.length + (videos.length === 1 ? ' video' : ' videos') + ' and ' + channels.length + (channels.length === 1 ? ' channel' : ' channels') : 'Nothing found') + ' for “' + query + '”' + (missing.length ? ' — still looking…' : '') }));
  mount(spread(head, paged([
    ...(channels.length ? shelfBlocks('Channels', channels.map(channelRow)) : []),
    ...(shown.length ? shelfBlocks('Videos', shown.map((x) => videoRow(x))) : []),
    !channels.length && !shown.length && !missing.length ? note('Try a shorter or different word. Search only looks at the channels and videos in this library.') : null,
    videos.length > shown.length ? h('p', { class: 'end', text: 'Showing the first ' + shown.length + ' of ' + videos.length + ' videos. Try a more specific word.' }) : null], { key: pagedKey('s:' + query), label: 'Results' })));
}
