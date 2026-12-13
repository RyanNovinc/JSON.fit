// Clicks through /try/ ("The wall", 13 Dec 2026) in headless Chrome (DevTools protocol, no extra
// packages), on a phone (390 wide) and a computer (1440 wide). Fails on a page error, a broken
// image, a screen that doesn't render, horizontal overflow, an em dash or a price word in the copy,
// a question screen whose headline or button moves, or any request that is not a GET for a static
// file, our analytics, or the plan pass (the share API is answered here with a fake id; analytics
// events are checked to carry no answers).
//   node scripts/try-engines/browser-test.mjs [base url] [--shots <dir>]   (default http://localhost:8711)
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const argv = process.argv.slice(2);
const si = argv.indexOf('--shots');
const SHOTS = si > -1 ? argv[si + 1] : null;
if (si > -1) argv.splice(si, 2);
const BASE = argv[0] || 'http://localhost:8711';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333 + Math.floor(Math.random() * 500);
const prof = mkdtempSync(path.join(os.tmpdir(), 'trytest-'));
const ch = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
const kill = setTimeout(() => { console.log('TIMEOUT'); ch.kill('SIGKILL'); process.exit(2); }, 900000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const wait = {}, events = [], requests = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try { const j = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); const p = j.find((t) => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch {}
    await sleep(200);
  }
  throw new Error('no chrome');
}
function send(method, params = {}) {
  return new Promise((res, rej) => { const i = ++id; wait[i] = { res, rej }; ws.send(JSON.stringify({ id: i, method, params })); });
}
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('eval: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
  return r.result.value;
}
async function until(expr, ms = 25000) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await ev(expr)) return true; await sleep(120); }
  throw new Error('waited for ' + expr);
}
const click = (sel) => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); if(!e) throw new Error('no ${sel.replace(/'/g, '')}'); e.click(); return true})()`);
const screen = () => ev(`document.documentElement.getAttribute('data-s') + ':' + (document.querySelector('.qh,.rh,.big,.done') ? document.querySelector('.qh,.rh,.big,.done').textContent : '')`);
let fails = 0; const bad = (m) => { fails++; console.log('  FAIL ' + m); };

async function viewport(w, h) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: SHOTS ? 2 : 1, mobile: w < 600 });
  await send('Emulation.setTouchEmulationEnabled', { enabled: w < 600 });
  await send('Emulation.setUserAgentOverride', { userAgent: w < 600 ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' : 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' });
}
async function load(url) {
  await send('Page.navigate', { url });
  await until(`document.readyState==='complete' && !!document.documentElement.getAttribute('data-s')`);
}
/** Every check a rendered screen must pass. */
async function check(tag) {
  await sleep(250);
  const r = JSON.parse(await ev(`JSON.stringify({
    x: document.documentElement.scrollWidth - innerWidth,
    broken: [...document.images].filter(function(i){return i.complete && i.getAttribute('src') && i.naturalWidth===0}).map(function(i){return i.getAttribute('src')}),
    text: document.body.innerText,
  })`));
  if (r.x > 1) bad(`${tag}: ${r.x}px horizontal overflow`);
  for (const b of r.broken) bad(`${tag}: broken image ${b}`);
  if (/—/.test(r.text)) bad(`${tag}: em dash in the copy`);
  if (/\bfree\b|AI-powered|calorie counter|\blogging\b|\$\d/i.test(r.text)) bad(`${tag}: banned word: ` + (r.text.match(/\bfree\b|AI-powered|calorie counter|\blogging\b|\$\d/i) || [])[0]);
  if (!r.text.trim()) bad(`${tag}: empty`);
}
async function shot(name) {
  if (!SHOTS) return;
  await sleep(1600); // the rise-in animations finish
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.data, 'base64'));
}
/** Where the headline and the button sit, so the questions can be compared (no layout shift); offsetTop ignores the rise-in. */
const frame = () => ev(`JSON.stringify([Math.round(document.querySelector('.qbody').getBoundingClientRect().top + document.querySelector('.qh').offsetTop), Math.round(document.getElementById('goBtn').getBoundingClientRect().top), Math.round(document.getElementById('goBtn').getBoundingClientRect().height)])`);

(async () => {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  ws = new WebSocket(await connect());
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && wait[d.id]) { d.error ? wait[d.id].rej(new Error(d.error.message)) : wait[d.id].res(d.result); delete wait[d.id]; return; }
    if (d.method === 'Network.requestWillBeSent') requests.push({ url: d.params.request.url, method: d.params.request.method, body: d.params.request.postData || '' });
    // Never hit the real share API from a test; answer it here with a fake share id.
    if (d.method === 'Fetch.requestPaused') {
      const u = d.params.request.url;
      if (/^json-app:|\/p\/TESTpass/.test(u)) { send('Fetch.failRequest', { requestId: d.params.requestId, errorReason: 'Aborted' }).catch(() => {}); return; }
      const cors = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: 'Content-Type' }, { name: 'Access-Control-Allow-Methods', value: 'POST, OPTIONS' }, { name: 'Content-Type', value: 'application/json' }];
      const body = d.params.request.method === 'OPTIONS' ? '' : JSON.stringify({ shareId: 'TESTpass', expiresAt: Math.floor(Date.now() / 1000) + 7 * 86400 });
      send('Fetch.fulfillRequest', { requestId: d.params.requestId, responseCode: d.params.request.method === 'OPTIONS' ? 204 : 200, responseHeaders: cors, body: Buffer.from(body).toString('base64') }).catch(() => {});
      return;
    }
    if (d.method === 'Runtime.exceptionThrown') events.push('exception: ' + JSON.stringify(d.params.exceptionDetails).slice(0, 300));
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && !/json-app:|TESTpass|favicon/.test(d.params.entry.text + (d.params.entry.url || ''))) events.push('log: ' + d.params.entry.text + ' ' + (d.params.entry.url || ''));
  };
  await send('Network.enable'); await send('Fetch.enable', { patterns: [{ urlPattern: '*execute-api*/shares*' }, { urlPattern: '*/p/TESTpass*' }] }); await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');

  // 1. Every screen of the sample visitor (?demo=1&step=…), phone and computer: renders, checks, screenshots.
  const PHONE = ['start', 'goal', 'sex', 'numbers', 'days', 'lifting', 'food', 'picks', 'build', 'meals', 'training', 'keep'];
  const DESK = ['start', 'days', 'picks', 'build', 'meals', 'keep'];
  for (const [w, h, list, tag] of [[390, 844, PHONE, 'phone'], [1440, 900, DESK, 'desktop']]) {
    await viewport(w, h);
    let i = 0;
    for (const s of list) {
      i++;
      try {
        await ev(`try{localStorage.clear()}catch(e){}`).catch(() => {});
        await load(`${BASE}/try/?demo=1&step=${s}`);
        const ready = { picks: `document.querySelectorAll('.pk[aria-checked="true"]').length>0`, build: `!!document.querySelector('#done.on')`, meals: `document.querySelectorAll('.ml').length>0`, training: `document.querySelectorAll('.ex').length>0`, keep: tag === 'desktop' ? `!!document.querySelector('#qr svg,#pshow')` : `!!document.querySelector('.rcpt')` }[s] || `!!document.querySelector('.qh,.big')`;
        await until(ready, 40000);
        if (s === 'keep' && tag === 'desktop' && (await ev(`!!document.getElementById('pshow')`))) { await click('#pshow'); await until(`!!document.querySelector('#qr svg')`); }
        await check(`${tag} ${s}`);
        await shot(`${tag}-${String(i).padStart(2, '0')}-${s}`);
        console.log(`${tag} ${s}: ${await screen()}`);
      } catch (e) { bad(`${tag} ${s}: ${e.message || e}`); }
    }
  }

  // 2. The whole flow by hand, as a visitor: phone from a "Build my plan" button (skips the entry),
  //    computer from a link (entry first). Answers differ per run so the plan is a fresh build.
  const RUNS = [
    { tag: 'phone', w: 390, h: 844, url: '/try/?from=test#start', sex: 'female', goal: 'build_lean', days: 3, exp: 'new', diet: 'vegetarian', allergy: 'Nuts', unit: 'lb' },
    { tag: 'desktop', w: 1440, h: 900, url: '/try/?from=test', sex: 'male', goal: 'lose_fat', days: 5, exp: 'consistent', diet: 'any', allergy: 'Dairy', unit: 'kg' },
  ];
  for (const R of RUNS) {
    console.log(`\nflow ${R.tag}`);
    events.length = 0; requests.length = 0;
    try {
      await viewport(R.w, R.h);
      await load(BASE + '/try/');
      await ev(`localStorage.clear()`);
      await load(BASE + R.url);
      const first = await ev(`document.documentElement.getAttribute('data-s')`);
      if (R.tag === 'phone') {
        if (first !== 'q') bad('phone from a button should open on the first question, got ' + first);
      } else {
        if (first !== 'start') bad('computer should open on the entry, got ' + first);
        if (!(await ev(`/Get the app/.test(document.getElementById('top').innerText)`))) bad('entry: no Get the app');
        await click('#goBtn');
      }
      const frames = [];
      // goal
      await until(`/What do you want/.test(document.querySelector('.qh').textContent)`);
      if (!(await ev(`document.getElementById('goBtn').disabled`))) bad('goal: Continue enabled before a choice');
      frames.push(await frame());
      await click(`.o[data-v="${R.goal}"]`); await click('#goBtn');
      // sex
      await until(`/Male or female/.test(document.querySelector('.qh').textContent)`);
      frames.push(await frame());
      await click(`.o[data-v="${R.sex}"]`); await click('#goBtn');
      // numbers: the height opens on the app's seed for the sex; the ruler moves with the keys
      await until(`/Your numbers/.test(document.querySelector('.qh').textContent)`);
      frames.push(await frame());
      const seed = await ev(`document.querySelector('.n[data-k="height_cm"] [data-val]').textContent`);
      if (seed !== (R.sex === 'female' ? '163' : '176')) bad('height seed ' + seed);
      if ((await ev(`document.querySelector('.n[data-k="age"] [data-val]').textContent`)) !== '28') bad('age seed is not 28');
      if (R.unit === 'lb') { await click('.unit [data-u="lb"]'); if (!(await ev(`/lb/.test(document.querySelector('.n[data-k^="weight"]').textContent)`))) bad('lb toggle'); }
      await ev(`document.getElementById('ruler').focus()`);
      for (let k = 0; k < 6; k++) await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
      await sleep(400);
      const wt = await ev(`document.querySelector('.n[data-k^="weight"] [data-val]').textContent`);
      console.log('  weight after 6 steps: ' + wt);
      if (R.unit === 'kg' && wt !== '80.0') bad('ruler keys: ' + wt);
      if (R.unit === 'lb' && wt !== '176') bad('ruler keys (lb): ' + wt);
      await click('.n[data-k="age"]'); await ev(`document.getElementById('ruler').focus()`);
      for (let k = 0; k < 3; k++) await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
      await sleep(300);
      if ((await ev(`document.querySelector('.n[data-k="age"] [data-val]').textContent`)) !== '31') bad('age ruler');
      await click('#goBtn');
      // days: the week dots are the app's usual week for that count
      await until(`/gym days/.test(document.querySelector('.qh').textContent)`);
      frames.push(await frame());
      await click(`.tiles [data-n="${R.days}"]`);
      const dots = await ev(`document.querySelectorAll('.weekdots .g').length`);
      if (dots !== R.days) bad(`week dots ${dots} for ${R.days} days`);
      await click('#goBtn');
      // lifting
      await until(`/lifted/.test(document.querySelector('.qh').textContent)`);
      frames.push(await frame());
      await click(`.o[data-v="${R.exp}"]`); await click('#goBtn');
      // food
      await until(`/What do you eat/.test(document.querySelector('.qh').textContent)`);
      frames.push(await frame());
      await click(`.o[data-v="${R.diet}"]`); await click(`.chips [data-a="${R.allergy}"]`);
      if ((await ev(`document.querySelector('.chips [data-a="${R.allergy}"]').getAttribute('aria-pressed')`)) !== 'true') bad('allergy chip');
      await click('#goBtn');
      // picks: in macro-fit order, "We recommend N", Pick for me ticks N
      await until(`document.querySelectorAll('.pk:not(.ph)').length>0`, 40000);
      await check(`${R.tag} flow picks`);
      const rec = await ev(`document.getElementById('pov').textContent`);
      console.log('  ' + rec + ' · ' + (await ev(`document.querySelectorAll('.pk').length`)) + ' mains');
      if (!/^Food · We recommend \d+$/.test(rec)) bad('picks eyebrow: ' + rec);
      if (!(await ev(`document.getElementById('goBtn').disabled`))) bad('Build enabled with no picks');
      await until(`!document.getElementById('p4m').disabled`);
      await click('#p4m');
      await until(`document.querySelectorAll('.pk[aria-checked="true"]').length>0`);
      const n = await ev(`document.querySelectorAll('.pk[aria-checked="true"]').length`);
      if (String(n) !== rec.replace(/\D/g, '')) bad(`Pick for me ticked ${n}, recommended ${rec}`);
      // one more by hand, then build
      await click('.pk[aria-checked="false"]');
      await click('#goBtn');
      // build: five lines and the headline, then the week
      await until(`document.querySelectorAll('.chk .ln.on').length===5`, 40000);
      const lines = await ev(`[...document.querySelectorAll('.chk .ln')].map(function(l){return l.innerText.replace(/\\n/g,' ')}).join(' | ')`);
      console.log('  build: ' + lines);
      await until(`document.documentElement.getAttribute('data-s')==='res'`, 20000);
      await until(`document.querySelectorAll('.ml').length>0 || document.querySelectorAll('.wgrid .wd').length>0`);
      await check(`${R.tag} flow meals`);
      const head = await ev(`document.querySelector('.pane.meals .rh').textContent + ' | ' + document.querySelector('.pane.meals .rsub').textContent + ' | ' + document.querySelector('.ans').textContent`);
      console.log('  meals: ' + head);
      if (!/^\d+ cooks?\. \d+ tubs\. \| [\d,]+ kcal · \d+ g protein a day \| /.test(head)) bad('meals head: ' + head);
      // build-line numbers equal the result's (both from the engine)
      const kc = head.match(/([\d,]+) kcal/)[1];
      if (lines.toLowerCase().indexOf('hitting ' + kc + ' kcal a day') < 0) bad('build line kcal differs from the result');
      if (R.tag === 'phone') {
        // day pills keep the spine's height (no layout shift)
        const h0 = await ev(`document.getElementById('spine').getBoundingClientRect().height`);
        const pills = await ev(`document.querySelectorAll('.days button').length`);
        if (pills !== 7) bad('day pills ' + pills);
        for (let d = 1; d < pills; d++) {
          await click(`.days button[data-i="${d}"]`);
          const h1 = await ev(`document.getElementById('spine').getBoundingClientRect().height`);
          if (Math.abs(h1 - h0) > 1) { bad(`spine height moves on day ${d}: ${h0} -> ${h1}`); break; }
        }
        await click('.seg2 [data-t="train"]');
        await until(`!document.querySelector('.pane.train').classList.contains('off') && document.querySelectorAll('.ex').length>0`);
      }
      await check(`${R.tag} flow training`);
      const tr = await ev(`document.querySelector('.pane.train .ov').textContent + ' | ' + document.getElementById('sname').textContent + ' | ' + document.getElementById('ssub').textContent + ' | ' + document.querySelectorAll('.sess button').length + ' sessions | ' + document.querySelectorAll('.wks i').length + ' weeks'`);
      console.log('  training: ' + tr);
      if (!/^Week 1 of \d+ · .+ \| .+ \| \d+ exercises( · \d+ min)? \| (\d) sessions \| \d+ weeks$/.test(tr) || +tr.match(/(\d) sessions/)[1] !== R.days) bad('training: ' + tr);
      const e0 = await ev(`document.getElementById('exs').getBoundingClientRect().height`);
      await click('.sess button[data-i="1"]');
      if (Math.abs((await ev(`document.getElementById('exs').getBoundingClientRect().height`)) - e0) > 1) bad('exercise list height moves between sessions');
      // hand-off
      await click('#getit');
      await until(`document.documentElement.getAttribute('data-s')==='hand'`);
      await check(`${R.tag} flow keep`);
      const chips = await ev(`[...document.querySelectorAll('.rcpt span')].map(function(s){return s.textContent}).join(' · ')`);
      console.log('  keep: ' + (await ev(`document.querySelector('.hand .rh').textContent`)) + ' · ' + chips);
      if (R.tag === 'desktop') {
        if (await ev(`!!document.getElementById('pshow')`)) await click('#pshow');
        await until(`!!document.querySelector('#qr svg')`);
        const href = await ev(`document.querySelector('#qr a').getAttribute('href')`);
        if (href !== 'https://json.fit/p/TESTpass') bad('qr link ' + href);
      } else {
        if ((await ev(`document.getElementById('goLbl').textContent`)) !== 'Open my plan in Coast') bad('phone hand-off button');
        await click('#goBtn');
        await until(`!!localStorage.getItem('jsonfit_plan_pass')`);
        await sleep(2400); // the json-app:// try, then the /p/ fallback (both stopped here)
      }
      const post = requests.find((r) => /execute-api.*\/shares$/.test(r.url) && r.method === 'POST');
      await sleep(10500); // analytics sends its queue every 10 s
      if (!post) bad('no plan pass upload');
      else if (!/gzip\+b64|"storage"/.test(post.body)) bad('plan pass body has no storage');
      // A visitor coming back finds the held plan.
      await load(BASE + '/try/');
      await until(`document.documentElement.getAttribute('data-s')==='hand'`);
      const back = await ev(`document.querySelector('.hand .rh').textContent`);
      if (back !== 'Your plan is still here.') bad('come back: ' + back);
      await check(`${R.tag} come back`);
      if (R.tag === 'phone') { await shot('phone-13-back'); }
      await click('#again');
      await until(`/What do you want|autopilot/.test(document.body.innerText)`);
      if (await ev(`!!localStorage.getItem('jsonfit_plan_pass')`)) bad('Start a new plan kept the pass');
      // No layout shift across the questions: headline and button in the same place.
      const f0 = frames[0];
      frames.forEach((f, i) => { const a = JSON.parse(f), b = JSON.parse(f0); if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) bad(`question ${i + 1} frame ${f} vs ${f0}`); });
    } catch (e) { bad(`${R.tag} flow: ${e.message || e}`); }
    for (const e of events) bad(e);
    const off = requests.filter((r) => r.method === 'GET' && !r.url.startsWith(BASE) && !r.url.startsWith('data:') && !/fonts\.(googleapis|gstatic)\.com|googletagmanager\.com|google-analytics\.com|^json-app:|json\.fit\/p\//.test(r.url));
    for (const r of off) bad('unexpected request ' + r.url);
    const steps = [];
    for (const p of requests.filter((r) => r.method !== 'GET')) {
      const ok = /lambda-url|google-analytics|googletagmanager|analytics\.google/.test(p.url) || /execute-api.*\/shares$/.test(p.url);
      if (!ok) bad('unexpected ' + p.method + ' ' + p.url);
      if (/lambda-url/.test(p.url) && p.body) {
        for (const e of JSON.parse(p.body).events || []) {
          const props = JSON.stringify(e.properties || {});
          if (/kg|lb\b|vegetarian|vegan|Nuts|Dairy|lose_fat|build_|female|weight|height|"age"/i.test(props)) bad('analytics carries an answer: ' + props);
          steps.push(e.event + (e.event === 'try_step' ? ':' + e.properties.screen : ''));
        }
      }
    }
    console.log('  analytics: ' + steps.join(' '));
    if (!steps.includes('plan_pass_saved')) bad('no plan_pass_saved event');
  }

  console.log(fails ? `${fails} failure(s)` : 'browser test OK');
  clearTimeout(kill); ch.kill('SIGKILL'); try { rmSync(prof, { recursive: true, force: true }); } catch {}
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('ERROR', e); ch.kill('SIGKILL'); process.exit(2); });
