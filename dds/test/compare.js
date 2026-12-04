/* Jämför DDS-modulen med den gamla JS-lösaren (js/dds.js) på slumpade ställningar.
   Kör: node dds/test/compare.js <sökväg till testprogrammet cli> [antal]
   (cli byggs med dds/build-native.sh) */
const { spawn } = require("child_process");
const path = require("path");
const Engine = require(path.join(__dirname, "../../js/engine.js"));
const { createSolver } = require(path.join(__dirname, "../../js/dds.js"));

const cliPath = process.argv[2], N = +(process.argv[3] || 200);
let seed = 12345;
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };

function randomDeal() {
  const cards = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  const hands = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
  cards.forEach((c, i) => { hands[i % 4][Math.floor(c / 13)] |= 1 << (c % 13); });
  return hands;
}
function position(skip) {
  const hands = randomDeal();
  const st = { hands, trump: rnd(5) - 1, leader: rnd(4), turn: 0, trick: [], tricks: [0, 0], history: [], done: false, pending: false };
  st.turn = st.leader;
  for (let k = 0; k < skip; k++) {
    const legal = Engine.legalCards(st, st.turn);
    Engine.playCard(st, legal[rnd(legal.length)]);
    if (st.pending) Engine.finishTrick(st);
  }
  return st;
}

const proc = spawn(cliPath, [], { stdio: ["pipe", "pipe", "inherit"] });
let buf = "", waiting = null;
proc.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); const w = waiting; waiting = null; w(line); } });
const ask = (line) => new Promise((res) => { waiting = res; proc.stdin.write(line + "\n"); });

(async () => {
  const js = createSolver();
  let bad = 0, tJs = 0, tDds = 0;
  for (let i = 0; i < N; i++) {
    const st = position(20 + rnd(29)); // 20–48 kort redan spelade, så att JS-lösaren hinner
    const masks = st.hands.flat();
    const t = [0, 0, 0, 0, 0, 0];
    st.trick.forEach((c, k) => { t[2 * k] = c.suit; t[2 * k + 1] = c.rank; });
    const leader = st.trick.length ? st.trick[0].seat : st.turn;
    const line = await ask(["S", st.trump < 0 ? 4 : st.trump, leader, st.trick.length, ...t, ...masks].join(" "));
    const [res, ms] = line.split("|");
    tDds += +ms;
    const nums = res.trim().split(/\s+/).map(Number);
    const cards = [];
    for (let k = 0; k < nums[0]; k++) cards.push({ suit: nums[1 + 3 * k], rank: nums[2 + 3 * k], score: nums[3 + 3 * k] });
    const best = Math.max(...cards.map((c) => c.score));
    const n = st.hands[st.turn].reduce((a, m) => a + m.toString(2).split("1").length - 1, 0);
    const ddsValue = (st.turn & 1) === 0 ? best : n - best;
    const ddsOpt = cards.filter((c) => c.score === best).map((c) => c.suit * 13 + c.rank).sort((a, b) => a - b).join(",");
    const legal = Engine.legalCards(st, st.turn).map((c) => c.suit * 13 + c.rank).sort((a, b) => a - b).join(",");
    const all = cards.map((c) => c.suit * 13 + c.rank).sort((a, b) => a - b).join(",");
    const t0 = Date.now();
    const r = js.solve(st.hands.map((h) => h.slice()), st.trump, st.trick, st.turn);
    tJs += Date.now() - t0;
    const jsOpt = r.optimal.map((c) => c.suit * 13 + c.rank).sort((a, b) => a - b).join(",");
    // Den gamla lösaren tar bara med ett kort per sekvens av likvärdiga kort; DDS tar med alla.
    const subset = r.optimal.every((c) => ddsOpt.split(",").includes(String(c.suit * 13 + c.rank)));
    if (r.value !== ddsValue || !subset || all !== legal) {
      bad++;
      if (bad <= 5) console.log("SKILLNAD", { i, trump: st.trump, trick: st.trick, js: [r.value, jsOpt], dds: [ddsValue, ddsOpt], legal, all });
    }
  }
  console.log(`${N} ställningar, ${bad} skillnader. Tid JS ${tJs} ms, DDS ${tDds.toFixed(0)} ms`);
  proc.stdin.end();
  process.exit(bad ? 1 : 0);
})();
