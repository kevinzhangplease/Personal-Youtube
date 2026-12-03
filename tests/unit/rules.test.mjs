// Run:  node tests/unit/rules.test.mjs
import { mergeSettings, parseHM, fmtClock, quietNow, minutesToQuiet, windActive, isMarathon, dots, nextAfter } from '../../js/rules.js';
let bad = 0; const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { bad++; console.log('FAIL', m, '\n  got ', JSON.stringify(a), '\n  want', JSON.stringify(b)); } };

eq(parseHM('7:05'), 425, 'parse 7:05'); eq(parseHM('24:00'), 1440, 'parse 24:00'); eq(Number.isNaN(parseHM('nope')), true, 'parse junk');
eq(fmtClock(0), '12:00 a.m.', 'midnight'); eq(fmtClock(7 * 60), '7:00 a.m.', '7am'); eq(fmtClock(19 * 60 + 30), '7:30 p.m.', '7:30pm'); eq(fmtClock(12 * 60), '12:00 p.m.', 'noon');

const night = [{ from: '19:30', to: '07:00' }];                       // runs past midnight
eq(quietNow(20 * 60, night), { active: true, opensAt: '7:00 a.m.' }, 'quiet at 8pm');
eq(quietNow(3 * 60, night), { active: true, opensAt: '7:00 a.m.' }, 'quiet at 3am');
eq(quietNow(12 * 60, night).active, false, 'not quiet at noon');
eq(quietNow(7 * 60, night).active, false, 'opens at exactly 7:00');
eq(quietNow(19 * 60 + 30, night).active, true, 'quiet from exactly 7:30pm');
const dinner = [{ from: '17:00', to: '18:00' }, { from: '19:30', to: '07:00' }];
eq(quietNow(17 * 60 + 30, dinner), { active: true, opensAt: '6:00 p.m.' }, 'dinner');
const split = [{ from: '19:30', to: '24:00' }, { from: '00:00', to: '07:00' }];
eq(quietNow(21 * 60, split), { active: true, opensAt: '7:00 a.m.' }, 'chained ranges open at 7am, not midnight');
eq(quietNow(60, []), { active: false, opensAt: null }, 'no ranges');

eq(minutesToQuiet(19 * 60, night), 30, '30 min to quiet'); eq(minutesToQuiet(20 * 60, night), 0, 'already quiet'); eq(minutesToQuiet(60, []), Infinity, 'none set');
eq(windActive(19 * 60 + 5, night, 30), true, 'wind-down inside last 30 min'); eq(windActive(18 * 60, night, 30), false, 'too early for wind-down'); eq(windActive(20 * 60, night, 30), false, 'no wind-down once quiet');

const cfg = { words: ['live', '24/7', 'hours', 'compilation'], maxMinutes: 30 };
eq(isMarathon('🔴LIVE: Bluey', 0, cfg), true, 'live'); eq(isMarathon('Bluey 24/7 stream', 0, cfg), true, '24/7');
eq(isMarathon('2 Hours of Fun', 0, cfg), true, 'hours'); eq(isMarathon('Alive and Well', 0, cfg), false, '"alive" is not "live"');
eq(isMarathon('A Short Story', 29 * 60, cfg), false, '29 min ok'); eq(isMarathon('A Short Story', 31 * 60, cfg), true, '31 min too long');
eq(isMarathon('A Short Story', 0, cfg), false, 'unknown length is allowed'); eq(isMarathon('X', 3600, { words: [], maxMinutes: 0 }), false, 'length filter off');

eq(dots(1, 3), '●○○', 'dots'); eq(dots(5, 3), '●●●', 'dots capped');
eq(nextAfter([{ id: 'a' }, { id: 'b' }, { id: 'c' }], 'b'), { id: 'c' }, 'next'); eq(nextAfter([{ id: 'a' }], 'a'), null, 'no next');
const m = mergeSettings({ shows: { on: false } }); eq([m.shows.on, m.shows.perDay, m.quiet.on, m.hideVideo.on, typeof m.prompts.custom], [false, 3, true, true, 'object'], 'merge fills defaults (Calm setup on for anything not saved)');
eq(mergeSettings(null).wind.volume, 70, 'merge of nothing');
console.log(bad ? bad + ' unit test(s) failed' : 'all rules tests pass');
process.exit(bad ? 1 : 0);
