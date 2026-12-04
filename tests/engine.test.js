// Kör: node tests/engine.test.js
const assert = require("assert");
const E = require("../js/engine.js");
const deals = require("./fixtures/gamla-B4.json").deals;

// Stickvinnare
const T = (arr) => arr.map(([seat, c]) => ({ seat, ...E.parseCard(c) }));
assert.strictEqual(E.trickWinner(T([[0, "SA"], [1, "SK"], [2, "S2"], [3, "S3"]]), -1), 0, "högsta i utspelad färg");
assert.strictEqual(E.trickWinner(T([[0, "SA"], [1, "HK"], [2, "S2"], [3, "S3"]]), -1), 0, "annan färg vinner inte i sang");
assert.strictEqual(E.trickWinner(T([[0, "SA"], [1, "H2"], [2, "S2"], [3, "S3"]]), 1), 1, "trumf vinner");
assert.strictEqual(E.trickWinner(T([[0, "SA"], [1, "H2"], [2, "H3"], [3, "S3"]]), 1), 2, "högsta trumf vinner");
assert.strictEqual(E.trickWinner(T([[3, "C5"], [0, "D9"], [1, "DA"], [2, "C6"]]), 2), 1, "ruff över utspel");

// Kontrakt och kort
assert.deepStrictEqual(E.parseContract("4H"), { level: 4, trump: 1 });
assert.deepStrictEqual(E.parseContract("3NT"), { level: 3, trump: -1 });
assert.deepStrictEqual(E.parseContract("6S"), { level: 6, trump: 0 });
assert.deepStrictEqual(E.parseCard("DA"), { suit: 2, rank: 12 });
assert.throws(() => E.parseContract("8H"));

// Ny giv: utspelaren sitter till vänster om spelföraren
let st = E.newPlay({ hands: deals[0].hands, contract: "4H", declarer: "S" });
assert.strictEqual(st.turn, 3, "Väst spelar ut mot Syd");
assert.strictEqual(st.dummy, 0, "Nord är blind");
assert.strictEqual(E.legalCards(st, 3).length, 13, "utspel: alla 13 kort");
assert.strictEqual(E.legalCards(st, 0).length, 0, "bara den som har tur får spela");

// Färgtvång
E.playCard(st, E.parseCard("DA"));
const north = E.legalCards(st, 0);
assert.ok(north.every((c) => c.suit === 2), "Nord har ruter och måste följa: " + north.length);
assert.throws(() => E.playCard(st, E.parseCard("SA")), /Olagligt/);
// Följer ej färg när man saknar den
E.playCard(st, E.parseCard("D7")); // Nord
assert.strictEqual(st.turn, 1);
const east = E.legalCards(st, 1);
assert.ok(east.every((c) => c.suit === 2), "Öst har ruter");
E.playCard(st, E.parseCard("D2")); // Öst
const south = E.legalCards(st, 2);
assert.strictEqual(south.length, 4, "Syd har fyra ruter"); // QJT9
E.playCard(st, E.parseCard("DQ"));
assert.ok(st.pending && st.turn === -1, "sticket väntar på finishTrick");
assert.strictEqual(E.legalCards(st, 3).length, 0);
assert.strictEqual(E.finishTrick(st), 3, "Väst tog sticket med ruter ess");
assert.deepStrictEqual(st.tricks, [0, 1]);
assert.strictEqual(st.turn, 3, "vinnaren spelar ut");

// Hel giv: spela lagliga kort, 13 stick, summa 13
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
for (const deal of deals) for (const trial of [0, 1, 2]) {
  const s = E.newPlay({ hands: deal.hands, contract: deal.answer.contract, declarer: deal.answer.declarer });
  let plays = 0;
  while (!s.done) {
    if (s.pending) { E.finishTrick(s); continue; }
    const l = E.legalCards(s, s.turn);
    assert.ok(l.length > 0);
    E.playCard(s, l[Math.floor(rnd() * l.length)]); plays++;
  }
  assert.strictEqual(plays, 52);
  assert.strictEqual(s.tricks[0] + s.tricks[1], 13);
  assert.strictEqual(s.history.length, 13);
}
// Felaktig giv avvisas
const bad = JSON.parse(JSON.stringify(deals[0].hands)); bad.N.S = "AJ8";
assert.throws(() => E.newPlay({ hands: bad, contract: "4H", declarer: "S" }), /13 kort/);
// Slutkontrakt ur budgivningen
const B = (s) => s.split(" ").map((x) => { const [seat, call] = x.split(":"); return { seat, call }; });
assert.deepStrictEqual(E.finalContract(B("S:1H W:Pass N:2NT E:Pass S:4H W:Pass N:Pass E:Pass")), { call: "4H", declarer: "S", dbl: "" });
assert.deepStrictEqual(E.finalContract(B("S:1H W:Pass N:Pass E:Pass")), { call: "1H", declarer: "S", dbl: "" });
assert.deepStrictEqual(E.finalContract(B("S:1H W:Pass N:3H E:Pass S:4H W:Pass N:Pass E:Pass")), { call: "4H", declarer: "S", dbl: "" }, "första som bjöd hjärter");
assert.deepStrictEqual(E.finalContract(B("S:1C W:Pass N:1H E:Pass S:2H W:Pass N:4H E:Pass S:Pass W:Pass")), { call: "4H", declarer: "N", dbl: "" }, "Nord bjöd hjärter först");
assert.deepStrictEqual(E.finalContract(B("N:1S E:2H S:Pass W:4H N:Double E:Pass S:Pass W:Pass")), { call: "4H", declarer: "E", dbl: "X" });
assert.deepStrictEqual(E.finalContract(B("N:1NT E:Pass S:3NT W:Double N:Redouble E:Pass S:Pass W:Pass")), { call: "3NT", declarer: "N", dbl: "XX" });
assert.strictEqual(E.finalContract(B("N:Pass E:Pass S:Pass W:Pass")), null, "alla passar");
console.log("OK – spelreglerna stämmer");
