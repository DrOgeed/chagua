// node --test test/engine.test.js
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const Engine = require("../src/engine.js"), { L, METHALI } = require("../src/i18n.js");
const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// Someone with known likings, deciding by a noisy race between the two.
function decide(d, r) { let x = 0, t = 0; const a = 2.3, dt = .005; while (Math.abs(x) < a / 2) { x += .9 * d * dt + Math.sqrt(dt) * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); t += dt; } return [x > 0, .6 + t]; }

test("finds the favourite of simulated people far more often than chance", () => {
  let hit = 0; const runs = 120;
  for (let s = 0; s < runs; s++) {
    const r = rng(s), likes = [1.6, .3, -.4, -1.2, .1].map((x) => x + .1 * r()), e = Engine.make(5, { random: r, count: 500 });
    for (let k = 0; k < 14; k++) { const [i, j] = e.next(), [first, t] = decide(likes[i] - likes[j], r); e.tap(first ? i : j, first ? j : i, t); }
    const o = e.odds(); assert.ok(Math.abs(o.reduce((a, b) => a + b) - 1) < 1e-9); hit += o.indexOf(Math.max(...o)) === 0;
  }
  assert.ok(hit / runs > .85, `found ${hit} of ${runs}`);
});
test("a quick tap counts for more than a slow one", () => {
  const sure = (t) => { const e = Engine.make(3, { random: rng(4), count: 4000 }); e.tap(0, 1, t); e.tap(0, 2, t); return e.beats(0, 1); };
  assert.ok(sure(.9) > sure(3.4) + .03, `${sure(.9)} ${sure(3.4)}`);
});
test("odd input does not break it", () => {
  for (const t of [null, 0, 1e-9, 60, 3600]) { const e = Engine.make(2, { random: rng(9), count: 300 }); for (let k = 0; k < 6; k++) e.tap(0, 1, t); assert.ok(e.odds()[0] > .5 && e.liking().every(Number.isFinite)); }
});
test("every option gets its turn and no pair repeats at once", () => {
  for (let n = 3; n <= 8; n++) { const r = rng(n), e = Engine.make(n, { random: r, count: 200 }), seen = new Set(); let last = "";
    for (let k = 0; k < n + 3; k++) { const p = e.next(), key = [...p].sort().join(); assert.notEqual(p[0], p[1]); assert.notEqual(key, last); last = key; p.forEach((x) => seen.add(x)); e.tap(p[0], p[1], 1); }
    assert.equal(seen.size, n); }
});
test("all languages have every text, with the same blanks", () => {
  const blanks = (s) => (String(s).match(/\{\w\}/g) || []).sort().join();
  for (const [k, T] of Object.entries(L)) for (const [id, en] of Object.entries(L.en)) { if (id === "mean" && k === "sw") continue; assert.ok(T[id]?.length, `${k}.${id}`); assert.equal(blanks(T[id]), blanks(en), `${k}.${id}`); }
  assert.equal(METHALI.length, L.en.mean.length);
});
test("the served files match src/", () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  assert.equal(read("assets/app.js"), ["engine", "i18n", "app"].map((n) => read(`src/${n}.js`)).join("\n"), "run python3 build.py");
  assert.equal(read("assets/style.css"), read("src/style.css"), "run python3 build.py");
});
