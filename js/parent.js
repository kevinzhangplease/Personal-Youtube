// Parent area: PIN, adding channels, categories, bookmarks, limits.
import { $, h, thumbFallback, title, blurb, explain, switchBtn, avatarImg } from './ui.js';
import { S, api, save, loadFeeds, saveLocal, freshUsage } from './store.js';
import { speak, supported, englishVoices, pickVoice } from './narrator.js';
import { renderCurate, renderActivity } from './curate.js';
import { renderSettingsExtra } from './settings-ui.js';
import { ask, toast } from './dialog.js';

let pinThen = null, pinMode = 'verify', idleTimer = 0;
const cb = { changed: () => {}, locked: () => {}, theme: () => {} };
export const setParentHooks = (o) => Object.assign(cb, o);

const setSaved = (t, bad) => { const s = $('saved'); s.textContent = t; s.style.color = bad ? 'var(--err)' : ''; };
const doSave = (extra) => save(extra, setSaved);

/* ---------- PIN ---------- */
export function askPin(then) {
  if (!S.cfg.pinRequired) { if (!S.pin) { S.pin = '-'; armIdle(); cb.changed(); } return then(); }  // PIN switched off
  if (S.pin) return then();
  pinThen = then; pinMode = S.cfg.hasPin ? 'verify' : 'setup';
  $('pinTitle').textContent = pinMode === 'setup' ? 'Create a parent PIN' : 'Parent PIN';
  $('pinHelp').textContent = pinMode === 'setup' ? 'Choose 4–8 digits. You will need it to add channels or change settings.' : '';
  $('pin1').value = ''; $('pin2').value = ''; $('pin2').hidden = pinMode !== 'setup'; $('pinErr').textContent = '';
  $('keypad').hidden = !(document.documentElement.dataset.tv === '1' || matchMedia('(pointer: coarse)').matches);
  $('pinDlg').hidden = false; $('pin1').focus();
}
function shake() { const f = $('pinForm'); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); setTimeout(() => f.classList.remove('shake'), 600); }
export function lockParent() { S.pin = ''; $('parent').hidden = true; clearTimeout(idleTimer); cb.locked(); }
function armIdle() { clearTimeout(idleTimer); if (S.pin) idleTimer = setTimeout(lockParent, 10 * 60 * 1000); }

/* ---------- the panel ---------- */
export function openManage() {
  $('parent').hidden = false; $('addResult').replaceChildren(); $('addQ').value = '';
  $('limit').value = S.cfg.dailyMinutes || 0;
  $('pinSection').hidden = !S.cfg.pinRequired;
  showPane('library');
  renderManage();
}

async function renderNarration() {
  const n = S.mem.narration;
  $('narrOn').setAttribute('aria-checked', String(n.on)); $('narrOn').querySelector('.lbl').textContent = 'Narration: ' + (n.on ? 'On' : 'Off');
  document.querySelectorAll('#narrRate button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.rate === n.rate)));
  const note = $('narrNote');
  if (!supported()) { note.hidden = false; note.textContent = "This browser can't read aloud, so the title card will stay silent."; return; }
  const vs = await englishVoices(), sel = $('narrVoice'); sel.replaceChildren();
  const best = pickVoice(vs, '');
  const auto = document.createElement('option'); auto.value = ''; auto.textContent = 'Automatic' + (best ? ' (' + best.name + ')' : ''); sel.append(auto);
  for (const v of vs) { const o = document.createElement('option'); o.value = v.name; o.textContent = v.name + ' — ' + v.lang; sel.append(o); }
  sel.value = n.voice && vs.some((v) => v.name === n.voice) ? n.voice : '';
  note.hidden = vs.length > 0; if (!vs.length) note.textContent = 'No English voices were found on this device, so the default voice will be used.';
}
let sample = null;

const PANES = ['library', 'curate', 'activity', 'settings'];
function showPane(name) {
  for (const k of PANES) $('pane' + k[0].toUpperCase() + k.slice(1)).hidden = k !== name;
  if (name === 'settings') { renderNarration(); renderSettingsExtra(); }
  if (name === 'curate') renderCurate({ gotoSettings: () => showPane('settings') });
  if (name === 'activity') renderActivity();
  document.querySelectorAll('.ptabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.pane === name)));
}

function renderManage() {
  const cfg = S.cfg;
  const list = $('chList'); list.replaceChildren();
  if (!cfg.channels.length) list.append(h('p', { class: 'muted' }, 'No channels yet — paste a link above.'));
  const catSelect = (c) => {
    const sel = h('select', { 'aria-label': 'Category' }, h('option', { value: '' }, '(no category)'), ...cfg.categories.map((k) => h('option', { value: k.id }, k.name)));
    sel.value = cfg.categories.some((k) => k.id === c.categoryId) ? c.categoryId : '';
    sel.addEventListener('change', () => { c.categoryId = sel.value; doSave().then(renderManage); });
    return sel;
  };
  const modeSelect = (c) => {
    const sel = h('select', { 'aria-label': 'Review mode', title: 'Review first: only videos you approve reach the kids' }, h('option', { value: 'auto' }, 'Automatic'), h('option', { value: 'review' }, 'Review first'));
    sel.value = c.mode === 'review' ? 'review' : 'auto';
    sel.addEventListener('change', async () => {
      c.mode = sel.value;
      if (c.mode === 'review' && await ask({ title: 'Approve what is there now?', text: 'Approve the videos already on ' + title(c.title) + ', so only new ones wait for you? Or review every video, old and new?',
        buttons: [{ label: 'Approve what is there now', value: true, kind: 'primary' }, { label: 'Review every video', value: false }] })) {
        for (const v of S.feeds[c.id] || []) if (!S.cfg.approved.includes(v.id)) S.cfg.approved.push(v.id);
      }
      await doSave(); renderManage();
    });
    return sel;
  };
  for (const c of cfg.channels) {
    list.append(h('div', { class: 'item' },
      avatarImg(c.avatar, c.title, 'pav'),
      h('div', { class: 'name', text: title(c.title) }), catSelect(c), modeSelect(c),
      h('span', { title: 'Story channel: its videos get a “Just listen” button (sound only, the picture stays still)' }, switchBtn(!!c.story, (v) => { c.story = v; doSave().then(renderManage); }, 'Story')),
      h('button', { class: 'quiet danger', 'aria-label': 'Remove ' + title(c.title), onclick: () => removeChannel(c) }, 'Remove')));
  }
  const cl = $('catList'); cl.replaceChildren();
  cfg.categories.forEach((c, i) => {
    const inp = h('input', { type: 'text', value: c.name, maxlength: '40', 'aria-label': 'Category name' });
    inp.addEventListener('change', () => { c.name = inp.value.trim() || c.name; inp.value = c.name; doSave(); });
    const mv = (d) => () => { const j = i + d; if (j < 0 || j >= cfg.categories.length) return; [cfg.categories[i], cfg.categories[j]] = [cfg.categories[j], cfg.categories[i]]; doSave().then(renderManage); };
    cl.append(h('div', { class: 'item' }, inp,
      h('button', { class: 'quiet', title: 'Move up', onclick: mv(-1) }, '↑'), h('button', { class: 'quiet', title: 'Move down', onclick: mv(1) }, '↓'),
      h('button', { class: 'quiet danger', 'aria-label': 'Delete category ' + c.name, onclick: () => deleteCategory(c) }, 'Delete')));
  });
  if (!cfg.categories.length) cl.append(h('p', { class: 'muted' }, 'No categories yet (for example: Stories, Science, Music).'));
  const fl = $('favList'); fl.replaceChildren();
  if (!cfg.favourites.length) fl.append(h('p', { class: 'muted' }, 'None. Paste a video link above, or press Bookmark on a video page while parent mode is on.'));
  for (const f of cfg.favourites.slice().reverse()) {
    fl.append(h('div', { class: 'item' }, h('img', { class: 'sq', src: thumbFallback(f.videoId), alt: '' }), h('div', { class: 'name', text: title(f.title) + (f.channelTitle ? ' — ' + title(f.channelTitle) : '') }),
      h('button', { class: 'quiet danger', onclick: () => { cfg.favourites = cfg.favourites.filter((x) => x.videoId !== f.videoId); doSave().then(renderManage); } }, 'Remove')));
  }
  const used = Math.round(S.mem.usage.secs / 60);
  $('usage').textContent = 'Watched today on this device: ' + used + ' min' + (S.mem.usage.extraMins ? ' (+' + S.mem.usage.extraMins + ' min bonus granted)' : '') + '.';
}

// Removing is immediate and saved; a note with Undo puts it back exactly where it was.
function removeChannel(c) {
  const cfg = S.cfg, at = cfg.channels.indexOf(c); if (at < 0) return;
  const feed = S.feeds[c.id];
  cfg.channels.splice(at, 1); delete S.feeds[c.id]; doSave().then(renderManage);
  toast('Removed ' + title(c.title) + '.', { undo: () => {
    if (cfg.channels.some((x) => x.id === c.id)) return;
    cfg.channels.splice(Math.min(at, cfg.channels.length), 0, c); if (feed) S.feeds[c.id] = feed;
    doSave().then(renderManage); setSaved('Put back ' + title(c.title) + ' ✓');
  } });
}
function deleteCategory(c) {
  const cfg = S.cfg, at = cfg.categories.indexOf(c); if (at < 0) return;
  const members = cfg.channels.filter((x) => x.categoryId === c.id);
  cfg.categories.splice(at, 1); members.forEach((x) => { x.categoryId = ''; }); doSave().then(renderManage);
  toast('Deleted the category “' + c.name + '”. Its channels are still here, without a category.', { undo: () => {
    if (cfg.categories.some((x) => x.id === c.id)) return;
    cfg.categories.splice(Math.min(at, cfg.categories.length), 0, c); members.forEach((x) => { if (!x.categoryId) x.categoryId = c.id; });
    doSave().then(renderManage); setSaved('Put back “' + c.name + '” ✓');
  } });
}

export function initParent() {
  // On-screen number pad: works with a TV remote or a touch screen.
  const kp = $('keypad'); let lastInput = $('pin1');
  for (const id of ['pin1', 'pin2']) $(id).addEventListener('focus', () => { lastInput = $(id); });
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'C']) {
    kp.append(h('button', { type: 'button', class: 'key', 'aria-label': k === '⌫' ? 'Delete' : k === 'C' ? 'Clear' : k, onclick: () => {
      const inp = lastInput && !lastInput.hidden ? lastInput : $('pin1');
      if (k === 'C') { inp.value = ''; return; }
      if (k === '⌫') inp.value = inp.value.slice(0, -1); else if (inp.value.length < 8) inp.value += k;
    } }, k));
  }
  $('pinCancel').addEventListener('click', () => { $('pinDlg').hidden = true; pinThen = null; });
  $('pinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const p1 = $('pin1').value, err = $('pinErr'); err.textContent = '';
    try {
      if (pinMode === 'setup') {
        if (!/^\d{4,8}$/.test(p1)) { shake(); return void (err.textContent = 'Use 4 to 8 digits.'); }
        if (p1 !== $('pin2').value) { shake(); return void (err.textContent = "The PINs don't match."); }
        await api('/api/config?action=setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: p1 }) });
        S.cfg.hasPin = true;
      } else {
        await api('/api/config?action=verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: p1 }) });
      }
      S.pin = p1; $('pinDlg').hidden = true; armIdle(); cb.changed();
      const f = pinThen; pinThen = null; if (f) f();
    } catch (ex) { err.textContent = ex.status === 401 ? 'Wrong PIN. Try again.' : ex.message; $('pin1').select(); shake(); }
  });
  ['mousemove', 'keydown', 'click', 'touchstart'].forEach((ev) => document.addEventListener(ev, () => { if (S.pin) armIdle(); }, { passive: true }));

  // Looks up what was typed (a link, @handle, channel id) and shows the result with its Add button.
  const lookup = async (q) => {
    const out = $('addResult'); if (!q) return;
    closeSuggest();
    const cfg = S.cfg;
    out.replaceChildren(h('p', { class: 'muted' }, 'Looking up…'));
    try {
      const r = await api('/api/resolve?q=' + encodeURIComponent(q));
      if (r.kind === 'video') {
        out.replaceChildren(h('div', { class: 'result' },
          h('div', { class: 'item' }, h('img', { class: 'sq', src: thumbFallback(r.videoId), alt: '' }), h('div', { class: 'name', text: title(r.title) + ' — ' + title(r.channelTitle) })),
          h('button', { class: 'btn', onclick: async () => {
            if (!cfg.favourites.some((f) => f.videoId === r.videoId)) cfg.favourites.push({ videoId: r.videoId, title: r.title, channelTitle: r.channelTitle });
            await doSave(); out.replaceChildren(h('p', {}, '★ Bookmarked.')); $('addQ').value = ''; renderManage();
          } }, '★ Bookmark this video')));
        return;
      }
      if (cfg.channels.some((c) => c.id === r.channelId)) { out.replaceChildren(h('p', {}, title(r.title) + ' is already added.')); return; }
      const sel = h('select', { 'aria-label': 'Category' }, h('option', { value: '' }, '(no category)'), ...cfg.categories.map((k) => h('option', { value: k.id }, k.name)), h('option', { value: '__new' }, '+ New category…'));
      if (cfg.categories.length) sel.value = cfg.categories[0].id;
      out.replaceChildren(h('div', { class: 'result' },
        h('div', { class: 'item' }, avatarImg(r.avatar, r.title, 'pav'), h('div', { class: 'name', text: title(r.title) })),
        explain(r.description) ? h('p', { class: 'muted', text: explain(r.description) }) : null,
        h('div', { class: 'row2' }, h('span', {}, 'Category:'), sel,
          h('button', { class: 'btn', onclick: async () => {
            let catId = sel.value;
            if (catId === '__new') {
              const r2 = await ask({ title: 'New category', input: { placeholder: 'For example: Stories, Science, Music', maxlength: 40 }, buttons: [{ label: 'Cancel', value: null }, { label: 'Add category', value: 'ok', kind: 'primary', submit: true }] });
              const name = r2 && r2.text; if (!name) return;
              catId = 'c' + Math.random().toString(36).slice(2, 8); cfg.categories.push({ id: catId, name });
            }
            cfg.channels.push({ id: r.channelId, title: r.title, avatar: r.avatar, description: r.description || '', categoryId: catId, checkedAt: Date.now() });
            await doSave();
            try { const j = await api('/api/feed?ids=' + r.channelId); Object.assign(S.feeds, j.feeds); } catch {}
            out.replaceChildren(h('p', {}, '✓ Added ' + title(r.title) + '.')); $('addQ').value = ''; renderManage();
          } }, 'Add channel'))));
    } catch (ex) { out.replaceChildren(h('p', { class: 'err', text: ex.message })); }
  };

  // As you type a name, channels that match are suggested (YouTube's own search, which forgives misspellings).
  let sugTimer = 0, sugSeq = 0, sugItems = [], sugAt = -1;
  const sug = $('addSuggest');
  const closeSuggest = () => { clearTimeout(sugTimer); ++sugSeq; sug.hidden = true; sug.replaceChildren(); sugItems = []; sugAt = -1; $('addQ').setAttribute('aria-expanded', 'false'); };
  const pick = (c) => { $('addQ').value = c.channelId; lookup(c.channelId); };
  const mark = (i) => { sugAt = i; [...sug.children].forEach((el, k) => el.setAttribute('aria-selected', k === i ? 'true' : 'false')); };
  function drawSuggest(list) {
    sugItems = list; sugAt = -1;
    const already = new Set(S.cfg.channels.map((c) => c.id));
    sug.replaceChildren(...list.map((c) => h('button', { type: 'button', class: 'sugitem', role: 'option', 'aria-selected': 'false', onclick: () => pick(c) },
      avatarImg(c.avatar, c.title, 'sugav'),
      h('span', { class: 'sugtext' }, h('strong', { text: c.title }), h('small', { text: [c.handle, c.subscribers && c.subscribers + ' subscribers', already.has(c.channelId) && 'already added'].filter(Boolean).join(' · ') }), c.description ? h('small', { class: 'sugdesc', text: c.description }) : null))));
    sug.hidden = !list.length; $('addQ').setAttribute('aria-expanded', list.length ? 'true' : 'false');
  }
  $('addQ').addEventListener('input', () => {
    const q = $('addQ').value.trim(); clearTimeout(sugTimer);
    if (q.length < 2 || /^@|^https?:|youtu|^UC[\w-]{22}$|\//i.test(q)) { closeSuggest(); return; }      // links and handles are looked up directly
    const seq = ++sugSeq;
    sugTimer = setTimeout(async () => {
      try { const j = await api('/api/suggest?q=' + encodeURIComponent(q)); if (seq === sugSeq) drawSuggest(j.results || []); } catch { if (seq === sugSeq) closeSuggest(); }
    }, 350);
  });
  $('addQ').addEventListener('keydown', (e) => {
    if (sug.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark((sugAt + (e.key === 'ArrowDown' ? 1 : -1) + sugItems.length) % sugItems.length); }
    else if (e.key === 'Enter' && sugAt >= 0) { e.preventDefault(); pick(sugItems[sugAt]); }
    else if (e.key === 'Escape') { e.stopPropagation(); closeSuggest(); }
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('#addForm, #addSuggest')) closeSuggest(); });

  $('addForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('addQ').value.trim();
    // a plain name (not a link): look at the best suggestion rather than failing
    if (q && !/^@|^https?:|youtu|^UC[\w-]{22}$|\//i.test(q)) {
      if (sugItems.length) return void pick(sugItems[0]);
      try { const j = await api('/api/suggest?q=' + encodeURIComponent(q)); if (j.results && j.results.length) return void pick(j.results[0]); } catch {}
    }
    lookup(q);
  });
  $('refreshInfo').addEventListener('click', async () => {
    setSaved('Refreshing…');
    for (const c of S.cfg.channels) {
      try { const r = await api('/api/resolve?q=' + c.id); if (r.channelId === c.id) { c.description = r.description || c.description || ''; if (r.avatar) c.avatar = r.avatar; c.checkedAt = Date.now(); } } catch {}
    }
    await doSave(); renderManage();
  });
  $('catForm').addEventListener('submit', (e) => {
    e.preventDefault(); const n = $('catName').value.trim(); if (!n) return;
    S.cfg.categories.push({ id: 'c' + Math.random().toString(36).slice(2, 8), name: n }); $('catName').value = ''; doSave().then(renderManage);
  });
  $('narrOn').addEventListener('click', () => { S.mem.narration.on = !S.mem.narration.on; saveLocal(); renderNarration(); });
  $('narrVoice').addEventListener('change', (e) => { S.mem.narration.voice = e.target.value; saveLocal(); });
  document.querySelectorAll('#narrRate button').forEach((b) => b.addEventListener('click', () => { S.mem.narration.rate = +b.dataset.rate; saveLocal(); renderNarration(); }));
  $('narrTest').addEventListener('click', () => { if (sample) sample.cancel(); sample = speak("Hello! You're now watching a story about a friendly little dog, by your favourite channel. I hope you enjoy it.", { voiceName: S.mem.narration.voice, rate: S.mem.narration.rate }); });
  $('limit').addEventListener('change', () => { S.cfg.dailyMinutes = Math.max(0, Math.round(+$('limit').value || 0)); doSave(); });
  $('resetToday').addEventListener('click', () => { S.mem.usage = freshUsage(); saveLocal(); renderManage(); });
  document.querySelectorAll('.ptabs button').forEach((b) => b.addEventListener('click', () => showPane(b.dataset.pane)));
  $('newPinForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const n = $('newPin').value;
    if (!/^\d{4,8}$/.test(n)) return setSaved('New PIN must be 4–8 digits.', true);
    await doSave({ newPin: n }); S.pin = n; $('newPin').value = ''; setSaved('PIN changed ✓');
  });
  $('pDone').addEventListener('click', async () => { $('parent').hidden = true; await loadFeeds(); cb.changed(); });
  $('pLock').addEventListener('click', lockParent);
}
