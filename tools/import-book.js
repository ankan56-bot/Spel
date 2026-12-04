#!/usr/bin/env node
// Konverterar en bokexport (format "bridge_book_B_import") till appens givfiler: en fil per sektion, data/B<n>.json.
// Användning: node tools/import-book.js <export.json> [utkatalog=data]
// Använder blocket "training" (N/S spelar). Se README för givformatet.
const fs = require("fs"), path = require("path");
const SUIT = { "♠": "S", "♡": "H", "♢": "D", "♣": "C" };
const mapCall = (b) => ({ pass: "Pass", X: "Double", XX: "Redouble" }[b] || String(b).toUpperCase());
const clean = (t) => String(t || "").replace(/♡/g, "♥").replace(/♢/g, "♦").replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").trim();

function convertDeal(x) {
  const t = x.training, hands = {};
  for (const seat of "NESW") {
    hands[seat] = {};
    for (const [sym, su] of Object.entries(SUIT)) hands[seat][su] = (t.hands[seat][sym] || "").replace(/-/g, "");
  }
  const fc = t.final_contract;
  return {
    id: x.id, section: x.book_section, board: x.deal_number,
    dealer: t.dealer, vulnerability: t.vulnerability_sv,
    hands,
    auction: t.auction.map((a) => Object.assign({ seat: a.seat, call: mapCall(a.bid) }, a.alert ? { alert: true } : {}, a.annotation ? { annotation: a.annotation } : {})),
    openingLead: t.opening_lead ? t.opening_lead.code : undefined,
    answer: { contract: fc.level + fc.strain, declarer: fc.declarer, doubled: fc.doubled || undefined, explanation: clean(t.texts.budgivning), play: clean(t.texts.spelet) },
    notes: x.notes && x.notes.length ? x.notes.map(clean) : undefined,
    flags: { rotatedToNS: !!x.flags.rotated_to_NS, disturbedBidding: !!x.flags.DUAL_PERSPECTIVE_DISTURBED_BIDDING, misprintCorrected: !!x.flags.book_misprint_corrected, textQuality: x.flags.text_quality },
    source: x.source,
  };
}

function main() {
  const [file, out = "data"] = process.argv.slice(2);
  if (!file) { console.error("Användning: node tools/import-book.js <export.json> [utkatalog]"); process.exit(2); }
  const src = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!/^bridge_book_/.test(src.format || "")) { console.error("Okänt format: " + src.format); process.exit(1); }
  const bySection = new Map();
  for (const d of src.deals) {
    const n = +String(d.book_section).split(":")[1];
    if (!bySection.has(n)) bySection.set(n, []);
    bySection.get(n).push(convertDeal(d));
  }
  fs.mkdirSync(out, { recursive: true });
  for (const [n, deals] of [...bySection].sort((a, b) => a[0] - b[0])) {
    deals.sort((a, b) => a.board - b.board);
    fs.writeFileSync(path.join(out, "B" + n + ".json"), JSON.stringify({ section: "B" + n, source: src.source_file, deals }, null, 1) + "\n");
    console.log("B" + n + ".json: " + deals.length + " givar");
  }
}
main();
