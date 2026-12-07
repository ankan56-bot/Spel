/* Ärligt spel av en giv: alla fyra ser bara det en spelare ser (egna kort, träkarlen, spelade kort och budgivningens
   slutsatser). Ger underlag för spelkommentarer och en spelföljd (forPlay) så att ändringar kan upptäckas.
   Kör: node tools/spelplan.js G5-6 [G6-12 …] [--slumpar=24]   (DDS krävs: bash dds/build-native.sh)
   Raden [val: …] visar korten den ärliga motorn vägde mot varandra (andel slumpgivar där kortet når målet);
   [KOSTAR ETT STICK] betyder att kortet är sämre än perfekt spel (DDS) med den verkliga kortsittningen. */
const fs = require("fs"), path = require("path");
const E = require("../js/engine.js"), R = require("../js/play-rules.js"), SD = require("../js/single-dummy.js");
const SEAT = "NESW", NM = { N: "Nord", E: "Öst", S: "Syd", W: "Väst" }, SUIT = "♠♥♦♣", RK = "23456789TJQKA";
const cn = (c) => SUIT[c.suit] + (RK[c.rank] === "T" ? "10" : RK[c.rank]);
const SAMPLES = 32; // samma tak som appen (play-ui: max 32 kortsittningar per beslut)

function findDeal(id) {
  const f = JSON.parse(fs.readFileSync(path.join(__dirname, "../data", id.split("-")[0] + ".json"), "utf8"));
  return f.deals.find((d) => d.id === id);
}

/** Spelar given ärligt. Returnerar {play: "♦2 ♦5 …" (spelföljden), tricks, lines (underlag), lead}. */
function honestPlay(solver, d, samples = SAMPLES) {
  SD.setBidEngine(true);
  const st = E.newPlay({ hands: d.hands, contract: d.answer.contract, declarer: d.answer.declarer });
  const lines = [], seq = [];
  const lead = R.openingLead(st.hands[st.turn], st.trump, d.auction, st.turn);
  const r0 = solver.solve(st.hands, st.trump, st.trick, st.turn);
  const l0 = r0.cards.find((c) => c.suit === lead.suit && c.rank === lead.rank);
  const best0 = Math.max(...r0.cards.map((c) => c.score));
  lines.push(`Utspel ${NM[SEAT[st.turn]]}: ${cn(lead)} (försvaret får ${l0.score} med perfekt spel; bästa utspel ger ${best0}: ${r0.cards.filter((c) => c.score === best0).map(cn).join(" ")})`);
  E.playCard(st, lead); seq.push(cn(lead));
  let k = 0, line = [`${SEAT[(st.turn + 3) % 4]} ${cn(lead)}`], n = 1;
  while (!st.done) {
    if (st.pending) { lines.push(`  stick ${n++}: ${line.join(" ")}`); line = []; E.finishTrick(st); continue; }
    const who = SEAT[st.turn];
    const real = solver.solve(st.hands, st.trump, st.trick, st.turn);
    let opt = real.optimal, note = "";
    if (real.cards.length > 1) {
      const r = SD.decide(solver, st, { seed: 500 + k, budget: 1e9, min: samples, max: samples, bids: d.auction });
      if (r && r.cards.length) {
        opt = r.cards;
        const s = r.stats.slice().sort((a, b) => b.hit - a.hit || b.tricks - a.tricks);
        if (s.length > 1 && s[0].hit - s[s.length - 1].hit > 0.05) note = ` [val: ${s.slice(0, 4).map((x) => `${cn(x)} ${Math.round(x.hit * 100)}%`).join(", ")}]`;
      }
    }
    const card = R.pickCard(opt, st);
    const best = Math.max(...real.cards.map((c) => c.score));
    const got = real.cards.find((c) => c.suit === card.suit && c.rank === card.rank).score;
    if (got < best) note += ` [KOSTAR ETT STICK – bästa: ${real.cards.filter((c) => c.score === best).map(cn).join(" ")}]`;
    line.push(`${who} ${cn(card)}${note}`); seq.push(cn(card));
    E.playCard(st, card); k++;
  }
  if (line.length) lines.push(`  stick ${n}: ${line.join(" ")}`);
  const tricks = E.declarerTricks(st);
  lines.push(`Resultat ärligt spel: ${tricks} stick (${tricks >= st.level + 6 ? "hemma" : st.level + 6 - tricks + " bet"})`);
  return { play: seq.join(" "), tricks, lines };
}

if (require.main === module) {
  const { createNativeSolver } = require("./native-dds.js");
  const N = +((process.argv.find((a) => a.startsWith("--slumpar=")) || "=" + SAMPLES).split("=")[1]);
  const solver = createNativeSolver();
  for (const id of process.argv.slice(2).filter((a) => !a.startsWith("--"))) {
    const d = findDeal(id);
    console.log(`\n### ${id} ${d.answer.contract} av ${NM[d.answer.declarer]} – DD ${d.meta ? d.meta.ddTricks : "?"} stick`);
    console.log(honestPlay(solver, d, N).lines.join("\n"));
  }
  solver.close();
}
module.exports = { honestPlay, findDeal, SAMPLES };
