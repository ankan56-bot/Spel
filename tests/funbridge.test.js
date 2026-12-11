// Budmotorn mot FunBridge-boken (data/H*.json): andelen Nord/Syd-bud där motorn bjuder som boken får inte sjunka.
// Avvikelserna som finns kvar är främst systemskillnader (femkortshögfärg, 1NT–3 i lågfärg som invit m.m.).
const assert = require("assert"), fs = require("fs"), path = require("path");
const O = require("../js/bid/ostord.js");
const MIN = 347; // höj när motorn förbättras
// Bud som rättats mot boken 2026-12-11 och ska ligga kvar: källans giv-id och budgivningen före budet
const FIXED = [
  ["K6-G11", "1D Double Pass 1H Pass"], ["K6-G14", "2H Double 3H"], ["K6-G16", "Pass Pass 1H Double Pass 2C Pass"],
  ["K9-G4", "1NT 2H"], ["K9-G6", "1NT 3D Double Pass"], ["K7-G2", "1S 2H"], ["K7-G6", "1C 3D Pass Pass"], ["K7-G6", "1C 3D Pass Pass Double Pass"],
  ["K7-G8", "1C 1S 2C 2S"], ["K8-G9", "1C 1D Double 2D"], ["K8-G10", "1D 1H Double 2H"], ["K8-G14", "1D 1H Double Pass"],
  ["K8-G15", "Pass Pass 1H 2C Pass Pass"], ["K8-G15", "Pass Pass 1H 2C Pass Pass Double Pass"],
  ["K5-G2", "1D 1H Pass 1S Pass"], ["K5-G4", "1C 1H Pass 2C Pass"], ["K5-G8", "1C 1S Pass 2C Pass"], ["K10-G14", "1D 1H Pass 2D Pass"],
  // Systemval 2026-12-11 och förklaringar från FunBridge
  ["K1-G1", "Pass Pass 1H 2C"], ["K1-G4", "1S 2H"], ["K10-G15", "1H 2C"], ["K9-G1", "1NT 2H"], ["K9-G2", "1NT 2H"], ["K9-G8", "1NT 2H"], ["K9-G5", "1NT 2S"],
  ["K10-G10", "1NT 2S"], ["K4-G11", "1NT Pass"], ["K4-G11", "1NT Pass 3D Pass"], ["K1-G2", "1NT Pass 3D Pass"], ["K10-G11", "2NT Pass 3D Pass"], ["K5-G5", "1S 2D Pass"],
  ["K10-G12", "1D 1H 1S"], ["K10-G12", "1D 1H 1S 2D Pass"], ["NY-K12-G3", "1D Double Pass 1H 1S"], ["NY-K12-G12", "2S Double Pass 3C Pass"], ["NY-K12-G10", "3D"], ["NY-K12-G16", "1S 2D 3S"],
];
const want = new Set(FIXED.map((x) => x.join("|"))), seen = new Set();
let ok = 0, tot = 0;
for (const f of fs.readdirSync(path.join(__dirname, "..", "data")).filter((f) => /^H\d+\.json$/.test(f))) {
  for (const d of JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", f), "utf8")).deals) {
    const calls = [];
    for (const a of d.auction) {
      if (a.seat === "N" || a.seat === "S") {
        tot++;
        const r = O.decide(d.hands[a.seat], calls.slice(), d.dealer), key = d.source.id + "|" + calls.join(" ");
        if (r.call === a.call) ok++;
        if (want.has(key)) { seen.add(key); assert.strictEqual(r.call, a.call, `${key}: boken ${a.call}, motorn ${r.call} (${r.id})`); }
      }
      calls.push(a.call);
    }
  }
}
console.log(`FunBridge: ${ok}/${tot} bud som boken`);
assert.strictEqual(seen.size, want.size, "alla rättade bud hittades inte i boken");
assert.ok(tot >= 290, "för få bud i FunBridge-boken");
assert.ok(ok >= MIN, `budmotorn bjuder som FunBridge i ${ok} bud, minst ${MIN} väntat`);
console.log("funbridge.test.js: ok");
