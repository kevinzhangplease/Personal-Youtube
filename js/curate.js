// Parent area: the Curate tab (review queue, picks, hidden videos) and the Activity diary.
import { ask } from './dialog.js';
import { $, h, ago, fmtLen, title, brief, explain, thumbFallback, switchBtn } from './ui.js';
import { S, save, saveLocal, settings, needsReview, lengthOf } from './store.js';
import { weekSummary } from './habits.js';

const setSaved = (t, bad) => { const s = $('saved'); if (s) { s.textContent = t; s.style.color = bad ? 'var(--err)' : ''; } };
const doSave = () => save(null, setSaved);
const note = (t) => h('p', { class: 'muted', text: t });
const byNewest = (a, b) => new Date(b.published) - new Date(a.published);

/* ---------- Curate ---------- */
export function renderCurate({ gotoSettings }) {
  const root = $('curateRoot'); root.replaceChildren();
  const st = settings();
  const rerender = () => renderCurate({ gotoSettings });

  // --- to review
  root.append(h('h2', { class: 'first', text: 'To review' }));
  if (!st.review.on) root.append(note('“Review first” is switched off, so every channel shows all of its videos.'), h('button', { class: 'quiet', onclick: gotoSettings }, 'Open settings'));
  const rc = S.cfg.channels.filter((c) => c.mode === 'review');
  if (!rc.length) root.append(note('No channel is set to “Review first” yet. Choose it next to a channel in the Library tab. Then only videos you approve here reach the kids.'));
  for (const c of rc) {
    const pending = (S.feeds[c.id] || []).filter((v) => needsReview({ ...v, ch: c })).sort(byNewest);
    root.append(h('div', { class: 'row2 spread' }, h('strong', { text: title(c.title) + ' — ' + (pending.length ? pending.length + ' waiting' : 'nothing waiting') }),
      pending.length ? h('button', { class: 'quiet good', onclick: async () => { for (const v of pending) S.cfg.approved.push(v.id); await doSave(); rerender(); } }, '✓ Approve all') : null));
    for (const v of pending) {
      root.append(h('div', { class: 'item review' },
        h('img', { class: 'sq', src: thumbFallback(v.id), alt: '' }),
        h('div', { class: 'revbody' },
          h('div', { class: 'name', text: title(v.title) }),
          h('div', { class: 'muted small', text: [fmtLen(lengthOf(v.id)), v.published && ago(v.published)].filter(Boolean).join(' · ') }),
          explain(v.description) ? h('div', { class: 'muted small', text: brief(explain(v.description), 160) }) : null),
        h('button', { class: 'quiet good', onclick: async () => { S.cfg.approved.push(v.id); await doSave(); rerender(); } }, '✓ Approve'),
        h('button', { class: 'quiet danger', onclick: async () => { S.cfg.hidden.push({ videoId: v.id, title: v.title }); await doSave(); rerender(); } }, 'Hide')));
    }
  }

  // --- picks
  root.append(h('h2', { text: 'Picked for Today' }));
  if (!st.picks.on) root.append(note('Picks are switched off in Settings.'));
  if (!S.cfg.picks.length) root.append(note('Nothing pinned. Open any video while parent mode is on and press “Pin to Today”.'));
  for (const p of S.cfg.picks) {
    root.append(h('div', { class: 'item' }, h('img', { class: 'sq', src: thumbFallback(p.videoId), alt: '' }),
      h('div', { class: 'name', text: title(p.title) + (p.channelTitle ? ' — ' + title(p.channelTitle) : '') }),
      h('button', { class: 'quiet danger', onclick: async () => { S.cfg.picks = S.cfg.picks.filter((x) => x.videoId !== p.videoId); await doSave(); rerender(); } }, 'Unpin')));
  }

  // --- watch together
  root.append(h('h2', { text: 'Watch together' }));
  root.append(note('Videos marked here say “Watch this one with a grown-up” on their page. Mark one from any video page while parent mode is on.'));
  for (const x of S.cfg.together || []) {
    root.append(h('div', { class: 'item' }, h('img', { class: 'sq', src: thumbFallback(x.videoId), alt: '' }),
      h('div', { class: 'name', text: title(x.title || x.videoId) + (x.channelTitle ? ' — ' + title(x.channelTitle) : '') }),
      h('button', { class: 'quiet danger', onclick: async () => { S.cfg.together = S.cfg.together.filter((y) => y.videoId !== x.videoId); await doSave(); rerender(); } }, 'Unmark')));
  }

  // --- hidden
  root.append(h('h2', { text: 'Hidden videos' }));
  if (!S.cfg.hidden.length) root.append(note('Nothing hidden. Use “Hide this video” on a video page, or Hide in the review list.'));
  for (const x of S.cfg.hidden) {
    root.append(h('div', { class: 'item' }, h('img', { class: 'sq', src: thumbFallback(x.videoId), alt: '' }),
      h('div', { class: 'name', text: title(x.title || x.videoId) }),
      h('button', { class: 'quiet', onclick: async () => { S.cfg.hidden = S.cfg.hidden.filter((y) => y.videoId !== x.videoId); await doSave(); rerender(); } }, 'Unhide')));
  }
}

/* ---------- Activity (this device) ---------- */
const dayLabel = (d) => {
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const diff = Math.round((t0 - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString('en-CA', { weekday: 'long', day: 'numeric', month: 'long' });
};

export function renderActivity() {
  const root = $('activityRoot'); root.replaceChildren();
  const rec = S.mem.device.record !== false;
  root.append(h('h2', { class: 'first', text: 'What was watched' }),
    h('p', { class: 'muted', text: 'A simple diary of what was watched on this device. It stays on this device and is never sent anywhere.' }),
    h('div', { class: 'row2' },
      switchBtn(rec, (v) => { S.mem.device.record = v; saveLocal(); renderActivity(); }, 'Diary: ' + (rec ? 'On' : 'Off')),
      h('button', { class: 'quiet danger', onclick: async () => { if (await ask({ title: 'Clear the diary?', text: 'This removes everything in the activity diary on this device. It can’t be undone.', buttons: [{ label: 'Cancel', value: false }, { label: 'Clear the diary', value: true, kind: 'primary' }] })) { S.mem.activity = []; saveLocal(); renderActivity(); } } }, 'Clear')));
  // The week at a glance, with two things to ask about
  const wk = weekSummary(S.mem.activity);
  if (wk.shows) {
    root.append(h('div', { class: 'week' },
      h('h2', { text: 'This week' }),
      h('p', { text: wk.shows + (wk.shows === 1 ? ' show' : ' shows') + ', about ' + wk.mins + ' minutes in all.' + (wk.channels.length ? ' Mostly ' + wk.channels.map((c) => title(c.name)).join(', ') + '.' : '') }),
      wk.topics.length ? h('p', { class: 'muted', text: 'Topics: ' + wk.topics.join(' · ') }) : null,
      ...wk.starters.map((t) => h('p', { class: 'starter', text: t }))));
  }
  const weekAgo = Date.now() - 7 * 864e5;
  const list = S.mem.activity.filter((e) => e.at >= weekAgo).slice().reverse();
  if (!list.length) return void root.append(note(rec ? 'Nothing yet. A show appears here once it has played for a minute.' : 'The diary is switched off.'));
  const days = new Map();
  for (const e of list) { const k = new Date(e.at).toDateString(); if (!days.has(k)) days.set(k, []); days.get(k).push(e); }
  for (const [, es] of days) {
    const mins = Math.round(es.reduce((a, e) => a + e.secs, 0) / 60);
    root.append(h('h2', { text: dayLabel(new Date(es[0].at)) + ' — ' + es.length + (es.length === 1 ? ' show' : ' shows') + ', about ' + mins + ' min' }));
    for (const e of es) {
      root.append(h('div', { class: 'item' },
        h('span', { class: 'muted time', text: new Date(e.at).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }) }),
        h('div', { class: 'name', text: title(e.title) + (e.channel ? ' — ' + title(e.channel) : '') }),
        h('span', { class: 'muted', text: Math.max(1, Math.round(e.secs / 60)) + ' min' })));
    }
  }
}
