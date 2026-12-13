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
  `--alias:expo-notifications=${S}/empty.js`, `--alias:expo-file-system=${S}/fs`, `--alias:react=${S}/react.js`, `--alias:@react-navigation/native=${S}/nav.js`,
  '--define:process.env.EXPO_PUBLIC_BATCH_PLANNER="1"', '--define:process.env.EXPO_PUBLIC_BATCH_LIBRARY="1"',
  '--define:process.env.EXPO_PUBLIC_MEAL_GENERATOR="1"', '--define:process.env.EXPO_PUBLIC_WORKOUT_GENERATOR="1"',
  // The page asks the snack checklist and breakfast question and picks on the old picker: the app's MEAL_PICKS-off flow (build.sh).
  '--define:process.env.EXPO_PUBLIC_MEAL_PICKS="0"',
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

const base = (o) => ({ dietType: 'balanced', customMacros: null, dietPattern: 'any', allergies: [], skip: [], keepLower: [], sleep: { bed: 1350, wake: 390, strictness: 'moderate', overrides: {} },
  mealsPerDay: 3, snackFrequency: 'ai_decide', mealVariety: 'balanced', snacks: { ticked: ['sn_banana', 'sn_greek_yog', 'sn_almonds', 'sn_whey_milk', 'sn_toast_pb'], own: [] },
  lowAppetite: false, dessertFrequency: '0', dessertDays: [],
  // The kitchen (N6kKitchen opens on a medium slow cooker, an oven, a big pot and a frying pan), How much cooking (null: the one shown), where you shop, breakfast.
  slowCooker: '5_6l', slowCookerCount: 1, oven: true, bigPot: true, fryingPan: true, blender: false, freezerTubs: 16, potsChoice: null,
  shopCountry: 'au', shopStore: 'coles', breakfastReady: null,
  picks: { saved: false, keys: [], ours: [], allergenOk: {}, versionChoices: {}, useUp: [] }, ...o });
const man = { sex: 'male', ageYears: 34, heightCm: 180, weightKg: 92, bodyFatPct: 25, goalWeightKg: 82, goalBodyFatPct: 13, trainingState: 'consistent', activityLevel: 'light', route: 'lean' };
const woman = { sex: 'female', ageYears: 41, heightCm: 165, weightKg: 74, bodyFatPct: 34, goalWeightKg: 64, goalBodyFatPct: 26, trainingState: 'new', activityLevel: 'sedentary', trainingChoice: 'yes', route: 'lean' };
const gainer = { sex: 'male', ageYears: 22, heightCm: 183, weightKg: 66, bodyFatPct: 12, goalWeightKg: 80, goalBodyFatPct: 13, trainingState: 'new', activityLevel: 'moderate', route: 'bulk' };
const SETS = [
  { name: 'man cut, 4-day plan first, defaults, back to the summary without picking', about: man, train: { days: 4, length: '8_weeks', volume: '12-16' }, food: base({}) },
  { name: 'man cut, 6-day plan first (same answers otherwise)', about: man, train: { days: 6, length: '8_weeks', volume: '12-16' }, food: base({}) },
  { name: '3-day plan first, then "Not right now" from the summary\'s Training row', about: { ...man, trainingEdit: 'no' }, train: { days: 3, length: '8_weeks', volume: '12-16' }, food: base({ freezerTubs: 30, potsChoice: 'fortnight', shopStore: 'aldi' }) },
  { name: 'no plan, training yes, then "Not right now" from the summary; 1 pot a week, Woolworths, Prep it', about: { ...woman, trainingEdit: 'no' }, food: base({ freezerTubs: 30, potsChoice: 'one', shopStore: 'woolworths', breakfastReady: 'prep' }) },
  { name: 'no plan, training yes: woman cut, vegetarian, nuts, skip mushroom, sleep moved, 4 meals, dessert 3 nights, no slow cooker', about: woman,
    food: base({ dietType: 'high_protein', dietPattern: 'vegetarian', allergies: ['Nuts', 'Kiwi'], skip: ['mushrooms', 'coriander'], keepLower: ['salt'], sleep: { bed: 1380, wake: 360, strictness: 'maximum', overrides: { lunch: '1:00 PM' } },
      mealsPerDay: 4, snackFrequency: '1', mealVariety: 'variety', snacks: { ticked: ['sn_banana', 'sn_greek_yog'], own: [{ name: 'Protein bar', kcal: 210, protein: 20, serve: '1 bar' }] },
      dessertFrequency: 'few_per_week', dessertDays: [1, 3, 5], slowCooker: 'none', blender: false, freezerTubs: 8, shopCountry: 'us', shopStore: null, breakfastReady: 'grab' }) },
  { name: 'man cut, 4-day plan first, Pick for me (OUR PICK), Aldi, small slow cooker and no oven', about: man, train: { days: 4, length: '8_weeks', volume: '12-16' },
    food: base({ slowCooker: '5l', oven: false, bigPot: false, blender: true, shopStore: 'aldi', picks: { saved: true, forMe: true, keys: [], ours: [], allergenOk: {}, versionChoices: {}, useUp: [] } }) },
  { name: 'man cut, 4-day plan first, no slow cooker and no oven: big pot only (5 Dec 2026)', about: man, train: { days: 4, length: '8_weeks', volume: '12-16' },
    food: base({ slowCooker: 'none', oven: false, bigPot: true }) },
  { name: 'man cut, 4-day plan first with Fewer exercises (Exercises, 6 Nov 2026)', about: man, train: { days: 4, length: '8_weeks', volume: '12-16', variety: 'fewer' }, food: base({}) },
  { name: 'man cut, 4-day plan first with More variety', about: man, train: { days: 4, length: '8_weeks', volume: '12-16', variety: 'variety' }, food: base({}) },
  { name: '5-day plan first: gainer, low appetite, picks + use-up, chest freezer, cook2, stock up', about: gainer, train: { days: 5, length: '12_weeks', volume: '8-12' },
    food: base({ dietType: 'custom', customMacros: { protein: 30, carbs: 45, fat: 25 }, mealsPerDay: 5, snackFrequency: '2', lowAppetite: true, dessertFrequency: 'every_night', dessertDays: [0, 1, 2, 3, 4, 5, 6],
      slowCooker: '7l_plus', slowCookerCount: 2, blender: true, freezerTubs: 60, potsChoice: 'fortnight', shopStore: 'other', breakfastReady: 'prep',
      picks: { saved: true, keys: [], ours: [], allergenOk: {}, versionChoices: {}, useUp: ['chicken', 'rice'] } }) },
  { name: 'no plan, not training: man, no snacks, skip sleep, pescatarian, weekly', about: { ...man, trainingChoice: 'no' },
    food: base({ dietType: 'low_carb', dietPattern: 'pescatarian', allergies: ['Shellfish'], sleep: { skipped: true }, mealsPerDay: 2, snackFrequency: '0', dessertFrequency: 'once_per_week', dessertDays: [6], freezerTubs: 30, potsChoice: 'two', shopCountry: 'uk', shopStore: null }) },
];

/** The workout plan built first: the page's answers through Days, How long, Volume and Refinements (defaults), then the build. */
const trainFirst = async (S) => {
  if (!S.train) return;
  const st = await WEB.trainingStart(S.about);
  const saved = { totalTrainingDays: S.train.days, programDuration: S.train.length, selectedEquipment: st.defaultEquipment, volumePreference: S.train.volume,
    refinementPresets: [], priorityMuscleGroups: [], auxiliaryMuscles: [], movementLimitations: [], ...(st.sex ? { gender: st.sex } : {}), includeDirectCore: true, repStyle: 'classic', exerciseVariety: S.train.variety || 'balanced', repProgression: S.train.progress || 'weight' };
  const w = await WEB.buildProgramFrom(S.about, saved, { daysTouched: false, timeTouched: false, hadWeek: false, varies: false, days: null, selected: S.train.days, time: null });
  S.food.plan = { program: w.program, totalTrainingDays: S.train.days };
};

const pick3 = async (S) => {
  // The picks sets: the first three mains and the first breakfast the picker shows, or "Pick for me"
  // (the recommended number of mains, ticked on the dinner tab, OUR PICK) and the first breakfast.
  if (!S.food.picks.saved) return;
  const v = await WEB.mealView(S.about, S.food, 'picks');
  const mainsTabs = v.picker.tabs.filter((t) => t.shelf === 'lunch' || t.shelf === 'dinner');
  const bf = v.picker.tabs.find((t) => t.shelf === 'breakfast');
  const bfKeys = bf ? [`breakfast|${bf.lists.top[0]}`] : [];
  if (S.food.picks.forMe) {
    resetClock();
    const chosen = await WEB.pickForMeView(S.about, S.food, v.picker.mainsRec);
    const home = mainsTabs.find((t) => t.shelf === 'dinner') || mainsTabs[0];
    S.food.picks.keys = [...chosen.map((s) => `${home ? home.planSlot : 'dinner'}|${s}`), ...bfKeys];
    S.food.picks.ours = chosen;
    if (!chosen.length) throw new Error('Pick for me chose nothing');
    return;
  }
  const mains = mainsTabs[0];
  S.food.picks.keys = [...mains.lists.top.slice(0, 3).map((s) => `${mains.planSlot}|${s}`), ...bfKeys];
};

const dayView = (plan) => Object.keys(plan.dailyMeals).sort().map((d) => ({ d, meals: plan.dailyMeals[d].meals.map((m) => [m.type, m.time, m.curated_meal_slug, m.plate_id ?? null, m.name, Math.round(m.calories), Math.round(m.macros.protein), Math.round(m.macros.carbs), Math.round(m.macros.fat)].join('|')) }));
const totals = (report) => report.days.map((x) => [x.date, Math.round(x.kcal), Math.round(x.protein)].join('|'));
let fails = 0;
for (const S of SETS) {
  const lines = [];
  try {
    resetClock(); await trainFirst(S);
    resetClock(); await pick3(S);
    resetClock();
    const w = await WEB.buildMeals(S.about, S.food);
    resetClock();
    const a = await APPRUN(WEB.lockProfileFor(S.about), S.about, S.food);
    const cmp = (label, x, y) => { const sx = JSON.stringify(x), sy = JSON.stringify(y); if (sx !== sy) lines.push(`${label}: web ${sx.slice(0, 300)} | app ${sy.slice(0, 300)}`); };
    // What calories count, the summary's Training row, and the steps the questions number themselves by.
    resetClock();
    const sm = (await WEB.mealView(S.about, S.food, 'summary')).summary;
    const webTraining = { minutes: sm.answers.trainingMinutesPerWeek ?? null, sessions: sm.answers.trainingSessionsPerWeek ?? null };
    cmp('training counted', webTraining, a.training);
    cmp('batch settings', await WEB.batchSettingsNow(), a.batch);
    const webSteps = (await WEB.mealView(S.about, S.food, 'active')).trainingKnown;
    cmp('training question skipped', webSteps, !a.steps.includes('N4bTraining'));
    cmp('days', dayView(w.plan), dayView(a.plan));
    // The summary's favourites carousel: the real look-ahead (pickTurns), each main's turn and OUR PICK.
    cmp('summary look-ahead', sm.turns && { pots: sm.turns.potsThisWeek, turns: sm.turns.turns.map((t) => [t.slug, t.week, t.ours]) }, a.turns && { pots: a.turns.potsThisWeek, turns: a.turns.turns.map((t) => [t.slug, t.week, t.ours]) });
    cmp('start waits for the cook', w.plan.startPending, a.plan.startPending ?? null);
    cmp('totals', totals(w.report), totals(a.report));
    cmp('targets', w.report.targets, a.report.targets);
    cmp('cooks', w.cooks.map((c) => [c.date, c.pots.map((p) => p.name + ' x' + p.tubs)]), (a.plan.batch?.cookDays ?? []).filter((c) => (c.pots ?? []).length).sort((x, y) => (x.date < y.date ? -1 : 1)).map((c) => [c.date, c.pots.map((p) => p.name + ' x' + p.tubs)]));
    cmp('shopping', w.grocery.rows.map((r) => [r.key, r.name, r.amount, r.category]), a.grocery.map((r) => [r.key, r.name, r.amount, r.category]));
    say(`${lines.length ? 'DIFF' : 'same'}  ${S.name}: training ${sm.labels.training} (${a.training.minutes ?? '-'} min, ${a.training.sessions ?? '-'} sessions), ${w.report.targets.kcal} kcal; ${w.report.counts.meals} meals, ${w.cooks.length} cook(s), ${w.grocery.rows.length} shopping rows, ${sm.turns ? sm.turns.turns.length + ' favourites (' + sm.turns.turns.filter((t) => t.ours).length + ' ours)' : 'no look-ahead'}, app steps ${a.steps.length}${a.steps.includes('N4bTraining') ? '' : ' (no N4bTraining)'}`);
  } catch (e) {
    lines.push('threw ' + (e?.stack || e));
  }
  for (const l of lines) { fails++; say('  ' + l); }
}
say(fails ? `${fails} difference(s)` : 'parity OK: the page builds the same week as the app');
process.exit(fails ? 1 : 0);
