/*
 * getcoast.fit/try/: "The wall" (13 Dec 2026).
 *
 * Seven questions (goal, sex, your numbers, gym days, lifting, food, mains), then the plan, built on
 * this page by the app's own engines (engines.min.js in a Web Worker: scripts/try-engines/quick.ts
 * turns the answers into the app's inputs; everything not asked keeps the app's defaults). Every
 * number on the build and the result is the engine's output. Nothing is sent anywhere until the
 * hand-off, which saves the plan's answers for 7 days so the app can fetch them (json.fit/p/<id>).
 *
 * Analytics: track('try_step', {step, screen, entry}) once per screen reached (no answers), and
 * track('plan_pass_saved', {training, meals, phone}) when the pass is saved.
 *
 * ?demo=1&step=<screen id> fills a sample visitor and opens that screen (screenshots and tests).
 */
(function () {
  'use strict';
  var APP_STORE = 'https://apps.apple.com/au/app/json-fit/id6758357834';
  var PLAY = 'https://play.google.com/store/apps/details?id=com.RyanNovinc.JSON';
  var SHARE_API = 'https://eb6x42gp3h.execute-api.ap-southeast-2.amazonaws.com';
  var PASS_KEY = 'jsonfit_plan_pass';

  var html = document.documentElement;
  var stage = document.getElementById('stage');
  var qtop = document.getElementById('qtop');
  var segs = document.getElementById('segs');
  var backBtn = document.getElementById('backBtn');
  var qfoot = document.getElementById('qfoot');
  var goBtn = document.getElementById('goBtn');
  var goLbl = document.getElementById('goLbl');
  var footNote = document.getElementById('footNote');
  var footTop = document.getElementById('footTop');
  var top = document.getElementById('top');

  /** 'cta': came from a "Build my plan" button (/try/#start); 'direct': ads, links, typed. */
  var PHONE = window.matchMedia && (matchMedia('(max-width: 760px)').matches || matchMedia('(hover: none) and (pointer: coarse)').matches);
  var ENTRY = location.hash === '#start' ? 'cta' : 'direct';
  /** Phones skip the entry screen from a button; a computer shows it first. */
  var SKIP_INTRO = ENTRY === 'cta' && PHONE;
  var ON_PHONE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  var IS_ANDROID = /Android/i.test(navigator.userAgent);
  var REDUCE = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ================= engines (Web Worker) ================= */
  var worker = null, seq = 0, pending = {};
  function startWorker() {
    if (worker) return;
    try { worker = new Worker(window.TRY_ENGINES || 'engines.min.js'); } catch (e) { worker = null; return; }
    worker.onmessage = function (ev) {
      var d = ev.data || {}, p = pending[d.id];
      if (!p) return;
      delete pending[d.id]; clearTimeout(p.t);
      d.ok ? p.res(d.result) : p.rej(new Error(d.error || 'failed'));
    };
    worker.onerror = function (ev) {
      Object.keys(pending).forEach(function (k) { clearTimeout(pending[k].t); pending[k].rej(new Error(ev && ev.message || 'worker error')); });
      pending = {}; try { worker.terminate(); } catch (e) {} worker = null;
    };
  }
  function call(cmd) {
    var args = Array.prototype.slice.call(arguments, 1);
    startWorker();
    if (!worker) return Promise.reject(new Error('This browser could not start the plan builder.'));
    var id = ++seq;
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { delete pending[id]; rej(new Error('It took too long.')); try { worker.terminate(); } catch (e) {} worker = null; }, 45000);
      pending[id] = { res: res, rej: rej, t: t };
      worker.postMessage({ id: id, cmd: cmd, args: args });
    });
  }
  var INDEX = null, EXINDEX = null, idxP = null;
  function loadIndex() {
    if (!idxP) idxP = Promise.all([
      fetch('meal-index.json').then(function (r) { return r.json(); }).then(function (j) { INDEX = j; }),
      fetch('exercise-index.json').then(function (r) { return r.json(); }).then(function (j) { EXINDEX = j; }),
    ]);
    return idxP;
  }

  /* ================= state (memory only) ================= */
  var A = { goal: null, sex: null, age: 28, height_cm: 176, weight_kg: 77, unit: 'kg', training_days: 4, experience: null, diet: 'any', allergies: [], picks: [] };
  var touchedNums = false;
  var DAYS = null; // the app's usual week for each count (Q3DaysPerWeek spreadFor)
  var MAINS = null, mainsKey = '';
  var R = null; // the built plan
  var heldPass = null;

  /* ================= helpers ================= */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n0(n) { return Math.round(n).toLocaleString('en-AU'); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg>';
  var APPLE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.5 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.6-1-2.6-4.2zM13.9 5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1 .1 2.1-.6 2.8-1.4z"/></svg>';
  var PLAYI = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 3.5v17l9.5-8.5zM14.5 12l3 2.7L20.5 12l-3-2.7zM4.7 2.8l10.6 6-2.1 1.9zM4.7 21.2l8.5-7.9 2.1 1.9z"/></svg>';
  var DUMB = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/></svg>';
  var BOWL = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M8 7c0-1 1-1.5 1-2.5M12 7c0-1 1-1.5 1-2.5M16 7c0-1 1-1.5 1-2.5"/></svg>';
  function dotted(s) { var t = String(s || '').replace(/\s+$/, ''); return t.slice(-1) === '.' ? esc(t.slice(0, -1)) + '<span class="dot">.</span>' : esc(t) + '<span class="dot">.</span>'; }
  function stemOf(slug, photo) {
    if (!INDEX) return null;
    var f = photo && INDEX.__files && INDEX.__files[photo];
    if (f) return f;
    var e = slug && INDEX[slug];
    return e && e.i ? e.i : null;
  }
  function thumb(stem) { return 'th/' + stem + '.webp'; }
  function full(stem) { return '/images/meals/' + stem + '.webp'; }
  function exSrc(name) {
    var x = EXINDEX && EXINDEX[name];
    if (!x || !x.s) return null;
    var c = A.sex === 'female' && x.c.indexOf('pink') > -1 ? 'pink' : x.c.indexOf('blue') > -1 ? 'blue' : x.c[0];
    return '/images/exercises/' + x.s + '/' + c + '/end.webp';
  }
  function img(src, cls, lazy) { return src ? '<img src="' + esc(src) + '" alt=""' + (cls ? ' class="' + cls + '"' : '') + (lazy ? ' loading="lazy" decoding="async"' : ' decoding="async"') + '>' : '<span class="ni' + (cls ? ' ' + cls : '') + '"></span>'; }
  function weightText() { return A.unit === 'lb' ? Math.round(A.weight_kg * 2.20462) + ' lb' : (Math.round(A.weight_kg * 10) / 10) + ' kg'; }
  var GOAL_WORD = { lose_fat: 'lose fat', build_muscle: 'build muscle', build_lean: 'build lean' };
  var GOAL_LABEL = { lose_fat: 'Lose fat', build_muscle: 'Build muscle', build_lean: 'Build lean' };
  var DIET_LABEL = { any: 'Everything', pescatarian: 'Pescatarian', vegetarian: 'Vegetarian', vegan: 'Vegan' };
  function engineAnswers(withPicks) {
    return { goal: A.goal, sex: A.sex, age: A.age, height_cm: A.height_cm, weight_kg: A.weight_kg, training_days: A.training_days, experience: A.experience, diet: A.diet, allergies: A.allergies.slice(), picks: withPicks ? A.picks.slice() : [] };
  }

  /* ================= the wall ================= */
  var WALL = ['batch-butter-chicken-and-rice', 'batch-korean-shredded-beef', 'batch-greek-lemon-chicken-gyro-bowls', 'batch-massaman-beef', 'batch-citrus-pork-carnitas-bowls', 'batch-chicken-cacciatore-and-pasta', 'batch-satay-chicken-and-rice', 'batch-beef-stroganoff-and-rice', 'batch-chipotle-chicken-burritos-or-bowl', 'batch-lamb-keema-and-peas', 'batch-cottage-pie', 'batch-dry-beef-rendang', 'batch-chicken-and-chorizo-jambalaya', 'batch-garlic-butter-chicken-and-rice-tray', 'batch-shawarma-chicken-tray-and-rice', 'batch-coconut-lentils-and-tofu', 'batch-bulking-chilli-bowl', 'batch-beef-and-lentil-bolognese', 'batch-peanut-tofu-trays', 'batch-bbq-pulled-pork-bowl-or-burger'];
  function buildWall() {
    var w = document.getElementById('wall');
    if (!w || w.firstChild) return;
    var desk = window.innerWidth >= 900, cols = desk ? 7 : 5, k = 0, out = '';
    for (var c = 0; c < cols; c++) {
      var imgs = '';
      // Each column twice over for the endless drift: the first screen's photos load at once, the rest lazily.
      for (var rep = 0; rep < 2; rep++) for (var i = 0; i < 6; i++) {
        var stem = WALL[(k + i) % WALL.length];
        imgs += '<img src="' + thumb(stem) + '" alt=""' + (rep === 0 && i < 4 ? ' fetchpriority="' + (i < 3 ? 'high' : 'low') + '"' : ' loading="lazy"') + ' decoding="async">';
      }
      k += 6;
      out += '<div class="col" style="animation-delay:-' + (c * 7) + 's">' + imgs + '</div>';
    }
    w.innerHTML = out;
  }

  /* ================= screens ================= */
  var SCREENS = ['start', 'goal', 'sex', 'numbers', 'days', 'lifting', 'food', 'picks', 'build', 'meals', 'keep', 'back'];
  var Q_STEP = { goal: 1, sex: 2, numbers: 3, days: 4, lifting: 5, food: 6, picks: 7 };
  var cur = null, stack = [], seen = {}, token = 0;
  function trackScreen(id) {
    if (seen[id]) return; seen[id] = 1;
    try { if (window.track) window.track('try_step', { step: Object.keys(seen).length, screen: id, entry: ENTRY }); } catch (e) {}
  }
  function setFrame(kind) { html.setAttribute('data-s', kind); }
  function setSegs(n) {
    var h = '';
    for (var i = 1; i <= 7; i++) h += '<i class="' + (i <= n ? 'on' : '') + '"></i>';
    segs.innerHTML = h;
  }
  function primary(label, onClick, disabled) {
    if (!label) { qfoot.hidden = true; return; }
    qfoot.hidden = false;
    goLbl.textContent = label;
    goBtn.disabled = !!disabled;
    goBtn.onclick = onClick;
  }
  function show(id) {
    token++;
    cur = id;
    window.scrollTo(0, 0);
    stage.innerHTML = '';
    footNote.textContent = '';
    footTop.innerHTML = '';
    qtop.hidden = true;
    top.hidden = true;
    qfoot.hidden = true;
    var step = Q_STEP[id];
    if (step) { qtop.hidden = false; setSegs(step); segs.hidden = false; }
    R_SCREENS[id]();
    trackScreen(id === 'meals' ? 'meals' : id);
  }
  function go(id) {
    if (cur && cur !== 'build' && cur !== 'back') stack.push(cur);
    try { history.pushState({ t: 1 }, ''); } catch (e) {}
    show(id);
  }
  function back() {
    if (!stack.length) return;
    show(stack.pop());
  }
  backBtn.addEventListener('click', function () {
    // From a "Build my plan" button there is no entry screen behind the first question: Back returns to the page they came from.
    if (!stack.length) { if (document.referrer.indexOf(location.origin + '/') === 0) history.back(); else location.href = '/'; return; }
    if (history.state && history.state.t === 1) history.back(); else back();
  });
  window.addEventListener('popstate', function () { back(); });

  function qframe(ov, q, body, acc, cls) {
    return '<div class="qbody ' + (acc || '') + ' ' + (cls || '') + '"><div class="ov r">' + esc(ov) + '</div><h1 class="qh r" style="--d:.08s">' + q + '</h1>' + body + '</div>';
  }
  function choices(name, list, val) {
    return '<div class="ch" role="radiogroup" aria-label="' + esc(name) + '">' + list.map(function (o, i) {
      return '<button type="button" class="o r" role="radio" aria-checked="' + (o[0] === val ? 'true' : 'false') + '" data-v="' + esc(o[0]) + '" style="--d:' + (0.16 + i * 0.06).toFixed(2) + 's"><span class="d"></span><span><b>' + esc(o[1]) + '</b>' + (o[2] ? '<small>' + esc(o[2]) + '</small>' : '') + '</span></button>';
    }).join('') + '</div>';
  }
  function wireChoices(set) {
    $$('.o', stage).forEach(function (b) {
      b.onclick = function () {
        $$('.o', b.parentNode).forEach(function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); });
        set(b.getAttribute('data-v'));
      };
    });
  }

  var R_SCREENS = {};

  /* ---------- entry ---------- */
  R_SCREENS.start = function () {
    setFrame('start');
    top.hidden = false;
    stage.innerHTML = '<div class="entry"><div class="mid"><div class="ov r" style="--d:.5s">Training and food, planned</div>' +
      '<h1 class="serif big r" style="--d:.62s">Fitness,<br class="ph-br"> on autopilot<span class="dot">.</span></h1></div></div>';
    qfoot.hidden = false;
    primary('Build my plan', function () { go('goal'); });
    footNote.textContent = 'No account · No email';
  };

  /* ---------- goal ---------- */
  R_SCREENS.goal = function () {
    setFrame('q');
    stage.innerHTML = qframe('About you', 'What do you want?', choices('Goal', [['lose_fat', 'Lose fat', 'Trim first, keep the muscle'], ['build_muscle', 'Build muscle', 'Gain now, trim at the end'], ['build_lean', 'Build lean', 'Gain slowly, stay lean']], A.goal));
    primary('Continue', function () { go('sex'); }, !A.goal);
    wireChoices(function (v) { A.goal = v; goBtn.disabled = false; });
  };

  /* ---------- sex ---------- */
  R_SCREENS.sex = function () {
    setFrame('q');
    stage.innerHTML = qframe('About you', 'Male or female?', choices('Sex', [['male', 'Male'], ['female', 'Female']], A.sex));
    primary('Continue', function () {
      // The height the app opens on for this sex (heightSeed), until they set their own.
      if (!touchedNums) A.height_cm = A.sex === 'female' ? 163 : 176;
      go('numbers');
    }, !A.sex);
    wireChoices(function (v) { A.sex = v; goBtn.disabled = false; });
  };

  /* ---------- your numbers ---------- */
  var FIELDS = {
    age: { label: 'Age', unit: 'yrs', min: 16, max: 80, step: 1, major: 5, fmt: function (v) { return String(v); } },
    height_cm: { label: 'Height', unit: 'cm', min: 130, max: 220, step: 1, major: 5, fmt: function (v) { return String(v); } },
    weight_kg: { label: 'Weight', unit: 'kg', min: 35, max: 250, step: 0.5, major: 2.5, fmt: function (v) { return v.toFixed(1); } },
    weight_lb: { label: 'Weight', unit: 'lb', min: 77, max: 551, step: 1, major: 5, fmt: function (v) { return String(v); } },
  };
  var PX = 14;
  var numField = 'weight_kg';
  function fieldVal(k) { return k === 'weight_lb' ? Math.round(A.weight_kg * 2.20462) : A[k]; }
  function setFieldVal(k, v) {
    touchedNums = true;
    if (k === 'weight_lb') A.weight_kg = Math.round((v / 2.20462) * 10) / 10;
    else A[k] = v;
  }
  function wKey() { return A.unit === 'lb' ? 'weight_lb' : 'weight_kg'; }
  R_SCREENS.numbers = function () {
    setFrame('q');
    if (numField.indexOf('weight') === 0) numField = wKey();
    var rows = ['age', 'height_cm', wKey()].map(function (k, i) {
      var F = FIELDS[k];
      return '<button type="button" class="n r" data-k="' + k + '" aria-pressed="' + (k === numField) + '" style="--d:' + (0.16 + i * 0.06).toFixed(2) + 's"><span class="l">' + F.label + '</span><span class="v"><span data-val>' + F.fmt(fieldVal(k)) + '</span><small>' + F.unit + '</small></span></button>';
    }).join('');
    stage.innerHTML = qframe('About you', 'Your numbers', '<div class="nums">' + rows + '</div>' +
      '<div class="ruler r" id="ruler" tabindex="0" role="slider" style="--d:.36s"><div class="sc" id="rsc"><div class="tk" id="rtk"></div></div><div class="nd"></div></div>' +
      '<div class="unit r" style="--d:.42s"><button type="button" data-u="kg" aria-pressed="' + (A.unit === 'kg') + '">kg</button><button type="button" data-u="lb" aria-pressed="' + (A.unit === 'lb') + '">lb</button></div>');
    primary('Continue', function () { go('days'); });
    $$('.n', stage).forEach(function (b) { b.onclick = function () { numField = b.getAttribute('data-k'); $$('.n', stage).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); ruler(); }; });
    $$('.unit button', stage).forEach(function (b) {
      b.onclick = function () {
        A.unit = b.getAttribute('data-u');
        $$('.unit button', stage).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        var wr = $('.n[data-k^="weight"]', stage), F = FIELDS[wKey()];
        wr.setAttribute('data-k', wKey());
        $('[data-val]', wr).textContent = F.fmt(fieldVal(wKey()));
        $('small', wr).textContent = F.unit;
        if (numField.indexOf('weight') === 0) numField = wKey();
        ruler();
      };
    });
    ruler();
  };
  function ruler() {
    var k = numField, F = FIELDS[k], sc = $('#rsc'), tk = $('#rtk'), rl = $('#ruler');
    if (!sc) return;
    var w = sc.clientWidth || 360, n = Math.round((F.max - F.min) / F.step), half = w / 2, out = '';
    var every = Math.round(F.major / F.step);
    for (var i = 0; i <= n; i++) {
      var x = half + i * PX;
      if (i % every === 0) { var v = F.min + i * F.step; out += '<i class="mj" style="left:' + x + 'px"></i><span style="left:' + x + 'px">' + (F.step < 1 ? (v % 1 ? v.toFixed(1) : String(v)) : v) + '</span>'; }
      else out += '<i style="left:' + x + 'px"></i>';
    }
    tk.style.width = (n * PX + w) + 'px';
    tk.innerHTML = out;
    rl.setAttribute('aria-label', F.label + ' in ' + F.unit);
    rl.setAttribute('aria-valuemin', F.min); rl.setAttribute('aria-valuemax', F.max);
    var setFromVal = function () { sc.scrollLeft = Math.round((fieldVal(k) - F.min) / F.step) * PX; rl.setAttribute('aria-valuenow', fieldVal(k)); };
    setFromVal();
    var row = $('.n[data-k="' + k + '"] [data-val]', stage), snapT = null;
    var read = function () {
      var i = Math.max(0, Math.min(n, Math.round(sc.scrollLeft / PX)));
      var v = Math.round((F.min + i * F.step) * 10) / 10;
      if (v !== fieldVal(k)) { setFieldVal(k, v); row.textContent = F.fmt(fieldVal(k)); rl.setAttribute('aria-valuenow', v); }
      return i;
    };
    sc.onscroll = function () {
      read();
      clearTimeout(snapT);
      snapT = setTimeout(function () { var i = read(); if (Math.abs(sc.scrollLeft - i * PX) > 0.5) sc.scrollTo({ left: i * PX, behavior: REDUCE ? 'auto' : 'smooth' }); }, 140);
    };
    // A mouse drags the ruler; a wheel turns it.
    var drag = null;
    sc.onpointerdown = function (e) { if (e.pointerType !== 'mouse') return; drag = { x: e.clientX, l: sc.scrollLeft }; sc.setPointerCapture(e.pointerId); sc.style.cursor = 'grabbing'; };
    sc.onpointermove = function (e) { if (drag) sc.scrollLeft = drag.l - (e.clientX - drag.x); };
    sc.onpointerup = sc.onpointercancel = function () { drag = null; sc.style.cursor = ''; };
    sc.onwheel = function (e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); sc.scrollLeft += e.deltaY; } };
    rl.onkeydown = function (e) {
      var d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: every, PageDown: -every }[e.key];
      if (!d) return;
      e.preventDefault();
      sc.scrollLeft = Math.max(0, Math.min(n, Math.round(sc.scrollLeft / PX) + d)) * PX;
      read();
    };
  }

  /* ---------- gym days ---------- */
  var DAY_LETTERS = [['M', 1], ['T', 2], ['W', 3], ['T', 4], ['F', 5], ['S', 6], ['S', 0]];
  function weekDots() {
    var on = (DAYS && DAYS[A.training_days]) || [];
    $$('.weekdots span', stage).forEach(function (s) { s.classList.toggle('g', on.indexOf(+s.getAttribute('data-d')) > -1); });
  }
  R_SCREENS.days = function () {
    setFrame('q');
    var t = [2, 3, 4, 5, 6].map(function (n) { return '<button type="button" role="radio" aria-checked="' + (n === A.training_days) + '" data-n="' + n + '"><b>' + n + '</b></button>'; }).join('');
    var wd = DAY_LETTERS.map(function (d) { return '<span data-d="' + d[1] + '"><i></i>' + d[0] + '</span>'; }).join('');
    stage.innerHTML = qframe('Training', 'How many gym days a week?', '<div class="tiles r" role="radiogroup" aria-label="Gym days" style="--d:.16s">' + t + '</div><div class="weekdots r" aria-hidden="true" style="--d:.3s">' + wd + '</div>', 'cy');
    primary('Continue', function () { go('lifting'); });
    $$('.tiles button', stage).forEach(function (b) {
      b.onclick = function () { A.training_days = +b.getAttribute('data-n'); $$('.tiles button', stage).forEach(function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); weekDots(); };
    });
    weekDots();
    if (!DAYS) daysP.then(weekDots);
  };

  /* ---------- lifting ---------- */
  R_SCREENS.lifting = function () {
    setFrame('q');
    stage.innerHTML = qframe('Training', 'How long have you lifted?', choices('Lifting', [['new', 'New to it'], ['returning', 'Coming back', 'Trained before, had time off'], ['consistent', 'Most weeks', 'Training now'], ['advanced', 'Years', 'Steady training']], A.experience), 'cy');
    primary('Continue', function () { go('food'); }, !A.experience);
    wireChoices(function (v) { A.experience = v; goBtn.disabled = false; });
  };

  /* ---------- food ---------- */
  var ALLERGIES = [['Nuts', 'Nuts'], ['Dairy', 'Dairy'], ['Gluten/Wheat', 'Gluten'], ['Eggs', 'Eggs'], ['Shellfish', 'Shellfish'], ['Fish', 'Fish'], ['Soy', 'Soy'], ['Sesame', 'Sesame']];
  R_SCREENS.food = function () {
    setFrame('q');
    // The program and the mains list start building now (the program only needs the training answers).
    mainsFor();
    var chips = ALLERGIES.map(function (a) { return '<button type="button" aria-pressed="' + (A.allergies.indexOf(a[0]) > -1) + '" data-a="' + esc(a[0]) + '">' + esc(a[1]) + '</button>'; }).join('');
    stage.innerHTML = qframe('Food', 'What do you eat?', choices('Diet', [['any', 'Everything'], ['pescatarian', 'Pescatarian'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan']], A.diet) +
      '<div class="lbl r" style="--d:.42s" id="alg">Allergies</div><div class="chips r" role="group" aria-labelledby="alg" style="--d:.46s">' + chips + '</div>', 'gr', 'food');
    primary('Continue', function () { go('picks'); });
    wireChoices(function (v) { A.diet = v; });
    $$('.chips button', stage).forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-a'), i = A.allergies.indexOf(a);
        if (i > -1) A.allergies.splice(i, 1); else A.allergies.push(a);
        b.setAttribute('aria-pressed', i > -1 ? 'false' : 'true');
      };
    });
  };

  /* ---------- pick your mains ---------- */
  function mainsFor() {
    var key = JSON.stringify(engineAnswers(false));
    if (MAINS && mainsKey === key) return MAINS;
    mainsKey = key;
    MAINS = Promise.all([call('quickMains', engineAnswers(false), []), loadIndex()]).then(function (r) { return r[0]; });
    MAINS.catch(function () { if (mainsKey === key) { MAINS = null; mainsKey = ''; } });
    return MAINS;
  }
  R_SCREENS.picks = function () {
    setFrame('picks');
    var t = token;
    var ph = '';
    for (var i = 0; i < 8; i++) ph += '<div class="pk ph"><div class="im"></div><b>&nbsp;</b></div>';
    stage.innerHTML = '<div class="qbody gr picks"><div class="ov r" id="pov">Food</div><h1 class="qh r" style="--d:.08s;min-height:0">Pick your mains</h1><div class="pgrid" id="grid" role="group" aria-label="Mains">' + ph + '</div></div>';
    footTop.innerHTML = '<button type="button" class="pick4me" id="p4m" disabled>Pick for me</button>';
    primary('Build my plan', function () { if (A.picks.length) build(); }, true);
    mainsFor().then(function (m) {
      if (t !== token) return;
      // Every main the app lists, in its macro-fit order; one that has an allergen says so, as the app does.
      var list = m.items;
      var ids = list.map(function (x) { return x.id; });
      A.picks = A.picks.filter(function (id) { return ids.indexOf(id) > -1; });
      $('#pov').textContent = 'Food · We recommend ' + m.target;
      var g = $('#grid');
      g.innerHTML = list.map(function (x, i) {
        var stem = stemOf(x.id);
        return '<button type="button" class="pk' + (i < 12 ? ' r' : '') + '" role="checkbox" aria-checked="' + (A.picks.indexOf(x.id) > -1) + '" data-id="' + esc(x.id) + '" style="--d:' + (0.12 + Math.min(i, 7) * 0.05).toFixed(2) + 's"><div class="im">' + img(stem ? thumb(stem) : null, '', i > 7) + '<span class="tick">' + CHECK + '</span></div><b>' + esc(x.name) + '</b>' + (x.flag ? '<small class="fl">' + esc(x.flag) + '</small>' : '') + '</button>';
      }).join('');
      var sync = function () {
        $$('.pk', g).forEach(function (b) { b.setAttribute('aria-checked', A.picks.indexOf(b.getAttribute('data-id')) > -1 ? 'true' : 'false'); });
        goBtn.disabled = !A.picks.length;
      };
      $$('.pk', g).forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-id'), i = A.picks.indexOf(id);
          if (i > -1) A.picks.splice(i, 1); else if (A.picks.length < 12) A.picks.push(id);
          sync();
        };
      });
      var p4m = $('#p4m');
      p4m.disabled = false;
      p4m.onclick = function () {
        p4m.disabled = true;
        call('quickMains', engineAnswers(false), A.picks.slice()).then(function (r) {
          if (t !== token) return;
          A.picks = r.chosen.filter(function (id) { return ids.indexOf(id) > -1; });
          sync();
          p4m.disabled = false;
          try { var first = $('.pk[aria-checked="true"]', g); if (first && first.scrollIntoView && g.scrollTop > first.offsetTop) g.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {}
        }, function () { p4m.disabled = false; });
      };
      sync();
    }, function (e) {
      if (t !== token) return;
      $('#grid').innerHTML = '<p class="rsub" style="grid-column:1/-1">' + esc(e.message) + ' <button type="button" id="rt" style="text-decoration:underline;font-weight:700">Try again</button></p>';
      $('#rt').onclick = function () { show('picks'); };
    });
  };

  /* ---------- build ---------- */
  var built = null, builtKey = '';
  function buildPlan() {
    var key = JSON.stringify(engineAnswers(true));
    if (built && builtKey === key) return built;
    builtKey = key;
    built = Promise.all([call('quickBuild', engineAnswers(true)), loadIndex()]).then(function (r) { return r[0]; });
    built.catch(function () { if (builtKey === key) { built = null; builtKey = ''; } });
    return built;
  }
  function build() {
    try { history.pushState({ t: 1 }, ''); } catch (e) {}
    stack.push('picks');
    show('build');
  }
  function countUp(el, to, fmt) {
    if (REDUCE || HOLD) { el.textContent = fmt(to); return; }
    var t0 = null, dur = 900;
    var step = function (t) { if (!t0) t0 = t; var k = Math.min(1, (t - t0) / dur); k = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * k); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function buildLines(P) {
    var M = P.meals, T = P.training, c = M.counts;
    var days = [];
    M.cooks.forEach(function (x) { if (days.indexOf(x.day) < 0) days.push(x.day); });
    var pots = M.cooks.length;
    return [
      ['Placing ' + c.meals + ' meals across ' + c.days + ' days', '<span data-cu="' + c.meals + '">0</span> / ' + c.meals],
      ['Hitting ' + n0(M.kcal) + ' kcal a day', '<span data-cu="' + M.avgKcal + '">0</span> avg'],
      ['Balancing protein', '<span data-cu="' + M.avgProtein + '">0</span> / ' + M.protein + ' g'],
      ['Planning your cook', pots ? pots + (pots === 1 ? ' pot' : ' pots') + ' · ' + days.join(', ') : 'No cook'],
      ['Building your training', esc(T.name) + ' · ' + T.weeks + ' wk'],
    ];
  }
  R_SCREENS.build = function () {
    setFrame('build');
    var t = token;
    var picked = A.picks.slice(0, 4);
    var off = [['-60px', '-120px'], ['40px', '160px'], ['-30px', '200px'], ['80px', '-140px']];
    var pl = picked.map(function (id, i) {
      var stem = stemOf(id);
      return '<div class="pl" style="--fx:' + off[i][0] + ';--fy:' + off[i][1] + ';z-index:' + (4 - i) + ';transition-delay:' + (i * 0.12) + 's">' + img(stem ? thumb(stem) : null) + '</div>';
    }).join('');
    stage.innerHTML = '<div class="bld" id="bld" role="status" aria-live="polite"><div class="plates">' + pl + '</div><div class="chk" id="chk"></div><div class="done" id="done"></div></div>';
    var bld = $('#bld');
    requestAnimationFrame(function () { requestAnimationFrame(function () { bld.classList.add('go'); }); });
    var t0 = Date.now();
    buildPlan().then(function (P) {
      if (t !== token) return;
      R = P;
      var wait = HOLD ? 0 : Math.max(0, 1500 - (Date.now() - t0));
      setTimeout(function () {
        if (t !== token) return;
        var chk = $('#chk');
        chk.innerHTML = buildLines(P).map(function (l) { return '<div class="ln"><span><span class="ok"></span>' + esc(l[0]) + '</span><b>' + l[1] + '</b></div>'; }).join('');
        var lines = $$('.ln', chk), gap = HOLD || REDUCE ? 0 : 420;
        lines.forEach(function (ln, i) {
          setTimeout(function () {
            if (t !== token) return;
            ln.classList.add('on');
            $$('[data-cu]', ln).forEach(function (el) { countUp(el, +el.getAttribute('data-cu'), n0); });
          }, i * gap);
        });
        setTimeout(function () {
          if (t !== token) return;
          var d = $('#done');
          d.innerHTML = esc(String(P.meals.headline || '').replace(/\.\s*$/, '')) + '<i></i>';
          d.classList.add('on');
          if (HOLD) return; // ?demo: stays on the finished build for the screenshot
          setTimeout(function () { if (t === token) { try { history.replaceState({ t: 1 }, ''); } catch (e) {} show('meals'); } }, REDUCE ? 600 : 1500);
        }, lines.length * gap + (gap ? 500 : 0));
      }, wait);
    }, function (e) {
      if (t !== token) return;
      bld.insertAdjacentHTML('beforeend', '<div class="err" role="alert">That didn’t build. ' + esc(e.message) + ' Nothing was sent anywhere.<br><button type="button" id="again">Try again</button></div>');
      $('#again').onclick = function () { show('build'); };
    });
  };

  /* ---------- result ---------- */
  var resTab = 'meals', dayAt = 0, sessAt = 0;
  function mealRow(x) {
    var stem = stemOf(x.slug, x.photo);
    return '<div class="ml"><span class="tm">' + esc(x.time) + '</span>' + img(stem ? thumb(stem) : null, '', true) + '<span class="nm"><b>' + esc(x.name) + '</b><small>' + (x.tag ? esc(x.tag) : '&nbsp;') + '</small></span><span class="mc">' + n0(x.kcal) + ' kcal<br><span>' + x.protein + ' g</span></span></div>';
  }
  function exRow(x) {
    var meta = [x.rir, x.rest ? 'rest ' + x.rest : null].filter(Boolean).join(' · ');
    return '<div class="ex">' + img(exSrc(x.name), '', true) + '<span class="nm"><b>' + esc(x.name) + '</b><small>' + esc(meta || ' ') + '</small></span><span class="st">' + x.sets + ' × ' + esc(x.reps) + '</span></div>';
  }
  function cookLines(M) {
    var out = [];
    M.cooks.forEach(function (c, i) {
      var sub = [c.method, c.tubs + ' tubs'];
      // Hands-on time is the cook day's: said once, on its last pot.
      var lastOfDay = !M.cooks[i + 1] || M.cooks[i + 1].date !== c.date;
      if (lastOfDay) {
        var first = M.cooks.filter(function (x) { return x.date === c.date; })[0];
        if (first && first.handsOn != null) sub.push(first.handsOn + ' min hands-on' + (first.potsInCook === 2 ? ' for both' : first.potsInCook > 2 ? ' for all ' + first.potsInCook : ''));
      }
      var stem = stemOf(c.slug);
      out.push('<div class="cook">' + img(stem ? thumb(stem) : null) + '<span><b>' + esc(c.name) + '</b><small>' + esc(sub.join(' · ')) + '</small></span></div>');
    });
    return out.join('');
  }
  function ansLine() {
    return (A.sex === 'female' ? 'Female' : 'Male') + ' · ' + A.age + ' · ' + A.height_cm + ' cm · ' + weightText() + ' · ' + GOAL_WORD[A.goal] + ' · ' + A.training_days + ' days';
  }
  R_SCREENS.meals = function () {
    setFrame('res');
    if (!R) { show('picks'); return; }
    var M = R.meals, T = R.training;
    var firstCook = M.cooks[0];
    var heroStem = firstCook ? stemOf(firstCook.slug) : null;
    var cookDay = firstCook ? firstCook.day : null;
    var maxRows = Math.max.apply(null, M.days.map(function (d) { return d.meals.length; }));
    var maxEx = Math.max.apply(null, T.sessions.map(function (s) { return s.exercises.length; }));
    dayAt = Math.min(dayAt, M.days.length - 1);
    sessAt = Math.min(sessAt, T.sessions.length - 1);
    var dayPills = M.days.map(function (d, i) { return '<button type="button" role="tab" aria-selected="' + (i === dayAt) + '" data-i="' + i + '">' + esc(d.name) + '<b>' + n0(d.kcal) + '</b></button>'; }).join('');
    var grid = M.days.map(function (d) {
      var mains = d.meals.filter(function (x) { return !/Top-up/.test(x.tag); }).slice(0, 4);
      return '<div class="wd"><span class="dn">' + esc(d.name) + '</span>' + mains.map(function (x) { var s = stemOf(x.slug, x.photo); return img(s ? thumb(s) : null, '', true); }).join('') + '<span class="k">' + n0(d.kcal) + ' kcal</span><span class="p">' + d.protein + ' g protein</span></div>';
    }).join('');
    var weeks = '';
    for (var w = 1; w <= T.weeks; w++) weeks += '<i class="' + (w === 1 ? 'now' : T.deloads.indexOf(w) > -1 ? 'dl' : '') + '"></i>';
    var sess = T.sessions.map(function (s, i) { return '<button type="button" role="tab" aria-selected="' + (i === sessAt) + '" data-i="' + i + '"><b>' + esc(s.name) + '</b><small>' + (s.minutes != null ? s.minutes + ' MIN' : '&nbsp;') + '</small></button>'; }).join('');
    stage.innerHTML =
      '<div class="seg2" role="tablist" aria-label="Your plan"><button type="button" role="tab" class="g" data-t="meals" aria-selected="' + (resTab === 'meals') + '">' + BOWL + 'Meals</button><button type="button" role="tab" class="c" data-t="train" aria-selected="' + (resTab === 'train') + '">' + DUMB + 'Training</button></div>' +
      '<div class="res">' +
        '<section class="pane meals' + (resTab === 'meals' ? '' : ' off') + '" aria-label="Meals">' +
          '<div class="hero"><div class="glow"></div>' + img(heroStem ? full(heroStem) : null) + '</div>' +
          '<div class="rpad">' +
            '<div class="ov r" style="--d:.1s">Your week' + (cookDay ? ' · ' + esc(cookDay) + ' cook' : '') + '</div>' +
            '<h1 class="rh r" style="--d:.18s">' + dotted(M.headline) + '</h1>' +
            '<div class="rsub r" style="--d:.24s">' + n0(M.kcal) + ' kcal · ' + M.protein + ' g protein a day</div>' +
            '<div class="ans r" style="--d:.28s">' + esc(ansLine()) + '</div>' +
            '<div class="cooks r" style="--d:.34s">' + cookLines(M) + '</div>' +
            '<div class="days r" role="tablist" aria-label="Days" style="--d:.42s">' + dayPills + '</div>' +
            '<div class="spine r" id="spine" style="--d:.48s;min-height:' + (maxRows * 50) + 'px"></div>' +
            '<div class="wgrid r" style="--d:.4s">' + grid + '</div>' +
          '</div>' +
        '</section>' +
        '<section class="pane train' + (resTab === 'train' ? '' : ' off') + '" aria-label="Training">' +
          '<div class="hero" style="--gl:rgba(34,211,238,.22)"><div class="glow"></div><span id="exhero"></span></div>' +
          '<div class="rpad" style="margin-top:-30px">' +
            '<div class="ov">Week 1 of ' + T.weeks + ' · ' + esc(T.name) + '</div>' +
            '<h2 class="rh" id="sname"></h2>' +
            '<div class="rsub" id="ssub"></div>' +
            '<div class="sess" role="tablist" aria-label="Sessions">' + sess + '</div>' +
            '<div class="wks" aria-hidden="true">' + weeks + '</div>' +
            '<div class="wkl"><span>Week 1</span>' + (T.deloads.length ? '<span class="a">Deload · wk ' + T.deloads.join(', ') + '</span>' : '') + '<span>Week ' + T.weeks + '</span></div>' +
            '<div class="spine" id="exs" style="margin-top:12px;min-height:' + (maxEx * 56) + 'px"></div>' +
          '</div>' +
        '</section>' +
      '</div>' +
      '<div class="stick"><button type="button" class="btn" id="getit">Get it in the app<span class="ar">' + ARROW + '</span></button></div>';
    var drawDay = function () { $('#spine').innerHTML = M.days[dayAt].meals.map(mealRow).join(''); };
    var drawSess = function () {
      var s = T.sessions[sessAt];
      $('#sname').textContent = s.name;
      $('#ssub').textContent = s.exercises.length + ' exercises' + (s.minutes != null ? ' · ' + s.minutes + ' min' : '');
      $('#exs').innerHTML = s.exercises.map(exRow).join('');
      var src = s.exercises.length ? exSrc(s.exercises[0].name) : null;
      $('#exhero').innerHTML = img(src);
    };
    drawDay(); drawSess();
    $$('.days button', stage).forEach(function (b) { b.onclick = function () { dayAt = +b.getAttribute('data-i'); $$('.days button', stage).forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); drawDay(); }; });
    $$('.sess button', stage).forEach(function (b) { b.onclick = function () { sessAt = +b.getAttribute('data-i'); $$('.sess button', stage).forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); drawSess(); }; });
    $$('.seg2 button', stage).forEach(function (b) {
      b.onclick = function () {
        resTab = b.getAttribute('data-t');
        $$('.seg2 button', stage).forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
        $('.pane.meals').classList.toggle('off', resTab !== 'meals');
        $('.pane.train').classList.toggle('off', resTab !== 'train');
        window.scrollTo(0, 0);
        if (resTab === 'train') trackScreen('training');
      };
    });
    $('#getit').onclick = function () { go('keep'); };
  };

  /* ---------- hand-off: the plan pass ---------- */
  function readPass() {
    try {
      var p = JSON.parse(localStorage.getItem(PASS_KEY) || 'null');
      if (p && p.id && /^[A-Za-z0-9]{8}$/.test(p.id) && Date.parse(p.expiresAt) > Date.now()) return p;
    } catch (e) {}
    return null;
  }
  function forgetPass() { try { localStorage.removeItem(PASS_KEY); } catch (e) {} }
  /** What the hand-off shows and the pass's summary, from the plan on this page. */
  function passCard() {
    var M = R.meals, T = R.training;
    var dates = M.days;
    var firstMeals = [];
    dates.forEach(function (d) { d.meals.forEach(function (x) { if (x.name && firstMeals.indexOf(x.name) < 0 && firstMeals.length < 4) firstMeals.push(x.name); }); });
    var photos = [];
    var c0 = M.cooks[0], c1 = M.cooks[1];
    var s0 = c0 && stemOf(c0.slug), s1 = c1 && stemOf(c1.slug);
    var ex = T.sessions[0] && T.sessions[0].exercises[0];
    photos = [s0 ? thumb(s0) : null, ex ? exSrc(ex.name) : null, s1 ? thumb(s1) : null];
    return {
      goalKg: R.about.goalWeightKg, goalBf: R.about.goalBodyFatPct, days: T.days, weekMin: T.weekMinutes, programName: T.fullName,
      kcal: M.kcal, protein: M.protein, mealDays: M.days.length, firstMeals: firstMeals, training: true, meals: true,
      chips: [GOAL_LABEL[A.goal], A.age + ' · ' + A.height_cm + ' cm · ' + weightText(), A.training_days + ' gym days', DIET_LABEL[A.diet], M.picked.length + (M.picked.length === 1 ? ' main' : ' mains')],
      photos: photos,
    };
  }
  /** gzip+b64 like the app's shareService when the browser can, else plain JSON (the API takes both). */
  function shareBody(json) {
    if (typeof CompressionStream === 'undefined') return Promise.resolve(json);
    try {
      var stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
      return new Response(stream).arrayBuffer().then(function (buf) {
        var bytes = new Uint8Array(buf), bin = '';
        for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return JSON.stringify({ enc: 'gzip+b64', payload: btoa(bin) });
      }, function () { return json; });
    } catch (e) { return Promise.resolve(json); }
  }
  var passId = null;
  /** Saves the plan's answers to the share API (once), and remembers the link in this browser. */
  function uploadPass() {
    var held = readPass();
    if (passId && held && held.id === passId) return Promise.resolve(held);
    if (!R || !R.storage || !R.storage['@goals_profile']) return Promise.reject(new Error('Build your plan first.'));
    var c = passCard();
    var data = {
      kind: 'jsonfit_plan', v: 1, createdAt: new Date().toISOString(), source: 'json.fit/try',
      summary: { goalWeightKg: c.goalKg, goalBodyFatPct: c.goalBf, trainingDays: c.days, weekMinutes: c.weekMin, programName: c.programName, calories: c.kcal, protein: c.protein, mealDays: c.mealDays, firstMeals: c.firstMeals },
      storage: R.storage,
    };
    return shareBody(JSON.stringify(data)).then(function (body) {
      return fetch(SHARE_API + '/shares', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body });
    }).then(function (r) {
      if (!r.ok) throw new Error(r.status === 413 ? 'This plan is too big to send.' : 'Could not save your plan. Check your connection and try again.');
      return r.json();
    }, function () { throw new Error('Could not save your plan. Check your connection and try again.'); }).then(function (j) {
      if (!j || !/^[A-Za-z0-9]{8}$/.test(j.shareId || '')) throw new Error('Could not save your plan. Try again.');
      // The API answers expiresAt in epoch seconds (DynamoDB TTL); kept here as an ISO date.
      var exp = typeof j.expiresAt === 'number' ? new Date(j.expiresAt < 1e12 ? j.expiresAt * 1000 : j.expiresAt) : new Date(j.expiresAt || NaN);
      if (isNaN(exp.getTime())) exp = new Date(Date.now() + 7 * 864e5);
      var h = { id: j.shareId, expiresAt: exp.toISOString(), card: c };
      try { localStorage.setItem(PASS_KEY, JSON.stringify(h)); } catch (e) {}
      passId = h.id;
      try { if (window.track) window.track('plan_pass_saved', { training: c.training, meals: c.meals, phone: ON_PHONE }); } catch (e) {}
      return h;
    });
  }
  // Plan-pass links stay on json.fit, where the app's universal links (applinks) live.
  function linkFor(id) { return 'https://json.fit/p/' + id; }
  function qrSvg(text) {
    var m = window.JsonFitQR(text), n = m.length, q = 2, out = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) out += '<rect x="' + (x + q) + '" y="' + (y + q) + '" width="1.02" height="1.02"/>';
    return '<svg viewBox="0 0 ' + (n + 2 * q) + ' ' + (n + 2 * q) + '" shape-rendering="crispEdges" fill="#0a0a0b" role="img" aria-label="QR code for your plan">' + out + '</svg>';
  }
  function needQr() {
    if (window.JsonFitQR) return Promise.resolve();
    return new Promise(function (res, rej) {
      var sc = document.createElement('script'); sc.src = 'qr.min.js?v=1'; sc.onload = function () { res(); }; sc.onerror = function () { rej(new Error('Could not load the code.')); };
      document.head.appendChild(sc);
    });
  }
  /** The app's custom scheme opens it from Safari (a json.fit link would stay in the browser); else the share page. */
  function openInApp(id) {
    var gone = false;
    var hide = function () { if (document.hidden) gone = true; };
    document.addEventListener('visibilitychange', hide);
    location.href = 'json-app://p/' + id;
    setTimeout(function () {
      document.removeEventListener('visibilitychange', hide);
      if (!gone && !document.hidden) location.href = '/p/' + id;
    }, 1800);
  }
  function stores() {
    var android = IS_ANDROID;
    return '<a class="store' + (android ? ' alt' : '') + '" href="' + APP_STORE + '" data-loc="try_pass" target="_blank" rel="noopener">' + APPLE + 'App Store</a>' +
      '<a class="store' + (android ? '' : ' alt') + '" href="' + PLAY + '" data-loc="try_pass" target="_blank" rel="noopener">' + PLAYI + 'Google Play</a>';
  }
  function handScreen(card, headline, held) {
    setFrame('hand');
    qtop.hidden = false; segs.hidden = true;
    var ph = (card && card.photos) || [];
    var carry = ph.some(Boolean) ? '<div class="carry" aria-hidden="true">' +
      (ph[0] ? '<div class="c r" style="left:14px;--d:.08s"><img src="' + esc(ph[0]) + '" alt=""></div>' : '') +
      (ph[1] ? '<div class="c e r" style="left:90px;--d:.16s"><img src="' + esc(ph[1]) + '" alt=""></div>' : '') +
      (ph[2] ? '<div class="c r" style="left:166px;--d:.24s"><img src="' + esc(ph[2]) + '" alt=""></div>' : '') + '</div>' : '';
    var chips = card && card.chips ? '<div class="rcpt r" style="--d:.44s">' + card.chips.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' : '';
    stage.innerHTML = '<div class="hand"><div class="left">' + carry +
      '<div class="ov r" style="--d:.3s">Your plan · saved for 7 days</div>' +
      '<h1 class="rh r" style="--d:.36s">' + esc(headline) + '<span class="dot">.</span></h1>' + chips +
      '<div class="steps r" style="--d:.5s"><div class="step"><i>1</i>Get Coast</div><div class="stores">' + stores() + '</div><div class="step"><i>2</i>Come back and tap below</div></div>' +
      '<div class="perr" id="perr" role="alert"></div>' +
      (held ? '<button type="button" class="again" id="again">Start a new plan</button>' : '') +
      '</div>' +
      '<div class="qrbox r" style="--d:.3s"><div class="qr" id="qr"></div><div class="ov">Scan with your phone</div><div class="stores">' + stores() + '</div></div></div>';
    var err = function (e) { $('#perr').textContent = e.message; };
    var again = $('#again');
    if (again) again.onclick = function () { forgetPass(); passId = null; heldPass = null; stack = []; show(SKIP_INTRO ? 'goal' : 'start'); };
    var wide = window.innerWidth >= 900;
    if (!wide) {
      primary('Open my plan in Coast', function () {
        goBtn.disabled = true;
        var p = held ? Promise.resolve(held) : uploadPass();
        p.then(function (h) { goBtn.disabled = false; openInApp(h.id); }, function (e) { goBtn.disabled = false; err(e); });
      });
    } else {
      // On a computer the code makes itself (bots and test browsers ask for it with a tap).
      var paint = function (h) {
        needQr().then(function () { $('#qr').innerHTML = '<a href="' + linkFor(h.id) + '" target="_blank" rel="noopener" aria-label="Your plan link">' + qrSvg(linkFor(h.id)) + '</a>'; }, err);
      };
      if (held) paint(held);
      else if (navigator.webdriver) {
        $('#qr').innerHTML = '<button type="button" class="show" id="pshow">Show my code</button>';
        $('#pshow').onclick = function () { this.disabled = true; uploadPass().then(paint, function (e) { $('#pshow').disabled = false; err(e); }); };
      } else uploadPass().then(paint, err);
    }
  }
  R_SCREENS.keep = function () {
    if (!R) { show('picks'); return; }
    var held = readPass();
    handScreen(passCard(), 'Your plan is ready', held && held.id === passId ? held : null);
  };
  R_SCREENS.back = function () {
    var held = heldPass || readPass();
    if (!held) { show(SKIP_INTRO ? 'goal' : 'start'); return; }
    passId = held.id;
    handScreen(held.card || {}, 'Your plan is still here', held);
    qtop.hidden = true;
  };

  /* ================= boot ================= */
  var params = new URLSearchParams(location.search);
  var demo = params.get('demo');
  var want = params.get('step') || '';
  if (want === 'training') { want = 'meals'; resTab = 'train'; }
  var HOLD = !!demo && want === 'build';
  buildWall();
  startWorker();
  var daysP = call('quickDays').then(function (d) { DAYS = d; }, function () {});
  loadIndex().catch(function () {});
  try { history.replaceState({ t: 0 }, ''); } catch (e) {}
  if (demo && SCREENS.indexOf(want) > -1) {
    // The sample visitor in the mockup: male, 31, 180 cm, 84 kg, lose fat, 4 days, lifts most weeks, eats everything, 4 mains.
    A = { goal: 'lose_fat', sex: 'male', age: 31, height_cm: 180, weight_kg: 84, unit: 'kg', training_days: 4, experience: 'consistent', diet: 'any', allergies: demo === '2' ? ['Dairy'] : [], picks: [] };
    if (demo === '2') { A.sex = 'female'; A.age = 34; A.height_cm = 165; A.weight_kg = 62; A.training_days = 3; A.experience = 'new'; }
    touchedNums = true;
    var order = SCREENS.slice(0, SCREENS.indexOf(want));
    var needPicks = SCREENS.indexOf(want) >= SCREENS.indexOf('picks') && want !== 'back';
    var ready = needPicks ? mainsFor().then(function (m) { A.picks = m.chosen.slice(); }) : Promise.resolve();
    if (SCREENS.indexOf(want) > SCREENS.indexOf('build') && want !== 'back') ready = ready.then(function () { return buildPlan().then(function (P) { R = P; }); });
    ready.then(function () {
      stack = order.filter(function (s) { return s !== 'build' && s !== 'back' && (s !== 'start' || !SKIP_INTRO); });
      show(want);
    }, function (e) { stage.innerHTML = '<p style="padding:80px 24px">' + esc(e.message) + '</p>'; });
  } else if (!want && (heldPass = readPass())) {
    show('back');
  } else if (SKIP_INTRO) {
    // From a "Build my plan" button on a phone: straight to the first question; Back goes back to the page they came from.
    show('goal');
  } else {
    show('start');
  }
  // Drop the #start so a reload, or a copied link, shows the entry as usual.
  if (location.hash) { try { history.replaceState({ t: 0 }, '', location.pathname + location.search); } catch (e) {} }
})();
