{
const $ = (s, r = document) => r.querySelector(s), esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("chagua." + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("chagua." + k, JSON.stringify(v)); } catch {} } };
const guess = (navigator.languages || [navigator.language || "en"]).map((l) => l.slice(0, 2)).find((l) => L[l]) || "en";
let lang = store.get("lang", guess), sound = store.get("sound", true), T = L[lang] || L.en;
const t = (k, v = {}) => T[k].replace(/\{(\w)\}/g, (_, x) => v[x]);

// ---- cloth: ground, dark, bright, light
const DYE = [["#c4102f", "#170a0c", "#ffc928", "#fff3d6"], ["#1440a8", "#071538", "#ff7f1f", "#eaf2ff"], ["#ffc21a", "#1b1204", "#c4102f", "#fff8e0"], ["#6a1b8f", "#1d0629", "#ffd94a", "#f8e9ff"],
  ["#f05a0c", "#210b00", "#fff1d0", "#ffe08a"], ["#007a4d", "#00190f", "#ffd23f", "#e2fff1"], ["#101312", "#000", "#fffaf0", "#ff4d3d"], ["#e8337f", "#2c0516", "#fff0a8", "#ffe3ef"]];
const korosho = "M29 2C15 6 5 16 6 27c1 8 9 12 16 11 9-1 14-10 10-17-3-5-9-5-11-1 0-8 3-14 8-18Z";
const flower = (r, n, w) => Array.from({ length: n }, (_, i) => `<ellipse cx="20" cy="${20 - r}" rx="${w}" ry="${r * .72}" transform="rotate(${i * 360 / n} 20 20)"/>`).join("");
const star = (n, a, b) => `<path d="M${Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? b : a, q = i * Math.PI / n; return (20 + r * Math.sin(q)).toFixed(2) + " " + (20 - r * Math.cos(q)).toFixed(2); }).join("L")}Z"/>`;
const MOTIF = [
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${d}"/><g fill="${b}">${flower(11, 8, 4)}</g><circle cx="20" cy="20" r="5.4" fill="${l}"/><circle cx="20" cy="20" r="2.4" fill="${g}"/>`,
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${l}"/><g transform="translate(3 2.4) scale(.86)"><path d="${korosho}" fill="${d}"/><path d="${korosho}" fill="${b}" transform="translate(7.4 5.2) scale(.62)"/><circle cx="24" cy="14.6" r="2.6" fill="${l}"/></g>`,
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${b}"/><g fill="${d}">${star(12, 18, 12)}</g><g fill="${l}">${star(8, 11.5, 6.4)}</g><circle cx="20" cy="20" r="3.4" fill="${b}"/>`,
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${d}"/><circle cx="20" cy="20" r="15.6" fill="${b}"/><circle cx="20" cy="20" r="12" fill="${d}"/><circle cx="20" cy="20" r="8.4" fill="${l}"/><circle cx="20" cy="20" r="4.6" fill="${g === l ? d : g}"/>`,
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${l}"/><g fill="${d}">${flower(12.4, 5, 5.4)}</g><g fill="${b}">${flower(9.6, 5, 2.6)}</g><circle cx="20" cy="20" r="3.6" fill="${l}"/>`,
  ([g, d, b, l]) => `<circle cx="20" cy="20" r="19" fill="${b}"/><path d="M20 3v34M3 20h34M8 8l24 24M32 8 8 32" stroke="${d}" stroke-width="2.6"/><g fill="${d}"><circle cx="20" cy="20" r="8.6"/></g><circle cx="20" cy="20" r="5.4" fill="${l}"/>`,
];
const svg = (w, body, vb = w) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${w}" viewBox="0 0 ${vb} ${vb}">${body}</svg>`, uri = (s) => "data:image/svg+xml," + encodeURIComponent(s);
const BORDER = [
  ([g, d, b, l]) => `<path fill="${d}" d="M0 0h36v36H0z"/><path fill="${b}" d="M18 2 34 18 18 34 2 18Z"/><circle cx="18" cy="18" r="7" fill="${d}"/><circle cx="18" cy="18" r="3" fill="${l}"/><g fill="${l}"><circle r="4"/><circle cx="36" r="4"/><circle cy="36" r="4"/><circle cx="36" cy="36" r="4"/></g>`,
  ([g, d, b, l]) => `<path fill="${b}" d="M0 0h36v36H0z"/><path fill="${d}" d="M0 0h18L0 18ZM36 36H18l18-18ZM18 0h18v18Z M0 18v18h18Z"/><circle cx="18" cy="18" r="6" fill="${l}"/>`,
  ([g, d, b, l]) => `<path fill="${d}" d="M0 0h36v36H0z"/><g fill="none" stroke="${b}" stroke-width="4"><path d="M0 9 9 0l9 9 9-9 9 9M0 27l9-9 9 9 9-9 9 9"/></g><g fill="${l}"><circle cx="9" cy="10" r="3"/><circle cx="27" cy="10" r="3"/><circle cx="9" cy="28" r="3"/><circle cx="27" cy="28" r="3"/></g>`,
];
const FIELD = [([g, d, b]) => `<path fill="${g}" d="M0 0h54v54H0z"/><g fill="${b}" opacity=".85"><circle cx="13" cy="13" r="4.4"/><circle cx="40" cy="40" r="4.4"/></g><g fill="${d}" opacity=".55"><circle cx="40" cy="13" r="2.6"/><circle cx="13" cy="40" r="2.6"/></g>`,
  ([g, d, b]) => `<path fill="${g}" d="M0 0h54v54H0z"/><g fill="${d}" opacity=".5"><path d="${korosho}" transform="translate(3 3) scale(.56)"/><path d="${korosho}" transform="translate(51 51) rotate(180) scale(.56)"/></g><g fill="${b}"><circle cx="40" cy="13" r="3"/><circle cx="13" cy="40" r="3"/></g>`,
  ([g, d, b]) => `<path fill="${g}" d="M0 0h54v54H0z"/><g stroke="${b}" stroke-width="3" opacity=".8"><path d="M13 6v14M6 13h14M40 33v14M33 40h14"/></g><circle cx="40" cy="13" r="3.4" fill="${d}" opacity=".6"/><circle cx="13" cy="40" r="3.4" fill="${d}" opacity=".6"/>`];
const art = DYE.map((c, i) => ({ c, pindo: uri(svg(36, BORDER[i % 3](c))), field: uri(svg(54, FIELD[(i * 2 + 1) % 3](c))), motif: uri(svg(320, MOTIF[i % 6](c), 40)) }));
const look = (o) => art[o.dye % art.length];
const cloth = (o) => { const a = look(o); return `<div class="cloth" style='background-image:url("${a.pindo}")'><div class="mji" style='background-image:url("${a.field}");border-color:${a.c[3]}'><img class="motif" alt="" src="${o.photo || a.motif}"><div class="jina" dir="auto" style="border-color:${a.c[1]}">${esc(o.name)}</div></div></div>`; };

// Shrink each saying until whole words fit; only then may a very long word break.
function fitAll() { for (const j of document.querySelectorAll(".jina")) { j.style.fontSize = ""; j.style.overflowWrap = "normal"; let z = parseFloat(getComputedStyle(j).fontSize); const min = j.closest(".line") ? 6 : 11, box = j.parentElement, room = () => { const c = getComputedStyle(box); return box.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); }, w = room(); while (z > min && (j.scrollWidth > j.clientWidth + 1 || j.offsetWidth > w + 1 || j.offsetHeight > box.clientHeight * .5)) j.style.fontSize = (z = Math.max(min, z - Math.max(.7, z * .06))) + "px"; if (z <= min) j.style.overflowWrap = ""; } }
document.fonts?.ready.then(fitAll); addEventListener("resize", fitAll);

// ---- sound: two small drums
let ac;
const drum = (f = 150, v = .5) => { if (!sound) return; try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime; o.frequency.setValueAtTime(f * 1.7, n); o.frequency.exponentialRampToValueAtTime(f * .6, n + .16); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + .26); o.connect(g).connect(ac.destination); o.start(n); o.stop(n + .28); } catch {} };
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch {} };

// ---- state
let dyes = 0; const opt = (name, photo) => ({ name, photo, dye: dyes++ });
const example = () => { dyes = 0; return { q: T.exQ, options: T.exO.map((n) => opt(n)), people: 1, sample: true }; };
let S = store.get("draft", null); if (!S?.options?.length) S = example(); dyes = Math.max(0, ...S.options.map((o) => o.dye + 1));
let game = null, view = "home", timers = [];
const later = (f, ms) => { const id = setTimeout(f, ms); timers.push(id); return id; };
const keep = () => store.set("draft", { ...S, options: S.options.map((o) => ({ ...o, photo: undefined })) });
const real = () => { const seen = new Set(); return S.options.filter((o) => { const k = o.name.trim().toLowerCase(); return k && !seen.has(k) && seen.add(k); }); };
const app = $("#app main");
function show(name, html) { timers.forEach(clearTimeout); timers = []; document.onkeydown = null; view = name; app.onclick = null; app.innerHTML = html; fitAll(); scrollTo(0, 0); }
const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 8h3l2-3h6l2 3h3v11H4Z"/><circle cx="12" cy="13" r="3.4"/></svg>', X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';

// ---- home
function lineHTML() { const o = real(); return `<div class="line${o.length > 4 ? " many" : ""}" aria-hidden="true">${o.map((x) => `<div class="hang">${cloth(x)}</div>`).join("")}</div>`; }
function rowsHTML() { return S.options.map((o, i) => `<div class="row"><label class="chip" style='background-image:url("${look(o).pindo}")' title="${esc(T.photo)}">${o.photo ? `<img alt="" src="${o.photo}">` : PLUS}<input type="file" accept="image/*" data-photo="${i}" aria-label="${esc(T.photo)}" style="position:absolute;inset:0;opacity:0"></label><input id="o${i}" dir="auto" maxlength="60" data-name="${i}" value="${esc(o.name)}" aria-label="${esc(T.opt)}"><button class="ic" data-rm="${i}" aria-label="${esc(T.rm)}: ${esc(o.name)}">${X}</button></div>`).join("") + (S.options.length < 8 ? `<div class="row"><span class="chip" style="border:2px dashed var(--line)"></span><input id="new" dir="auto" maxlength="60" placeholder="${esc(T.opt)}" enterkeyhint="next" aria-label="${esc(T.opt)}"></div>` : ""); }
function home() {
  const old = store.get("log", []), done = old.filter((x) => x.glad !== null && x.glad !== undefined);
  show("home", `<div class="home"><div><h1>${esc(T.h1)}</h1><p>${esc(T.sub)}</p><div id="line">${lineHTML()}</div></div>
  <div class="setup"><input class="q" id="q" dir="auto" maxlength="90" value="${esc(S.q)}" placeholder="${esc(T.q)}" aria-label="${esc(T.q)}"><div id="rows" style="display:grid;gap:8px">${rowsHTML()}</div>
  <p class="small dim" id="ex" ${S.sample ? "" : "hidden"}>${esc(T.ex)}</p>
  <div class="tools"><button class="lnk" id="yn">${esc(T.yesno)}</button><button class="lnk" id="clr">${esc(T.clear)}</button><div class="step"><span class="small">${esc(T.people)}</span><button id="less" aria-label="-1">−</button><output id="ppl">${S.people}</output><button id="more" aria-label="+1">+</button></div></div>
  <div class="bar"><button class="go" id="start">${esc(T.start)}</button></div><p class="small dim" id="need" role="status"></p><p class="small dim">${esc(T.priv)}</p></div>
  ${old.length ? `<section class="wide setup"><h2>${esc(T.hist)}</h2>${done.length ? `<p>${esc(t("rec", { a: done.filter((x) => x.glad).length, b: done.length }))}</p>` : ""}<ul class="old">${old.slice(0, 8).map((x, i) => `<li><span dir="auto"><b>${esc(x.w)}</b>${x.q ? `<br><small class="dim">${esc(x.q)}</small>` : ""}</span><small>${esc(T.glad)}</small><button class="mini" data-glad="${i}" data-v="1" aria-pressed="${x.glad === true}">${esc(T.y)}</button><button class="mini" data-glad="${i}" data-v="" aria-pressed="${x.glad === false}">${esc(T.n)}</button></li>`).join("")}</ul></section>` : ""}
  <section class="wide sci"><h2>${esc(T.why)}</h2><div class="big"><div><p>${esc(T.whyT)}</p></div><div><p><b style="font-weight:600">${esc(t("acc", { a: 88, b: 67 }))}</b></p></div></div>${chart()}<p class="src dim">${esc(T.src)} · <a href="https://doi.org/10.1038/nn.2635">doi.org/10.1038/nn.2635</a></p></section></div>`);
  const changed = () => { S.sample = false; $("#ex").hidden = true; $("#line").innerHTML = lineHTML(); fitAll(); $("#need").textContent = ""; keep(); };
  let busy = false; const redraw = (focus) => { if (busy) return; busy = true; document.activeElement?.blur?.(); $("#rows").innerHTML = rowsHTML(); busy = false; changed(); if (focus) $(focus)?.focus(); };
  const add = (raw) => { const names = raw.split(/[\n,;،、，]+/).map((s) => s.trim()).filter(Boolean); if (!names.length) return false; if (S.sample) S.options = []; for (const n of names) if (S.options.length < 8) S.options.push(opt(n.slice(0, 60))); return true; };
  $("#q").oninput = (e) => { S.q = e.target.value; keep(); };
  $("#rows").oninput = (e) => { const i = e.target.dataset.name; if (i !== undefined) { S.options[i].name = e.target.value; changed(); } };
  $("#rows").onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (e.target.id === "new") { if (add(e.target.value)) redraw("#new"); } else $("#new")?.focus(); } };
  $("#rows").addEventListener("paste", (e) => { const s = e.clipboardData?.getData("text") || ""; if (e.target.id === "new" && /[\n,;]/.test(s)) { e.preventDefault(); if (add(s)) redraw("#new"); } });
  $("#rows").onchange = async (e) => {
    if (e.target.id === "new") { if (!busy && add(e.target.value)) { e.target.value = ""; setTimeout(() => view === "home" && redraw(), 0); } return; }
    const i = e.target.dataset.photo; if (i === undefined || !e.target.files[0]) return;
    try { const o = S.options[i], b = await createImageBitmap(e.target.files[0]), c = document.createElement("canvas"), m = Math.min(b.width, b.height); c.width = c.height = 360; c.getContext("2d").drawImage(b, (b.width - m) / 2, (b.height - m) / 2, m, m, 0, 0, 360, 360); o.photo = c.toDataURL("image/jpeg", .82); redraw(); } catch {}
  };
  app.onclick = (e) => {
    const b = e.target.closest("button"); if (!b || view !== "home") return;
    if (b.dataset.rm) { S.options.splice(b.dataset.rm, 1); redraw("#new"); }
    else if (b.dataset.glad) { old[b.dataset.glad].glad = !!b.dataset.v; store.set("log", old); home(); }
    else if (b.id === "clr") { dyes = 0; S = { q: "", options: [], people: S.people, sample: false }; keep(); home(); $("#q").focus(); }
    else if (b.id === "yn") { dyes = 0; S = { q: S.sample ? "" : S.q, options: [opt(T.y), opt(T.n)], people: S.people, sample: false }; keep(); home(); $("#q").focus(); }
    else if (b.id === "less" || b.id === "more") { S.people = Math.min(8, Math.max(1, S.people + (b.id === "more" ? 1 : -1))); $("#ppl").textContent = S.people; keep(); }
    else if (b.id === "start") { const n = $("#new"); if (n?.value.trim()) { add(n.value); n.value = ""; } if (real().length < 2) { $("#need").textContent = T.two; $("#new")?.focus(); } else if (GRAVE.test([S.q, ...S.options.map((o) => o.name)].join(" \n "))) safe(); else { drum(110); begin(); } }
  };
}
const GAP = [1.94, 1.87, 1.75, 1.53, 1.41, 1.38];
function chart() { return `<div role="img" aria-label="${esc(T.same)}: 1.94 ${esc(T.sec)}. ${esc(T.far)}: 1.38 ${esc(T.sec)}." style="display:grid;gap:7px;direction:ltr">${GAP.map((s, i) => `<div style="display:grid;grid-template-columns:minmax(0,1fr) 3.2em;gap:10px;align-items:center"><div style="height:24px;width:${s / 1.94 * 100}%;border-radius:3px;background:center/24px url('${art[[0, 4, 2, 5, 1, 3][i]].pindo}')"></div><b style="font-weight:900">${s.toFixed(1)}</b></div>`).join("")}<div style="display:flex;justify-content:space-between;order:-1" class="small"><span dir="auto">${esc(T.same)}</span><span dir="auto">${esc(T.sec)}</span></div><span dir="auto" class="small" style="text-align:left">${esc(T.far)}</span></div>`; }

// Not everything belongs in a game.
const GRAVE = /suicid|kill (my|him|her|them)self|end my life|want to die|self.?harm|cut myself|kujiua|nijiue|kujiumiza|me tuer|matarme|quitarme la vida|suic[íi]d|me matar|tirar minha vida|انتحار|أقتل نفسي|اقتل نفسي|आत्महत्या|खुदकुशी|自杀|自殺|想死|自残|bunuh diri|самоуби|покончить с собой|убить себя/i;
function safe() { show("safe", `<div class="mid"><h2>${esc(T.safe)}</h2><p>${esc(T.safeT)} <a href="https://findahelpline.com">findahelpline.com</a></p><p><b style="font-weight:600">${esc(T.safeE)}</b></p><button class="alt" id="bk">${esc(T.back)}</button></div>`); $("#bk").onclick = home; }

// ---- play
function begin() { game = { opts: real(), players: [], n: S.people, q: S.q.trim() }; turn(); }
function turn() {
  const p = game.players.length + 1; game.now = { guess: null, engine: null, pace: [] };
  if (game.n > 1) { show("pass", `<div class="mid"><h2>${esc(t("pass", { n: p }))}</h2>${game.q ? `<p dir="auto">${esc(game.q)}</p>` : ""}<p dir="auto">${game.opts.map((o) => esc(o.name)).join(" · ")}</p><button class="go" id="ok">${esc(T.ready)}</button></div>`); $("#ok").onclick = () => { drum(130); warm(0); }; }
  else ask();
}
function ask() {
  show("ask", `<div class="mid"><h2>${esc(T.guess)}</h2><div class="pick">${game.opts.map((o, i) => `<button class="alt" data-i="${i}"><span class="chip" style='background-image:url("${look(o).pindo}")'>${o.photo ? `<img alt="" src="${o.photo}">` : ""}</span><span dir="auto">${esc(o.name)}</span></button>`).join("")}<button class="lnk" data-i="">${esc(T.skip)}</button></div></div>`);
  app.onclick = (e) => { const b = e.target.closest("[data-i]"); if (!b || view !== "ask") return; drum(130); game.now.guess = b.dataset.i === "" ? null : +b.dataset.i; warm(0); };
}
// One timed choice between two halves of the screen.
function versus(html, k, done, slowNote) {
  $("#pair").innerHTML = html; fitAll(); let start = 0, open = false;
  requestAnimationFrame(() => requestAnimationFrame((n) => { start = n; open = true; }));
  const pick = (side, when) => { if (!open) return; open = false; const s = (Math.max(when, start) - start) / 1000, bs = $("#pair").children; bs[side].classList.add("won"); bs[1 - side].classList.add("lost"); drum(side ? 190 : 140); buzz(12); later(() => done(side, document.hidden ? null : s), 240); };
  [...$("#pair").children].forEach((b, i) => { b.onpointerdown = (e) => { e.preventDefault(); pick(i, e.timeStamp || performance.now()); }; b.onclick = (e) => { if (e.detail === 0) pick(i, performance.now()); }; });
  document.onkeydown = (e) => { if (e.key === "ArrowLeft") pick(0, e.timeStamp); if (e.key === "ArrowRight") pick(1, e.timeStamp); };
  if (slowNote) later(() => { if (open) $("#say").textContent = T.slow; }, 4500);
}
const sun = (r) => `<span class="sun"><svg width="${r * 2}" height="${r * 2}" viewBox="0 0 40 40"><g fill="var(--sun)">${star(14, 19.5, 14.5)}</g><circle cx="20" cy="20" r="11.5" fill="${DYE[4][0]}"/></svg></span>`;
function warm(k) {
  if (k === 0) show("warm", `<div class="play"><h2 id="say" role="status">${esc(T.warm)}</h2><div class="pair" id="pair"></div></div>`);
  if (k === 4) { show("how", `<div class="mid"><h2>${esc(T.how)}</h2><button class="go" id="ok">${esc(T.go)}</button></div>`); $("#ok").onclick = () => { drum(110); play(); }; return; }
  const big = Math.random() < .5 ? 0 : 1, sizes = [0, 0]; sizes[big] = 62; sizes[1 - big] = 36 + k * 3;
  versus(sizes.map((r, i) => `<button aria-label="${i === big ? "●" : "·"}">${sun(r)}</button>`).join(""), k, (side, s) => { if (side === big && s && s < 2) game.now.pace.push(s); warm(k + 1); });
}
function play() {
  const n = game.opts.length, m = game.now, x = m.pace.sort((a, b) => a - b), base = x.length ? x[x.length >> 1] : .5;
  // Tapping speed from the warm-up sets where this person's thinking time begins.
  m.engine = Engine.make(n, { count: 900, prior: { a: [Math.log(2.3), .3], t0: [Math.log(Math.min(1.2, Math.max(.35, base * 1.3))), .3], s: [Math.log(.6), .55] } });
  m.min = n === 2 ? 3 : Math.max(5, n + 1); m.max = n === 2 ? 5 : Math.min(18, 6 + 2 * n);
  show("play", `<div class="play"><div class="rope" aria-hidden="true"><i id="rp" style="width:0"></i></div>${n === 2 ? `<div class="mid" id="toss"></div>` : `<div class="pair" id="pair"></div>`}<p class="dim" id="say" role="status" style="min-height:1.6em;text-align:center"></p></div>`);
  n === 2 ? toss(0) : duel(0);
}
const enough = (k) => { const m = game.now, o = m.engine.odds(); $("#rp").style.width = Math.min(100, 100 * k / m.max) + "%"; return k >= m.max || k >= m.min && Math.max(...o) > .88; };
function duel(k) {
  if (enough(k)) return finish();
  const [i, j] = game.now.engine.next(); $("#say").textContent = "";
  versus([i, j].map((q) => `<button aria-label="${esc(game.opts[q].name)}">${cloth(game.opts[q])}</button>`).join(""), k, (side, s) => { game.now.engine.tap(side ? j : i, side ? i : j, s); later(() => duel(k + 1), 60); }, true);
}
function toss(k) {
  if (enough(k)) return finish();
  const m = game.now, p = m.engine.past, ups = p.filter((d) => d.shown === 0).length; let side = Math.random() < .5 ? 0 : 1; if (k > 1 && ups === k) side = 1; if (k > 1 && ups === 0) side = 0;
  $("#toss").innerHTML = `<p>${esc(T.coin)}</p><div class="coin spin">${cloth({ ...game.opts[side] })}</div><h2>${esc(T.feel)}</h2><div class="two"><button id="ya" disabled>${esc(T.yes)}</button><button id="na" disabled>${esc(T.no)}</button></div>`;
  fitAll(); $(".coin .cloth").style.visibility = "hidden"; drum(260, .3); let start = 0, open = false;
  later(() => { $(".coin .cloth").style.visibility = ""; $("#ya").disabled = $("#na").disabled = false; drum(120); requestAnimationFrame((n) => { start = n; open = true; }); }, matchMedia("(prefers-reduced-motion:reduce)").matches ? 200 : 800);
  const say = (good, when) => { if (!open) return; open = false; drum(good ? 190 : 100); buzz(12); m.engine.tap(good ? side : 1 - side, good ? 1 - side : side, document.hidden ? null : (when - start) / 1000); p[p.length - 1].shown = side; later(() => toss(k + 1), 260); };
  [["#ya", true], ["#na", false]].forEach(([s, g]) => { $(s).onpointerdown = (e) => { e.preventDefault(); say(g, e.timeStamp); }; $(s).onclick = (e) => { if (e.detail === 0) say(g, performance.now()); }; });
  document.onkeydown = (e) => { if (e.key === "ArrowLeft") say(true, e.timeStamp); if (e.key === "ArrowRight") say(false, e.timeStamp); };
}
function finish() {
  const m = game.now, e = m.engine, o = e.odds(), u = e.liking(), order = o.map((_, i) => i).sort((a, b) => o[b] - o[a] || u[b] - u[a]);
  const lo = Math.min(...u), hi = Math.max(...u), slow = e.past.filter((d) => d.seconds && d.seconds < 12).sort((a, b) => b.seconds - a.seconds)[0];
  game.players.push({ order, odds: o, want: u.map((x) => hi > lo ? (x - lo) / (hi - lo) : 1), guess: m.guess, slow });
  if (game.players.length < game.n) turn(); else result();
}
function result() {
  const g = game, solo = g.n === 1, p = g.players[0], N = g.opts.map((o) => o.name); let win, second, want, sure = 0;
  if (solo) { [win, second] = p.order; want = p.want; sure = p.odds[win]; }
  else { // fair: nobody is stuck with something they really don't want, then the most joy
    const score = N.map((_, i) => { const w = g.players.map((q) => q.want[i]); return Math.min(...w) + .5 * w.reduce((a, b) => a + b) / w.length; }), r = score.map((_, i) => i).sort((a, b) => score[b] - score[a]); [win, second] = r;
    want = N.map((_, i) => g.players.reduce((s, q) => s + q.want[i], 0) / g.n);
  }
  const kind = solo ? (sure > .85 ? 0 : sure > .6 ? 1 : 2) : 0, x = (i) => N[i], bar = (i, w) => `<div><dt dir="auto">${esc(x(i))}</dt><dd><i style='width:${Math.max(4, w * 100).toFixed(0)}%;background-image:url("${look(g.opts[i]).pindo}")'></i></dd></div>`, by = want.map((_, i) => i).sort((a, b) => a === win ? -1 : b === win ? 1 : want[b] - want[a]);
  const head = solo ? [T.clearR, T.lean, t("tie", { x: x(second) })][kind] : T.group, sl = solo && p.slow && N.length > 2 ? p.slow : null, two = N.length === 2;
  show("result", `<div class="res"><div class="show">${cloth(g.opts[win])}</div><div class="facts"><h2 role="status">${esc(head)}</h2>${solo ? `<p>${esc(t("sure", { n: Math.min(10, Math.max(1, Math.round(sure * 10))) }))}</p>` : ""}
    ${solo && p.guess !== null ? `<p>${esc(p.guess === win ? T.right : t("wrong", { x: x(p.guess) }))}</p>` : ""}${sl ? `<p>${esc(t("slowest", { x: x(sl.win), y: x(sl.lose), s: sl.seconds.toFixed(1) }))}</p>` : ""}
    <p class="sayings" lang="sw">${METHALI[kind]}</p>${T.mean ? `<p class="small dim">${esc(T.mean[kind])}</p>` : ""}</div>
    ${solo ? `<div class="feel" id="feel"><p>${esc(T.see)}</p><div><button class="alt" data-f="1">${esc(T.rel)}</button><button class="alt" data-f="">${esc(T.dis)}</button></div></div>` : ""}
    <div>${two && solo ? "" : `<h2 style="font-size:20px;margin-bottom:12px">${esc(T.wants)}</h2><dl class="bars">${by.map((i) => bar(i, want[i])).join("")}</dl>`}${solo ? "" : g.players.map((q, k) => `<h2 style="font-size:17px;margin:20px 0 10px">${esc(t("person", { n: k + 1 }))}</h2><dl class="bars">${q.order.slice(0, 3).map((i) => bar(i, q.want[i])).join("")}</dl>`).join("")}</div>
    <div class="acts"><button class="go" id="fresh">${esc(T.fresh)}</button><button class="alt" id="again">${esc(T.again)}</button><button class="alt" id="save" hidden>${esc(T.save)}</button></div><p class="small dim">${esc(T.note)}</p></div>`);
  drum(90, .7); later(() => drum(140, .6), 160); later(() => drum(190, .6), 320); buzz([30, 60, 30]);
  const log = store.get("log", []); log.unshift({ q: g.q, w: x(win), at: Date.now(), glad: null }); store.set("log", log.slice(0, 60));
  $("#again").onclick = begin; $("#fresh").onclick = home;
  app.onclick = (e) => { const b = e.target.closest("[data-f]"); if (b && view === "result") { drum(b.dataset.f ? 190 : 100); $("#feel").innerHTML = `<p role="status"><b style="font-weight:600">${esc(b.dataset.f ? T.relM : t("disM", { x: x(second) }))}</b></p>`; } };
  // Drawn now, so that the tap itself can open the share sheet straight away.
  const file = poster(g, win).then((b) => new File([b], "chagua.png", { type: "image/png" })), save = $("#save"); save.hidden = false;
  save.onclick = async () => {
    try {
      const f = await file;
      if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] });
      const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch {} // closing the share sheet is not an error
  };
}
// The answer as a picture to send to someone.
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function poster(g, win) {
  const o = g.opts[win], a = look(o), c = document.createElement("canvas"), W = c.width = 1080, H = c.height = 1350, x = c.getContext("2d");
  const [pi, fi, mo] = await Promise.all([a.pindo, a.field, o.photo || a.motif].map(load)); await document.fonts?.ready;
  const tile = (img, s, X, Y, w, h) => { const k = document.createElement("canvas"); k.width = k.height = s; k.getContext("2d").drawImage(img, 0, 0, s, s); x.fillStyle = x.createPattern(k, "repeat"); x.save(); x.translate(X, Y); x.fillRect(0, 0, w, h); x.restore(); };
  tile(pi, 108, 0, 0, W, H); x.fillStyle = a.c[3]; x.fillRect(100, 100, W - 200, H - 200); tile(fi, 140, 114, 114, W - 228, H - 228);
  x.save(); x.beginPath(); x.arc(W / 2, 470, 230, 0, 7); x.clip(); x.drawImage(mo, W / 2 - 230, 240, 460, 460); x.restore();
  const wrap = (s, size, w) => { x.font = `${size}px Rubik, sans-serif`; const words = /\s/.test(s) ? s.split(/\s+/) : s.length > 10 ? [...s] : [s], sp = /\s/.test(s) ? " " : "", L = [""]; for (const q of words) { const n = L[L.length - 1] ? L[L.length - 1] + sp + q : q; if (x.measureText(n).width > w && L[L.length - 1]) L.push(q); else L[L.length - 1] = n; } return L; };
  const block = (s, y, weight, max, w) => { let size = max, L; do { L = wrap(s, `${weight} ${size}`.replace(/^(\d+) (\d+)$/, "$2"), w); x.font = `${weight} ${size}px Rubik, sans-serif`; size -= 6; } while (size > 30 && (L.length > 3 || L.some((l) => x.measureText(l).width > w))); return { L, size: size + 6, y }; };
  x.textAlign = "center"; x.textBaseline = "middle"; const b = block(o.name, 0, 900, 120, 740), h = b.L.length * b.size * 1.12 + 60, top = 905 - h / 2;
  x.fillStyle = a.c[1]; x.fillRect(140, top - 8, W - 280, h + 16); x.fillStyle = "#fffaf0"; x.fillRect(148, top, W - 296, h); x.fillStyle = "#101312"; x.font = `900 ${b.size}px Rubik, sans-serif`; b.L.forEach((l, i) => x.fillText(l, W / 2, top + 30 + b.size * 1.12 * (i + .5)));
  const q = g.q ? block(g.q, 0, 600, 44, 700) : null; if (q) { const qh = q.L.length * q.size * 1.2 + 30; x.fillStyle = a.c[1]; x.fillRect(150, 1130 - qh / 2, W - 300, qh); x.fillStyle = "#fffaf0"; x.font = `600 ${q.size}px Rubik, sans-serif`; q.L.forEach((l, i) => x.fillText(l, W / 2, 1130 - qh / 2 + 15 + q.size * 1.2 * (i + .5))); }
  x.fillStyle = a.c[1]; x.fillRect(W / 2 - 130, H - 88, 260, 68); x.fillStyle = "#fffaf0"; x.font = "900 40px Rubik, sans-serif"; x.fillText("Chagua", W / 2, H - 53);
  return new Promise((r) => c.toBlob(r, "image/png"));
}

// ---- frame
function frame() {
  T = L[lang] || L.en; document.documentElement.lang = lang; $("#app").dir = lang === "ar" ? "rtl" : "ltr";
  $("#lang").innerHTML = Object.keys(L).map((k) => `<option value="${k}" ${k === lang ? "selected" : ""}>${L[k].name}</option>`).join(""); $("#lang").setAttribute("aria-label", T.lang);
  const b = $("#snd"); b.setAttribute("aria-label", T.snd); b.setAttribute("aria-pressed", sound); b.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4Z"/><path fill="none" stroke-linecap="round" d="${sound ? "M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" : "m17 9 5 6M22 9l-5 6"}"/></svg>`;
}
$("#lang").onchange = (e) => { lang = e.target.value; store.set("lang", lang); frame(); if (S.sample) S = example(); home(); };
$("#snd").onclick = () => { sound = !sound; store.set("sound", sound); frame(); drum(); };
$("#logo").onclick = () => home();
frame(); if (S.sample) S = example(); home();
window.__chagua = { poster, get game() { return game; } };
if ("serviceWorker" in navigator && isSecureContext && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
}
