// Bundled by dump.sh against the app repo (APP_DIR is substituted at build time).
// Prints the meals the app OFFERS with BATCH_LIBRARY and BATCH_PLANNER on, plus the
// ingredient names, as JSON on stdout.
//
// Each meal also carries `shown`: what the app's recipe screen (RecipeDetailScreen) shows
// for every plate × method in its default state (opened from the meal library, not a plan
// day: one pot for a batch main, one portion otherwise, Size 1, the default sauce,
// Coles/Woolies in Australia, °C). It is built from the app's OWN functions, called the way
// the screen calls them: resolveBaseIngredients / resolveMealInstructions for the recipe,
// displayIngredient + ingredientRowForStore (+ scaleBatchNote, naanTextForStore, the
// cooked-rice row) for each ingredient row, formatTemperatures for each step, recipeStepFood
// for the food under each step, equipmentLabel / toolGroups / cookerSize for the KIT rows.
// The site's renderer prints these strings as they are; it formats nothing itself, so the
// site cannot drift from the app's formatting. The glue below mirrors RecipeDetailScreen's
// shownIngredient() and its baseStepTexts / plateStepTexts / stepFood / kitRows blocks: if
// those change in the app, change them here.
import { offeredMeals, isBreakfastMeal, isDessertMeal, isQuickOrMadeAhead, needsBlender } from 'APP_DIR/src/utils/offeredMeals';
import { INGREDIENTS } from 'APP_DIR/src/data/ingredients';
import { resolveBaseIngredients, resolveMealInstructions } from 'APP_DIR/src/utils/resolveMealIngredients';
import { displayIngredient } from 'APP_DIR/src/utils/ingredientScaling';
import { ingredientRowForStore, naanTextForStore } from 'APP_DIR/src/utils/shopStore';
import { scaleBatchNote } from 'APP_DIR/src/utils/cookPath';
import { COOKED_RICE_ID, servedWithCookedRice } from 'APP_DIR/src/utils/daySides';
import { formatTemperatures } from 'APP_DIR/src/utils/temperature';
import { recipeStepFood } from 'APP_DIR/src/utils/recipeStepFood';
import { ingredientTickKeys } from 'APP_DIR/src/utils/recipeIngredientTicks';
import { equipmentLabel, toolGroups } from 'APP_DIR/src/utils/stepNeeds';
import { cookerSize } from 'APP_DIR/src/utils/getItOut';
import { clampCookPortions, stepFor } from 'APP_DIR/src/utils/cookPortions';
import { withoutPotTag } from 'APP_DIR/src/utils/tubMealName';
import { hydrateRegionChoice } from 'APP_DIR/src/data/storeHints';

// The site's reader: Australia, Coles or Woolies (the app's default store), °C.
hydrateRegionChoice('au');
const STORE = 'cw' as const;
const TEMP = 'C' as const;

const nameOf = (id: string): string => (INGREDIENTS as any)[id]?.display_name ?? id;
const stepSummary = (step: any): string => (typeof step === 'string' ? step : step?.summary ?? step?.text ?? '');

// RecipeDetailScreen shownIngredient(), with the default store passed explicitly.
function shownIngredient(ing: any, producesServings: number, portions: number, planScale: number, pots?: number) {
  const { qty, name } = ingredientRowForStore(
    ing.ingredient_id,
    displayIngredient({ baseAmount: ing.base_amount, unit: ing.unit, producesServings, portions, planScale }),
    nameOf(ing.ingredient_id),
    STORE,
    'au',
  );
  const rice = ing.ingredient_id === COOKED_RICE_ID && String(ing.unit) === 'g' && producesServings > 0
    ? servedWithCookedRice((ing.base_amount * planScale * portions) / producesServings)
    : null;
  const note = rice ? rice.sub ?? undefined : naanTextForStore(scaleBatchNote(ing.notes ?? '', pots ?? 0), STORE, 'au') || undefined;
  return {
    name: rice && !rice.ready ? 'Uncooked rice' : name,
    qty: rice && !rice.ready ? `${rice.grams} g` : qty,
    ...(note ? { note } : {}),
  };
}

function formatTime(minutes: number): string {
  if (!minutes || minutes <= 0) return '—';
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60), r = minutes % 60;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

function shownFor(meal: any, plate: any, method: any) {
  const potStep = stepFor(meal.produces_servings);
  const isBatchPot = potStep > 1;
  const servings = clampCookPortions(undefined, meal.produces_servings);
  const size = 1;
  const pots = isBatchPot ? Math.max(1, Math.round(servings / potStep)) : 0;
  const variantId = (meal.sauce_variants ?? []).find((v: any) => v.is_default)?.id ?? meal.sauce_variants?.[0]?.id;
  const baseIngs = resolveBaseIngredients(meal, { methodId: method.id, variantId });
  const baseSteps = resolveMealInstructions(meal, method.id, variantId);
  const plateIngs: any[] = plate.additional_ingredients ?? [];
  const plateSteps: any[] = plate.additional_instructions ?? [];

  const base = baseIngs.map((ing: any) => shownIngredient(ing, meal.produces_servings, servings, isBatchPot ? 1 : size, pots));
  const plateRows = plateIngs.map((ing: any) => shownIngredient(ing, 1, servings, size));

  const baseTexts = baseSteps.map((s: any) => formatTemperatures(stepSummary(s), TEMP));
  const plateTexts = plateSteps.map((s: any) => formatTemperatures(stepSummary(s), TEMP));
  const bk = ingredientTickKeys('base', baseIngs.map((b: any) => b.ingredient_id));
  const pk = ingredientTickKeys('plate', plateIngs.map((a: any) => a.ingredient_id));
  const basePool = baseIngs.map((ing: any, i: number) => ({ key: bk[i], id: ing.ingredient_id, ...base[i] }));
  const platePool = plateIngs.map((ing: any, i: number) => ({ key: pk[i], id: ing.ingredient_id, ...plateRows[i] }));
  const food = recipeStepFood([...baseTexts, ...plateTexts], [...baseTexts.map(() => basePool), ...plateTexts.map(() => platePool)]);
  const foodRows = (i: number) => (food[i] ?? []).map((f: any) => ({ name: f.name, qty: f.from ? `from step ${f.from}` : f.qty ?? '' }));
  const step = (s: any, text: string, i: number) => ({
    ...(typeof s === 'object' && s?.title ? { title: s.title } : {}),
    text,
    food: foodRows(i),
  });

  const kit = Array.from(new Set([
    ...((method.equipment_required ?? []) as string[]).map((e) => {
      if (e === 'slow_cooker') {
        const v = cookerSize(meal?.batch?.vessel);
        return v ? `Slow cooker, ${v}` : 'Slow cooker';
      }
      return equipmentLabel(e as any);
    }),
    ...toolGroups(((method.tools ?? []) as any[]).filter((t) => t !== 'marker')).map((g) => g.label),
  ].filter((x): x is string => !!x)));

  const prep = plate.meal_prep ?? meal.meal_prep;
  const storage = prep?.storage;
  const totalSteps = baseSteps.length + plateSteps.length;
  const activeMins = method.time_active_minutes;
  return {
    title: withoutPotTag(plate.display_name),
    store_line: [
      isBatchPot ? `${pots} ${pots === 1 ? 'pot' : 'pots'}` : null,
      storage?.fridge_days ? `Fridge ${storage.fridge_days} days` : null,
      storage?.freeze_months ? `Freezer ${storage.freeze_months} months` : null,
    ].filter(Boolean).join(' · '),
    portions: servings,
    steps_line: `${totalSteps} ${totalSteps === 1 ? 'step' : 'steps'} · ${String(method.display_name).toLowerCase()} · ${
      activeMins ? `${formatTime(activeMins)} hands-on` : `~${formatTime(method.time_total_minutes + (plate.assembly_time_minutes ?? 0))}`}`,
    base,
    plate: plateRows,
    kit,
    prep_note: prep?.prep_note ?? null,
    base_steps: baseSteps.map((s: any, i: number) => step(s, baseTexts[i], i)),
    plate_steps: plateSteps.map((s: any, i: number) => step(s, plateTexts[i], baseSteps.length + i)),
  };
}

// offeredMeals(dietPattern, noBlender) since app 1.0.48; before: (batchLibrary, dietPattern, batchPlanner, noBlender).
const meals: any[] = (offeredMeals as any).length >= 1 ? (offeredMeals as any)(null, false) : (offeredMeals as any)(true, null, true, false);
const out = meals.map((m: any) => {
  const shown: Record<string, Record<string, any>> = {};
  for (const plate of m.plates ?? []) {
    shown[plate.id] = {};
    for (const method of m.methods ?? []) shown[plate.id][method.id] = shownFor(m, plate, method);
  }
  return {
    ...m,
    _flags: { breakfast: isBreakfastMeal(m), dessert: isDessertMeal(m), quick: isQuickOrMadeAhead(m), blender: needsBlender(m) },
    _shown: shown,
  };
});
const ingredients: Record<string, any> = {};
for (const [id, v] of Object.entries(INGREDIENTS as any)) {
  ingredients[id] = { display_name: (v as any).display_name, is_pantry_negligible: !!(v as any).is_pantry_negligible };
}
console.log(JSON.stringify({ meals: out, ingredients }));
