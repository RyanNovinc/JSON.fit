/**
 * meal-plate.mjs: which serving of a meal is "the" serving, shared by every page that shows one.
 *
 * The plain-named plate (display_name matches the meal's, e.g. "Beef Keema & Peas", the rice
 * one for batch mains), else the first non-stunt plate, else the first. The recipe pages
 * (build-recipe-pages.mjs) and the cookbook (build-cookbook.mjs) both use it, so the photo,
 * the "With it:" line, the macros and the on-the-day steps all describe the same serving.
 */
export const platesOf = (meal) => (Array.isArray(meal && meal.plates) ? meal.plates : []);

export function canonicalPlate(meal) {
  const ps = platesOf(meal);
  return ps.find((p) => p.display_name === meal.display_name)
    || ps.find((p) => !p.is_stunt_plate)
    || ps[0]
    || null;
}
