// Kör: node tests/play-rules.test.js
// Datorns kortspelsregler mot exemplen i boken "Spelföring" (lektion 1–9).
const assert = require("assert");
const E = require("../js/engine.js");
const R = require("../js/play-rules.js");

const ranks = (s) => [...s].map((c) => E.RANKS.indexOf(c)).sort((a, b) => b - a);
const lead = (s, nt) => E.RANKS[R.leadCard(ranks(s), nt).rank];
const hand = (str) => { const [S, H, D, C] = str.split(" "); return E.parseHand({ S, H, D, C: C || "" }); };
const name = (c) => E.cardName(c);
const bids = (...calls) => calls.map(([seat, call, convention]) => ({ seat, call, convention }));

/* ---------- Vilket kort i färgen (lektion 1, 3 och 7) ---------- */
const nt = { KQJ63: "K", QJ96: "Q", JT962: "J", AJT93: "T", QT97: "9", KJ852: "2", KJ85: "8", KJ5: "5", T98: "T" };
for (const [h, c] of Object.entries(nt)) assert.strictEqual(lead(h, true), c, "sang " + h);
const tr = { AK63: "A", KQ4: "K", QJ3: "Q", JT2: "J", 753: "3", 84: "8", KJ852: "2", KQ875: "K" };
for (const [h, c] of Object.entries(tr)) assert.strictEqual(lead(h, false), c, "trumf " + h);
// Vänd med rätt kort: huvudregeln på de kort man har kvar efter esset
assert.strictEqual(lead("T4", true), "T"); assert.strictEqual(lead("Q4", true), "Q"); assert.strictEqual(lead("T53", true), "3");

/* ---------- Utspel (väst spelar ut mot syd) ---------- */
const nt1 = bids(["S", "1NT"], ["W", "Pass"], ["N", "3NT"]);
const ol = (h, trump, b) => name(R.openingLead(hand(h), trump, b, 3));
assert.strictEqual(ol("KJ752 T97 K7 763", -1, nt1), "S2", "lektion 1");
assert.strictEqual(ol("T982 KQT85 J32 3", -1, nt1), "HK", "lektion 2");
assert.strictEqual(ol("T952 KT852 3 J32", -1, nt1), "H2", "lektion 5");
assert.strictEqual(ol("KQJT5 KT2 32 T32", -1, nt1), "SK", "lektion 6");
assert.strictEqual(ol("QJT95 985 86 K73", -1, nt1), "SQ", "lektion 9, exempel 1");
assert.strictEqual(ol("AQ63 JT95 K73 92", -1, nt1), "HJ", "lektion 9, exempel 2");
const s4 = bids(["S", "1S"], ["W", "Pass"], ["N", "3S"], ["E", "Pass"], ["S", "4S"]);
assert.strictEqual(ol("643 KQJ7 93 KJ32", 0, s4), "HK", "lektion 3");
assert.strictEqual(ol("643 KQ875 J3 KJ3", 0, s4), "HK", "lektion 4");
assert.strictEqual(ol("543 KQJ85 J83 K7", 0, s4), "HK", "lektion 8, korsstöld");
// Lektion 8: när självklart utspel saknas
assert.strictEqual(ol("T98 87532 J6 962", -1, nt1), "ST", "8a: hopplösa kort");
assert.strictEqual(ol("JT84 QT753 J62 7", -1, bids(["N", "1C"], ["E", "1D"], ["S", "1S"], ["W", "Pass"], ["N", "2C"], ["E", "Pass"], ["S", "3NT"])), "D2", "8b: partnerns färg");
assert.strictEqual(ol("J74 KJ52 Q52 J74", -1, bids(["N", "1H"], ["E", "Pass"], ["S", "1S"], ["W", "Pass"], ["N", "2D"], ["E", "Pass"], ["S", "3NT"])), "C4", "8c: objuden färg");
// Stayman räknas inte som en klöverfärg
assert.ok(!R.auctionInfo(bids(["S", "1NT"], ["N", "2C", "Stayman"]), 3).opp.has(3));
assert.ok(R.auctionInfo(bids(["S", "1NT"], ["W", "Pass"], ["N", "2C"]), 3).stayman);

/* ---------- Under spelet ----------
   opt = alla lagliga kort, som om lösaren tycker att de är lika bra; då syns bokens regel. */
function position(h, contract, declarer, plays) {
  const st = E.newPlay({ hands: h, contract, declarer });
  for (const c of plays) E.playCard(st, E.parseCard(c));
  return st;
}
const pick = (st) => name(R.pickCard(E.legalCards(st, st.turn), st));
const deal = (N, E_, S, W) => { const f = (x) => { const [a, b, c, d] = x.split(" "); return { S: a, H: b, D: c, C: d }; }; return { N: f(N), E: f(E_), S: f(S), W: f(W) }; };
// Fyller ut en giv: spec = {N:{S:"963"}, …}. Korten som inte nämns delas ut så att alla får 13.
function fill(spec) {
  const h = {}, used = new Set();
  for (const p of "NESW") { h[p] = { S: "", H: "", D: "", C: "" }; for (const [s, cs] of Object.entries(spec[p] || {})) { h[p][s] = cs; for (const c of cs) used.add(s + c); } }
  const size = (p) => Object.values(h[p]).join("").length;
  for (const s of "CDHS") for (const c of E.RANKS) {
    if (used.has(s + c)) continue;
    const free = [..."NESW"].filter((x) => size(x) < 13).sort((a, b) => size(a) - size(b));
    const p = free.find((x) => !(spec[x] && spec[x][s] !== undefined)) || free[0];
    h[p][s] = (h[p][s] + c).split("").sort((a, b) => E.RANKS.indexOf(b) - E.RANKS.indexOf(a)).join("");
  }
  return h;
}
const rest = (...have) => "AKQJT98765432".split("").filter((c) => !have.join("").includes(c)).join("");

// Lektion 2: partnern startar med ♦A mot 4♠, bordet ♦853 – a) ♦962 → 9, b) ♦Q92 → 2, c) ♦92 → 2 (stöld)
const l2 = (east) => {
  const west = "AK7" + (east.includes("Q") ? "" : "Q");
  return position(fill({ N: { D: "853" }, E: { D: east, S: "7" }, W: { D: west }, S: { D: rest("853", east, west) } }), "4S", "S", ["DA", "D3"]);
};
assert.strictEqual(pick(l2("962")), "D9", "2a: negativ");
assert.strictEqual(pick(l2("Q92")), "D2", "2b: positiv med damen");
assert.strictEqual(pick(l2("92")), "D2", "2c: dubbelton, vill stjäla");
// Lektion 2, spelföraren: väst ♥K mot 3NT, bordet ♥73 – öst ♥942 markerar negativt med ♥9
const odla = deal("K65 73 A87 JT954", "QJ7 942 Q65 A876", "A43 AJ6 KT94 KQ2", "T982 KQT85 J32 3");
assert.strictEqual(pick(position(odla, "3NT", "S", ["HK", "H3"])), "H9", "lektion 2: öst ♥9");

// Lektion 4: tredje hand – högt, men inte högre än nödvändigt. Väst ♠2, bordet (nord) lägger lågt.
const l4 = (n, e, s) => position(fill({ N: { S: n }, E: { S: e }, S: { S: s }, W: { S: rest(n, e, s) } }), "3NT", "S", ["S2", "S3"]);
assert.strictEqual(pick(l4("963", "QT4", "AKJ")), "SQ", "4a: ♠QT4 mot ♠963 → damen");
assert.strictEqual(pick(l4("963", "QJ4", "AKT")), "SJ", "4b: ♠QJ4 → knekten");
assert.strictEqual(pick(l4("963", "QJT4", "AK")), "ST", "4c: ♠QJT4 → tian");
assert.strictEqual(pick(l4("J63", "QT4", "AK9")), "ST", "4d: ♠QT4 mot ♠J63 → tian");

// Lektion 5: andra hand – lågt, men täck ensam honnör. Bordet (nord) ♠J95, öst ♠K84. Nord tar sig in på ♥A.
const l5 = fill({ N: { S: "J95", H: "AK" }, E: { S: "K84", H: "Q" }, S: { S: "AQ76", H: "J" }, W: { S: "T32", H: rest("AK", "Q", "J") } });
const after = () => { const st = position(l5, "3NT", "S", ["H2", "HA", "HQ", "HJ"]); E.finishTrick(st); return st; };
const lowLead = after(); assert.strictEqual(lowLead.turn, 0);
E.playCard(lowLead, E.parseCard("S5"));
assert.strictEqual(pick(lowLead), "S4", "lektion 5: lågt i andra hand");
const jackLead = after(); E.playCard(jackLead, E.parseCard("SJ"));
assert.strictEqual(pick(jackLead), "SK", "lektion 5: täck ensam honnör");

// Lektion 1, spelföraren: korta handens honnörer först (♥AQ mot ♥KJ64)
const kort = deal("64 KJ64 T85 QJ84", "Q98 8532 QJ2 T92", "AT3 AQ A9643 AK5", "KJ752 T97 K7 763");
const st1 = position(kort, "3NT", "S", ["S2", "S4", "S8", "SA"]); E.finishTrick(st1);
const hearts = E.legalCards(st1, 2).filter((c) => c.suit === 1); // bara hjärter, så att regeln syns
assert.strictEqual(name(R.pickCard(hearts, st1)), "HA", "korta handens honnörer först");

// Lektion 7: vänd tillbaka partnerns färg med rätt kort (öst tar esset och vänder)
const l7 = (east) => { const west = (east.includes("Q") ? "J" : "Q") + "72"; return fill({ N: { S: "96" }, E: { S: east }, W: { S: west }, S: { S: rest("96", east, west) } }); };
for (const [east, card] of [["AT4", "ST"], ["AQ4", "SQ"], ["AT53", "S3"]]) {
  const st = position(l7(east), "3NT", "S", ["S2", "S6", "SA"]);
  E.playCard(st, E.legalCards(st, 2).slice(-1)[0]); E.finishTrick(st);
  assert.strictEqual(st.turn, 1);
  assert.strictEqual(pick(st), card, "lektion 7: " + east);
}

// Utspelsrättning: alla givar får ett rekommenderat utspel med namn, och betyget grön/gul/röd
{
  const fs = require("fs"), path = require("path"), dir = path.join(__dirname, "../data");
  let n = 0, book = 0;
  for (const f of fs.readdirSync(dir).filter((f) => /^[ABCDE]\d+\.json$/.test(f)) /* bokgivarna */) for (const d of JSON.parse(fs.readFileSync(path.join(dir, f))).deals) {
    const a = d.answer, ct = E.parseContract(a.contract), leader = (E.seatIndex(a.declarer) + 1) & 3;
    const hand = E.parseHand(d.hands[E.SEATS[leader]]), lead = E.parseCard(d.openingLead);
    const adv = R.leadAdvice(hand, ct.trump, d.auction, leader, lead);
    assert.ok(adv.length >= 1 && adv.length <= 2 && adv.every((x) => x.why), d.id);
    if (d.id !== "E11-3") assert.strictEqual(R.leadGrade(lead, adv), "ok", d.id + ": bokens utspel ska bli grönt"); // E11-3: tryckfel i boken (utspelet hör till fel spelförare)
    n++; if (adv.length === 1) book++;
  }
  assert.strictEqual(n, 514);
  const adv = [{ suit: 3, rank: 12, why: "ess från ess-kung" }];
  assert.strictEqual(R.leadGrade({ suit: 3, rank: 11 }, adv), "warn");
  assert.strictEqual(R.leadGrade({ suit: 1, rank: 4 }, adv), "bad");
  assert.strictEqual(R.cardReason([12, 11, 10, 3], 12, true), "högst från sekvens");
  assert.strictEqual(R.cardReason([12, 11, 4], 12, false), "ess från ess-kung");
}

console.log("play-rules: alla tester gick igenom");
