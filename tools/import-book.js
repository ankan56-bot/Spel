#!/usr/bin/env node
// Konverterar en bokexport (format "bridge_book_B_import") till appens givfiler: en fil per sektion, data/B<n>.json.
// Användning: node tools/import-book.js <export.json> [utkatalog=data]
// Använder blocket "training" (N/S spelar). Se README för givformatet.
const fs = require("fs"), path = require("path");
const SUIT = { "♠": "S", "♡": "H", "♢": "D", "♣": "C" };
const mapCall = (b) => ({ pass: "Pass", X: "Double", XX: "Redouble" }[b] || String(b).toUpperCase());
// Rensar OCR-text: bokens symboler, radbrytningar mitt i meningar och lösa ”|”-tecken.
const clean = (t) => String(t || "")
  .replace(/♡/g, "♥").replace(/♢/g, "♦").replace(/\r/g, "")
  .replace(/ ?\| ?/g, " ")
  .replace(/[ \t]+\n/g, "\n")
  .replace(/([^.!?:)\n])\n(?!\n)/g, "$1 ")
  .replace(/2-0ppning/g, "2-öppning")
  .replace(/(\d)- (\d)/g, "$1-$2")
  .replace(/ {2,}/g, " ").trim();

// Handrättade fel: tools/text-fixes/*.json = { "B1-3": { "play": [["gammalt","nytt"], ...], "explanation": [...] } }
function loadFixes() {
  const dir = path.join(__dirname, "text-fixes"), out = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) Object.assign(out, JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
  return out;
}
const FIXES = loadFixes();
function applyFixes(id, field, text) {
  const fx = (FIXES[id] && FIXES[id][field]) || [];
  if (typeof fx === "string") return fx; // hela texten omskriven
  for (const [from, to] of fx) {
    if (!text.includes(from)) throw new Error(id + " (" + field + "): hittar inte \"" + from + "\"");
    text = text.split(from).join(to);
  }
  return text;
}

const ZONE_FIXES = (() => { try { const z = JSON.parse(fs.readFileSync(path.join(__dirname, "zone-fixes.json"), "utf8")); delete z._info; return z; } catch (e) { return {}; } })();

function convertDeal(x) {
  const t = x.training, hands = {};
  for (const seat of "NESW") {
    hands[seat] = {};
    for (const [sym, su] of Object.entries(SUIT)) hands[seat][su] = (t.hands[seat][sym] || "").replace(/-/g, "");
  }
  const fc = t.final_contract;
  return {
    id: x.id, section: x.book_section, board: x.deal_number,
    dealer: t.dealer, vulnerability: ZONE_FIXES[x.id] || t.vulnerability_sv,
    hands,
    auction: t.auction.map((a) => Object.assign({ seat: a.seat, call: mapCall(a.bid) }, a.alert ? { alert: true } : {}, a.annotation ? { annotation: a.annotation } : {})),
    openingLead: t.opening_lead ? t.opening_lead.code : undefined,
    answer: { contract: fc.level + fc.strain, declarer: fc.declarer, doubled: fc.doubled || undefined, explanation: applyFixes(x.id, "explanation", clean(t.texts.budgivning)), play: applyFixes(x.id, "play", clean(t.texts.spelet)) },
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
    const [letter, num] = String(d.book_section).split(":"), n = letter + num.trim();
    if (!bySection.has(n)) bySection.set(n, []);
    bySection.get(n).push(convertDeal(d));
  }
  fs.mkdirSync(out, { recursive: true });
  for (const [n, deals] of [...bySection].sort((a, b) => a[0].localeCompare(b[0]) || parseInt(a[0].slice(1)) - parseInt(b[0].slice(1)))) {
    deals.sort((a, b) => a.board - b.board);
    fs.writeFileSync(path.join(out, n + ".json"), JSON.stringify({ section: n, source: src.source_file, deals }, null, 1) + "\n");
    console.log(n + ".json: " + deals.length + " givar");
  }
}
main();
