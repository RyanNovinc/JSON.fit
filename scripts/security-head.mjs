#!/usr/bin/env node
/**
 * Shared security <head> tags for every page (GitHub Pages cannot send headers,
 * so the Content-Security-Policy ships as a <meta>). Single source of truth:
 *
 *   import { addSecurityHead } from './security-head.mjs'   // generators call this on their output
 *   node scripts/security-head.mjs            // apply to every .html in the repo (idempotent)
 *   node scripts/security-head.mjs --check    // exit 1 if any page is missing / stale
 *
 * Why 'unsafe-inline' for scripts and styles: pages carry inline GA bootstrap,
 * page data (window.__RECIPE__ etc.), inline handlers (onclick/onerror) and style
 * attributes. Moving them out is a bigger refactor; third-party script origins stay
 * pinned. frame-ancestors is omitted on purpose (ignored in meta).
 *
 * Third parties: Google Tag Manager/Analytics, Google Fonts (CSS + font files, not
 * self-hosted), YouTube (nocookie) recipe video iframes. marked is self-hosted in /vendor.
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAMBDA_ANALYTICS = 'https://kmgao3kfmhtqu47poior5mbqce0nyxfx.lambda-url.ap-southeast-2.on.aws';
const API_SIGNUP = 'https://2w2wk18qp8.execute-api.ap-southeast-2.amazonaws.com'; // newsletter / cookbook
const API_SHARES = 'https://eb6x42gp3h.execute-api.ap-southeast-2.amazonaws.com'; // shared-plan fetch (404.html)
const GA = ['https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com'];

export const CSP = [
  `default-src 'self'`,
  `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com`,
  `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
  `font-src 'self' https://fonts.gstatic.com`,
  `img-src 'self' data: https://i.ytimg.com ${GA.join(' ')}`,
  `connect-src 'self' ${LAMBDA_ANALYTICS} ${API_SIGNUP} ${API_SHARES} ${GA.join(' ')}`,
  `frame-src https://www.youtube-nocookie.com`,
  `media-src 'self'`,
  `worker-src 'self'`,
  `manifest-src 'self'`,
  `object-src 'none'`,
  `base-uri 'self'`,
  `form-action 'self' ${API_SIGNUP}`,
].join('; ');

const CHARSET_RE = /<meta\s+charset=["']?[^>]*>\s*/i;
const SEC_RE = /<meta http-equiv="Content-Security-Policy"[^>]*>\s*|<meta name="referrer"[^>]*>\s*/gi;

export const SECURITY_TAGS =
  `<meta http-equiv="Content-Security-Policy" content="${CSP}">\n` +
  `<meta name="referrer" content="strict-origin-when-cross-origin">\n`;

/** Put charset, then CSP + referrer, as the very first things in <head> (CSP only governs what follows it). */
export function addSecurityHead(html) {
  if (!/<head[\s>]/i.test(html)) return html;
  let charset = '<meta charset="UTF-8">\n';
  const m = html.match(CHARSET_RE);
  if (m) { charset = m[0].trim() + '\n'; html = html.replace(CHARSET_RE, ''); }
  html = html.replace(SEC_RE, '');
  return html.replace(/<head([^>]*)>\s*/i, (h) => `${h.trim()}\n${charset}${SECURITY_TAGS}`);
}

function* walk(dir) {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.git') continue;
    const p = path.join(dir, n);
    const s = statSync(p);
    if (s.isDirectory()) yield* walk(p);
    else if (n.endsWith('.html')) yield p;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const check = process.argv.includes('--check');
  let changed = 0, skipped = 0;
  for (const f of walk(ROOT)) {
    const src = readFileSync(f, 'utf8');
    if (!/<head[\s>]/i.test(src)) { skipped++; console.log('no <head>, skipped:', path.relative(ROOT, f)); continue; }
    const out = addSecurityHead(src);
    if (out !== src) { changed++; if (!check) writeFileSync(f, out); else console.log('stale:', path.relative(ROOT, f)); }
  }
  console.log(`${check ? 'stale' : 'updated'}: ${changed}, skipped: ${skipped}`);
  if (check && changed) process.exit(1);
}
