/* Stickprov ur budmotorn: vilka händer får just det här budet?
   Slumpa händer, behåll de där motorn (BidOstord.decide) ger exakt de bud som spelaren faktiskt gav, räkna längd och hp.
   Det som aldrig förekommer (t.ex. 4 hjärter efter 1♠ över 1♥) är det som buden uteslöt.
   Körs på två processer (worker_threads). Användning: node tools/budsample.js "Pass 1H Pass 1S" E 3 [antal]
   (bud, given, vilket bud som ska analyseras (index, 0 = första), antal behållna händer, standard 4000) */
"use strict";
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const path = require("path");
const SEATS = ["N", "E", "S", "W"], RANKS = "AKQJT98765432", SUITS = ["S", "H", "D", "C"];
const HPV = { A: 4, K: 3, Q: 2, J: 1 };

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function randomHand(rand) {
  const deck = []; for (const s of SUITS) for (const r of RANKS) deck.push([s, r]);
  for (let i = 51; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const h = { S: "", H: "", D: "", C: "" };
  for (const [s, r] of deck.slice(0, 13).sort((a, b) => RANKS.indexOf(a[1]) - RANKS.indexOf(b[1]))) h[s] += r;
  return h;
}

/** Sampla: händer som ger alla bud som den här platsen gav fram till och med bud k. */
function sample({ calls, dealer, k, want, seed, maxMs }) {
  const O = require(path.join(__dirname, "../js/bid/ostord.js"));
  const rand = rng(seed);
  const seat = SEATS[(SEATS.indexOf(dealer) + k) & 3];
  const mine = []; for (let i = k % 4; i <= k; i += 4) mine.push(i);   // platsens egna bud, tidigast först
  const res = { tries: 0, kept: 0, len: [0, 1, 2, 3].map(() => Array(14).fill(0)), hp: Array(38).fill(0) };  // len: 0=♣ 1=♦ 2=♥ 3=♠
  const t0 = Date.now();
  while (res.kept < want && Date.now() - t0 < maxMs) {
    const h = randomHand(rand); res.tries++;
    let ok = true;
    for (const i of mine) { let r; try { r = O.decide(h, calls.slice(0, i), dealer); } catch (e) { ok = false; break; } if (r.call !== calls[i]) { ok = false; break; } }
    if (!ok) continue;
    res.kept++;
    res.len[3][h.S.length]++; res.len[2][h.H.length]++; res.len[1][h.D.length]++; res.len[0][h.C.length]++;
    res.hp[[...(h.S + h.H + h.D + h.C)].reduce((a, c) => a + (HPV[c] || 0), 0)]++;
  }
  return res;
}

/* ---------- Stratifierat stickprov (logiken delas med webbläsaren: js/budsamp-core.js) ---------- */
const Core = require(path.join(__dirname, "../js/budsamp-core.js"));
function sampleShapes(opts) { return Core.sampleShapes(require(path.join(__dirname, "../js/bid/ostord.js")), opts); }
/** Längdgränser (♣♦♥♠ = index 0–3) och viktade fördelningar för bud k. Två processer. */
function runShapes(opts, workers = 2) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now(), acc = new Array(Core.SHAPES.length).fill(0); let left = workers;
    for (let w = 0; w < workers; w++) {
      const wk = new Worker(__filename, { workerData: { shapes: true, ...opts, seed: 77 + w * 7919, part: w, parts: workers } });
      wk.on("message", (m) => { m.forEach((x, i) => { acc[i] += x; }); if (--left === 0) resolve({ ...Core.shapeSummary(acc, opts.per), ms: Date.now() - t0 }); });
      wk.on("error", reject);
    }
  });
}

function merge(a, b) {
  return { tries: a.tries + b.tries, kept: a.kept + b.kept, len: a.len.map((r, s) => r.map((x, i) => x + b.len[s][i])), hp: a.hp.map((x, i) => x + b.hp[i]) };
}

/** Två processer, olika slumpfrö. Returnerar {kept, tries, len, hp, ms}. */
function run(opts, workers = 2) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now(); let acc = null, left = workers;
    for (let w = 0; w < workers; w++) {
      const wk = new Worker(__filename, { workerData: { ...opts, want: Math.ceil(opts.want / workers), seed: 1000 + w * 7919 } });
      wk.on("message", (m) => { acc = acc ? merge(acc, m) : m; if (--left === 0) resolve({ ...acc, ms: Date.now() - t0 }); });
      wk.on("error", reject);
    }
  });
}

/** Sammanfattning: min/max och andel per längd, hp-spann. */
function summarise(r) {
  const out = { kept: r.kept, tries: r.tries, rate: r.kept / r.tries, len: [], hp: null };
  for (let s = 0; s < 4; s++) {
    const d = r.len[s].map((x) => x / r.kept); const nz = d.map((p, i) => (p > 0 ? i : -1)).filter((i) => i >= 0);
    out.len.push({ min: nz[0], max: nz[nz.length - 1], dist: d });
  }
  const hz = r.hp.map((x, i) => (x ? i : -1)).filter((i) => i >= 0); out.hp = { min: hz[0], max: hz[hz.length - 1] };
  return out;
}

if (isMainThread) {
  if (require.main === module) {
    const calls = (process.argv[2] || "").trim().split(/\s+/), dealer = process.argv[3] || "N", k = +process.argv[4], want = +(process.argv[5] || 4000);
    run({ calls, dealer, k, want, maxMs: 60000 }).then((r) => {
      const s = summarise(r), N = "♣♦♥♠";
      console.log(`${s.kept} händer behölls av ${s.tries} slumpade (${(s.rate * 100).toFixed(2)} %) på ${r.ms} ms, 2 processer`);
      console.log(`hp ${s.hp.min}–${s.hp.max}`);
      for (const i of [3, 2, 1, 0]) console.log(N[i], "längd", s.len[i].min + "–" + s.len[i].max, s.len[i].dist.map((p, n) => (p ? n + ":" + (p * 100).toFixed(1) + "%" : "")).filter(Boolean).join("  "));
    });
  }
  module.exports = { run, summarise, sample, randomHand, runShapes };
} else {
  parentPort.postMessage(workerData.shapes ? sampleShapes(workerData) : sample(workerData));
}
