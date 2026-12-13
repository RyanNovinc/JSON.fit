// The old /try/ page's port of utils/volumeChoice (try.js until 13 Dec 2026, when the page stopped
// asking about volume). Kept for parity-training.mjs, which builds its saved answers with it and
// checks it against the app's own functions.
/* volume-kit:start */
  function volumeKit(V) {
    var MINUS = '−';
    function fill(s, m) { return String(s).replace(/\{(\w+)\}/g, function (x, k) { return m[k] != null ? String(m[k]) : x; }); }
    function growthPercent(sets) { if (typeof sets !== 'number' || !isFinite(sets) || sets <= 0) return 0; return Math.round(Math.sqrt(sets / V.top) * 100); }
    function sanitiseCustomSets(x) {
      var n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x;
      if (typeof n !== 'number' || !isFinite(n)) return null;
      return Math.min(V.max, Math.max(V.min, Math.round(n)));
    }
    function isTier(v) { return typeof v === 'string' && V.tierValues.indexOf(v) > -1; }
    function sanitiseVolume(v, c) {
      if (isTier(v)) return { volumePreference: v };
      if (v === V.custom) { var n = sanitiseCustomSets(c); return n != null ? { volumePreference: V.custom, customWeeklySets: n } : null; }
      return null;
    }
    function tierForSets(n) { for (var i = 0; i < V.tierValues.length; i++) if (V.tierSets[V.tierValues[i]] === n) return V.tierValues[i]; return null; }
    function volumeSteps(customSets) {
      var out = V.tierValues.map(function (t) { return { key: t, value: t, name: V.tierCopy[t].name, what: V.tierCopy[t].what, sets: V.tierSets[t] }; });
      var n = sanitiseCustomSets(customSets);
      if (n != null && !tierForSets(n)) {
        var at = -1;
        for (var i = 0; i < out.length; i++) if (out[i].sets > n) { at = i; break; }
        out.splice(at < 0 ? out.length : at, 0, { key: V.custom, value: V.custom, customWeeklySets: n, name: V.copy.customName, what: fill(V.copy.customWhat, { n: n }), sets: n });
      }
      return out;
    }
    function volumeLabel(v, c) {
      if (isTier(v)) return V.tierCopy[v].name;
      if (v === V.custom) { var n = sanitiseCustomSets(c); return n != null ? V.copy.customName + ' · ' + n + ' sets' : V.copy.customName; }
      return null;
    }
    function volumeShortLabel(v, c) {
      if (v === V.custom) { var n = sanitiseCustomSets(c); return n != null ? n + ' sets' : V.copy.customName; }
      return volumeLabel(v);
    }
    function volumeOverride(v, c) {
      if (v !== V.custom) return { volumePreference: v };
      var o = { volumePreference: v }, n = sanitiseCustomSets(c);
      if (n != null) o.customWeeklySets = n;
      return o;
    }
    function lowerVolume(v, c) {
      if (v === V.custom) {
        var n = sanitiseCustomSets(c);
        if (n == null) return null;
        var below = V.tierValues.filter(function (t) { return V.tierSets[t] < n; });
        return below.length ? below[below.length - 1] : null;
      }
      var cur = !v || v === 'not_sure' ? '12-16' : v;
      return cur === '16-20' ? '12-16' : cur === '12-16' ? '8-12' : cur === '8-12' ? '4-8' : null;
    }
    function halfHoursLabel(minutes) { var h = Math.round(Math.abs(minutes) / 30) / 2, whole = Math.floor(h); return whole + (h - whole ? '½' : '') + ' h'; }
    function weekTimeDelta(minutes) {
      var a = Math.abs(minutes);
      if (a < 5) return 'same time';
      var sign = minutes < 0 ? MINUS : '+';
      return a < 55 ? sign + Math.round(a / 5) * 5 + ' min' : sign + halfHoursLabel(a);
    }
    function growthDelta(from, to) { var d = growthPercent(to) - growthPercent(from); return (d < 0 ? MINUS : '+') + Math.abs(d) + '%'; }
    return {
      fill: fill, growthPercent: growthPercent, sanitiseCustomSets: sanitiseCustomSets, sanitiseVolume: sanitiseVolume, tierForSets: tierForSets,
      volumeSteps: volumeSteps, volumeLabel: volumeLabel, volumeShortLabel: volumeShortLabel, volumeOverride: volumeOverride, lowerVolume: lowerVolume,
      halfHoursLabel: halfHoursLabel, weekTimeDelta: weekTimeDelta, growthDelta: growthDelta,
    };
  }
  /* volume-kit:end */
