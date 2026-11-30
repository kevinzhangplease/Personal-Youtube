// Twenty small animated picture-book scenes of little kids (walking, climbing trees, swinging, sandcastles…).
// Plain SVG + CSS animation (see "break scenes" in styles.css). Three to five are picked at random for each break.

const SKIN = ['#F2C9A5', '#E0A878', '#B97E52', '#7E5033'];
const SHIRT = ['#D97757', '#8DAA7B', '#E3B45B', '#7BA3C6', '#E7A5A5', '#9C8FC7'];
const PANTS = ['#54607A', '#6B5B4B', '#4E6B6B', '#7A5A6B'];
const HAIR = ['#3B2A20', '#7A4B2E', '#C9983B', '#1F1A17'];

/* ---------- a little kid (hip at 0,0; feet at y≈27) ---------- */
function kid({ skin = 0, shirt = 0, pants = 0, hair = 0, pose = 'walk', d = 1, delay = 0 } = {}) {
  const S = SKIN[skin % 4], T = SHIRT[shirt % 6], P = PANTS[pants % 4], H = HAIR[hair % 4];
  const limb = (x, y, cls, len, col, w, sleeve) => `<g transform="translate(${x},${y})"><g class="${cls}"><line x1="0" y1="0" x2="0" y2="${len}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`
    + (sleeve ? `<line x1="0" y1="0" x2="0" y2="7" stroke="${sleeve}" stroke-width="${w + 1.8}" stroke-linecap="round"/>` : '')
    + (cls[0] === 'l' ? `<ellipse cx="2.2" cy="${len + 1.5}" rx="5.5" ry="3" fill="#4A3B33"/>` : '') + '</g></g>';
  return `<g class="kid pose-${pose}" style="--d:${d}s;--dl:${delay}s">`
    + limb(-4, 0, 'lL', 25, P, 7.5) + limb(4, 0, 'lR', 25, P, 7.5) + limb(-9, -24, 'aL', 21, S, 5.5, T)
    + `<rect x="-9.5" y="-29" width="19" height="31" rx="8" fill="${T}"/>`
    + limb(9, -24, 'aR', 21, S, 5.5, T)
    + `<circle cx="0" cy="-41" r="11" fill="${S}"/><path d="M-11.4 -42 A11.4 11.4 0 0 1 11.4 -42 Q0 -49 -11.4 -42Z" fill="${H}"/>`
    + `<circle cx="-4" cy="-39.5" r="1.3" fill="#2D2420"/><circle cx="4" cy="-39.5" r="1.3" fill="#2D2420"/><path d="M-3.5 -35 q3.5 3 7 0" stroke="#2D2420" fill="none" stroke-width="1.2" stroke-linecap="round"/></g>`;
}
// Put something at x,y (feet on y when s*27 is added), scaled, optionally mirrored.
const at = (x, gy, s, inner, mirror = false) => `<g transform="translate(${x},${gy - 27 * s}) scale(${mirror ? -s : s},${s})">${inner}</g>`;
const style = (o) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';');
const mv = (cls, vars, inner) => `<g class="${cls}" style="${style(vars)}">${inner}</g>`;

/* ---------- scenery ---------- */
const sky = (extra = '') => `<rect class="sc-sky" width="400" height="240"/><circle class="sc-sun" cx="338" cy="44" r="19"/>${cloud(70, 44, 1, 38)}${cloud(230, 30, 0.8, 52)}<path class="sc-far" d="M0 150 Q70 112 150 140 T300 128 T400 140 V240H0Z"/><rect class="sc-ground" y="168" width="400" height="72"/>${extra}`;
const cloud = (x, y, s, dur) => `<g transform="translate(${x},${y}) scale(${s})"><g class="sc-cloud" style="--t:${dur}s"><ellipse cx="0" cy="0" rx="24" ry="9"/><ellipse cx="-13" cy="-6" rx="13" ry="9"/><ellipse cx="9" cy="-9" rx="15" ry="11"/></g></g>`;
const tree = (x, gy, s = 1, apples = false) => `<g transform="translate(${x},${gy}) scale(${s})"><rect class="sc-trunk" x="-8" y="-78" width="16" height="78" rx="6"/><circle class="sc-leaf" cx="0" cy="-98" r="38"/><circle class="sc-leaf" cx="-30" cy="-76" r="26"/><circle class="sc-leaf" cx="31" cy="-78" r="27"/>`
  + (apples ? '<circle cx="-22" cy="-92" r="5" fill="#C8553D"/><circle cx="10" cy="-112" r="5" fill="#C8553D"/><circle cx="30" cy="-84" r="5" fill="#C8553D"/><circle cx="-4" cy="-80" r="5" fill="#C8553D"/>' : '') + '</g>';
const flower = (x, y, c, s = 1) => `<g transform="translate(${x},${y}) scale(${s})"><line x1="0" y1="0" x2="0" y2="-14" stroke="#6E9468" stroke-width="2"/><circle cx="0" cy="-17" r="5" fill="${c}"/><circle cx="0" cy="-17" r="2" fill="#F4D58D"/></g>`;
const path = (d) => `<path class="sc-path" d="${d}"/>`;

const SCENES = [];
const add = (id, title, svg) => SCENES.push({ id, title, svg });

add('walk', 'Walking together', () => sky(path('M0 190 H400 V215 H0Z') + tree(40, 176, 0.8))
  + mv('mv-x', { '--dx': '520px', '--t': '16s', 'animation-delay': '-5s' }, at(-70, 200, 1.05, kid({ shirt: 0, pose: 'walk', d: 1.1 })) + at(-125, 200, 0.85, kid({ skin: 2, shirt: 3, pants: 1, hair: 3, pose: 'walk', d: 1.1, delay: -0.3 }))));

add('climb', 'Climbing the big tree', () => sky(tree(200, 190, 1.35) + flower(60, 200, '#E7A5A5') + flower(330, 204, '#F4D58D'))
  + mv('mv-y', { '--dy': '-82px', '--t': '7s' }, at(196, 196, 0.95, kid({ shirt: 2, pants: 2, hair: 1, pose: 'climb', d: 1.2 })))
  + `<g class="sc-bird" style="--t:11s"><path d="M0 0 q6 -7 12 0 q6 -7 12 0" stroke="#5B5348" stroke-width="2" fill="none" stroke-linecap="round"/></g>`);

add('swing', 'On the swing', () => sky(`<rect class="sc-trunk" x="120" y="62" width="160" height="7" rx="3"/><line class="sc-trunk" x1="126" y1="64" x2="104" y2="176" stroke-width="7" stroke-linecap="round"/><line class="sc-trunk" x1="274" y1="64" x2="296" y2="176" stroke-width="7" stroke-linecap="round"/>`)
  + `<g transform="translate(200,66)"><g class="sc-swing" style="--t:2.6s"><line x1="-18" y1="0" x2="-18" y2="84" stroke="#7A6A58" stroke-width="2"/><line x1="18" y1="0" x2="18" y2="84" stroke="#7A6A58" stroke-width="2"/><rect x="-24" y="84" width="48" height="6" rx="3" fill="#C99A5B"/>`
  + `<g transform="translate(0,62) scale(.9)">${kid({ shirt: 4, hair: 2, pose: 'swinger', d: 1.3 })}</g></g></g>`);

add('slide', 'Down the slide', () => sky(`<rect class="sc-trunk" x="104" y="96" width="8" height="76" rx="3"/><rect class="sc-trunk" x="124" y="96" width="8" height="76" rx="3"/>${[0, 1, 2, 3].map((i) => `<rect x="104" y="${112 + i * 15}" width="28" height="4" rx="2" fill="#B58B5E"/>`).join('')}<path d="M126 92 L262 156 L270 148 L134 84Z" fill="#7BA3C6"/><path d="M134 84 L126 92 L118 92 L118 84Z" fill="#6A92B4"/>`)
  + mv('slide-kid', { '--t': '5s' }, at(150, 116, 0.8, kid({ shirt: 0, hair: 3, skin: 1, pose: 'slider', d: 1 }))));

add('seesaw', 'Seesaw', () => sky(`<path d="M186 176 L200 146 L214 176Z" fill="#8B6B52"/>`)
  + `<g transform="translate(200,146)"><g class="sc-seesaw" style="--t:3.2s"><rect x="-96" y="-6" width="192" height="8" rx="4" fill="#C99A5B"/>`
  + `<g transform="translate(-70,-6) scale(.8)">${kid({ shirt: 1, hair: 1, pose: 'sitter', d: 1.6 })}</g><g transform="translate(70,-6) scale(-.8,.8)">${kid({ skin: 2, shirt: 3, pants: 3, hair: 3, pose: 'sitter', d: 1.6, delay: -0.5 })}</g></g></g>`);

add('butterfly', 'Chasing a butterfly', () => sky(flower(60, 205, '#E7A5A5') + flower(110, 196, '#9C8FC7') + flower(330, 200, '#F4D58D'))
  + mv('mv-pp', { '--dx': '210px', '--t': '9s' }, `<g transform="translate(90,169)"><g class="face" style="--t:18s">${kid({ shirt: 5, skin: 1, hair: 2, pose: 'reach', d: 1 })}</g></g>`)
  + `<g class="sc-flutter" style="--t:9s"><g transform="translate(128,92)"><g class="sc-wing"><ellipse cx="-5" cy="0" rx="6" ry="9" fill="#E3B45B"/><ellipse cx="5" cy="0" rx="6" ry="9" fill="#E7A5A5"/></g></g></g>`);

add('kite', 'Flying a kite', () => sky(`<line x1="150" y1="150" x2="300" y2="56" stroke="#8A7F70" stroke-width="1.4"/>`)
  + at(138, 190, 1.1, kid({ shirt: 3, hair: 0, pose: 'kite', d: 1.8 }))
  + `<g transform="translate(300,56)"><g class="sc-kite" style="--t:3.4s"><path d="M0 -26 L20 0 L0 30 L-20 0Z" fill="#D97757"/><path d="M0 -26 L0 30 M-20 0 H20" stroke="#fff" stroke-width="1.4" opacity=".7"/><path d="M0 30 q-8 12 0 22 q8 10 0 22" stroke="#E3B45B" stroke-width="3" fill="none" stroke-linecap="round"/></g></g>`);

add('puddle', 'Jumping in puddles', () => sky(`<ellipse cx="200" cy="196" rx="70" ry="9" fill="#A9CBD8" opacity=".9"/>`)
  + `<g class="sc-ring" style="--t:1.3s"><ellipse cx="200" cy="196" rx="30" ry="5" fill="none" stroke="#fff" stroke-width="2"/></g><g class="sc-ring" style="--t:1.3s;animation-delay:.35s"><ellipse cx="200" cy="196" rx="30" ry="5" fill="none" stroke="#fff" stroke-width="2"/></g>`
  + at(200, 198, 1.1, kid({ shirt: 2, pants: 0, hair: 1, skin: 2, pose: 'jump', d: 1.3 })));

add('catch', 'Playing catch', () => sky()
  + at(110, 194, 1.05, kid({ shirt: 0, hair: 3, pose: 'catch', d: 1.6 })) + at(290, 194, 1.05, kid({ shirt: 1, skin: 1, hair: 2, pose: 'catch', d: 1.6, delay: -0.8 }), true)
  + `<g transform="translate(130,122)"><g class="sc-ball" style="--dx:140px;--t:1.6s"><g class="sc-arc" style="--t:1.6s"><circle r="7" fill="#D97757"/><path d="M-5 -3 q5 3 10 0 M-5 3 q5 -3 10 0" stroke="#fff" stroke-width="1.2" fill="none" opacity=".8"/></g></g></g>`);

add('sand', 'Building a sandcastle', () => sky(`<ellipse cx="200" cy="198" rx="150" ry="24" fill="#EAD9B4"/>`)
  + `<g class="sc-castle" style="--t:6s"><path d="M236 196 L244 160 H292 L300 196Z" fill="#D9C08A"/><path d="M246 160 V148 H254 V154 H262 V148 H270 V154 H278 V148 H286 V160Z" fill="#D9C08A"/><line x1="266" y1="148" x2="266" y2="128" stroke="#7A6A58" stroke-width="2"/><path d="M266 128 l16 6 -16 6Z" fill="#D97757"/></g>`
  + at(180, 200, 1, kid({ shirt: 4, hair: 1, skin: 1, pose: 'dig', d: 1.2 })) + `<rect x="148" y="186" width="16" height="14" rx="3" fill="#7BA3C6"/>`);

add('garden', 'Watering the flowers', () => sky(flower(250, 200, '#E7A5A5', 1.4) + flower(280, 204, '#F4D58D', 1.6) + flower(312, 200, '#9C8FC7', 1.3) + flower(344, 204, '#E7A5A5', 1.5))
  + at(170, 196, 1.1, kid({ shirt: 1, hair: 2, skin: 2, pose: 'water', d: 2 }))
  + `<g transform="translate(206,150)"><g class="sc-can" style="--t:3s"><path d="M0 0 h22 v18 q0 4 -4 4 h-14 q-4 0 -4 -4z" fill="#7BA3C6"/><path d="M22 6 L40 -2 L42 4 L22 12Z" fill="#6A92B4"/></g></g>`
  + [0, 1, 2, 3].map((i) => `<circle class="sc-drop" style="--t:1.2s;animation-delay:${i * 0.3}s" cx="${250 + i * 5}" cy="150" r="2.4"/>`).join(''));

add('roll', 'Rolling down the hill', () => `<rect class="sc-sky" width="400" height="240"/><circle class="sc-sun" cx="60" cy="44" r="19"/>${cloud(240, 40, 1, 44)}<path class="sc-ground" d="M0 110 Q200 120 400 205 V240H0Z"/><path class="sc-far" d="M0 120 Q200 130 400 215" fill="none" stroke-width="0"/>`
  + mv('roll-path', { '--t': '5s' }, `<g transform="rotate(0)"><g class="sc-spin" style="--t:1.1s"><g transform="translate(0,-18) rotate(90)">${kid({ shirt: 5, skin: 1, hair: 1, pose: 'rolled', d: 1 })}</g></g></g>`));

add('rope', 'Skipping rope', () => sky()
  + `<g transform="translate(200,138)"><g class="sc-rope" style="--t:1s"><ellipse cx="0" cy="0" rx="44" ry="58" fill="none" stroke="#C4A57B" stroke-width="3.2"/></g></g>`
  + at(200, 198, 1.1, kid({ shirt: 0, hair: 3, pose: 'jump', d: 1 })));

add('bubbles', 'Blowing bubbles', () => sky()
  + at(130, 198, 1.15, kid({ shirt: 3, hair: 2, skin: 1, pose: 'bubbler', d: 2.4 }))
  + [0, 1, 2, 3, 4, 5].map((i) => `<g transform="translate(${160 + (i % 3) * 18},${132})"><circle class="sc-bubble" style="--t:${5 + i * 0.7}s;animation-delay:${-i * 1.1}s;--dx:${40 + i * 12}px" r="${7 + (i % 3) * 3}" fill="rgba(255,255,255,.35)" stroke="#fff" stroke-width="1.6"/></g>`).join(''));

add('ducks', 'Feeding the ducks', () => sky(`<ellipse class="sc-water" cx="270" cy="196" rx="120" ry="26"/>`)
  + [0, 1, 2].map((i) => `<g transform="translate(${215 + i * 48},${192 + (i % 2) * 6})"><g class="sc-duck" style="--t:${5 + i}s;animation-delay:${-i * 1.7}s"><ellipse cx="0" cy="0" rx="13" ry="8" fill="#F4F0E6"/><circle cx="11" cy="-8" r="6.5" fill="#F4F0E6"/><path d="M16 -8 l7 2 -7 2z" fill="#E3A24B"/><circle cx="12.5" cy="-9.5" r="1.1" fill="#2D2420"/></g></g>`).join('')
  + at(100, 198, 1.1, kid({ shirt: 4, hair: 3, skin: 2, pose: 'tosser', d: 2.2 }))
  + [0, 1, 2].map((i) => `<g transform="translate(124,150)"><circle class="sc-crumb" style="--t:2.2s;animation-delay:${i * 0.18}s" r="2" fill="#D9C08A"/></g>`).join(''));

add('dance', 'Dancing together', () => sky()
  + [0, 1, 2, 3].map((i) => at(104 + i * 64, 196, 1, kid({ skin: i % 4, shirt: i + 1, pants: i, hair: (i + 1) % 4, pose: 'dance', d: 1.2, delay: -i * 0.3 }))).join(''));

add('hopscotch', 'Hopscotch', () => sky(path('M60 196 H340 V218 H60Z') + [0, 1, 2, 3, 4].map((i) => `<rect x="${72 + i * 52}" y="197" width="44" height="20" rx="3" fill="none" stroke="#fff" stroke-width="2" opacity=".85"/>`).join(''))
  + mv('sc-hop', { '--dx': '208px', '--t': '5s' }, at(94, 208, 0.95, kid({ shirt: 2, hair: 0, skin: 1, pose: 'jump', d: 1 }))));

add('apples', 'Picking apples', () => sky(tree(280, 192, 1.2, true))
  + at(180, 198, 1.1, kid({ shirt: 0, hair: 2, pose: 'picker', d: 1.8 })) + `<path d="M214 190 h30 l-4 16 h-22z" fill="#C99A5B"/><circle class="sc-apple" style="--t:3s" cx="250" cy="110" r="6" fill="#C8553D"/>`);

add('scooter', 'Riding a scooter', () => sky(path('M0 192 H400 V218 H0Z') + `<line x1="0" y1="205" x2="400" y2="205" stroke="#fff" stroke-width="2" stroke-dasharray="18 14" opacity=".8"/>`)
  + mv('mv-x', { '--dx': '560px', '--t': '9s', 'animation-delay': '-3s' }, `<g transform="translate(-90,0)"><g transform="translate(0,170)"><rect x="-6" y="22" width="68" height="6" rx="3" fill="#7BA3C6"/><line x1="58" y1="24" x2="62" y2="-16" stroke="#6A92B4" stroke-width="4" stroke-linecap="round"/><line x1="54" y1="-16" x2="72" y2="-16" stroke="#6A92B4" stroke-width="4" stroke-linecap="round"/>`
    + `<g transform="translate(0,34)"><g class="sc-wheel" style="--t:.5s"><circle r="8" fill="#4A3B33"/><line x1="-8" x2="8" stroke="#BFB4A4" stroke-width="1.5"/></g></g><g transform="translate(58,34)"><g class="sc-wheel" style="--t:.5s"><circle r="8" fill="#4A3B33"/><line x1="-8" x2="8" stroke="#BFB4A4" stroke-width="1.5"/></g></g></g>`
    + at(22, 196, 0.95, kid({ shirt: 5, hair: 1, skin: 2, pose: 'rider', d: 1.1 })) + '</g>'));

add('fireflies', 'Catching fireflies at dusk', () => `<rect width="400" height="240" fill="#2B3A55"/><circle cx="330" cy="46" r="20" fill="#F2E7C6"/><circle cx="322" cy="40" r="20" fill="#2B3A55" opacity=".35"/>${[[40, 30], [120, 60], [230, 24], [270, 70], [60, 90]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#fff" opacity=".7"/>`).join('')}<path d="M0 150 Q80 118 170 144 T330 130 T400 142 V240H0Z" fill="#2F4838"/><rect y="170" width="400" height="70" fill="#35503F"/>`
  + at(150, 200, 1.1, kid({ shirt: 3, hair: 3, skin: 1, pose: 'netter', d: 2 })) + `<g transform="translate(196,128)"><g class="sc-net" style="--t:2s"><line x1="0" y1="30" x2="0" y2="0" stroke="#B9A07A" stroke-width="3" stroke-linecap="round"/><circle cx="0" cy="-8" r="10" fill="rgba(255,255,255,.12)" stroke="#E8E1D0" stroke-width="2"/></g></g>`
  + [[220, 120], [260, 100], [300, 140], [250, 160], [330, 110], [200, 90], [280, 70]].map(([x, y], i) => `<circle class="sc-glow" style="--t:${2.2 + (i % 3) * 0.7}s;animation-delay:${-i * 0.6}s" cx="${x}" cy="${y}" r="3.2"/>`).join(''));

export const wrap = (inner, title) => `<svg viewBox="0 0 400 240" role="img" aria-label="${title}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
export const sceneSvg = (s) => wrap(s.svg(), s.title);
export { SCENES };
export const sceneById = (id) => SCENES.find((x) => x.id === id) || SCENES[0];

// Three to five different scenes, in a random order.
export function pickScenes(rnd = Math.random) {
  const n = 3 + Math.floor(rnd() * 3);
  const ids = SCENES.map((s) => s.id);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids.slice(0, n);
}
