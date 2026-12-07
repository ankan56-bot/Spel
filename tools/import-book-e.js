#!/usr/bin/env node
// Bok E: gör om de avskrivna källfilerna tools/bok-e/givar-del<n>.txt + texter-del<n>.tsv till data/E<kapitel>.json.
// Användning: node tools/import-book-e.js [utkatalog=data]
//
// givar-del<n>.txt, en giv per rad (bokens ursprungliga platser):
//   <kap>:<nr> <giv> <zon> | N | E | S | W | budgivning | utspel | kontrakt <spelförare> | resultat
//   händer: spader hjärter ruter klöver, "-" = renons
// texter-del<n>.tsv: <kap>:<nr> <TAB> budgivningstext <TAB> spelet
// sidor-del<n>.tsv: tryckt sida <TAB> pdf-sida <TAB> typ <TAB> innehåll (används bara för sidnummer)
// Som i Bok A och B vänds varje giv där Öst/Väst spelar ett steg medsols, så att Nord/Syd spelar.
const fs = require("fs"), path = require("path");
const E = require("../js/engine.js");
const { rotateDeal } = require("../js/deal-rotate.js");

const SRC = path.join(__dirname, "bok-e");
const ZONE = { Ingen: "Ingen", Alla: "Alla", NS: "NS", "ÖV": "ÖV" };
const CALL = { P: "Pass", X: "Double", XX: "Redouble" };

function hand(str, id, seat) {
  const parts = String(str || "").trim().split(/\s+/);
  if (parts.length !== 4) throw new Error(`${id} ${seat}: ska ha fyra färger, har ${parts.length} (${str})`);
  const h = {};
  "SHDC".split("").forEach((s, i) => { h[s] = parts[i] === "-" ? "" : parts[i]; });
  return h;
}

function readTexts(n) {
  const out = {};
  const file = path.join(SRC, `texter-del${n}.tsv`);
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    const [id, bud, spel] = line.split("\t");
    out[id] = { bud: (bud || "").trim(), spel: (spel || "").trim() };
  }
  return out;
}

function readPages(n) {
  const out = {};
  const file = path.join(SRC, `sidor-del${n}.tsv`);
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const c = line.split("\t");
    if (c[2] !== "givar" || !/^\d+$/.test(c[0])) continue;
    for (const m of c[3].matchAll(/(\d+:\d+)/g)) out[m[1]] = +c[0];
  }
  return out;
}

// Tryckfel i boken (anteckning på givet, facit lämnas som i boken).
// 11:3: bokens text säger att Väst leder och att Syd spelar, men budgivningen gör Nord till spelförare (Nord bjöd spader först)
// och spadertvåan finns hos Väst. Appen tar spelföraren ur budgivningen; ett olagligt bokutspel ignoreras och lösaren väljer.
const FIX = { "11:3": { note: "Tryckfel i boken: texten och utspelet (Väst, S2) förutsätter Syd som spelförare, men Nord bjöd spader först och spelar 2S. Facit är som i boken." } };

function toDeal(line, texts, pages) {
  const f = line.split("|").map((x) => x.trim());
  if (f.length !== 9) throw new Error("fel antal fält (" + f.length + "): " + line.slice(0, 40));
  const head = /^(\d+):(\d+)\s+([NESW])\s+(\S+)$/.exec(f[0]);
  if (!head) throw new Error("ogiltig rubrik: " + f[0]);
  const chapter = +head[1], n = +head[2], id = "E" + chapter + "-" + n, key = chapter + ":" + n;
  if (!ZONE[head[4]]) throw new Error(id + ": okänd zon " + head[4]);
  const hands = {};
  "NESW".split("").forEach((s, i) => { hands[s] = hand(f[1 + i], id, s); });
  const auction = [];
  let seat = "NESW".indexOf(head[3]);
  for (const t of f[5].split(/\s+/)) {
    const call = CALL[t] || (/^[1-7](C|D|H|S|NT)$/.test(t) ? t : null);
    if (!call) throw new Error(id + ": okänt bud " + t);
    auction.push({ seat: "NESW"[seat], call });
    seat = (seat + 1) & 3;
  }
  const fc = E.finalContract(auction);
  const fix = FIX[key];
  const k = /^([1-7](?:C|D|H|S|NT))\s+([NESW])$/.exec(f[7]);
  if (!fc || !k || fc.call !== k[1] || fc.declarer !== k[2]) throw new Error(`${id}: kontraktet ${f[7]} stämmer inte med budgivningen (${fc && fc.call} ${fc && fc.declarer})`);
  const tx = texts[key];
  if (!tx) throw new Error(id + ": saknar text");
  const deal = {
    id, section: "E:" + chapter, board: n, dealer: head[3], vulnerability: ZONE[head[4]],
    hands, auction, openingLead: f[6],
    answer: { contract: k[1], declarer: k[2], explanation: tx.bud, play: tx.spel },
    notes: fix ? [fix.note] : undefined,
    flags: { rotatedToNS: false, noAuction: false, misprintCorrected: false },
    source: { file: "Plus-boken (BridgePlus – Nya Bridgeskolan)", page: pages[key] },
    bookResult: f[8],
  };
  if ("EW".includes(deal.answer.declarer)) {
    const r = rotateDeal(deal);
    delete r.defense;
    r.flags.rotatedToNS = true;
    return r;
  }
  return deal;
}

function main() {
  const out = process.argv[2] || path.join(__dirname, "../data");
  const byChapter = {};
  for (const n of [1, 2, 3]) {
    const texts = readTexts(n), pages = readPages(n);
    for (const line of fs.readFileSync(path.join(SRC, `givar-del${n}.txt`), "utf8").split("\n")) {
      if (!/^\d+:\d+ /.test(line)) continue;
      const d = toDeal(line, texts, pages);
      const ch = +d.id.slice(1).split("-")[0];
      (byChapter[ch] = byChapter[ch] || []).push(d);
    }
  }
  for (const ch of Object.keys(byChapter).map(Number).sort((a, b) => a - b)) {
    const deals = byChapter[ch].sort((a, b) => a.board - b.board);
    fs.writeFileSync(path.join(out, "E" + ch + ".json"), JSON.stringify({ section: "E" + ch, source: "Plus-boken", deals }, null, 1) + "\n");
    console.log("E" + ch + ".json: " + deals.length + " givar");
  }
}
if (require.main === module) main(); else module.exports = { toDeal };
