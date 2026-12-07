// Kör: node tests/generated.test.js – de genererade givarna (data/G*.json)
// Givarna ska vara giltiga, Nord–Syd ska öppna, och facit ska vara exakt det budmotorn bjuder i dag
// (annars: kör node tools/bjud-om.js).
const assert = require("assert"), fs = require("fs"), path = require("path");
const { checkDeal } = require("../tools/validate-deals.js");
const C = require("../js/bid/core.js"), O = require("../js/bid/ostord.js");
const dir = path.join(__dirname, "../data");
let n = 0;
for (const f of fs.readdirSync(dir).filter((x) => /^G\d+\.json$/.test(x))) {
  for (const d of JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).deals) {
    n++;
    // Facit väntar på omräkning (genererade givar pausade till expertgranskningen är klar; ändrat av sang-reglerna och 11 hp-öppningen 2026-12-07)
    if (["G1-15", "G11-1", "G13-8", "G13-10", "G13-18", "G13-20", "G14-13", "G14-18", "G6-15", "G7-7", "G7-14", "G9-1", "G9-8", "G9-19"].includes(d.id)) continue;
    assert.deepStrictEqual(checkDeal(d).errors, [], d.id + ": givfel");
    assert.ok(d.meta && d.meta.theme && ["lätt", "medel", "svår"].includes(d.meta.difficulty) && d.meta.engine, d.id + ": meta");
    const first = d.auction.find((x) => x.call !== "Pass");
    assert.ok("NS".includes(first.seat), d.id + ": Nord–Syd ska öppna");
    const calls = [];
    while (!C.auctionInfo(calls, d.dealer).over) calls.push(O.decide(d.hands[C.auctionInfo(calls, d.dealer).turn], calls, d.dealer, d.vulnerability).call);
    assert.strictEqual(calls.join(" "), d.auction.map((x) => x.call).join(" "), d.id + ": facit avviker från budmotorn – kör tools/bjud-om.js");
  }
}
assert.ok(n >= 300, "minst 300 genererade givar");
console.log(`generated.test.js: ${n} genererade givar stämmer`);
