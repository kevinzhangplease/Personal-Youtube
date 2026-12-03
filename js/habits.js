// Habits: reading, imagination and pauses. Pure functions (no page, no network) so they can be tested on their own.

/* ---------- what a video is about, in a few plain words ---------- */
const STOP = new Set(('a an the and or of to in on at for with by from is are be it its this that these those my your our their his her we you i me us ' +
  'how why what when where who which do does did can will just about into up out new full official video videos episode episodes ep part season ' +
  'kids kid children child song songs nursery rhymes rhyme cartoon cartoons compilation clip clips learn learning educational fun funny ' +
  'read aloud readaloud story stories storytime time book books explained explainer minute minutes hour hours live trailer ' +
  'vs vol volume chapter shorts short show tv hd 4k amp sing singalong sing-along dance lyrics').split(' '));

// "Poetry explained (Inside Out & Back Again by Thanhhà Lại): Crash Course Kids Literature #5" -> "Inside Out & Back Again"
// "My Scared Monster | Halloween Read-Aloud for Kids | Khan Academy Kids" -> "My Scared Monster"
export function topicOf(title, channel = '') {
  let t = String(title || '').replace(/#\w+/g, ' ').replace(/\[[^\]]*\]/g, ' ').replace(/[\u{1F000}-\u{1FFFF}☀-➿]/gu, ' ');
  const inner = /\(([^)]{6,60})\)/.exec(t);                    // a book or subject named in brackets is usually the real topic
  const ch = String(channel || '').toLowerCase();
  const parts = t.replace(/\([^)]*\)/g, ' ').split(/\s*[|:–—]\s*|\s+-\s+/).map((s) => s.trim()).filter(Boolean)
    .filter((s) => !ch || !ch.includes(s.toLowerCase()));
  const cands = [...(inner ? [inner[1].replace(/\s+by\s+.*$/i, '')] : []), ...parts];
  for (const c of cands) {
    const isStop = (w) => STOP.has(w.toLowerCase().replace(/[^a-z']/gi, ''));
    let words = c.split(/\s+/).filter((w) => /[a-z&]/i.test(w));
    while (words.length && isStop(words[0])) words.shift();                 // trim filler words at either end
    while (words.length && isStop(words[words.length - 1])) words.pop();
    const meaningful = words.filter((w) => !isStop(w));
    if (meaningful.length) return (words.length <= 6 ? words : meaningful.slice(0, 4)).join(' ').replace(/[!?.,;]+$/, '').trim();
  }
  return '';
}

// North Vancouver District Public Library catalogue search (nothing about the family is sent; only the topic words).
export const bookUrl = (topic) => 'https://nvdplib.ca.iiivega.com/search?query=' + encodeURIComponent(topic) + '&searchType=everything&pageSize=10';

/* ---------- starter questions and break ideas, by kind of category ---------- */
export function kindOf(name) {
  const n = String(name || '').toLowerCase();
  if (/stor|book|read|liter|tale|poem|poet/.test(n)) return 'stories';
  if (/scien|nature|animal|space|experiment|how|engineer|tech|stem|dino|planet/.test(n)) return 'science';
  if (/music|song|sing|danc|rhyme/.test(n)) return 'music';
  if (/art|draw|craft|make|build|lego|paint/.test(n)) return 'art';
  if (/math|number|count|shape|abc|letter|phonic|spell|word/.test(n)) return 'words';
  return 'general';
}

export const STARTER_PROMPTS = {
  stories: ['What do you think happens next?', 'Who was your favourite character, and why?', 'How would you change the ending?', 'Draw your favourite part.', 'Tell the story to someone else in your own words.'],
  science: ['What surprised you most?', 'What question would you ask a scientist about this?', 'Where could you find this in real life?', 'Draw what you learned.', 'How could you test it at home?'],
  music: ['Can you hum the tune without the video?', 'Make up a new verse.', 'What instruments did you hear?', 'How did the music make you feel?', 'Clap the rhythm you remember.'],
  art: ['What would you make with the same idea?', 'What colours would you choose?', 'Draw your own version.', 'What could you build with things around the house?', 'Show someone how it was made.'],
  words: ['Find three things in the room that start with the same sound.', 'Can you count something near you?', 'Write or draw one word you learned.', 'Teach it to a grown-up.', 'Make up a game with what you learned.'],
  general: ['What was the best part?', 'What do you wonder about now?', 'Draw something from the show.', 'Tell someone one thing you learned.', 'If you were in the show, what would you do?'],
};
export const STARTER_ACTIVITIES = {
  stories: ['Act out a part of the story.', 'Find a book on the shelf and look at the pictures.', 'Make up a story with your toys.'],
  science: ['Try it at home with a grown-up.', 'Look out the window and spot three living things.', 'Collect something small to look at closely.'],
  music: ['Dance it out!', 'Make a drum from a box or a pot.', 'Sing it together without the screen.'],
  art: ['Get paper and draw it.', 'Build it with blocks.', 'Make something with what is in the recycling.'],
  words: ['Find letters around the house.', 'Count your steps to the kitchen.', 'Play I-spy.'],
  general: ['Stretch up high, then touch your toes.', 'Get a glass of water.', 'Look out the window and name what you see.'],
};

const hash = (s) => { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };
// The list to use for a category: the parent's own lines if they wrote some, otherwise the starter set for its kind.
export const listFor = (custom, catId, catName, starters) => {
  const own = custom && Array.isArray(custom[catId]) ? custom[catId].filter(Boolean) : [];
  return own.length ? own : starters[kindOf(catName)];
};
// Pick one, steadily for the same video (so it does not change on every look) but different across videos.
export const pickFor = (list, key) => (list && list.length ? list[hash(key) % list.length] : '');

/* ---------- theme days ---------- */
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dayName = (i) => DAY_NAMES[i];
// Which category leads today: the parent's choice for this weekday, or a steady rotation through the categories.
export function themeFor(date, categories, days) {
  const cats = (categories || []).filter(Boolean);
  if (!cats.length) return null;
  const wd = date.getDay(), chosen = days && days[wd];
  if (chosen === 'none') return null;
  if (chosen && cats.some((c) => c.id === chosen)) return cats.find((c) => c.id === chosen);
  const week = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5 + 4) / 7);   // weeks since 1970 (Sunday start)
  return cats[(week * 7 + wd) % cats.length];
}

/* ---------- time left, as a share of a circle ---------- */
// Returns 0..1 of the time still left, or null when there is no limit coming up.
export function timeShare({ limitMins, usedSecs, minsToQuiet }) {
  const fromLimit = limitMins > 0 ? Math.max(0, 1 - usedSecs / (limitMins * 60)) : null;
  const fromQuiet = isFinite(minsToQuiet) && minsToQuiet <= 60 ? Math.max(0, minsToQuiet / 60) : null;
  if (fromLimit == null) return fromQuiet;
  if (fromQuiet == null) return fromLimit;
  return Math.min(fromLimit, fromQuiet);
}

/* ---------- the week, for parents ---------- */
export function weekSummary(activity, now = Date.now()) {
  const list = (activity || []).filter((e) => e && e.at >= now - 7 * 864e5 && e.at <= now);
  const mins = Math.round(list.reduce((a, e) => a + (e.secs || 0), 0) / 60);
  const byCh = new Map();
  for (const e of list) if (e.channel) byCh.set(e.channel, (byCh.get(e.channel) || 0) + 1);
  const channels = [...byCh.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, n]) => ({ name, n }));
  const seen = new Set(), topics = [];
  for (const e of list.slice().reverse()) {
    const t = topicOf(e.title, e.channel); const k = t.toLowerCase();
    if (t && !seen.has(k)) { seen.add(k); topics.push(t); }
  }
  const starters = topics.slice(0, 2).map((t) => 'Ask about “' + t + '”: what was it about, and what was the best part?');
  return { shows: list.length, mins, channels, topics: topics.slice(0, 6), starters };
}
