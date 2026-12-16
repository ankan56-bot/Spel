// Kör: node tests/play-analysis.test.js
const assert = require("assert");
const E = require("../js/engine.js");
const PA = require("../js/play-analysis.js");
const { createSolver } = require("../js/dds.js");
const f = (x) => { const [a, b, c, d] = x.split(" "); return { S: a, H: b, D: c, C: d }; };
const hands = { N: f("K65 73 A87 JT954"), E: f("QJ7 942 Q65 A876"), S: f("A43 AJ6 KT94 KQ2"), W: f("T982 KQT85 J32 3") };
// JS-lösaren ger bara de bästa korten – gör om till samma form som DDS (stick per lagligt kort)
const js = createSolver();
const solver = { solve(h, trump, trick, turn) {
  const r = js.solve(h, trump, trick, turn), st = { hands: h, turn, trick, done: false, pending: false };
  const left = h[turn].reduce((a, m) => a + E.popcount(m), 0), best = turn % 2 === 0 ? r.value : left - r.value;
  const cards = E.legalCards(st, turn).map((c) => Object.assign({ score: r.optimal.some((o) => o.suit === c.suit && o.rank === c.rank) ? best : best - 1 }, c));
  return { value: r.value, optimal: r.optimal, cards };
} };
// Spela ett helt spel: alltid första lagliga kortet
const st = E.newPlay({ hands, contract: "3NT", declarer: "S" });
while (!st.done) { const c = E.legalCards(st, st.turn)[0]; E.playCard(st, c); if (st.pending) E.finishTrick(st); }
const tl = PA.timeline(solver, hands, "3NT", "S", st.history, [true, false, true, false]);
assert.strictEqual(tl.steps.length, 52);
assert.strictEqual(tl.goal, 9);
assert.ok(tl.steps.filter((p) => p.user).every((p) => p.seat % 2 === 0), "bara egna platser");
assert.ok(tl.steps.every((p) => !(p.lost && p.gift) && (p.seat % 2 === 0 ? p.after <= p.before : p.after >= p.before)), "egna kort kan bara kosta, motpartens bara ge");
assert.strictEqual(PA.timeline(solver, hands, "3NT", "S", st.history, [false, true, false, true]).goal, 5);
assert.strictEqual(PA.topTricks(hands, "S"), 5);
// compare: ett klart sämre kort räknas, ett likvärdigt gör det inte
const hits = (n) => Array.from({ length: 100 }, (_, i) => (i < n ? 1 : 0));
const mk = (rank, n) => ({ suit: 0, rank, hit: n / 100, tricks: 8 + n / 100, hits: hits(n), all: hits(n).map((h) => 8 + h) });
assert.ok(PA.clearly(PA.compare([mk(12, 90), mk(2, 40)], { suit: 0, rank: 2 })));
assert.ok(!PA.clearly(PA.compare([mk(12, 52), mk(2, 50)], { suit: 0, rank: 2 })));
console.log("play-analysis ok");

// idea: ingen mask när esset redan är spelat, och rätt råd vid överstöld
{
  const C = (suit, rank) => ({ suit, rank });
  const h = (s, hh, d, c) => E.parseHand({ S: s, H: hh, D: d, C: c });
  const hands = [h("32", "", "", ""), h("9", "8", "", ""), h("KQ", "", "", ""), h("T", "7", "", "")];
  const lead = (gone) => ({ hands, trump: -1, declarer: 0, dummy: 2, trick: [], history: [{ cards: gone }] });
  assert.ok(!/maska/.test(PA.idea(lead([C(0, 12)]), 0, C(0, 1), C(1, 0))), "esset borta: säkert stick, ingen mask");
  assert.strictEqual(PA.idea(lead([C(0, 12)]), 0, C(0, 1), C(1, 0)), "spela till ♠K i den andra handen");
  assert.ok(/maska/.test(PA.idea(lead([]), 0, C(0, 1), C(1, 0))), "esset kvar ute: mask");
  const ruff = { hands, trump: 2, declarer: 0, dummy: 2, trick: [{ seat: 3, suit: 3, rank: 8 }], history: [] };
  assert.strictEqual(PA.idea(ruff, 0, C(2, 10), C(2, 3)), "stjäla högre, så att motståndarna inte kan stjäla över");
  ruff.trick.push({ seat: 0, suit: 2, rank: 6 });
  assert.strictEqual(PA.idea(ruff, 1, C(2, 10), C(2, 3)), "stjäla över med ♦Q i stället för att stjäla för lågt");
  console.log("play-analysis idea ok");
}

// grade: störst först, och stick som motspelarna gav tillbaka räknas inte
{
  const st = (trick, before, after, user) => ({ trick, before, after, user, lost: user && before >= 9 && after < 9 });
  const g = PA.grade([st(2, 10, 9, true), st(3, 9, 8, true), st(5, 8, 6, true)], false);
  assert.deepStrictEqual(g.map((x) => [x.p.trick, x.level, x.cost]), [[3, 1, 1], [5, 2, 2], [2, 2, 1]]);
  assert.strictEqual(PA.grade([st(2, 9, 8, true), st(3, 8, 9, false)], true).length, 0);
  console.log("play-analysis grade ok");
}
