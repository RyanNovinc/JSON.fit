#!/usr/bin/env node
/**
 * indexnow.mjs: tell Bing, Yandex, Seznam, Naver and the other IndexNow engines which
 * getcoast.fit URLs changed, so they recrawl them now instead of whenever they next visit.
 * Bing's index feeds ChatGPT search and Copilot.
 *
 * Run it AFTER the change is live on getcoast.fit (the engines fetch the key file and the
 * pages straight away). It only prints what it would send unless you add --send.
 *
 *   node scripts/indexnow.mjs --since <commit>            URLs whose files changed since <commit>
 *   node scripts/indexnow.mjs --since <commit> --send     ...and send them
 *   node scripts/indexnow.mjs https://getcoast.fit/x/ ... --send   these URLs (added to --since's)
 *
 * --since maps each changed file to the sitemap URL served from it (same rule as
 * sitemap-lastmod.mjs). Pages taken out of the sitemap (noindex) are not found that way: pass
 * them by hand so the engines see the noindex.
 *
 * The key is the file <key>.txt at the site root, containing the key itself. To change it,
 * replace that file (one key file only) and publish before the next run.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileForUrl } from './sitemap-lastmod.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = 'getcoast.fit';
const SITE = `https://${HOST}`;
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const MAX_URLS = 10000; // IndexNow's limit per request

const keyFiles = readdirSync(ROOT).filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (keyFiles.length !== 1) {
  console.error(`Expected one IndexNow key file (<32 hex>.txt) at the site root, found ${keyFiles.length}.`);
  process.exit(1);
}
const key = keyFiles[0].replace(/\.txt$/, '');
if (readFileSync(path.join(ROOT, keyFiles[0]), 'utf8').trim() !== key) {
  console.error(`${keyFiles[0]} must contain exactly its own name (the key).`);
  process.exit(1);
}

const args = process.argv.slice(2);
const send = args.includes('--send');
const sinceAt = args.indexOf('--since');
const since = sinceAt > -1 ? args[sinceAt + 1] : null;
const explicit = args.filter((a, i) => a.startsWith('http') && i !== sinceAt + 1);

const urls = new Set();
for (const u of explicit) {
  if (!u.startsWith(`${SITE}/`)) { console.error(`Not a ${SITE} URL: ${u}`); process.exit(1); }
  urls.add(u);
}

if (since) {
  const changed = execFileSync('git', ['diff', '--name-only', `${since}..HEAD`], { cwd: ROOT, encoding: 'utf8' })
    .split('\n').filter(Boolean);
  const sitemap = readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  for (const loc of locs) {
    const rel = fileForUrl(loc);
    if (rel && changed.some((f) => f === rel || f.startsWith(`${rel}/`))) urls.add(loc);
  }
}

if (!urls.size) {
  console.log('No URLs. Give --since <commit> and/or URLs.');
  process.exit(since || explicit.length ? 0 : 1);
}
const urlList = [...urls].slice(0, MAX_URLS);
console.log(`${urlList.length} URL(s)${urls.size > MAX_URLS ? ` (first ${MAX_URLS} of ${urls.size})` : ''}:`);
for (const u of urlList) console.log(`  ${u}`);

if (!send) {
  console.log('\nDry run. Add --send once these pages are live on getcoast.fit.');
  process.exit(0);
}

const res = await fetch(ENDPOINT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key, keyLocation: `${SITE}/${key}.txt`, urlList }),
});
// 200 = received, 202 = received and the key is still being checked. 403 = key file not
// found or wrong (publish it first), 422 = URLs not on this host.
console.log(`\nIndexNow: HTTP ${res.status} ${res.statusText}`);
if (res.status !== 200 && res.status !== 202) {
  console.log(await res.text().catch(() => ''));
  process.exit(1);
}
