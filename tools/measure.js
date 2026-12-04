// Mäter hur bra den ärliga datorn spelar, med DDS i Node (bash dds/build-native.sh först).
// Kör: node tools/measure.js [antal givar = 50] [slumpar per kort = 16]
// För varje giv spelas tre varianter med samma utspel (bokens regler):
//   A  alla ser alla kort (måttstock)
//   B  försvararna ärliga, spelföraren ser allt  → hur många stick försvaret tappar
//   C  spelföraren ärlig, försvararna ser allt   → hur många stick spelföraren tappar
// Varje ärligt kort jämförs också med det bästa kortet i den riktiga given ("misstag" = kortet kostade stick).
const fs = require("fs"), path = require("path");
const E = require("../js/engine.js"), R = require("../js/play-rules.js"), SD = require("../js/single-dummy.js");
const { createNativeSolver } = require("./native-dds.js");

const N = +(process.argv[2] || 50), SAMPLES = +(process.argv[3] || 16);
const dataDir = path.join(__dirname, "../data");
const all = [];
for (const f of fs.readdirSync(dataDir).filter((f) => f.endsWith(".json")).sort())
  for (const d of JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8")).deals) if (d.answer && d.answer.contract && d.answer.declarer) all.push(d);
const step = all.length / N, deals = Array.from({ length: Math.min(N, all.length) }, (_, i) => all[Math.floor(i * step)]);
const solver = createNativeSolver();

function play(d, honestSide) { // honestSide: null, "def" eller "decl"
  const st = E.newPlay({ hands: d.hands, contract: d.answer.contract, declarer: d.answer.declarer });
  E.playCard(st, R.openingLead(st.hands[st.turn], st.trump, d.auction, st.turn));
  const mistakes = [];
  let k = 0;
  while (!st.done) {
    if (st.pending) { E.finishTrick(st); continue; }
    const def = (st.turn & 1) !== (st.declarer & 1);
    const honest = (honestSide === "def" && def) || (honestSide === "decl" && !def);
    const real = solver.solve(st.hands, st.trump, st.trick, st.turn);
    let opt = real.optimal;
    if (honest) {
      const r = SD.decide(solver, st, { seed: 1000 + k, budget: 1e9, min: SAMPLES, max: SAMPLES, bids: d.auction });
      if (r && r.cards.length) opt = r.cards;
    }
    const card = R.pickCard(opt, st);
    if (honest) {
      const best = Math.max(...real.cards.map((c) => c.score));
      const got = real.cards.find((c) => c.suit === card.suit && c.rank === card.rank).score;
      if (got < best) mistakes.push({ trick: st.history.length + 1, seat: "NESW"[st.turn], card: E.cardName(card), lost: best - got });
    }
    E.playCard(st, card);
    k++;
  }
  return { tricks: E.declarerTricks(st), mistakes };
}

const t0 = Date.now();
let sumA = 0, sumB = 0, sumC = 0, lostDef = 0, lostDecl = 0;
const rows = [];
for (const d of deals) {
  const A = play(d, null), B = play(d, "def"), C = play(d, "decl");
  sumA += A.tricks; sumB += B.tricks; sumC += C.tricks;
  lostDef += Math.max(0, B.tricks - A.tricks); lostDecl += Math.max(0, A.tricks - C.tricks);
  const note = (m) => m.map((x) => `stick ${x.trick} ${x.seat} ${x.card} (−${x.lost})`).join(", ");
  rows.push(`${d.id.padEnd(7)} ${d.answer.contract.padEnd(4)} ${d.answer.declarer}  måttstock ${A.tricks}  ärligt försvar ${B.tricks}  ärlig spelförare ${C.tricks}` +
    (B.mistakes.length ? `\n          försvarets misstag: ${note(B.mistakes)}` : "") +
    (C.mistakes.length ? `\n          spelförarens misstag: ${note(C.mistakes)}` : ""));
  process.stdout.write(rows[rows.length - 1] + "\n");
}
solver.close();
const n = deals.length;
console.log(`\n${n} givar, ${SAMPLES} slumpar per kort, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log(`Spelförarens stick – måttstock ${sumA}, mot ärligt försvar ${sumB} (försvaret tappade ${lostDef} stick), ärlig spelförare ${sumC} (tappade ${lostDecl} stick)`);
