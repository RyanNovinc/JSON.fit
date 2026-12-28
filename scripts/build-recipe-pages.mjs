#!/usr/bin/env node
/*
 * build-recipe-pages.mjs — one static page per PLATE at /r/<meal-slug>/<plate-id>/
 *
 * WHY: /r/?meal=X&plate=Y is client-rendered and GitHub Pages serves the same
 * file for every query string, so iMessage/WhatsApp/Messenger/Facebook — none of
 * which run JS — scrape one generic card for all 109 plates. These pages carry
 * a fully static head (og:title with the real macros, og:image, canonical,
 * Recipe JSON-LD) so the preview is correct without a line of JS executing.
 *
 * HOW: r/index.html is the template, not a thing to duplicate. We read it,
 * swap the block between BUILD:HEAD-START/END for the static head, and drop the
 * meal object into BUILD:DATA. The CSS and renderer are byte-identical to
 * the interactive page — edit r/index.html and re-run, never edit the output.
 *
 * The recipe itself (title, macros, ingredients, steps) is also written into the
 * body, so crawlers that don't run JavaScript see it. It is not a second renderer:
 * we run the page's own <script id="recipe-renderer"> here in Node (shellHTML(),
 * pure strings, no DOM) with the same meal object the page inlines, and on load
 * the page keeps that HTML as it is and only adds its listeners.
 *
 * The same pass writes the ROUTES table back into r/index.html so the
 * query-string page can bounce ?meal=&plate= straight to the static URL, and
 * refreshes the recipe block in sitemap.xml.
 *
 * USAGE (from the repo root):
 *     npm run build:recipes
 * Each app release: refresh r/meals.json from the app first (see the header of
 * scripts/refresh-offered-meals.mjs: dump.sh <app worktree>, then refresh-offered-meals.mjs).
 * Ingredients and steps come ONLY from meal.shown (the app's own formatted rows); the raw
 * recipe fields are not embedded in the pages, so nothing on the site can format them its own way.
 * Run npm run build:social first if images/meals/ changed — the og:image URLs
 * written here assume images/social/ is current.
 *
 * It also writes the meal cards into meals.html (see the meals.html block below).
 *
 * Then commit r/<meal-slug>/, r/index.html, meals.html and sitemap.xml.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { addSecurityHead } from './security-head.mjs';
import path from 'node:path';
import vm from 'node:vm';
import { platesOf, canonicalPlate } from './meal-plate.mjs';
import { gitLastmod } from './sitemap-lastmod.mjs';

const SITE = 'https://getcoast.fit';
const MEALS_JSON = path.resolve('r/meals.json');
// Meals the app no longer offers (scripts/refresh-offered-meals.mjs). Their pages are
// still built, so inbound links keep working, with a note pointing to the meals page;
// they stay out of the sitemap.
const RETIRED_JSON = path.resolve('r/meals-retired.json');
const TEMPLATE = path.resolve('r/index.html');
const OUT_ROOT = path.resolve('r');
const SITEMAP = path.resolve('sitemap.xml');
const SOCIAL_DIR = path.resolve('images/social');
const FALLBACK_OG_IMAGE = `${SITE}/og-image.png`;
const OG_IMAGE_WIDTH = 1200;
const OG_IMAGE_HEIGHT = 630;

/* ---------- helpers ---------- */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const titleCase = (s) => String(s || '').replace(/(^|[\s_-])(\w)/g, (_, sep, ch) => sep.replace(/[_-]/, ' ') + ch.toUpperCase());

const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);

// Inlined into a <script>. A closing script tag or "<!--" inside a description
// would end the block early, and raw U+2028/U+2029 are line terminators to a JS
// parser — escape all four so any string in meals.json embeds verbatim.
const jsonForScript = (obj) => JSON.stringify(obj)
  .replace(/</g, '\\u003c')
  .replace(/>/g, '\\u003e')
  .replace(/\u2028/g, '\\u2028')
  .replace(/\u2029/g, '\\u2029');

function slugifyImage(f) {
  if (!f) return '';
  const ext = (f.match(/\.(png|jpe?g|webp)$/i) || ['', 'png'])[1].toLowerCase();
  const base = f.replace(/\.(png|jpe?g|webp)$/i, '');
  const slug = base
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]/g, '').trim()
    .replace(/[\s_]+/g, '-').replace(/-+/g, '-')
    .toLowerCase();
  return slug + '.' + ext;
}

/* ---------- meal / plate accessors (field names match r/meals.json) ---------- */

// canonicalPlate: same rule the renderer uses, so /r/<slug>/ and a bare ?meal= land on the
// plate the interactive page would have opened. Shared with the cookbook (scripts/meal-plate.mjs).

// "On the table in N minutes" has to be true of at least one route through the
// recipe, so it's the QUICKEST method — not methods[0]. Butter chicken is 45min
// from scratch and 245 in the slow cooker, but 15 with jar sauce; 15 is the
// honest headline. Plate assembly time is on top of whichever you pick.
function totalMinutes(meal, plate) {
  const times = (meal.methods || [])
    .map((m) => num(m.time_total_minutes))
    .filter((t) => t != null && t > 0);
  const cook = times.length ? Math.min(...times) : 0;
  const assembly = num(plate.assembly_time_minutes) || 0;
  return Math.round(cook + assembly);
}

function fastestMethod(meal) {
  const ms = (meal.methods || []).filter((m) => num(m.time_total_minutes) != null);
  if (!ms.length) return (meal.methods || [])[0] || null;
  return ms.reduce((a, b) => (b.time_total_minutes < a.time_total_minutes ? b : a));
}

// Per-plate social card if build-social-images.mjs made one, else the meal's.
function ogImage(slug, plate) {
  const perPlate = path.join(SOCIAL_DIR, slug, `${plate.id}.jpg`);
  if (existsSync(perPlate)) return `${SITE}/images/social/${slug}/${plate.id}.jpg`;
  const perMeal = path.join(SOCIAL_DIR, `${slug}.jpg`);
  if (existsSync(perMeal)) return `${SITE}/images/social/${slug}.jpg`;
  return FALLBACK_OG_IMAGE;
}

// The in-page hero photo (not the social card) — mirrors imageUrl() in the renderer.
function heroImage(meal, plate) {
  const hosted = plate.photo_url || meal.photo_url;
  if (hosted) return hosted;
  const file = plate.image_filename || meal.image_filename;
  return file ? `${SITE}/images/meals/${slugifyImage(file)}` : '';
}

// The app's rows for a plate × method (scripts/app-meals/entry.ts).
const shownOf = (meal, plate, method) => {
  const byPlate = (meal.shown || {})[plate.id] || {};
  return (method && byPlate[method.id]) || byPlate[Object.keys(byPlate)[0]] || null;
};
// The page embeds the meal without the raw recipe text: the renderer reads meal.shown only.
function pageMeal(meal) {
  const m = { ...meal };
  m.methods = (meal.methods || []).map(({ ingredients, instructions, ...rest }) => rest);
  m.plates = (meal.plates || []).map(({ additional_ingredients, additional_instructions, ...rest }) => rest);
  return m;
}

/* ---------- head + schema ---------- */

// "<Dish>: Slow Cooker Meal Prep, 54 g Protein | Coast". The kind of recipe comes from
// the meal's own data (batch method, or the section the app lists it under) and the
// protein from this plate's own macros, the same number the page shows.
const BATCH_KIND = { slow_cooker: 'Slow Cooker Meal Prep', oven: 'Oven Bake Meal Prep', stove: 'One Pot Meal Prep' };
const SECTION_KIND = { breakfast: 'Breakfast', dessert: 'Dessert', backup: 'Protein Shake' };
function pageTitle(meal, plate) {
  const name = plate.display_name || meal.display_name;
  const kind = meal.batch ? BATCH_KIND[meal.batch.method] : SECTION_KIND[(meal.site || {}).section];
  const p = num((plate.plate_macros || {}).protein_g);
  const tail = [kind, p != null ? `${Math.round(p)} g Protein` : ''].filter(Boolean).join(', ');
  return `${name}${tail ? `: ${tail}` : ''} | Coast`;
}

function recipeSchema(meal, plate, url) {
  const method = fastestMethod(meal);
  const m = plate.plate_macros || {};
  const img = heroImage(meal, plate);

  const sh = shownOf(meal, plate, method);
  const ingredients = sh ? [...sh.base, ...sh.plate].map((r) => [r.qty, r.name].filter(Boolean).join(' ')) : [];
  const steps = sh
    ? [...sh.base_steps, ...sh.plate_steps].map((st) => ({ '@type': 'HowToStep', text: (st.title ? `${st.title}. ` : '') + st.text }))
    : [];

  const data = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: plate.display_name || meal.display_name,
    url,
    author: { '@type': 'Organization', name: 'Coast', url: SITE },
  };
  if (img) data.image = [img];
  if (plate.description) data.description = plate.description;
  if (meal.cuisine) data.recipeCuisine = titleCase(meal.cuisine);
  const mins = totalMinutes(meal, plate);
  if (mins > 0) data.totalTime = `PT${mins}M`;
  if (method && num(method.time_active_minutes)) data.prepTime = `PT${method.time_active_minutes}M`;
  if (meal.batch) data.recipeYield = `${meal.batch.tubs} tubs`;
  else if ((meal.produces_servings || 1) > 1) data.recipeYield = `${meal.produces_servings} serves`;
  if (ingredients.length) data.recipeIngredient = ingredients;
  if (steps.length) data.recipeInstructions = steps;

  const nut = { '@type': 'NutritionInformation' };
  if (m.kcal != null) nut.calories = `${Math.round(m.kcal)} kcal`;
  if (m.protein_g != null) nut.proteinContent = `${Math.round(m.protein_g)} g`;
  if (m.carbs_g != null) nut.carbohydrateContent = `${Math.round(m.carbs_g)} g`;
  if (m.fat_g != null) nut.fatContent = `${Math.round(m.fat_g)} g`;
  if (m.fiber_g != null) nut.fiberContent = `${Math.round(m.fiber_g)} g`;
  if (Object.keys(nut).length > 1) data.nutrition = nut;

  return data;
}

const minutes = (n) => {
  n = Math.round(n || 0);
  if (n < 60) return `${n} min`;
  const h = Math.floor(n / 60), r = n % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
};

// The meta description. Plain facts from the app data, no claims beyond them.
function describe(meal, plate, mealCount) {
  if (meal.retired) {
    return `This recipe is no longer in the Coast meal list. See the ${mealCount} meals the app plans with now at getcoast.fit/meals.html.`;
  }
  const b = meal.batch;
  if (b) {
    const st = (meal.meal_prep || {}).storage || {};
    const keeps = [st.fridge_days ? `${st.fridge_days} days in the fridge` : '', st.freeze_months ? `${st.freeze_months} month${st.freeze_months === 1 ? '' : 's'} in the freezer` : ''].filter(Boolean).join(' and ');
    return `One cook, ${b.tubs} tubs: ${b.hands_on_minutes} min hands-on, ${minutes(b.total_minutes)} in all. Keeps ${keeps}. Every ingredient, every step and the macros per tub.`;
  }
  const method = fastestMethod(meal) || {};
  const active = num(method.time_active_minutes);
  const lead = meal.site && meal.site.section === 'backup'
    ? `Didn't get to a meal? Blend this in about ${active || 4} minutes.`
    : `${active != null ? active + ' min hands-on' : minutes(totalMinutes(meal, plate))}, every ingredient and every step.`;
  return `${lead} One of ${mealCount} meals in Coast, with the macros per serve.`;
}

function buildHead(meal, plate, slug, mealCount) {
  const m = plate.plate_macros || {};
  const url = `${SITE}/r/${slug}/${plate.id}/`;
  const name = plate.display_name || meal.display_name;
  const image = ogImage(slug, plate);

  // "<Plate> · <kcal> cal · <protein>g protein" — the macros ARE the hook, so
  // they go in the title where every scraper shows them, not the description.
  const bits = [name];
  if (m.kcal != null) bits.push(`${Math.round(m.kcal)} cal`);
  if (m.protein_g != null) bits.push(`${Math.round(m.protein_g)}g protein`);
  const ogTitle = bits.join(' · ');

  const description = describe(meal, plate, mealCount);

  const schema = recipeSchema(meal, plate, url);

  return `<title>${esc(pageTitle(meal, plate))}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Coast">
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:secure_url" content="${esc(image)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="${OG_IMAGE_WIDTH}">
<meta property="og:image:height" content="${OG_IMAGE_HEIGHT}">
<meta property="og:image:alt" content="${esc(name)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(ogTitle)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
<meta name="twitter:image:alt" content="${esc(name)}">
<script type="application/ld+json" id="recipe-schema">
${JSON.stringify(schema, null, 2)}
</script>`;
}

/* ---------- template surgery ---------- */

function replaceRegion(html, marker, replacement, file, keepMarkers = false) {
  const start = `<!-- BUILD:${marker}-START`;
  const end = `<!-- BUILD:${marker}-END -->`;
  const i = html.indexOf(start);
  const j = html.indexOf(end);
  if (i === -1 || j === -1 || j < i) {
    console.error(`Missing BUILD:${marker} markers in ${file}. Re-add them or the build can't run.`);
    process.exit(1);
  }
  // keepMarkers: writing back into the template itself, so the region has to
  // stay findable next run. Otherwise (a generated page) drop the markers —
  // their text describes the template, and repeating it on 109 outputs would
  // just invite someone to edit a file that gets overwritten.
  if (keepMarkers) {
    const startCommentEnd = html.indexOf('-->', i) + 3;
    return html.slice(0, startCommentEnd) + '\n' + replacement + '\n' + html.slice(j);
  }
  return html.slice(0, i) + replacement + html.slice(j + end.length);
}

/* ---------- main ---------- */

let meals;
try {
  meals = JSON.parse(readFileSync(MEALS_JSON, 'utf8'));
} catch (e) {
  console.error(`Could not read ${MEALS_JSON}: ${e.message}`);
  console.error('Run this from the repo root (the folder that contains r/meals.json).');
  process.exit(1);
}

const mealCount = Object.keys(meals).length; // the offered meals only
if (existsSync(RETIRED_JSON)) {
  const retired = JSON.parse(readFileSync(RETIRED_JSON, 'utf8'));
  for (const [slug, meal] of Object.entries(retired)) if (!meals[slug]) meals[slug] = { ...meal, retired: true };
}
const template = readFileSync(TEMPLATE, 'utf8');
const slugs = Object.keys(meals);

// The page's own renderer, run once in a bare context; it hands back shellHTML() for a plate.
const rendererSrc = (template.match(/<script id="recipe-renderer">([\s\S]*?)<\/script>/) || [])[1];
if (!rendererSrc) {
  console.error('No <script id="recipe-renderer"> in r/index.html. The build needs it to write the recipe into each page.');
  process.exit(1);
}
const prerender = {};
vm.runInNewContext(rendererSrc, { window: { __PRERENDER__: prerender } }, { filename: 'r/index.html#recipe-renderer' });
const LOADING_ON = '<div class="state active" id="state-loading">';
const CONTENT_EMPTY = '<div class="state" id="state-content"><div class="content" id="content-inner"></div></div>';
function withBody(html, meal, plate) {
  if (!html.includes(LOADING_ON) || !html.includes(CONTENT_EMPTY)) {
    console.error('r/index.html: the loading / content states changed. Update withBody() in build-recipe-pages.mjs.');
    process.exit(1);
  }
  return html
    .replace(LOADING_ON, '<div class="state" id="state-loading">')
    .replace(CONTENT_EMPTY, `<div class="state active" id="state-content"><div class="content" id="content-inner">${prerender.render(pageMeal(meal), plate.id)}</div></div>`);
}

const routes = {};
const sitemapUrls = [];
let pages = 0, redirects = 0, missingImages = 0, retiredPages = 0;

for (const slug of slugs) {
  const meal = meals[slug];
  const plates = platesOf(meal);
  if (!meal || !plates.length) {
    console.warn(`  skipped ${slug} — no plates`);
    continue;
  }

  const canon = canonicalPlate(meal);
  routes[slug] = { canonical: canon.id, plates: plates.map((p) => p.id) };

  // A meal the app no longer has: every old URL redirects to the meals page (noindex).
  if (meal.retired) {
    const stub = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="robots" content="noindex,follow">
<link rel="canonical" href="${SITE}/meals.html">
<meta http-equiv="refresh" content="0;url=/meals.html">
<title>${esc(meal.display_name)} | Coast</title>
</head>
<body><script>location.replace('/meals.html');</script>
<p>This recipe is no longer in Coast. <a href="/meals.html">See the meals in the app</a>.</p></body>
</html>
`;
    for (const plate of plates) {
      mkdirSync(path.join(OUT_ROOT, slug, plate.id), { recursive: true });
      writeFileSync(path.join(OUT_ROOT, slug, plate.id, 'index.html'), addSecurityHead(stub), 'utf8');
      retiredPages++;
    }
    writeFileSync(path.join(OUT_ROOT, slug, 'index.html'), addSecurityHead(stub), 'utf8');
    continue;
  }

  for (const plate of plates) {
    const outDir = path.join(OUT_ROOT, slug, plate.id);
    const url = `${SITE}/r/${slug}/${plate.id}/`;

    const banner = `<!-- GENERATED by scripts/build-recipe-pages.mjs from r/index.html + r/meals.json. Do not edit. -->\n`;
    let html = replaceRegion(template, 'HEAD', banner + buildHead(meal, plate, slug, mealCount), 'r/index.html');
    html = replaceRegion(
      html,
      'DATA',
      `<script>window.__ROUTES__=null;window.__RECIPE__=${jsonForScript({ slug, plateId: plate.id, meal: pageMeal(meal) })};</script>`,
      'r/index.html',
    );
    html = withBody(html, meal, plate);

    mkdirSync(outDir, { recursive: true });
    writeFileSync(path.join(outDir, 'index.html'), addSecurityHead(html), 'utf8');

    if (ogImage(slug, plate) === FALLBACK_OG_IMAGE) missingImages++;
    if (!meal.retired) sitemapUrls.push(url);
    pages++;
  }

  // /r/<meal-slug>/ with no plate would 404 otherwise. Cheap bounce to the
  // canonical plate; deliberately noindex so it can't compete with the real page.
  writeFileSync(
    path.join(OUT_ROOT, slug, 'index.html'),
    addSecurityHead(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="robots" content="noindex,follow">
<link rel="canonical" href="${SITE}/r/${slug}/${canon.id}/">
<meta http-equiv="refresh" content="0;url=/r/${slug}/${canon.id}/">
<title>${esc(meal.display_name)} | Coast</title>
</head>
<body><script>location.replace('/r/${slug}/${canon.id}/');</script>
<p>Redirecting to <a href="/r/${slug}/${canon.id}/">${esc(meal.display_name)}</a>.</p></body>
</html>
`),
    'utf8',
  );
  redirects++;
}

/* ---------- write the ROUTES table back into the query-string page ---------- */

const indexOut = replaceRegion(
  template,
  'DATA',
  `<script>window.__ROUTES__=${jsonForScript(routes)};window.__RECIPE__=null;</script>`,
  'r/index.html',
  true, // keep the markers — this file is the template for the next run
);
writeFileSync(TEMPLATE, addSecurityHead(indexOut), 'utf8');

/* ---------- sitemap ---------- */

let sitemapNote = 'sitemap.xml not found — skipped';
if (existsSync(SITEMAP)) {
  // lastmod: the last commit that changed the page (today if it changed in this build).
  const today = new Date().toISOString().slice(0, 10);
  const lastmod = (loc) => gitLastmod(path.relative(process.cwd(), path.join(OUT_ROOT, ...loc.slice(`${SITE}/r/`.length).split('/').filter(Boolean)))) || today;
  const block = sitemapUrls.map((loc) =>
    `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod(loc)}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>`
  ).join('\n');

  let xml = readFileSync(SITEMAP, 'utf8');
  const START = '  <!-- BUILD:RECIPES-START -->';
  const END = '  <!-- BUILD:RECIPES-END -->';
  if (xml.includes(START) && xml.includes(END)) {
    xml = xml.slice(0, xml.indexOf(START) + START.length) + '\n' + block + '\n' + xml.slice(xml.indexOf(END));
  } else {
    xml = xml.replace('</urlset>', `${START}\n${block}\n${END}\n</urlset>`);
  }
  writeFileSync(SITEMAP, xml, 'utf8');
  sitemapNote = `sitemap.xml — ${sitemapUrls.length} recipe URLs`;
}

/* ---------- meals.html: the meal cards and filter chips, written into the HTML ---------- */

// The cards were drawn only by JavaScript, so crawlers found no link to any recipe. The page's
// own <script id="meal-cards"> (pure builders) runs here on r/meals.json, the same file the page
// fetches, and its output goes into #chips and #grid. On load the page keeps them as they are.
const MEALS_HTML = path.resolve('meals.html');
let mealsNote = 'meals.html not found — skipped';
if (existsSync(MEALS_HTML)) {
  let page = readFileSync(MEALS_HTML, 'utf8');
  const cardsSrc = (page.match(/<script id="meal-cards">([\s\S]*?)<\/script>/) || [])[1];
  if (!cardsSrc) { console.error('meals.html: no <script id="meal-cards">. The build needs it to write the meal list.'); process.exit(1); }
  const ctx = { window: {} };
  vm.runInNewContext(cardsSrc, ctx, { filename: 'meals.html#meal-cards' });
  const all = ctx.mealList(JSON.parse(readFileSync(MEALS_JSON, 'utf8')));
  const swap = (re, fn, what) => {
    if (!re.test(page)) { console.error(`meals.html: ${what} not found. Update the meals.html block in build-recipe-pages.mjs.`); process.exit(1); }
    page = page.replace(re, fn);
  };
  swap(/(<div class="chips" id="chips" aria-label="Filter meals">)[\s\S]*?(<\/div><!-- \/chips)/, (_, a, b) => a + ctx.chipsHTML(all, 'all') + b, 'the #chips region');
  swap(/<div class="loading" id="loading"[^>]*>/, () => '<div class="loading" id="loading" style="display:none">', 'the #loading element');
  swap(/<div class="grid" id="grid"[^>]*>[\s\S]*?(<\/div><!-- \/grid)/, (_, b) => '<div class="grid" id="grid">' + ctx.featuredOrder(all).map(ctx.cardHTML).join('') + b, 'the #grid region');
  const schemaTag = `<script type="application/ld+json" id="meal-list-schema">${jsonForScript(ctx.listSchema(all))}</script>`;
  if (/<script type="application\/ld\+json" id="meal-list-schema">[\s\S]*?<\/script>/.test(page)) {
    page = page.replace(/<script type="application\/ld\+json" id="meal-list-schema">[\s\S]*?<\/script>/, () => schemaTag);
  } else {
    page = page.replace('</head>', () => `${schemaTag}\n</head>`);
  }
  writeFileSync(MEALS_HTML, addSecurityHead(page), 'utf8');
  mealsNote = `meals.html — ${all.length} meal cards written into the HTML`;
}

/* ---------- llms-full.txt: the "## All N meals" list ---------- */

// One line per offered meal from r/meals.json, so the list for AI crawlers changes with the app.
const LLMS_FULL = path.resolve('llms-full.txt');
if (existsSync(LLMS_FULL)) {
  const hm = (n) => { n = Math.round(n || 0); const h = Math.floor(n / 60), r = n % 60; return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`; };
  const KIND = { slow_cooker: 'slow cooker', oven: 'oven bake', stove: 'big pot' };
  const SECTION = { breakfast: 'Breakfast', dessert: 'Dessert', backup: 'Backup meal' };
  const offered = Object.entries(meals).filter(([, m]) => !m.retired);
  const lines = offered.map(([slug, m]) => {
    const plate = canonicalPlate(m);
    const pm = plate.plate_macros || {};
    const method = (m.methods || [])[0] || {};
    const per = m.batch ? 'per tub' : 'per serve';
    const kind = m.batch ? `makes ${m.batch.tubs} tubs, Batch meal, ${KIND[m.batch.method] || m.batch.method}` : SECTION[(m.site || {}).section] || 'Meal';
    return `- ${m.display_name}: ${Math.round(pm.kcal).toLocaleString('en-AU')} kcal, ${Math.round(pm.protein_g)} g protein ${per}, ${method.time_active_minutes} min hands-on, ${hm(method.time_total_minutes)} total, ${kind}. ${SITE}/r/${slug}/${plate.id}/`;
  });
  let txt = readFileSync(LLMS_FULL, 'utf8');
  const head = txt.search(/^## All \d+ meals$/m);
  const next = txt.indexOf('\n## ', head + 1);
  if (head > -1 && next > -1) {
    const intro = txt.slice(head, next).split('\n').slice(1).find((l) => l.startsWith('Each line:')) || '';
    txt = txt.slice(0, head) + `## All ${offered.length} meals\n\n${intro}\n\n${lines.join('\n')}\n` + txt.slice(next);
    writeFileSync(LLMS_FULL, txt, 'utf8');
    console.log(`llms-full.txt: meal list regenerated (${offered.length} meals). Check the Meals line under "What Coast does" in llms.txt and llms-full.txt, and the counts in meals.html.`);
  }
}

/* ---------- stale output ---------- */

// Renaming a plate leaves its old directory behind, still indexed and still
// serving a page. Report rather than delete — this is a committed site, and a
// stray rm here would be a silent content loss in someone's git history.
const expected = new Set();
for (const [slug, entry] of Object.entries(routes)) {
  expected.add(slug);
  for (const id of entry.plates) expected.add(`${slug}/${id}`);
}
const stale = [];
for (const slug of readdirSync(OUT_ROOT, { withFileTypes: true })) {
  if (!slug.isDirectory()) continue;
  if (!expected.has(slug.name)) { stale.push(`r/${slug.name}/`); continue; }
  for (const plate of readdirSync(path.join(OUT_ROOT, slug.name), { withFileTypes: true })) {
    if (plate.isDirectory() && !expected.has(`${slug.name}/${plate.name}`)) {
      stale.push(`r/${slug.name}/${plate.name}/`);
    }
  }
}

/* ---------- report ---------- */

console.log(`\n${pages} plate pages across ${redirects} meals; ${retiredPages} retired plate URLs redirect to /meals.html.`);
console.log(`  r/<meal-slug>/<plate-id>/index.html   static head + inlined meal`);
console.log(`  r/<meal-slug>/index.html              -> canonical plate (noindex)`);
console.log(`  r/index.html                          ROUTES table refreshed`);
console.log(`  ${sitemapNote}`);
console.log(`  ${mealsNote}`);
if (missingImages) {
  console.warn(`\n⚠ ${missingImages} page(s) fell back to ${FALLBACK_OG_IMAGE} — run "npm run build:social" first.`);
}
if (stale.length) {
  console.warn(`\n⚠ ${stale.length} director${stale.length === 1 ? 'y is' : 'ies are'} no longer in meals.json — delete by hand if intended:`);
  for (const s of stale) console.warn(`    ${s}`);
}
console.log('\nCommit r/, sitemap.xml and images/social/.');
