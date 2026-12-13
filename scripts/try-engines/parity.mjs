// Parity: the page's meal build against the app's own meal path.
//
//   node scripts/try-engines/parity.mjs <app repo or worktree>   (after build.sh)
//
// For several sets of answers, runs (a) the page's engine (out/engines.cjs, the
// node build of try/engines.min.js: mealView/buildMeals in meals-part.ts) and
// (b) parity-app.ts, the app's screens transcribed handler by handler, bundled
// here from the same app checkout with the same stubs and flags. Both build a
// week with the app's generateMealPlanFromStorage; this diffs the weeks: every
// meal on every day (slot, recipe, plate, time, kcal and macros), each day's
// totals, the cook days and pots, and the shopping list. Any difference fails.
//
// Training runs first, as the app's finish line orders it: most sets build a
// workout plan (the page's buildProgramFrom, which parity-training.mjs checks
// against the app's) and hand it to both sides, so calories count the plan's
// minutes and N4bTraining is skipped; the others have no plan and answer the
// two-option training question.
//
// The generator stops its search on a wall clock (3.5 s), so both runs get the
// same fake clock: a fixed date, and Date.now() advancing 10 microseconds a
// call, so the search is the same length every run.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)); // decodes %20 in folder names
const SITE = path.resolve(HERE, '../..');
const APP = path.resolve(process.argv[2] || path.join(process.env.HOME, 'Desktop/Claude/worktrees/jsonfit-tf-1044'));
const OUT = path.join(HERE, 'out');
mkdirSync(OUT, { recursive: true });
const S = path.join(SITE, 'scripts/app-meals/stubs');
writeFileSync(path.join(OUT, 'parity-app.ts'), readFileSync(path.join(HERE, 'parity-app.ts'), 'utf8').replaceAll('APP_DIR', APP));
execFileSync('npx', ['esbuild', path.join(OUT, 'parity-app.ts'), '--bundle', '--log-level=error', '--loader:.webp=empty', '--loader:.png=empty', '--loader:.jpg=empty', '--platform=node', '--format=cjs',
  `--alias:react-native=${S}/rn.js`, `--alias:@react-native-async-storage/async-storage=${S}/asyncstorage.js`,
  `--alias:expo-notifications=${S}/empty.js`, `--alias:expo-file-system=${S}/fs`, `--alias:react=${S}/react.js`, `--alias:@react-navigation/native=${S}/nav.js`, `--alias:react-native-svg=${S}/empty.js`,
  '--define:process.env.EXPO_PUBLIC_BATCH_PLANNER="1"', '--define:process.env.EXPO_PUBLIC_BATCH_LIBRARY="1"',
  '--define:process.env.EXPO_PUBLIC_MEAL_GENERATOR="1"', '--define:process.env.EXPO_PUBLIC_WORKOUT_GENERATOR="1"', '--define:process.env.EXPO_PUBLIC_WHOLE_AMOUNTS="1"',
  // The app's meal picks flow, as build.sh builds the page (13 Dec 2026).
  '--define:process.env.EXPO_PUBLIC_MEAL_PICKS="1"',
  '--define:__DEV__=false', `--outfile=${path.join(OUT, 'parity-app.cjs')}`], { cwd: APP, stdio: 'inherit' });

const say = (...a) => process.stdout.write(a.join(' ') + '\n');
console.log = () => {}; console.warn = () => {}; console.error = () => {};

// The fake clock (both bundles read the global Date at call time).
const RealDate = Date;
const T0 = RealDate.parse('2026-10-26T09:00:00+11:00');
let now = T0;
class FakeDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(now); }
  static now() { now += 0.01; return Math.floor(now); }
}
const resetClock = () => { now = T0; };
globalThis.Date = FakeDate;

require(path.join(OUT, 'engines.cjs'));
const WEB = globalThis.JsonFitEngines;
require(path.join(OUT, 'parity-app.cjs'));
const APPRUN = globalThis.AppMealPath;

// The food answers as the page leaves them (scripts/try-engines/quick.ts foodFrom): Let Coast decide, the
// kitchen screen's first-visit tiles, no dessert, Australia "Somewhere else", then the meal picks flow.
// The other sets change one thing a person can change in the app after the hand-off.
const base = (o) => ({ dietType: 'balanced', dietPattern: 'any', allergies: [], skip: [], keepLower: [], sleep: { bed: 1350, wake: 390, strictness: 'moderate', overrides: {} },
  mealsDecide: true, lowAppetite: false, dessertFrequency: '0', dessertDays: [],
  slowCooker: '5_6l', slowCookerCount: 1, oven: true, bigPot: true, fryingPan: true, blender: false, freezerTubs: 16,
  shopCountry: 'au', shopStore: 'other', mealPicks: { m: [] }, ...o });
const man = { sex: 'male', ageYears: 34, heightCm: 180, weightKg: 92, bodyFatPct: 25, goalWeightKg: 82, goalBodyFatPct: 13, trainingState: 'consistent', activityLevel: 'light', route: 'lean' };
// The page's about (quick.ts aboutFrom): typical body fat for the sex, the route's default goal.
const page = (x) => { const d = WEB.defaults(x.sex, x.heightCm, x.weightKg); return { ...x, bodyFatPct: d.bodyFatPct, goalBodyFatPct: d.goalBodyFatPct, goalWeightKg: WEB.goalWeightAt(x.sex, x.heightCm, x.weightKg, d.goalBodyFatPct) }; };
const mock = page({ sex: 'male', ageYears: 31, heightCm: 180, weightKg: 84, trainingState: 'consistent', activityLevel: 'moderate', trainingChoice: 'yes', route: 'lean' });
const woman = { sex: 'female', ageYears: 41, heightCm: 165, weightKg: 74, bodyFatPct: 34, goalWeightKg: 64, goalBodyFatPct: 26, trainingState: 'new', activityLevel: 'sedentary', trainingChoice: 'yes', route: 'lean' };
const small = page({ sex: 'female', ageYears: 34, heightCm: 165, weightKg: 62, trainingState: 'new', activityLevel: 'moderate', trainingChoice: 'yes', route: 'lean' });
const gainer = { sex: 'male', ageYears: 22, heightCm: 183, weightKg: 66, bodyFatPct: 12, goalWeightKg: 80, goalBodyFatPct: 13, trainingState: 'new', activityLevel: 'moderate', route: 'bulk' };
const week = (n) => [{ kind: 'days', input: { daysTouched: false, timeTouched: false, hadWeek: false, varies: false, days: null, selected: n, time: null } }];
const SETS = [
  { name: 'the page: mockup man, 4 days, his 4 best-fit mains ticked', about: mock, train: { days: 4, length: '8_weeks' }, food: base({ week: week(4) }), pick: 4 },
  { name: 'the page: mockup man, 4 days, nothing ticked (Coast picks every main)', about: mock, train: { days: 4, length: '8_weeks' }, food: base({ week: week(4) }) },
  { name: 'the page: small woman, 3 days, dairy, 2 mains ticked (1 tub a day)', about: small, train: { days: 3, length: '8_weeks' }, food: base({ allergies: ['Dairy'], week: week(3) }), pick: 2 },
  { name: 'the page: vegan gainer, 5 days, nuts and soy, 6 mains ticked (over the count)', about: { ...gainer, trainingState: 'new' }, train: { days: 5, length: '8_weeks' }, food: base({ dietPattern: 'vegan', allergies: ['Nuts', 'Soy'], week: week(5) }), pick: 6 },
  { name: 'the page: pescatarian man, 6 days, shellfish', about: man, train: { days: 6, length: '8_weeks' }, food: base({ dietPattern: 'pescatarian', allergies: ['Shellfish'], week: week(6) }), pick: 3 },
  { name: 'vegetarian woman, no plan, I\'ll choose 4 meals and 1 snack, dessert 3 nights, no slow cooker, US', about: woman,
    food: base({ dietType: 'high_protein', dietPattern: 'vegetarian', allergies: ['Nuts', 'Kiwi'], skip: ['mushrooms'], keepLower: ['salt'], sleep: { bed: 1380, wake: 360, strictness: 'maximum', overrides: { lunch: '1:00 PM' } },
      mealsDecide: false, mealsPerDay: 4, snackFrequency: '1', dessertFrequency: 'few_per_week', dessertDays: [1, 3, 5], slowCooker: 'none', freezerTubs: 8, shopCountry: 'us', shopStore: null }) },
  { name: 'gainer, 5-day plan, low appetite, chest freezer, 2 big slow cookers, blender, Aldi', about: gainer, train: { days: 5, length: '12_weeks' },
    food: base({ lowAppetite: true, slowCooker: '7l_plus', slowCookerCount: 2, blender: true, freezerTubs: 60, shopStore: 'aldi', week: week(5) }), pick: 3 },
];

/** The workout plan built first, as the page builds it (quick.ts programFor: trainingStart, the app's own defaults, the week). */
const trainFirst = async (S) => {
  if (!S.train) return;
  const st = await WEB.trainingStart(S.about);
  const saved = { totalTrainingDays: S.train.days, programDuration: S.train.length, selectedEquipment: st.defaultEquipment, volumePreference: st.recommendedVolume,
    refinementPresets: [], priorityMuscleGroups: [], auxiliaryMuscles: [], movementLimitations: [], gender: st.sex, includeDirectCore: true, repStyle: 'classic', repProgression: st.newProgression, exerciseVariety: 'balanced' };
  const w = await WEB.buildProgramFrom(S.about, saved, week(S.train.days));
  S.food.plan = { program: w.program, totalTrainingDays: S.train.days };
};

/** Pick your mains: the first N of the page's list (macro-fit order) ticked. */
const pickMains = async (S) => {
  if (!S.pick) return;
  const v = await WEB.mealPicksMains(S.about, S.food, []);
  S.food.mealPicks = { m: v.fit.filter((id) => !v.items.find((i) => i.id === id)?.flag).slice(0, S.pick) };
  if (!S.food.mealPicks.m.length) throw new Error('no mains to pick');
};

const dayView = (plan) => Object.keys(plan.dailyMeals).sort().map((d) => ({ d, meals: plan.dailyMeals[d].meals.map((m) => [m.type, m.time, m.curated_meal_slug, m.plate_id ?? null, m.name, Math.round(m.calories), Math.round(m.macros.protein), Math.round(m.macros.carbs), Math.round(m.macros.fat)].join('|')) }));
const totals = (report) => report.days.map((x) => [x.date, Math.round(x.kcal), Math.round(x.protein)].join('|'));
let fails = 0;
for (const S of SETS) {
  const lines = [];
  try {
    resetClock(); await trainFirst(S);
    resetClock(); await pickMains(S);
    resetClock();
    const w = await WEB.buildMeals(S.about, S.food);
    resetClock();
    const a = await APPRUN(WEB.lockProfileFor(S.about), S.about, S.food);
    const cmp = (label, x, y) => { const sx = JSON.stringify(x), sy = JSON.stringify(y); if (sx !== sy) lines.push(`${label}: web ${sx.slice(0, 300)} | app ${sy.slice(0, 300)}`); };
    // What calories count, the summary's Training row, and the steps the questions number themselves by.
    resetClock();
    const sm = (await WEB.mealView(S.about, S.food, 'summary')).summary;
    const webPicks = await WEB.mealPicksNow();
    const webTraining = { minutes: sm.answers.trainingMinutesPerWeek ?? null, sessions: sm.answers.trainingSessionsPerWeek ?? null };
    cmp('training counted', webTraining, a.training);
    cmp('batch settings', await WEB.batchSettingsNow(), a.batch);
    const webSteps = (await WEB.mealView(S.about, S.food, 'active')).trainingKnown;
    cmp('training question skipped', webSteps, !a.steps.includes('N4bTraining'));
    cmp('days', dayView(w.plan), dayView(a.plan));
    // What the picks flow saved (favourites, ticked foods, veg, variety): the same answers the build reads.
    cmp('picks saved', webPicks, a.picksNow);
    cmp('start waits for the cook', w.plan.startPending, a.plan.startPending ?? null);
    cmp('totals', totals(w.report), totals(a.report));
    cmp('targets', w.report.targets, a.report.targets);
    cmp('cooks', w.cooks.map((c) => [c.date, c.pots.map((p) => p.name + ' x' + p.tubs)]), (a.plan.batch?.cookDays ?? []).filter((c) => (c.pots ?? []).length).sort((x, y) => (x.date < y.date ? -1 : 1)).map((c) => [c.date, c.pots.map((p) => p.name + ' x' + p.tubs)]));
    cmp('shopping', w.grocery.rows.map((r) => [r.key, r.name, r.amount, r.category]), a.grocery.map((r) => [r.key, r.name, r.amount, r.category]));
    say(`${lines.length ? 'DIFF' : 'same'}  ${S.name}: training ${sm.labels.training} (${a.training.minutes ?? '-'} min, ${a.training.sessions ?? '-'} sessions), ${w.report.targets.kcal} kcal; ${w.report.counts.meals} meals, ${w.cooks.length} cook(s), ${w.grocery.rows.length} shopping rows, picked ${(S.food.mealPicks?.m ?? []).length}, planned ${w.mealPicks?.picks?.m?.length ?? 0} mains, app steps ${a.steps.length}${a.steps.includes('N4bTraining') ? '' : ' (no N4bTraining)'}`);
  } catch (e) {
    lines.push('threw ' + (e?.stack || e));
  }
  for (const l of lines) { fails++; say('  ' + l); }
}
say(fails ? `${fails} difference(s)` : 'parity OK: the page builds the same week as the app');
process.exit(fails ? 1 : 0);
