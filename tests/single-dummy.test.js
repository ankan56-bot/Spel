// Kör: node tests/single-dummy.test.js
// Den ärliga datorn får inte påverkas av korten den inte ser, och slumpade givar ska stämma med det den vet.
const assert = require("assert");
const E = require("../js/engine.js");
const SD = require("../js/single-dummy.js");
const { createSolver } = require("../js/dds.js");

const hands = (N, E_, S, W) => { const f = (x) => { const [a, b, c, d] = x.split(" "); return { S: a, H: b, D: c, C: d }; }; return { N: f(N), E: f(E_), S: f(S), W: f(W) }; };
// Lektion 2 (odla – skörda): syd spelar 3NT, väst startar med ♥K
const deal = hands("K65 73 A87 JT954", "QJ7 942 Q65 A876", "A43 AJ6 KT94 KQ2", "T982 KQT85 J32 3");
function position(h, plays) {
  const st = E.newPlay({ hands: h, contract: "3NT", declarer: "S" });
  for (const c of plays) { E.playCard(st, E.parseCard(c)); if (st.pending) E.finishTrick(st); }
  return st;
}
const count = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };

// 1. Slumpade givar: rätt antal kort, varje kort en gång, de kända händerna oförändrade
const st = position(deal, ["HK", "H3", "H9", "H6", "ST"]); // väst byter till spader, nord ska spela
const v = SD.view(st);
assert.deepStrictEqual([...v.known].sort(), [0, 2], "spelföraren ser nord och syd");
const rnd = SD.rng(7);
for (let k = 0; k < 200; k++) {
  const h = SD.sample(v, rnd);
  const all = [0, 0, 0, 0];
  for (let p = 0; p < 4; p++) for (let s = 0; s < 4; s++) { assert.strictEqual(all[s] & h[p][s], 0, "dubblettkort"); all[s] |= h[p][s]; }
  for (let p = 0; p < 4; p++) assert.strictEqual(h[p].reduce((a, m) => a + count(m), 0), st.hands[p].reduce((a, m) => a + count(m), 0), "antal kort plats " + p);
  assert.deepStrictEqual(h[0], st.hands[0]); assert.deepStrictEqual(h[2], st.hands[2]);
}

// 2. Renons: väst visar renons i klöver – då får väst aldrig klöver i slumpen
const h2 = hands("K65 73 A87 JT954", "QJ7 942 Q65 A876", "A43 AJ6 KT94 KQ2", "T982 KQT85 J32 3");
const st2 = position(h2, ["HK", "H3", "H9", "H6", "ST", "S5", "SJ", "SA", "CK", "C3", "C4", "C6"]); // ♣K, väst ♣3 (sista), nord, öst
E.playCard(st2, E.parseCard("CQ")); // syd ♣Q, väst har ingen klöver kvar
const westPlay = E.legalCards(st2, 3).find((c) => c.suit !== 3);
E.playCard(st2, westPlay); E.playCard(st2, E.parseCard("C5")); E.playCard(st2, E.parseCard("C7")); E.finishTrick(st2);
const v2 = SD.view(st2);
assert.ok(v2.voids[3] >> 3 & 1, "väst visade renons i klöver");
for (let k = 0; k < 100; k++) assert.strictEqual(SD.sample(v2, rnd)[3][3], 0, "väst får ingen klöver");

// 3. Ärlighet: om de dolda händerna byts ut mot andra kort (samma antal, samma renonser) blir valet exakt detsamma
const solver = createSolver();
const opts = { seed: 42, budget: 1e9, min: 3, max: 3 };
const a = SD.decide(solver, st, opts);
const moved = JSON.parse(JSON.stringify(deal));
moved.E.D = "J32"; moved.W.D = "Q65"; // ruter byter plats mellan öst och väst (ingen har spelat ruter än)
const st3 = position(moved, ["HK", "H3", "H9", "H6", "ST"]);
const b = SD.decide(solver, st3, opts);
assert.deepStrictEqual(b.cards, a.cards, "valet beror inte på de dolda korten");
assert.deepStrictEqual(b.stats, a.stats, "statistiken beror inte på de dolda korten");

// 4. Försvararen ser inte spelförarens hand: öst efter utspelet
const st4 = position(deal, ["HK", "H3"]);
assert.deepStrictEqual([...SD.view(st4).known].sort(), [0, 1], "öst ser sin hand och träkarlen");
const r4 = SD.decide(solver, st4, opts);
assert.ok(r4.cards.length >= 1 && r4.samples === 3);

// 5. Slutsatser: syd öppnade 1NT (15–17 i boken) – när öst slumpar har syd 14–18 hp och jämn hand.
//    Väst startade med ♥K – då har väst ♥Q i varje slump (öst ser den inte själv).
const bids = [{ seat: "S", call: "1NT" }, { seat: "W", call: "Pass" }, { seat: "N", call: "3NT" }, { seat: "E", call: "Pass" }, { seat: "S", call: "Pass" }, { seat: "W", call: "Pass" }];
const inf = SD.inferences(st4, bids);
assert.strictEqual(inf[2].min, 14); assert.strictEqual(inf[2].max, 18); assert.ok(inf[2].balanced);
assert.strictEqual(inf[3].have[1], 1 << 10, "♥K lovar ♥Q");
const v5 = SD.view(st4, bids), r5 = SD.rng(3);
const hcp = (h) => h.reduce((a, m) => a + (m >> 12 & 1) * 4 + (m >> 11 & 1) * 3 + (m >> 10 & 1) * 2 + (m >> 9 & 1), 0);
for (let k = 0; k < 100; k++) {
  const h = SD.sample(v5, r5);
  assert.ok(hcp(h[2]) >= 14 && hcp(h[2]) <= 18, "syd 14–18 hp: " + hcp(h[2]));
  assert.ok(h[2].every((m) => count(m) >= 2), "syd jämn hand");
  assert.ok(h[3][1] >> 10 & 1, "väst har ♥Q");
}
assert.ok(!v5.relaxed, "slutsatserna gick att uppfylla");
// Går slutsatserna inte att uppfylla släpps de i stället för att datorn fastnar
const imposs = [{ seat: "S", call: "1NT" }, { seat: "N", call: "2S" }, { seat: "S", call: "3S" }, { seat: "N", call: "4S" }]; // nord har bara tre spader
const v6 = SD.view(st4, imposs.map((b) => (b.seat === "S" ? b : Object.assign({}, b, { seat: "S" }))));
assert.ok(SD.sample(v6, r5), "släpper omöjliga slutsatser");

// 6. Markeringar (lektion 2): väst tar ♦A mot 4♠, bordet ♦853. Väst (datorn) läser östs kort när den slumpar.
//    Öst ♦2 (från ♦Q92) = positivt → öst har ♦Q (eller dubbelton). Öst ♦9 (från ♦962) = negativt → ingen ♦Q.
const sig = (east, west, south, eastCard) => {
  const h = hands("KQ5 AQ2 853 K532", east, south, west);
  const st = E.newPlay({ hands: h, contract: "4S", declarer: "S" });
  for (const c of ["DA", "D3", eastCard]) E.playCard(st, E.parseCard(c));
  E.playCard(st, E.legalCards(st, 2)[E.legalCards(st, 2).length - 1]); // syd lägger lågt
  E.finishTrick(st); // väst vann och ska spela ut igen
  return st;
};
const posSt = sig("762 8765 Q92 J97", "43 KJ3 AK74 QT84", "AJT98 T94 JT6 A6", "D2");
const negSt = sig("762 8765 962 J97", "43 KJ3 AK74 QT84", "AJT98 T94 QJT A6", "D9");
assert.strictEqual(posSt.turn, 3); assert.strictEqual(negSt.turn, 3);
assert.strictEqual(SD.inferences(posSt, [])[1].follow[2], "pos");
assert.strictEqual(SD.inferences(negSt, [])[1].follow[2], "neg");
const vp = SD.view(posSt, []), vn = SD.view(negSt, []);
let withQ = 0;
for (let k = 0; k < 100; k++) {
  const hp = SD.sample(vp, r5), hn = SD.sample(vn, r5);
  const eastD = hp[1][2] | (1 << 0); // + det spelade ♦2
  if (eastD >> 10 & 1) withQ++; else assert.strictEqual(count(eastD), 2, "positivt utan dam kräver dubbelton");
  assert.ok(!(hn[1][2] >> 10 & 1), "negativt: öst har inte ♦Q");
}
assert.ok(withQ > 50, "positiv markering ger oftast damen hos öst: " + withQ);
assert.ok(!vp.relaxed && !vn.relaxed);

// 7. Utspelet följer bokens regel: väst startar med ♦8 mot 4♠ → i slumpen är ♦8 det kort regeln ger (singel eller dubbelton)
const R = require("../js/play-rules.js");
const b11 = hands("AQ3 KQ62 A952 64", "84 975 KT764 A82", "KJT962 A83 QJ3 9", "75 JT4 8 KQJT753");
const st7 = E.newPlay({ hands: b11, contract: "4S", declarer: "S" });
E.playCard(st7, E.parseCard("D8"));
const v7 = SD.view(st7, []);
for (let k = 0; k < 100; k++) {
  const h = SD.sample(v7, r5), d = h[3][2] | (1 << 6), rs = [];
  for (let r = 12; r >= 0; r--) if (d >> r & 1) rs.push(r);
  assert.strictEqual(R.leadCard(rs, false).rank, 6, "väst spelar ut ♦8 enligt regeln");
}

// 6. Likvärdiga kort: ingen slumpning behövs
const h6 = { hands: [[0, 0, 0, 0], [1 << 1 | 1 << 0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], turn: 1, trick: [], history: [] };
const r6 = SD.decide(solver, h6, opts);
assert.ok(r6.samples === 0 && r6.cards.length === 2, "3 och 2 är likvärdiga");

console.log("single-dummy: alla tester gick igenom");

// Parallella räknare: svaren vägs efter antalet slumpningar och bästa kort väljs som i decide
{
  const SD2 = require("../js/single-dummy.js");
  const c = (suit, rank, hit, tricks) => ({ suit, rank, hit, tricks });
  const a = { cards: [], samples: 10, stats: [c(0, 14, 0.8, 9), c(0, 2, 0.6, 9)] };
  const b = { cards: [], samples: 30, stats: [c(0, 14, 0.4, 9), c(0, 2, 0.6, 9)] };
  const r = SD2.combine([a, b]);
  require("assert").strictEqual(r.samples, 40);
  require("assert").deepStrictEqual(r.cards, [{ suit: 0, rank: 2 }]); // 0,6 mot 0,5
  const tie = SD2.combine([a, a]);
  require("assert").deepStrictEqual(tie.cards, [{ suit: 0, rank: 14 }]);
  const none = { cards: [{ suit: 1, rank: 3 }], samples: 0, stats: [] };
  require("assert").strictEqual(SD2.combine([none, none]), none);
  console.log("single-dummy.test.js: parallella svar slås ihop rätt");
}
