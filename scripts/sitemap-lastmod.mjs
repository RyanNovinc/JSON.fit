#!/usr/bin/env node
/**
 * sitemap-lastmod.mjs: set every <lastmod> in sitemap.xml from git.
 *
 *   node scripts/sitemap-lastmod.mjs            rewrite sitemap.xml
 *   node scripts/sitemap-lastmod.mjs --check    exit 1 if any date is out of step
 *
 * A URL's date is the last commit that touched the file (or folder) behind it, so the
 * sitemap only says a page changed when it did. Uncommitted changes count as today.
 * Commits listed in .git-blame-ignore-revs (site-wide <head> sweeps) are skipped.
 * Run it after committing page changes (build-recipe-pages.mjs uses the same dates for
 * the recipe block). URL to file:
 *   https://getcoast.fit/                 index.html
 *   https://getcoast.fit/try/             the try/ folder (its scripts and data are the page)
 *   https://getcoast.fit/meals.html       meals.html
 *   https://getcoast.fit/cookbook/x       cookbook/x.html (GitHub Pages drops .html)
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://getcoast.fit';

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
const today = () => new Date().toISOString().slice(0, 10);

/** The repo path (file or folder) a sitemap URL is served from, or null. */
export function fileForUrl(loc) {
  if (!loc.startsWith(SITE)) return null;
  let p = decodeURIComponent(loc.slice(SITE.length)).replace(/^\//, '');
  if (p === '') return 'index.html';
  const candidates = p.endsWith('/') ? [p.replace(/\/$/, '')] : [p, `${p}.html`, `${p}/index.html`];
  return candidates.find((c) => existsSync(path.join(ROOT, c))) || null;
}

// Sweeping commits that changed every page's <head> but not its content (.git-blame-ignore-revs).
const IGNORE_FILE = path.join(ROOT, '.git-blame-ignore-revs');
const IGNORED = new Set(existsSync(IGNORE_FILE)
  ? readFileSync(IGNORE_FILE, 'utf8').split('\n').map((l) => l.trim()).filter((l) => /^[0-9a-f]{40}$/.test(l))
  : []);

const cache = new Map();
/** YYYY-MM-DD of the last commit touching repo path `rel`; today if it has uncommitted changes. */
export function gitLastmod(rel) {
  if (cache.has(rel)) return cache.get(rel);
  let d = null;
  try {
    if (git('status', '--porcelain', '--', rel)) d = today();
    else {
      const line = git('log', '-n', '30', '--format=%H %cs', '--', rel).split('\n').find((l) => l && !IGNORED.has(l.split(' ')[0]));
      d = line ? line.split(' ')[1] : null;
    }
  } catch { d = null; }
  cache.set(rel, d);
  return d;
}

/** Rewrite each <url>'s <lastmod> from git. Returns { xml, changed, missing }. */
export function withGitDates(xml) {
  let changed = 0;
  const missing = [];
  const out = xml.replace(/<url>([\s\S]*?)<\/url>/g, (block, inner) => {
    const loc = (inner.match(/<loc>([^<]+)<\/loc>/) || [])[1];
    const rel = loc && fileForUrl(loc);
    const d = rel && gitLastmod(rel);
    if (!d) { missing.push(loc); return block; }
    let next;
    if (/<lastmod>[^<]*<\/lastmod>/.test(inner)) next = inner.replace(/<lastmod>[^<]*<\/lastmod>/, `<lastmod>${d}</lastmod>`);
    else next = inner.replace(/(<loc>[^<]+<\/loc>)/, `$1\n    <lastmod>${d}</lastmod>`);
    if (next !== inner) changed++;
    return `<url>${next}</url>`;
  });
  return { xml: out, changed, missing };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const file = path.join(ROOT, 'sitemap.xml');
  const { xml, changed, missing } = withGitDates(readFileSync(file, 'utf8'));
  for (const m of missing) console.warn(`  no file in the repo for ${m}: date left as it was`);
  if (process.argv.includes('--check')) {
    console.log(`${changed} sitemap date(s) out of step with git`);
    process.exit(changed ? 1 : 0);
  }
  writeFileSync(file, xml, 'utf8');
  console.log(`sitemap.xml: ${changed} lastmod date(s) updated from git`);
}
