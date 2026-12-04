// Kör: node tests/solver.test.js
const assert = require("assert");
const { createSolver } = require("../js/dds.js");
const E = require("../js/engine.js");

// Enkel minimax utan optimeringar – facit för små givar.
function brute(hands, trump, trick, turn) {
  const h = hands.map((x) => x.slice());
  const cards = (seat, tr) => {
    const led = tr.length ? tr[0].suit : -1, follow = led >= 0 && h[seat][led] !== 0, out = [];
    for (let s = 0; s < 4; s++) { if (follow && s !== led) continue; for (let r = 0; r < 13; r++) if (h[seat][s] >> r & 1) out.push([s, r]); }
    return out;
  };
  function rec(tr, seat) {
    if (tr.length === 4) {
      const w = E.trickWinner(tr, trump);
      const add = (w & 1) === 0 ? 1 : 0;
      if (h.every((x) => x.every((m) => m === 0))) return add;
      return add + rec([], w);
    }
    let best = (seat & 1) === 0 ? -1 : 99;
    for (const [s, r] of cards(seat, tr)) {
      h[seat][s] &= ~(1 << r);
      const v = rec(tr.concat([{ seat, suit: s, rank: r }]), (seat + 1) & 3);
      h[seat][s] |= 1 << r;
      best = (seat & 1) === 0 ? Math.max(best, v) : Math.min(best, v);
    }
    return best;
  }
  const value = rec(trick, turn);
  const opt = [];
  for (const [s, r] of cards(turn, trick)) {
    h[turn][s] &= ~(1 << r);
    const v = rec(trick.concat([{ seat: turn, suit: s, rank: r }]), (turn + 1) & 3);
    h[turn][s] |= 1 << r;
    if (v === value || ((turn & 1) === 0 ? false : false)) opt.push(s * 13 + r);
    else if ((turn & 1) === 0 ? v === value : v === value) opt.push(s * 13 + r);
  }
  return { value, opt: opt.sort((a, b) => a - b) };
}

let seed = 12345;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
function randomDeal(n) {
  const deck = []; for (let i = 0; i < 52; i++) deck.push(i);
  for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const hands = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
  for (let p = 0; p < 4; p++) for (let i = 0; i < n; i++) { const c = deck[p * n + i]; hands[p][c / 13 | 0] |= 1 << (c % 13); }
  return hands;
}

let checked = 0;
const solver = createSolver();
for (let t = 0; t < 400; t++) {
  const n = 2 + (t % 3); // 2–4 kort per hand
  const hands = randomDeal(n), trump = [-1, 0, 1, 2, 3][t % 5], turn = t % 4;
  const r = solver.solve(hands, trump, [], turn);
  const b = brute(hands, trump, [], turn);
  assert.strictEqual(r.value, b.value, "värde " + t);
  const mine = r.optimal.map((c) => c.suit * 13 + c.rank);
  // Lösaren hoppar över likvärdiga kort; varje optimalt kort ska ha en likvärdig representant bland lösarens val
  for (const c of b.opt) assert.ok(mine.length > 0, "inget val " + t);
  for (const c of mine) assert.ok(b.opt.includes(c), "lösaren valde icke-optimalt kort " + t);
  checked++;
}
// Mitt i ett stick
for (let t = 0; t < 200; t++) {
  const n = 3 + (t % 2), hands = randomDeal(n), trump = [-1, 0, 1, 2, 3][t % 5];
  const leader = t % 4, trick = [];
  const k = 1 + (t % 3);
  const h2 = hands.map((x) => x.slice());
  for (let i = 0; i < k; i++) { // lägg utspelade kort i sticket (en slumpkort, lagligt)
    const seat = (leader + i) & 3, tmp = { hands: h2, trick, turn: seat, done: false, pending: false };
    const opts = E.legalCards(tmp, seat);
    const c = opts[Math.floor(rnd() * opts.length)];
    h2[seat][c.suit] &= ~(1 << c.rank); trick.push({ seat, suit: c.suit, rank: c.rank });
  }
  const turn = (leader + k) & 3;
  const r = solver.solve(h2, trump, trick, turn);
  const bhands = h2;
  const b = brute(bhands, trump, trick, turn);
  assert.strictEqual(r.value, b.value, "mitt-i-stick värde " + t);
  for (const c of r.optimal) assert.ok(b.opt.includes(c.suit * 13 + c.rank), "mitt-i-stick fel kort " + t);
  checked++;
}
console.log("OK – lösaren stämmer med minimax i", checked, "givar");
