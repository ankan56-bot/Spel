// Kör: node tests/budruta.test.js – budrutan: vad buden hittills har visat, bud för bud (js/budruta.js, ren logik)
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

// Steg 0: allt är öppet
const calls = ["1C", "Pass", "1S", "Pass", "2S", "Pass", "4S", "Pass", "Pass", "Pass"];
const k0 = B.shownAfter(calls, "N", 0);
for (const s of "NESW") { assert.deepStrictEqual(k0[s].pts, [0, 37]); assert.deepStrictEqual(k0[s].len, [[0, 13], [0, 13], [0, 13], [0, 13]]); }

// Bud för bud: ett bud kan bara smalna av, aldrig vidga (för någon plats)
let prev = k0;
for (let k = 1; k <= calls.length; k++) {
  const cur = B.shownAfter(calls, "N", k);
  for (const s of "NESW") {
    assert.ok(cur[s].pts[0] >= prev[s].pts[0] && cur[s].pts[1] <= prev[s].pts[1], `steg ${k} ${s}: poängspannet vidgades`);
    for (let su = 0; su < 4; su++) assert.ok(cur[s].len[su][0] >= prev[s].len[su][0] && cur[s].len[su][1] <= prev[s].len[su][1], `steg ${k} ${s}: längden vidgades`);
  }
  prev = cur;
}

// 1♣ visar minst fyra klöver hos öppnaren; svaret 1♠ visar minst fyra spader hos svararen
const k1 = B.shownAfter(calls, "N", 1), k3 = B.shownAfter(calls, "N", 3);
assert.ok(k1.N.len[0][0] >= 4, "1♣: minst fyra klöver");
assert.ok(k1.N.pts[0] >= 11 && k1.N.pts[1] <= 21, "1♣: öppningsstyrka");
assert.ok(k3.S.len[3][0] >= 4 && k3.S.pts[0] >= 6, "1♠: minst fyra spader och minst 6 hp");
assert.deepStrictEqual(k3.N.pts, k1.N.pts, "öppnarens spann ändras inte av partnerns bud");

/* ---------- Alla fyra händer har 40 hp ---------- */
const R = { N: [0, 37], E: [12, 19], S: [14, 14], W: [0, 37] };
const T = B.tighten(R);
assert.deepStrictEqual(T.N, [0, 14], "partner: 40 − dina 14 − Östs minst 12 = högst 14");
assert.deepStrictEqual(T.W, [0, 14]);
assert.deepStrictEqual(T.E, [12, 19]);
// motsägelse (summan går inte att få ihop): lämnas som den är, inget kraschar
const bad = B.tighten({ N: [30, 37], E: [30, 37], S: [30, 37], W: [30, 37] });
for (const s of "NESW") assert.ok(bad[s][0] <= bad[s][1]);

/* ---------- Motståndarna räknas bort från parets summa ---------- */
// Väst öppnar 1♦ (minst 11 hp). Nord/Syd är ni: ni har högst 40 − 11 = 29, även om ni själva inte har bjudit något
const w = B.shownAfter(["1D"], "W", 1);
assert.ok(w.W.pts[0] >= 11);
const noOwn = B.analyse(w, "S", null);
assert.strictEqual(noOwn.pair.pts[1], 40 - w.W.pts[0], "paret högst 40 − motståndarnas minimum");
assert.strictEqual(noOwn.pair.basis, "visat");
// Med dina egna 14 hp: partner högst 40 − 14 − 11 = 15
const own14 = B.analyse(w, "S", { hp: 14, len: [3, 3, 3, 4] });
assert.strictEqual(own14.partner.calc[1], 40 - 14 - w.W.pts[0]);
assert.strictEqual(own14.pair.pts[1], 40 - w.W.pts[0]);
assert.strictEqual(own14.pair.pts[0], 14, "partner kan ha 0 hp");
assert.strictEqual(own14.pair.basis, "hand");
// Motståndarnas summa kan inte vara större än 40 − dina egna hp − partnerns minimum (hos Väst 11–19 och Öst okänd)
assert.strictEqual(own14.opp.pts[1], 40 - 14, "motstånd högst 26 när du har 14 hp");
assert.strictEqual(own14.opp.pts[0], w.W.pts[0]);
assert.deepStrictEqual(own14.opp.shown, [w.W.pts[0], 40], "visat: Väst minst 11, Öst inget (förklaringen räknar bara det visade)");
for (const hp of [0, 7, 14, 20]) { const x = B.analyse(w, "S", { hp, len: [3, 3, 3, 4] }); assert.ok(x.pair.pts[1] + x.opp.pts[0] <= 40 && x.pair.pts[0] + x.opp.pts[1] >= 40 - 0, `par + motstånd = 40 (${hp} hp)`); }
// Både väst och öst har visat något: båda dras av
const both = { N: C.unknown(), S: C.unknown(), W: { ...C.unknown(), pts: [12, 19] }, E: { ...C.unknown(), pts: [6, 9] } };
assert.strictEqual(B.analyse(both, "S", null).pair.pts[1], 40 - 18, "12 + 6 = 18 hp hos motståndarna");
// Motståndarnas övre gräns ger parets undre: 12–19 och 6–9 ger högst 28, alltså minst 12 hp åt er
assert.strictEqual(B.analyse(both, "S", null).pair.pts[0], 40 - 28);

/* ---------- Färgfit räknas på din hand; sang hos partnern visar minst 2 ---------- */
const nt = B.shownAfter(["1NT", "Pass"], "N", 2); // Nord öppnar 1NT: jämn hand, minst 2 i varje färg
assert.ok(nt.N.bal);
for (let su = 0; su < 4; su++) assert.strictEqual(nt.N.len[su][0], 2, "sang: minst 2 i varje färg");
const f = B.analyse(nt, "S", { hp: 8, len: [1, 2, 3, 7] }); // du har sju spader
assert.strictEqual(f.pair.len[3], 9, "7 spader + partnerns minst 2");
assert.deepStrictEqual(f.pair.fit, [3], "fit i spader");
assert.strictEqual(f.pair.len[0], 3, "1 + 2 klöver är inget fit");
const six = B.analyse(nt, "S", { hp: 8, len: [2, 2, 3, 6] });
assert.strictEqual(six.pair.len[3], 8);
assert.deepStrictEqual(six.pair.fit, [3], "6 + 2 = 8 är fit");
const five = B.analyse(nt, "S", { hp: 8, len: [2, 2, 4, 5] });
assert.deepStrictEqual(five.pair.fit, [], "5 + 2 = 7 är inget fit än");
// 1NT 15–17 + dina 8 hp
assert.deepStrictEqual(f.pair.pts, [23, 25]);
// Utan din hand räknas det du själv har visat
const vis = B.analyse(nt, "S", null);
assert.strictEqual(vis.pair.len[3], 2, "du har inte visat något: bara partnerns minimum");

/* ---------- Med fit hos oss och motståndare som har bjudit ---------- */
const sw = B.shownAfter(["1H", "1S", "2H"], "N", 3); // N 1♥, Ö 1♠, S 2♥ (höjning)
const a = B.analyse(sw, "S", { hp: 9, len: [2, 2, 4, 5] });
assert.ok(a.pair.len[2] >= 8, "4 + partnerns minst 4 hjärter");
assert.ok(a.pair.fit.includes(2));
assert.ok(a.opp.pts[0] >= 10, "Östs överrop 1♠ räknas bort");
assert.ok(a.pair.pts[1] <= 40 - a.opp.pts[0]);

// Ogiltigt steg ger bara okänt, inga fel
assert.doesNotThrow(() => B.shownAfter([], "N", 0));
assert.doesNotThrow(() => B.shownAfter(["Pass"], "E", 1));
assert.doesNotThrow(() => B.analyse(B.shownAfter([], "N", 0), "S", null));

console.log("budruta.test.js: OK");
