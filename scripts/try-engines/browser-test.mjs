// Clicks through /try/ in headless Chrome (DevTools protocol, no extra packages):
// every step, several profiles, 400 and 1280 wide. Fails on a page error, a broken
// image, a step that doesn't render, horizontal overflow, or any request that is not
// a GET for a static file (so nothing typed can leave the page; analytics events are
// listed and checked to carry no answers).
//   node scripts/try-engines/browser-test.mjs [base url]   (default http://localhost:8711)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.argv[2] || 'http://localhost:8711';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333 + Math.floor(Math.random() * 500);
const prof = mkdtempSync(path.join(os.tmpdir(), 'trytest-'));
const ch = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
const kill = setTimeout(() => { console.log('TIMEOUT'); ch.kill('SIGKILL'); process.exit(2); }, 1200000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const wait = {}, events = [];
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
  if (r.exceptionDetails) throw new Error('eval: ' + ((r.exceptionDetails.exception||{}).description||'').split('\n')[0] + ' in ' + expr.slice(0, 160));
  return r.result.value;
}
async function until(expr, ms = 20000) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await ev(expr)) return true; await sleep(150); }
  throw new Error('waited for ' + expr);
}
const click = (sel) => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); if(!e) throw new Error('no ${sel.replace(/'/g, '')}'); e.click(); return true})()`);
const stepIsOld = (n) => until(`document.getElementById('barLbl') && document.getElementById('barLbl').textContent.indexOf('Step ${n} of')===0 && !document.querySelector('.loading')`);

const PROFILES = [
  { name: 'default man, meals first from the finish line (no plan, training yes)', mealsFirst: true, sex: 'male', lift: 'consistent', route: 'lean', active: 'light', training: 'yes', meat: 'any', allergies: [], skip: [], meals: 'decide', dessert: 'ai_decide', picks: 0, days: '4', length: '8_weeks', volume: '12-16', rep: 'classic' },
  { name: 'woman cut vegetarian home 2, training edited at the summary', shot: true, editTraining: 'no', sex: 'female', lift: 'new', gw: -6, route: 'lean', active: 'sedentary', diet: 'high_protein', meat: 'vegetarian', allergies: ['Nuts'], typedAllergy: 'Kiwi', skip: [], search: 'cinnamon', keepLower: 'salt', meals: '4', snacks: '1', dessert: 'once_per_week', cooker: 'none', freezer: 8, country: 'us', picks: 2, variety2: 'simple', days: '2', length: '12_weeks', volume: '4-8', rep: 'higher', variety: 'fewer', preset: 1, estimate: true, editSummary: true },
  { name: 'man gain 6 days bodyweight, picks', sex: 'male', lift: 'returning', gw: +8, route: 'bulk', active: 'moderate', diet: 'custom', meat: 'any', allergies: [], skip: ['mushrooms'], meals: '5', snacks: '2', dessert: '0', progress: 'reps', cooker: '7l_plus', cookers: 2, freezer: 60, pots: 'fortnight', store: 'aldi', chips: true, picks: 3, variety2: 'most', side: true, days: '6', length: '1_year', volume: '16-20', rep: 'mix', variety: 'variety', imperial: true },
  { name: 'vegan, capped, basic', sex: 'female', lift: 'advanced', gw: +25, route: 'capped', active: 'heavy', meat: 'vegan', allergies: ['Soy'], skip: [], meals: '2', snacks: '0', sleepSkip: true, dessert: 'ai_decide', store: 'woolworths', forMe: true, picks: 1, days: '3', length: '4_weeks', volume: '12-16', custom: 14, rep: 'heavier', preset: 3, weekSheet: true },
];
const shotsTaken = new Set();
let fails = 0; const bad = (m) => { fails++; console.log('  FAIL ' + m); };
(async () => {
  ws = new WebSocket(await connect());
  await new Promise((r) => (ws.onopen = r));
  const requests = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && wait[d.id]) { d.error ? wait[d.id].rej(new Error(d.error.message)) : wait[d.id].res(d.result); delete wait[d.id]; return; }
    if (d.method === 'Network.requestWillBeSent') requests.push({ url: d.params.request.url, method: d.params.request.method, body: d.params.request.postData || '' });
    // The plan pass: on a computer the end screen saves the plan to the share API by itself.
    // Never hit the real API from a test; answer it here with a fake share id.
    if (d.method === 'Fetch.requestPaused') {
      const cors = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: 'Content-Type' }, { name: 'Access-Control-Allow-Methods', value: 'POST, OPTIONS' }, { name: 'Content-Type', value: 'application/json' }];
      // "Email me my plan" posts to the sign-up API: answered here too, as the live API answers a new sign-up.
      const isSub = /\/subscribe/.test(d.params.request.url);
      const body = d.params.request.method === 'OPTIONS' ? '' : isSub ? JSON.stringify({ ok: true, status: 'pending', email_sent: true }) : JSON.stringify({ shareId: 'TESTpass', expiresAt: Math.floor(Date.now() / 1000) + 7 * 86400 });
      send('Fetch.fulfillRequest', { requestId: d.params.requestId, responseCode: d.params.request.method === 'OPTIONS' ? 204 : 200, responseHeaders: cors, body: Buffer.from(body).toString('base64') }).catch(() => {});
      return;
    }
    if (d.method === 'Runtime.exceptionThrown') events.push('exception: ' + JSON.stringify(d.params.exceptionDetails).slice(0, 300));
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') events.push('log: ' + d.params.entry.text + ' ' + (d.params.entry.url || ''));
  };
  await send('Network.enable'); await send('Fetch.enable', { patterns: [{ urlPattern: '*execute-api*/shares*' }, { urlPattern: '*execute-api*/subscribe*' }] }); await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  // The intro is full screen like the questions: no site menu or footer, one viewport with no
  // page scroll and the button in view; a short viewport (a phone on its side) scrolls instead.
  for (const [w, h, lock] of [[400, 800, true], [1280, 800, true], [800, 400, false]]) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
    await send('Page.navigate', { url: BASE + '/try/' });
    await until(`!!document.querySelector('.screen[data-screen="start"] .wl-h') && !!document.querySelector('#wall img')`);
    await sleep(600);
    const r = JSON.parse(await ev(`JSON.stringify({nav:getComputedStyle(document.querySelector('.site-nav')).display, foot:getComputedStyle(document.querySelector('.site-foot')).display, x:document.documentElement.scrollWidth-innerWidth, y:document.documentElement.scrollHeight-innerHeight, lock:document.documentElement.classList.contains('ip-lock'), btn:document.getElementById('nextBtn').getBoundingClientRect().bottom<=innerHeight, label:document.getElementById('nextBtn').textContent, exit:!!document.getElementById('exitBtn').offsetParent, back:!!document.getElementById('backBtn').offsetParent, trust:(document.querySelector('.wl-trust')||{}).textContent||'', alt:(document.querySelector('.wl-alt')||{}).textContent||'', frame:document.documentElement.getAttribute('data-s')})`));
    console.log(`intro ${w}x${h}: ` + JSON.stringify(r));
    if (r.nav !== 'none' || r.foot !== 'none') bad(`intro ${w}x${h}: site menu or footer showing`);
    if (r.x > 1) bad(`intro ${w}x${h}: ${r.x}px horizontal overflow`);
    if (lock && (r.y > 1 || !r.lock)) bad(`intro ${w}x${h}: ${r.y}px vertical overflow, lock ${r.lock}`);
    if (!lock && r.lock) bad(`intro ${w}x${h}: scroll locked on a short viewport`);
    if (!r.btn) bad(`intro ${w}x${h}: button below the fold`);
    if (r.label !== 'Build my plan' || !r.exit || r.back) bad(`intro ${w}x${h}: button/X/back wrong`);
    if (r.trust !== 'No account · No ads' || r.alt !== 'Browse meals' || r.frame !== 'start') bad(`intro ${w}x${h}: trust/browse/frame ` + JSON.stringify(r));
    if (await ev(`/free|research papers|AI-powered/i.test(document.querySelector('.screen').innerText + document.getElementById('cta').innerText)`)) bad('intro: free / papers / AI wording');
    if (await ev(`/Runs on this page/.test(document.body.innerText)`)) bad('intro: old privacy line still showing');
  }
  // From a "Build my free plan" button (/try/#start): straight to question 1, "About N min" under it,
  // time left in the bar, the #start dropped from the address; Back goes to the intro.
  // Since 30 Oct 2026 (4205efc) only phones skip the intro; this headless Chrome is a computer, so it opens on the intro.
  await send('Page.navigate', { url: BASE + '/try/?v=home#start' });
  await until(`(!!document.querySelector('.screen[data-screen="weight"] .big') || !!document.querySelector('.screen[data-screen="start"]')) && !document.querySelector('.screen.out-l,.screen.out-r')`);
  if (await ev(`!!document.querySelector('.screen[data-screen="start"]')`)) console.log('#start on a computer: intro first (phones skip it)');
  else {
    const r = await ev(`(function(){var e=document.querySelector('.screen[data-screen="weight"] .eta');return {eta:e?e.textContent:'',left:(document.querySelector('#segLbl .sl-t')||{}).textContent||'',hash:location.hash,intro:document.documentElement.classList.contains('ip-intro')}})()`);
    if (!/^About \d+ min$/.test(r.eta)) bad('#start: no "About N min" on question 1: ' + r.eta);
    if (!/^\d+ min left$/.test(r.left)) bad('#start: no time left in the bar: ' + r.left);
    if (r.hash) bad('#start: hash kept in the address');
    if (r.intro) bad('#start: intro styling still on');
    await click('#backBtn');
    await until(`!!document.querySelector('.screen[data-screen="start"]')`);
  }
  // The X on the intro goes straight home, no sheet.
  await click('#exitBtn'); await until(`location.pathname === '/'`);
  const UA0 = (await ev('navigator.userAgent')).replace('HeadlessChrome', 'Chrome');
  for (const width of (process.env.WIDTHS || "390,1440").split(",").map(Number)) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 844 : 900, deviceScaleFactor: 1, mobile: width < 600 });
    // The narrow run is a phone (iPhone user agent), so the end screen is the phone hand-off; the wide run is a computer (QR).
    await send('Emulation.setUserAgentOverride', { userAgent: width < 600 ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' : UA0 });
    for (const P of PROFILES) {
      console.log(`${width}px ${P.name}`);
      events.length = 0; requests.length = 0;
      // A saved plan pass would land on "welcome back"; each profile starts fresh.
      await ev(`(function(){try{localStorage.removeItem('jsonfit_plan_pass')}catch(e){};return 1})()`).catch(() => {});
      await send('Page.navigate', { url: BASE + '/try/' });
      await until(`!!document.querySelector('.screen[data-screen="start"]')`);
      // SHOTS=<folder>: full-page PNGs of the app-parity screens, the first time each shows at 400 wide (for side-by-sides with the app).
      const shot = async (n) => { if (!process.env.SHOTS || width !== 400 || shotsTaken.has(n)) return; shotsTaken.add(n); await sleep(700); const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }); writeFileSync(path.join(process.env.SHOTS, `try-${n}.png`), Buffer.from(r.data, 'base64')); };
      const overflow = async (n) => { const o = await ev(`document.documentElement.scrollWidth - window.innerWidth`); if (o > 1) bad(`step ${n}: ${o}px horizontal overflow`); if (await ev(`/\u2014/.test(document.body.innerText) || /meal replacement/i.test(document.body.innerText)`)) bad(`step ${n}: an em dash or a banned phrase on screen`); };
      const images = async (n) => {
        await ev(`Promise.all([...document.images].filter(i=>i.loading!=='lazy'||true).map(i=>{i.loading='eager';return i.complete?0:new Promise(r=>{i.onload=i.onerror=r;setTimeout(r,4000)})}))`);
        const broken = await ev(`[...document.images].filter(i=>i.complete && i.naturalWidth===0).map(i=>i.getAttribute('src'))`);
        if (broken.length) bad(`step ${n}: broken images ${broken.join(', ')}`);
      };
      const scr = (id, ms) => until(`(function(){var s=document.querySelector('.screen[data-screen="${id}"]'); return !!s && !s.querySelector('.loading') && !document.querySelector('.screen.out-l,.screen.out-r')})()`, ms || 20000);
      const go = async () => { await until(`!document.getElementById('nextBtn').disabled && !document.getElementById('cta').hidden`); await click('#nextBtn'); };
      const opt = async (v) => { await click(`.screen .opt[data-v="${v}"]`); };
      const steps = [];
      try {
        await overflow('start');
        await click('#nextBtn'); await scr('weight'); await overflow('weight');
        if (P.imperial) { await click('[data-u="imperial"]'); await sleep(150); }
        const key = (sel, k, n) => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); for(var i=0;i<${n};i++) e.dispatchEvent(new KeyboardEvent('keydown',{key:'${k}',bubbles:true})); return 1})()`);
        await key('.ruler', 'ArrowRight', 2);
        await go(); await scr('sex'); await click(`.sexpick[data-sex="${P.sex}"]`); await go();
        await scr('bodyfat'); await overflow('bodyfat');
        if (P.estimate) { await click('#est'); await until(`!!document.querySelector('.sheet.on [data-tier]')`); await ev(`document.querySelectorAll('.sheet [data-tier]')[3].click()`); await click('#useTier'); await sleep(400); }
        await go(); await scr('height'); await go(); await scr('age'); await go();
        await scr('lifting'); await opt(P.lift); await go();
        await scr('goalweight'); await overflow('goalweight');
        if (P.gw) await key('.ruler', P.gw > 0 ? 'ArrowRight' : 'ArrowLeft', Math.abs(P.gw) * (P.imperial ? 2 : 2));
        await go(); await scr('goalbf'); await overflow('goalbf'); await go();
        // Beat 9: the route (when there is a range), then whatever that answer opens, then the plan.
        await until(`!!document.querySelector('.screen[data-screen="route"],.screen[data-screen="plan"]') && !document.querySelector('.loading')`);
        const seen9 = [];
        if (await ev(`!!document.querySelector('.screen[data-screen="route"]')`)) {
          seen9.push('route:' + P.route);
          await until(`document.querySelectorAll('.screen .ropt').length===3`); await click(`.ropt[data-v="${P.route}"]`); await sleep(300); await overflow('route');
          await until(`document.querySelector('.ropt[data-v="${P.route}"]').getAttribute('aria-pressed')==='true' && !document.querySelector('.loading')`);
          await go();
        }
        for (let k = 0; k < 6; k++) {
          await until(`(function(){var s=document.querySelector('.screen'); return !!s && !s.querySelector('.loading') && !document.querySelector('.screen.out-l,.screen.out-r') && s.children.length>0})()`);
          const id = await ev(`document.querySelector('.screen').getAttribute('data-screen')`);
          seen9.push(id); await overflow(id);
          if (id === 'summary') break;
          if (id === 'range') { await click('.stp[data-k="hi"][data-d="1"]'); await sleep(300); }
          if (id === 'bulkto') { await click('.stp[data-k="bulk"][data-d="1"]'); await sleep(300); }
          if (id === 'plan') { seen9.push('[' + (await ev(`document.querySelector('.dest').textContent`)) + ']'); const n = await ev(`document.querySelectorAll('.pc [data-node]').length`); if (n > 1) { await ev(`document.querySelectorAll('.pc [data-node]')[1].dispatchEvent(new MouseEvent('click',{bubbles:true}))`); } }
          await go();
        }
        await scr('summary'); await overflow('summary');
        const hd = await ev(`document.querySelector('.sey').textContent + ' ' + document.querySelector('.stl').textContent + ', ' + document.querySelector('.dur b').textContent`);
        console.log(`  route: ${seen9.join(' > ')} | ${hd}`);
        await go(); await until(`!!document.querySelector('.sheet.on [data-a="lock"]')`); await click('.sheet [data-a="lock"]');
        await scr('locked', 8000); await overflow('locked');
        // The finish line sends training first ("Next: my training"); the meals row is the other way in.
        const lockedCta = await ev(`document.getElementById('nextBtn').textContent`);
        if (lockedCta !== 'Next: my training') bad('finish line CTA: ' + lockedCta);
        const lockedRows = await ev(`document.querySelector('.ftl').textContent + ' | ' + [...document.querySelectorAll('.fl-row span')].map(x=>x.textContent).join(' > ') + ' | ' + ((document.querySelector('.fl-name')||{}).textContent||'')`);
        console.log(`  finish line: ${lockedRows} | ${lockedCta}`);
        if (!P.mealsFirst) {
        // Training: the app's workout questions (Volume, Days, How long, Refinements), the build, the results.
        await go(); await scr('volume');
        // The one-at-a-time picker: opens on the tier For you; − Less / More + step; the stage keeps its place while the hours land.
        // 27 Oct: no "For you" kicker, no explainer; the question, hours big, growth small, Less / More.
        if (!/How hard should we push\?$/.test(await ev(`document.querySelector('.screen .qh').textContent`))) bad('volume: title');
        // Layout positions (offsetTop ignores the screen's rise-in transform).
        const vlay = `(function(){var y=function(e){var t=0;for(;e;e=e.offsetParent)t+=e.offsetTop;return t};return [document.getElementById('vnm'),document.getElementById('vt'),document.getElementById('vdots'),document.querySelector('.vsteps'),document.querySelector('.vlinks'),document.getElementById('vwhat')].map(y).join(',')})()`;
        const vlay0 = await ev(vlay);
        await until(`!!document.querySelector('#vt') && /h$/.test(document.getElementById('vt').textContent) && !document.querySelector('#vt .sk')`, 30000);
        const vlay1 = await ev(vlay);
        if (vlay0 !== vlay1) bad(`volume: layout moved as the hours landed (${vlay0} -> ${vlay1})`);
        const TIER = { '4-8': 'Minimum', '8-12': 'Conservative', '12-16': 'Moderate', '16-20': 'High' };
        for (let k = 0; k < 5 && (await ev(`document.querySelector('#vnm b').textContent`)) !== TIER[P.volume]; k++) {
          const order = Object.values(TIER), now = await ev(`document.querySelector('#vnm b').textContent`);
          await click(`.vsb[data-dir="${order.indexOf(TIER[P.volume]) < order.indexOf(now) ? -1 : 1}"]`); await sleep(120);
        }
        if ((await ev(`document.querySelector('#vnm b').textContent`)) !== TIER[P.volume]) bad('volume: could not step to ' + TIER[P.volume]);
        await until(`/h$/.test(document.getElementById('vt').textContent) && !document.querySelector('#vt.held') && !document.querySelector('#vt .sk')`, 30000);
        if ((await ev(vlay)) !== vlay1) bad('volume: layout moved on a step');
        const pct = '';
        if (P.custom) {
          await click('#vOwn'); await until(`!!document.querySelector('.sheet.on #oR')`);
          await ev(`(function(){var r=document.getElementById('oR'); r.value=${P.custom}; r.dispatchEvent(new Event('input',{bubbles:true})); return 1})()`);
          await until(`/h$/.test(document.getElementById('oT').textContent) && !document.querySelector('#oT.held')`, 30000); await overflow('set my own');
          const own = await ev(`[...document.querySelectorAll('.ownr b')].map(x=>x.textContent).join(' ') + ' | ' + document.getElementById('oUse').textContent`);
          await click('#oUse'); await sleep(400);
          if ((await ev(`document.querySelector('#vnm b').textContent`)) !== 'Custom') bad('volume: Set my own did not pick Custom');
          await until(`/h$/.test(document.getElementById('vt').textContent) && !document.querySelector('#vt.held') && !document.querySelector('#vt .sk')`, 30000);
          console.log(`  set my own: ${own} | dots ${await ev(`document.querySelectorAll('#vdots i').length`)}`);
        }
        await overflow('volume');
        await click('#vPct'); await until(`!!document.querySelector('.sheet.on #vSets') && /sets a week/.test(document.getElementById('vSets').textContent)`, 30000); await overflow('% sheet');
        const setsLine = await ev(`document.getElementById('vSets').textContent`); await ev(`document.querySelector('.sheet-bg').click()`); await sleep(400);
        const vol = await ev(`document.getElementById('vtag').textContent + ' ' + document.querySelector('#vnm b').textContent + ' ' + document.getElementById('vg').textContent + ' ' + document.getElementById('vt').textContent + ' a week'`) + ' | ' + setsLine;
        await go(); await scr('days');
        if (!/can you lift\?$/.test(await ev(`document.querySelector('.screen .qh').textContent`))) bad('days: title');
        // The minutes arrive without moving anything: the week line, the week card and the session card keep their place and height.
        const lay = `[document.getElementById('wks').offsetHeight, document.getElementById('fixl').offsetTop, document.getElementById('fixl').offsetHeight, document.getElementById('dlim').offsetTop].join(',')`;
        const lay0 = await ev(lay);
        await click(`.dt[data-v="${P.days}"]`);
        await until(`document.querySelectorAll('.dt small').length===5 && !!document.querySelector('#fixl b') && !document.querySelector('#fixl.held')`, 30000);
        const lay1 = await ev(lay);
        if (lay0 !== lay1) bad(`days: layout moved as the minutes landed (${lay0} -> ${lay1})`);
        await overflow('days');
        const days = await ev(`document.querySelector('.dt[aria-pressed="true"]').textContent + ': ' + document.getElementById('fixl').textContent + ' | ' + [...document.querySelectorAll('.q3day.on')].map(x=>x.getAttribute('aria-label').slice(0,3)).join(',')`);
        if (await ev(`document.querySelectorAll('.q3day.on').length`) !== Number(P.days)) bad('days: week strip does not show ' + P.days + ' days');
        await go(); await scr('length'); await click(`.screen .opt[data-v="${P.length}"]`); await overflow('length');
        if (!/WE RECOMMEND/.test(await ev(`document.querySelector('.screen .opt[data-v="1_year"]').textContent`))) bad('length: no WE RECOMMEND on 1 year');
        // ProgressStyleScreen: Add weight is picked; one profile takes Add reps.
        await go(); await scr('progress'); await overflow('progress');
        const pg = await ev(`document.querySelector('.screen .qh').textContent + ' | ' + [...document.querySelectorAll('.pgc')].map(x=>(x.getAttribute('aria-checked')==='true'?'*':'')+x.querySelector('.pgn').textContent).join(' / ')`);
        if (!/^How do you want to progress each week\? \| \*Add weight \/ Add reps$/.test(pg)) bad('progress: ' + pg);
        if (P.progress) await click(`.pgc[data-v="${P.progress}"]`);
        await go(); await scr('refine');
        if (P.preset) await click(`.presets .preset:nth-child(${P.preset}) .pmain`);
        await click(`.rep[data-rep="${P.rep}"]`); await sleep(300);
        // Exercises: the example session lands for the default (Balanced), then for the pick, without the card changing height.
        const vDone = `!!document.querySelector('#vpv .vex span') && !document.querySelector('#vpv .vlist.dim')`;
        await until(vDone, 30000);
        const vh0 = await ev(`document.getElementById('vpv').offsetHeight`);
        if (P.variety) {
          const before = await ev(`document.querySelector('#vpv .vsh em').textContent`);
          await click(`.var[data-var="${P.variety}"]`); await until(vDone, 30000);
          const vh1 = await ev(`document.getElementById('vpv').offsetHeight`);
          if (vh0 !== vh1) bad(`refine: example session moved (${vh0} -> ${vh1}px)`);
          if ((await ev(`document.querySelector('.var.on').getAttribute('data-var')`)) !== P.variety) bad('refine: Exercises pick not shown');
          console.log(`  exercises: Balanced ${before} -> ${P.variety} ${await ev(`document.querySelector('#vpv .vsh span').textContent + ' ' + document.querySelector('#vpv .vsh em').textContent`)}`);
        }
        const cut = await ev(`[...document.querySelectorAll('#vpv .vex span, .var b, .var small, #vpv .vsh em')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent).join(' / ')`);
        if (cut) console.log('  exercises, cut short at this width: ' + cut);
        await click('#repWhy'); await until(`!!document.querySelector('.sheet.on [data-dec]')`); await ev(`document.querySelector('.sheet [data-close]').click()`); await sleep(400);
        await click('.pinfo'); await until(`!!document.querySelector('.sheet.on .ppick')`); await ev(`document.querySelector('.sheet [data-close]').click()`); await sleep(400);
        await until(`!!document.querySelector('#slpin .slr b') && document.querySelector('#slpin .slr b').textContent.indexOf('About')===0`, 20000); await overflow('refine');
        // Refinements -> "Here's your week" -> the build.
        await go(); await scr('trainsummary'); await overflow('trainsummary');
        const panelDone = `!!document.querySelector('#sumPanel .slp .slh b') && !document.querySelector('#sumPanel .slp.working') && !document.querySelector('#sumPanel .slh .slu')`;
        await until(panelDone, 30000);
        const sumRows = () => ev(`document.querySelector('.screen .qh').textContent + ' | ' + [...document.querySelectorAll('.tsum .srow2')].map(x=>x.querySelector('small').textContent + ': ' + x.querySelector('b').textContent).join(', ') + ' | ' + document.querySelector('#sumPanel .slh b').textContent + ' | ' + document.getElementById('nextBtn').textContent`);
        let sum = await sumRows();
        if (!/^Here’s your week \| Volume: /.test(sum) || !/Build my plan$/.test(sum)) bad('summary: ' + sum);
        if (P.editSummary) {
          // A row opens its question in edit mode; Save comes back with the change.
          await click('[data-ed="volume"]'); await scr('volume');
          if ((await ev(`document.getElementById('nextBtn').textContent`)) !== 'Save') bad('volume edit CTA');
          await click('.vsb[data-dir="1"]'); await sleep(150); await go(); await scr('trainsummary'); await until(panelDone, 30000);
          const after = await sumRows();
          console.log(`  summary edit: ${sum.split(' | ')[1].split(', ')[0]} -> ${after.split(' | ')[1].split(', ')[0]}, ${await ev(`(document.querySelector('#sumPanel .sld')||{}).textContent||''`)}`);
          sum = after;
        }
        if (P.weekSheet) {
          await click('#wkRow'); await until(`!!document.querySelector('.sheet.on #wkSave')`); await overflow('week sheet');
          await click('.sheet [data-t="morning"]'); await sleep(100);
          await click('#wkSave'); await sleep(400); await scr('trainsummary'); await until(panelDone, 30000);
          sum = await sumRows();
          if (!/Training week: [^,]+(, [A-Z][a-z]{2})*/.test(sum)) bad('summary week row: ' + sum);
          console.log(`  week sheet: ${await ev(`document.querySelector('#wkRow em').textContent`)}`);
        }
        console.log(`  summary: ${sum}`);
        await go(); await scr('progbuild'); await overflow('progbuild');
        await scr('program', 30000); await overflow('program'); await images('program');
        const prog = await ev(`document.querySelector('.hpl').textContent + ' | ' + document.querySelector('.hmt').textContent + ' | ' + document.querySelectorAll('.scard').length + ' sessions'`);
        await click('#planRow'); await scr('blocks'); await overflow('blocks'); await images('blocks');
        await click('#pBuilt'); await until(`!!document.querySelector('.sheet.on [data-dec]')`); await ev(`document.querySelector('.sheet [data-dec]').click()`); await sleep(200); await ev(`document.querySelector('.sheet [data-close]').click()`); await sleep(400);
        await go(); await scr('trainweek'); await overflow('trainweek'); await images('trainweek'); await shot('trainweek');
        await click('.nexth'); await scr('session'); await overflow('session'); await images('session');
        const ses = await ev(`document.querySelector('.xov').textContent + ' | ' + document.querySelectorAll('.xr .rir').length + ' RIR labels'`);
        if (await ev(`!!document.querySelector('.xcue')`)) { await click('.xcue'); await until(`!!document.querySelector('.sheet.on .cst')`); await ev(`dismiss=document.querySelector('.sheet-bg'); dismiss && dismiss.click()`); await sleep(400); }
        await click('[data-menu="0"]'); await until(`!!document.querySelector('.sheet.on [data-m="scheme"]')`); await ev(`document.querySelector('.sheet [data-m="scheme"]').click()`); await until(`!!document.querySelector('.sheet.on .rtab')`); await ev(`document.querySelector('.sheet [data-close]').click()`); await sleep(400);
        await go(); await until(`!!document.querySelector('.sheet.on [data-start]')`); await overflow('pace sheet');
        const pace = await ev(`document.querySelector('.sheet [data-start]').textContent`);
        await click('.sheet [data-start]');
        console.log(`  training: ${vol} | ${days} | ${prog} | ${ses} | ${pace}`);
        await scr('traindone'); await overflow('traindone');
        const tdCta = await ev(`document.getElementById('nextBtn').textContent`);
        const tdLine = await ev(`document.querySelector('.ftl').textContent + ' | ' + [...document.querySelectorAll('.fl-row span')].map(x=>x.textContent).join(', ')`);
        console.log(`  after training: ${tdLine} | ${tdCta}`);
        if (tdCta !== 'Next: my meals') bad('finish line after training CTA: ' + tdCta);
        // Back returns to the session; starting it again comes back here.
        await ev(`history.back()`); await scr('session');
        await go(); await until(`!!document.querySelector('.sheet.on [data-start]')`); await click('.sheet [data-start]'); await scr('traindone');
        }
        // The meal questions. With a workout plan the training question is left out and every step number moves up one.
        if (P.mealsFirst) await click('.fl-later'); else await go();
        await scr('active'); await overflow('active');
        const activeStep = await ev(`document.querySelector('.screen .qh').textContent`);
        await opt(P.active); await go();
        if (P.mealsFirst) {
          await scr('sessions'); await overflow('sessions');
          const tq = await ev(`document.querySelector('.screen .qh').textContent + ' | ' + [...document.querySelectorAll('.screen .opt')].map(x=>x.textContent).join(' / ')`);
          console.log(`  ${activeStep} | training question: ${tq}`);
          await opt(P.training); await go();
        } else {
          await until(`(function(){var s=document.querySelector('.screen'); return !!s && !s.querySelector('.loading') && !document.querySelector('.screen.out-l,.screen.out-r') && s.children.length>0})()`, 45000);
          const next = await ev(`document.querySelector('.screen').getAttribute('data-screen') + ' ' + document.querySelector('.screen .qh').textContent`);
          console.log(`  ${activeStep} | next: ${next}`);
          if (!/^diettype /.test(next)) bad('training question not skipped with a plan: ' + next);
        }
        const typeIn = (sel, text) => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); e.value=${JSON.stringify(text)}; e.dispatchEvent(new Event('input',{bubbles:true})); return 1})()`);
        const seenMeal = []; let edited = false;
        for (let k = 0; k < 30; k++) {
          await until(`(function(){var s=document.querySelector('.screen'); return !!s && !s.querySelector('.loading') && !document.querySelector('.screen.out-l,.screen.out-r') && s.children.length>0})()`, 45000);
          const id = await ev(`document.querySelector('.screen').getAttribute('data-screen')`);
          if (id === 'mealhome') break;
          seenMeal.push(id); await overflow(id);
          if (id === 'diettype') { await opt(P.diet || 'balanced'); if (P.diet === 'custom') { await typeIn('[data-k="p"]', '30'); await typeIn('[data-k="c"]', '45'); await typeIn('[data-k="f"]', '25'); await sleep(400); } }
          else if (id === 'meat') await opt(P.meat);
          else if (id === 'allergies') { for (const x of P.allergies) await click(`[data-a="${x}"]`); if (P.typedAllergy) { await typeIn('#alIn', P.typedAllergy); await click('#alAdd'); } }
          else if (id === 'skip') { if (P.search) { await typeIn('#skQ', P.search); await until(`!!document.querySelector('.results .frow')`); await click('.results .frow'); } for (const x of P.skip) await click(`[data-tg="${x}"]`); }
          else if (id === 'keeplower') { if (P.keepLower) await click(`[data-k="${P.keepLower}"]`); }
          else if (id === 'sleep') { if (P.sleepSkip) { await click('#slSkip'); continue; } await click('[data-t="bed"][data-d="15"]'); await click('.mtap'); await sleep(200); await click('[data-m="15"]'); await sleep(200); }
          else if (id === 'eat') {
            const dec = await ev(`document.querySelector('[data-dc="1"]').textContent + ' | pressed ' + document.querySelector('[data-dc="1"]').getAttribute('aria-pressed')`);
            if (!/^Let Coast decideRecommended\d meals · \d snacks? \| pressed true$/.test(dec)) bad('eat: Let Coast decide row: ' + dec);
            if (P.meals !== 'decide') {
              await click('[data-dc="0"]'); await sleep(100);
              if ((await ev(`document.getElementById('nextBtn').disabled`)) !== true) bad('eat: Continue before an answer under I\'ll choose');
              await click(`[data-n="${P.meals}"]`); await click(`[data-s="${P.snacks}"]`);
            }
            console.log(`  eat: ${dec}`);
          }
          else if (id === 'appetite') await opt('yes');
          else if (id === 'dessert') await opt(P.dessert);
          else if (id === 'kitchen') {
            if ((await ev(`document.getElementById('nextBtn').disabled`)) !== true) bad('kitchen: Continue before a freezer');
            if (P.cooker === 'none') {
              await click('[data-kt="slow"]'); await sleep(100);
              const pressed = (t) => ev(`document.querySelector('[data-kt="${t}"]').getAttribute('aria-pressed')`);
              // No slow cooker (5 Dec 2026): the big pot can cook, so the oven may go off; then the big pot,
              // the last thing to cook in, stays on. The oven goes back on for the rest of the profile.
              if ((await ev(`document.querySelector('[data-kt="pot"] small').textContent`)) !== '6 L OR MORE') bad('kitchen: big pot tile line');
              await click('[data-kt="oven"]'); await sleep(100);
              if ((await pressed('oven')) !== 'false') bad('kitchen: oven stayed on with a big pot and no slow cooker');
              await click('[data-kt="pot"]'); await sleep(100);
              if ((await pressed('pot')) !== 'true') bad('kitchen: big pot turned off with no slow cooker and no oven');
              await click('[data-kt="oven"]'); await sleep(100);
              await click('[data-kt="pot"]'); await sleep(100);
              await click('[data-kt="oven"]'); await sleep(100);
              if ((await pressed('oven')) !== 'true') bad('kitchen: oven turned off with no slow cooker and no big pot');
              await click('[data-kt="pot"]'); await sleep(100);
            } else if (P.cooker) {
              // Off, then on again: "How big is it?" opens.
              await click('[data-kt="slow"]'); await sleep(100); await click('[data-kt="slow"]');
              await until(`!!document.querySelector('.sheet.on [data-ksz]')`); await overflow('cooker sheet');
              await click(`.sheet [data-ksz="${P.cooker}"]`); if (P.cookers) await click(`.sheet [data-kct="${P.cookers}"]`);
              await ev(`document.querySelector('.sheet [data-close]').click()`); await sleep(400);
            }
            await click('[data-kt="blender"]');
            await click(`[data-kfz="${P.freezer || 16}"]`); await sleep(100);
            const kc = await ev(`[...document.querySelectorAll('.ktile')].map(x=>x.getAttribute('aria-pressed')==='true'?x.textContent:'').filter(Boolean).join(', ') + ' | ' + document.getElementById('nextBtn').textContent`);
            if (!/Continue · \d+ meals$/.test(kc)) bad('kitchen CTA: ' + kc);
            console.log(`  kitchen: ${kc}`);
          }
          else if (id === 'cooking') {
            if (P.meals === 'decide') bad('cooking asked under Let Coast decide');
            if (P.pots) await click(`[data-pc="${P.pots}"]:not([disabled])`);
            console.log(`  cooking: ${await ev(`[...document.querySelectorAll('[data-pc]')].map(x=>(x.getAttribute('aria-checked')==='true'?'*':'')+x.textContent+(x.disabled?' (off)':'')).join(' / ')`)}`);
          }
          else if (id === 'shopstore') {
            await click(`[data-sc="${P.country || 'au'}"]`); await sleep(100);
            if (!P.country || P.country === 'au') {
              await click(`[data-ss="${P.store || 'coles'}"]`);
            }
            if ((await ev(`document.getElementById('nextBtn').textContent`)) !== 'Done') bad('shop: CTA');
          }
          else if (id === 'mpvariety') {
            await images('mpvariety');
            const tiers = await ev(`[...document.querySelectorAll('.vtier')].map(x=>(x.getAttribute('aria-checked')==='true'?'*':'')+x.querySelector('.vth').textContent).join(' / ')`);
            if (!/^Least effort.* \/ \*BalancedRecommended.* \/ Most variety/.test(tiers)) bad('variety: ' + tiers);
            if (!P.picks) {
              // Back from the picks goes to the summary under them (the app's reset stack), never the questions.
              await click('#backBtn'); await scr('mealsummary'); continue;
            }
            if (P.variety2) await click(`[data-vt="${P.variety2}"]`);
            console.log(`  variety: ${tiers}`);
          }
          else if (/^mp[bmsd]$/.test(id)) {
            await images(id);
            const kind = id.slice(2);
            const head = await ev(`document.querySelector('.screen .qh').textContent + ' | ' + [...document.querySelectorAll('.pchips button')].map(x=>x.textContent).join(', ') + ' | ' + document.querySelectorAll('.ptile').length + ' tiles | ' + ((document.getElementById('pFor')||{}).textContent||'') + ' | ' + ((document.getElementById('pWeek')||{}).textContent||'') + ' | ' + document.getElementById('nextBtn').textContent`);
            console.log(`  ${id}: ${head}`);
            if (P.forMe && !seenMeal.includes('forme')) {
              // "Pick my whole week for me": every kind filled, on to the last pick screen.
              seenMeal.push('forme');
              await click('#pWeek');
              await until(`document.getElementById('nextBtn').textContent==='See my week' && document.querySelectorAll('.pph[aria-pressed="true"]').length>0 && !document.querySelector('.loading')`, 45000);
              const filled = await ev(`document.querySelectorAll('.pph[aria-pressed="true"]').length + ' ticked, ' + document.querySelectorAll('.plate.on').length + ' plates'`);
              console.log(`  whole week for me: ${filled}`);
              await go(); continue;
            }
            if ((await ev(`document.getElementById('nextBtn').disabled`)) !== true && !(kind === 's' && (await ev(`!document.querySelector('.pchips button')`)))) bad(id + ': Next before a tick');
            if (P.chips && kind === 'm') {
              const n0 = await ev(`document.querySelectorAll('.ptile').length`);
              await click('[data-chip="chicken"]'); await sleep(150);
              const n1 = await ev(`document.querySelectorAll('.ptile').length`);
              await click('[data-chip="chicken"]'); await sleep(150);
              await click('.pheart'); await sleep(100);
              if ((await ev(`document.querySelector('.pheart').getAttribute('aria-pressed')`)) !== 'true') bad('heart did not stay');
              console.log(`  chips: all ${n0}, chicken ${n1}`);
            }
            const want = kind === 'm' ? P.picks : 1;
            for (let i = 0; i < want; i++) {
              await ev(`(function(){var c=[...document.querySelectorAll('.pgrid .pph:not([aria-pressed="true"]):not([data-pr])')][0]; if(c) c.click(); return 1})()`); await sleep(150);
              if (await ev(`!!document.querySelector('.sheet.on [data-pl]')`)) {
                const sw = await ev(`document.querySelector('.sheet .sh-ov').textContent + ' ' + document.querySelectorAll('.sheet [data-pl]').length + ' sides, ' + document.querySelector('.sheet .swrow small').textContent`);
                if (!/^SERVE WITH \d+ sides, \d+ cal · \d+(\.\d)?g protein$/.test(sw)) bad('serve with: ' + sw);
                console.log(`  serve with: ${sw}`);
                await ev(`document.querySelectorAll('.sheet [data-pl]')[${P.side ? 1 : 0}].click()`); await sleep(400);
              }
            }
            if (kind === 's' && (await ev(`!!document.querySelector('[data-prod="fruit"]')`))) {
              await click('[data-prod="fruit"]'); await until(`document.querySelectorAll('.pph[data-pr="fruit"][aria-pressed="true"]').length>0`, 30000);
            }
            if (kind === 'b' && P.chips) { await click('#pFor'); await until(`document.getElementById('pFor').style.visibility==='hidden'`, 30000); }
            await go(); continue;
          }
          else if (id === 'mealbuild') { await until(`!document.querySelector('.screen[data-screen="mealbuild"]')`, 60000); continue; }
          else if (id === 'mealnote') { await click('#nKeep'); continue; }
          else if (id === 'mealweek') {
            await images('mealweek');
            const wk = await ev(`(document.querySelector('.wfv')||{}).textContent + ' | ' + document.querySelectorAll('.wbars > div').length + ' bars | ' + document.querySelectorAll('.wpr').length + ' rows | ' + document.getElementById('wCh').textContent`);
            if (!/\| \d+ bars \| \d+ rows \| Make changes$/.test(wk) || /\| 0 rows/.test(wk)) bad('week panel: ' + wk);
            console.log(`  week panel: ${wk}`);
            await click('#wUse'); continue;
          }
          else if (id === 'mealgap') { await until(`!!document.querySelector('#gKeep')`, 60000); await click('#gKeep'); continue; }
          if (id === 'mealsummary') {
            const trRow = () => ev(`[...document.querySelectorAll('.srow2')].find(x=>x.textContent.indexOf('Training')===0).querySelector('b').textContent`);
            const prep = await ev(`[...document.querySelectorAll('.srow2')].filter(x=>/^(Kitchen|Cooking|Where you shop)/.test(x.textContent)).map(x=>x.querySelector('small').textContent+': '+x.querySelector('b').textContent).join(', ') + ' | ' + document.querySelectorAll('.favk').length + ' favourites ' + [...document.querySelectorAll('.favt')].map(x=>x.textContent).join(', ')`);
            if (!/^Kitchen: .+, Cooking: .+, Where you shop: .+/.test(prep)) bad('summary rows: ' + prep);

            console.log(`  summary: ${prep}`);
            await images('mealsummary');
            const tr = await trRow();
            if (P.editTraining && !edited) {
              // The Training row opens the question in edit mode; Save writes it at the summary.
              edited = true;
              await click('[data-ed="sessions"]'); await scr('sessions'); await overflow('sessions edit');
              await opt(P.editTraining); await go(); await scr('mealsummary');
              console.log(`  summary Training row: ${tr} -> ${await trRow()}`);
            } else console.log(`  summary Training row: ${tr}`);
            await click('#nextBtn'); continue;
          }
          await go();
        }
        console.log(`  meals: ${seenMeal.join(' > ')}`);
        // NutritionHomeScreen as a new plan opens it: NOT STARTED, Shop now, Week's shopping, Open list.
        await scr('mealhome', 20000); await overflow('mealhome'); await images('mealhome');
        const home = await ev(`[document.querySelector('.nh-date').textContent, [...document.querySelectorAll('.nh-cell')].map(c=>c.className.split(' ')[1]+':'+c.textContent).join(' '), document.querySelector('.nh-eyebrow').textContent, document.querySelector('.nh-title').textContent, document.querySelector('.nh-meta').textContent, document.getElementById('nhCta').textContent, document.querySelectorAll('.nh-round img,.nh-one').length + ' photos', document.querySelector('.nh-sec b').textContent + ' ' + document.querySelectorAll('.nh-pc').length + ' plates', document.querySelector('.nh-pinfo span').textContent].join(' | ')`);
        console.log(`  home: ${home}`); await shot('home-shop');
        if (!/^NOT STARTED \| now:SHOP todo:PREP todo:EAT \| THIS WEEK \| Week's shopping \| \d+ items? \| Open list \| [2-5] photos \| Day 1 [1-9]\d* plates \| Not Started · /.test(home)) bad('home: ' + home);
        // A plate with no recipe (a My food, a no-cook lunch) opens the Make it sheet: its foods and amounts.
        if (await ev(`!!document.querySelector('.nh-pc')`)) {
          const opened = await ev(`(function(){var o=window.open; var hit=null; window.open=function(u){hit=u;return null}; var b=[...document.querySelectorAll('[data-plate]:not([disabled])')]; for (var i=0;i<b.length;i++){hit=null; b[i].click(); if(!hit && document.querySelector('.sheet .mk')) {window.open=o; return 'sheet'} } window.open=o; return hit?'page':'none'})()`);
          if (opened === 'sheet') {
            await until(`!!document.querySelector('.sheet.on .mk-l')`); await shot('make-it');
            const mk = await ev(`document.querySelector('.sheet .mk-tb h2').textContent + ' | ' + document.querySelectorAll('.sheet .mk-l').length + ' lines'`);
            console.log(`  make it: ${mk}`);
            await ev(`document.querySelector('.sheet-bg').click()`); await sleep(400);
          } else if (opened === 'none') bad('no plate opens anything');
        }
        await click('#nhCta'); await scr('shop'); await overflow('shop'); await images('shop');
        const list = await ev(`[document.querySelector('.gl-t').textContent, document.querySelector('.gl-sub').textContent, document.querySelector('.gl-pill').textContent.trim(), [...document.querySelectorAll('.gl-seg button')].map(b=>b.textContent).join(' / '), [...document.querySelectorAll('.gl-gl')].map(x=>x.textContent).join(', '), document.getElementById('nextBtn').textContent].join(' | ')`);
        console.log(`  shop: ${list}`); await shot('shopping-list');
        if (!/^Shopping list \| (This week|2 weeks) \| .+ \| To buy · \d+ \/ Bought · 0 \| .+ \| Done shopping$/.test(list)) bad('shop: ' + list);
        const nBefore = await ev(`document.querySelectorAll('.gl-row').length`);
        await click('.gl-row'); await sleep(80);
        const seg = await ev(`[...document.querySelectorAll('.gl-seg button')].map(b=>b.textContent).join(' / ')`);
        if (!/Bought · 1$/.test(seg) || (await ev(`document.querySelectorAll('.gl-row').length`)) !== nBefore - 1) bad('shop tick: ' + seg);
        await click('[data-seg="bought"]'); await sleep(60);
        if ((await ev(`document.querySelector('.gl-gl').textContent`)) !== 'Latest first') bad('bought tab');
        await click('[data-seg="toBuy"]');
        // Done shopping: everything ticked, back to the home, now on Prep.
        await go(); await scr('mealhome');
        const prep = await ev(`[[...document.querySelectorAll('.nh-cell')].map(c=>c.className.split(' ')[1]+':'+c.textContent).join(' '), document.querySelector('.nh-title').textContent, document.querySelector('.nh-meta').textContent, document.getElementById('nhCta').textContent].join(' | ')`);
        console.log(`  after shop: ${prep}`);
        if (!/^done:SHOP now:PREP todo:EAT \| Meal prep \| .+ \| Start cooking$/.test(prep)) bad('home after shop: ' + prep);
        await images('mealhome'); await shot('home-prep');
        // Back on the finish line: 100% with both plans, else training is still to do.
        await go(); await scr('alldone'); await overflow('alldone');
        const ad = await ev(`document.querySelector('.ftl').textContent + ' | ' + [...document.querySelectorAll('.fl-row span')].map(x=>x.textContent).join(', ') + ' | ' + document.getElementById('nextBtn').textContent`);
        console.log(`  after meals: ${ad}`);
        const wantCta = P.mealsFirst ? 'Next: my training' : 'Go to my plan';
        if (!ad.endsWith(wantCta)) bad('finish line after meals: ' + ad);
        if (P.mealsFirst) await click('.later [data-to="keep"]'); else await go();
        await scr('keep'); await overflow('keep'); await images('keep');
        // The end: the hand-off in the first viewport, then their real plan, compact: the week one day at a time
        // (with its macros), the program one session at a time, and the six app lines.
        const end = await ev(`document.querySelectorAll('.kp-pane[data-kp="day"]').length + ' days | ' + [...document.querySelectorAll('.yp-h')].map(x=>x.textContent).join(' / ') + ' | ' + document.querySelectorAll('.adds li').length + ' app lines | ' + ((document.querySelector('.kp-pane.on .kp-mac')||{}).textContent||'')`);
        console.log(`  end: ${end}`);
        if (!/^\d+ days \| Your week \/ /.test(end) || !/\| 6 app lines \|/.test(end)) bad('end screen: ' + end);
        if (!P.mealsFirst && !/kcal\s*P \d+ g\s*C \d+ g\s*F \d+ g$/.test(end)) bad('end screen macros: ' + end);
        // Switching days and sessions shows one at a time and moves nothing below.
        const sw = await ev(`(function(){var out=[];['day','ses'].forEach(function(k){var tabs=[...document.querySelectorAll('.kp-tab[data-kp="'+k+'"]')];if(!tabs.length)return;var box=document.querySelector('.kp-pane[data-kp="'+k+'"]').parentNode;var h=box.getBoundingClientRect().height;tabs.forEach(function(t){t.click();var on=document.querySelectorAll('.kp-pane.on[data-kp="'+k+'"]').length;var h2=box.getBoundingClientRect().height;if(on!==1)out.push(k+' shows '+on);if(Math.abs(h2-h)>0.5)out.push(k+' height '+h+' -> '+h2)});tabs[0].click()});return out.join('; ')})()`);
        if (sw) bad('end screen switcher: ' + sw);
        // The hand-off is on screen without scrolling: the QR on a computer, the docked button on a phone.
        const fold = await ev(`(function(){window.scrollTo(0,0);var t=document.querySelector(${width < 600 ? "'#nextBtn'" : "'.pqr'"});if(!t)return 'missing';var r=t.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight?'':'at '+Math.round(r.top)+'-'+Math.round(r.bottom)+' of '+innerHeight})()`);
        if (fold) bad('end screen: hand-off not in the first viewport: ' + fold);
        if (await ev(`/free|price|AI-powered|\$\d/i.test(document.querySelector('.screen').innerText)`)) bad('end screen: free / price / AI wording');
        // The hand-off: a phone gets "Add my plan to the app" (the deep link), never the QR; a computer gets the QR to scan.
        const hand = await ev(`(document.querySelector('.qr, #qr, canvas, .pqr') ? 'QR' : 'no QR') + ' | ' + [...document.querySelectorAll('.pstep')].map(x=>x.textContent).join(' / ') + ' | ' + document.getElementById('nextBtn').textContent + ' ' + (document.getElementById('nextBtn').offsetParent ? 'shown' : 'hidden')`);
        console.log(`  hand-off: ${hand}`);
        if (width < 600 ? !/^no QR \| 1Download the app \/ 2Tap Add my plan to the app \| Add my plan to the app shown$/.test(hand) : !/^QR \| .*Scan the QR code/.test(hand)) bad('hand-off: ' + hand);
        if (process.env.SHOTS && P.shot) {
          await until(`[...document.querySelectorAll('.screen img')].every(function(i){return i.complete})`, 30000).catch(() => {});
          await sleep(1500);
          await ev('window.scrollTo(0,0)');
          const v = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
          writeFileSync(path.join(process.env.SHOTS, `50-keep-${width}.png`), Buffer.from(v.data, 'base64'));
          const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
          writeFileSync(path.join(process.env.SHOTS, `51-keep-full-${width}.png`), Buffer.from(r.data, 'base64'));
        }
        // Email me my plan: under the app steps (never above), the exact copy, the POST it sends (answered
        // above, never the real API), the success line, and nothing on the screen moves while it happens.
        await ev('window.scrollTo(0,0)');
        const mailPos = await ev(`(function(){var m=document.querySelector('.kp-mail');if(!m)return 'missing';var mt=m.getBoundingClientRect().top+scrollY;var low=0;document.querySelectorAll('.kp-pass .pass,.kp-pass .pstep,.kp-pass .pstores').forEach(function(x){low=Math.max(low,x.getBoundingClientRect().bottom+scrollY)});var i=m.querySelector('.pm-in'),b=m.querySelector('.pm-btn');return (mt>=low?'below':'ABOVE '+Math.round(mt)+' < '+Math.round(low))+' | '+i.placeholder+' | '+b.textContent+' | '+i.type})()`);
        console.log(`  email: ${mailPos}`);
        if (mailPos !== 'below | your@email.com | Email me my plan | email') bad('email capture: ' + mailPos);
        if (await ev(`/no email/i.test(document.querySelector('.screen').innerText)`)) bad('end screen: says "no email" next to the email field');
        const geo = `JSON.stringify([...document.querySelectorAll('.kp-mail,.kp-adds,.kp-new,.kp-plan,.kp-pass')].map(function(x){var r=x.getBoundingClientRect();return [Math.round(r.top+scrollY),Math.round(r.height)]}))`;
        // Measure once the entry animations (.rise) are over; the endless ones (the card's glint) are left out.
        await ev(`Promise.all(document.getAnimations().filter(function(a){return a.effect && a.effect.getTiming().iterations!==Infinity}).map(function(a){return a.finished.catch(function(){})})).then(function(){return 1})`);
        const g0 = await ev(geo);
        await ev(`window.__evs=[];(function(){var t=window.track;window.track=function(n){window.__evs.push(n);return t&&t.apply(this,arguments)}})();1`);
        // A bad address: the field turns red, nothing is sent, nothing moves.
        await ev(`(function(){var i=document.querySelector('.pm-in');i.value='not-an-email';i.dispatchEvent(new Event('input'));document.querySelector('.pm-btn').click();return 1})()`);
        await sleep(200);
        if (!(await ev(`document.querySelector('.kp-mail').classList.contains('bad')`))) bad('email capture: bad address not flagged');
        if (requests.some((r) => /\/subscribe/.test(r.url))) bad('email capture: sent a bad address');
        if ((await ev(geo)) !== g0) bad('email capture: layout moved on a bad address ' + g0 + ' -> ' + (await ev(geo)));
        await ev(`(function(){var i=document.querySelector('.pm-in');i.value=' Test@Example.com ';i.dispatchEvent(new Event('input'));document.querySelector('.pm-btn').click();return 1})()`);
        await until(`document.querySelector('.kp-mail').classList.contains('sent')`, 15000);
        await sleep(400);
        const okTxt = await ev(`(function(){var o=document.querySelector('.pm-ok');return getComputedStyle(o).visibility+' | '+o.textContent+' | '+(getComputedStyle(document.querySelector('.pm-form')).visibility)})()`);
        if (okTxt !== 'visible | Sent. Check your inbox. | hidden') bad('email capture success: ' + okTxt);
        const g1 = await ev(geo);
        if (g1 !== g0) bad('email capture: layout moved on success ' + g0 + ' -> ' + g1);
        const sub = requests.filter((r) => /\/subscribe/.test(r.url));
        if (sub.length !== 1) bad('email capture: ' + sub.length + ' sign-up requests');
        else {
          const b = JSON.parse(sub[0].body);
          const want = JSON.stringify({ email: 'Test@Example.com', website: '', source: 'try_plan', plan: 'TESTpass' });
          const sm = b.summary; delete b.summary;
          if (JSON.stringify(b) !== want || sub[0].method !== 'POST' || !/^https:\/\/2w2wk18qp8\.execute-api\.ap-southeast-2\.amazonaws\.com\/subscribe$/.test(sub[0].url)) bad('email capture POST: ' + sub[0].method + ' ' + sub[0].url + ' ' + sub[0].body);
          // The email's plan card (14 Dec 2026): the end card's numbers, written the way the card writes them,
          // and up to 4 meals of their week, each with a photo in /email/m/.
          if (!sm || typeof sm !== 'object') bad('email capture: no summary sent');
          else {
            const card = await ev(`JSON.stringify([...document.querySelectorAll('.kp-pass .pass .pbig, .kp-pass .pass .pv')].map(function(x){return x.textContent}))`);
            const lb = sm.unit === 'lb';
            const goal = sm.goalKg == null ? 'Your goal' : (lb ? Math.round(sm.goalKg * 2.20462) + ' lb' : Math.round(sm.goalKg * 10) / 10 + ' kg') + (sm.bodyFat != null ? 'at ' + sm.bodyFat + '% body fat' : '');
            const tv = sm.sessions ? sm.sessions + ' a week' + (sm.minutes ? ' · ~' + sm.minutes + ' min' : '') : 'Not built yet';
            const mv = sm.days ? sm.days + ' days · prep guide' : 'Not built yet';
            if (card !== JSON.stringify([goal, tv, mv])) bad('email summary vs end card: ' + JSON.stringify(sm) + ' card ' + card);
            if (sm.unit !== (P.imperial ? 'lb' : 'kg')) bad('email summary unit: ' + sm.unit);
            const ranges = { goalKg: [30, 250], bodyFat: [3, 60], sessions: [1, 7], minutes: [10, 400], days: [1, 14] };
            for (const [k, [lo, hi]] of Object.entries(ranges)) if (sm[k] != null && !(typeof sm[k] === 'number' && sm[k] >= lo && sm[k] <= hi)) bad('email summary ' + k + ' out of range: ' + sm[k]);
            const ms = sm.meals || [];
            if (!Array.isArray(ms) || ms.length < 1 || ms.length > 4) bad('email summary meals: ' + JSON.stringify(ms));
            else {
              if (new Set(ms.map((m) => m.stem)).size !== ms.length) bad('email summary: a meal twice ' + JSON.stringify(ms));
              for (const m of ms) {
                if (!/^[a-z0-9-]{1,140}$/.test(m.stem || '') || typeof m.name !== 'string' || !m.name || m.name.length > 40 || m.name !== m.name.trim()) bad('email summary meal: ' + JSON.stringify(m));
                else if (!(await fetch(BASE + '/email/m/' + m.stem + '.jpg', { method: 'HEAD' })).ok) bad('email summary meal has no email photo: ' + m.stem);
              }
              console.log('  email summary: ' + JSON.stringify(sm));
            }
          }
        }
        if (!(await ev(`window.__evs.indexOf('try_plan_email_submitted')>-1`))) bad('email capture: no try_plan_email_submitted event');
        // The hand-off is still the same after sending: the docked button on a phone, the QR on a computer.
        if (width < 600 && (await ev(`document.getElementById('nextBtn').textContent`)) !== 'Add my plan to the app') bad('email capture: docked button changed');
        if (process.env.SHOTS && P.shot) {
          await ev(`document.querySelector('.kp-mail').scrollIntoView({block:'center'})`); await sleep(500);
          const v = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
          writeFileSync(path.join(process.env.SHOTS, `52-keep-sent-${width}.png`), Buffer.from(v.data, 'base64'));
        }
            } catch (e) { bad(String(e.message || e)); }
      for (const e of events) bad(e);
      const posts = requests.filter((r) => r.method !== 'GET');
      const off = requests.filter((r) => r.method === 'GET' && !r.url.startsWith(BASE) && !r.url.startsWith('data:') && !/fonts\.(googleapis|gstatic)\.com|googletagmanager\.com|google-analytics\.com/.test(r.url));
      for (const r of off) bad('unexpected request ' + r.url);
      for (const r of requests) if (/Kiwi|cinnamon/i.test(r.url + r.body)) bad('typed text left the page: ' + r.url);
      for (const p of posts) {
        const isAnalytics = /lambda-url|google-analytics|googletagmanager|analytics\.google/.test(p.url) || /execute-api.*\/(shares|subscribe)$/.test(p.url);
        if (!isAnalytics) bad('unexpected ' + p.method + ' ' + p.url);
        // Our own analytics: only try_step numbers and the usual page events, never answers.
        if (/lambda-url/.test(p.url) && p.body) {
          const evs = JSON.parse(p.body).events || [];
          for (const e of evs) {
            const pr = Object.assign({}, e.properties || {}); delete pr.screen; const props = JSON.stringify(pr);
            if (/kg|vegetarian|vegan|Nuts|Kiwi|cinnamon|bodyFat|goal|weight/i.test(props)) bad('analytics carries an answer: ' + props);
          }
          console.log('  analytics events: ' + evs.map((e) => e.event + (e.event === 'try_step' ? e.properties.step : '')).join(' '));
        }
      }
    }
  }
  console.log(fails ? `${fails} failure(s)` : 'browser test OK');
  clearTimeout(kill); ch.kill('SIGKILL'); try { rmSync(prof, { recursive: true, force: true }); } catch {}
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('ERROR', e); ch.kill('SIGKILL'); process.exit(2); });
