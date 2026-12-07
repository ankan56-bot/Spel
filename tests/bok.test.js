/* Bokgivar där budmotorn rättats efter jämförelsen med bokens facit (tools/bokjamforelse.js, 2026-12-07).
   Varje rad: giv, index i budgivningen, budet motorn ska ge där (bokens facit). */
const fs = require("fs"), path = require("path");
const O = require("../js/bid/ostord.js");
const CASES = [
  ["B11-1", 5, "Pass", "partnern har bjudit utgång efter upplysningsdubbling – inte 5♠"],
  ["B10-7", 7, "Pass", "partnern har bjudit 4♥ – inte 5♥"],
  ["C10-5", 8, "Pass", "partnern har bjudit 5♦ – inte 6♦ med 2 hp"],
  ["B10-4", 6, "Pass", "spärröppnaren bjuder inte igen"],
  ["A8-3", 8, "Pass", "partnerns preferens till öppnarens färg räcker"],
  ["C9-3", 3, "3NT", "11 hp mittemot 2NT-inkliv: 3NT"],
  ["C10-2", 2, "4H", "17 hp och stöd mittemot svag tvåa: 4♥"],
  ["B9-5", 8, "3S", "fyrkortshögfärg före 3NT i utgångskrav"],
  ["A11-1", 2, "1S", "femkorts högfärg: inkliv i stället för upplysningsdubbling"],
  ["B8-5", 2, "1H", "femkorts högfärg: inkliv i stället för upplysningsdubbling"],
  ["B7-1", 2, "1S", "femkortsfärg efter 1♣-(1♦): naturligt 1♠, inte dubbelt (STÖRD 14.2)"],
  ["C6-4", 2, "2D", "1♥-(1♠): naturligt 2♦ med femkortsfärg och 13 hp (STÖRD 14.2)"],
  ["A11-3", 3, "2NT", "balanserad med håll efter lågfärgsinkliv: 2NT"],
  ["B6-8", 6, "3NT", "20 hp balanserad efter 1♠–1NT: 3NT"],
  ["B11-2", 2, "4S", "17 hp mittemot 3♠-spärr: 4♠"],
  ["B11-7", 1, "4H", "sexkorts hjärter och 15 hp över 3♠: 4♥"],
  ["C6-4", 3, "Pass", "3 hp: ingen konkurrens som första bud"],
];
let fail = 0;
for (const [id, i, want, why] of CASES) {
  const f = JSON.parse(fs.readFileSync(path.join(__dirname, "../data", id.split("-")[0] + ".json"), "utf8"));
  const d = f.deals.find((x) => x.id === id), auc = d.auction.map((a) => a.call);
  if (auc[i] !== want) { console.error(`${id}[${i}]: facit är ${auc[i]}, inte ${want} – kontrollera testet`); fail++; continue; }
  const r = O.decide(d.hands[d.auction[i].seat], auc.slice(0, i), d.dealer);
  if (r.call !== want) { console.error(`${id}[${i}]: motorn ${r.call} (${r.id}), bok ${want} – ${why}`); fail++; }
}
if (fail) { console.error(`bok.test.js: ${fail} fel`); process.exit(1); }
console.log(`bok.test.js: ${CASES.length} rättade bokfall stämmer`);
