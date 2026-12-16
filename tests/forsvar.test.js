// Kör: node tests/forsvar.test.js – försvarsgivarna (data/F*.json): giltiga givar, rätt utspel finns i utspelarens hand
// och bokens text (answer.play) finns. Själva double dummy-resultatet räknas av tools/forsvar-gen.js.
const assert = require("assert"), fs = require("fs"), path = require("path");
const { checkDeal } = require("../tools/validate-deals.js");
const E = require("../js/engine.js");
const dir = path.join(__dirname, "../data");
let n = 0;
for (const f of fs.readdirSync(dir).filter((x) => /^F\d+\.json$/.test(x))) {
  for (const d of JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).deals) {
    n++;
    assert.deepStrictEqual(checkDeal(d).errors, [], d.id + ": givfel");
    const fv = d.meta.forsvar;
    assert.ok(fv && fv.allKillers.length >= 1 && fv.allKillers.length <= 4, d.id + ": försvarsdata saknas");
    assert.strictEqual(fv.computer.declTricks, fv.need, d.id + ": datorns utspel ska ge kontraktet på pricken");
    assert.ok("NS".includes(d.answer.declarer), d.id + ": Nord–Syd ska spela");
    const lead = E.parseCard(d.openingLead), hand = E.parseHand(d.hands[fv.leader]);
    assert.ok(hand[lead.suit] >> lead.rank & 1, d.id + ": rätt utspel finns inte i utspelarens hand");
    assert.ok(d.answer.play && d.answer.play.includes("straffar kontraktet"), d.id + ": text saknas");
  }
}
assert.ok(n >= 19, "för få försvarsgivar: " + n);
console.log("forsvar.test.js: " + n + " givar ok");
