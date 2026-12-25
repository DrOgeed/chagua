// Works out what someone wants from which option they tap and how long it takes.
//
// Model: a choice between i and j is a drift-diffusion race. Evidence builds at
// speed u[i]-u[j] until it reaches a boundary, so a big difference in liking
// gives a fast tap and a near tie gives a slow one. Beliefs about the person
// are a cloud of particles, each a full guess (liking of every option, caution,
// tapping time), reweighted after every tap.
const Engine = (() => {
  // log density of the first passage time of a driftless race, by tau = t/a^2
  const LO = Math.log(.004), HI = Math.log(12), M = 600, table = new Float64Array(M + 1);
  for (let i = 0; i <= M; i++) {
    const t = Math.exp(LO + (HI - LO) * i / M);
    let s = 0;
    if (t < .3) for (let k = -4; k <= 4; k++) s += (.5 + 2 * k) * Math.exp(-((.5 + 2 * k) ** 2) / (2 * t)) / Math.sqrt(2 * Math.PI * t ** 3);
    else for (let k = 1; k < 30; k++) s += Math.PI * k * Math.exp(-(k * k * Math.PI ** 2 * t) / 2) * Math.sin(k * Math.PI / 2);
    table[i] = Math.log(Math.max(s, 1e-300));
  }
  const logG = (t) => { const x = (Math.log(t) - LO) / (HI - LO) * M; if (x <= 0) return -80; if (x >= M) return table[M] - (t - 12) * Math.PI ** 2 / 2; const i = x | 0; return table[i] + (table[i + 1] - table[i]) * (x - i); };
  const LAPSE = .06, SPAN = 8;

  // v: advantage of the option that was tapped. rt in seconds, or null to use the choice alone.
  function loglik(v, a, t0, rt) {
    if (rt === null) return Math.log((1 - LAPSE) / (1 + Math.exp(-v * a)) + LAPSE / 2);
    const t = rt - t0;
    const f = t > .001 ? Math.exp(v * a / 2 - v * v * t / 2 - 2 * Math.log(a) + logG(t / (a * a))) : 0;
    return Math.log((1 - LAPSE) * f + LAPSE / 2 / SPAN);
  }

  function make(n, { random = Math.random, count = 1500, prior, useTime = true, slow = 4, trust = .7 } = {}) {
    const P = prior || { a: [Math.log(2.3), .3], t0: [Math.log(.65), .35], s: [Math.log(.6), .55] };
    const D = n + 3; // options, then log a, log t0, log scale
    const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    let X = Array.from({ length: count }, () => { const x = new Float64Array(D); for (let i = 0; i < n; i++) x[i] = gauss(); [P.a, P.t0, P.s].forEach(([m, sd], k) => x[n + k] = m + sd * gauss()); return x; });
    let W = new Float64Array(count).fill(1 / count);
    const past = [];
    const one = (x, d) => { const s = Math.exp(x[n + 2]), v = s * (x[d.win] - x[d.lose]), a = Math.exp(x[n]), c = trust < 1 || d.rt === null ? loglik(v, a, 0, null) : 0; if (d.rt === null) return c; const f = loglik(v, a, Math.exp(x[n + 1]), d.rt); return trust < 1 ? c + trust * (f - c) : f; };
    const prior0 = (x) => { let l = 0; for (let i = 0; i < n; i++) l -= x[i] * x[i] / 2; [P.a, P.t0, P.s].forEach(([m, sd], k) => l -= ((x[n + k] - m) / sd) ** 2 / 2); return l; };
    const post = (x) => { let l = prior0(x); for (const d of past) l += one(x, d); return l; };

    function refresh() {
      let c = 0, j = 0; const u = random() / count, Y = [], cum = W.reduce((o, w) => (o.push((c += w)), o), []);
      for (let i = 0; i < count; i++) { while (j < count - 1 && cum[j] < u + i / count) j++; Y.push(X[j].slice()); }
      X = Y; W.fill(1 / count);
      // Shake the copies apart with moves that respect everything seen so far.
      const was = X.map(post);
      for (let round = 0; round < 3; round++) {
        const sd = new Float64Array(D);
        for (let k = 0; k < D; k++) { let m = 0, q = 0; for (const x of X) { m += x[k]; q += x[k] * x[k]; } m /= count; sd[k] = Math.sqrt(Math.max(q / count - m * m, 1e-6)); }
        for (let i = 0; i < count; i++) {
          const x = X[i], y = x.slice(), step = round === 1 ? .25 : .6;
          for (let k = 0; k < D; k++) if (random() < .6) y[k] += step * sd[k] * gauss();
          const q = post(y); if (Math.log(random()) < q - was[i]) { X[i] = y; was[i] = q; }
        }
      }
    }
    function tap(win, lose, seconds) {
      // Past a few seconds people were reading or distracted: trust only the choice.
      const d = { win, lose, rt: useTime && seconds !== null && seconds < slow ? Math.max(seconds, .15) : null, seconds };
      past.push(d);
      let top = -Infinity; const L = X.map((x, i) => { const l = Math.log(W[i] || 1e-300) + one(x, d); if (l > top) top = l; return l; });
      let sum = 0; for (let i = 0; i < count; i++) sum += W[i] = Math.exp(L[i] - top);
      let ess = 0; for (let i = 0; i < count; i++) { W[i] /= sum; ess += W[i] * W[i]; }
      if (1 / ess < count * .5) refresh();
    }
    const best = (x) => { let b = 0; for (let i = 1; i < n; i++) if (x[i] > x[b]) b = i; return b; };
    const draw = () => { let r = random(), i = 0; while (i < count - 1 && (r -= W[i]) > 0) i++; return X[i]; };
    function odds() { const p = new Array(n).fill(0); X.forEach((x, i) => p[best(x)] += W[i]); return p; }
    function liking() { const m = new Array(n).fill(0); X.forEach((x, i) => { for (let k = 0; k < n; k++) m[k] += W[i] * x[k]; }); return m; }
    // Next pair: two different guesses at the favourite face each other.
    function next() {
      const seen = new Array(n).fill(0); past.forEach((d) => { seen[d.win]++; seen[d.lose]++; });
      const last = past[past.length - 1], same = (i, j) => last && n > 2 && (i === last.win && j === last.lose || i === last.lose && j === last.win);
      const fresh = seen.map((c, i) => [c, random(), i]).filter((x) => !x[0]).sort((a, b) => a[1] - b[1]).map((x) => x[2]);
      let i, j;
      if (fresh.length) { i = fresh[0]; const rest = fresh.slice(1); j = rest.length ? rest[0] : [...Array(n).keys()].filter((k) => k !== i).sort((a, b) => seen[a] - seen[b] || random() - .5)[0]; }
      else {
        for (let k = 0; k < 60; k++) { i = best(draw()); j = best(draw()); if (i !== j && !same(i, j)) break; }
        if (i === j || same(i, j)) { const o = odds().map((p, k) => [p + random() * 1e-6, k]).sort((a, b) => b[0] - a[0]).map((x) => x[1]); i = o[0]; j = o.find((k) => k !== i && !same(i, k)) ?? o[1]; }
      }
      return random() < .5 ? [i, j] : [j, i];
    }
    const beats = (i, j) => X.reduce((s, x, k) => s + (x[i] > x[j] ? W[k] : 0), 0);
    return { tap, next, odds, liking, beats, past, params: () => [n, n + 1, n + 2].map((k) => X.reduce((s, x, i) => s + W[i] * x[k], 0)).map(Math.exp) };
  }
  return { make, loglik };
})();
if (typeof module === "object") module.exports = Engine;
