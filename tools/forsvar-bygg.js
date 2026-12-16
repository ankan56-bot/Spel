/* Lägger in försvarsgivar (från tools/forsvar-gen.js) i boken "Försvar": data/F1.json … F3.json.
   Kör: node tools/forsvar-bygg.js kandidater.json
   Strängt urval: datorns utspel låter kontraktet gå hem på pricken, högst fyra utspel slår det.
   Texten till spelet (answer.play) skrivs ur facit: den berättar bara det dubbeldummy har visat. */
const fs = require("fs"), path = require("path");
const GL = { S: "♠", H: "♥", D: "♦", C: "♣" }, NAME = { N: "Nord", E: "Öst", S: "Syd", W: "Väst" };
const card = (c) => GL[c[0]] + (c[1] === "T" ? "10" : c[1]);
const suitWord = { S: "spader", H: "hjärter", D: "ruter", C: "klöver" };

const CHAPTERS = [
  { name: "Utspel mot sang", pick: (ct) => /NT$/.test(ct) },
  { name: "Utspel mot färgkontrakt på låg nivå", pick: (ct) => !/NT$/.test(ct) && +ct[0] <= 3 },
  { name: "Utspel mot färgutgång", pick: (ct) => !/NT$/.test(ct) && +ct[0] >= 4 },
];

function bidSuits(d) { // färger som spelförarsidan (Nord–Syd) har bjudit naturligt
  const out = []; let nt = false;
  for (const b of d.auction) {
    if (!"NS".includes(b.seat)) continue;
    const m = String(b.call).match(/^[1-7]([CDHS]|NT)$/);
    if (!m) continue;
    const rule = ((d.meta && d.meta.rules) || [])[d.auction.indexOf(b)] || "";
    // Överföring visar nästa färg (2♦ = hjärter, 2♥ = spader); fullföljd överföring visar ingen egen färg
    if (/OVERFORING/.test(rule)) { const t = { C: "D", D: "H", H: "S" }[m[1]]; if (t && !out.includes(t)) out.push(t); continue; }
    if (/FULLFOLJ/.test(rule)) continue;
    if (m[1] === "NT") { nt = true; continue; }
    if (!out.includes(m[1])) out.push(m[1]);
  }
  return { suits: out, nt };
}

function playText(d) {
  const f = d.meta.forsvar, ct = d.answer.contract, leader = NAME[f.leader], decl = NAME[d.answer.declarer];
  const k = f.killer, k0 = k.card[0];
  const { suits } = bidSuits(d);
  const said = suits.length ? "Nord–Syd har bjudit " + suits.map((s) => suitWord[s]).join(" och ") + ", men inte " + suitWord[k0] + "." : "Nord–Syd har inte bjudit " + suitWord[k0] + ".";
  const same = f.allKillers.filter((c) => c[0] === k0 && c !== k.card).map(card);
  const lines = [
    `${leader} spelar ut mot ${ct} av ${decl}.`,
    `Det vanliga utspelet ${card(f.computer.card)} (${f.computer.why}) låter kontraktet gå hem på exakt ${f.need} stick, även om försvaret sedan spelar rätt.`,
    `Utspelet ${card(k.card)} (${k.why}) straffar kontraktet med en bet om försvaret spelar rätt resten av given. ${said}`,
  ];
  if (same.length) lines.push(`Även ${same.length > 1 ? same.slice(0, -1).join(", ") + " och " + same[same.length - 1] : same[0]} straffar kontraktet.`);
  lines.push(f.killer.tag === "singel" ? "Lärdom: en singel kan vara ett bra utspel – det är inte alltid längsta färgen som gäller." : "Lärdom: titta på vad motståndarna inte har bjudit innan du väljer färg – det naturliga utspelet är inte alltid det bästa.");
  return lines.join("\n");
}

if (require.main !== module) { module.exports = { bidSuits, playText }; return; }
const input = JSON.parse(fs.readFileSync(process.argv[2], "utf8")).deals;
const ok = input.filter((x) => x.meta.forsvar.computer.declTricks === x.meta.forsvar.need && x.meta.forsvar.allKillers.length <= 4);
const sizes = [];
CHAPTERS.forEach((ch, i) => {
  const deals = ok.filter((x) => ch.pick(x.answer.contract) && !CHAPTERS.slice(0, i).some((p) => p.pick(x.answer.contract)));
  const out = deals.map((x, j) => {
    const d = JSON.parse(JSON.stringify(x));
    d.id = `F${i + 1}-${j + 1}`; d.section = `F:${i + 1}`; d.board = j + 1;
    d.openingLead = d.meta.forsvar.killer.card;
    d.meta.theme = ch.name; d.meta.difficulty = "svår";
    d.answer.play = playText(d);
    return d;
  });
  fs.writeFileSync(path.join(__dirname, `../data/F${i + 1}.json`), JSON.stringify({ section: `F${i + 1}`, source: "Budmotorn och double dummy (försvarsgenerator)", theme: ch.name, deals: out }, null, 1) + "\n");
  sizes.push(out.length);
  console.log(`F${i + 1} ${ch.name}: ${out.length} givar`);
});
console.log("sizes:", JSON.stringify(sizes), "topics:", JSON.stringify(CHAPTERS.map((c) => c.name)));
