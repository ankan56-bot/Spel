// Kör: node tests/validate.test.js
const assert = require("assert");
const { checkDeal } = require("../tools/validate-deals.js");
const deals = require("./fixtures/gamla-B4.json").deals;
const clone = (x) => JSON.parse(JSON.stringify(x));

assert.deepStrictEqual(checkDeal(deals[0]).errors, [], "B4-3 ska vara felfri");
assert.ok(checkDeal(deals[1]).warnings.some((w) => w.includes("S tillsammans")), "B4-4: för få trumf");
assert.ok(checkDeal(deals[1]).warnings.some((w) => w.includes("utspelet")), "B4-4: utspelet saknas hos utspelaren");

let d = clone(deals[0]); d.hands.N.S = "AJ8";
assert.ok(checkDeal(d).errors.some((e) => e.includes("N har 12 kort")), "12 kort");
d = clone(deals[0]); d.hands.E.S = "AQ743"; // ess dubbleras
assert.ok(checkDeal(d).errors.some((e) => e.includes("både")), "dubblett");
d = clone(deals[0]); d.hands.N.D = "1";
assert.ok(checkDeal(d).errors.some((e) => e.includes("ogiltig valör")), "ogiltig valör");
d = clone(deals[0]); d.answer.contract = "4S";
assert.ok(checkDeal(d).errors.some((e) => e.includes("facit")), "facit mot budgivning");
d = clone(deals[0]); d.auction[2].call = "1C";
assert.ok(checkDeal(d).errors.some((e) => e.includes("inte högre")), "underbud");
d = clone(deals[0]); d.auction.pop();
assert.ok(checkDeal(d).errors.some((e) => e.includes("inte avslutad")), "oavslutad budgivning");
d = clone(deals[0]); d.auction[1].seat = "E";
assert.ok(checkDeal(d).errors.some((e) => e.includes("tur")), "fel plats i budgivningen");
d = clone(deals[0]); d.auction[1].call = "Double"; // Väst dubblar sin egen sida? nej – Syd bjöd, Väst är motståndare: lagligt
assert.ok(!checkDeal(d).errors.some((e) => e.includes("otillåten")), "dubbling av motståndarna är lagligt");
d = clone(deals[0]); d.auction[2].call = "Double"; // Nord dubblar sin egen partner
assert.ok(checkDeal(d).errors.some((e) => e.includes("otillåten dubbling")), "dubbling av eget bud");
console.log("OK – givkontrollen fungerar");
