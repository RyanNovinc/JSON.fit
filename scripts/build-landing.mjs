#!/usr/bin/env node
/**
 * build-landing.mjs
 *
 * Builds the niche landing pages (/meal-prep/, /fifo/, /protein-first/) from the home page.
 * Same design, same sections, word for word; only the page's own message changes: title and
 * descriptions, hero, tags, the topic questions (and the FAQ JSON-LD) and the closing line.
 * General questions are pulled from the home page FAQ ({ home: '<question>' }), so they never drift.
 *
 * Run after any change to index.html so the landing pages pick it up:
 *   node scripts/build-landing.mjs
 *
 * Each page tags its analytics events with page_variant (see analytics-web.js) and sends
 * "Build my free plan" to /try/?v=<variant>. appStorePpid: paste the App Store Custom Product
 * Page id for that page once it exists in App Store Connect (empty = the normal store page).
 *
 * Copy rules: no em dashes, no made-up numbers, no prescription medicine names (TGA). Phases are
 * "cut" and "build". Never say one cook covers the week. Never promise exact macros: say "built
 * around your macros". The build stops if old wording gets back in (see BANNED).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://getcoast.fit';

const SLOW_COOKER_FAQ = {
  q: 'Do I need a slow cooker?',
  a: 'For 33 of the 46 batch meals, yes. The other 13 are 11 oven bakes and 2 big pot meals. Any 5.5 L slow cooker works: <a href="https://www.bigw.com.au/product/contempo-slow-cooker-5-5l/p/263539" rel="nofollow noopener" target="_blank">this one is $24 at Big W</a>. Not sponsored, no commission.',
};
// General questions, word for word from the home page.
const HOME_TRAIN = { home: 'I already train. My food is the mess.' };
const HOME_SAME = { home: "Won't I get sick of eating the same thing?" };
const HOME_GOAL = { home: 'Is it only for building muscle?' };
const HOME_COST = { home: 'How much does Coast cost?' };

// Hidden app description for Google on the landing pages.
const APP_DESCRIPTION = 'Coast takes your goal weight and body fat and plans the cut and build phases to get there from published research. It plans high-protein meals built around your macros and writes the shopping list: you cook your mains in one go, and most other meals are quick to make on the day. It also plans a gym program with sets, reps and rest already set.';

const PAGES = [
  {
    variant: 'meal-prep',
    phoneLine: 'Cook your mains in one go, built around your macros. Most take 10 minutes or less to prep.', // shown under the headline on phones only (the sub-heading is hidden there)
    startScene: 1, // phone preview opens on the meals scene (0 route, 1 meals, 2 training)
    appStorePpid: '', // TODO: Custom Product Page id for /meal-prep/ (App Store Connect)
    title: 'High Protein Meal Prep Built Around Your Macros | Coast',
    description: 'High protein meal prep for people who already train. Cook your mains in one go, built around your macros. Free app, no ads, no account.',
    ogTitle: 'Cook once. Eat for days.',
    ogDescription: 'You already train. Coast plans your food: one shopping list, mains cooked in one go and high protein meals built around your macros. Plus your route and a 1-year program. Free.',
    label: 'For people who already train',
    h1: 'You already train.<em>Your food falls apart by Wednesday.</em>',
    h1Long: true,
    sub: 'Cook your mains in one go and keep them in the fridge or freezer. Most take 10 minutes or less to prep and make 8 tubs, built around your macros. Your route and a 1-year training program come with it, free.',
    chips: [
      ['When to cut, when to build', ''],
      ['Cook once, eat for days', ''],
      ['1-year program', 'included'],
    ],
    faq: [
      HOME_TRAIN,
      { q: 'Is this high protein meal prep?', a: 'Yes. Your protein target comes from <a href="/research/">published research</a>, and your days are built around it. The batch meals use chicken, beef, pork, lamb or plant protein.' },
      SLOW_COOKER_FAQ,
      HOME_SAME,
      HOME_GOAL,
      HOME_COST,
    ],
    finalH2: 'Cook once.<br><em>Eat for days.</em>',
  },
  {
    variant: 'fifo',
    phoneLine: 'Camp food on site. At home, mains cooked in one go and meals built around your macros.', // shown under the headline on phones only (the sub-heading is hidden there)
    startScene: 1, // phone preview opens on the meals scene (0 route, 1 meals, 2 training)
    appStorePpid: '', // TODO: Custom Product Page id for /fifo/ (App Store Connect)
    title: 'FIFO Meal Prep and Workout Plan for Your Home Weeks | Coast',
    description: 'FIFO meal prep and a workout plan for your weeks at home. Cook your mains in one go. Free app, no ads, no account.',
    ogTitle: 'Back from swing? Your week is already planned.',
    ogDescription: 'For FIFO and shift workers: mains cooked in one go, meals built around your macros and a gym program, all for your weeks at home.',
    label: 'For FIFO and shift workers',
    h1: 'Back from swing.<em>Your week, already planned.</em>',
    h1Long: true,
    sub: 'On site it\'s camp food. At home, cook your mains in one go on your first day back and keep them in the fridge or freezer. Your meals are built around your macros, and you get a gym program, 2 to 6 days a week.',
    chips: [
      ['When to cut, when to build', ''],
      ['Cook once, eat for days', 'for your home weeks'],
      ['Gym program', '2 to 6 days'],
    ],
    faq: [
      { q: 'Does it plan my food on site?', a: 'Not yet. On swing you eat what the camp serves. Coast plans your home weeks: one shopping list, mains cooked in one go and meals built around your macros. Your calorie and protein targets are in the app, so you know what to aim for at the camp mess too.' },
      { q: 'Can the training fit around my roster?', a: 'You pick 2 to 6 training days a week, and the program is built for a gym, so it fits your weeks at home.' },
      { q: "I'm only home for a week. Is batch cooking worth it?", a: 'Yes. One cook makes 8 tubs, about 4 days of lunches and dinners, and every batch meal freezes, so anything left over waits for your next week home.' },
      SLOW_COOKER_FAQ,
      HOME_GOAL,
      HOME_COST,
    ],
    finalH2: 'Make your home weeks<br><em>count.</em>',
  },
  {
    variant: 'protein-first',
    phoneLine: 'High protein meals built around your macros, a steady cut and strength training, planned for you.', // shown under the headline on phones only (the sub-heading is hidden there)
    startScene: 1, // phone preview opens on the meals scene (0 route, 1 meals, 2 training)
    appStorePpid: '', // TODO: Custom Product Page id for /protein-first/ (App Store Connect)
    title: 'High Protein Meal Plan to Keep Muscle While Losing Weight | Coast',
    description: 'Lose weight and keep your muscle: a high protein meal plan built around your macros, a steady cut and strength training. Free app, no ads, no account.',
    ogTitle: 'Lose the fat. Keep the muscle.',
    ogDescription: 'A high protein meal plan built around your macros, a cut paced to keep muscle and a strength program, all planned for you. Cook your mains in one go. Free.',
    label: 'Losing weight, keeping muscle',
    h1: 'Lose the fat.<em>Keep the muscle.</em>',
    h1Long: false,
    sub: 'A high protein meal plan built around your macros, a cut paced so you hold onto muscle, and a strength program to give it a reason to stay. Cook your mains in one go. Most take 10 minutes or less to prep and make 8 tubs.',
    chips: [
      ['A steady cut', 'paced to keep muscle'],
      ['High protein meals', 'built around your macros'],
      ['Strength training', 'to keep muscle'],
    ],
    faq: [
      { q: 'How do I keep muscle while losing weight?', a: 'Three things the research agrees on: enough protein, strength training, and not cutting too fast. Coast plans all three: your protein target, a program that keeps you lifting, and a pace of about 0.5% of your body weight a week.' },
      { q: 'How much protein do I need?', a: 'It depends on your weight and your goal, and it is higher on a cut. The app works it out from published studies and builds your days around it. The studies are on the <a href="/research/">research page</a>.' },
      { q: "I've never lifted. Will the training work for me?", a: 'Yes. Pick 2 to 6 days a week at the gym. Every exercise shows how to do it, and the program tells you how hard to push on every set.' },
      SLOW_COOKER_FAQ,
      HOME_SAME,
      HOME_COST,
    ],
    finalH2: 'Lose the fat.<br><em>Keep what you built.</em>',
  },
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const text = (html) => html.replace(/<[^>]+>/g, '');

function replaceOnce(src, re, to, label) {
  const m = src.match(re);
  if (!m) throw new Error(`build-landing: "${label}" not found in index.html`);
  if (re.global) throw new Error('use a non-global regex');
  const all = src.split(m[0]).length - 1;
  if (all !== 1) throw new Error(`build-landing: "${label}" matched ${all} times`);
  return src.replace(re, typeof to === 'function' ? to : () => to);
}

// The home page's own questions and answers, read from its FAQ.
function homeFaq(home) {
  const block = home.match(/<div class="faq">([\s\S]*?)\n    <\/div>/);
  if (!block) throw new Error('build-landing: home FAQ not found');
  return [...block[1].matchAll(/<details><summary>([\s\S]*?)<\/summary><div class="a">([\s\S]*?)<\/div><\/details>/g)].map((m) => ({ q: m[1], a: m[2] }));
}

// Old wording that must not come back, checked on everything a person, Google or a share preview reads.
const BANNED = [/autopilot/i, /set (it|them) up once/i, /runs? itself/i, /\btrim/i, /\bbulk/i, /\breveal/i, /on your macros/i, /all week|whole week|for the week/i, /—|\s[–-]\s/, /og-cover|og-image|cap-welcome/];
function readable(html) {
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const attrs = [...html.matchAll(/\s(?:alt|title|aria-label|content)="([^"]*)"/g)].map((m) => m[1]).filter((v) => !v.includes("default-src"));
  const shots = [...html.matchAll(/images\/home\/[\w-]+/g)].map((m) => m[0]);
  const body = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '\n');
  return [...ld, ...attrs, ...shots, body].join('\n');
}

function build(page, home) {
  const general = homeFaq(home);
  const faq = page.faq.map((f) => {
    if (!f.home) return f;
    const hit = general.find((g) => g.q === f.home);
    if (!hit) throw new Error(`build-landing: "${f.home}" is no longer a home page question`);
    return hit;
  });
  let s = home;
  const url = `${SITE}/${page.variant}/`;
  const r = (re, to, label) => { s = replaceOnce(s, re, to, label); };

  r(/<meta name="page-variant" content="[^"]*">/, `<meta name="page-variant" content="${page.variant}">`, 'page-variant meta');
  r(/gtag\('set', \{'page_variant': '[^']*'\}\);/, `gtag('set', {'page_variant': '${page.variant}'});`, 'gtag page_variant');
  r(/<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>`, 'title');
  r(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(page.description)}">`, 'description');
  r(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(page.ogTitle)}">`, 'og:title');
  r(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(page.ogDescription)}">`, 'og:description');
  r(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`, 'og:url');
  r(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${esc(page.ogTitle)}">`, 'twitter:title');
  r(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${esc(page.ogDescription)}">`, 'twitter:description');
  r(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`, 'canonical');

  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: text(f.a) } })),
  };
  r(/<script type="application\/ld\+json">\s*\{\s*"@context": "https:\/\/schema.org",\s*"@type": "FAQPage"[\s\S]*?<\/script>/,
    `<script type="application/ld+json">\n${JSON.stringify(faqLd, null, 2)}\n</script>`, 'FAQ JSON-LD');

  r(/("applicationCategory": "HealthApplication",\s*"description": ")[^"]*"/, (m, a) => `${a}${APP_DESCRIPTION}"`, 'app JSON-LD description');
  r(/<div class="mp-t">Weekly meals built around your macros<\/div>/, '<div class="mp-t">Meals built around your macros</div>', 'preview meals line');

  r(/(<div class="hcopy">\s*<p class="label">)[^<]*(<\/p>)/, (m, a, b) => a + page.label + b, 'hero label');
  r(/<h1 id="h1">[\s\S]*?<\/h1>/, `<h1 id="h1"${page.h1Long ? ' class="long"' : ''}>${page.h1}</h1>`, 'h1');
  r(/<p class="sub">[\s\S]*?<\/p>/, `<p class="sub">${page.sub}</p>`, 'hero sub');
  r(/<p class="msub">[\s\S]*?<\/p>/, `<p class="msub">${page.phoneLine}</p>`, 'phone line');
  if (page.startScene) {
    r(/<div class="mprev" role="img"/, `<div class="mprev" data-start="${page.startScene}" role="img"`, 'preview start');
    // Mark the lead scene in the markup too, so the first paint already shows it (no flash of the route).
    let n = 0;
    s = s.replace(/<div class="mp-scene( on)?" aria-hidden="true">/g, () => `<div class="mp-scene${n++ === page.startScene ? ' on' : ''}" aria-hidden="true">`);
    if (n !== 3) throw new Error(`build-landing: expected 3 preview scenes, found ${n}`);
    const pips = [0, 1, 2].map((i) => `<i${i < page.startScene ? ' class="done"' : i === page.startScene ? ' class="on"' : ''}></i>`).join('');
    r(/<div class="mp-pips" aria-hidden="true">[\s\S]*?<\/div>/, `<div class="mp-pips" aria-hidden="true">${pips}</div>`, 'preview pips');
  }

  const chipCls = ['chip a on', 'chip b', 'chip c2'];
  page.chips.forEach(([b, span], i) => {
    const re = new RegExp(`(<button type="button" class="${chipCls[i]}" data-i="${i}"[^>]*><i [^>]*><\\/i>)[\\s\\S]*?(<\\/button>)`);
    r(re, (m, a, z) => a + `<b>${b}</b>` + (span ? `<span>${span}</span>` : '') + z, `chip ${i}`);
  });


  const faqHtml = faq.map((f) => `      <details><summary>${f.q}</summary><div class="a">${f.a}</div></details>`).join('\n');
  r(/(<div class="faq">\n)[\s\S]*?(\n    <\/div>)/, (m, a, b) => a + faqHtml + b, 'FAQ');
  r(/<h2 id="dl-h">[\s\S]*?<\/h2>/, `<h2 id="dl-h">${page.finalH2}</h2>`, 'closing h2');

  const tries = s.split('href="/try/?v=home#start"').length - 1;
  if (tries < 1) throw new Error('build-landing: no /try/?v=home#start links');
  s = s.split('href="/try/?v=home#start"').join(`href="/try/?v=${page.variant}#start"`);
  r(/var VARIANT_PPID='[^']*';/, `var VARIANT_PPID='${page.appStorePpid}';`, 'VARIANT_PPID');

  // The page lives one folder down: make the home page's relative URLs absolute.
  s = s.replace(/(\s(?:src|href|poster)=")(?!https?:|\/|#|data:|mailto:|tel:|javascript:)([^"]+)"/g, '$1/$2"');
  s = s.replace(/(\ssrcset=")([^"]+)"/g, (m, a, v) => a + v.split(',').map((part) => {
    const t = part.trim(); return /^(https?:|\/|data:)/.test(t) ? t : '/' + t;
  }).join(', ') + '"');
  s = s.replace(/url\((['"]?)(?!https?:|\/|data:|#)([^)'"]+)\1\)/g, 'url($1/$2$1)');

  const banner = `<!-- GENERATED by scripts/build-landing.mjs from index.html (variant: ${page.variant}). Edit the config there and rerun; don't edit this file. -->\n`;
  s = s.replace(/^<!DOCTYPE html>\n/i, (d) => d + banner);

  for (const bad of ['—', 'Ozempic', 'Wegovy', 'Mounjaro', 'semaglutide', 'tirzepatide', 'powered by AI', 'fat burning', 'meal replacement']) {
    const visible = [page.phoneLine || '', page.title, page.description, page.ogTitle, page.ogDescription, page.label, page.h1, page.sub, page.finalH2, ...page.chips.flat(), ...faq.flatMap((f) => [f.q, f.a])].join(' ');
    if (visible.toLowerCase().includes(bad.toLowerCase())) throw new Error(`build-landing: "${bad}" in ${page.variant} copy`);
  }
  const words = readable(s);
  for (const re of BANNED) { const m = words.match(re); if (m) throw new Error(`build-landing: old wording in ${page.variant}: "${words.slice(Math.max(0, m.index - 40), m.index + 40).trim()}"`); }
  if (page.description.length > 160) throw new Error(`build-landing: ${page.variant} description is ${page.description.length} chars`);
  return s;
}

const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
for (const page of PAGES) {
  const out = build(page, home);
  const dir = path.join(ROOT, page.variant);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), out);
  console.log(`wrote /${page.variant}/index.html (${out.length.toLocaleString()} bytes)`);
}
