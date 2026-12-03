// Parent area: the extra Settings sections. Each switch can be turned on or off, and each value adjusted.
import { $, h, switchBtn } from './ui.js';
import { S, save, saveLocal, settings } from './store.js';
import { parseHM, fmtClock, CALM } from './rules.js';
import { STARTER_PROMPTS, STARTER_ACTIVITIES, kindOf, dayName } from './habits.js';

const setSaved = (t, bad) => { const s = $('saved'); if (s) { s.textContent = t; s.style.color = bad ? 'var(--err)' : ''; } };
let hooks = { deviceChanged: () => {}, settingsChanged: () => {} };
export const setSettingsHooks = (o) => Object.assign(hooks, o);

// Change the synced settings (all devices) and save them.
function commit(mutate, redraw = false) {
  const st = settings(); mutate(st); S.cfg.settings = st;
  save(null, setSaved); hooks.settingsChanged();
  if (redraw) renderSettingsExtra();
}
function device(mutate, redraw = false) { mutate(S.mem.device); saveLocal(); hooks.deviceChanged(); if (redraw) renderSettingsExtra(); }

/* ---------- little building blocks ---------- */
const onOff = (on, set) => switchBtn(on, set);
const row = (label, control, hint) => h('div', { class: 'srow' }, h('div', { class: 'slabel' }, h('div', { text: label }), hint ? h('div', { class: 'muted small', text: hint }) : null), h('div', { class: 'sctl' }, control));
const num = (val, min, max, set, suffix) => h('span', { class: 'numfield' }, h('input', { type: 'number', min: String(min), max: String(max), value: String(val), onchange: (e) => set(Math.min(max, Math.max(min, Math.round(+e.target.value || 0)))) }), suffix ? h('span', { class: 'muted', text: ' ' + suffix }) : null);
const sel = (val, opts, set) => { const s = h('select', { onchange: (e) => set(e.target.value) }, ...opts.map(([v, l]) => h('option', { value: v }, l))); s.value = val; return s; };
const section = (t, ...kids) => [h('h2', { text: t }), ...kids];

export function renderSettingsExtra() {
  const root = $('settingsExtra'); if (!root) return;
  const st = settings(), d = S.mem.device;
  const cats = S.cfg.categories;
  // One box per category: the parent's own lines, or (empty) the starter set shown faintly.
  const editor = (key, starters, what) => h('div', { class: 'habit-edit' },
    ...(cats.length ? cats : [{ id: '_all', name: 'All videos' }]).map((k) => {
      const own = (st[key].custom[k.id] || []).join('\n');
      return h('details', {},
        h('summary', { text: k.name + (own ? ' — your own ' + what : ' — starter ' + what) }),
        h('textarea', { rows: '5', 'aria-label': what + ' for ' + k.name, placeholder: starters[kindOf(k.name)].join('\n'),
          onchange: (e) => commit((x) => { const l = e.target.value.split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 12); if (l.length) x[key].custom[k.id] = l; else delete x[key].custom[k.id]; }, true) }, own),
        h('p', { class: 'muted small', text: 'One per line. Leave empty to use the starter ' + what + ' shown faintly.' }));
    }));
  const calmOn = st.shows.on && st.quiet.on && st.breaks.on && st.wind.on && st.marathon.on;
  root.replaceChildren(
    ...section('Habits — all devices',
      row('Calm setup', h('button', { class: 'btn', onclick: () => commit((x) => { for (const [k, v] of Object.entries(CALM)) Object.assign(x[k], v); if (!x.quiet.ranges.length) x.quiet.ranges.push({ from: '19:30', to: '07:00' }); }, true) }, calmOn ? 'Apply again' : 'Turn on Calm setup'),
        'One tap: 3 shows a day, a 2-minute break after each, quiet hours, evening wind-down (words only, softer volume) and no long videos or livestreams. ' + (calmOn ? 'It is on now.' : 'Each part can still be changed below.')),
      row('Words only in the evening', onOff(st.wind.hideThumbs, (v) => commit((x) => { x.wind.hideThumbs = v; }, true)), 'During the wind-down, lists show words without pictures.'),
      row('“Find a book about this”', onOff(st.books.on, (v) => commit((x) => { x.books.on = v; }, true)), 'At the end of a show: a link to search the North Vancouver District Public Library for the same topic. Only the topic words are sent.'),
      row('A question at the end', onOff(st.prompts.on, (v) => commit((x) => { x.prompts.on = v; }, true)), 'One open question after each show, such as “What do you think happens next?”'),
      ...(st.prompts.on ? [editor('prompts', STARTER_PROMPTS, 'questions')] : []),
      row('Ideas for the break', onOff(st.activities.on, (v) => commit((x) => { x.activities.on = v; }, true)), 'An off-screen idea during the break, matched to the kind of show (act it out, dance it, try it).'),
      ...(st.activities.on ? [editor('activities', STARTER_ACTIVITIES, 'ideas')] : []),
      row('“Minutes left” reminders', onOff(st.headsUp.on, (v) => commit((x) => { x.headsUp.on = v; }, true)),
        'Near the end of a video the screen goes black and a voice says “Hi, just a friendly reminder, this video has 3 minutes left.” Then the show carries on. Up to two reminders.'),
      ...(st.headsUp.on ? [
        row('First reminder', sel(String(st.headsUp.minutes), [5, 4, 3, 2, 1].map((n) => [String(n), n + (n === 1 ? ' minute left' : ' minutes left')]), (v) => commit((x) => { x.headsUp.minutes = +v; if (x.headsUp.second >= +v) x.headsUp.second = 0; }, true))),
        row('Second reminder', sel(String(st.headsUp.second), [['0', 'None'], ...[4, 3, 2, 1].filter((n) => n < st.headsUp.minutes).map((n) => [String(n), n + (n === 1 ? ' minute left' : ' minutes left')])], (v) => commit((x) => { x.headsUp.second = +v; })))] : []),
      row('Last-show goodbye', onOff(st.lastShow.on, (v) => commit((x) => { x.lastShow.on = v; }, true)), 'Before the last show: “This is your last show today”. Afterwards the library closes like a book instead of going back to the shelf.'),
      row('Theme days', onOff(st.themeDays.on, (v) => commit((x) => { x.themeDays.on = v; }, true)), 'Each day a different category leads on Today. Automatic rotates through your categories; or choose a category for a day.'),
      ...(st.themeDays.on && cats.length ? [h('div', { class: 'themedays' }, ...[1, 2, 3, 4, 5, 6, 0].map((d) => h('label', {}, h('span', { text: dayName(d) }),
        sel(st.themeDays.days[d] || '', [['', 'Automatic'], ['none', 'No theme'], ...cats.map((k) => [k.id, k.name])], (v) => commit((x) => { if (v) x.themeDays.days[d] = v; else delete x.themeDays.days[d]; })))))] : [])),

    ...section('Time and rhythm — all devices',
      row('Shows per day', h('span', { class: 'sctl-in' }, onOff(st.shows.on, (v) => commit((s) => { s.shows.on = v; }, true)), st.shows.on ? num(st.shows.perDay, 1, 20, (n) => commit((s) => { s.shows.perDay = n; }), 'shows') : null),
        'A show counts once it has played for a minute. Shown as quiet dots on Today.'),
      row('Quiet hours', onOff(st.quiet.on, (v) => commit((s) => { s.quiet.on = v; }, true)), 'The library “rests” at these times, with a gentle message.'),
      ...(st.quiet.on ? [h('div', { class: 'ranges' },
        ...st.quiet.ranges.map((r, i) => h('div', { class: 'range' },
          h('input', { type: 'time', value: pad(r.from), 'aria-label': 'Rests from', onchange: (e) => commit((s) => { s.quiet.ranges[i].from = e.target.value || '19:30'; }) }), h('span', { class: 'muted', text: 'until' }),
          h('input', { type: 'time', value: pad(r.to), 'aria-label': 'Opens at', onchange: (e) => commit((s) => { s.quiet.ranges[i].to = e.target.value || '07:00'; }) }),
          h('button', { class: 'quiet danger', onclick: () => commit((s) => { s.quiet.ranges.splice(i, 1); }, true) }, 'Remove'))),
        st.quiet.ranges.length < 6 ? h('button', { class: 'quiet', onclick: () => commit((s) => { s.quiet.ranges.push({ from: '12:00', to: '13:00' }); }, true) }, 'Add a quiet time') : null)] : []),
      row('Break between shows', h('span', { class: 'sctl-in' }, onOff(st.breaks.on, (v) => commit((s) => { s.breaks.on = v; }, true)), st.breaks.on ? num(st.breaks.minutes, 1, 15, (n) => commit((s) => { s.breaks.minutes = n; }), 'minutes') : null),
        'After a show ends: a calm pause screen before the next one can start.'),
      row('Evening wind-down', h('span', { class: 'sctl-in' }, onOff(st.wind.on, (v) => commit((s) => { s.wind.on = v; }, true)), st.wind.on ? num(st.wind.minutesBefore, 5, 180, (n) => commit((s) => { s.wind.minutesBefore = n; }), 'min before') : null),
        st.quiet.on ? 'Softer colours and lower volume just before quiet hours begin.' : 'Needs quiet hours switched on, so it knows when bedtime is.'),
      ...(st.wind.on ? [row('Volume during wind-down', num(st.wind.volume, 10, 100, (n) => commit((s) => { s.wind.volume = n; }), '% at most'))] : [])),

    ...section('What the kids can see — all devices',
      row('Filter long videos and livestreams', onOff(st.marathon.on, (v) => commit((s) => { s.marathon.on = v; }, true)), 'Hides videos with these words in the title, and optionally anything longer than a set time.'),
      ...(st.marathon.on ? [
        row('Words to filter', h('input', { type: 'text', class: 'wide', value: st.marathon.words.join(', '), 'aria-label': 'Words to filter, separated by commas', onchange: (e) => commit((s) => { s.marathon.words = e.target.value.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 40); }) }), 'Separate with commas, e.g. live, 24/7, hours, compilation'),
        row('Longest allowed', num(st.marathon.maxMinutes, 0, 600, (n) => commit((s) => { s.marathon.maxMinutes = n; }), 'minutes (0 = no limit)'), 'Only works for videos whose length is known (after a first play on a device).')] : []),
      row('Review-first channels', onOff(st.review.on, (v) => commit((s) => { s.review.on = v; }, true)), 'Choose which channels need your approval in the Library tab; approve videos in the Curate tab.'),
      row('“Hide this video” button', onOff(st.hideVideo.on, (v) => commit((s) => { s.hideVideo.on = v; }, true)), 'Shown on video pages in parent mode. Videos already hidden stay hidden.'),
      row('Picks on Today', onOff(st.picks.on, (v) => commit((s) => { s.picks.on = v; }, true)), 'Videos you pin appear at the top of Today.'),
      row('Video thumbnails', onOff(st.thumbs.on, (v) => commit((s) => { s.thumbs.on = v; }, true)), 'Show a small picture beside each video. When off, pages are words only and the channel name is shown in colour so it still stands out.'),
      row('Search box', onOff(st.search.on, (v) => commit((s) => { s.search.on = v; }, true)), 'A search at the top that looks through the videos and channels in your library (never all of YouTube).'),
      row('Suggest the next episode', onOff(st.nextEpisode.on, (v) => commit((s) => { s.nextEpisode.on = v; }, true)), 'After a video from a playlist, offer the next one as a button. Never plays by itself.')),

    ...section('This device only',
      row('Keep an activity diary', onOff(d.record !== false, (v) => device((x) => { x.record = v; }, true)), 'Shown in the Activity tab. Stays on this device.'),
      row('Refresh when I come back', onOff(d.refreshOnReturn !== false, (v) => device((x) => { x.refreshOnReturn = v; }, true)), 'Reload the channel list when the page is opened again after a while.'),
      row('TV mode', sel(d.tv, [['auto', 'Automatic'], ['on', 'Always on'], ['off', 'Off']], (v) => device((x) => { x.tv = v; }, true)), 'Bigger focus highlight and remote-control keys, for Google TV. Automatic detects a TV.'),
      row('Light effects', sel(d.lite, [['auto', 'Automatic (on for TV)'], ['on', 'Always on'], ['off', 'Off']], (v) => device((x) => { x.lite = v; }, true)), 'Turns off shadows, paper grain and blur for slower devices.'),
      row('Hide the parent lock in TV mode', onOff(d.hideLockOnTv !== false, (v) => device((x) => { x.hideLockOnTv = v; }, true)), 'So the parent area can only be opened from a phone or laptop.')));
}
const pad = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t); return m ? String(m[1]).padStart(2, '0') + ':' + m[2] : '00:00'; };
