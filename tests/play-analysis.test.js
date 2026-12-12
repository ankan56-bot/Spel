// Kör: node tests/play-analysis.test.js
const assert = require("assert");
const E = require("../js/engine.js");
const PA = require("../js/play-analysis.js");
const SD = require("../js/single-dummy.js");
const { createSolver } = require("../js/dds.js");
const f = (x) => { const [a, b, c, d] = x.split(" "); return { S: a, H: b, D: c, C: d }; };
const hands = { N: f("K65 73 A87 JT954"), E: f("QJ7 942 Q65 A876"), S: f("A43 AJ6 KT94 KQ2"), W: f("T982 KQT85 J32 3") };
// Spela ett helt spel: alltid första lagliga kortet
const st = E.newPlay({ hands, contract: "3NT", declarer: "S" });
while (!st.done) { const c = E.legalCards(st, st.turn)[0]; E.playCard(st, c); if (st.pending) E.finishTrick(st); }
const pos = PA.positions(hands, "3NT", "S", st.history, (s) => s === 0 || s === 2);
assert.ok(pos.length > 0 && pos.every((p) => p.seat === 0 || p.seat === 2), "bara egna platser");
assert.ok(pos.every((p) => p.st.turn === p.seat && E.legalCards(p.st, p.seat).length >= 2));
assert.strictEqual(pos[0].trick >= 1, true);
// judge: ett uppenbart sämre kort ger misstag, bästa kortet inget
const stats = [{ suit: 0, rank: 12, hit: 0.9, tricks: 9 }, { suit: 1, rank: 3, hit: 0.2, tricks: 7 }, { suit: 2, rank: 3, hit: 0.2, tricks: 7 }];
assert.strictEqual(PA.judge(stats, { suit: 1, rank: 3 }).kind, "miss");
assert.strictEqual(PA.judge(stats, { suit: 0, rank: 12 }).kind, "good");
assert.strictEqual(PA.judge([{ suit: 0, rank: 1, hit: 0.5, tricks: 8 }, { suit: 0, rank: 2, hit: 0.5, tricks: 8 }], { suit: 0, rank: 2 }), null);
// Hela kedjan med riktig lösare: inget kast, och stats finns för alla lagliga kort
const solver = createSolver();
const p = pos[pos.length - 1];
const r = SD.decide(solver, p.st, { seed: 3, budget: 200, min: 4, max: 6, bids: [] });
assert.ok(r && r.stats.length === E.legalCards(p.st, p.seat).length);
console.log("play-analysis ok");
