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

// Slutbudet sätter ett tak (tumregel): delkontrakt 25, utgång 32, lilla slam 36, storslam inget
const fc = (s, d) => B.finalCap(s.split(" "), d);
assert.strictEqual(fc("1NT Pass 2C Pass 2D Pass 3S Pass 4S Pass Pass Pass", "S").cap, 32, "4♠ är utgång");
assert.strictEqual(fc("1H Pass 2H Pass Pass Pass", "N").cap, 25, "2♥ är delkontrakt");
assert.strictEqual(fc("1C Pass 4C Pass Pass Pass", "N").kind, "part", "4♣ är delkontrakt");
assert.strictEqual(fc("1C Pass 5C Pass Pass Pass", "N").kind, "game", "5♣ är utgång (lågfärg)");
assert.strictEqual(fc("1H Pass 3H Pass Pass Pass", "N").kind, "part", "3♥ är delkontrakt");
assert.strictEqual(fc("1NT Pass 3NT Pass Pass Pass", "N").kind, "game", "3NT är utgång");
assert.strictEqual(fc("1S Pass 6S Pass Pass Pass", "N").cap, 36, "6♠ lilla slam");
assert.strictEqual(fc("1S Pass 7S Pass Pass Pass", "N"), null, "storslam: inget tak");
assert.strictEqual(fc("1S Pass 2S Pass 3S", "N"), null, "budgivningen är inte slut");
assert.strictEqual(fc("1S Double Pass Pass Pass", "N"), null, "ingen budgivning utan kontrakt är inget tak");
assert.strictEqual(fc("1S Pass 4S Double Pass Pass Pass", "N"), null, "dubblat: inget tak");
const g13 = "1NT Pass 2C Pass 2D Pass 3S Pass 4S Pass Pass Pass".split(" "), f13 = B.finalCap(g13, "S");
const af = B.analyse(B.shownAfter(g13, "S", 12), "S", null, f13);
assert.ok(af.pair.pts[1] <= 32, "paret högst 32 efter 4♠: " + af.pair.pts);
assert.ok(af.opp.pts[0] >= 8, "motståndarna minst 8: " + af.opp.pts);
const ao = B.analyse(B.shownAfter(g13, "S", 12), "W", null, f13); // sett från motståndarna
assert.ok(ao.opp.pts[1] <= 32 && ao.pair.pts[0] >= 8, "motståndarnas slutbud ger ert minimum");
assert.strictEqual(B.analyse.length, 2, "tillvalsparametrar räknas inte");
assert.ok(af.pts.N[1] <= 17, "Nord högst 32 − 15 = 17: " + af.pts.N);
const noFin = B.analyse(B.shownAfter(g13, "S", 12), "S");
assert.ok(noFin.pts.N[1] > 17, "utan slutbud ingen sänkning");
console.log("Slutbudets tak: OK");

// Håll: visade färger (minst 4 kort, tvåfärgare ger båda) + motorns egna stopp; sang fyller inte upp
{
  const hs = (str, d) => { const c = str.split(" "); return B.holdAfter(c, d, c.length, B.shownAfter(c, d, c.length)); };
  const keys = (o) => Object.keys(o).filter((q) => /^\d$/.test(q)).map(Number).sort().join("");
  let h = hs("Pass 1H Pass 1S Pass 2S", "E");
  assert.strictEqual(keys(h.S), "23", "Syd: ♥ och ♠ (2=♥, 3=♠)");
  assert.strictEqual(keys(h.N), "3");
  assert.strictEqual(keys(h.E), ""); assert.strictEqual(keys(h.W), "");
  h = hs("1NT Pass 2C Pass 2D Pass 3S Pass 4S", "S");
  assert.strictEqual(keys(h.S), "", "1NT visar inget håll i sig");
  h = hs("1D Pass 1S Pass 2NT", "S");
  assert.strictEqual(keys(h.S), "1", "2NT: bara ♦ (egen färg), inga färger fylls i");
  assert.ok(h.S.B, "naturligt 2NT ger B (balanserad)");
  h = hs("Pass 1S Pass 2C Pass 2NT Pass 3NT", "W");
  assert.strictEqual(keys(h.S), "012", "3NT: ♣ (egen) + objudna ♦ ♥");
  assert.strictEqual(keys(h.N), "3", "Nords 2NT: ♠ + B");
  assert.ok(h.N.B, "Nord: B");
  h = hs("1H 2C Pass 2NT Pass 3NT", "W");
  assert.ok(h.S[2], "motorns stopp i ♥ (2NT över 2♣) visas");
}
console.log("håll ok");

// Upplysningsdubbling: minst 3 i objudna färger, högst 3 (efter spärr 2) i färgen som dubblas, håll i de objudna
{
  const run = (str, d) => { const c = str.split(" "); const sh = B.shownAfter(c, d, c.length); return { sh, hold: B.holdAfter(c, d, c.length, sh) }; };
  let r = run("1H Double", "S");
  assert.deepStrictEqual(r.sh.W.len, [[3, 13], [3, 13], [0, 3], [3, 13]], "1♥ dubblat: ♥ högst 3, övriga minst 3");
  assert.strictEqual(r.sh.W.pts[0], 12);
  assert.strictEqual(Object.keys(r.hold.W).sort().join(""), "013", "håll i objudna: ♣ ♦ ♠");
  r = run("2S Double", "S");
  assert.deepStrictEqual(r.sh.W.len[3], [0, 2], "efter spärr högst 2 i färgen");
  r = run("1H Pass 1S Double", "S");
  assert.deepStrictEqual(r.sh.E.len[0], [3, 13]); assert.deepStrictEqual(r.sh.E.len[1], [3, 13]);
  assert.strictEqual(B.takeouts(["1H", "Pass", "1S", "Double"], "S", 4).length, 1);
  assert.strictEqual(B.takeouts(["1H", "Pass", "1S", "Pass"], "S", 4).length, 0);
  // stark hand som bjuder igen (17+) tar bort kravet på 3 kort och håll i objudna
  r = run("Pass 1H Double Pass 1S Pass 2D Pass 3D Pass Pass Pass", "W"); // Öst dubblar, bjuder sedan egen färg med 17+
  assert.ok(r.sh.E.pts[0] >= 17, "stark hand avslöjad");
  assert.strictEqual(r.sh.E.len[0][0], 0, "kravet på 3+ i objuden ♣ tas bort");
  assert.ok(!r.hold.E[0] || r.sh.E.len[0][0] >= 4, "inget håll i objudna efter stark avslöjad hand");
}
console.log("dubbling ok");

// Utgångskrav utan egen poänggräns: partnerns minimum + bjudarens minimum = 25 (högst 12)
{
  const c = "1NT Pass 2D Pass 2H Pass 3C".split(" ");
  const sh = B.shownAfter(c, "S", c.length);
  assert.strictEqual(sh.N.pts[0], 10, "3♣ efter överföring: minst 10 (15 + 10 = 25)");
  assert.strictEqual(B.shownAfter(c, "S", c.length, false).N.pts[0], 0, "utan tumregeln: inget minimum bjudet");
}
console.log("utgångskrav ok");

// Essfråga: skala och gränser
{
  const a = (str, d) => { const c = str.split(" "); return B.aceInfo(c, d || "N", c.length); };
  assert.strictEqual(a("1S Pass 3S Pass 4NT").stage, "ask");
  let r = a("1S Pass 3S Pass 4NT Pass 5H");
  assert.ok(r.trump === 3 && r.total === 5 && r.lo === 2 && r.hi === 5, "trumf: svar 5♥ = 2 av 5, paret minst 2");
  r = a("1S Pass 3S Pass 4NT Pass 5H Pass Pass Pass");
  assert.ok(r.lo === 2 && r.hi === 3, "stannar på 5: högst 3 av 5");
  r = a("1S Pass 3S Pass 4NT Pass 5H Pass 6S Pass Pass Pass");
  assert.ok(r.lo === 4 && r.hi === 5, "6: minst 4 av 5");
  r = a("1NT Pass 3NT Pass 4NT Pass 5D Pass 6NT");
  assert.ok(r.trump === null && r.total === 4 && r.lo === 3, "sang: 5♦ = 1 ess, 6NT = minst 3 av 4");
  r = a("1NT Pass 3NT Pass 4NT Pass 5H Pass Pass");
  assert.ok(r.lo === 2 && r.hi === 2, "sang: stannar efter 2 ess");
  assert.strictEqual(a("1S Pass 2S Pass 3S Pass 4S"), null, "ingen essfråga");
  console.log("essfråga ok");
}

// Reverse och tredje färg
{
  const c = "Pass Pass Pass 1D Pass 2D Pass 2S Pass 2NT Pass 3C Pass 3NT Pass Pass Pass".split(" ");
  let sh = B.shownAfter(c, "W", 8);
  assert.ok(sh.S.pts[0] >= 16 && sh.S.len[3][0] >= 4, "reverse efter höjning: 16+ hp, andra färgen minst 4");
  sh = B.shownAfter(c, "W", 12);
  assert.strictEqual(sh.S.len[0][0], 3, "tredje färgen: minst 3 kort");
  assert.ok(B.holdAfter(c, "W", 12, sh).S[0], "tredje färgen lovar håll");
  assert.strictEqual(B.shownAfter(c, "W", 12, false).S.len[0][0], 4, "motorns eget värde är 4");
  console.log("reverse och tredje färg ok");
}

// Omvända spann från motorn (invit): bara miniminivån gäller
{
  const c = "Pass 1C 2D Pass 2S Pass 3D Pass 3S".split(" ");
  const sh = B.shownAfter(c, "N", c.length);
  for (const x of ["N", "E", "S", "W"]) assert.ok(sh[x].pts[0] <= sh[x].pts[1], "spannet får inte vara omvänt: " + x + " " + sh[x].pts);
  console.log("omvända spann ok");
}

