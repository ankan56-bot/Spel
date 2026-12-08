// Söker försvarsfällor: givar där ett (eller några få) utspel slår kontraktet, men datorns vanliga utspel låter det gå hem.
// Kör: node tools/forsvar-sok.js [data/G1.json …]   (utan filer: alla i data/)  --json ut.json sparar träffarna
// Kräver: bash dds/build-native.sh
const fs = require("fs"), path = require("path");
const E = require("../js/engine.js"), R = require("../js/play-rules.js");
const { createNativeSolver } = require("./native-dds.js");

const args = process.argv.slice(2);
const jIdx = args.indexOf("--json"), outFile = jIdx >= 0 ? args[jIdx + 1] : null;
let files = args.filter((a, i) => !a.startsWith("--") && i !== jIdx + 1);
if (!files.length) files = fs.readdirSync(path.join(__dirname, "../data")).filter((f) => /^[A-G]\d+\.json$/.test(f)).map((f) => path.join(__dirname, "../data", f));

const solver = createNativeSolver();
const hits = [], stat = { deals: 0, makes: 0, defeatable: 0, trap: 0 };
for (const f of files) {
  for (const d of JSON.parse(fs.readFileSync(f, "utf8")).deals) {
    const a = d.answer || {};
    if (!a.contract || !a.declarer || !d.hands) continue;
    let ct;
    try { ct = E.parseContract(a.contract); } catch (e) { continue; }
    stat.deals++;
    const st = E.newPlay({ hands: d.hands, contract: a.contract, declarer: a.declarer });
    const r = solver.solve(st.hands, st.trump, [], st.turn);
    const need = 6 + ct.level;
    const decl = r.cards.map((c) => ({ suit: c.suit, rank: c.rank, decl: 13 - c.score }));
    const best = Math.max(...decl.map((c) => c.decl));
    const worst = Math.min(...decl.map((c) => c.decl));
    if (best >= need) stat.makes++; // gäller bara om något utspel låter kontraktet gå hem
    if (worst >= need) continue; // inget utspel slår kontraktet
    if (best < need) continue; // slås oavsett utspel – ingen fälla
    stat.defeatable++;
    const hand = E.parseHand(d.hands[E.SEATS[st.turn]]);
    const lead = R.openingLead(hand, ct.trump, d.auction || [], st.turn);
    const leadScore = decl.find((c) => c.suit === lead.suit && c.rank === lead.rank);
    if (!leadScore || leadScore.decl < need) continue; // datorns utspel slår redan kontraktet
    const killers = decl.filter((c) => c.decl < need);
    stat.trap++;
    hits.push({ id: d.id, contract: a.contract, declarer: a.declarer, leader: E.SEATS[st.turn], auction: d.auction, hands: d.hands,
      computerLead: E.cardName(lead), why: lead.why, computerDeclTricks: leadScore.decl, need,
      killers: killers.map((c) => E.cardName(c) + "→" + c.decl), nKillers: killers.length, nLeads: decl.length });
  }
}
solver.close();
console.log(`${stat.deals} givar med kontrakt, ${stat.defeatable} kan slås av något utspel, ${stat.trap} fällor (datorns utspel låter kontraktet gå hem)`);
for (const h of hits.slice(0, 30)) console.log(`${h.id.padEnd(7)} ${h.contract.padEnd(4)} ${h.declarer} utspel ${h.leader}: dator ${h.computerLead} (${h.why}) ger ${h.computerDeclTricks}/${h.need} | slår: ${h.killers.join(" ")}`);
if (outFile) fs.writeFileSync(outFile, JSON.stringify(hits, null, 1));
