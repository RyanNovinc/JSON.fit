// The /try/ page's seven questions (13 Dec 2026, "The wall") as the app's inputs.
//
// The page asks goal, sex, age/height/weight, gym days, lifting experience, diet + allergies,
// then the mains. Everything it no longer asks keeps the value a person tapping straight
// through the app would leave (the same defaults the Coast MCP server uses, coast-mcp
// src/engine.ts aboutFrom / savedTraining / daysWeek / foodFrom): typical body fat for their
// sex, the route's own goal, moderate activity, 8 weeks, Let Coast decide on meals and snacks,
// the kitchen screen's first-visit tiles (medium slow cooker, fridge freezer), no dessert,
// Australia with "Somewhere else" as the store, then the app's meal picks flow.
// @ts-nocheck

import { spreadFor } from 'APP_DIR/src/utils/trainingWeek';
import { blockWeekCount } from 'APP_DIR/src/utils/planOverview';

type Answers = {
  goal: 'lose_fat' | 'build_muscle' | 'build_lean';
  sex: 'male' | 'female';
  age: number;
  height_cm: number;
  weight_kg: number;
  training_days: number;
  experience: 'new' | 'returning' | 'consistent' | 'advanced';
  diet: 'any' | 'pescatarian' | 'vegetarian' | 'vegan';
  allergies: string[];
  picks?: string[];
};

const ROUTE = { lose_fat: 'lean', build_muscle: 'bulk', build_lean: 'capped' };
export const ALLERGIES = ['Nuts', 'Shellfish', 'Dairy', 'Eggs', 'Gluten/Wheat', 'Soy', 'Fish', 'Sesame'];
const EXPERIENCE = ['new', 'returning', 'consistent', 'advanced'];
const DIETS = ['any', 'pescatarian', 'vegetarian', 'vegan'];

/** Only what the page can send, clamped to the app's own ranges. */
export function cleanAnswers(x: any): Answers {
  const n = (v: any, lo: number, hi: number, d: number) => {
    const k = Number(v);
    return Number.isFinite(k) ? Math.min(hi, Math.max(lo, k)) : d;
  };
  return {
    goal: ROUTE[x?.goal] ? x.goal : 'lose_fat',
    sex: x?.sex === 'female' ? 'female' : 'male',
    age: Math.round(n(x?.age, 16, 80, 30)),
    height_cm: Math.round(n(x?.height_cm, 130, 220, 176)),
    weight_kg: Math.round(n(x?.weight_kg, 35, 250, 77) * 10) / 10,
    training_days: Math.round(n(x?.training_days, 2, 6, 4)),
    experience: EXPERIENCE.includes(x?.experience) ? x.experience : 'consistent',
    diet: DIETS.includes(x?.diet) ? x.diet : 'any',
    allergies: ALLERGIES.filter((a) => (x?.allergies ?? []).includes(a)),
    picks: [...new Set<string>((x?.picks ?? []).map(String).filter((s: string) => /^[a-z0-9_]{2,80}$/.test(s)))].slice(0, 12),
  };
}

export function makeQuick(E: any) {
  function aboutFrom(a: Answers) {
    const d = E.defaults(a.sex, a.height_cm, a.weight_kg);
    const goalBf = d.goalBodyFatPct;
    return {
      sex: a.sex,
      ageYears: a.age,
      heightCm: a.height_cm,
      weightKg: a.weight_kg,
      bodyFatPct: d.bodyFatPct,
      goalWeightKg: E.goalWeightAt(a.sex, a.height_cm, a.weight_kg, goalBf),
      goalBodyFatPct: goalBf,
      trainingState: a.experience,
      activityLevel: 'moderate',
      trainingChoice: 'yes',
      route: ROUTE[a.goal],
    };
  }
  function savedTraining(a: Answers, st: any) {
    return {
      totalTrainingDays: a.training_days,
      programDuration: '8_weeks',
      selectedEquipment: st.defaultEquipment,
      volumePreference: st.recommendedVolume,
      refinementPresets: [],
      priorityMuscleGroups: [],
      auxiliaryMuscles: [],
      movementLimitations: [],
      gender: st.sex,
      includeDirectCore: true,
      repStyle: 'classic',
      repProgression: st.newProgression,
      exerciseVariety: 'balanced',
    };
  }
  /** Q3DaysPerWeek's first-run save: the usual spread for the days answered. */
  const daysWeek = (a: Answers) => [{ kind: 'days', input: { daysTouched: false, timeTouched: false, hadWeek: false, varies: false, days: null, selected: a.training_days, time: null } }];
  function foodFrom(a: Answers, program: any | null, picks: string[]) {
    return {
      dietType: 'balanced',
      dietPattern: a.diet,
      allergies: [...a.allergies],
      skip: [],
      keepLower: [],
      sleep: { bed: 22 * 60 + 30, wake: 6 * 60 + 30, strictness: 'moderate', overrides: {} },
      mealsDecide: true,
      dessertFrequency: '0',
      dessertDays: [],
      slowCooker: '5_6l',
      slowCookerCount: 1,
      oven: true,
      bigPot: true,
      fryingPan: true,
      blender: false,
      freezerTubs: 16,
      shopCountry: 'au',
      shopStore: 'other',
      week: daysWeek(a),
      mealPicks: { m: [...picks] },
      plan: program ? { program, totalTrainingDays: Number(program.days_per_week) || undefined } : null,
    };
  }

  // The program for the training answers, kept between the picker and the build (same answers, same program).
  let lastProgram: { key: string; out: any } | null = null;
  async function programFor(a: Answers) {
    const key = JSON.stringify([a.sex, a.age, a.height_cm, a.weight_kg, a.goal, a.training_days, a.experience]);
    if (lastProgram?.key === key) return lastProgram.out;
    const about = aboutFrom(a);
    const st = await E.trainingStart(about);
    const out = await E.buildProgramFrom(about, savedTraining(a, st), daysWeek(a));
    lastProgram = { key, out };
    return out;
  }

  /** Pick your mains: the list in macro-fit order, the recommended count, and Pick for me around `have`. */
  async function quickMains(input: any, have: string[] = []) {
    const a = cleanAnswers(input);
    const prog = await programFor(a);
    const r = await E.mealPicksMains(aboutFrom(a), foodFrom(a, prog.program, []), have);
    const byId = new Map(r.items.map((i: any) => [i.id, i]));
    return {
      target: r.target,
      chosen: r.chosen,
      items: r.fit.map((id: string) => byId.get(id)).filter(Boolean).map((i: any) => ({ id: i.id, name: noDash(i.name), kcal: i.kcal, protein: i.protein, flag: i.flag || null })),
    };
  }

  /** The whole plan: route, program, meals, and what the page draws. */
  async function quickBuild(input: any) {
    const a = cleanAnswers(input);
    const about = aboutFrom(a);
    const route = await E.buildRoute(about);
    const prog = await programFor(a);
    const meals = await E.buildMeals(about, foodFrom(a, prog.program, a.picks ?? []));
    const storage: Record<string, string> = { ...(prog.passStorage ?? {}), ...(meals.passStorage ?? {}) };
    if (!meals.passStorage?.['@training_week']) delete storage['@training_week'];
    return {
      answers: a,
      engine: E.version(),
      about: { goalWeightKg: about.goalWeightKg, goalBodyFatPct: about.goalBodyFatPct },
      route: { phase: route.phase, phases: (route.phases ?? []).map((p: any) => ({ kind: p.kind, title: p.title })) },
      meals: mealsView(meals),
      training: trainingView(prog),
      storage,
    };
  }
  /** The days screen's week dots: Q3DaysPerWeek's usual spread for each count (0 = Sunday). */
  const quickDays = () => Object.fromEntries([2, 3, 4, 5, 6].map((n) => [n, spreadFor(n)]));
  return { quickMains, quickBuild, quickDays, programFor, aboutFrom, foodFrom };
}

const noDash = (s: any) => String(s ?? '').replace(/\s*[—–]\s*/g, ', ');
const METHOD: any = { slow_cooker: 'Slow cooker', oven: 'Oven', stovetop: 'Stovetop', stove: 'Stovetop', no_cook: 'No cook', pressure_cooker: 'Pressure cooker' };
const method = (m: string) => METHOD[m] ?? (m ? m[0].toUpperCase() + m.slice(1).replace(/_/g, ' ') : '');
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dow = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay();
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The week as the result draws it (the engine's own numbers, rounded only for display). */
function mealsView(m: any) {
  const t = m.report.targets;
  const avg = m.report.avg;
  const rep = new Map<string, any>((m.report.days ?? []).map((d: any) => [d.date, d]));
  const dates = Object.keys(m.plan.dailyMeals).sort();
  const slugByName = new Map<string, string>();
  for (const d of dates) for (const x of m.plan.dailyMeals[d].meals) if (x.name && x.curated_meal_slug && !slugByName.has(x.name)) slugByName.set(x.name, x.curated_meal_slug);
  // A pot's recipe id; else the day's meal with its name (a swapped side renames it: "Lentil Ragu Pasta with rice").
  const potSlug = (p: any): string | null => {
    if (typeof p.recipe === 'string' && p.recipe) return p.recipe;
    if (slugByName.has(p.name)) return slugByName.get(p.name)!;
    for (const [n, sl] of slugByName) if (n.startsWith(p.name + ' ')) return sl;
    return null;
  };
  const cooks: any[] = [];
  for (const c of m.cooks ?? []) {
    (c.pots ?? []).forEach((p: any, i: number) => {
      cooks.push({ day: DAY_LONG[dow(c.date)], date: c.date, name: noDash(p.name), slug: potSlug(p), method: method(p.method), tubs: p.tubs, fridge: p.toFridge, freezer: p.toFreezer, handsOn: i === 0 ? c.handsOnMinutes ?? null : null, potsInCook: c.pots.length });
    });
  }
  return {
    headline: noDash(m.week?.headline ?? ''),
    kcal: Math.round(t.kcal),
    protein: Math.round(t.protein),
    avgKcal: Math.round(avg.kcal),
    avgProtein: Math.round(avg.protein),
    counts: m.report.counts,
    picked: m.mealPicks?.picks?.m ?? [],
    cooks,
    days: dates.map((d) => {
      const r = rep.get(d) || {};
      const rows: any[] = m.dayRows?.[d] ?? [];
      return {
        date: d,
        name: DAY[dow(d)],
        kcal: Math.round(r.kcal ?? 0),
        protein: Math.round(r.protein ?? 0),
        meals: m.plan.dailyMeals[d].meals.map((x: any) => {
          const row = rows.find((y) => y.id === x.id);
          return {
            name: noDash(row?.name ?? x.name),
            time: String(x.time ?? '').replace(/\s?(AM|PM)$/i, ''),
            tag: row?.qualifiers?.length ? row.qualifiers.map((q: string) => cap(q.toLowerCase())).join(' · ') : x.tubFrom ? cap(x.tubFrom) : '',
            kcal: Math.round(x.calories ?? 0),
            protein: Math.round(x.macros?.protein ?? 0),
            slug: x.curated_meal_slug ?? null,
            photo: row?.photo ?? null,
          };
        }),
      };
    }),
  };
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
function repsLabel(reps: any): string {
  const parts = String(reps).split(',').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return String(reps);
  if (parts.every((p) => p === parts[0])) return parts[0];
  return `${parts[0]}-${parts[parts.length - 1]}`;
}
/** "8-Week Upper Lower Upper Lower Program" -> "Upper Lower". */
function shortName(full: string): string {
  let s = String(full || '').replace(/^\s*\d+[- ](Week|Month|Year)s?\s+/i, '').replace(/\s+Program\s*$/i, '').trim();
  const w = s.split(/\s+/);
  if (w.length % 2 === 0 && w.length >= 2) {
    const h = w.length / 2;
    if (w.slice(0, h).join(' ') === w.slice(h).join(' ')) s = w.slice(0, h).join(' ');
  }
  return s.replace(/\s[xX](\d)\b/, ' ×$1');
}

function deloadWeeks(program: any): number[] {
  const out: number[] = [];
  let at = 0;
  for (const b of program?.blocks ?? []) {
    for (const w of b.deload_weeks ?? []) out.push(at + Number(w));
    at += blockWeekCount(b.weeks);
  }
  return out;
}

function trainingView(p: any) {
  const v = p.views;
  return {
    name: shortName(p.program.routine_name || v.name),
    fullName: p.program.routine_name,
    days: Number(p.program.days_per_week) || v.sessions.length,
    weeks: v.totalWeeks,
    // Every block's deload weeks, counted from the program's first week (blockWeekCount, as the blocks screen counts).
    deloads: deloadWeeks(p.program),
    weekMinutes: v.sessions.reduce((t: number, s: any) => t + (Number(s.minutes) || 0), 0),
    sessions: v.logs.map((l: any, i: number) => ({
      name: l.name,
      minutes: v.sessions[i]?.minutes ?? l.paces?.moderate ?? null,
      exercises: l.exercises.map((e: any) => ({
        name: e.name,
        sets: e.sets,
        reps: repsLabel(e.reps),
        rir: e.rirSummary || null,
        rest: e.rest?.moderate ? clock(e.rest.moderate) : null,
      })),
    })),
  };
}
