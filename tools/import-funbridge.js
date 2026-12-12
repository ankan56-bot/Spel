#!/usr/bin/env node
// Bok H "FunBridge": gör om tools/bok-h/funbridge.json (givar avlästa från FunBridge-skärmdumpar) till data/H<n>.json.
// Användning: node tools/import-funbridge.js [källkatalog=tools/bok-h]
// Läser alla *.json i katalogen. Kör om när fler givar kommer: lägg den nya JSON-filen i tools/bok-h och kör skriptet.
// Samma giv-id i flera filer: den senare filen (i namnordning) ersätter den tidigare.
// Bokens kapitelnummer behålls i namnen ("Kapitel 4"); filerna numreras i följd (H1, H2, …) eftersom kapitel kan saknas.
// Skriptet skriver också ut raden som ska stå i books-listan i index.html.
const fs = require("fs"), path = require("path");
const SRC = process.argv[2] || path.join(__dirname, "bok-h");
const OUT = path.join(__dirname, "..", "data");
const ZONE = { None: "Ingen", Both: "Alla", NS: "NS", EW: "ÖV" };
const CALL = { P: "Pass", X: "Double", XX: "Redouble" };
const byId = new Map();
for (const f of fs.readdirSync(SRC).filter((f) => f.endsWith(".json")).sort())
  for (const d of JSON.parse(fs.readFileSync(path.join(SRC, f), "utf8")).deals) byId.set(d.id, d);
const J = { deals: [...byId.values()] };

// Längsta varianten av varje kommentar (samma text finns ofta i en kort och en lång version)
function pickTexts(comments) {
  const bid = comments.filter((c) => c.question), play = comments.filter((c) => !c.question);
  const longest = (arr) => arr.map((c) => c.text.trim()).sort((a, b) => b.length - a.length)[0] || "";
  return { question: (bid[0] || {}).question || null, bid: longest(bid), play: longest(play) };
}

// Givar med fältet "group" (t.ex. Del 3) bildar egna kapitel efter de vanliga; chapter används då bara för ordningen.
const chapters = [...new Set(J.deals.map((d) => d.chapter))].sort((a, b) => a - b);
const labelOf = (ch) => (J.deals.find((d) => d.chapter === ch && d.group) || {}).group || `Kapitel ${ch}`;
const sizes = [], topics = [];
chapters.forEach((ch, i) => {
  const n = i + 1;
  const deals = J.deals.filter((d) => d.chapter === ch).sort((a, b) => a.deal - b.deal || a.id.localeCompare(b.id)).map((d, k) => {
    const auction = d.auction.map(([seat, c]) => ({ seat, call: CALL[c] || c }));
    // Saknade slutpass (avläsningen slutar ibland på sista budet): fyll på till tre pass
    const SEATS = ["N", "E", "S", "W"];
    let tail = 0; for (let x = auction.length - 1; x >= 0 && auction[x].call === "Pass"; x--) tail++;
    if (auction.some((a) => a.call !== "Pass")) while (tail < 3) { auction.push({ seat: SEATS[(SEATS.indexOf(auction[auction.length - 1].seat) + 1) % 4], call: "Pass" }); tail++; }
    const t = pickTexts(d.comments || []);
    return {
      id: `H${n}-${k + 1}`, section: `H:${n}`, board: d.deal, dealer: d.dealer, vulnerability: ZONE[d.vulnerability] || d.vulnerability,
      hands: d.hands, auction, openingLead: d.opening_lead,
      answer: { contract: d.contract, declarer: d.declarer, explanation: t.bid, play: t.play },
      flags: { rotatedToNS: false, noAuction: false, misprintCorrected: false },
      source: { file: "FunBridge", chapter: ch, deal: d.deal, id: d.id },
      meta: { question: t.question },
    };
  });
  fs.writeFileSync(path.join(OUT, `H${n}.json`), JSON.stringify({ section: `H:${n}`, source: "FunBridge", deals }, null, 1) + "\n");
  sizes.push(deals.length); topics.push(labelOf(ch));
  console.log(`H${n}.json: kapitel ${ch}, ${deals.length} givar`);
});
console.log(`\n{name:"FunBridge",prefix:"H",sizes:${JSON.stringify(sizes)},topics:${JSON.stringify(topics)}}`);
