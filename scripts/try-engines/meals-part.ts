// Meals for the /try/ page: the app's meal questions, the meal picker, the
// build and its results, all from the app's own code. See entry.ts.
// @ts-nocheck
//
// ONE PATH, THE APP'S (26 Oct 2026). Every view and the build itself replay the
// answers through the same storage writes the app's screens make, in the
// app's order, then read back what each screen reads:
//
//   RouteScreen lock-in (saveGoalsProfile + replanRoute('lock'), the profile
//     as the route left it: no activity or training sessions yet)
//   the workout plan, when one was built first (the finish line's "Next: my
//     training"): the importer's addRoutine and WorkoutBuildScreen's
//     syncCaloriesToTrainingDays(days, program), sessions and minutes
//   continueNutritionFlow (routeNutritionSeed + the profile's sex, height,
//     weight, merged into the draft) and beginNutritionSteps (the plan's
//     sessions and minutes a week saved; N4bTraining left out when known)
//   N4Activity, N4bTraining (no plan only), N5DietType, N5aDietPattern, N5bAllergies,
//   N5dSkipFoods, N5eKeepLower, N5cSleep, N6MealsSnacking, N6gSnacks (My
//   foods), N6eAppetite, N6aDessert, the meal prep part (picking flow, 4 Dec
//   2026): N6kKitchen, N6jCooking, N6hShopStore, then N6iBreakfastReady (each
//   one's handleNext, with useTubsPerDay and useSaveBatchSettings as the
//   screens run them), the flow's end (nutritionFlowEnd: planDuration 7,
//   finalizeNutrition), CuratedFavorites (Save, with "Pick for me" mains
//   saved as OUR PICK; use-up ticks are saved as they are tapped), NutritionSummary
//   ("Build my meal plan": finalizeNutrition again), then MealBuildScreen's
//   generateMealPlanFromStorage with the arguments a first build passes.
//
// Nothing is defaulted here that the app would ask: an unanswered question is
// unanswered in storage too. scripts/try-engines/parity.mjs checks this file
// against an independent transcription of the screens.

import { CURATED_MEALS } from 'APP_DIR/src/data/curated_meals';
import { offeredMeals, hidesBlenderMeals, splitQuickOrMadeAhead } from 'APP_DIR/src/utils/offeredMeals';
import { activeDietPattern } from 'APP_DIR/src/utils/dietPattern';
import { mealsForSlots, emptyFilter } from 'APP_DIR/src/utils/curatedShelves';
import { buildTabs, slotsForTab, tabId, tabLabel, tabSlot, scopeKey, unscopeKey } from 'APP_DIR/src/utils/basketCheck';
import {
  batchMainsOnly, recommendedMainPicks, recommendMainsLine, mainPicksWhy, DIET_PATTERN_OPTIONS, KEEP_LOWER_OPTIONS, KEEP_LOWER_HELP,
  asksAppetite, withLowAppetite, COOKER_COUNTS, tubsPerDayForKcal, toBatchSettings, withSlowCookerEquipment,
  dietPatternLabel, keepLowerLabel, hasLowAppetite,
  KITCHEN_TOOLS, KITCHEN_COOKER_SIZES, KITCHEN_FREEZERS, KITCHEN_POT_LINE, kitchenCookerLine, kitchenLabel,
  POTS_OPTIONS, potsChoiceBlockedReason, potsChoiceOf, potsChoiceSub, potsForChoice, recommendedPotsChoice, withPotsChoice, potsChoiceLabel,
} from 'APP_DIR/src/utils/batchSetup';
import { DEFAULT_BATCH_SETTINGS } from 'APP_DIR/src/utils/tubInventory';
import { mealsCookable } from 'APP_DIR/src/utils/mealGenerator/tubPlanner';
import { pickTurns, pickForMe, turnTag } from 'APP_DIR/src/utils/mealGenerator/pickTurns';
import { loadMealPromptInputs, deriveTargets } from 'APP_DIR/src/utils/mealPlanPromptV2';
import { fitOrder } from 'APP_DIR/src/utils/mealGenerator/batchPlan';
import { SHOP_COUNTRIES, SHOP_STORE_ANSWERS, setShopChoice, shopPickSeed, hydrateShopStore, shopChoiceText, mealStoreNote, getShopStore } from 'APP_DIR/src/utils/shopStore';
import { hydrateRegionChoice, deviceRegionChoice } from 'APP_DIR/src/data/storeHints';
import { BREAKFAST_READY_OPTIONS, setBreakfastReady, hydrateBreakfastReady, getBreakfastReady, orderCuratedBreakfasts } from 'APP_DIR/src/utils/breakfastReady';
import { hydrateRiceChoice } from 'APP_DIR/src/utils/riceChoice';
import { loadTrainingWeek, updateTrainingWeek, daysScreenPatch } from 'APP_DIR/src/utils/trainingWeek';
const AsyncStorage = require('@react-native-async-storage/async-storage');
import { withoutPotTag } from 'APP_DIR/src/utils/tubMealName';
import { weekFitData } from 'APP_DIR/src/components/nutrition/WeekFit';
import { weekPlates } from 'APP_DIR/src/utils/weekPlates';
import { MEAL_IMAGES } from 'APP_DIR/src/assets/mealImages';
import { pendingDayLabel } from 'APP_DIR/src/utils/startWhenReady';
import { generateMealPlanFromStorage, checkFixes, gapToShow, fixTitle, saveMealFixes, slotNoteWord, checkPicks, gapWhyLine, gapNoOptionsLine } from 'APP_DIR/src/utils/mealGenerator';
import { weekGrid, wallImages, batchBuildNote } from 'APP_DIR/src/utils/mealGenerator/display';
import { batchFoodViews, batchActive, cookableMainsOnly } from 'APP_DIR/src/utils/mealGenerator/batchPlan';
import { saveCuratedFavoritesV2, loadCuratedFavoritesV2 } from 'APP_DIR/src/utils/curatedFavoritesStorage';
import { updateFoodPrefs, loadFoodPrefs } from 'APP_DIR/src/utils/foodPrefs';
import { buildFoodCatalogue, popularFoods, browseFoods, searchFoods, skipVerdict, foodList, foodById } from 'APP_DIR/src/utils/foodSkip';
import { heroPlateId, cookingVariantId } from 'APP_DIR/src/utils/mealVersions';
import { plateImageFileOf } from 'APP_DIR/src/utils/plateImage';
import { myFoodPhotoFile } from 'APP_DIR/src/utils/mealCombos';
import {
  saveNutritionAnswers, loadNutritionAnswers, updateNutritionField, mergeNutritionAnswers, resolveNutritionAnswers, saveMealTimesAnswer,
  trainingDaysFromProgram,
} from 'APP_DIR/src/utils/nutritionQuestionnaireStorage';
import { routeNutritionSeed } from 'APP_DIR/src/utils/routeNutritionSeed';
import { saveGoalsProfile, loadGoalsProfile, updateGoalsProfileField } from 'APP_DIR/src/utils/goalsProfileStorage';
import { replanRoute } from 'APP_DIR/src/utils/phaseJourney';
import { derivePhase } from 'APP_DIR/src/utils/goalsProfile';
import { dietSplitPreview, phasePhrase, finalizeNutrition, resolvePlanMacros } from 'APP_DIR/src/utils/nutritionMacros';
import { trainingTimeLabel, DEFAULT_TRAINING_MINUTES } from 'APP_DIR/src/utils/phasePrescription';
import { syncCaloriesToTrainingDays, loadPlanMinutesPerWeek, loadPlanSessionsPerWeek } from 'APP_DIR/src/utils/trainingDaysSync';
import { deriveDayMealTimes, mealWindow } from 'APP_DIR/src/utils/mealDayTimes';
import { planMainSlots } from 'APP_DIR/src/utils/mealPlanPromptV2';
import { WorkoutStorage } from 'APP_DIR/src/utils/storage';
import { SNACK_SEEDS, SNACK_GROUP_LABELS, DEFAULT_TICKED_SNACKS } from 'APP_DIR/src/data/snackChecklist';
import {
  myFoodAllergenHit, myFoodFromSnackSeed, recommendedSnackPicks, snackPicksWhy, snacksPerDayFromAnswer, pickCountLine,
  tickSeed, untick, newCustomFood, sanitizeMyFoods, checklistSnackSeeds,
} from 'APP_DIR/src/utils/myFoods';
import { snackTileGroups, snackTileNumber, snackTilePhotoFile } from 'APP_DIR/src/utils/snackTiles';
import { snackSeed } from 'APP_DIR/src/data/snackChecklist';
import { allergenCatch, checkableAllergies, versionClashes, allergenList } from 'APP_DIR/src/utils/allergenCatch';
import { unlabelledAllergies } from 'APP_DIR/src/utils/allergenMatch';
import { getVariantChoices, setVariantChoice } from 'APP_DIR/src/utils/variantChoices';
import { goalShelf, goalShelfCopy, goalShelfKind, withoutShelf, tubMacros, isSoup, hasOvenVersion } from 'APP_DIR/src/utils/mainsShelves';
import { lowSaltShelf, wantsLowSalt, withPlanSwaps } from 'APP_DIR/src/utils/lowSalt';
import { quickFoods, rankUseUp, usesLabel, fillFromUseUp, AISLES, aisleOf, saveUseUp, clearUseUp, recordPicks } from 'APP_DIR/src/utils/useUp';
import { orderBySkips } from 'APP_DIR/src/utils/foodSkip';
import { batchWeekList } from 'APP_DIR/src/utils/batchWeekList';
import { prepSessionFromCook } from 'APP_DIR/src/utils/buildPrepSession';
import { bookedByPot } from 'APP_DIR/src/utils/cookSession';
import { resolveGroceryInputs } from 'APP_DIR/src/utils/groceryState';
import { CATEGORY_ORDER, CATEGORY_NAMES } from 'APP_DIR/src/utils/groceryModel';
import { INGREDIENTS } from 'APP_DIR/src/data/ingredients';
import { BATCH_LIBRARY, BATCH_PLANNER } from 'APP_DIR/src/config/featureFlags';
// Coast MCP (12 Dec 2026, app release/1.0.48 ff3127ce): Let Coast decide and the meal picks flow.
import { MEAL_PICKS } from 'APP_DIR/src/config/featureFlags';
// utils/decideEatingAnswers imports toHours from a component file (PlanInstruments.tsx, which pulls in
// icons and fonts), so its two functions are transcribed below over the app's own decideEating.
import { decideEating } from 'APP_DIR/src/utils/decideEating';
import { isBreakfastMeal, isDessertMeal } from 'APP_DIR/src/utils/offeredMeals';
import { skipHitFor } from 'APP_DIR/src/utils/foodSkip';
import { isPotMain } from 'APP_DIR/src/utils/mainsShelves';
import { tubsPerDayOf } from 'APP_DIR/src/utils/batchSetup';
import { eatingName } from 'APP_DIR/src/data/batchAddOns';
import { tubSideLabel } from 'APP_DIR/src/utils/tubSizes';
import { pickForMeWithWhy } from 'APP_DIR/src/utils/mealGenerator/pickTurns';
import { batchAddOn, addOnAsMyFood } from 'APP_DIR/src/data/batchAddOns';
import { fruitOnShelf, isShelfFruit, shelfMonth } from 'APP_DIR/src/data/fruitShelf';
import { SMOOTHIE_ID, VEG_SIDE_IDS, pickFruitForMe, pickVegForMe, recommendedProducePicks } from 'APP_DIR/src/utils/fruitVegPicks';
import { clearNotThisWeek } from 'APP_DIR/src/utils/foodPrefs';
import { loadFavoriteSlugs } from 'APP_DIR/src/utils/recipeFavorites';
import {
  dessertPicks, mainsWhy, PICK_MAX, pickProteinFirst, safeFirst, pickSnacks, snackPicks, snackProteinGap, VARIETY_BREAKFASTS, varietyMains,
} from 'APP_DIR/src/utils/mealPicks';
// Nutrition home, Shop · Prep · Eat (8 Dec 2026) and the shopping list it opens: the app's own helpers.
import { homeFlow, heroMealIndex, itemsLine } from 'APP_DIR/src/utils/nutritionHomeFlow';
import { weekFanFiles, cookPotFiles, prepGroupFiles } from 'APP_DIR/src/utils/homeFlowPhotos';
import { comboIndex, comboMeal, mealPhotoFile } from 'APP_DIR/src/utils/mealCombos';
import { isMakeItMeal, makeItFoodResolver, makeItLabel, makeItLines } from 'APP_DIR/src/utils/makeIt';
import { dayTarget } from 'APP_DIR/src/utils/dayTotals';
import { isStartPending } from 'APP_DIR/src/utils/startWhenReady';
import { todayShort } from 'APP_DIR/src/utils/todayLabel';
import { groceryTickCount, groceryTickCountBySection, prepBatches, prepMakespan, formatPrepTime } from 'APP_DIR/src/utils/weekJobs';
import { buildPrepSession } from 'APP_DIR/src/utils/buildPrepSession';
import { applyOverlay, groceryTotals } from 'APP_DIR/src/utils/groceryModel';
import { effectiveStore, shopChoiceFlag, shopChoiceLabel, rowForStore, notAtAldi, NOT_AT_ALDI_LABEL } from 'APP_DIR/src/utils/shopStore';
import { getRegionChoice } from 'APP_DIR/src/data/storeHints';
import { haveSome } from 'APP_DIR/src/utils/useUp';
import { labelReminderFor } from 'APP_DIR/src/utils/labelReminder';
import { loadMyAllergies } from 'APP_DIR/src/utils/myAllergies';
import { mealsForLine } from 'APP_DIR/src/utils/groceryIngredient';
import { shortDay } from 'APP_DIR/src/utils/groceryEngine';

// ---------------------------------------------------------------------------
// The route helpers live in entry.ts (RouteScreen's planProfileFor etc.).
// ---------------------------------------------------------------------------
let R: any = null;
function initMeals(route: any) {
  R = route;
}

/** The meal flow, in the app's order (nutritionSteps.NUTRITION_STEPS with the flags on), then the picker, the summary and the build. */
const ORDER = [
  'active', 'sessions', 'diettype', 'meat', 'allergies', 'skip', 'keeplower', 'sleep', 'eat', 'snacks', 'appetite',
  'dessert', 'kitchen', 'cooking', 'shop', 'breakfast', 'picks', 'summary', 'build',
];
const before = (a: string, b: string) => ORDER.indexOf(a) < ORDER.indexOf(b);

/** CuratedFavoritesScreen effortMinutes / ingredientCount (private there). */
function effortMinutes(m: any): number {
  const method: any = m.methods?.[0];
  return method?.time_active_minutes ?? method?.time_total_minutes ?? 0;
}
function ingredientCount(m: any): number {
  if (m.custom) return m.custom_ingredients?.length ?? 0;
  const ids = new Set<string>();
  const add = (arr: any[] | undefined) => (arr ?? []).forEach((i: any) => i?.ingredient_id && ids.add(i.ingredient_id));
  add(m.base_ingredients);
  const variants: any[] = m.sauce_variants ?? [];
  const dv = variants.find((v) => v.is_default) ?? variants[0];
  if (dv) add(dv.ingredients);
  add(m.methods?.[0]?.ingredients);
  add(m.plates?.[0]?.additional_ingredients);
  return ids.size;
}
const HEAT = ['stovetop', 'oven', 'slow_cooker', 'microwave'];

/** N5cSleepScreen clockUpper: the stored "10:30 PM" shape from minutes on its axes. */
function clockUpper(m: number) {
  const d = ((m % 1440) + 1440) % 1440;
  const h = Math.floor(d / 60);
  return `${h % 12 || 12}:${String(d % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** questionnaireRouting.profileNutritionFields (private there), verbatim. */
function profileNutritionFields(profile: any): Record<string, any> {
  const out: Record<string, any> = {};
  if (profile.sex) out.gender = profile.sex;
  if (profile.heightCm != null) out.height = profile.heightCm;
  if (profile.currentWeightKg) out.weight = profile.currentWeightKg;
  return out;
}

// ---------------------------------------------------------------------------
// The replay
// ---------------------------------------------------------------------------

/**
 * The profile RouteScreen has saved when the route locks: the route's answers
 * (entry.ts planProfileFor), and no activity or training sessions, which the
 * route never asks (N4Activity and N4bTraining write them next).
 */
function lockProfileFor(about: any) {
  const p: any = R.planProfileFor(R.goalsProfileFrom(about), about.route || 'lean', R.choiceOf(about));
  delete p.activityLevel;
  delete p.trainingSessionsPerWeek;
  delete p.trainingMinutesPerWeek;
  return p;
}

/** FreezerContext's settings: null until the first save, then what was read back (createSettingsQueue). */
let batchSettings: any = null;

/** useTubsPerDay, as a screen runs it on mount: the draft's calories, no pick. */
async function tubsPerDayNow(): Promise<number> {
  const draft = await loadNutritionAnswers();
  const profile = await loadGoalsProfile();
  const macros = resolvePlanMacros({ ...draft } as any, profile);
  const tpd = tubsPerDayForKcal(macros?.calories);
  return batchSettings?.tubsPerDayPick ?? tpd;
}

/** useTubsPerDay(answersSoFar, false): the calories rule only, a number picked on Profile ignored. */
async function kcalTubsPerDay(): Promise<number> {
  const draft = await loadNutritionAnswers();
  const profile = await loadGoalsProfile();
  return tubsPerDayForKcal(resolvePlanMacros({ ...draft } as any, profile)?.calories);
}

/** The in-memory settings the planner reads (shopStore, storeHints region, breakfastReady, riceChoice) as on a fresh install. */
function resetMemory() {
  hydrateShopStore('cw');
  hydrateRegionChoice(deviceRegionChoice());
  hydrateBreakfastReady(null);
  hydrateRiceChoice(null);
}

/** The kitchen answers (N6kKitchen's state): with no slow cooker and no big pot the oven stays on (5 Dec 2026). */
function kitchenOf(f: any) {
  const slow = !!f.slowCooker && f.slowCooker !== 'none';
  const pot = f.bigPot !== false;
  return { slow, cookerSize: f.slowCooker, n: slow ? f.slowCookerCount ?? 1 : 1, oven: f.oven !== false || (!slow && !pot), pot, pan: f.fryingPan !== false, blender: f.blender === true };
}

/** N6jCookingScreen's state from storage as it reads it: the calories rule, the kitchen and the choice shown. */
async function cookingState(f: any) {
  const kcalTpd = await kcalTubsPerDay();
  const tpdRule = kcalTpd ?? DEFAULT_BATCH_SETTINGS.tubsPerDay;
  const settings = batchSettings;
  const draft: any = (await loadNutritionAnswers()) ?? {};
  const cookerSize = draft.slowCooker ?? settings?.cookerSize ?? DEFAULT_BATCH_SETTINGS.cookerSize;
  const kitchen = {
    freezerTubs: draft.freezerTubs ?? settings?.freezerTubs ?? DEFAULT_BATCH_SETTINGS.freezerTubs,
    cookerCount: cookerSize === 'none' ? 0 : draft.slowCookerCount ?? (settings?.cookerCount || 1),
    kcalTpd: tpdRule,
  };
  const blocked = (c: string) => potsChoiceBlockedReason(c as any, kitchen);
  const recommended = recommendedPotsChoice(tpdRule);
  const saved = draft.potsChoice ?? settings?.potsChoice ?? (settings && draft.slowCooker ? potsChoiceOf(settings, tpdRule) : null);
  const choice = f.potsChoice ?? saved;
  const shown = choice && !blocked(choice) ? choice : kcalTpd != null ? recommended : null;
  return { kcalTpd, tpdRule, kitchen, blocked, recommended, shown, settings, draft };
}

/** useSaveBatchSettings. */
async function saveBatch(answers: any, tubsPerDay: number | null) {
  const next = toBatchSettings(answers, batchSettings, tubsPerDay ?? undefined);
  if (answers.shopCadence != null && answers.shopCadence !== next.cadence) await updateNutritionField('shopCadence', next.cadence);
  if (answers.stockUp && !next.stockUp) await updateNutritionField('stockUp', false);
  const ok = await WorkoutStorage.saveBatchSettings(next);
  if (ok) batchSettings = await WorkoutStorage.loadBatchSettings();
  return next;
}

/** MyFoodsContext's list (commit = WorkoutStorage.saveMyFoods). */
let myFoods: any[] = [];
async function commitMyFoods(next: any[]) {
  myFoods = next;
  await WorkoutStorage.saveMyFoods(next);
}

/** The picks the confirm sheet's Save keeps (handleConfirm's filter) as SlotPicks. */
function savedPicks(f: any, allMeals: any[]) {
  const p = f.picks || {};
  const allergies: string[] = Array.isArray(f.allergies) ? f.allergies : [];
  const ok = p.allergenOk || {};
  const vc = p.versionChoices || {};
  return (p.keys || [])
    .map((scoped: string) => scopedPick(scoped, p.ours || []))
    .filter((pk: any) => {
      const meal = allMeals.find((m) => m.slug === pk.slug);
      if (!meal) return true;
      if (ok[pk.slug]?.mode === 'anyway') return true;
      return plateClashesOf(meal, pk.plate_id ?? heroPlateId(meal), allergies, ok, vc).length === 0;
    });
}

/** The slots a batch main is picked under (CuratedFavoritesScreen MAINS_PICK_SLOTS). */
const MAINS_PICK_SLOTS = new Set<string>(['lunch', 'second_lunch', 'dinner', 'early_dinner']);
/** CuratedFavoritesScreen scopedPicks: a scoped key as a SlotPick; mains "Pick for me" chose carry ours: true. */
function scopedPick(scoped: string, ours: string[]) {
  const { slot, key } = unscopeKey(scoped);
  const ci = key.indexOf(':');
  const slug = ci === -1 ? key : key.slice(0, ci);
  const own = ours.includes(slug) && MAINS_PICK_SLOTS.has(slot) ? { ours: true as const } : {};
  return ci === -1 ? { slot, slug, ...own } : { slot, slug, plate_id: key.slice(ci + 1), ...own };
}

/** CuratedFavoritesScreen plateClashes: the person's allergies in one plate, as cooked. */
function plateClashesOf(meal: any, plateId: string, allergies: string[], allergenOk: any, versionChoices: any): string[] {
  if (!allergenCatch(meal, allergies, { variantChoice: versionChoices[meal.slug] })) return [];
  const ok = allergenOk[meal.slug];
  return versionClashes(
    meal,
    { plateId, variantId: cookingVariantId(meal, versionChoices[meal.slug]) },
    allergies,
    ok?.mode === 'leave_out' ? ok.leaveOut ?? [] : [],
  );
}

/** The picker's meal list (allMeals), as CuratedFavoritesScreen builds it. */
async function pickerMeals(answers: any) {
  const dietPattern = activeDietPattern(answers);
  const fav = await loadCuratedFavoritesV2();
  const noBlender = hidesBlenderMeals(answers, fav, batchSettings);
  // offeredMeals(dietPattern, noBlender) since app 1.0.48 (18 Nov 2026); before:
  // offeredMeals(batchLibrary, dietPattern, batchPlanner, noBlender). Its first
  // parameter has no default only in the new form.
  const offered = (offeredMeals as any).length >= 1 ? (offeredMeals as any)(dietPattern, noBlender) : (offeredMeals as any)(undefined, dietPattern, undefined, noBlender);
  // Picking flow (4 Dec 2026): mains this kitchen can't cook are not offered (the saved kitchen, or the answers).
  const kitchen = batchActive(answers, { batch: {} }) && BATCH_LIBRARY ? batchSettings ?? toBatchSettings(answers, null) : null;
  const kcal = resolvePlanMacros(answers, await loadGoalsProfile())?.calories ?? null;
  return kitchen ? cookableMainsOnly(offered, kitchen, kcal) : offered;
}

/** N4bTrainingScreen.handleNext: 'yes' counts the plan's minutes (else the no-plan default), 'no' counts none. */
async function saveTrainingAnswer(choice: any) {
  if (choice !== 'yes' && choice !== 'no') return;
  const planMin = await loadPlanMinutesPerWeek();
  const plan = planMin != null ? { minutes: planMin, sessions: await loadPlanSessionsPerWeek() } : null;
  const no = choice === 'no';
  const mins = no ? 0 : plan?.minutes ?? DEFAULT_TRAINING_MINUTES;
  const sess = no ? 0 : plan?.sessions ?? Math.round(DEFAULT_TRAINING_MINUTES / 60);
  await updateGoalsProfileField('trainingMinutesPerWeek', mins);
  await updateGoalsProfileField('trainingSessionsPerWeek', sess);
  await updateNutritionField('trainingMinutesPerWeek', mins);
  await updateNutritionField('trainingSessionsPerWeek', sess);
}

/**
 * Replays the answers up to (not including) `upto`, exactly as the screens
 * would have written them, starting from empty storage.
 */
async function replay(about: any, f: any, upto: string) {
  await R.wipe();
  resetMemory();
  batchSettings = null;
  myFoods = [];
  const reach = (s: string) => before(s, upto);

  // RouteScreen's lock-in: the profile as the route intake left it.
  const lockProfile: any = lockProfileFor(about);
  await saveGoalsProfile(lockProfile);
  await replanRoute('lock', { profile: lockProfile, route: 'balanced' });

  // The workout plan, built first from the finish line (f.plan: the page's
  // built program, as the importer parsed it). useWorkoutImport's
  // handleUnifiedMesocycleImport adds it as the routine; WorkoutBuildScreen's
  // hand-off saves its sessions and minutes a week for calories.
  const program = f.plan?.program;
  if (program) {
    await WorkoutStorage.addRoutine({ id: 'try-plan', name: program.routine_name, days: program.days_per_week || 5, blocks: program.blocks?.length || 0, data: program } as any);
    const builtDays = Number(program.days_per_week) || Number(f.plan.totalTrainingDays);
    if (builtDays > 0) await syncCaloriesToTrainingDays(builtDays, program);
  }

  // Q3DaysPerWeek's training week (f.week: its saves, as training-part applyWeek takes them). On a
  // phone it outlives the training build, so the meal day plans around the same days (12 Dec 2026).
  if (f.week) {
    await loadTrainingWeek();
    for (const op of Array.isArray(f.week) ? f.week : []) {
      if (op.kind === 'days') await updateTrainingWeek(daysScreenPatch(op.input));
      else if (op.kind === 'sheet') await updateTrainingWeek(op.patch);
    }
  }

  // continueNutritionFlow: the route's goal and rate, and the profile's facts, over the draft.
  const profile = await loadGoalsProfile();
  const seed = profile ? { ...routeNutritionSeed(profile), ...profileNutritionFields(profile) } : {};
  if (Object.keys(seed).length) await mergeNutritionAnswers(seed as any);
  // beginNutritionSteps: the plan's sessions (else the days answered) and its
  // minutes a week; with sessions known, N4bTraining is left out of the steps.
  let sessions: number | null = profile?.trainingSessionsPerWeek ?? null;
  if (sessions == null) sessions = await trainingDaysFromProgram();
  if (sessions != null) {
    await updateGoalsProfileField('trainingSessionsPerWeek', sessions);
    await updateNutritionField('trainingSessionsPerWeek', sessions);
  }
  const minutes: number | null = await loadPlanMinutesPerWeek();
  if (minutes != null) {
    await updateGoalsProfileField('trainingMinutesPerWeek', minutes);
    await updateNutritionField('trainingMinutesPerWeek', minutes);
  }
  const goal = (await loadNutritionAnswers())?.goal;
  const gaining = asksAppetite(goal);
  const ctx: any = { gaining, goal, trainingKnown: sessions != null };
  if (!reach('active')) return ctx;

  // N4Activity
  await updateGoalsProfileField('activityLevel', about.activityLevel);
  await updateNutritionField('activityLevel', about.activityLevel);
  if (!reach('sessions')) return ctx;
  // N4bTraining, in the flow only with no plan. Unanswered is unanswered in storage too.
  if (!ctx.trainingKnown) await saveTrainingAnswer(about.trainingChoice);
  if (!reach('diettype')) return ctx;
  // N5DietType
  await updateNutritionField('dietType', f.dietType);
  if (f.dietType === 'custom') await updateNutritionField('customMacros', f.customMacros);
  if (!reach('meat')) return ctx;
  // N5aDietPattern
  await updateNutritionField('dietPattern', f.dietPattern);
  if (!reach('allergies')) return ctx;
  // N5bAllergies
  await updateNutritionField('allergies', f.allergies || []);
  if (!reach('skip')) return ctx;
  // N5dSkipFoods
  await updateFoodPrefs({ skip: f.skip || [] });
  if (!reach('keeplower')) return ctx;
  // N5eKeepLower: skip means Nothing.
  await updateNutritionField('keepLower', f.keepLower ?? []);
  if (!reach('sleep')) return ctx;
  // N5cSleep: Continue saves; Skip writes nothing.
  const sl = f.sleep;
  if (sl && !sl.skipped) {
    await WorkoutStorage.saveSleepOptimizationResults({
      formData: { bedtime: clockUpper(sl.bed), wakeTime: clockUpper(sl.wake), optimizationLevel: sl.strictness },
      completedAt: new Date().toISOString(),
    } as any);
    if (Object.keys(sl.overrides || {}).length > 0) await saveMealTimesAnswer(sl.overrides);
  }
  if (!reach('eat')) return ctx;
  // N6MealsSnacking
  const SNACK_STYLE: any = { '0': "I don't snack", '1': 'Occasional snacker', '2': 'Occasional snacker', '3+': 'Frequent snacker', ai_decide: 'Let the plan decide' };
  // "Let Coast decide" (12 Dec 2026, pre-selected on a first visit): decideEatingFromAnswers' meals and
  // snacks; "I'll choose" saves the person's own. mealVariety moved to the meal picks flow (MEAL_PICKS).
  const decide = MEAL_PICKS_ON ? f.mealsDecide !== false : false;
  ctx.decide = decide;
  if (decide) {
    const d = await decideEatingFromAnswers({});
    await updateNutritionField('mealsPerDay', d.meals);
    await updateNutritionField('snackFrequency', d.snackFrequency);
    await updateNutritionField('snackingStyle', SNACK_STYLE[d.snackFrequency]);
  } else {
    // "I'll choose": no snack answer given takes the one tagged Recommended (Coast's own answer).
    const sf = MEAL_PICKS_ON && f.snackFrequency == null ? (await decideEatingFromAnswers({})).snackFrequency : f.snackFrequency;
    await updateNutritionField('mealsPerDay', f.mealsPerDay);
    await updateNutritionField('snackFrequency', sf);
    await updateNutritionField('snackingStyle', SNACK_STYLE[sf]);
  }
  if (MEAL_PICKS_ON) await updateNutritionField('mealsDecide', decide);
  else await updateNutritionField('mealVariety', f.mealVariety || 'balanced');
  if (!reach('snacks')) return ctx;
  // N6gSnacks (stepped over with no snacks a day): own foods as they were added, then the ticks on Continue.
  // Not in the flow with MEAL_PICKS (6 Dec 2026): the picks flow ticks the snacks.
  if (!MEAL_PICKS_ON && snacksPerDayFromAnswer(f.snackFrequency) !== 0) {
    for (const own of f.snacks?.own || []) {
      const food = newCustomFood(own);
      if (food) await commitMyFoods([...myFoods, food]);
    }
    // SnackChecklist.done: the ticked seeds among those offered (diet and allergies), in checklist order.
    const ticked = new Set<string>(f.snacks?.ticked || []);
    const offered = checklistSnackSeeds(activeDietPattern(await loadNutritionAnswers()), f.allergies || []);
    const want = new Set<string>(offered.map((s: any) => s.id).filter((id: string) => ticked.has(id)));
    let next = myFoods;
    for (const x of next) if (x.source !== 'custom' && x.kind !== 'breakfast' && snackSeed(x.seedId) && x.active && !want.has(x.id)) next = untick(next, x.id);
    for (const id of want) {
      const s = snackSeed(id);
      if (s) next = tickSeed(next, myFoodFromSnackSeed(s));
    }
    await commitMyFoods(next);
    await updateNutritionField('snackChecklistDone', true);
  }
  if (!reach('appetite')) return ctx;
  // N6eAppetite (gaining only)
  if (gaining) {
    const draft = await loadNutritionAnswers();
    await updateNutritionField('eatingChallenges', withLowAppetite(draft.eatingChallenges ?? [], !!f.lowAppetite));
    // Let Coast decide follows the appetite answer (N6eAppetiteScreen, 12 Dec 2026).
    if ((await loadNutritionAnswers()).mealsDecide === true) await saveDecidedEating(await decideEatingFromAnswers({}));
  }
  if (!reach('dessert')) return ctx;
  // N6aDessert
  await updateNutritionField('dessertFrequency', f.dessertFrequency);
  await updateNutritionField('dessertDays', f.dessertFrequency && f.dessertFrequency !== 'ai_decide' && f.dessertFrequency !== '0' ? f.dessertDays || [] : []);
  if (!reach('kitchen')) return ctx;
  // N6kKitchen ("What's in your kitchen?"): the five tiles, the freezer pill.
  {
    const tpd = await tubsPerDayNow();
    const k = kitchenOf(f);
    await updateNutritionField('slowCooker', k.cookerSize);
    await updateNutritionField('slowCookerCount', k.n);
    await updateNutritionField('oven', k.oven);
    await updateNutritionField('bigPot', k.pot);
    await updateNutritionField('fryingPan', k.pan);
    await updateNutritionField('blender', k.blender);
    await updateNutritionField('freezerTubs', f.freezerTubs);
    const draft = await loadNutritionAnswers();
    await updateNutritionField('cookingEquipment', withSlowCookerEquipment(draft.cookingEquipment, k.cookerSize));
    const kitchen = { slowCooker: k.cookerSize, slowCookerCount: k.n, oven: k.oven, bigPot: k.pot, fryingPan: k.pan, blender: k.blender, freezerTubs: f.freezerTubs };
    let saved = await saveBatch({ ...draft, ...kitchen }, tpd);
    // Let Coast decide (11 Dec 2026): the pots from the calorie rule, set here; "How much cooking?" is skipped.
    if (draft.mealsDecide === true) {
      const kt = (await kcalTubsPerDay()) ?? DEFAULT_BATCH_SETTINGS.tubsPerDay;
      const pots = recommendedPotsChoice(kt);
      saved = withPotsChoice(saved, pots, kt);
      const ok = await WorkoutStorage.saveBatchSettings(saved);
      if (ok) batchSettings = await WorkoutStorage.loadBatchSettings();
      await updateNutritionField('potsChoice', pots);
      await updateNutritionField('shopCadence', saved.cadence);
    }
  }
  if (!reach('cooking')) return ctx;
  // N6jCooking ("How much cooking?"): writes pots, never picks (batchSetup.withPotsChoice). Skipped under Let Coast decide.
  if (!ctx.decide) {
    const c = await cookingState(f);
    if (!c.shown || c.kcalTpd == null) throw new Error('Some required answers are missing.');
    const base = c.settings ?? toBatchSettings(c.draft, null, c.kcalTpd);
    const next = withPotsChoice(base, c.shown, c.kcalTpd);
    const ok = await WorkoutStorage.saveBatchSettings(next);
    if (ok) batchSettings = await WorkoutStorage.loadBatchSettings();
    await updateNutritionField('potsChoice', c.shown);
    await updateNutritionField('shopCadence', next.cadence);
    if (c.draft.stockUp && !next.stockUp) await updateNutritionField('stockUp', false);
  }
  if (!reach('shop')) return ctx;
  // N6hShopStore ("Where do you shop?"): the country, and in Australia the store.
  {
    const seed = shopPickSeed(await loadNutritionAnswers(), false);
    const country = f.shopCountry ?? seed.country;
    const store = f.shopStore ?? seed.store;
    if (country === 'au' && !store) throw new Error('Some required answers are missing.');
    const answer = country === 'au' ? store : null;
    await updateNutritionField('shopCountry', country);
    await updateNutritionField('shopStore', answer);
    setShopChoice(country, answer);
  }
  if (!reach('breakfast')) return ctx;
  // N6iBreakfastReady: skipped with no breakfast in the day (1 or 2 meals); starts on the live choice.
  // Not in the flow with MEAL_PICKS (the picks flow sorts breakfasts itself).
  if (!MEAL_PICKS_ON) {
    const meals = Number(f.mealsPerDay);
    const noBreakfast = Number.isFinite(meals) && meals > 0 && meals < 3;
    if (!noBreakfast) {
      const choice = f.breakfastReady ?? getBreakfastReady();
      await updateNutritionField('breakfastReady', choice);
      setBreakfastReady(choice);
    }
  }
  // The flow's end (nutritionFlowEnd.finishNutritionQuestionnaire): plans are one week; finalize, then the picks.
  await updateNutritionField('planDuration', 7);
  const finalAnswers = await loadNutritionAnswers();
  const macros = await finalizeNutrition(finalAnswers);
  if (!macros) throw new Error('Some required answers are missing.');
  ctx.pickerAnswers = finalAnswers;
  if (!reach('picks')) return ctx;
  // MealPicks (MEAL_PICKS, 6 Dec 2026): the person's ticks, "Pick my whole week for me" for the rest, then Save.
  // Its "See my week" opens MealBuild straight away (the summary's finalize does not run again).
  if (MEAL_PICKS_ON) {
    // /try/: Back from the picks to the summary, then "Build my meal plan": the picks screen saved nothing.
    if (f.mealPicks?.skip) return ctx;
    const st = await mealPicksState(finalAnswers);
    // /try/ (14 Dec 2026): the page's own ticks, screen by screen (f.mealPicks.exact), saved as the screen saves them.
    if (f.mealPicks?.exact && VARIETY_STORED[f.mealPicks.variety]) st.variety = f.mealPicks.variety;
    const w = f.mealPicks?.exact ? exactPicks(st, f.mealPicks) : await mealPicksWeek(st, f.mealPicks || {});
    await mealPicksSave(st, w);
    lastPicks = { picks: w.picks, fruit: w.fruit, veg: w.veg, why: w.why, ours: w.ours, ignored: w.ignored, steps: st.steps, target: st.target, variety: st.variety };
    return ctx;
  }
  // CuratedFavorites: use-up ticks save as they're tapped; Save writes the picks; "Choose for me" writes nothing else.
  if ((f.picks?.useUp || []).length) await saveUseUp(f.picks.useUp);
  if (f.picks?.saved) {
    const allMeals = await pickerMeals(finalAnswers);
    const picks = savedPicks(f, allMeals);
    await saveCuratedFavoritesV2({ picks, cuisines: [], avoid: [], likedDishes: [] });
    await recordPicks(picks).catch(() => undefined);
    const pickedSlugs = new Set(picks.map((p: any) => p.slug));
    const keptOk: any = {};
    for (const [slug, ok] of Object.entries(f.picks.allergenOk || {})) if (pickedSlugs.has(slug)) keptOk[slug] = ok;
    await updateFoodPrefs({ allergenOk: keptOk });
    const stored = await getVariantChoices();
    for (const [slug, variantId] of Object.entries(f.picks.versionChoices || {})) {
      if (pickedSlugs.has(slug) && stored[slug] !== variantId) await setVariantChoice(slug, variantId as string);
    }
  }
  // The summary's Training row (N4bTraining in edit mode): written there, after
  // every earlier screen, so what those screens saved (tubs a day) stays as it was.
  await saveTrainingAnswer(about.trainingEdit);
  if (!reach('summary')) return ctx;
  // NutritionSummary "Build my meal plan": finalize the resolved answers again.
  const answers = await resolveNutritionAnswers();
  const m2 = await finalizeNutrition(answers);
  if (!m2) throw new Error('Some required answers are missing.');
  return ctx;
}

// ---------------------------------------------------------------------------
// MealPicksScreen (MEAL_PICKS, 6 Dec 2026), transcribed: what each pick screen
// offers, "Pick my whole week for me" (every pick screen filled in order, each
// keeping what is ticked, then Fruit and Veg), and Save. Shared with Coast MCP;
// the /try/ page runs it too since 13 Dec 2026 (MEAL_PICKS on in build.sh).
// ---------------------------------------------------------------------------

const MEAL_PICKS_ON = !!MEAL_PICKS;

/** components/questionnaire/PlanInstruments toHours, verbatim. */
function toHours(t: string): number | null {
  const m = String(t).match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!m) return null;
  return (+m[1] % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0) + +m[2] / 60;
}
/** utils/decideEatingAnswers decideEatingFromAnswers, verbatim (logging left out). */
async function decideEatingFromAnswers(answersSoFar: Record<string, any> = {}) {
  const FALLBACK = { meals: 3, snacks: 2, snackFrequency: '2' };
  try {
    const [draft, profile, sleep] = await Promise.all([
      loadNutritionAnswers().catch(() => ({} as any)),
      loadGoalsProfile().catch(() => null),
      WorkoutStorage.loadSleepOptimizationResults().catch(() => null),
    ]);
    const a: any = { ...answersSoFar, ...draft };
    const macros = resolvePlanMacros(a, profile as any);
    if (!macros?.calories) return FALLBACK;
    const f: any = (sleep as any)?.formData ?? {};
    return decideEating({
      kcal: macros.calories,
      wakeHour: f.wakeTime ? toHours(f.wakeTime) : null,
      bedHour: f.bedtime ? toHours(f.bedtime) : null,
      sessionsPerWeek: a.trainingSessionsPerWeek ?? (profile as any)?.trainingSessionsPerWeek ?? null,
      lowAppetite: hasLowAppetite(a.eatingChallenges),
      goal: a.goal ?? (profile as any)?.goal ?? null,
    });
  } catch (e) {
    return FALLBACK;
  }
}
/** utils/decideEatingAnswers saveDecidedEating, verbatim. */
async function saveDecidedEating(d: any) {
  const style = d.snacks >= 3 ? 'Frequent snacker' : 'Occasional snacker';
  await updateNutritionField('mealsPerDay', d.meals);
  await updateNutritionField('snackFrequency', d.snackFrequency);
  await updateNutritionField('snackingStyle', style);
}
/** The last replay's picks (for the build's result). */
let lastPicks: any = null;
const PICK_MAIN_SLOTS = new Set(['lunch', 'dinner', 'second_lunch', 'early_dinner']);
const VARIETY_STORED: any = { simple: 'convenience', bal: 'balanced', most: 'variety' };
const VARIETY_FROM: any = { convenience: 'simple', balanced: 'bal', variety: 'most' };
const pickEffort = (m: any): number => Number(m?.methods?.[0]?.time_active_minutes ?? m?.methods?.[0]?.time_total_minutes ?? 0) || 0;
const meatOf = (m: any) => {
  const p = String(m?.primary_protein ?? '');
  return p === 'chicken' ? 'chicken' : p === 'beef' ? 'beef' : p === 'plant' || p === 'eggs' ? 'veggie' : 'other';
};

/** The screen's state on arrival (answers = the flow end's answers, as route.params.answersSoFar). */
async function mealPicksState(answers: any) {
  const a: any = answers ?? {};
  const goals = await loadGoalsProfile().catch(() => null);
  const fav = await loadCuratedFavoritesV2();
  const skip: string[] = (await loadFoodPrefs()).skip;
  const liked = new Set<string>(await loadFavoriteSlugs().catch(() => [] as string[]));
  const allergies: string[] = Array.isArray(a.allergies) ? a.allergies : [];
  const diet = activeDietPattern(a);
  const macros = resolvePlanMacros(a, goals);
  const dayKcal = Number(macros?.calories) || 2400;
  const proteinTarget = Number(macros?.protein) || 150;
  const batchOn = batchActive(a, { batch: {} });
  const kitchen = batchOn && BATCH_LIBRARY ? batchSettings ?? toBatchSettings(a, null) : null;
  const noBlender = hidesBlenderMeals(a, fav, batchSettings);
  const mealsPerDay = Number(a.mealsPerDay) || 3;
  const snacksPerDay = snacksPerDayFromAnswer(a.snackFrequency) ?? 0;
  const tubsPerDay = kitchen ? tubsPerDayOf(kitchen) : 2;
  const recMains = BATCH_LIBRARY && BATCH_PLANNER ? recommendedMainPicks(kitchen) : 4;
  const flagOf = (m: any): string | null => {
    const ref = { plateId: heroPlateId(m) };
    const clash = versionClashes(m, ref, allergies);
    if (clash.length) return `Has ${allergenList(clash)}`;
    const hit = skipHitFor(m, ref, skip);
    return hit.length ? `Has ${foodList(hit)}` : null;
  };
  // One of their allergies on the plate the card shows: listed after the safe ones (MealPicksScreen allergenOf, ad4c1fc2).
  const allergenOf = (m: any): boolean => versionClashes(m, { plateId: heroPlateId(m) }, allergies).length > 0;
  const offered: any[] = offeredMeals(diet, noBlender);
  const b: any[] = [], d: any[] = [], mains: any[] = [];
  for (const m of offered) {
    if (m.retired) continue;
    const pm = m.plates?.[0]?.plate_macros ?? {};
    if (isBreakfastMeal(m)) {
      const kcal = Number(pm.kcal) || 0;
      const scale = kcal > 0 ? Math.min(m.max_scale ?? 1, Math.max(m.min_scale ?? 1, (dayKcal * 0.25) / kcal)) : 1;
      b.push({ id: m.slug, kind: 'b', name: m.display_name, kcal: Math.round(kcal * scale), protein: Math.round((Number(pm.protein_g) || 0) * scale),
        mins: pickEffort(m), preppable: m.meal_prep?.strategy === 'full' || m.meal_prep?.strategy === 'partial', smoothie: m.cuisine === 'smoothie', flag: flagOf(m), allergen: allergenOf(m) });
    } else if (isDessertMeal(m)) {
      const id = String(m.methods?.[0]?.id ?? '');
      d.push({ id: m.slug, kind: 'd', name: m.display_name, kcal: Math.round(Number(pm.kcal) || 0), protein: Math.round(Number(pm.protein_g) || 0),
        mins: pickEffort(m), oven: id === 'oven', noBake: id === 'no_cook' || id === 'freezer', flag: flagOf(m), allergen: allergenOf(m) });
    }
  }
  if (batchOn) {
    const pool = kitchen ? cookableMainsOnly(offered, kitchen, dayKcal) : offered;
    for (const m of pool as any[]) {
      const t = tubMacros(m);
      if (!t || m.retired) continue;
      const id = String(m.methods?.[0]?.id ?? '');
      const pm: any = m.plates?.[0]?.plate_macros ?? {};
      mains.push({ id: m.slug, kind: 'm', name: m.display_name, kcal: Math.round(t.kcal), protein: Math.round(t.protein), mins: pickEffort(m),
        carbs: Number(pm.carbs_g) || 0, fat: Number(pm.fat_g) || 0, meat: meatOf(m), slow: id === 'slow_cooker', oven: id === 'oven' || hasOvenVersion(m), pot: isPotMain(m), flag: flagOf(m), allergen: allergenOf(m), cuisine: m.cuisine ?? null });
    }
  }
  const sn: any[] = checklistSnackSeeds(diet, allergies).filter((seed: any) => !isShelfFruit(seed.id)).map((seed: any) => ({
    id: seed.id, kind: 's', name: seed.name, kcal: Math.round(seed.kcal), protein: Math.round(seed.protein), mins: 0, group: seed.group,
  }));
  const smoothie: any = batchAddOn(SMOOTHIE_ID);
  const blender = (kitchen as any)?.blender === true || a.blender === true;
  const smoothieFits = !!smoothie && (diet !== 'vegan' || smoothie.vegan) && (diet !== 'vegetarian' || smoothie.vegetarian) && !myFoodAllergenHit(addOnAsMyFood(smoothie), allergies);
  if (smoothie && blender && smoothieFits) sn.push({ id: smoothie.id, kind: 's', name: smoothie.name, kcal: Math.round(smoothie.kcal), protein: Math.round(smoothie.protein), mins: 0, group: 'shakes' });
  const byName = (x: any, y: any) => x.name.localeCompare(y.name);
  const items: any = { b: safeFirst(b.sort(byName)), m: safeFirst(mains.sort(byName)), s: sn, d: safeFirst(d.sort(byName)) };
  const steps: string[] = ['variety'];
  if (mealsPerDay >= 3 && items.b.length) steps.push('b');
  if (batchOn && items.m.length) steps.push('m');
  if ((snacksPerDay > 0 && items.s.length) || batchOn) steps.push('s');
  if (dessertPicks(a.dessertFrequency, 'bal') > 0 && items.d.length) steps.push('d');
  const variety = VARIETY_FROM[a.mealVariety] ?? 'bal';
  const fruitMonth = shelfMonth(a.startDate ?? null);
  const fruitRegion = getRegionChoice();
  const fruitShown = fruitOnShelf(fruitMonth, fruitRegion);
  const vegItems = VEG_SIDE_IDS.map((id: string) => batchAddOn(id)).filter((ao: any) => !!ao && !myFoodAllergenHit(addOnAsMyFood(ao), allergies)).map((ao: any) => ao.id);
  const target: any = { b: VARIETY_BREAKFASTS[variety], m: varietyMains(variety, recMains), s: snackPicks(snacksPerDay, variety), d: dessertPicks(a.dessertFrequency, variety) };
  // MealPicksScreen produceItems: the month's fruit that fits, and the veg sides without an allergen.
  const seeds: any[] = checklistSnackSeeds(diet, allergies);
  const produce = {
    fruit: fruitShown.map((id: string) => seeds.find((sd: any) => sd.id === id)).filter(Boolean).map((sd: any) => ({ id: sd.id, kind: 's', name: sd.name, kcal: Math.round(sd.kcal), protein: Math.round(sd.protein), mins: 0, group: 'fruit' })),
    veg: VEG_SIDE_IDS.map((id: string) => batchAddOn(id)).filter((ao: any) => !!ao && !myFoodAllergenHit(addOnAsMyFood(ao), allergies)).map((ao: any) => ({ id: ao.id, kind: 's', name: ao.eatName ?? ao.name, kcal: Math.round(ao.kcal), protein: Math.round(ao.protein), mins: 0, group: 'veg' })),
  };
  return { a, fav, liked, items, steps, variety, target, proteinTarget, dayKcal, mealsPerDay, snacksPerDay, tubsPerDay, recMains, fruitMonth, fruitRegion, fruitShown, vegItems, produce, produceTarget: recommendedProducePicks(VARIETY_STORED[variety]) };
}

/** fillKind, as the screen runs it for one pick screen. */
async function fillKind(st: any, k: string, cur: any) {
  const n = st.target[k];
  const have: string[] = cur[k];
  if (k === 'b' || k === 'd') return { ...pickProteinFirst(st.items[k], have, st.liked, Math.max(n, have.length)), ours: [] as string[] };
  if (k === 's') {
    const bItems = st.items.b.filter((i: any) => cur.b.includes(i.id));
    const mItems = st.items.m.filter((i: any) => cur.m.includes(i.id));
    const gap = snackProteinGap(st.proteinTarget, bItems, mItems, st.mealsPerDay >= 3 ? st.tubsPerDay : Math.min(st.tubsPerDay, st.mealsPerDay));
    return { ...pickSnacks(st.items.s.filter((i: any) => i.id !== SMOOTHIE_ID), have, st.liked, Math.max(n, have.length), gap, st.snacksPerDay), ours: [] as string[] };
  }
  const likedMains = st.items.m.filter((i: any) => st.liked.has(i.id) && !i.flag && !have.includes(i.id)).map((i: any) => i.id);
  const keep = [...have, ...likedMains].slice(0, Math.max(n, have.length));
  let chosen = keep;
  let plannerWhy: any = {};
  if (keep.length < n) {
    const inputs: any = await loadMealPromptInputs();
    const profile: any = { ...inputs, answers: { ...inputs.answers, ...st.a } };
    const r = pickForMeWithWhy(profile, n, keep);
    plannerWhy = r.why;
    chosen = [...keep, ...r.ids.filter((x: string) => !keep.includes(x) && st.items.m.some((i: any) => i.id === x))].slice(0, Math.max(n, keep.length));
  }
  const why = mainsWhy(chosen, have, st.liked, plannerWhy);
  const rank: any = {};
  for (const [id, pw] of Object.entries<any>(plannerWhy)) if (pw.kind === 'fit') rank[id] = { rank: pw.rank, of: pw.of };
  return { ids: chosen, why, ours: chosen.filter((id: string) => !have.includes(id)), rank };
}

/**
 * The person's ticks (ids each screen offers; anything else is dropped as the screen's hydrate drops it),
 * then "Pick my whole week for me" from the first pick screen: every pick screen filled in order, and an
 * empty Fruit or Veg row picked for them.
 */
async function mealPicksWeek(st: any, ticked: any) {
  const has = (k: string, id: string) => st.items[k].some((i: any) => i.id === id);
  const uniq = (xs: string[]) => [...new Set(xs)];
  const ignored: string[] = [];
  let cur: any = {};
  for (const k of ['b', 'm', 's', 'd']) {
    const want = uniq((ticked[k] || []).map(String));
    // Coast MCP: a meal flagged for their allergies or skipped foods is not taken from a chat (the screen
    // lets a person tick one on purpose; a model passing ids should not).
    const flagged = (id: string) => !!st.items[k].find((i: any) => i.id === id)?.flag;
    const ok = st.steps.includes(k) ? want.filter((id) => has(k, id) && !flagged(id)).slice(0, PICK_MAX[k]) : [];
    ignored.push(...want.filter((id) => !ok.includes(id)));
    cur[k] = ok;
  }
  const why: any = {};
  const ours = new Set<string>();
  let rank: any = {};
  const kinds = st.steps.filter((x: string) => x !== 'variety');
  for (const k of kinds) {
    const r: any = await fillKind(st, k, cur);
    cur = { ...cur, [k]: r.ids };
    Object.assign(why, r.why);
    rank = { ...rank, ...(r.rank ?? {}) };
    for (const id of r.ours) ours.add(id);
  }
  let fruit: string[] = [];
  let veg: string[] = [];
  if (kinds.includes('s')) {
    fruit = uniq(pickFruitForMe(st.produceTarget, st.fruitMonth, st.fruitRegion, []));
    veg = pickVegForMe(st.produceTarget, st.vegItems, []);
  }
  return { picks: cur, why, ours: [...ours], rank, fruit, veg, ignored };
}

/** MealPicksScreen.save: favourites (breakfast, mains as dinner with ours, dessert), ticked snack seeds + fruit, veg, smoothie, variety. */
async function mealPicksSave(st: any, w: any) {
  const p = w.picks;
  const fav = st.fav;
  const steps = st.steps;
  const keep = (fav?.picks ?? []).filter((x: any) => x.slot !== 'breakfast' && x.slot !== 'dessert' && !PICK_MAIN_SLOTS.has(x.slot));
  const ours = new Set(w.ours);
  const next = [
    ...keep,
    ...(steps.includes('b') ? p.b.map((slug: string) => ({ slot: 'breakfast', slug })) : (fav?.picks ?? []).filter((x: any) => x.slot === 'breakfast')),
    ...(steps.includes('m') ? p.m.map((slug: string) => ({ slot: 'dinner', slug, ...(w.sides?.[slug] ? { plate_id: w.sides[slug] } : {}), ...(ours.has(slug) ? { ours: true } : {}) })) : (fav?.picks ?? []).filter((x: any) => PICK_MAIN_SLOTS.has(x.slot))),
    ...(steps.includes('d') ? p.d.map((slug: string) => ({ slot: 'dessert', slug })) : (fav?.picks ?? []).filter((x: any) => x.slot === 'dessert')),
  ];
  await saveCuratedFavoritesV2({ picks: next, cuisines: fav?.cuisines ?? [], avoid: fav?.avoid ?? [], likedDishes: fav?.likedDishes ?? [] });
  if (steps.includes('s')) {
    // MyFoodsContext.setTickedSnackSeeds.
    const want = new Set<string>([...p.s.filter((id: string) => id !== SMOOTHIE_ID), ...w.fruit]);
    let list = myFoods;
    for (const x of list) if (x.source !== 'custom' && x.kind !== 'breakfast' && snackSeed(x.seedId) && x.active && !want.has(x.id)) list = untick(list, x.id);
    for (const id of want) {
      const sd = snackSeed(id);
      if (sd) list = tickSeed(list, myFoodFromSnackSeed(sd));
    }
    await commitMyFoods(list);
    await updateNutritionField('snackChecklistDone', true);
    await updateNutritionField('vegPicks', w.veg);
    await updateNutritionField('smoothiePick', p.s.includes(SMOOTHIE_ID));
  }
  await updateNutritionField('mealVariety', VARIETY_STORED[st.variety]);
  await clearNotThisWeek().catch(() => undefined);
}

/**
 * The mains screen's list (Pick your mains), and what "Pick mains for me" would add around `have`.
 * /try/ (13 Dec 2026): `fit` is the list in the planner's own fit-to-your-split order (batchPlan
 * fitOrder with the build's aim, the order Pick for me's "Nth fit for your macros" counts in);
 * the app's screen lists the same mains by name.
 */
async function mealPicksMains(about: any, f: any, have: string[] = []) {
  const ctx = await replay(about, f, 'picks');
  const st = await mealPicksState(ctx.pickerAnswers);
  const keep = have.filter((id) => st.items.m.some((i: any) => i.id === id));
  const r: any = st.steps.includes('m') ? await fillKind(st, 'm', { b: [], m: keep, s: [], d: [] }) : { ids: [], why: {}, rank: {} };
  let fit: string[] = st.items.m.map((i: any) => i.id);
  try {
    const inputs: any = await loadMealPromptInputs();
    const answers = { ...inputs.answers, ...st.a };
    const popts: any = inputs.opts ?? {};
    const T: any = deriveTargets(inputs.macros, popts.profileWeightKg ?? answers.weight, popts.limitsInput);
    if (T) {
      const aim = { kcal: T.kcal, protein: T.protein, carbs: (T.cLo + T.cHi) / 2, fat: (T.fLo + T.fHi) / 2 };
      const ranked = fitOrder(fit, aim);
      fit = [...ranked, ...fit.filter((id) => !ranked.includes(id))];
    }
  } catch (e) {
    // The name order stands.
  }
  return { items: st.items.m, fit, chosen: r.ids, why: r.why, rank: r.rank, target: st.target.m, steps: st.steps };
}

/** For a build: what the picks flow chose (after the build, the favourites and ticked foods say so too). */
/**
 * Each day's meals as MealPlanDayScreen draws a row (9 Dec 2026): the eating name, the qualifiers
 * (TOP-UP, SMALL / LARGE / LARGE TUB, the half-side line) and the photo file (the plate's own, per side).
 */
function dayRows(plan: any) {
  const out: any = {};
  for (const [date, day] of Object.entries<any>(plan?.dailyMeals ?? {})) {
    out[date] = (day?.meals ?? []).map((meal: any) => {
      const cm: any = meal.curated_meal_slug ? (CURATED_MEALS as any)[meal.curated_meal_slug] : null;
      const plates = Array.isArray(cm?.plates) ? cm.plates : [];
      const plate = (meal.plate_id && plates.find((p: any) => p?.id === meal.plate_id)) || plates[0] || null;
      const ws = meal.whole_size;
      const size = ws === 'small' || ws === 'large' ? ws.toUpperCase() : meal.tub_size === 'large' ? 'LARGE TUB' : null;
      const sideScale = Number(meal.side_scale);
      const side = !Number.isFinite(sideScale) || sideScale < 0 || sideScale === 1 ? null : tubSideLabel(plate, sideScale);
      const topUp = meal.tags?.includes('adjuster') ? 'TOP-UP' : null;
      const photo = (cm && !meal.combo_parts ? plate?.image_filename ?? cm.image_filename : null) ?? mealPhotoFile(meal) ?? null;
      return { id: meal.id, name: withoutPotTag(eatingName(meal) || meal.name || 'Meal'), qualifiers: [topUp, size, side].filter(Boolean), photo };
    });
  }
  return out;
}

/**
 * The app's side of the hand-off, on a fresh phone: PlanPassScreen writes the pass's answers
 * (WorkoutStorage.restorePlanPass), the launch hydrates the in-memory settings from keys the pass does
 * not carry (so a fresh phone's: Coles or Woolies, the device's region), then MealBuild runs
 * generateMealPlanFromStorage as a first build calls it. For the tests: the plan must match the one shown.
 */
async function rebuildMealsFromPass(entries: Array<[string, string]>, clear: string[] = [], opts: { program?: any; phone?: Record<string, string> } = {}) {
  await R.wipe();
  hydrateShopStore('cw');
  hydrateRegionChoice(deviceRegionChoice());
  hydrateBreakfastReady(null);
  hydrateRiceChoice(null);
  batchSettings = null;
  myFoods = [];
  // A used phone (the parity test): its own settings, on disk and in memory, before the pass.
  if (opts.phone) {
    await AsyncStorage.multiSet(Object.entries(opts.phone));
    await WorkoutStorage.rehydratePlanSettings();
  }
  await WorkoutStorage.restorePlanPass(entries, clear);
  // WorkoutBuild ran first (PlanPass's order): the program saved as the routine, sessions and minutes synced.
  const program = opts.program;
  if (program) {
    await WorkoutStorage.addRoutine({ id: 'pass-plan', name: program.routine_name, days: program.days_per_week || 5, blocks: program.blocks?.length || 0, data: program } as any);
    const builtDays = Number(program.days_per_week);
    if (builtDays > 0) await syncCaloriesToTrainingDays(builtDays, program);
  }
  const r = await generateMealPlanFromStorage(undefined, [], [], [], undefined, null);
  const view = await resultView(r);
  return {
    plan: { startDate: r.plan.startDate, dailyMeals: r.plan.dailyMeals, targets: r.plan.targets },
    report: { targets: r.report.targets, avg: r.report.avg },
    cooks: (r.plan.batch?.cookDays ?? []).map((c: any) => ({ date: c.date, pots: (c.pots ?? []).map((p: any) => ({ name: p.name, tubs: p.tubs, toFridge: p.toFridge, toFreezer: p.toFreezer })) })),
    shop: view.shop,
  };
}

/**
 * /try/ (14 Dec 2026): the page asks MealPicksScreen screen by screen, so what it saves is exactly what was
 * ticked there (no "whole week" fill unless the page ran it, through mealPicksFill). `mp`: { variety, b, m, s, d,
 * fruit, veg, sides, ours }. Ids a screen does not offer are dropped as the screen's hydrate drops them.
 */
function exactPicks(st: any, mp: any) {
  const has = (k: string, id: string) => st.items[k].some((i: any) => i.id === id);
  const picks: any = {};
  for (const k of ['b', 'm', 's', 'd']) picks[k] = st.steps.includes(k) ? [...new Set<string>((mp[k] || []).map(String))].filter((id) => has(k, id)).slice(0, PICK_MAX[k]) : [];
  const fruitIds = new Set(st.produce.fruit.map((i: any) => i.id));
  const vegIds = new Set(st.produce.veg.map((i: any) => i.id));
  return {
    picks, why: {}, ours: (mp.ours || []).filter((id: string) => picks.m.includes(id)), rank: {},
    fruit: (mp.fruit || []).filter((id: string) => fruitIds.has(id)), veg: (mp.veg || []).filter((id: string) => vegIds.has(id)),
    sides: mp.sides || {}, ignored: [],
  };
}
/** MealPicksScreen photoOf: a snack seed's tile photo, an add-on's, or the meal's own photo file. */
function pickPhoto(i: any): string | null {
  if (i.kind === 's') return snackTilePhotoFile(i.id) ?? myFoodPhotoFile(i.id) ?? null;
  const m: any = (CURATED_MEALS as any)[i.id];
  return m?.image_filename ?? null;
}
/** ServeWithSheet.hasSideChoice and its rows (side label, plate macros, the plate's own photo). */
function sidesOf(slug: string) {
  const m: any = (CURATED_MEALS as any)[slug];
  const plates: any[] = Array.isArray(m?.plates) ? m.plates : [];
  if (!(m?.batch && plates.length > 1 && plates.every((p) => !!p?.side))) return null;
  return plates.map((p: any) => ({ id: p.id, label: p.side?.label ?? p.display_name, kcal: p.plate_macros?.kcal ?? 0, protein: p.plate_macros?.protein_g ?? 0, photo: plateImageFileOf(m, p) ?? p.side?.image ?? null }));
}
/** What MealPicksScreen shows on arrival from the questionnaire: the steps, each screen's items, and the counts for each variety. */
async function mealPicksView(about: any, f: any) {
  const ctx = await replay(about, { ...f, mealPicks: undefined }, 'picks');
  const st: any = await mealPicksState(ctx.pickerAnswers);
  const withPhoto = (list: any[]) => list.map((i: any) => ({ ...i, photo: pickPhoto(i), ...(i.kind === 'm' ? { sides: sidesOf(i.id) } : {}) }));
  const targets: any = {};
  for (const v of ['simple', 'bal', 'most']) {
    targets[v] = { b: VARIETY_BREAKFASTS[v], m: varietyMains(v as any, st.recMains), s: snackPicks(st.snacksPerDay, v as any), d: dessertPicks(st.a.dessertFrequency, v as any), produce: recommendedProducePicks(VARIETY_STORED[v]) };
  }
  return {
    steps: st.steps, variety: st.variety, recMains: st.recMains, targets, snacksPerDay: st.snacksPerDay,
    items: { b: withPhoto(st.items.b), m: withPhoto(st.items.m), s: withPhoto(st.items.s), d: withPhoto(st.items.d) },
    produce: { fruit: withPhoto(st.produce.fruit), veg: withPhoto(st.produce.veg) },
    liked: [...st.liked],
  };
}
/** "Pick X for me" / "Pick my whole week for me": fillKind for each kind in order, keeping what is ticked (MealPicksScreen.computePicks). */
async function mealPicksFill(about: any, f: any, kinds: string[], cur: any, variety: string, liked?: string[]) {
  const ctx = await replay(about, { ...f, mealPicks: undefined }, 'picks');
  const st: any = await mealPicksState(ctx.pickerAnswers);
  st.variety = variety;
  if (Array.isArray(liked)) st.liked = new Set(liked);
  st.target = { b: VARIETY_BREAKFASTS[variety], m: varietyMains(variety as any, st.recMains), s: snackPicks(st.snacksPerDay, variety as any), d: dessertPicks(st.a.dessertFrequency, variety as any) };
  let c: any = { b: [], m: [], s: [], d: [], ...cur };
  const why: any = {}, ours: string[] = [], rank: any = {};
  for (const k of kinds) {
    const r: any = await fillKind(st, k, c);
    c = { ...c, [k]: r.ids };
    Object.assign(why, r.why);
    Object.assign(rank, r.rank ?? {});
    ours.push(...r.ours);
  }
  return { cur: c, why, ours, rank };
}
/** A Fruit or Veg row's "Pick for me" (MealPicksScreen.pickProduce). */
async function mealPicksProduce(about: any, f: any, row: 'fruit' | 'veg', cur: string[], variety: string) {
  const ctx = await replay(about, { ...f, mealPicks: undefined }, 'picks');
  const st: any = await mealPicksState(ctx.pickerAnswers);
  const n = recommendedProducePicks(VARIETY_STORED[variety]);
  if (row === 'fruit') return [...new Set([...cur, ...pickFruitForMe(n, st.fruitMonth, st.fruitRegion, cur.filter((id) => st.fruitShown.includes(id)))])];
  return pickVegForMe(Math.max(n, cur.length), st.produce.veg.map((i: any) => i.id), cur);
}

async function mealPicksNow() {
  const fav = await loadCuratedFavoritesV2();
  return { picks: fav.picks ?? [], foods: sanitizeMyFoods(await WorkoutStorage.loadMyFoods()).filter((x: any) => x.active).map((x: any) => x.seedId || x.id), answers: await loadNutritionAnswers() };
}

// ---------------------------------------------------------------------------
// Screen views
// ---------------------------------------------------------------------------

/** The question copy the screens import from batchSetup, so the page never retypes it. */
function mealCopy() {
  return {
    dietPatterns: DIET_PATTERN_OPTIONS, keepLower: KEEP_LOWER_OPTIONS, keepLowerHelp: KEEP_LOWER_HELP,
    // N6kKitchen
    tools: KITCHEN_TOOLS, cookerSizes: KITCHEN_COOKER_SIZES, cookerCounts: COOKER_COUNTS, freezers: KITCHEN_FREEZERS,
    potLine: KITCHEN_POT_LINE,
    cookerLines: Object.fromEntries(KITCHEN_COOKER_SIZES.flatMap((o: any) => COOKER_COUNTS.map((c: any) => [`${o.value}|${c.value}`, kitchenCookerLine(o.value, c.value)]))),
    // N6jCooking
    pots: POTS_OPTIONS,
    // N6hShopStore (WhereYouShopPicker)
    countries: SHOP_COUNTRIES, stores: SHOP_STORE_ANSWERS,
    // N6iBreakfastReady (photos: BREAKFAST_READY_PHOTOS in the screen)
    breakfast: BREAKFAST_READY_OPTIONS.map((o: any) => ({ ...o, photo: ({ grab: 'protein_bar.png', quick: 'myfood_bf_weetbix.png', prep: 'egg_muffins.png' } as any)[o.value] })),
  };
}

/** Every photo file the page draws by name (snack tiles, How ready breakfast, the week's plates and sides), for try/meal-index.json. */
function questionPhotoFiles() {
  return Array.from(new Set([...SNACK_SEEDS.map((x: any) => snackTilePhotoFile(x.id)), ...mealCopy().breakfast.map((o: any) => o.photo), ...Object.keys(MEAL_IMAGES)].filter(Boolean)));
}

/** N5dSkipFoods' lists: the common ones, whole groups, and every food A to Z. */
let catalogueCache: any = null;
function foodCatalogueView() {
  if (catalogueCache) return catalogueCache;
  const cat = buildFoodCatalogue();
  const popular = popularFoods(cat);
  const shown = new Set(popular.map((x: any) => x.id));
  const browse = browseFoods(cat);
  const quick = quickFoods(cat);
  const items = browse.sections.flatMap((s: any) => s.items);
  catalogueCache = {
    popular: popular.map((x: any) => ({ id: x.id, name: x.name })),
    groups: browse.groups.filter((g: any) => !shown.has(g.food.id)).map((g: any) => ({ id: g.food.id, name: g.food.name, meals: g.meals })),
    sections: browse.sections.map((s: any) => ({ letter: s.letter, items: s.items.map((r: any) => ({ id: r.food.id, name: r.food.name, meals: r.meals })) })),
    count: browse.count,
    names: Object.fromEntries(cat.map((x: any) => [x.id, x.name])),
    // The picker's "Got food to use up?" chips and the All foods sheet (by aisle, most-used first).
    quickUseUp: quick.map((q: any) => ({ label: q.label, id: q.food.id, name: q.food.name })),
    aisles: AISLES.map((a: any) => ({
      label: a.label,
      items: items
        .filter((r: any) => aisleOf(r.food) === a.label)
        .sort((x: any, y: any) => y.meals - x.meals || x.food.name.localeCompare(y.food.name))
        .map((r: any) => ({ id: r.food.id, name: r.food.name, meals: r.meals, syn: r.food.synonyms })),
    })).filter((g: any) => g.items.length),
  };
  return catalogueCache;
}

/** N5dSkipFoods' search box. */
function foodSearch(q: string) {
  return searchFoods(q, 6).map((r: any) => ({ id: r.food.id, name: r.food.name, meals: r.meals, alias: r.alias || null }));
}

/**
 * Coast MCP (12 Dec 2026): the words a person said ("no mushrooms", "pork", "cilantro") as the search
 * box's foods. Each word takes the first N5dSkipFoods search result whose name or one of its synonyms
 * contains the whole word (so "pea" is not Peanuts); no such result means Coast has no meal with it.
 */
const foldWord = (s: string) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const singularWord = (q: string) => (q.endsWith('ies') ? q.slice(0, -3) + 'y' : q.endsWith('es') ? q.slice(0, -2) : q.endsWith('s') ? q.slice(0, -1) : q);
function foodMatch(words: string[]) {
  const matched: any[] = [];
  const unmatched: string[] = [];
  for (const raw of words ?? []) {
    const q = foldWord(raw).replace(/^(no|not|without) /, '');
    if (!q) continue;
    const qs = [...new Set([q, singularWord(q)])];
    const whole = (t: string) => { const w = ` ${foldWord(t).split(' ').map(singularWord).join(' ')} `; return qs.some((x) => w.includes(` ${singularWord(x)} `) || w.includes(` ${x} `)); };
    const hit = searchFoods(q, 6).find((r: any) => whole(r.food.name) || (r.food.synonyms ?? []).some(whole));
    if (hit) matched.push({ word: String(raw).trim(), id: hit.food.id, name: hit.food.name, meals: hit.meals });
    else unmatched.push(String(raw).trim());
  }
  return { matched, unmatched };
}

/** Coast MCP: the week's meals that still use a skipped food in a way that cannot be left off (skipHitFor, per plate and variant). */
function weekSkipHits(plan: any, skip: string[]) {
  const out: any[] = [];
  if (!skip?.length) return out;
  for (const [date, day] of Object.entries<any>(plan?.dailyMeals ?? {})) {
    for (const meal of day?.meals ?? []) {
      const m: any = meal.curated_meal_slug ? (CURATED_MEALS as any)[meal.curated_meal_slug] : null;
      if (!m) continue;
      const hit = skipHitFor(m, { plateId: meal.plate_id ?? heroPlateId(m), variantId: meal.variant_id ?? meal.sauce_variant_id ?? undefined }, skip);
      if (hit.length) out.push({ date, name: meal.name, slug: meal.curated_meal_slug, foods: hit });
    }
  }
  return out;
}

/** Coast MCP: which of these mains use one of these foods on their hero plate ("I have chicken"). */
function mainsUsing(slugs: string[], ids: string[]) {
  const out: Record<string, string[]> = {};
  for (const slug of slugs ?? []) {
    const m: any = (CURATED_MEALS as any)[slug];
    if (!m) continue;
    const hit = skipHitFor(m, { plateId: heroPlateId(m) }, ids);
    if (hit.length) out[slug] = hit;
  }
  return out;
}

/** N5dSkipFoods' footer: what the skips do to the picker, over the whole library. */
function skipImpact(skip: string[]) {
  if (!skip?.length) return null;
  const cat = buildFoodCatalogue();
  let lower = 0, kept = 0;
  for (const m of offeredMeals()) {
    const v = skipVerdict(m, skip, { catalogue: cat });
    if (v.kind === 'has') lower++;
    else if (v.kind !== 'clear') kept++;
  }
  return { lower, kept };
}

/** N5cSleepScreen's "Your day" list: deriveDayMealTimes for these times and this day's shape. */
function dayTimes(sleep: any, shape: any, overrides: any) {
  const day = deriveDayMealTimes(sleep, { ...shape, overrides });
  const win = mealWindow(sleep);
  return { rows: day.rows, dessertDinner: day.dessertDinner, wake: win.wake, bed: win.bed };
}

/** Per-screen data, read the way each screen reads it after the replay. */
async function mealView(about: any, f: any, screen: string) {
  const ctx = await replay(about, f, screen);
  const out: any = { gaining: ctx.gaining, trainingKnown: ctx.trainingKnown };
  if (screen === 'sessions') {
    // N4bTrainingScreen's focus read: the plan's minutes and sessions, and an earlier answer.
    const [minutes, sessions, p] = [await loadPlanMinutesPerWeek(), await loadPlanSessionsPerWeek(), await loadGoalsProfile()];
    const answers: any = (await loadNutritionAnswers()) ?? {};
    out.training = {
      plan: minutes != null ? { minutes, sessions, label: trainingTimeLabel(minutes) } : null,
      knownMinutes: p?.trainingMinutesPerWeek ?? answers.trainingMinutesPerWeek ?? null,
      knownSessions: p?.trainingSessionsPerWeek ?? answers.trainingSessionsPerWeek ?? null,
    };
  }
  if (screen === 'diettype') {
    const answers = { ...((await resolveNutritionAnswers()) ?? {}) };
    const profile = await loadGoalsProfile();
    const pv: any = {};
    for (const v of ['balanced', 'high_protein', 'low_carb', 'keto']) pv[v] = dietSplitPreview(answers, profile, v);
    const c = f.customMacros;
    pv.custom = c && [c.protein, c.carbs, c.fat].every(Number.isFinite) && c.protein + c.carbs + c.fat === 100 ? dietSplitPreview(answers, profile, 'custom', c) : null;
    const any = pv.balanced ?? pv.high_protein ?? null;
    out.previews = pv;
    out.floor = any ? { phrase: phasePhrase(any.phase), g: any.floorG } : null;
  }
  if (screen === 'eat') {
    // N6MealsSnackingScreen: "Let Coast decide"'s line (decideEatingFromAnswers on the answers so far).
    const d: any = await decideEatingFromAnswers({});
    out.decided = { meals: d.meals, snacks: d.snacks, snackFrequency: d.snackFrequency };
  }
  if (screen === 'sleep' || screen === 'eat') {
    const resolved = (await resolveNutritionAnswers()) ?? {};
    out.shape = { mainSlots: planMainSlots(resolved), snack: resolved.snackFrequency !== '0', dessert: !!resolved.dessertFrequency && resolved.dessertFrequency !== '0' };
    out.savedSleep = (await WorkoutStorage.loadSleepOptimizationResults())?.formData ?? null;
  }
  if (screen === 'snacks') {
    // SnackChecklist (photo tiles, 22 Nov 2026): only the seeds that fit the diet and allergies, in three display groups.
    const allergies: string[] = f.allergies || [];
    const per = snacksPerDayFromAnswer(f.snackFrequency);
    const rec = recommendedSnackPicks(per);
    const offered = checklistSnackSeeds(activeDietPattern(await loadNutritionAnswers()), allergies);
    const ids = new Set(offered.map((s: any) => s.id));
    out.snacks = {
      per, recommended: rec, why: snackPicksWhy(per),
      groups: snackTileGroups(offered).map((g: any) => ({
        key: g.key, title: g.title, hint: g.hint,
        items: g.seeds.map((s: any) => ({ id: s.id, name: s.name, serve: s.serve, kcal: s.kcal, protein: s.protein, canDouble: s.canDouble, needsPrep: s.needsPrep, number: snackTileNumber(s, g.key), photo: snackTilePhotoFile(s.id) })),
      })),
      initial: DEFAULT_TICKED_SNACKS.filter((id: string) => ids.has(id)).slice(0, rec),
    };
  }
  if (screen === 'kitchen') {
    // The button's live count: mealsCookable for every state the tiles can be in, keyed
    // "<size>|<count>|<oven>|<big pot>". One of slow cooker, oven and big pot is always on.
    const cookable: any = {};
    for (const o of [...KITCHEN_COOKER_SIZES.map((x: any) => x.value), 'none']) {
      for (const c of o === 'none' ? [0] : COOKER_COUNTS.map((x: any) => x.value)) {
        for (const oven of [true, false]) for (const bigPot of [true, false]) {
          if (o === 'none' && !oven && !bigPot) continue;
          cookable[`${o}|${c}|${oven}|${bigPot}`] = mealsCookable({ cookerSize: o, oven, bigPot, cookerCount: c } as any).n;
        }
      }
    }
    out.cookable = cookable;
  }
  if (screen === 'cooking') {
    const c = await cookingState(f);
    out.cooking = {
      kcalTpd: c.kcalTpd, recommended: c.recommended, shown: c.shown,
      options: POTS_OPTIONS.map((o: any) => ({ value: o.value, label: o.label, blocked: c.blocked(o.value), sub: potsChoiceSub(o.value, c.tpdRule), pots: potsForChoice(o.value, c.tpdRule) })),
    };
  }
  if (screen === 'shop') {
    // WhereYouShopPicker opens on the live setting (the device's country on a first run); the store waits for a tap.
    out.shop = shopPickSeed(await loadNutritionAnswers(), false);
  }
  if (screen === 'breakfast') out.breakfastReady = getBreakfastReady();
  if (screen === 'picks') out.picker = await pickerView(f, ctx.pickerAnswers);
  if (screen === 'summary') out.summary = await summaryView();
  return out;
}

/** What the last pickerView worked from, so a chip change re-lists without replaying (pickerLists). */
let pickerState: any = null;

/**
 * CuratedFavoritesScreen's grid for one tab and a set of filter chips (21 Nov 2026): applyChips,
 * the sort (Most protein / Most calories, else easiest first), the breakfast order (How ready),
 * then orderBySkips, the goal shelf and Lower in salt on the mains tabs.
 */
function listsFor(st: any, tab: any, chips: string[], saved: string[]) {
  const slots = slotsForTab(tab);
  let out = batchMainsOnly(mealsForSlots(slots, st.allMeals, emptyFilter(), 'default'), slots as string[], st.batchPlanOn);
  if (chips.includes('saved')) out = out.filter((m: any) => saved.includes(m.slug));
  const kinds = ['chicken', 'beef', 'veggie'].filter((c) => chips.includes(c));
  if (kinds.length) out = out.filter((m: any) => { const p = String(m.primary_protein ?? ''); return kinds.some((k) => (k === 'veggie' ? p === 'plant' || p === 'eggs' : p === k)); });
  const ways = ['slow', 'oven'].filter((c) => chips.includes(c));
  if (ways.length) out = out.filter((m: any) => { const id = String(m.methods?.[0]?.id ?? ''); return ways.some((w) => (w === 'slow' ? id === 'slow_cooker' : id === 'oven' || hasOvenVersion(m))); });
  if (chips.includes('soup')) out = out.filter((m: any) => isSoup(m));
  if (chips.includes('quick')) out = out.filter((m: any) => { const e = effortMinutes(m); return e > 0 && e <= 10; });
  if (chips.includes('no_cook')) out = out.filter((m: any) => !((m.methods?.[0]?.equipment_required ?? []) as string[]).some((e) => HEAT.includes(e)));
  const macro = (m: any, k: string) => {
    const t = tubMacros(m);
    if (t) return k === 'protein' ? t.protein : t.kcal;
    const pm: any = m.plates?.[0]?.plate_macros;
    return Number(k === 'protein' ? pm?.protein_g : pm?.kcal) || 0;
  };
  const by = chips.includes('protein') ? 'protein' : chips.includes('kcal') ? 'kcal' : null;
  let sorted = out
    .map((m: any, i: number) => ({ m, i, e: effortMinutes(m), n: ingredientCount(m), v: by ? macro(m, by) : 0 }))
    .sort((a: any, b: any) => (by ? b.v - a.v : 0) || a.e - b.e || a.n - b.n || a.i - b.i)
    .map((x: any) => x.m);
  if (!by && tabSlot(tab) === 'breakfast') sorted = orderCuratedBreakfasts(sorted, st.bfReady);
  const { top, bottom } = orderBySkips(sorted, (m: any) => (st.skip.length ? skipVerdict(m, st.skip, { variantChoice: st.stored[m.slug] }) : { kind: 'clear' }));
  const mainsTab = (slots as string[]).some((x) => x === 'lunch' || x === 'dinner');
  const goal = st.shelfKind && mainsTab ? goalShelf(st.shelfKind, top) : [];
  const salt = st.keepSaltLower && mainsTab ? lowSaltShelf(withoutShelf(top, goal)) : [];
  [...top, ...bottom].forEach(st.card);
  return {
    top: top.map((m: any) => m.slug), low: bottom.map((m: any) => m.slug),
    goal: goal.map((x: any) => ({ slug: x.meal.slug, reason: x.reason })),
    salt: salt.map((x: any) => ({ slug: x.meal.slug, mg: x.sodiumMg })),
  };
}

/** A chip change: the active tab's grid again from the last picker view (no replay). */
function pickerLists(tabKey: string, chips: string[], saved: string[]) {
  const st = pickerState;
  if (!st) throw new Error('no picker');
  const tab = st.tabs.find((t: any) => tabId(t) === tabKey);
  if (!tab) throw new Error('no tab');
  const lists = listsFor(st, tab, chips, saved || []);
  return { lists, meals: st.meals };
}

/** CuratedFavoritesScreen's data for every tab: meals in grid order with all they need, shelves, mains count. */
async function pickerView(f: any, answers: any) {
  const allMeals = await pickerMeals(answers);
  const allergies: string[] = Array.isArray(answers.allergies) ? answers.allergies : [];
  const skip: string[] = (await loadFoodPrefs()).skip;
  const batchPlanOn = batchActive(answers, { batch: {} });
  const tabs = buildTabs(answers.mealsPerDay, answers.snackFrequency, answers.dessertFrequency, allMeals);
  const vc = f.picks?.versionChoices || {};
  const ok = f.picks?.allergenOk || {};
  const stored = await getVariantChoices();
  const cat = buildFoodCatalogue();
  const have = (f.picks?.useUp || []).map((id: string) => cat.find((x: any) => x.id === id)).filter(Boolean);
  const store = getShopStore();
  const meals: any = {};
  const card = (m: any) => {
    if (meals[m.slug]) return;
    const c = allergenCatch(m, allergies, { variantChoice: vc[m.slug] });
    const v = skip.length ? skipVerdict(m, skip, { variantChoice: stored[m.slug] }) : { kind: 'clear' };
    meals[m.slug] = {
      slug: m.slug, name: m.display_name, image: m.image_filename ?? m.plates?.[0]?.image_filename ?? null, effort: effortMinutes(m), ings: ingredientCount(m),
      noCook: !((m.methods?.[0]?.equipment_required ?? []) as string[]).some((e) => HEAT.includes(e)),
      bigBatch: (m.produces_servings ?? 1) > 1,
      quick: splitQuickOrMadeAhead([m]).quick.length > 0,
      full: m?.batch?.size === 'full',
      soup: isSoup(m),
      hero: heroPlateId(m),
      // Aldi shoppers (21 Nov 2026): "1 item not at Aldi" on the card.
      store: mealStoreNote(m, store),
      plates: (m.plates ?? []).map((p: any) => ({
        id: p.id, name: p.display_name, image: p.image_filename ?? null, stunt: !!p.is_stunt_plate, kcal: p.plate_macros?.kcal ?? 0, protein: p.plate_macros?.protein_g ?? 0,
        clash: c ? versionClashes(m, { plateId: p.id, variantId: cookingVariantId(m, vc[m.slug]) }, allergies, ok[m.slug]?.mode === 'leave_out' ? ok[m.slug].leaveOut ?? [] : []) : [],
        skipHas: skip.length ? (() => { const sv = skipVerdict(m, skip, { plateId: p.id, variantChoice: vc[m.slug] }); return sv.kind === 'has' ? foodList(sv.foods) : null; })() : null,
      })),
      catch: c ? { clashes: c.clashes, words: allergenList(c.clashes), heroClashes: c.heroClashes, heroWords: allergenList(c.heroClashes), culprits: c.culprits.map((x: any) => x.name), offer: c.offer, heroVariant: c.hero.variantId } : null,
      skip: v.kind === 'clear' ? null : {
        kind: v.kind, foods: foodList(v.foods), variantId: v.variantId || null, variantName: v.variantName || null,
        // onCardPress: the skip-free version is used only when it is allergen-safe too.
        safe: v.kind === 'version' ? !c || versionClashes(m, { plateId: heroPlateId(m), variantId: v.variantId }, allergies).length === 0 : true,
      },
    };
  };
  const shelfKind = BATCH_LIBRARY ? goalShelfKind(answers) : null;
  const keepSaltLower = BATCH_LIBRARY && wantsLowSalt(answers.keepLower);
  const st = { tabs, allMeals, batchPlanOn, skip, stored, shelfKind, keepSaltLower, bfReady: getBreakfastReady(), card, meals };
  pickerState = st;
  const tabsOut = tabs.map((tab: any) => {
    const slots = slotsForTab(tab);
    const base = batchMainsOnly(mealsForSlots(slots, allMeals, emptyFilter(), 'default'), slots as string[], batchPlanOn);
    const mainsTab = (slots as string[]).some((x) => x === 'lunch' || x === 'dinner');
    const tabAll = mealsForSlots(slots, allMeals, emptyFilter(), 'default');
    const useUp = have.length ? rankUseUp(tabAll, have).slice(0, 10).map(({ meal, hits }: any) => { card(meal); return { slug: meal.slug, sub: usesLabel(hits) }; }) : [];
    // unitsForTab's eligibility (which picks count in this tab), in shelf order.
    const eligible = base.map((m: any) => { card(m); return m.slug; });
    // The chips this tab offers (Saved and Most calories are the page's to add: hearts, the goal).
    return {
      id: tabId(tab), kind: tab.kind, shelf: tab.shelf || null, slot: tab.slot || null, label: tabLabel(tab), planSlot: tabSlot(tab), mainsTab,
      lists: listsFor(st, tab, [], []), useUp, eligible, hasSoup: base.some((m: any) => isSoup(m)),
    };
  });
  const mainsSettings = BATCH_LIBRARY && BATCH_PLANNER ? batchSettings ?? toBatchSettings(answers, null) : null;
  const rec = mainsSettings ? recommendedMainPicks(mainsSettings) : null;
  return {
    tabs: tabsOut, meals, batchPlanOn,
    mainsRec: rec, mainsLine: rec != null ? recommendMainsLine(rec) : null, mainsWhy: mainsSettings ? mainPicksWhy(mainsSettings) : null,
    shelf: shelfKind ? goalShelfCopy(shelfKind) : null,
    // Most calories (a chip) only when bulking or eating enough is hard.
    wantsMore: shelfKind === 'easy' || answers?.goal === 'gain_weight' || answers?.goal === 'gain_strength',
    avoid: Array.from(checkableAllergies(allergies)).length ? allergenList(allergies.filter((a) => checkableAllergies([a]).size)) : '',
    unlabelled: unlabelledAllergies(allergies),
    mealVariety: answers.mealVariety, dessertFrequency: answers.dessertFrequency,
  };
}

/** The picks as the generator's favourites (CuratedFavoritesScreen scopedPicks over the selection). */
function picksOf(f: any) {
  return (f.picks?.keys || []).map((k: string) => scopedPick(k, f.picks?.ours || []));
}

/**
 * The picker's live lines, from the real generator (21 Nov / 4 Dec 2026): the fit line (checkPicks),
 * and the This week / Later strip and the week badges (pickTurns). Both read loadMealPromptInputs
 * with the screen's answers and the selection, as the screen does.
 */
async function pickerLive(about: any, f: any) {
  const ctx = await replay(about, f, 'picks');
  if ((f.picks?.useUp || []).length) await saveUseUp(f.picks.useUp);
  const base: any = await loadMealPromptInputs();
  const answers = { ...base.answers, ...ctx.pickerAnswers };
  const picks = picksOf(f);
  let fit: string | null = null;
  if (picks.length) {
    try {
      const res = checkPicks({ ...base, answers, favorites: { ...base.favorites, picks } });
      fit = res.proteinShort ? 'short' : res.fits ? 'fits' : null;
    } catch (e) { fit = null; }
  }
  const batchPlanOn = batchActive(ctx.pickerAnswers, { batch: {} });
  const turns = batchPlanOn ? pickTurns({ ...base, answers, favorites: { ...base.favorites, picks, slugs: [] } }) : null;
  return { fit, turns: turnsView(turns) };
}

/** A look-ahead with each main's name and photo, and its tag. */
function turnsView(t: any) {
  if (!t) return null;
  const lookup = mealLookup();
  return {
    potsThisWeek: t.potsThisWeek,
    turns: t.turns.map((x: any) => {
      const m: any = lookup[x.slug];
      return { slug: x.slug, week: x.week, ours: x.ours, tag: turnTag(x.week), name: withoutPotTag(String(m?.display_name ?? x.slug)), image: m?.image_filename ?? m?.plates?.[0]?.image_filename ?? null };
    }),
  };
}

/** "Pick for me": the mains the build would choose with nothing picked, the recommended number of them. */
async function pickForMeView(about: any, f: any, n: number) {
  const ctx = await replay(about, f, 'picks');
  if ((f.picks?.useUp || []).length) await saveUseUp(f.picks.useUp);
  const base: any = await loadMealPromptInputs();
  return pickForMe({ ...base, answers: { ...base.answers, ...ctx.pickerAnswers } }, n);
}

/** "Fill my week": the best use-up meals for every tab that has no picks yet (CuratedFavoritesScreen.fillWeek). */
async function fillWeek(about: any, f: any) {
  const ctx = await replay(about, f, 'picks');
  const answers = ctx.pickerAnswers;
  const allMeals = await pickerMeals(answers);
  const allergies: string[] = Array.isArray(answers.allergies) ? answers.allergies : [];
  const skip: string[] = (await loadFoodPrefs()).skip;
  const stored = await getVariantChoices();
  const vc = f.picks?.versionChoices || {};
  const okMap = f.picks?.allergenOk || {};
  const cat = buildFoodCatalogue();
  const have = (f.picks?.useUp || []).map((id: string) => cat.find((x: any) => x.id === id)).filter(Boolean);
  const tabs = buildTabs(answers.mealsPerDay, answers.snackFrequency, answers.dessertFrequency, allMeals);
  const next = new Set<string>(f.picks?.keys || []);
  let n = 0;
  for (const tab of tabs) {
    const slot = tabSlot(tab);
    if ([...next].some((k) => k.startsWith(slot + '|'))) continue;
    const meals = mealsForSlots(slotsForTab(tab), allMeals, emptyFilter(), 'default');
    const ok = (m: any) =>
      !(allergenCatch(m, allergies, { variantChoice: vc[m.slug] }) && plateClashesOf(m, heroPlateId(m), allergies, okMap, vc).length > 0) &&
      (skip.length ? skipVerdict(m, skip, { variantChoice: stored[m.slug] }).kind : 'clear') !== 'has';
    for (const p of fillFromUseUp([{ slot, meals }], have, ok)) {
      const meal = meals.find((m: any) => m.slug === p.slug);
      if (!meal) continue;
      next.add((meal.plates?.length ?? 0) > 1 ? scopeKey(slot, `${meal.slug}:${meal.plates[0].id}`) : scopeKey(slot, meal.slug));
      n++;
    }
  }
  return { keys: [...next], added: n, names: have.map((x: any) => x.name.toLowerCase()).slice(0, 3).join(', ') };
}

/** NutritionSummaryScreen's data: the resolved answers, the plan's macros, the phase note, the side rows. */
async function summaryView() {
  const a: any = await resolveNutritionAnswers();
  const profile: any = await loadGoalsProfile();
  const favs = await loadCuratedFavoritesV2();
  const macros = resolvePlanMacros(a, profile);
  const sleep = (await WorkoutStorage.loadSleepOptimizationResults())?.formData;
  const prefs = await loadFoodPrefs();
  const skipNames = prefs.skip.map((id: string) => foodById(id)?.name).filter(Boolean);
  const phase = profile && profile.goalWeightKg != null ? derivePhase(profile) : null;
  const seed = profile ? routeNutritionSeed(profile) : null;
  // Picking flow (4 Dec 2026): the favourite mains as a carousel, tagged from the real look-ahead.
  let turns: any = null;
  try { turns = turnsView(pickTurns((await loadMealPromptInputs()) as any)); } catch (e) { turns = null; }
  return {
    answers: a,
    macros,
    turns,
    favCount: (favs.picks ?? []).length || (favs.slugs ?? []).length,
    sleep: sleep?.bedtime && sleep?.wakeTime ? { bedtime: sleep.bedtime, wakeTime: sleep.wakeTime, level: sleep.optimizationLevel } : null,
    skip: skipNames.length ? skipNames.join(', ') : null,
    note: phase ? { phase, bf: profile.currentBodyFatPct, trainingState: profile.trainingState, seedPct: seed?.targetRatePercentage, weightKg: profile.currentWeightKg } : null,
    labels: {
      training: trainingTimeLabel(a.trainingMinutesPerWeek, a.trainingSessionsPerWeek), meat: dietPatternLabel(a.dietPattern), keepLower: keepLowerLabel(a.keepLower),
      appetite: BATCH_PLANNER && asksAppetite(a.goal) ? (Array.isArray(a.eatingChallenges) ? (hasLowAppetite(a.eatingChallenges) ? 'Yes' : 'No') : 'Not set') : null,
      // Picking flow (4 Dec 2026): Kitchen, Cooking and Where you shop replace the slow cooker, blender, freezer, shop, stock up and plan length rows.
      kitchen: kitchenLabel({ slowCooker: a.slowCooker, oven: a.oven, bigPot: a.bigPot, fryingPan: a.fryingPan, blender: a.blender }),
      cooking: potsChoiceLabel(a.potsChoice ?? (a.slowCooker ? potsChoiceOf({ ...(batchSettings ?? {}), ...(a.shopCadence ? { cadence: a.shopCadence } : {}) }, tubsPerDayForKcal(macros?.calories)) : null)),
      shop: shopChoiceText(),
    },
  };
}

// ---------------------------------------------------------------------------
// The build
// ---------------------------------------------------------------------------

/** Every meal a plan can hold (for the photo index), with plate photos. */
function allMeals() {
  const out: any[] = [];
  for (const m of Object.values(CURATED_MEALS) as any[]) out.push({ slug: m.slug, image_filename: m.image_filename, batch: m.batch ? { variant_of: m.batch.variant_of } : undefined, plates: (m.plates ?? []).map((p: any) => ({ id: p.id, image_filename: p.image_filename })) });
  for (const m of batchFoodViews() as any[]) out.push({ slug: m.slug, image_filename: m.image_filename });
  return out;
}

/** The meal lookup useMealLookup builds on a phone with no own meals: curated + seeds and add-ons. */
function mealLookup() {
  const merged: any = { ...CURATED_MEALS };
  for (const v of batchFoodViews() as any[]) if (v?.slug) merged[v.slug] = v;
  return merged;
}

/** The last build, so the gap panel can check fixes against it (MealBuildScreen's `result`). */
let lastResult: any = null;
let lastFixes: any[] = [];

/**
 * MealBuildScreen: the answers replayed through every screen, then
 * generateMealPlanFromStorage(undefined, [], recent, plans, checkIn, accepted)
 * as a first build calls it (no saved plans, no freezer check-in), and
 * `accepted` when "Add X" on the batch note asked for a rebuild.
 */
async function buildMeals(about: any, food: any, opts: any = {}) {
  lastPicks = null;
  await replay(about, food, 'build');
  const picked = lastPicks;
  const t0 = Date.now();
  const r = await generateMealPlanFromStorage(undefined, [], [], [], undefined, opts.accepted ?? null);
  const ms = Date.now() - t0;
  lastResult = r;
  lastFixes = [];
  return { ms, mealPicks: picked, dayRows: dayRows(r.plan), ...(await resultView(r)) };
}

/** What the page draws from a built plan: act 2, the batch note, the week list, the gap, the days, the cooks, the shopping list. */
async function resultView(r: any) {
  const { plan, report } = r;
  const favs = await loadCuratedFavoritesV2();
  const lookup = withPlanSwaps(mealLookup(), plan);
  const cooks = (plan.batch?.cookDays ?? [])
    .filter((c: any) => (c?.pots ?? []).length)
    .sort((a: any, b: any) => (a.date < b.date ? -1 : 1))
    .map((cd: any) => {
      const session = prepSessionFromCook(cd, lookup, bookedByPot(plan.batch));
      return {
        date: cd.date,
        pots: cd.pots.map((p: any) => ({ name: p.name, recipe: p.recipe, fullRecipe: p.fullRecipe, tubs: p.tubs, toFridge: p.toFridge, toFreezer: p.toFreezer, method: p.method })),
        handsOnMinutes: session.totals.activeMinutes,
        tubs: cd.pots.reduce((n: number, p: any) => n + (Number(p.tubs) || 0), 0),
      };
    });
  const inputs = resolveGroceryInputs({ plan, choices: {} as any, mealLookup: lookup, batch: true, myFoods: sanitizeMyFoods(await WorkoutStorage.loadMyFoods()) });
  const rows = (inputs.view?.rows ?? []).map((row: any) => {
    const id = row.batch?.ingredientId ?? (String(row.key).startsWith('ing:') ? String(row.key).slice(4).split('|')[0] : null);
    const negligible = !!(id && (INGREDIENTS as any)[id]?.is_pantry_negligible);
    return { key: row.key, name: row.name, amount: row.amount, category: row.category, note: row.note || null, section: row.section || null, negligible };
  });
  const grid = weekGrid(plan, report.frozen);
  const gap = gapToShow(report);
  const myFoodsNow = sanitizeMyFoods(await WorkoutStorage.loadMyFoods());
  const home = homeView(plan, inputs, myFoodsNow);
  const homeShopped = homeView(plan, inputs, myFoodsNow, true);
  const shop = await shopView(plan, inputs);
  return {
    plan: {
      startDate: plan.startDate, endDate: plan.endDate, dailyMeals: plan.dailyMeals, targets: plan.targets, name: plan.name, cookDayCount: (plan.batch?.cookDays ?? []).length,
      // Start when you're ready (22 Nov 2026): a new batch plan waits for its start; its days read "Day 2", its cook "Cook day".
      startPending: plan.startPending ?? null,
      dayLabels: Object.fromEntries([...Object.keys(plan.dailyMeals ?? {}), ...(plan.batch?.cookDays ?? []).map((c: any) => c.date)].map((d) => [d, pendingDayLabel(plan, d)])),
    },
    report: {
      days: report.days, targets: report.targets, misses: report.misses, counts: report.counts, avg: report.avg, kept: report.kept,
      dropped: (report.dropped ?? []).map((slot: string) => ({ slot, word: slotNoteWord(slot) })),
      proteinCeiling: report.proteinCeiling ?? null, kcalGap: report.kcalGap ?? null,
      batch: report.batch ? { potsToCook: report.batch.potsToCook, tubsBanked: report.batch.tubsBanked, tubsFromStock: report.batch.tubsFromStock, status: report.batch.status, tubsPerDay: report.batch.tubsPerDay, ownTubsPerDay: report.batch.ownTubsPerDay } : null,
    },
    favourites: favs.picks?.length ?? report.counts.favourites,
    grid: { days: grid.days, cells: grid.rows.flat().map((c: any) => ({ key: c.key, slug: c.slug ?? null, image: c.image ?? null, batch: !!c.batch, frozen: !!c.frozen })) },
    wall: wallImages(favs, plan),
    note: batchBuildNote((report as any).batch, { pending: !!plan.startPending }),
    week: batchWeekList(plan),
    // WeekListPanel (13 Nov 2026): the ring and bars, then the week as plate rows.
    fit: weekFitData(report, (plan as any).batch),
    dayKcal: Object.fromEntries(((report as any).days ?? []).map((d: any) => [d.date, d.kcal])),
    plates: weekPlates(plan),
    gap,
    // GapPanel's plain-fact lines (fixes.ts gapWhyLine / gapNoOptionsLine).
    gapLines: gap ? { why: gapWhyLine(report, gap === 'kcal' && report.kcalGap ? 'kcal' : 'protein', !!plan.batch), none: gapNoOptionsLine(report, gap === 'kcal' && report.kcalGap ? 'kcal' : 'protein') } : null,
    cooks,
    home,
    homeShopped,
    shop,
    grocery: { rows, sections: (inputs.batchShop?.sections ?? []).map((s: any) => ({ key: s.key, title: s.title })), freezerLine: inputs.batchShop?.freezerLine ?? null, categoryOrder: CATEGORY_ORDER, categoryNames: CATEGORY_NAMES },
  };
}

// ---------------------------------------------------------------------------
// Nutrition home (NutritionHomeScreen, 8 Dec 2026: Shop · Prep · Eat) and the
// shopping list (GroceryListScreen), for the plan just built. A first plan on a
// fresh phone: nothing ticked, no pots banked, no prep done, one plan saved.
// ---------------------------------------------------------------------------

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const localTodayISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;
};
const clockToMinutes = (t?: string): number => {
  if (!t) return 24 * 60;
  const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return 24 * 60;
  let h = parseInt(m[1], 10) % 12;
  if ((m[3] || '').toUpperCase() === 'PM') h += 12;
  return h * 60 + parseInt(m[2], 10);
};
/** NutritionHomeScreen.titleProgress. */
const titleProgress = (label: string): string => label.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\bOf\b/, 'of');

/** NutritionHomeScreen.getHeroToday, as files instead of image sources. */
function heroToday(original: any, todayISO: string, foodOf: any) {
  if (!original?.dailyMeals) return null;
  const keys = Object.keys(original.dailyMeals).sort();
  if (!keys.length) return null;
  const curatedBySlug = new Map<string, any>();
  Object.values(CURATED_MEALS).forEach((m: any) => curatedBySlug.set(m.slug, m));
  const todayName = WEEKDAY_NAMES[new Date(`${todayISO}T12:00:00`).getDay()];
  const isoKeys = keys.every((k) => /^\d{4}-\d{2}-\d{2}$/.test(k));
  const phase = !isoKeys ? 'undated' : todayISO < keys[0] ? 'before' : todayISO > keys[keys.length - 1] ? 'after' : 'during';
  const pending = isStartPending(original);
  let key: string | undefined = pending ? undefined : keys.find((k) => k === todayISO);
  if (!key && (phase === 'before' || pending)) key = keys[0];
  if (!key) key = keys.find((k) => (original.dailyMeals[k]?.dayName || '') === todayName);
  if (!key) key = keys[0];
  const dayIndex = keys.indexOf(key);
  const day: any = original.dailyMeals[key];
  const sorted = [...(day?.meals || [])].sort((a: any, b: any) => clockToMinutes(a.time) - clockToMinutes(b.time));
  const combos = comboIndex(sorted);
  const rows = sorted.map((m: any, k: number) => ({ k, parts: combos.byLead.get(k) ?? [k] })).filter(({ k }: any) => !combos.hidden.has(k));
  const meals = rows
    .map(({ parts }: any) => {
      const entries = parts.map((k: number) => sorted[k]);
      return { m: entries.length > 1 ? comboMeal<any>(entries) : entries[0], entries };
    })
    .map(({ m, entries }: any, i: number) => {
      const curated = m.curated_meal_slug && !m.combo_parts ? curatedBySlug.get(m.curated_meal_slug) : undefined;
      const plate: any = curated?.plates?.find((p: any) => p.id === m.plate_id) ?? curated?.plates?.[0];
      const filename = plate?.image_filename ?? curated?.image_filename ?? mealPhotoFile(m);
      const makeIt = !curated && isMakeItMeal(m);
      const lines = makeIt ? makeItLines(entries, foodOf) : [];
      return {
        key: `${key}_${i}`,
        name: curated ? plate?.display_name || curated.display_name : m.name || 'Meal',
        image: filename && (MEAL_IMAGES as any)[filename] ? filename : null,
        images: Array.isArray(m.combo_photos) && m.combo_photos.length > 1 ? m.combo_photos.filter((f: string) => (MEAL_IMAGES as any)[f]) : null,
        type: m.type, time: m.time,
        calories: Number(m.calories) || null,
        protein: Number(m.macros?.protein) || null,
        slug: curated?.slug ?? null,
        plateId: m.plate_id ?? plate?.id ?? null,
        makeIt, lines, makeItLabel: makeIt ? makeItLabel(lines) : null,
      };
    });
  const d = new Date(`${keys[0]}T12:00:00`);
  const mon = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.getMonth()];
  const startLabel = `STARTS ${WEEKDAY_NAMES[d.getDay()].slice(0, 3).toUpperCase()} ${d.getDate()} ${mon}`;
  const progressLabel = pending ? 'NOT STARTED' : phase === 'before' ? startLabel : phase === 'after' ? 'FINISHED' : `DAY ${dayIndex + 1} OF ${keys.length}`;
  const progress = pending || phase === 'before' ? 0 : phase === 'after' ? 1 : (dayIndex + 1) / keys.length;
  const target = dayTarget(original, key, day?.meals ?? []);
  return { meals, phase, progressLabel, progress, totals: { calories: target.calories, protein: target.protein }, dateKey: key };
}

/** NutritionHomeScreen.getPlanDailyAverages (the original plan's day targets). */
function planDailyAverages(original: any): { kcal: number; protein: number } | null {
  let k = 0, p = 0, n = 0;
  for (const [date, day] of Object.entries<any>(original?.dailyMeals ?? {})) {
    if (!day?.meals?.length) continue;
    const t = dayTarget(original, date, day.meals);
    k += t.calories; p += t.protein; n++;
  }
  return n > 0 && k > 0 ? { kcal: Math.round(k / n / 10) * 10, protein: Math.round(p / n) } : null;
}

/** `shopped`: the list after Done shopping (every row ticked), as the home reads it on return. */
function homeView(plan: any, inputs: any, myFoods: any, shopped = false) {
  const today = localTodayISO();
  const rows = inputs?.view?.rows ?? null;
  const prepSession = buildPrepSession(plan);
  const batches = prepBatches(prepSession);
  const flow = homeFlow({
    plan, today, batchOn: BATCH_PLANNER,
    shop: rows ? groceryTickCount(rows, shopped ? { ticks: Object.fromEntries(rows.map((r: any) => [r.key, true])) } : null) : null,
    shopBySection: rows ? groceryTickCountBySection(rows, shopped ? { ticks: Object.fromEntries(rows.map((r: any) => [r.key, true])) } : null) : {},
    bankedPotIds: [],
    prep: { batches: batches.length, done: 0 },
  });
  const day = heroToday(plan, today, makeItFoodResolver(myFoods));
  const heroMeals = day?.meals ?? [];
  const has = (f: string) => !!(MEAL_IMAGES as any)[f];
  const eatIndex = heroMealIndex(flow.stage, heroMeals as any);
  let hero: any = null;
  if (flow.stage === 'shop') hero = { kind: 'photos', photos: weekFanFiles(plan, has), eyebrow: 'This week', title: "Week's shopping", meta: [itemsLine(flow.shopLeft)] };
  else if (flow.stage === 'prep') {
    const groups = [...(prepSession?.cookAhead ?? []), ...(prepSession?.prepAhead ?? [])];
    const pots = cookPotFiles(plan, flow.cookDate, has);
    const files = [...prepGroupFiles(groups as any, has).filter((f) => !pots.includes(f)), ...pots];
    const n = batches.length;
    const cook = (plan?.batch?.cookDays ?? []).find((c: any) => c?.date === flow.cookDate);
    hero = { kind: 'photos', potRecipes: (cook?.pots ?? []).map((p: any) => p.recipe), photos: files, eyebrow: 'This week', title: 'Meal prep', meta: [formatPrepTime(prepMakespan(batches)), n ? `${n} ${n === 1 ? 'batch' : 'batches'}` : ''].filter(Boolean) };
  } else if (heroMeals.length) hero = { kind: 'meal', index: flow.stage === 'eat' ? eatIndex : 0 };
  const averages = planDailyAverages(plan);
  const thumb = heroMeals.find((m: any) => m.image)?.image ?? null;
  return {
    dateLine: flow.pending ? 'NOT STARTED' : todayShort(),
    flow, hero, ringIndex: eatIndex, meals: heroMeals,
    dayTotals: day?.totals ?? null,
    dayWord: flow.pending ? 'Day 1' : 'Today',
    plan: {
      name: plan.name, thumb,
      pct: day ? Math.max(2, Math.round(day.progress * 100)) : 0,
      sub: [day ? titleProgress(day.progressLabel) : null, averages ? `${averages.kcal.toLocaleString()} kcal` : null, averages ? `${averages.protein} g protein` : null].filter(Boolean).join(' · '),
    },
  };
}

/** GroceryListScreen for a batch plan, To buy, by aisle (its default view), nothing ticked. */
const SHOP_WALK: { cat: string; label: string; has: string[] }[] = [
  { cat: 'produce', label: 'Fruit & veg', has: ['vegetables', 'fruits'] },
  { cat: 'protein', label: 'Meat & fish', has: ['protein'] },
  { cat: 'dairy', label: 'Dairy & eggs', has: ['dairy'] },
  { cat: 'grains', label: 'Bread, rice & pasta', has: ['grains'] },
  { cat: 'pantry', label: 'Pantry', has: ['pantry'] },
  { cat: 'spices', label: 'Spices & herbs', has: ['spices'] },
  { cat: 'frozen', label: 'Frozen', has: ['frozen'] },
  { cat: 'other', label: 'Other', has: ['other'] },
];
async function shopView(plan: any, inputs: any) {
  const view = inputs?.view ?? null;
  const batchShop = inputs?.batchShop ?? null;
  if (!view) return null;
  const haveIds = new Set<string>(plan?.metadata?.useUpIngredients ?? []);
  const rows: any[] = applyOverlay(view.rows, null as any)
    .map((r: any) => (r.added || !(r.cost > 0) ? r : { ...r, cost: 0 }))
    .map((r: any) => (haveIds.size && !r.own && haveSome(r.key, haveIds) ? { ...r, amount: r.amount ? `${r.amount} · you have some` : 'You have some' } : r));
  const totals = groceryTotals(rows, {} as any, null as any);
  const region = getRegionChoice();
  const shopStore = getShopStore();
  const store = effectiveStore(shopStore, region);
  let raw: { cat: string; label: string; items: any[] }[];
  if (batchShop) {
    const cooks = batchShop.sections.filter((x: any) => x.kind === 'cook');
    const tag = (r: any) => {
      if (r.section === 'ahead') return { ...r, note: `Week 2 · freeze when home${r.note ? ` · ${r.note}` : ''}` };
      if (cooks.length > 1 && !r.note) {
        const sec = cooks.find((x: any) => x.key === r.section);
        const d = sec?.title.match(/^For (.+?)'s cook/)?.[1];
        if (d) return { ...r, note: `For ${d}'s cook` };
      }
      return r;
    };
    const mine = rows.filter((r) => r.section).map(tag);
    raw = [
      ...SHOP_WALK.map((w) => ({ cat: w.cat, label: w.label, items: mine.filter((r) => w.has.includes(r.category)) })),
      { cat: 'added', label: 'Added by you', items: rows.filter((r) => !r.section) },
    ].filter((g) => g.items.length > 0);
  } else {
    raw = CATEGORY_ORDER.map((cat: any) => ({ cat, label: (CATEGORY_NAMES as any)[cat], items: rows.filter((r) => r.category === cat) })).filter((g: any) => g.items.length > 0);
  }
  let groups = raw.map((g) => ({ ...g, items: g.items.map((r) => rowForStore(r, store, region)) }));
  if (store === 'aldi') {
    const away: any[] = [];
    groups = groups.map((g) => ({ ...g, items: g.items.filter((r) => { if (!notAtAldi(r)) return true; if (!away.some((x) => x.key === r.key)) away.push(r); return false; }) })).filter((g) => g.items.length > 0);
    if (away.length) groups.push({ cat: 'not-at-aldi', label: NOT_AT_ALDI_LABEL, items: away });
  }
  const undated = plan?.startPending === 'ask' || plan?.startPending === 'later';
  return {
    // GroceryListScreen's header line (a dated plan's range is planDateRange; /try/ plans are undated).
    headerSub: batchShop ? `${undated ? (batchShop.days > 7 ? '2 weeks' : 'This week') : shortDay(batchShop.shopDate)}${!undated && batchShop.days > 7 ? ' · 2 weeks' : ''}` : 'Whole week',
    notes: batchShop ? [batchShop.topUp?.line, batchShop.freezerLine].filter(Boolean) : [],
    reminder: labelReminderFor(await loadMyAllergies()),
    pill: `${shopChoiceFlag(region)}  ${shopChoiceLabel(region, shopStore)}`,
    totals: { remaining: totals.remaining, ticked: totals.ticked },
    doneBar: !!(undated && batchShop),
    groups: groups.map((g) => ({
      label: g.label,
      items: g.items.map((r: any) => ({
        key: r.key, name: r.name, amount: r.amount || '', own: !!r.own, wrap: !!r.wrapAmount,
        atHome: r.batch?.atHome || null, freeze: !!r.batch?.freeze, forLine: r.note ?? mealsForLine(r.meals) ?? '',
      })),
    })),
  };
}

/** GapPanel's checked options: each fix's week really rebuilt (checkFixes), as the app shows them. */
async function gapOptions() {
  if (!lastResult) throw new Error('no plan');
  const target = gapToShow(lastResult.report) ?? 'protein';
  lastFixes = await checkFixes(lastResult, target);
  return lastFixes.map((o: any, i: number) => ({
    i, inRange: !!o.inRange, otherMiss: o.otherMiss || null, value: o.value,
    fixes: o.fixes.map((fx: any) => ({ kind: fx.kind, slot: fx.slot, slug: fx.slug ?? null, name: fx.name ?? null, image: fx.image ?? null, answers: fx.answers ?? null, title: fixTitle(fx, lastResult.profile) })),
  }));
}

/** "Use this plan" on a gap option: the fixes saved (saveMealFixes), and that exact week is the plan. */
async function useGapOption(i: number) {
  const o = lastFixes[i];
  if (!o) throw new Error('no option');
  await saveMealFixes(o.fixes, lastResult.profile);
  return resultView({ plan: o.plan, report: o.report, profile: o.profile });
}

/** The hand-off: the plan is saved and "Got food to use up?" is cleared for the next one. */
async function handoff() {
  await clearUseUp().catch(() => undefined);
  return true;
}

/** For the parity script: the batch settings as the last replay left them (tubs a day included). */
async function batchSettingsNow() {
  return WorkoutStorage.loadBatchSettings();
}

export default { mealPicksView, mealPicksFill, mealPicksProduce, foodMatch, weekSkipHits, mainsUsing, rebuildMealsFromPass, mealPicksMains, mealPicksNow, questionPhotoFiles, batchSettingsNow, lockProfileFor, dayTimes, mealCopy, foodCatalogueView, foodSearch, skipImpact, mealView, fillWeek, pickerLists, pickerLive, pickForMeView, allMeals, buildMeals, gapOptions, useGapOption, handoff, initMeals, replay };
