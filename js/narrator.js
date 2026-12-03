import { title as tidyTitle, brief, explain } from './ui.js';

// Reads the title card aloud using the browser's built-in speech (free, nothing is sent anywhere).
// Quality depends on the voices installed on the device (Edge and Chrome on Windows have the most natural ones).

const FEMALE = /\b(aria|jenny|samantha|karen|moira|tessa|fiona|victoria|allison|ava|susan|zira|michelle|sonia|libby|hazel|emma|amy|joanna|salli|kendra|kimberly|ivy|nicole|olivia|natasha|clara|catherine|serena|stephanie|female|jane|kate|mia|ruth|sara|heather|nora|ellen|isla|zoe|lucy|ana|ada|emily|grace|molly|abbi|bella|holly|maisie|sonia|yan)\b/i;
const MALE = /\b(david|mark|daniel|alex|fred|ralph|george|guy|ryan|thomas|oliver|james|richard|rishi|lee|gordon|aaron|arthur|male|eric|roger|steffan|brian|christopher|davis|jason|tony|william|liam|henry|tom|oliver|noah|ethan|connor|alfie|elliot)\b/i;
const NOVELTY = /(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|superstar|trinoids|whisper|wobble|zarvox|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley)/i;

export const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

export function scoreVoice(v) {
  const n = v.name || '', lang = v.lang || '';
  if (!/^en[-_]/i.test(lang) && lang.toLowerCase() !== 'en') return -1000;
  let s = 0;
  if (/natural|neural|online/i.test(n)) s += 40;
  if (FEMALE.test(n)) s += 30;
  if (MALE.test(n) && !/female/i.test(n)) s -= 80;
  if (NOVELTY.test(n)) s -= 200;
  if (/google/i.test(n)) s += 8;
  if (/^en[-_](ca|us|gb|au|ie)$/i.test(lang)) s += 10;
  return s;
}

export function pickVoice(voices, preferredName) {
  if (preferredName) { const p = voices.find((v) => v.name === preferredName); if (p) return p; }
  const ranked = voices.filter((v) => scoreVoice(v) > -500).sort((a, b) => scoreVoice(b) - scoreVoice(a));
  return ranked[0] || null;
}

export function getVoices() {
  return new Promise((resolve) => {
    if (!supported()) return resolve([]);
    const v = speechSynthesis.getVoices();
    if (v && v.length) return resolve(v);
    const t = setTimeout(() => resolve(speechSynthesis.getVoices() || []), 1200);
    try { speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); resolve(speechSynthesis.getVoices() || []); }, { once: true }); } catch {}
  });
}

export async function englishVoices() {
  return (await getVoices()).filter((v) => scoreVoice(v) > -500).sort((a, b) => scoreVoice(b) - scoreVoice(a));
}

// Short chunks keep some browsers from cutting long speech off part-way.
function chunk(text) {
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || [text];
  const out = []; let cur = '';
  for (const s of sentences) {
    if ((cur + s).length > 170 && cur) { out.push(cur.trim()); cur = ''; }
    cur += s;
    while (cur.length > 220) { const i = cur.lastIndexOf(',', 200); const cut = i > 60 ? i + 1 : cur.lastIndexOf(' ', 200); out.push(cur.slice(0, cut).trim()); cur = cur.slice(cut); }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// Returns a handle: {finished, cancel(), done}. `finished` flips to true when the last word has been spoken.
// onWord(i): called with the position (in `text`) of each word as it is spoken, where the browser reports it (for follow-along reading).
export function speak(text, { voiceName = '', rate = 0.9, onWord = null } = {}) {
  const h = { finished: false, cancelled: false, cancel() { h.cancelled = true; h.finished = true; try { speechSynthesis.cancel(); } catch {} } };
  h.done = (async () => {
    if (!supported() || !text) { h.finished = true; return; }
    const voices = await getVoices();
    if (h.cancelled) return;
    const voice = pickVoice(voices, voiceName);
    const parts = chunk(text);
    const starts = []; { let at = 0; for (const p of parts) { const k = text.indexOf(p, at); starts.push(k < 0 ? at : k); at = (k < 0 ? at : k) + p.length; } }
    try { speechSynthesis.cancel(); if (speechSynthesis.resume) speechSynthesis.resume(); } catch {}
    const words = text.split(/\s+/).length;
    const watchdog = Math.min(60, words / (rate * 1.8) + 6) * 1000;   // never wait forever if the browser forgets to say it is done
    await new Promise((resolve) => {
      let i = 0;
      const timer = setTimeout(resolve, watchdog);
      const next = () => {
        if (h.cancelled || i >= parts.length) { clearTimeout(timer); return resolve(); }
        const base = starts[i], u = new SpeechSynthesisUtterance(parts[i++]);
        if (onWord) u.onboundary = (e) => { if (!e.name || e.name === 'word') { try { onWord(base + e.charIndex); } catch {} } };
        if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-US';
        u.rate = rate; u.pitch = 1.05; u.volume = 1;
        u.onend = next; u.onerror = next;
        try { speechSynthesis.speak(u); } catch { next(); }
      };
      next();
    });
    h.finished = true;
  })();
  return h;
}

/* ---------- what is said ---------- */
// The title without a trailing "| Channel" that would only repeat the channel name; "|" becomes a pause.
function spokenTitle(t, channel) {
  const parts = t.split(/\s*\|\s*/).filter(Boolean);
  const last = (parts[parts.length - 1] || '').toLowerCase();
  if (parts.length > 1 && last && channel.toLowerCase().includes(last)) parts.pop();
  return parts.join(', ').replace(/\s+[-–—]\s+/g, ', ').replace(/&/g, 'and');
}

// A brief description, ending at a sentence when one fits, always ending in punctuation.
export function briefDesc(text) {
  const b = brief(explain(text), 240).replace(/…$/, '.');
  return b && !/[.!?]$/.test(b) ? b + '.' : b;
}

// "Hello everyone, you're now watching [title], by [channel]. [description] Please enjoy the show."
// (+ "We'll pick up where you left off." when resuming) + a closing thank-you to Bah-Bah and Mah-Mah
export function buildScript({ title, channel, description, resume }) {
  const nm = tidyTitle(title), ch = tidyTitle(channel || '');
  const by = ch ? ', by ' + ch.replace(/\s+[-–—]\s+/g, ', ') : '';
  const desc = briefDesc(description);
  return `Hello everyone, you're now watching ${spokenTitle(nm, ch)}${by}. ${desc ? desc + ' ' : ''}Please enjoy the show.${resume ? " We'll pick up where you left off." : ''} Lastly, thank you Bah-Bah for making this app, and Mah-Mah for being awesome!`.replace(/\s+/g, ' ');
}

// Said (and shown) when a show ends.
export const END_LINE = 'Well watched. Now everyone go take a break. The TV commands you to!';
