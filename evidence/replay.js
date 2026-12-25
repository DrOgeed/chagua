// Does the game find the favourite, and does timing help? node evidence/replay.js [options] [sets per person]
//
// Makes up sets of options with known ratings and answers every duel with a real
// choice (and its real time) that the same person made at the same difference in
// rating. The game's settings were tuned on the other half of the people.
const people = require("./data.js"), Engine = require("../src/engine.js");
const N = +process.argv[2] || 4, R = +process.argv[3] || 200, TAPS = 12;
const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const right = [0, 0], only = [0, 0]; let sets = 0;
people.forEach((choices, p) => {
  if (p % 2 === 0) return;
  const gaps = {}; choices.forEach((t) => (gaps[Math.min(5, Math.abs(t.win - t.lose))] ??= []).push(t));
  for (let r = 0; r < R; r++) {
    const rnd = rng(9000 * p + r); let v; do v = Array.from({ length: N }, () => Math.floor(rnd() * 6)); while (v.filter((x) => x === Math.max(...v)).length !== 1);
    sets++;
    const found = [false, true].map((useTime) => {
      const g = rng(77 * p + 13 * r + 5), e = Engine.make(N, { useTime, random: g, count: 600 });
      for (let k = 0; k < TAPS; k++) {
        const [i, j] = e.next(), d = Math.abs(v[i] - v[j]), pool = gaps[d] || gaps[d + 1] || gaps[d - 1] || choices, t = pool[Math.floor(g() * pool.length)];
        const hi = v[i] >= v[j] ? i : j, lo = hi === i ? j : i, good = d === 0 ? g() < .5 : t.win > t.lose;
        e.tap(good ? hi : lo, good ? lo : hi, t.rt);
      }
      const o = e.odds(); return o.indexOf(Math.max(...o)) === v.indexOf(Math.max(...v));
    });
    found.forEach((ok, k) => right[k] += ok); if (found[0] !== found[1]) only[+found[1]]++;
  }
});
const pc = (x) => (100 * x / sets).toFixed(1);
console.log(`${sets} sets of ${N} options, ${TAPS} taps each, chance ${(100 / N).toFixed(0)}%\ntaps only          ${pc(right[0])}%\ntaps + hesitation  ${pc(right[1])}%\ngain               ${pc(only[1] - only[0])} points, standard error ${pc(Math.sqrt(only[0] + only[1]))}`);
