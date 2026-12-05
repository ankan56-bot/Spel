#!/usr/bin/env node
// Bok A: gör om de avskrivna källfilerna tools/bok-a/A<n>.txt till appens givfiler data/A<n>.json.
// Användning: node tools/import-book-a.js [utkatalog=data]
//
// Källformat (en giv per block, bokens ursprungliga platser):
//   === 3                      givens nummer i kapitlet
//   sida: 34                   bokens sidnummer
//   giv: N / Ingen             giv och zon (utelämnas i kapitel utan budgivning)
//   kontrakt: 3NT S            bara i kapitel utan budgivning (annars ges kontraktet av budgivningen)
//   uppgift: …                 bokens uppgift (kapitel utan budgivning; visas i stället för budgivningstexten)
//   N: AKQ T98 - 765432        spader hjärter ruter klöver, "-" = renons
//   bud: 1S p 2S* p p p        från den som ger; p = pass, X, XX, * = alert
//   utspel: HK
//   budgivning: …              bokens text (fortsättningsrader utan "nyckel:" hör till texten)
//   spelet: …
//   not: …                     anteckning (tryckfel, rättelse)
//
// Precis som B-boken vänds varje giv där Öst/Väst spelar ett steg medsols, så att Nord/Syd spelar
// (flags.rotatedToNS). Texterna vrids med (js/deal-rotate.js).
const fs = require("fs"), path = require("path");
const E = require("../js/engine.js");
const { rotateDeal } = require("../js/deal-rotate.js");

const SRC = path.join(__dirname, "bok-a");
const ZONE = { Ingen: "Ingen", Alla: "Alla", NS: "NS", "ÖV": "ÖV", OV: "ÖV" };
const SEAT = { N: "N", "Ö": "E", O: "E", E: "E", S: "S", V: "W", W: "W" };
const CALL = { p: "Pass", P: "Pass", pass: "Pass", X: "Double", XX: "Redouble" };
const KEYS = new Set(["sida", "giv", "kontrakt", "uppgift", "N", "E", "S", "W", "bud", "utspel", "budgivning", "spelet", "not"]);

function parseFile(file, chapter) {
  const deals = [];
  let cur = null, lastKey = null;
  for (const raw of fs.readFileSync(file, "utf8").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (line.startsWith("#")) continue;
    const m = /^=== (\d+)/.exec(line);
    if (m) { cur = { n: +m[1], f: {} }; deals.push(cur); lastKey = null; continue; }
    if (!cur) continue;
    const k = /^([A-Za-zåäö]+): ?(.*)$/.exec(line);
    if (k && KEYS.has(k[1])) {
      lastKey = k[1];
      if (lastKey === "not") (cur.f.not = cur.f.not || []).push(k[2]); else cur.f[lastKey] = k[2];
    } else if (line.trim() && lastKey && ["uppgift", "budgivning", "spelet"].includes(lastKey)) cur.f[lastKey] += "\n" + line.trim();
    else if (line.trim() && lastKey === "not") cur.f.not[cur.f.not.length - 1] += " " + line.trim();
  }
  return deals.map((x) => toDeal(x, chapter));
}

function hand(str, id, seat) {
  const parts = String(str || "").trim().split(/\s+/);
  if (parts.length !== 4) throw new Error(`${id} ${seat}: ska ha fyra färger, har ${parts.length} (${str})`);
  const h = {};
  "SHDC".split("").forEach((s, i) => { h[s] = parts[i] === "-" ? "" : parts[i]; });
  return h;
}

function toDeal(x, chapter) {
  const id = "A" + chapter + "-" + x.n, f = x.f;
  const hands = {};
  for (const s of "NESW") hands[s] = hand(f[s], id, s);
  let dealer, vulnerability, auction = [], contract, declarer, noAuction = false;
  if (f.bud) {
    const g = /^(\S+)\s*\/\s*(\S+)$/.exec(String(f.giv || "").trim());
    if (!g || !SEAT[g[1]] || !ZONE[g[2]]) throw new Error(id + ": ogiltig giv/zon: " + f.giv);
    dealer = SEAT[g[1]]; vulnerability = ZONE[g[2]];
    let seat = "NESW".indexOf(dealer);
    for (const tok of f.bud.trim().split(/\s+/)) {
      const alert = tok.endsWith("*"), t = tok.replace(/\*$/, "");
      const call = CALL[t] || (/^[1-7](C|D|H|S|NT)$/i.test(t) ? t.toUpperCase() : null);
      if (!call) throw new Error(id + ": okänt bud " + tok);
      auction.push(Object.assign({ seat: "NESW"[seat], call }, alert ? { alert: true } : {}));
      seat = (seat + 1) & 3;
    }
    const fc = E.finalContract(auction);
    if (!fc) throw new Error(id + ": budgivningen ger inget kontrakt");
    contract = fc.call; declarer = fc.declarer;
  } else {
    const k = /^([1-7](?:C|D|H|S|NT))\s+([NESW])$/i.exec(String(f.kontrakt || "").trim());
    if (!k) throw new Error(id + ": saknar bud eller kontrakt");
    contract = k[1].toUpperCase(); declarer = k[2].toUpperCase();
    dealer = declarer; vulnerability = "Ingen"; noAuction = true;
  }
  const deal = {
    id, section: "A:" + chapter, board: x.n, dealer, vulnerability, hands, auction,
    openingLead: f.utspel ? f.utspel.trim().toUpperCase() : undefined,
    answer: { contract, declarer, explanation: (f.budgivning || f.uppgift || "").trim(), play: (f.spelet || "").trim() },
    notes: f.not && f.not.length ? f.not : undefined,
    flags: { rotatedToNS: false, noAuction, misprintCorrected: !!(f.not && f.not.some((n) => /rättat/i.test(n))) },
    source: { file: "Bok_A.pdf", page: f.sida ? +f.sida : undefined },
  };
  if ("EW".includes(declarer)) {
    const r = rotateDeal(deal);
    delete r.defense;
    r.flags.rotatedToNS = true;
    return r;
  }
  return deal;
}

function main() {
  const out = process.argv[2] || path.join(__dirname, "../data");
  const files = fs.readdirSync(SRC).filter((f) => /^A\d+\.txt$/.test(f)).sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)));
  for (const f of files) {
    const ch = parseInt(f.slice(1));
    const deals = parseFile(path.join(SRC, f), ch).sort((a, b) => a.board - b.board);
    fs.writeFileSync(path.join(out, "A" + ch + ".json"), JSON.stringify({ section: "A" + ch, source: "Bok_A.pdf", deals }, null, 1) + "\n");
    console.log("A" + ch + ".json: " + deals.length + " givar");
  }
}
if (require.main === module) main(); else module.exports = { parseFile };
