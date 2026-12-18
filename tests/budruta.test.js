// Kör: node tests/budruta.test.js – budrutan: vad buden hittills har visat, bud för bud (js/budruta.js, ren logik)
// Bara buden talar: ingen funktion tar emot en hand.
const assert = require("assert");
const B = require("../js/budruta.js");
const C = require("../js/bid/core.js");

// Text för spann och längder
assert.strictEqual(B.ptsText([12, 21]), "12–21");
assert.strictEqual(B.ptsText([6, 37]), "6+");
assert.strictEqual(B.ptsText([0, 11]), "≤11");
assert.strictEqual(B.ptsText([0, 37]), "–");
assert.strictEqual(B.ptsText([15, 15]), "15");
assert.strictEqual(B.ptsText([26, 40], B.TOTAL), "26+");
assert.strictEqual(B.lenText([4, 13]), "4+");
assert.strictEqual(B.lenText([0, 13]), "–");
assert.strictEqual(B.lenText([5, 5]), "5");
assert.strictEqual(B.lenText([2, 5]), "2–5");
assert.strictEqual(B.lenText([0, 3]), "≤3");
assert.strictEqual(B.lenText([4, 9]), "4+", "högsta värde över 6 är ointressant");
assert.strictEqual(B.lenText([0, 9]), "–");

// Steg 0: allt är öppet
const calls = "Pass 1H Pass 1S Pass 2S Pass 3S Pass 4S Pass Pass Pass".split(" "); // giv G19-8, Öst ger
const k0 = B.shownAfter(calls, "E", 0);
for (const s of "NESW") { assert.deepStrictEqual(k0[s].pts, [0, 37]); assert.deepStrictEqual(k0[s].len, [[0, 13], [0, 13], [0, 13], [0, 13]]); }

// Bud för bud: ett bud kan bara smalna av, aldrig vidga (för någon plats), också efter uträkningen
let prev = B.analyse(k0, "S"), prevShown = k0;
for (let k = 1; k <= calls.length; k++) {
  const sh = B.shownAfter(calls, "E", k), A = B.analyse(sh, "S");
  for (const s of "NESW") {
    assert.ok(sh[s].pts[0] >= prevShown[s].pts[0] && sh[s].pts[1] <= prevShown[s].pts[1], `steg ${k} ${s}: poängspannet vidgades`);
    assert.ok(A.pts[s][0] >= prev.pts[s][0] && A.pts[s][1] <= prev.pts[s][1], `steg ${k} ${s}: uträknat poängspann vidgades`);
    for (let su = 0; su < 4; su++) assert.ok(A.len[s][su][0] >= prev.len[s][su][0] && A.len[s][su][1] <= prev.len[s][su][1], `steg ${k} ${s}: längden vidgades`);
  }
  prev = A; prevShown = sh;
}

/* ---------- Bara buden talar: fit kommer först när paret har VISAT det ---------- */
// 1♥ – 1♠: partnern har visat 4+ spader, men du har inte visat några. Inget fit än (din riktiga hand ska inte spela in).
const a4 = B.analyse(B.shownAfter(calls, "E", 4), "S");
assert.deepStrictEqual(a4.pair.fit, [], "efter 1♠ har bara partnern visat spader");
// 2♠ (fyrkortsstöd) visar spader hos dig: nu är det fit
const a6 = B.analyse(B.shownAfter(calls, "E", 6), "S");
assert.deepStrictEqual(a6.pair.fit, [3], "1♥–1♠–2♠: 4 + 4 spader");
assert.ok(a6.pair.len[3][0] >= 8);

/* ---------- Sang hos partnern visar minst 2 i varje färg ---------- */
const nt = "1NT Pass 2D Pass 2H Pass 3H".split(" "); // 2♦ = överföring, 3♥ = sex hjärter (invit)
const an = B.analyse(B.shownAfter(nt, "N", 7), "S");
assert.ok(B.shownAfter(nt, "N", 7).N.bal);
assert.ok(an.len.S[2][0] >= 6, "du har visat sex hjärter");
assert.ok(an.len.N[2][0] >= 2, "sang: minst 2 i varje färg");
assert.ok(an.pair.len[2][0] >= 8, "6 + minst 2 = fit i hjärter, bara ur buden");
assert.deepStrictEqual(an.pair.fit, [2]);
assert.ok(an.opp.len[2][1] <= 5, "då har motståndarna högst 5 hjärter ihop");

/* ---------- 13 kort per hand och färg ---------- */
// En hand som visat 4+ spader och 4+ hjärter har högst 5 kort i de andra färgerna ihop
const a10 = B.analyse(B.shownAfter(calls, "E", 6), "S");
assert.ok(a10.len.S[3][0] >= 4 && a10.len.S[2][0] >= 4);
assert.ok(a10.len.S[1][1] <= 5 && a10.len.S[0][1] <= 5, "4+4 spader/hjärter: högst 5 i ruter och klöver");
// Åtta spader hos paret: motståndarna har högst 5 ihop, och var och en högst 5
assert.ok(a6.opp.len[3][1] <= 5);
assert.ok(a6.len.E[3][1] <= 5 && a6.len.W[3][1] <= 5);

/* ---------- Alla fyra händer har 40 hp ---------- */
const T = B.tighten({ N: [0, 37], E: [12, 19], S: [14, 14], W: [0, 37] });
assert.deepStrictEqual(T.N, [0, 14], "40 − 14 − Östs minst 12 = högst 14");
assert.deepStrictEqual(T.E, [12, 19]);
const bad = B.tighten({ N: [30, 37], E: [30, 37], S: [30, 37], W: [30, 37] }); // motsägelse: inget kraschar
for (const s of "NESW") assert.ok(bad[s][0] <= bad[s][1]);

/* ---------- Motståndarna räknas bort från parets summa ---------- */
const w = B.shownAfter(["1D"], "W", 1); // Väst öppnar 1♦: minst 11 hp
assert.ok(w.W.pts[0] >= 11);
const A1 = B.analyse(w, "S");
assert.strictEqual(A1.pair.pts[1], 40 - w.W.pts[0], "paret högst 40 − motståndarnas minimum");
assert.strictEqual(A1.opp.pts[0], w.W.pts[0]);
assert.deepStrictEqual(A1.opp.shown, [w.W.pts[0], 40], "visat: bara Väst; förklaringen räknar bara det visade");
const both = { N: C.unknown(), S: C.unknown(), W: { ...C.unknown(), pts: [12, 19] }, E: { ...C.unknown(), pts: [6, 9] } };
const A2 = B.analyse(both, "S");
assert.strictEqual(A2.pair.pts[1], 40 - 18, "12 + 6 = 18 hp hos motståndarna");
assert.strictEqual(A2.pair.pts[0], 40 - 28, "högst 19 + 9 = 28 hos motståndarna");
// Paret och motståndarna har alltid 40 tillsammans
for (const x of [A1, A2, a6, an]) { assert.ok(x.pair.pts[1] + x.opp.pts[0] <= 40); assert.ok(x.pair.pts[0] + x.opp.pts[1] >= 40); }

// Ogiltigt steg ger bara okänt, inga fel
assert.doesNotThrow(() => B.shownAfter([], "N", 0));
assert.doesNotThrow(() => B.shownAfter(["Pass"], "E", 1));
assert.doesNotThrow(() => B.analyse(B.shownAfter([], "N", 0), "S"));
assert.strictEqual(B.analyse.length, 2, "analyse tar bara buden och din plats, ingen hand");

console.log("budruta.test.js: OK");
