// Jämför datorns utspelsregler (js/play-rules.js) med bokens utspel i givfilerna.
// Kör: node tools/check-leads.js [data/B1.json …]   (utan filer: alla i data/)   --alla visar även träffarna
const fs = require("fs"), path = require("path");
const E = require("../js/engine.js"), R = require("../js/play-rules.js");

const args = process.argv.slice(2), all = args.includes("--alla");
let files = args.filter((a) => !a.startsWith("--"));
if (!files.length) files = fs.readdirSync(path.join(__dirname, "../data")).filter((f) => f.endsWith(".json")).map((f) => path.join(__dirname, "../data", f));

let n = 0, same = 0, sameSuit = 0;
const misses = [];
for (const f of files) {
  for (const d of JSON.parse(fs.readFileSync(f, "utf8")).deals) {
    const a = d.answer || {};
    if (!d.openingLead || !a.contract || !a.declarer) continue;
    let ct;
    try { ct = E.parseContract(a.contract); } catch (e) { continue; }
    const leader = (E.seatIndex(a.declarer) + 1) & 3;
    const hand = E.parseHand(d.hands[E.SEATS[leader]]);
    const c = R.openingLead(hand, ct.trump, d.auction, leader), mine = E.cardName(c), book = d.openingLead.toUpperCase();
    n++;
    if (mine === book) same++;
    if (mine[0] === book[0]) sameSuit++;
    if (mine !== book || all) misses.push(`${d.id.padEnd(7)} ${a.contract.padEnd(4)} bok ${book}  dator ${mine}  (${c.why})  ${"SHDC".split("").map((s) => s + ":" + (d.hands[E.SEATS[leader]][s] || "–")).join(" ")}`);
  }
}
console.log(misses.join("\n"));
console.log(`\n${n} utspel: samma kort ${same} (${Math.round(100 * same / n)} %), samma färg ${sameSuit} (${Math.round(100 * sameSuit / n)} %)`);
