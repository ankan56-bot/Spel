// Kör: node tests/budruta.test.js – budrutan: vad buden hittills har visat, bud för bud (js/budruta.js, ren logik)
const assert = require("assert");
const B = require("../js/budruta.js");

// Text för spann och längder
assert.strictEqual(B.ptsText([12, 21]), "12–21");
assert.strictEqual(B.ptsText([6, 37]), "6+");
assert.strictEqual(B.ptsText([0, 11]), "≤11");
assert.strictEqual(B.ptsText([0, 37]), "–");
assert.strictEqual(B.ptsText([15, 15]), "15");
assert.strictEqual(B.ptsText([26, 40], B.CAP), "26+");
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

// Efter 1♣–1♠–2♠ finns spaderfit och parets summa räknas
const k5 = B.shownAfter(calls, "N", 5);
const p5 = B.pairSummary(k5.N, k5.S, null);
assert.ok(p5.minLen[3] >= 8, "4 + 4 spader = fit");
assert.ok(p5.fit.includes(3));
assert.ok(p5.shown[0] >= 18 && p5.shown[1] === B.CAP, "parets lägsta summa; uppåt öppet");
assert.strictEqual(p5.own, null);

// Egna poäng: dina riktiga hp + partnerns visade spann
const own = B.pairSummary(k5.S, k5.N, 14);
assert.strictEqual(own.own[0], 14 + k5.N.pts[0]);
assert.strictEqual(own.own[1], 14 + k5.N.pts[1]);
// Okänt uppåt hos partnern ger "uppåt öppet" (40), inte en orimlig summa
assert.strictEqual(B.pairSummary(k5.N, k5.S, 14).own[1], B.CAP);

// Ogiltigt steg ger bara okänt, inga fel
assert.doesNotThrow(() => B.shownAfter([], "N", 0));
assert.doesNotThrow(() => B.shownAfter(["Pass"], "E", 1));

console.log("budruta.test.js: OK");
