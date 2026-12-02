// Keeps only the part of a video's description that explains what the video is about.
// Drops sponsor messages, product placement, affiliate links, "subscribe / like / follow" asks, social links,
// shop and merch plugs, chapter timestamps, credits and legal lines. Pure text in, text out (no page needed).

const URL_RE = /(https?:\/\/|www\.)\S+|\b[\w-]+\.(com|net|org|tv|co|io|ly|me|gl|ee|be|app|shop|store)\b(\/\S*)?/i;
const PROMO = [
  /\bsubscri(be|bing|ption)\b/i,
  /\b(hit|smash|tap|click|press|ring)\b.{0,20}\b(like|bell|button)\b/i,
  /\b(like|share|comment)\b.{0,25}\b(and|&|,)\b.{0,25}\b(like|share|comment|subscribe)\b/i,
  /\bnotifications?\b/i,
  /\b(follow|find|join|connect with|visit|check out|catch|watch us on)\b.{0,12}\b(us|me|our|my)\b/i,
  /\b(sponsor(ed|s|ship)?|brought to you by|in partnership with|paid (promotion|partnership)|partnered with|affiliate|commission|promo code|coupon|discount|use code|code [A-Z0-9]{3,}|\d+% off|free trial|referral|giveaway)\b/i,
  /#ad\b|#sponsored\b|\badvertisement\b/i,
  /\b(patreon|merch(andise)?|our shop|my shop|the shop|our store|my store|amazon|buy|purchase|pre-?order|order now|available (now )?(on|at|from|in)|download (the|our|my|it)|app store|google play|spotify|apple music|itunes|streaming on|stream (it )?on|listen (on|to)|in stores|on sale|get yours)\b/i,
  /\b(instagram|twitter|facebook|tiktok|snapchat|discord|pinterest|linkedin|threads|twitch|whatsapp|telegram)\b|(^|\s)@\w{2,}/i,
  /\b(business (inquir|enquir)\w*|for (business|licensing|sponsorship|press|booking)\b|contact (us|me)|e-?mail (us|me)|inquiries|enquiries|copyright|all rights reserved|©|credits?\b|music (by|from|provided)|royalty.free|footage (from|by)|produced by|created by|animated by|directed by|filmed by|licensed (to|under))/i,
  /\b(watch more|more (videos|episodes) (from|on|here)|our other channels?|other channels?|new (videos?|episodes?) (every|each|weekly|daily)|every (monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|day))\b/i,
  /\b(learn more|find out more|read more|see more|get started|sign up|click (the )?link|link (in|below)|links? (in|below)|in the description|description below|full (episodes?|playlist) (here|below))\b/i,
];
PROMO.push(
  /\b(patron|support (us|the show|the channel|this channel|it|our work)|want to help|help (us|support)|elsewhere on the internet|looking for .{0,40} elsewhere)\b/i,
  /\b(welcome to (the|our|my) |official (youtube )?channel|more about\b|on all (their|his|her) adventures|scroll down)/i,
  /\bNGSS\b|Next Generation Science Standards|\b[A-Z]{2,4}\d\.[A-Z]\b|\(\d-[A-Z]+\d-\d\)|common core|learning standards?/,
  /^\s*(hosted by|host:|presented by|written by|narrated by|voiced by|starring)\b/i,
);
// Once one of these shows up, what follows is boilerplate (curriculum standards, "about the channel", plugs): stop reading.
const STOP = [
  /^\W*NGSS\b/i, /^\W*[A-Z]{2,4}\d\.[A-Z]\b/, /^\W*(next generation science standards|learning standards)\b/i,
  /^\W*more about\b/i, /\bwelcome to (the|our|my)\b.{0,60}\bchannel\b/i, /\bthis is a commercial channel\b/i,
  /^\W*looking for .{0,60} elsewhere/i,
];
const isPromo = (t) => URL_RE.test(t) || PROMO.some((r) => r.test(t));

export function cleanDescription(text) {
  const lines = String(text == null ? '' : text).replace(/\r/g, '').split('\n');
  const out = [];
  let block = [], plugged = false, afterSep = false;   // a block after a separator line that contains a plug is dropped whole
  const flush = () => { if (!(afterSep && plugged)) out.push(...block); block = []; plugged = false; };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { block.push(''); continue; }
    if (/^[-–—=_*•·~#\s]{3,}$/.test(line)) { flush(); afterSep = true; continue; }          // separator lines
    if (/^\s*(#[\w-]+\s*)+$/.test(line)) continue;                                          // hashtag-only lines
    if (/^[\[(]?\d{1,2}:\d{2}(:\d{2})?[\])]?(\s|$)/.test(line)) continue;                   // chapter timestamps
    // sentence by sentence: keep the ones that aren't plugs
    if (STOP.some((r) => r.test(line))) break;
    const sentences = line.split(/(?<=[.!?…])\s+(?=[A-Z0-9"“'(\[])/);
    const kept = sentences.filter((s) => !isPromo(s));
    if (kept.length < sentences.length) plugged = true;
    const joined = kept.join(' ').trim();
    if (joined) block.push(joined);
  }
  flush();
  // tidy: no stray blank lines; drop short label-like fragments with no sentence in them (e.g. "ABC Kids (Australia)"),
  // unless that is all there is
  const label = (l) => l.split(/\s+/).length <= 6 && !/[.!?]["”')]?$/.test(l);
  const lines2 = out.map((l) => l.trim());
  let paras = lines2.filter((l, i) => l === '' || !label(l));
  const given = lines.filter((l) => l.trim()).length;
  if (!paras.some(Boolean)) paras = given === 1 && !isPromo(lines.find((l) => l.trim())) ? [lines.find((l) => l.trim()).trim()] : [];   // a lone short line is the explanation itself
  return paras.join('\n').replace(/\n{2,}/g, '\n').replace(/^\n+|\n+$/g, '');
}
