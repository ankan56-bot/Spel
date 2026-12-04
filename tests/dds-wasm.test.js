/* Testar DDS-modulen (WebAssembly) mot den gamla JS-lösaren och mot en enkel uttömmande sökning.
   Kräver att dds/dist/spel_dds.js är byggd (dds/build-wasm.sh). Saknas den hoppas testet över.
   Kör: node tests/dds-wasm.test.js */
const fs = require("fs"), path = require("path");
const dist = path.join(__dirname, "../dds/dist/spel_dds.js");
if (!fs.existsSync(dist)) { console.log("Hoppar över – dds/dist/spel_dds.js är inte byggd"); process.exit(0); }
const Engine = require("../js/engine.js");
const { createSolver } = require("../js/dds.js");
const { wrapSpelDds } = require("../js/dds-wasm.js");
const createSpelDds = require(dist);

let seed = 2026;
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
function randomHands() {
  const c = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  const h = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
  c.forEach((x, i) => { h[i % 4][Math.floor(x / 13)] |= 1 << (x % 13); });
  return h;
}
function position(skip) {
  const st = { hands: randomHands(), trump: rnd(5) - 1, leader: rnd(4), trick: [], tricks: [0, 0], history: [], done: false, pending: false };
  st.turn = st.leader;
  for (let k = 0; k < skip; k++) {
    const legal = Engine.legalCards(st, st.turn);
    Engine.playCard(st, legal[rnd(legal.length)]);
    if (st.pending) Engine.finishTrick(st);
  }
  return st;
}
// Uttömmande sökning (NS:s stick), bara för små ställningar
function brute(st) {
  const memo = new Map();
  const copy = (s) => ({ ...s, hands: s.hands.map((h) => h.slice()), trick: s.trick.slice(), tricks: s.tricks.slice(), history: [] });
  function go(s) {
    if (s.done) return 0;
    const key = s.trick.length ? null : JSON.stringify([s.hands, s.turn]);
    if (key && memo.has(key)) return memo.get(key);
    const max = (s.turn & 1) === 0;
    let best = max ? -1 : 99;
    for (const c of Engine.legalCards(s, s.turn)) {
      const t = copy(s); Engine.playCard(t, c);
      let add = 0;
      if (t.pending) add = (Engine.finishTrick(t) & 1) === 0 ? 1 : 0;
      const v = add + go(t);
      best = max ? Math.max(best, v) : Math.min(best, v);
    }
    if (key) memo.set(key, best);
    return best;
  }
  return go(st);
}

(async () => {
  const dds = wrapSpelDds(await createSpelDds());
  const js = createSolver();
  let fails = 0;
  const fail = (...a) => { fails++; if (fails <= 5) console.log("FEL", ...a); };

  // 1) Små ställningar (högst 5 stick kvar): DDS ska stämma exakt med uttömmande sökning
  for (let i = 0; i < 300; i++) {
    const st = position(32 + rnd(17));
    const r = dds.solve(st.hands.map((h) => h.slice()), st.trump, st.trick, st.turn);
    const b = brute(st);
    if (r.value !== b) fail("värde", i, r.value, b);
    const legal = Engine.legalCards(st, st.turn).length;
    if (r.cards.length !== legal) fail("antal kort", i, r.cards.length, legal);
  }
  // 2) Större ställningar: samma värde som JS-lösaren, och JS:s optimala kort finns bland DDS:s
  let diffJs = 0, tJs = 0, tDds = 0;
  for (let i = 0; i < 300; i++) {
    const st = position(20 + rnd(29));
    let t0 = Date.now();
    const r = dds.solve(st.hands.map((h) => h.slice()), st.trump, st.trick, st.turn);
    tDds += Date.now() - t0; t0 = Date.now();
    const j = js.solve(st.hands.map((h) => h.slice()), st.trump, st.trick, st.turn);
    tJs += Date.now() - t0;
    const opt = new Set(r.optimal.map((c) => c.suit * 13 + c.rank));
    if (r.value !== j.value || !j.optimal.every((c) => opt.has(c.suit * 13 + c.rank))) diffJs++;
  }
  // den gamla lösaren har enstaka fel (se dds/README.md) – mer än ett fåtal skillnader är ett fel i DDS-kopplingen
  if (diffJs > 3) fail("för många skillnader mot JS-lösaren", diffJs);
  // 3) Hel dubbeldummytabell för några givar: tricksNS ska stämma med solve
  let tTable = 0;
  for (let k = 0; k < 3; k++) {
    const hands = randomHands();
    const t0 = Date.now();
    for (let tr = -1; tr < 4; tr++) for (let leader = 0; leader < 4; leader++) {
      const v = dds.tricksNS(hands, tr, leader);
      if (k === 0 && leader === 0) {
        const s = dds.solve(hands.map((h) => h.slice()), tr, [], leader);
        if (s.value !== v) fail("tricksNS", tr, v, s.value);
      }
      if (v < 0 || v > 13) fail("tabellvärde", v);
    }
    tTable += Date.now() - t0;
  }
  console.log(`DDS ${tDds} ms, JS ${tJs} ms (300 ställningar, ${diffJs} skillnader mot JS); tabell i snitt ${Math.round(tTable / 3)} ms`);
  if (fails) { console.log(fails + " fel"); process.exit(1); }
  console.log("OK – DDS-modulen stämmer");
})();
