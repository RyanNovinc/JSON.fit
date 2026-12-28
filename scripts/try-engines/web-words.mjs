// Website-only wording for /try/ (29 Dec 2026): swaps a few sentences in the built try/engines.min.js.
// Words on screen only; the phase keys (bulk, lean_bulk) and every calculation stay as the app has them.
// build.sh runs it after each rebuild. It stops if the app's own sentence has changed, so check the wording then.
import { readFileSync, writeFileSync } from 'node:fs';
const F = new URL('../../try/engines.min.js', import.meta.url);
const WORDS = [
  ['cut:"Cut",bulk:"Bulk",lean_bulk:"Lean Bulk",maintain:"Maintain",recomp:"Recomp",lose:"Cut",gain:"Bulk"', 'cut:"Cut",bulk:"Build",lean_bulk:"Build",maintain:"Maintain",recomp:"Recomp",lose:"Cut",gain:"Build"'],
  ['"On your lean bulk"', '"While you build"'],
  ['"On your bulk"', '"While you build"'],
  ['different pots are the most likely to land the week on target.', 'different pots are the most likely to fit your week.'],
  ['a tub, with little bulk to fill you up.', 'a tub, and not too filling.'],
  ['a tub, without much bulk.', 'a tub, and easy to finish.'],
];
let s = readFileSync(F, 'utf8'), bad = 0;
for (const [from, to] of WORDS) {
  const n = s.split(from).length - 1;
  if (n === 1) s = s.replace(from, () => to);
  else if (n || !s.includes(to)) { bad++; console.error(`web-words: found ${n} times: ${from}`); }
}
if (bad) process.exit(1);
writeFileSync(F, s);
console.log('web-words: /try/ wording set');
