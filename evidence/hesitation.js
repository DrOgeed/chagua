// Does hesitation say anything? node evidence/hesitation.js
const people = require("./data.js"), all = people.flat(), pct = ([a, b]) => (100 * a / b).toFixed(1) + "%";
const median = (x) => { const s = [...x].sort((a, b) => a - b), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
console.log(`${people.length} people, ${all.length} choices\n\nDifference in rating   median time`);
for (let g = 0; g <= 5; g++) { const x = all.filter((t) => Math.round(Math.abs(t.win - t.lose)) === g); console.log(`${g}  (${x.length} choices)`.padEnd(22), median(x.map((t) => t.rt)).toFixed(2) + " s"); }
const sum = { fast: [0, 0], slow: [0, 0] }; let more = 0;
for (const p of people) {
  const t = p.filter((x) => x.win !== x.lose).sort((a, b) => a.rt - b.rt), k = Math.floor(t.length / 3), score = (x) => [x.filter((q) => q.win > q.lose).length, x.length], f = score(t.slice(0, k)), s = score(t.slice(-k));
  f.forEach((v, i) => sum.fast[i] += v); s.forEach((v, i) => sum.slow[i] += v); more += f[0] / f[1] > s[0] / s[1];
}
console.log(`\nPick matched the person's own ratings\nfastest third of choices  ${pct(sum.fast)}\nslowest third of choices  ${pct(sum.slow)}\nfaster was better for ${more} of ${people.length} people`);
