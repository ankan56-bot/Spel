/* Budsimulering: slumpar givar, låter budmotorn bjuda alla fyra händer och mäter resultatet.
   Kör: node tools/budsim.js [antal=2000] [seed=1] [--dds] [--exempel=N] [--regel=ID]
   --dds kräver dds/build/cli (bash dds/build-native.sh) och jämför slutkontraktet med double dummy. */
const path = require("path"), fs = require("fs"), { spawnSync } = require("child_process");
const C = require("../js/bid/core.js");
const O = require("../js/bid/ostord.js");

const args = process.argv.slice(2);
const N = +(args.find((a) => /^\d+$/.test(a)) || 2000);
const seed0 = +(args.filter((a) => /^\d+$/.test(a))[1] || 1);
const useDDS = args.includes("--dds");
const nEx = +((args.find((a) => a.startsWith("--exempel=")) || "=8").split("=")[1]);
const onlyRule = (args.find((a) => a.startsWith("--regel=")) || "").split("=")[1];

let seed = seed0;
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const RK = "23456789TJQKA", SU = "SHDC";
function deal() {
  const c = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  const hands = {};
  "NESW".split("").forEach((p, k) => {
    const h = { S: "", H: "", D: "", C: "" };
    c.slice(k * 13, k * 13 + 13).sort((a, b) => b - a).forEach((x) => { h[SU[Math.floor(x / 13)]] += RK[x % 13]; });
    hands[p] = h;
  });
  return { hands, dealer: "NESW"[rnd(4)] };
}

function auction(d) {
  const calls = [], log = [];
  for (let n = 0; n < 60; n++) {
    const info = C.auctionInfo(calls, d.dealer);
    if (info.over) return { calls, log };
    const seat = info.turn;
    let r;
    try { r = O.decide(d.hands[seat], calls, d.dealer, d.vulnerability); }
    catch (e) { return { calls, log, error: `${seat}: ${e.message}\n${e.stack.split("\n").slice(1, 3).join("\n")}` }; }
    if (!C.legal(calls, d.dealer, r.call)) return { calls, log, error: `${seat}: olagligt bud ${r.call} (${r.id})` };
    calls.push(r.call);
    log.push({ seat, ...r });
  }
  return { calls, log, error: "för lång auktion" };
}

const fmtHand = (h) => `♠${h.S || "-"} ♥${h.H || "-"} ♦${h.D || "-"} ♣${h.C || "-"}`;
const C2 = (h) => C.hand(h);

const deals = [], results = [];
for (let i = 0; i < N; i++) { const d = deal(); deals.push(d); results.push(auction(d)); }

/* ---------- DDS ---------- */
let dd = null;
if (useDDS) {
  const cli = path.join(__dirname, "../dds/build/cli");
  if (!fs.existsSync(cli)) { console.error("dds/build/cli saknas – kör bash dds/build-native.sh"); process.exit(1); }
  const lines = deals.map((d) => {
    const m = [];
    "NESW".split("").forEach((p) => "SHDC".split("").forEach((s) => { let x = 0; for (const ch of d.hands[p][s]) x |= 1 << RK.indexOf(ch); m.push(x); }));
    return "T " + m.join(" ");
  });
  const out = spawnSync(cli, { input: lines.join("\n") + "\n", maxBuffer: 1 << 26 }).stdout.toString().trim().split("\n");
  // out[tr*4+decl]; tr: 0=S 1=H 2=D 3=C 4=NT, decl 0..3 = N E S W
  dd = out.map((l) => l.split("|")[0].trim().split(/\s+/).map(Number));
}
const ddTricks = (k, strain, seat) => { const tr = strain === 4 ? 4 : 3 - strain; return dd[k][tr * 4 + "NESW".indexOf(seat)]; };

/* ---------- Statistik ---------- */
const byRule = new Map(), byStatus = new Map(), byModule = new Map(), errors = [], contracts = new Map();
const add = (m, k, v = 1) => m.set(k, (m.get(k) || 0) + v);
const exByRule = new Map();
let made = 0, played = 0, missedGame = 0, missedSlam = 0, failedGame = 0, failedPart = 0, slams = 0, slamsMade = 0, games = 0, gamesMade = 0, passedOut = 0;
const missEx = [], failEx = [], clearMissEx = [], thinEx = [];
const lowSlamEx = [];
let clearMiss = 0, clearTot = 0, thinGames = 0, slamLow = 0;
results.forEach((r, k) => {
  if (r.error) { errors.push({ k, ...r }); return; }
  r.log.forEach((x) => {
    add(byRule, x.id); add(byStatus, x.status); add(byModule, x.module);
    if (!exByRule.has(x.id)) exByRule.set(x.id, []);
    if (exByRule.get(x.id).length < 3) exByRule.get(x.id).push(k);
  });
  const ct = C.contract(r.calls, deals[k].dealer);
  if (!ct) { passedOut++; return; }
  add(contracts, ct.call);
  {
    // Poängbaserad kontroll (oberoende av DDS): sammanlagda hp för spelförarens sida
    const a = C.hand(deals[k].hands[ct.declarer]), b = C.hand(deals[k].hands[C.partnerOf(ct.declarer)]);
    const hp = a.hp + b.hp, gameish = ct.level >= (ct.strain === 4 ? 3 : ct.strain >= 2 ? 4 : 5);
    if (hp >= 26) { clearTot++; if (!gameish && ct.level < 6) { clearMiss++; if (clearMissEx.length < 40) clearMissEx.push(k); } }
    if (gameish && ct.level < 6 && hp <= 21) { thinGames++; if (thinEx.length < 40) thinEx.push(k); }
    if (ct.level >= 6 && hp < 29) { slamLow++; if (lowSlamEx.length < 40) lowSlamEx.push(k); }
  }
  if (!dd) return;
  played++;
  const t = ddTricks(k, ct.strain, ct.declarer);
  const ok = t >= ct.level + 6;
  if (ok) made++;
  const isGame = ct.level >= (ct.strain === 4 ? 3 : ct.strain >= 2 ? 4 : 5);
  if (ct.level >= 6) { slams++; if (ok) slamsMade++; }
  else if (isGame) { games++; if (ok) gamesMade++; else { failedGame++; if (failEx.length < 40) failEx.push(k); } }
  else if (!ok) failedPart++;
  // Bästa möjliga för spelförarens sida (double dummy): utgång / slam som går hem
  const side = [ct.declarer, C.partnerOf(ct.declarer)];
  let bestGame = false, bestSlam = false;
  for (let s = 0; s < 5; s++) for (const p of side) {
    const tt = ddTricks(k, s, p), gl = s === 4 ? 3 : s >= 2 ? 4 : 5;
    if (tt >= gl + 6) bestGame = true;
    if (tt >= 12) bestSlam = true;
  }
  if (!isGame && ct.level < 6 && bestGame) { missedGame++; if (missEx.length < 40) missEx.push(k); }
  if (ct.level < 6 && bestSlam) missedSlam++;
});

const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + " %" : "–");
const totalCalls = [...byStatus.values()].reduce((a, b) => a + b, 0);
const show = (k) => {
  const d = deals[k], r = results[k];
  const lines = [`Giv ${k + 1}, giv: ${d.dealer}`];
  "NESW".split("").forEach((p) => { const h = C2(d.hands[p]); lines.push(`  ${p}: ${fmtHand(d.hands[p])}  (${h.hp} hp)`); });
  r.log.forEach((x) => { if (x.call !== "Pass" || !/EJ-BYGGD/.test(x.id)) lines.push(`  ${x.seat} ${C.pretty(x.call).padEnd(8)} ${x.id.padEnd(24)} ${x.text}`); });
  const ct = C.contract(r.calls, d.dealer);
  if (ct && dd) lines.push(`  => ${C.pretty(ct.call)} av ${ct.declarer}: double dummy ${ddTricks(k, ct.strain, ct.declarer)} stick`);
  return lines.join("\n");
};

if (onlyRule) {
  results.forEach((r, k) => { if (r.log && r.log.some((x) => x.id === onlyRule)) console.log(show(k) + "\n"); });
  process.exit(0);
}

console.log(`# Budsimulering – ${N} givar (seed ${seed0})\n`);
console.log(`Bud totalt: ${totalCalls}. Fel (olagligt bud/krasch/för lång): ${errors.length}. Alla passar: ${passedOut}.`);
console.log("\n## Status per bud");
[...byStatus.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`- ${k}: ${v} (${pct(v, totalCalls)})`));
console.log("\n## Modul");
[...byModule.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`- ${k}: ${v}`));
console.log("\n## Poängkontroll (spelförarens sida, sammanlagda hp)");
console.log(`- Minst 26 hp men stannade under utgång: ${clearMiss} av ${clearTot} (${pct(clearMiss, clearTot)})`);
console.log(`- Utgång med högst 21 hp: ${thinGames}`);
console.log(`- Slam med under 29 hp: ${slamLow}`);
if (dd) {
  console.log("\n## Mot double dummy (spelförarens sida)");
  console.log(`- Kontrakt som går hem: ${made}/${played} (${pct(made, played)})`);
  console.log(`- Utgångar: ${games}, hem ${gamesMade} (${pct(gamesMade, games)})`);
  console.log(`- Slam: ${slams}, hem ${slamsMade} (${pct(slamsMade, slams)})`);
  console.log(`- Delkontrakt där utgång gick hem DD: ${missedGame} (${pct(missedGame, played)})`);
  console.log(`- Under slam där lillslam gick hem DD: ${missedSlam}`);
  console.log(`- Delkontrakt som går bet: ${failedPart}`);
}
console.log("\n## Regelträffar");
[...byRule.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`- ${k}: ${v}`));
console.log("\n## Slutkontrakt (vanligaste)");
[...contracts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).forEach(([k, v]) => console.log(`- ${C.pretty(k)}: ${v}`));
if (errors.length) {
  console.log("\n## Fel");
  errors.slice(0, 10).forEach((e) => console.log(`- giv ${e.k + 1}: ${e.error}\n  ${e.calls.map(C.pretty).join(" ")}`));
}
if (nEx) {
  console.log("\n## Exempel");
  const pick = new Set();
  for (let k = 0; k < results.length && pick.size < nEx; k++) if (!results[k].error && C.contract(results[k].calls, deals[k].dealer)) pick.add(k);
  [...pick].forEach((k) => console.log("```\n" + show(k) + "\n```"));
  if (clearMissEx.length) { console.log("\n### 26+ hp men under utgång (exempel)"); clearMissEx.slice(0, nEx).forEach((k) => console.log("```\n" + show(k) + "\n```")); }
  if (lowSlamEx.length) { console.log("\n### Slam med under 29 hp (exempel)"); lowSlamEx.slice(0, nEx).forEach((k) => console.log("```\n" + show(k) + "\n```")); }
  if (thinEx.length) { console.log("\n### Utgång med högst 21 hp (exempel)"); thinEx.slice(0, nEx).forEach((k) => console.log("```\n" + show(k) + "\n```")); }
  if (dd && missEx.length) { console.log("\n### Missade utgångar (exempel)"); missEx.slice(0, nEx).forEach((k) => console.log("```\n" + show(k) + "\n```")); }
  if (dd && failEx.length) { console.log("\n### Utgångar som går bet (exempel)"); failEx.slice(0, nEx).forEach((k) => console.log("```\n" + show(k) + "\n```")); }
}
module.exports = {};
