/* Jämför två versioner av budmotorn på samma slumpgivar och räknar resultatet med double dummy (IMP, ingen i zonen).
   Kör: node tools/jamfor.js <annan-katalog> [antal=3000] [seed=1]
   Exempel: git worktree add /tmp/main-wt main && node tools/jamfor.js /tmp/main-wt 3000
   Kräver dds/build/cli (bash dds/build-native.sh). Bara givar där slutkontraktet skiljer sig löses. */
const path = require("path"), { spawnSync } = require("child_process");
const [other, nArg, sArg] = process.argv.slice(2);
if (!other) { console.error("Ange katalogen med den andra versionen"); process.exit(1); }
const N = +(nArg || 3000); let seed = +(sArg || 1);
const C = require("../js/bid/core.js"), A = require("../js/bid/ostord.js");
const B = require(path.resolve(other, "js/bid/ostord.js"));
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const RK = "23456789TJQKA", SU = "SHDC", SEATS = "NESW";
function deal() {
  const c = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  const hands = {};
  SEATS.split("").forEach((p, k) => { const h = { S: "", H: "", D: "", C: "" }; c.slice(k * 13, k * 13 + 13).sort((a, b) => b - a).forEach((x) => { h[SU[Math.floor(x / 13)]] += RK[x % 13]; }); hands[p] = h; });
  return { hands, dealer: SEATS[rnd(4)] };
}
function auction(E, d) {
  const calls = [], log = [];
  for (let n = 0; n < 60; n++) {
    const info = C.auctionInfo(calls, d.dealer); if (info.over) break;
    const r = E.decide(d.hands[info.turn], calls, d.dealer); calls.push(r.call); log.push({ seat: info.turn, ...r });
  }
  return { calls, log, ct: C.contract(calls, d.dealer) };
}
// Poäng för NS (ingen i zonen)
function score(ct, tricks) {
  if (!ct) return 0;
  const ns = "NS".includes(ct.declarer) ? 1 : -1, need = ct.level + 6, mult = ct.doubled === 2 || /XX$/.test(ct.call) ? 4 : ct.doubled === 1 || /X$/.test(ct.call) ? 2 : 1;
  let s;
  if (tricks >= need) {
    const per = ct.strain >= 2 ? 30 : 20, base = (ct.strain === 4 ? 10 : 0) + per * ct.level;
    const bt = base * mult, over = tricks - need;
    s = bt + (bt >= 100 ? 300 : 50) + (ct.level === 6 ? 500 : ct.level === 7 ? 1000 : 0) + (mult > 1 ? 50 * (mult / 2) : 0) + over * (mult > 1 ? 100 * (mult / 2) : per);
  } else {
    const d = need - tricks;
    s = mult === 1 ? -50 * d : -(mult / 2) * [100, 300, 500, 800, 1100, 1400, 1700, 2000, 2300, 2600, 2900, 3200, 3500][d - 1];
  }
  return ns * s;
}
const IMP = [20, 50, 90, 130, 170, 220, 270, 320, 370, 430, 500, 600, 750, 900, 1100, 1300, 1500, 1750, 2000, 2250, 2500, 3000, 3500, 4000];
const imp = (d) => { const a = Math.abs(d); let i = 0; while (i < IMP.length && a >= IMP[i]) i++; return Math.sign(d) * i; };
const diffs = [];
for (let k = 0; k < N; k++) {
  const d = deal(), a = auction(A, d), b = auction(B, d);
  if ((a.ct && a.ct.call + a.ct.declarer) !== (b.ct && b.ct.call + b.ct.declarer)) diffs.push({ k, d, a, b });
}
const lines = diffs.map(({ d }) => { const m = []; SEATS.split("").forEach((p) => SU.split("").forEach((s) => { let x = 0; for (const ch of d.hands[p][s]) x |= 1 << RK.indexOf(ch); m.push(x); })); return "T " + m.join(" "); });
const out = lines.length ? spawnSync(path.join(__dirname, "../dds/build/cli"), { input: lines.join("\n") + "\n", maxBuffer: 1 << 26 }).stdout.toString().trim().split("\n") : [];
const tr = (row, ct) => { const t = ct.strain === 4 ? 4 : 3 - ct.strain; return row[t * 4 + SEATS.indexOf(ct.declarer)]; };
let tot = 0; const byRule = new Map();
diffs.forEach((x, i) => {
  const row = out[i].split("|")[0].trim().split(/\s+/).map(Number);
  const sa = x.a.ct ? score(x.a.ct, tr(row, x.a.ct)) : 0, sb = x.b.ct ? score(x.b.ct, tr(row, x.b.ct)) : 0;
  // Ur NS synvinkel jämförs bara när budgivningen skiljer sig; båda sidor använder samma motor, så tecknet räknas per sida som bjöd olika
  x.imp = imp(sa - sb); tot += x.imp; x.sa = sa; x.sb = sb;
  // Den första skillnaden i budgivningen och vem som bjöd
  let j = 0; while (j < x.a.log.length && x.b.log[j] && x.a.log[j].call === x.b.log[j].call) j++;
  const r = x.a.log[j] || {}, side = "NS".includes(r.seat) ? 1 : -1;
  x.first = r; x.sideImp = side * x.imp;
  const e = byRule.get(r.id) || { n: 0, imp: 0, ex: [] }; e.n++; e.imp += x.sideImp; if (e.ex.length < (process.env.EX || 3)) e.ex.push(x); byRule.set(r.id, e);
});
console.log(`# Jämförelse: ${N} givar, ${diffs.length} med olika slutkontrakt\n`);
console.log("Per regel där budgivningen först skiljer sig (IMP för sidan som bjöd olika, + = nya versionen bättre):\n");
[...byRule.entries()].sort((a, b) => a[1].imp - b[1].imp).forEach(([id, e]) => {
  console.log(`${String(e.imp).padStart(5)} IMP  ${e.n} givar  ${id}`);
  e.ex.forEach((x) => console.log(`        ${x.a.calls.map(C.pretty).join(" ")}  vs  ${x.b.calls.map(C.pretty).join(" ")}  (${x.sideImp >= 0 ? "+" : ""}${x.sideImp})`));
});
