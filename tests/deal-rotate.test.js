// Kör: node tests/deal-rotate.test.js
// Försvarsläget: givarna vrids ett steg medsols så att datorn (Ö/V) spelar och du (N/S) försvarar.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const E = require("../js/engine.js");
const { rotateDeal, rotateText } = require("../js/deal-rotate.js");

// Texterna
assert.strictEqual(rotateText("Nord öppnar, syd svarar. Öst spelar ut och väst tar."), "Öst öppnar, väst svarar. Syd spelar ut och nord tar.");
assert.strictEqual(rotateText("Nords 4♥ och västs ♠K. Zon NS, ÖV i zonen."), "Östs 4♥ och nords ♠K. Zon ÖV, NS i zonen.");
assert.strictEqual(rotateText("övertrick, överens, Nordsyd"), "övertrick, överens, Nordsyd", "andra ord lämnas");
assert.strictEqual(rotateText("(Nord)"), "(Öst)");

// Alla givar i data/: spelföraren hamnar i Ö/V, händerna följer med, bokens kontrakt går fortfarande att spela
const dir = path.join(__dirname, "../data");
let n = 0;
for (const f of fs.readdirSync(dir).filter((x) => /^[ABCD]\d+\.json$/.test(x)) /* bokgivarna; genererade G-givar har egna tester */) {
  for (const d of JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).deals) {
    const r = rotateDeal(d);
    n++;
    assert.ok("NS".includes(d.answer.declarer), d.id + ": boken har N/S som spelförare");
    assert.ok("EW".includes(r.answer.declarer), d.id + ": datorn spelar efter vridningen");
    assert.deepStrictEqual(r.hands.E, d.hands.N); assert.deepStrictEqual(r.hands.S, d.hands.E);
    assert.deepStrictEqual(r.hands.W, d.hands.S); assert.deepStrictEqual(r.hands.N, d.hands.W);
    assert.strictEqual(r.auction.length, d.auction.length);
    if (r.auction.length) assert.strictEqual(r.auction[0].seat, r.dealer, d.id + ": första budet av den som ger");
    // utspelaren vrids också
    const st0 = E.newPlay({ hands: d.hands, contract: d.answer.contract, declarer: d.answer.declarer });
    const st1 = E.newPlay({ hands: r.hands, contract: r.answer.contract, declarer: r.answer.declarer });
    assert.strictEqual(st1.turn, (st0.turn + 1) & 3, d.id + ": utspelaren vrids också");
  }
}
assert.ok(n >= 200, "alla givar kontrollerade: " + n);
// Originalet ändras inte
const d0 = JSON.parse(fs.readFileSync(path.join(dir, "B1.json"), "utf8")).deals[0], copy = JSON.stringify(d0);
rotateDeal(d0);
assert.strictEqual(JSON.stringify(d0), copy);
console.log("deal-rotate: alla tester gick igenom (" + n + " givar)");
