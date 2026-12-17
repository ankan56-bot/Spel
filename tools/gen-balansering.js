/* Givgenerator för temat Balansering (data/G42.json): Öst/Väst öppnar med ett i färg, det går pass–pass och
   Nord/Syd balanserar. Bara givar där balanseringen lönar sig med double dummy (jämfört med att passa ut) tas med.
   Kör: node tools/gen-balansering.js   (DDS krävs: bash dds/build-native.sh). Handskrivna kommentarer: tools/kommentarer/G42.json */
const fs = require("fs"), path = require("path");
const C = require("../js/bid/core.js");
const G = require("./generera.js");
const { createNativeSolver } = require("./native-dds.js");
const { THEMES, NS } = require("./teman.js");

const theme = THEMES[41];
const VUL = ["Ingen", "NS", "ÖV", "Alla", "NS", "ÖV", "Alla", "Ingen", "ÖV", "Alla", "Ingen", "NS", "Alla", "Ingen", "NS", "ÖV"];
// Vad balanseraren bjuder, giv för giv, och vem som balanserar (mest Syd, så att man själv får öva)
const PLAN = "UD:S INKLIV:S 1NT:S INKLIV:N UD:S HOPP:S INKLIV:S 1NT:N UD:S INKLIV:S 2NT:S UD:N INKLIV:S 1NT:S UD:S HOPP:S INKLIV:S UD:N 1NT:S INKLIV:S".split(" ");

const solver = createNativeSolver();
const points = (hands, ct, vulnerability) => {
  const vul = vulnerability === "Alla" || vulnerability === (NS({ seat: ct.declarer }) ? "NS" : "ÖV");
  const tricks = G.ddTricks(solver, { hands }, ct), need = ct.level + 6;
  let s;
  if (tricks >= need) {
    const per = ct.strain >= 2 ? 30 : 20, base = per * ct.level + (ct.strain === 4 ? 10 : 0);
    s = base + per * (tricks - need) + (base >= 100 ? (vul ? 500 : 300) : 50);
  } else s = -(need - tricks) * (vul ? 100 : 50);
  return { tricks, ns: NS({ seat: ct.declarer }) ? s : -s };
};

const deals = [], seen = new Map(), perStrain = new Map();
let seed = 42000001, ewDecl = 0;
PLAN.forEach((slot, i) => {
  const [kind, seat] = slot.split(":"), board = i + 1, vulnerability = VUL[i % 16];
  for (let t = 0; t < 4e6; t++) {
    const d = G.dealFromSeed(seed++);
    d.vulnerability = vulnerability;
    // Balanseraren ska ha fjärde ordet: given börjar hos spelaren efter honom
    d.dealer = "NESW"[("NESW".indexOf(seat) + 1) % 4];
    const h = {}; for (const p of "NESW") h[p] = C.hand(d.hands[p]);
    const opener = h[d.dealer], mate = h["NESW"[("NESW".indexOf(d.dealer) + 2) % 4]];
    if (opener.hp < 11 || opener.hp > 19 || mate.hp > 7) continue;
    const { calls, log } = G.bid(d);
    if (!/^1[CDHS]$/.test(calls[0]) || calls[1] !== "Pass" || calls[2] !== "Pass" || log[3].id !== "MH-BAL-" + kind) continue;
    if (log.some((x) => /LILLSLAM|STORSLAM|SLAM-/.test(x.id))) continue;
    const ct = C.contract(calls, d.dealer);
    if (ct.level > 4 || /X$/.test(ct.call)) continue;
    const ns = NS({ seat: ct.declarer });
    if (!ns && ewDecl >= 4) continue;
    if (ct.strain < 4 && h[ct.declarer].len[ct.strain] + h[C.partnerOf(ct.declarer)].len[ct.strain] < 7) continue;
    const passed = points(d.hands, C.contract([calls[0], "Pass", "Pass", "Pass"], d.dealer), vulnerability);
    const res = points(d.hands, ct, vulnerability);
    if (res.ns - passed.ns < 50) continue;                       // balanseringen ska löna sig
    if (ns && ct.level + 6 - res.tricks > 1) continue;
    if (!ns && ct.level + 6 - res.tricks > 2) continue;          // inga extrema straffar mot Öst–Väst
    // Rimlig utpassning: Öst–Väst ska inte ha en utgång, och öppnaren inte sitta och passa med stora kort
    if (ns && opener.hp > 16) continue;
    // Ett inkliv i balanseringsläget ska visas med en bra färg (minst två av E K D Kn 10)
    if (/INKLIV|HOPP/.test(slot)) {
      const i = log.findIndex((a, k) => k > 0 && a.call !== "Pass"), own = d.hands[log[i].seat][log[i].call.slice(1)];
      if ([..."AKQJT"].filter((c) => own.includes(c)).length < 2) continue;
      // Svararen ska inte bjuda sang med fyrkortsstöd i inklivsfärgen
      const mateSeat = "NESW"[("NESW".indexOf(log[i].seat) + 2) % 4], reply = log.slice(i + 1).find((a) => a.seat === mateSeat && a.call !== "Pass");
      if (reply && /NT$/.test(reply.call) && d.hands[mateSeat][log[i].call.slice(1)].length >= 4) continue;
    }
    if (/:HOPP|^HOPP/.test(slot) && ct.level > 3) continue;       // hoppet är spärrande, partnern ska inte lyfta till utgång
    if ([[0, 11], [1, 11], [2, 10], [3, 10], [4, 9]].some(([s, need]) => ["E", "W"].some((p) => G.ddTricks(solver, d, { call: "1" + ["C", "D", "H", "S", "NT"][s], declarer: p }) >= need))) continue;
    // Ingen missad utgång: med delkontrakt får 3NT eller 4 i högfärg inte gå hem för Nord–Syd
    const game = ct.strain === 4 ? ct.level >= 3 : ct.level >= (ct.strain >= 2 ? 4 : 5);
    if (!game && [[2, 10], [3, 10], [4, 9]].some(([s, need]) => ["N", "S"].some((p) => G.ddTricks(solver, d, { call: "1" + ["C", "D", "H", "S", "NT"][s], declarer: p }) >= need))) continue;
    const key = calls.filter((c) => c !== "Pass").join(" ");
    if (seen.get(key) || (perStrain.get(kind + ct.strain) || 0) >= 2) continue;
    seen.set(key, 1); perStrain.set(kind + ct.strain, (perStrain.get(kind + ct.strain) || 0) + 1);
    if (!ns) ewDecl++;
    deals.push(G.buildDeal({ ...d, auction: log }, log, calls, res.tricks, theme, { id: `G42-${board}`, section: "G:42", board, seed: seed - 1 }));
    console.log(`G42-${board} ${slot} ${calls.join(" ")} | ${ct.call} ${ct.declarer} ${res.tricks} stick | NS ${res.ns} mot ${passed.ns} utpassat`);
    return;
  }
  console.error("Hittade ingen giv för " + slot);
});
solver.close();
fs.writeFileSync(path.join(__dirname, "../data/G42.json"), JSON.stringify({ section: "G42", source: "Budmotorn (generator)", engine: G.ENGINE, theme: theme.name, deals }, null, 1) + "\n");
