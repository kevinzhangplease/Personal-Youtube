import { fuzzyScore, distance } from '../../js/fuzzy.js';
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const hit = (q, t) => fuzzyScore(q, t) > 0;
ok(distance('bluey', 'bluye') === 1, 'swapped letters count as one slip');
for (const [q, t] of [['bluey', 'Bluey - Official Channel'], ['bluy', 'Bluey'], ['bluie', 'Bluey'], ['blue y', 'Bluey'], ['sci show kids', 'SciShow Kids'], ['scishow', 'SciShow Kids'],
  ['sciense', 'Science Max'], ['crash cors', 'Crash Course Kids'], ['crashcourse', 'Crash Course Kids'], ['khan acadamy', 'Khan Academy Kids'], ['peppa', "Peppa Pig"], ['dinosaurs', 'Dinosaur Train'],
  ['ms rachel', 'Ms Rachel - Toddler Learning'], ['cocomelon', 'Cocomelon - Nursery Rhymes'], ['coco melon', 'Cocomelon'], ['storybots', 'StoryBots'], ['story bots', 'StoryBots'], ['kurzgesagt', 'Kurzgesagt – In a Nutshell'], ['kurzgesat', 'Kurzgesagt']])
  ok(hit(q, t), `"${q}" finds "${t}"`);
for (const [q, t] of [['bluey', 'Peppa Pig'], ['cat', 'Cocomelon'], ['bus', 'Crash Course Kids'], ['dog', 'Bluey'], ['science', 'Peppa Pig']]) ok(!hit(q, t), `"${q}" does not find "${t}"`);
ok(fuzzyScore('bluey', 'Bluey') > fuzzyScore('bluy', 'Bluey'), 'exact beats misspelt');
process.exit(bad ? 1 : 0);
