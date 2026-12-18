#!/usr/bin/env node
/* Kontroll av budrutan mot verkliga händer (ingen del av testsviten; körs för hand):
     node tests/budruta-audit.js [antal givar] [frö] [--json fil] [--ex id1,id2]
   Motorn bjuder slumpade givar. För varje bud jämförs det rutan visar om budgivaren direkt efter budet med budgivarens verkliga hand:
   hp(f), kortlängder, balanserad hand (B), håll (H och symboler). Dessutom kontrolleras essfråga, parens summor och slutbudets tak.
   "bud" = det motorn själv säger (shownAll). "regler" = med rutans tumregler (upplysningsdubbling, utgångskrav, reverse, tredje färg).
   hp(f): motorns spann blandar hp och stödpoäng (hp + fördelning + längd mot en trumf). Ett värde räknas som rätt om
   vanliga hp ELLER något av handens stödpoäng (valfri färg med minst 3 kort, partnerns minimum 3–8) ligger i spannet.
   Att resultatet grupperas efter budets id visar VILKET bud som ger fel. "Nytt fel" = fanns inte före budet. */
"use strict";
const C = require("../js/bid/core.js"), O = require("../js/bid/ostord.js"), B = require("../js/budruta.js");
const args = process.argv.slice(2);
const flag = (f, d) => { const i = args.indexOf(f); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const SAMP = +flag("--samp", 0), JSONOUT = flag("--json", null), EXIDS = (flag("--ex", "") || "").split(",").filter(Boolean);
const N = +(args[0] || 600); let seed = +(args[1] || 20261218);
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const RK = "23456789TJQKA", SU = "SHDC", SEATS = "NESW".split(""), FN = ["♣", "♦", "♥", "♠"];
function deal() {
  const c = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  const hands = {};
  SEATS.forEach((p, k) => { const h = { S: "", H: "", D: "", C: "" }; c.slice(k * 13, k * 13 + 13).sort((a, b) => b - a).forEach((x) => { h[SU[Math.floor(x / 13)]] += RK[x % 13]; }); hands[p] = h; });
  return { hands, dealer: SEATS[rnd(4)] };
}
const inR = (v, r) => v >= r[0] && v <= r[1];
const gapTo = (v, r) => (v < r[0] ? r[0] - v : v > r[1] ? v - r[1] : 0);
/** Alla värden handen kan ha som "hp(f)": hp och stödpoäng mot varje färg med minst 3 kort, partnerns minimum 3–8. */
const candCache = new Map();
function cands(h) {
  const key = h.raw.S + "|" + h.raw.H + "|" + h.raw.D + "|" + h.raw.C;
  let c = candCache.get(key);
  if (c) return c;
  c = new Set([h.hp]);
  for (let t = 0; t < 4; t++) if (h.len[t] >= 3) for (let p = 3; p <= 8; p++) c.add(h.stp(t, p));
  c = [...c]; candCache.set(key, c); if (candCache.size > 5000) candCache.clear();
  return c;
}
const hpGap = (h, S) => Math.min(...cands(h).map((v) => gapTo(v, S.pts)));
const lenBad = (h, S) => { const b = []; for (let s = 0; s < 4; s++) if (!inR(h.len[s], S.len[s])) b.push(FN[s] + h.len[s] + "∉" + S.len[s].join("-")); return b; };

const T = {}, ex = {}; // per bud-id
const rec = (id, name, bad, example) => {
  const o = T[id] = T[id] || { n: 0 };
  o[name] = (o[name] || 0) + (bad ? 1 : 0);
  if (bad && example) { const e = ex[id + "|" + name] = ex[id + "|" + name] || []; if (e.length < (EXIDS.indexOf(id) >= 0 ? 6 : 2)) e.push(example()); }
};
const Hh = {}, P = {}, Q = {};
const hold = (src, ok, example) => { const o = Hh[src] = Hh[src] || { n: 0, ok: 0, ex: [] }; o.n++; if (ok) o.ok++; else if (o.ex.length < 3) o.ex.push(example()); };
const misc = (key, ok, example) => { const o = P[key] = P[key] || { n: 0, ok: 0, ex: [] }; o.n++; if (ok) o.ok++; else if (o.ex.length < 3) o.ex.push(example()); };

let nAuctions = 0, nBids = 0; const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const d = deal(), calls = [], hs = {};
  for (const s of SEATS) hs[s] = C.hand(d.hands[s]);
  for (let q = 0; q < 60; q++) { const info = C.auctionInfo(calls, d.dealer); if (info.over) break; calls.push(O.decide(d.hands[info.turn], calls, d.dealer).call); }
  if (calls.every((c) => c === "Pass")) continue;
  nAuctions++;
  let meanings = null; try { meanings = O.meanings(calls, d.dealer); } catch (e) { meanings = null; }
  const text = d.dealer + " " + calls.join(" ");
  // ---- per bud: budgivarens rad direkt efter budet ----
  for (let i = 0; i < calls.length; i++) {
    if (calls[i] === "Pass") continue;
    const x = C.nextSeat(d.dealer, i), h = hs[x], n = meanings && meanings.get(i), id = (n && n.id) || "?";
    const budA = B.shownAfter(calls, d.dealer, i + 1, false)[x], regA = B.shownAfter(calls, d.dealer, i + 1)[x];
    const budB = B.shownAfter(calls, d.dealer, i, false)[x], regB = B.shownAfter(calls, d.dealer, i)[x];
    nBids++; (T[id] = T[id] || { n: 0 }).n++;
    const e0 = () => "(" + (i + 1) + ") " + text + " | " + x + " " + h.hp + "hp " + h.shape + " [" + h.len.map((l, s) => FN[s] + l).join(" ") + "] visat " + regA.pts.join("-");
    // "visas" = det rutan ritar (utan slumpen): reglerna + uträknade gränser ur de 40 hp, uträknade tak på 20 eller mer dolda
    const disp = (k) => { const sh = B.shownAfter(calls, d.dealer, k), An = B.analyse(sh, "S", null, null); const p = An.pts[x], r = sh[x]; return { pts: p[1] < r.pts[1] && p[1] >= 20 ? [p[0], r.pts[1]] : p, len: An.len[x] }; };
    const disA = disp(i + 1), disB = disp(i);
    if (disA.pts[0] > disA.pts[1]) rec(id, "vänd_ruta", true, () => e0() + " visas " + disA.pts.join("-"));
    for (const [view, A, Bf] of [["bud", budA, budB], ["regler", regA, regB], ["visas", disA, disB]]) {
      const g1 = hpGap(h, A), g0 = hpGap(h, Bf), L1 = lenBad(h, A), L0 = lenBad(h, Bf);
      rec(id, "hp_" + view, g1 > 0, () => e0() + " (avstånd " + g1 + ")");
      rec(id, "hp3_" + view, g1 >= 3, () => e0() + " (avstånd " + g1 + ")");
      rec(id, "hp_" + view + "_nytt", g1 > 0 && g0 === 0, e0);
      rec(id, "len_" + view, L1.length > 0, () => e0() + " " + L1.join(","));
      rec(id, "len_" + view + "_nytt", L1.length > 0 && L0.length === 0, () => e0() + " " + L1.join(","));
    }
  }
  // ---- varje tumregel för sig, alla platser, alla lägen (jämfört med bara motorns bud) ----
  for (let k = 1; k <= calls.length; k++) {
    const bud = B.shownAfter(calls, d.dealer, k, false);
    for (const rn of ["takeout", "gf", "reverse", "third"]) {
      const V = B.shownAfter(calls, d.dealer, k, { [rn]: true });
      for (const x of SEATS) {
        const a = bud[x], b = V[x], h = hs[x];
        if (JSON.stringify(a.pts) === JSON.stringify(b.pts) && JSON.stringify(a.len) === JSON.stringify(b.len)) continue;
        const bad = (S) => hpGap(h, S) > 0 || lenBad(h, S).length > 0;
        const before = bad(a), after = bad(b), key = "regel " + rn, o = Q[key] = Q[key] || { ändrar: 0, rätt_efter: 0, nytt_fel: 0, rättat: 0, fel_kvar: 0, ex: [] };
        o.ändrar++;
        if (!before && !after) o.rätt_efter++;
        else if (!before && after) { o.nytt_fel++; if (o.ex.length < 4) o.ex.push(text + " (efter " + k + ") " + x + " " + h.hp + "hp " + h.shape + " före " + a.pts.join("-") + " efter " + b.pts.join("-") + " " + b.len.map((l) => l.join("-")).join("/")); }
        else if (before && !after) o.rättat++;
        else o.fel_kvar++;
      }
    }
  }
  // ---- slutläget: håll, B, par, ess, regler ----
  const K = calls.length, reg = B.shownAfter(calls, d.dealer, K), bud = B.shownAfter(calls, d.dealer, K, false), HD = B.holdAfter(calls, d.dealer, K, reg);
  for (const x of SEATS) {
    const h = hs[x], hset = HD[x] || {};
    for (let s = 0; s < 4; s++) {
      if (!hset[s]) continue;
      let src;
      if (reg[x].len[s][0] >= 4) src = "färg bjuden (minst 4 kort)";
      else if (hset["H" + s]) src = "3NT: objuden färg (H)";
      else if (bud[x].stop && bud[x].stop[s]) src = "motorns eget stopp";
      else src = "upplysningsdubbling / tredje färg";
      hold(src, h.stopper(s), () => text + " | " + x + " håll " + FN[s] + " men " + h.raw[SU[3 - s]]);
    }
    if (hset.B) hold("B: balanserad (4333/4432/5332)", h.balanced, () => text + " | " + x + " B men " + h.shape);
  }
  const A = B.analyse(reg, "S", null, B.finalCap(calls, d.dealer));
  const ns = hs.N.hp + hs.S.hp, ew = hs.E.hp + hs.W.hp;
  for (const [nm, pr, v] of [["N/S", A.pair.pts, ns], ["Ö/V", A.opp.pts, ew]]) {
    misc("par " + nm + ": hp inom raden", inR(v, pr), () => text + " " + nm + " " + v + " rad " + pr.join("-"));
    misc("par " + nm + ": hp inom raden ±3", v >= pr[0] - 3 && v <= pr[1] + 3, () => text + " " + nm + " " + v + " rad " + pr.join("-"));
  }
  const fin = B.finalCap(calls, d.dealer);
  if (fin && fin.side) { const v = hs[fin.side[0]].hp + hs[fin.side[1]].hp; misc("slutbud: parets hp ≤ taket " + fin.cap + " (±1)", v <= fin.cap + 1, () => text + " paret " + v + " tak " + fin.cap); }
  for (let k = 1; k <= K; k++) {
    const ai = B.aceInfo(calls, d.dealer, k);
    if (!ai || !ai.resp) continue;
    const rs = C.partnerOf(ai.seat), tr = ai.trump, cnt = (x) => (tr != null ? hs[x].keycards(tr) : hs[x].aces());
    if (k === K || ai.stage !== "resp") {
      misc("ess: svararens antal stämmer med svaret", ai.opts.indexOf(cnt(rs)) >= 0, () => text + " svarare " + cnt(rs) + " svar " + ai.resp);
      const tot = cnt(ai.seat) + cnt(rs);
      misc("ess: parets antal inom visat spann (" + (tr != null ? "trumf" : "sang") + ", " + ai.stage + ")", tot >= ai.lo && tot <= ai.hi, () => text + " paret " + tot + " spann " + ai.lo + "-" + ai.hi);
    }
  }
  if (g < SAMP) { // slumpens längder (som i webbläsaren: de fyra senaste buden, 2 delar à 40 per form)
    const S = require("../js/budsamp-core.js"), extra = {};
    for (let j = K - 1; j >= Math.max(0, K - 4); j--) {
      const seat = C.nextSeat(d.dealer, j), acc = new Array(S.SHAPES.length).fill(0);
      for (let part = 0; part < 2; part++) S.sampleShapes(O, { calls: calls.slice(0, j + 1), dealer: d.dealer, k: j, per: 40, seed: 77 + part * 7919, part, parts: 2 }).forEach((v, n) => { acc[n] += v; });
      const sum = S.shapeSummary(acc, 40);
      if (sum.share > 0) extra[seat] = { len: sum.len.map((o) => [o.min, o.max]) };
    }
    const A2 = B.analyse(reg, "S", extra, fin), A0 = B.analyse(reg, "S", null, fin);
    for (const x of SEATS) {
      if (calls.every((c, i) => c === "Pass" || C.nextSeat(d.dealer, i) !== x)) continue; // bara platser som bjudit
      const h = hs[x], tight = (a) => a.len[x].reduce((t, l) => t + (l[1] - l[0]), 0);
      misc("slump: verklig längd inom visat spann (med slump)", lenBad(h, { len: A2.len[x] }).length === 0, () => text + " | " + x + " " + h.shape + " visat " + A2.len[x].map((l) => l.join("-")).join("/"));
      misc("slump: verklig längd inom visat spann (utan slump)", lenBad(h, { len: A0.len[x] }).length === 0, () => text + " | " + x);
    }
  }
  const R = B.suitRules(calls, d.dealer, K);
  for (const r of R.reverse) { const h = hs[r.seat]; misc("regel reverse: 16+ hp", h.hp >= 16, () => text + " " + r.seat + " " + h.hp + "hp"); misc("regel reverse: andra färgen minst 4", h.len[r.su] >= 4, () => text + " " + r.seat + " " + h.shape); }
  for (const r of R.third) { const h = hs[r.seat]; misc("regel tredje färg: minst 3 kort", h.len[r.su] >= 3, () => text + " " + r.seat + " " + h.shape); misc("regel tredje färg: håll", h.stopper(r.su), () => text + " " + r.seat + " " + FN[r.su] + " " + h.raw[SU[3 - r.su]]); }
}

// ---- rapport ----
const pct = (a, n) => (n ? (100 * (a || 0) / n).toFixed(1) + " %" : "–");
const tot = { n: 0 }; for (const k in T) for (const f in T[k]) tot[f] = (tot[f] || 0) + T[k][f];
console.log("Givar med bud: " + nAuctions + ", bud (utom pass): " + nBids + ", tid " + ((Date.now() - t0) / 1000).toFixed(0) + " s");
console.log("\n== Budgivarens rad direkt efter budet (alla bud) ==");
console.log("  " + "".padEnd(10) + "hp(f) utanför".padStart(15) + "  varav ≥3 ifrån".padStart(17) + "  längd fel".padStart(12) + "   nya hp-fel".padStart(13) + "  nya längdfel".padStart(14));
for (const v of ["bud", "regler", "visas"]) console.log("  " + v.padEnd(10) + pct(tot["hp_" + v], tot.n).padStart(15) + pct(tot["hp3_" + v], tot.n).padStart(17) + pct(tot["len_" + v], tot.n).padStart(12) + pct(tot["hp_" + v + "_nytt"], tot.n).padStart(13) + pct(tot["len_" + v + "_nytt"], tot.n).padStart(14));
console.log("\n  rutor med lägsta > högsta: " + tot.vänd_ruta + " (" + pct(tot.vänd_ruta, tot.n) + ")");
console.log("\n== Per bud-id (rutan med regler), sorterat efter antal fel; bara id med minst 30 bud ==");
console.log("  " + "bud-id".padEnd(24) + "antal".padStart(7) + "hp(f) fel".padStart(11) + "  ≥3 ifrån".padStart(11) + "  längd fel".padStart(12) + "   (motorns bud ensamt: hp / längd)");
const rows = Object.keys(T).map((k) => ({ k, ...T[k] })).filter((r) => r.n >= 30);
const err = (r) => (r.hp_regler || 0) + (r.len_regler || 0);
rows.sort((a, b) => err(b) - err(a));
for (const r of rows.slice(0, 45)) if (err(r) > 0) console.log("  " + r.k.padEnd(24) + String(r.n).padStart(7) + pct(r.hp_regler, r.n).padStart(11) + pct(r.hp3_regler, r.n).padStart(11) + pct(r.len_regler, r.n).padStart(12) + "      (" + pct(r.hp_bud, r.n) + " / " + pct(r.len_bud, r.n) + ")");
console.log("\n== Varje tumregel för sig (alla platser och lägen, jämfört med bara motorns bud) ==");
for (const k in Q) { const o = Q[k]; console.log("  " + k.padEnd(14) + "ändrar " + String(o.ändrar).padStart(6) + " | rätt " + String(o.rätt_efter).padStart(5) + " | NYTT FEL " + String(o.nytt_fel).padStart(5) + " (" + pct(o.nytt_fel, o.ändrar) + ") | rättat " + o.rättat + " | fel kvar " + o.fel_kvar); }
console.log("\n== Håll och B (slutläget) ==");
for (const k in Hh) console.log("  " + k.padEnd(40) + "n=" + String(Hh[k].n).padStart(6) + "  stämmer " + pct(Hh[k].ok, Hh[k].n));
console.log("\n== Par, ess, regler ==");
for (const k in P) console.log("  " + k.padEnd(62) + "n=" + String(P[k].n).padStart(5) + "  stämmer " + pct(P[k].ok, P[k].n));
console.log("\n== Exempel ==");
const show = (id, k) => { const e = ex[id + "|" + k]; if (e && e.length) console.log("[" + k + "] " + id + "\n    " + e.join("\n    ")); };
for (const id of EXIDS) for (const k of ["hp_regler", "len_regler"]) show(id, k);
for (const r of rows.slice(0, 6)) for (const k of ["hp3_regler", "len_regler"]) show(r.k, k);
for (const k in Q) if (Q[k].ex.length) console.log("[nytt fel " + k + "]\n    " + Q[k].ex.slice(0, 3).join("\n    "));
for (const k in Hh) if (Hh[k].ex.length && Hh[k].ok / Hh[k].n < 0.95) console.log("[håll " + k + "]\n    " + Hh[k].ex.slice(0, 2).join("\n    "));
for (const k in P) if (P[k].ex.length && P[k].ok / P[k].n < 0.95) console.log("[" + k + "]\n    " + P[k].ex.slice(0, 2).join("\n    "));
if (JSONOUT) require("fs").writeFileSync(JSONOUT, JSON.stringify({ N, nAuctions, nBids, tot, T, Q, H: Object.fromEntries(Object.keys(Hh).map((k) => [k, { n: Hh[k].n, ok: Hh[k].ok }])), P: Object.fromEntries(Object.keys(P).map((k) => [k, { n: P[k].n, ok: P[k].ok }])) }, null, 1));
