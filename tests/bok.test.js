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
  ["D4-8", 7, "4H", "10 hp mittemot hopp i egen färg (invit): utgång"],
  ["D5-2", 8, "4S", "dubbelton mittemot hopp i egen sexkortsfärg: utgång"],
  ["D5-6", 8, "3NT", "håll i objudna färger: 3NT i stället för lågfärg"],
  ["D5-8", 7, "4H", "1♥–1♠–2♣ visar femkorts hjärter: trekortsstöd räcker"],
  ["D8-1", 5, "2S", "efter 1NT-inkliv fullföljs överföringen"],
];
let fail = 0;
for (const [id, i, want, why] of CASES) {
  const f = JSON.parse(fs.readFileSync(path.join(__dirname, "../data", id.split("-")[0] + ".json"), "utf8"));
  const d = f.deals.find((x) => x.id === id), auc = d.auction.map((a) => a.call);
  if (auc[i] !== want) { console.error(`${id}[${i}]: facit är ${auc[i]}, inte ${want} – kontrollera testet`); fail++; continue; }
  const r = O.decide(d.hands[d.auction[i].seat], auc.slice(0, i), d.dealer, d.vulnerability);
  if (r.call !== want) { console.error(`${id}[${i}]: motorn ${r.call} (${r.id}), bok ${want} – ${why}`); fail++; }
}
if (fail) { console.error(`bok.test.js: ${fail} fel`); process.exit(1); }
console.log(`bok.test.js: ${CASES.length} rättade bokfall stämmer`);

// Grundkurs B (bok D), teoriexempel som stämmer med systemet – hand, budgivning (giv N), förväntat bud
const TEORI = [
  [["T3", "92", "J852", "K8732"], ["1D", "Double", "Pass"], "2C", "UD: svag hand bjuder längsta färgen"],
  [["A9872", "A65", "83", "Q75"], ["1H", "Double", "Pass"], "3S", "UD: hopp med femkortsfärg"],
  [["KQ63", "82", "AQ52", "K42"], ["1H", "Double", "Pass", "3S", "Pass"], "4S", "UD: dubblaren accepterar med 16"],
  [["AKQT", "8", "AQ5", "AKJ72"], ["2C", "Pass", "2D", "Pass"], "3C", "2♣: lång klöver"],
  [["AQ", "AKJ3", "AJT9", "A43"], ["2C", "Pass", "2D", "Pass"], "2NT", "2♣: 22–24 jämn"],
  [["K7", "AQT", "AKQT2", "AK4"], ["2C", "Pass", "2D", "Pass"], "3NT", "2♣: 25–27 jämn"],
  [["AKQ64", "4", "AJ7", "AK65"], ["2C", "Pass", "2D", "Pass"], "2S", "2♣: visar spader"],
  [["J85", "K62", "8652", "A64"], ["2C", "Pass", "2D", "Pass", "2H", "Pass"], "3H", "2♣: stöd med 7+"],
];
for (const [hh, calls, want, why] of TEORI) {
  const r = O.decide({ S: hh[0], H: hh[1], D: hh[2], C: hh[3] }, calls, "N");
  if (r.call !== want) { console.error(`teori: ${why}: motorn ${r.call} (${r.id}), bok ${want}`); process.exitCode = 1; }
}
console.log(`bok.test.js: ${TEORI.length} teoriexempel ur bok D stämmer`);

// Grundkurs B, del 2 (kapitel 1–7 och 11): övningshänder som stämmer med systemet (tests/fixtures/bok-d-teori2.json).
// Sju övningar skiljer sig av systemskäl och ingår inte: 1a (fyrkortshögfärg), 2a (femkortshögfärg), 2h/2j (essfrågans skala),
// 2 ex 1 (1♣ lovar fyra kort → Stenberg), 11j (3♥ invit med 16 stp enligt intervallet) och 5k (pass på 1♠ med trekortsstöd).
// Del 3 (kapitel 8–10): tests/fixtures/bok-d-teori3.json. Utanför: inkliv 10–16/sexkort på tvåläget (8b, 8c – öppen fråga),
// svar på inkliv och UD med NS-intervall (8h, 8i, 8 ex 1, 9g, 9 ex 3), 2♣ med 19 hp (10-5), Herbert (10 ex 6), slambedömning och essfrågans skala (10 ex 7).
const T2 = require("./fixtures/bok-d-teori2.json").concat(require("./fixtures/bok-d-teori3.json"));
for (const t of T2) {
  const r = O.decide({ S: t.hand[0], H: t.hand[1], D: t.hand[2], C: t.hand[3] }, t.calls, t.dealer || "N");
  if (r.call !== t.want) { console.error(`teori del 2 ${t.ex}: motorn ${r.call} (${r.id}), bok ${t.want}`); process.exitCode = 1; }
}
console.log(`bok.test.js: ${T2.length} övningshänder ur Grundkurs B del 2–3 stämmer`);
