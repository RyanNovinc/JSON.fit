// Question parity: every question screen of the app's onboarding against its /try/ screen.
//   node scripts/try-engines/question-parity.mjs <app worktree> [base url]   (default http://localhost:8711)
//   SHOTS=<folder> also saves a screenshot of each screen at 390 and 1440 wide.
//
// The spec below is written from the app's screens, in the app's order (WelcomeScreen, RouteScreen's beats,
// the finish line, the workout questions, the meal questions, MealPicksScreen). For each screen it lists the
// overline, the question and the choices the app shows, and the hints only where the app shows them.
//   1. App side: every string must be in the app file named (so the spec can't drift from the app).
//   2. Order: the /try/ screens must come in the spec's order in try.js's SCREENS list.
//   3. Page side: each /try/ screen, opened with demo answers, must show every string (overlines and
//      labels case-insensitive, since both sides upper-case some of them in style; questions exact).
//   4. Never on the page: the strings the app has dropped or the site must not say.
// Fails (exit 1) on any mismatch and prints the table.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.argv[2];
const BASE = process.argv[3] || 'http://localhost:8711';
if (!APP) { console.log('usage: node question-parity.mjs <app worktree> [base url]'); process.exit(2); }
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(HERE, '../..');
const S = 'src/screens/', NQ = 'src/screens/nutrition/questionnaire/', WQ = 'src/screens/questionnaire/';

// { app: screen, file, try: /try/ id, params, over, q, choices, hints, also (other words on screen), url }
const SPEC = [
  { app: 'WelcomeScreen', file: 'src/onboarding/WelcomeScreen.tsx', try: 'start', over: 'Science-backed training and food', q: null, also: ['Get your', 'full-time job', 'Build my plan', 'Browse meals'] },
  { app: 'WhyDownloadQuestion', file: null, try: null, note: 'Asks why they downloaded the app: not asked of a web visitor.' },
  { app: 'RouteScreen beat 1', file: S + 'RouteScreen.tsx', try: 'weight', over: 'CURRENT WEIGHT', also: ['Continue'] },
  { app: 'RouteScreen beat 2', file: S + 'RouteScreen.tsx', try: 'sex', over: 'SEX' },
  { app: 'RouteScreen beat 3', file: S + 'RouteScreen.tsx', try: 'bodyfat', over: 'CURRENT BODY FAT', also: ['Estimate it'] },
  { app: 'RouteScreen beat 4', file: S + 'RouteScreen.tsx', try: 'height', over: 'HEIGHT' },
  { app: 'RouteScreen beat 6', file: S + 'RouteScreen.tsx', try: 'age', over: 'AGE' },
  { app: 'RouteScreen beat 5', file: S + 'RouteScreen.tsx', try: 'lifting', over: 'EXPERIENCE', q: 'Where are you with lifting?',
    choices: ['Just starting', 'Coming back', 'In the groove', 'Advanced'],
    hints: ['New to lifting, or under a year in', 'Trained before, had time off', 'Training regularly and still progressing', 'Years of hard, structured training. Gains come slowly now'] },
  { app: 'RouteScreen beat 7', file: S + 'RouteScreen.tsx', try: 'goalweight', over: 'GOAL WEIGHT' },
  { app: 'RouteScreen beat 8', file: S + 'RouteScreen.tsx', try: 'goalbf', over: 'GOAL BODY FAT' },
  { app: 'RouteScreen beat 9 (route)', file: S + 'RouteScreen.tsx', try: 'route', q: 'Do you want to stay lean while you grow?', choices: ['Stay lean the whole way', 'Grow now, cut at the end', 'Grow now, up to a limit'] },
  { app: 'RouteScreen beat 9 (capped)', file: S + 'RouteScreen.tsx', try: 'bulkto', params: '&route=capped', q: 'How big do you get before your first cut?', also: ['You grow from where you are today up to this point, then cut back.'] },
  { app: 'RouteScreen beat 9 (range)', file: S + 'RouteScreen.tsx', try: 'range', q: 'What body fat do you want to sit at?', also: ['TOP', 'BOTTOM'] },
  { app: 'RouteScreen beat 9 (way in)', file: S + 'RouteScreen.tsx', try: 'wayin', q: null, also: ['Your goal takes about the same time either way.'] },
  { app: 'RouteScreen beat 9 (plan)', file: S + 'RouteScreen.tsx', try: 'plan', also: ['TODAY'] },
  { app: 'RouteScreen beat 10', file: S + 'RouteScreen.tsx', try: 'summary', also: ['Lock in my plan'] },
  { app: 'RouteReveal finish line', file: 'src/utils/questionnaireRouting.ts', try: 'locked', also: ['to day one.', 'Next: my training'] },
  { app: 'Q6VolumePreference', file: 'src/data/volumeCopy.ts', overFile: WQ + 'Q6VolumePreferenceScreen.tsx', try: 'volume', over: 'Workout', q: 'How hard should we push?', also: ['FOR YOU', 'Muscle growth', 'A week', '− Less', 'More +', 'Set my own'] },
  { app: 'Q3DaysPerWeek', file: WQ + 'Q3DaysPerWeekScreen.tsx', try: 'days', over: 'Workout', q: 'How many days a week can you lift?', choices: ['2', '3', '4', '5', '6'], also: ['min a session'] },
  { app: 'Q4ProgramDuration', file: WQ + 'Q4ProgramDurationScreen.tsx', try: 'length', over: 'Workout', q: 'How long should it run?', choices: ['4 weeks', '8 weeks', '12 weeks', '6 months', '1 year'], also: ['WE RECOMMEND', 'FROM TODAY', 'TODAY', '6 MO', '1 YEAR'] },
  { app: 'ProgressStyle', file: WQ + 'ProgressStyleScreen.tsx', try: 'progress', over: 'Workout', q: 'How do you want to progress each week?', choices: ['Add weight', 'Add reps'], choicesFile: 'src/data/repProgression.ts' },
  { app: 'Refinements', file: WQ + 'RefinementsScreen.tsx', try: 'refine', over: 'Optional', q: 'Want to refine further?', also: ['Optimise for', 'Muscles', 'Direct core work'] },
  { app: 'QuestionnaireSummary', file: WQ + 'QuestionnaireSummaryScreen.tsx', try: 'trainsummary', over: 'Your plan', q: 'Here’s your week' },
  { app: 'N4Activity', file: NQ + 'N4ActivityScreen.tsx', try: 'active', over: 'Meals', q: 'How active are you outside the gym?',
    choices: ['Mostly sitting', 'On my feet a bit', 'On my feet a lot', 'Physical work', 'Hard physical work'],
    hints: ['Desk work, driving, not much walking', 'Some walking through the day', 'Teaching, retail, hospitality', 'Trades, warehouse, nursing', 'Labouring all day, every day'] },
  { app: 'N4bTraining', file: NQ + 'N4bTrainingScreen.tsx', try: 'sessions', params: '&noplan=1', over: 'Meals', q: 'Are you training right now?', choices: ['Yes, most weeks', 'Not right now'] },
  { app: 'N5DietType', file: NQ + 'N5DietTypeScreen.tsx', try: 'diettype', over: 'Meals', q: 'How do you want to eat?', choices: ['Balanced', 'High protein', 'Low carb', 'Keto', 'Custom'] },
  { app: 'N5aDietPattern', file: 'src/utils/batchSetup.ts', try: 'meat', over: 'Meals', q: 'Do you eat meat?', qFile: NQ + 'N5aDietPatternScreen.tsx', choices: ['Yes', 'Fish, but no meat', 'No meat or fish', 'No animal foods'] },
  { app: 'N5bAllergies', file: NQ + 'N5bAllergiesScreen.tsx', try: 'allergies', over: 'Meals', q: 'Any allergies?', choices: ['Nuts', 'Shellfish', 'Dairy', 'Eggs', 'Gluten/Wheat', 'Soy', 'Fish', 'Sesame'], also: ['None of these'] },
  { app: 'N5dSkipFoods', file: NQ + 'N5dSkipFoodsScreen.tsx', try: 'skip', over: 'Meals · optional', q: 'Anything you won’t eat?', also: ['Common ones', 'Whole groups', 'Nothing to skip'] },
  { app: 'N5eKeepLower', file: 'src/utils/batchSetup.ts', try: 'keeplower', over: 'Meals · optional', q: 'Anything to keep lower?', qFile: NQ + 'N5eKeepLowerScreen.tsx', choices: ['Salt', 'Saturated fat', 'Nothing'] },
  { app: 'N5cSleep', file: NQ + 'N5cSleepScreen.tsx', try: 'sleep', over: 'Meals', q: 'When do you sleep?', also: ['Meal timing', 'Your meal times', 'Skip'] },
  { app: 'N6MealsSnacking', file: NQ + 'N6MealsSnackingScreen.tsx', try: 'eat', over: 'Meals', q: 'How do you like to eat?', choices: ['Let Coast decide', 'I\'ll choose'], also: ['Recommended'] },
  { app: 'N6eAppetite (gaining)', file: NQ + 'N6eAppetiteScreen.tsx', try: 'appetite', over: 'Meals', q: 'Is eating enough hard for you?', choices: ['Yes', 'No'] },
  { app: 'N6aDessert', file: NQ + 'N6aDessertScreen.tsx', try: 'dessert', over: 'Meals', q: 'Want dessert in your plan?', choices: ['No desserts', 'Once a week', 'A few nights a week', 'Most nights', 'Every night', 'Let the plan decide'] },
  { app: 'N6kKitchen', file: 'src/utils/batchSetup.ts', try: 'kitchen', over: 'Meal prep', q: 'What’s in your kitchen?', qFile: NQ + 'N6kKitchenScreen.tsx', choices: ['Slow cooker', 'Big pot', 'Frying pan', 'A drawer or two', 'Fridge freezer', 'Upright', 'Chest'], also: ['Freezer'] },
  { app: 'N6jCooking (I\'ll choose)', file: NQ + 'N6jCookingScreen.tsx', try: 'cooking', over: 'Meal prep', q: 'How much cooking?', also: ['Recommended'] },
  { app: 'N6hShopStore', file: NQ + 'N6hShopStoreScreen.tsx', try: 'shopstore', over: 'Meal prep', q: 'Where do you shop?', also: ['Done'] },
  { app: 'MealPicks: variety', file: 'src/screens/nutrition/MealPicksScreen.tsx', try: 'mpvariety', q: 'How much variety?', choices: ['Least effort', 'Balanced', 'Most variety'], also: ['Recommended', 'Prep', 'Macros', 'Shopping', 'Next'] },
  { app: 'MealPicks: breakfasts', file: 'src/screens/nutrition/MealPicksScreen.tsx', try: 'mpb', q: 'Pick your breakfasts', also: ['Preppable', 'Time to make', 'Liked', 'Smoothies', 'Pick breakfasts for me', 'Pick my whole week for me', 'Next'] },
  { app: 'MealPicks: mains', file: 'src/screens/nutrition/MealPicksScreen.tsx', try: 'mpm', q: 'Pick your mains', also: ['Time to make', 'Liked', 'Chicken', 'Beef', 'Veggie', 'Slow cooker', 'Oven', 'Pot', 'Pick mains for me', 'Pick the rest of my week'] },
  { app: 'MealPicks: snacks', file: 'src/screens/nutrition/MealPicksScreen.tsx', try: 'mps', q: 'Pick your snacks', also: ['Liked', 'Shakes', 'Dairy', 'Savoury', 'Fruit', 'Veg', 'We recommend', 'Pick snacks for me'] },
  { app: 'MealPicks: desserts', file: 'src/screens/nutrition/MealPicksScreen.tsx', try: 'mpd', q: 'Pick your desserts', also: ['Time to make', 'Liked', 'Oven', 'No-bake', 'See my week'] },
];
// Never on the page: copy the app has dropped, and what the site must not say.
const NEVER = ['Pick one to continue', 'How long have you lifted?', 'How do you want to grow?', 'How much time do you have?', 'Free', 'free plan', '42 research papers', 'AI-powered', 'Nothing to pay', 'YOU’RE ALL SET', 'Fewer, longer sessions', 'Snacks you already eat', 'How ready do you want breakfast?', 'Foods you like', 'Variety', 'Lighter week'];

const norm = (t) => String(t).replace(/\\u2019/g, "'").replace(/&rsquo;/g, "'").replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const appText = {};
const readApp = (f) => (appText[f] ??= norm(readFileSync(path.join(APP, f), 'utf8')));
const fails = [];
const rows = [];

// 1. App side.
for (const e of SPEC) {
  if (!e.file) continue;
  const where = (s, f) => readApp(f || e.file).includes(norm(s));
  const miss = [];
  if (e.over && !where(e.over, e.overFile || e.qFile)) miss.push('over ' + e.over);
  if (e.q && !where(e.q, e.qFile)) miss.push('q ' + e.q);
  for (const c of e.choices || []) if (!/^\d$/.test(c) && !where(c, e.choicesFile)) miss.push('choice ' + c);
  for (const h of e.hints || []) if (!where(h)) miss.push('hint ' + h);
  e.appMiss = miss;
  if (miss.length) fails.push(`${e.app}: not in the app file ${e.file}: ${miss.join('; ')}`);
}

// 2. Order in try.js.
const tryJs = readFileSync(path.join(SITE, 'try/try.js'), 'utf8');
const list = tryJs.slice(tryJs.indexOf('var SCREENS = ['), tryJs.indexOf('];', tryJs.indexOf('var SCREENS = [')));
const ids = [...list.matchAll(/\{ id: '([a-z0-9]+)'/g)].map((m) => m[1]);
const want = SPEC.filter((e) => e.try).map((e) => e.try);
const at = want.map((id) => ids.indexOf(id));
for (let i = 0; i < want.length; i++) {
  if (at[i] < 0) fails.push(`order: /try/ has no screen ${want[i]}`);
  else if (i && at[i - 1] >= 0 && at[i] < at[i - 1]) fails.push(`order: ${want[i]} comes before ${want[i - 1]} on /try/`);
}

// 3 + 4. Page side, in headless Chrome.
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9400 + Math.floor(Math.random() * 400);
const prof = mkdtempSync(path.join(os.tmpdir(), 'tryparity-'));
const ch = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const wait = {};
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; wait[i] = { res, rej }; ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 200)); return r.result.value; };
const until = async (expr, ms = 45000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(expr).catch(() => false)) return true; await sleep(150); } throw new Error('timed out: ' + expr); };
const kill = setTimeout(() => { console.log('TIMEOUT'); ch.kill('SIGKILL'); process.exit(2); }, 900000);
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
try {
  for (let i = 0; i < 50 && !ws; i++) {
    try { const j = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); const p = j.find((t) => t.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch {}
    if (!ws) await sleep(200);
  }
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait[d.id]) { d.error ? wait[d.id].rej(new Error(d.error.message)) : wait[d.id].res(d.result); delete wait[d.id]; } };
  await send('Runtime.enable'); await send('Page.enable');
  for (const width of SHOTS ? [390, 1440] : [390]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 844 : 900, deviceScaleFactor: 1, mobile: width < 600 });
    for (const [n, e] of SPEC.entries()) {
      if (!e.try) { if (width === 390) rows.push({ e, page: 'n/a' }); continue; }
      const url = `${BASE}/try/?step=${e.try}&demo=1${e.params || ''}`;
      await send('Page.navigate', { url });
      let text = '', err = '';
      try {
        await until(`(function(){var s=document.querySelector('.screen[data-screen="${e.try}"]'); return !!s && !s.querySelector('.loading') && s.innerText.trim().length>0})()`);
        await sleep(900);
        text = norm(await ev(`document.querySelector('.screen').innerText + '\\n' + document.getElementById('cta').innerText`));
      } catch (x) { err = String(x.message || x); }
      if (width === 390) {
        const has = (s, exact) => exact ? text.includes(norm(s)) : text.toLowerCase().includes(norm(s).toLowerCase());
        const miss = [];
        if (err) miss.push('screen did not open: ' + err);
        else {
          if (e.over && !has(e.over)) miss.push('overline "' + e.over + '"');
          if (e.q && !has(e.q, true)) miss.push('question "' + e.q + '"');
          for (const c of e.choices || []) if (!has(c, true)) miss.push('choice "' + c + '"');
          for (const h of e.hints || []) if (!has(h, true)) miss.push('hint "' + h + '"');
          for (const a of e.also || []) if (!has(a)) miss.push('"' + a + '"');
          for (const nv of NEVER) if (new RegExp('(^|[^A-Za-z])' + nv.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z]|$)').test(text)) miss.push('says "' + nv + '"');
        }
        if (miss.length) fails.push(`${e.app} (/try/ ${e.try}): ${miss.join('; ')}`);
        rows.push({ e, page: miss.length ? 'MISMATCH: ' + miss.join('; ') : 'same' });
      }
      if (SHOTS) {
        // The wall behind the screen: wait until its photos have loaded (and the screen's own), so a shot never shows plain black.
        await until(`(function(){var w=[...document.querySelectorAll('#wall img')]; var mine=[...document.querySelectorAll('.screen img')]; return (!w.length || w.every(function(i){return i.complete})) && mine.every(function(i){return i.complete})})()`, 30000).catch(() => {});
        await sleep(300);
        const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: width < 600 });
        writeFileSync(path.join(SHOTS, `${String(n).padStart(2, '0')}-${e.try}-${width}.png`), Buffer.from(r.data, 'base64'));
      }
    }
  }
} catch (x) { fails.push('runner: ' + (x.stack || x)); }
clearTimeout(kill); ch.kill('SIGKILL'); try { rmSync(prof, { recursive: true, force: true }); } catch {}

console.log('| # | App screen | /try/ screen | Overline | Question | Choices (hints) | App file | Page |');
console.log('|---|---|---|---|---|---|---|---|');
rows.forEach((r, i) => {
  const e = r.e;
  const ch = (e.choices || []).join(' / ') + (e.hints ? ' (hints shown)' : '');
  console.log(`| ${i + 1} | ${e.app} | ${e.try || '(none)'} | ${e.over || ''} | ${e.q || ''} | ${ch} | ${e.file ? (e.appMiss?.length ? 'MISSING' : 'ok') : ''} | ${e.note || r.page} |`);
});
console.log(fails.length ? `\n${fails.length} mismatch(es):\n- ` + fails.join('\n- ') : '\nquestion parity OK: every app question screen matches its /try/ screen');
process.exit(fails.length ? 1 : 0);
