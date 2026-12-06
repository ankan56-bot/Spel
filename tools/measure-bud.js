// Jämför den ärliga datorn med och utan budmotorns tolkning av budgivningen, mot double dummy (DDS).
// Kör: node tools/measure-bud.js [antal givar = 20] [slumpar per kort = 10]   (bygg DDS först: bash dds/build-native.sh)
// Samma givar, samma utspel och samma slumpfrön i båda lägena. Mått: hur många stick som tappas mot perfekt spel,
// och hur ofta ett ärligt kort kostar stick ("misstag").
const fs = require("fs"), path = require("path");
const E = require("../js/engine.js"), R = require("../js/play-rules.js"), SD = require("../js/single-dummy.js");
const { createNativeSolver } = require("./native-dds.js");

const N = +(process.argv[2] || 20), SAMPLES = +(process.argv[3] || 10);
const dataDir = path.join(__dirname, "../data");
const all = [];
for (const f of fs.readdirSync(dataDir).filter((f) => f.endsWith(".json")).sort())
  for (const d of JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8")).deals) if (d.answer && d.answer.contract && d.answer.declarer && (d.auction || []).length) all.push(d);
const step = all.length / N, deals = Array.from({ length: Math.min(N, all.length) }, (_, i) => all[Math.floor(i * step)]);
const solver = createNativeSolver();

function play(d, honestSide) {
  const st = E.newPlay({ hands: d.hands, contract: d.answer.contract, declarer: d.answer.declarer });
  E.playCard(st, R.openingLead(st.hands[st.turn], st.trump, d.auction, st.turn));
  let k = 0, decisions = 0, mistakes = 0;
  while (!st.done) {
    if (st.pending) { E.finishTrick(st); continue; }
    const def = (st.turn & 1) !== (st.declarer & 1);
    const honest = honestSide && ((honestSide === "def") === def);
    const real = solver.solve(st.hands, st.trump, st.trick, st.turn);
    let opt = real.optimal;
    if (honest && real.cards.length > 1) {
      const r = SD.decide(solver, st, { seed: 1000 + k, budget: 1e9, min: SAMPLES, max: SAMPLES, bids: d.auction });
      if (r && r.cards.length) opt = r.cards;
    }
    const card = R.pickCard(opt, st);
    if (honest && real.cards.length > 1) {
      decisions++;
      const best = Math.max(...real.cards.map((c) => c.score));
      if (real.cards.find((c) => c.suit === card.suit && c.rank === card.rank).score < best) mistakes++;
    }
    E.playCard(st, card);
    k++;
  }
  return { tricks: E.declarerTricks(st), decisions, mistakes };
}

const t0 = Date.now();
const tot = { A: 0, off: { def: 0, decl: 0, dm: 0, dd: 0, cm: 0, cd: 0 }, on: { def: 0, decl: 0, dm: 0, dd: 0, cm: 0, cd: 0 } };
deals.forEach((d, i) => {
  const A = play(d, null).tricks;
  tot.A += A;
  const line = [`${String(i + 1).padStart(2)} ${d.id.padEnd(7)} ${d.answer.contract.padEnd(4)} DD ${A}`];
  for (const mode of ["off", "on"]) {
    SD.setBidEngine(mode === "on");
    const B = play(d, "def"), C = play(d, "decl"), t = tot[mode];
    t.def += Math.max(0, B.tricks - A); t.decl += Math.max(0, A - C.tricks);
    t.dm += B.mistakes; t.dd += B.decisions; t.cm += C.mistakes; t.cd += C.decisions;
    line.push(`${mode === "on" ? "med" : "utan"}: försvar ${B.tricks} spelförare ${C.tricks}`);
  }
  process.stdout.write(line.join("  |  ") + "\n");
});
solver.close();
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + " %" : "–");
console.log(`\n${deals.length} givar, ${SAMPLES} slumpar per kort, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const mode of ["off", "on"]) {
  const t = tot[mode];
  console.log(`${mode === "on" ? "MED budmotorn " : "UTAN budmotorn"}: försvaret tappar ${t.def} stick (misstag ${t.dm}/${t.dd} = ${pct(t.dm, t.dd)}), spelföraren tappar ${t.decl} stick (misstag ${t.cm}/${t.cd} = ${pct(t.cm, t.cd)})`);
}
