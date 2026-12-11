/* Spelföringstest för den ärliga datorn (js/single-dummy.js): klassiska lägen där rätt spel är känt oavsett var de dolda korten sitter.
   Datorn väljer som i appen – slumpar de dolda händerna utifrån budgivningen och löser varje slump med DDS –
   men med ett fast antal slumpar (appen: 6–32 inom 1,2 s). Varje läge körs med flera frön.
   Kör: node tools/spelteknik.js [slumpar=16] [frön=10] [--test]  (--test: felkod om något läge spelas fel)
   Resultat 2026-12-11: med 32 slumpar rätt i alla lägen; med 8 slumpar ibland fel → appens antal slumpar 16–32 efter iPadens hastighet, 32 på nyare iPads (Jonas, 2026-12-12).   (kräver dds/build/cli: bash dds/build-native.sh) */
const path = require("path"), { spawnSync } = require("child_process");
const E = require("../js/engine.js"), SD = require("../js/single-dummy.js");
const num = process.argv.slice(2).filter((a) => /^\d+$/.test(a));
const nSamp = +(num[0] || 16), nSeed = +(num[1] || 10);
const CLI = path.join(__dirname, "../dds/build/cli");
const SUITS = "SHDC", RANKS = "23456789TJQKA";
const cardStr = (c) => SUITS[c.suit] + RANKS[c.rank];
const hands = (N, E_, S, W) => { const f = (x) => { const [a, b, c, d] = x.split(" ").map((y) => (y === "-" ? "" : y)); return { S: a, H: b, D: c, C: d }; }; return { N: f(N), E: f(E_), S: f(S), W: f(W) }; };
const bidsOf = (dealer, calls) => calls.map((call, i) => ({ seat: "NESW"["NESW".indexOf(dealer) + i & 3], call }));

/** Löser många ställningar i ett anrop: [{hands, trump, trick, turn}] → [{suit,rank,score}] per ställning. */
function solveMany(qs) {
  const lines = qs.map((q) => {
    const den = q.trump < 0 ? 4 : q.trump, leader = q.trick.length ? q.trick[0].seat : q.turn, t = [];
    for (let i = 0; i < 3; i++) t.push(q.trick[i] ? q.trick[i].suit : 0, q.trick[i] ? q.trick[i].rank : 0);
    const m = []; for (let p = 0; p < 4; p++) for (let s = 0; s < 4; s++) m.push(q.hands[p][s]);
    return `S ${den} ${leader} ${q.trick.length} ${t.join(" ")} ${m.join(" ")}`;
  });
  const out = spawnSync(CLI, { input: lines.join("\n") + "\n", maxBuffer: 1 << 26 }).stdout.toString().trim().split("\n");
  return out.map((l) => { const x = l.split("|")[0].trim().split(/\s+/).map(Number), r = []; for (let k = 0; k < x[0]; k++) r.push({ suit: x[1 + 3 * k], rank: x[2 + 3 * k], score: x[3 + 3 * k] }); return r; });
}
/** Samma beslut som SD.decide, men med ett fast antal slumpar som löses i ett svep. */
function decide(st, bids, seed) {
  const cards = SD.legal(st), v = SD.view(st, bids), rnd = SD.rng(seed);
  const side = st.turn & 1, need = st.level + 6;
  const goal = side === (st.declarer & 1) ? need - st.tricks[side] : 14 - need - st.tricks[side];
  const samples = []; for (let k = 0; k < nSamp; k++) { const h = SD.sample(v, rnd); if (h) samples.push(h); }
  const res = solveMany(samples.map((h) => ({ hands: h, trump: st.trump, trick: st.trick, turn: st.turn })));
  const tot = cards.map(() => ({ hit: 0, tricks: 0 }));
  res.forEach((r) => cards.forEach((c, i) => { const x = r.find((y) => y.suit === c.suit && y.rank === c.rank); const t = x ? x.score : 0; tot[i].tricks += t; if (t >= goal) tot[i].hit++; }));
  const val = (x) => x.hit * 100 + x.tricks, best = Math.max(...tot.map(val));
  return { best: cards.filter((c, i) => val(tot[i]) === best).map(cardStr), stats: cards.map((c, i) => `${cardStr(c)} ${(100 * tot[i].hit / res.length).toFixed(0)}%`) };
}
function position(p) {
  const st = E.newPlay({ hands: p.hander, contract: p.kontrakt, declarer: p.spelforare });
  for (const c of p.spel) { E.playCard(st, E.parseCard(c)); if (st.pending) E.finishTrick(st); }
  return st;
}

const L = [
  { namn: "Ducka i sang (hold-up)", text: "3NT, väst spelar ut ♥K. Syd ska ducka två gånger så att öst saknar hjärter när han tar ♦A.",
    kontrakt: "3NT", spelforare: "S", hander: hands("KQ4 73 KQJT9 652", "J762 942 A64 J87", "A53 A85 532 AKQ4", "T98 KQJT6 87 T93"),
    bud: bidsOf("S", ["1NT", "Pass", "3NT", "Pass", "Pass", "Pass"]), spel: ["HK", "H3", "H2"], ratt: ["H5", "H8"] },
  { namn: "Stjäla före trumfdragning", text: "4♠, väst tar tre klöver och byter till trumf. Syd ska genast spela ♥A och stjäla hjärter med bordets två återstående trumf – en trumfrunda till eller en hjärter släppt kostar en stöld.",
    kontrakt: "4S", spelforare: "S", hander: hands("432 4 76543 8765", "765 8765 982 JT9", "AKQJT A32 AK 432", "98 KQJT9 QJT AKQ"),
    bud: bidsOf("S", ["1S", "Pass", "2S", "Pass", "4S", "Pass", "Pass", "Pass"]),
    spel: ["CA", "C5", "C9", "C2", "CK", "C6", "CT", "C3", "CQ", "C7", "CJ", "C4", "S9", "S2", "S5", "ST"], ratt: ["HA", "DA", "DK"] },
  { namn: "Mask åt rätt håll efter budgivningen", text: "3♠, väst öppnade 1NT (15–17) och har därför troligen ♥Q. Nord spelar ♥5: syd ska ta ♥K och senare maska bordets ♥J mot väst – inte maska ♥T mot öst.",
    kontrakt: "3S", spelforare: "S", hander: hands("KJ54 AJ5 A72 852", "62 9842 JT93 Q64", "AQT98 KT3 865 73", "73 Q76 KQ4 AKJT9"),
    bud: bidsOf("W", ["1NT", "Pass", "Pass", "2S", "Pass", "3S", "Pass", "Pass", "Pass"]), spel: ["DK", "DA", "D3", "D5", "H5", "H2"], ratt: ["HK"] },
  { namn: "Nio kort utan damen: spela på fall", text: "7♠, syd spelar ♠2 och väst lägger ♠8. Med nio kort och damen borta är det rätt att toppa (ess först) – inte att maska knekten. Liten skillnad i procent: testar om datorn har tillräckligt många slumpar.",
    kontrakt: "7S", spelforare: "S", hander: hands("AKJ54 432 432 43", "T9 765 8765 8765", "7632 AKQ AKQ AK2", "Q8 JT98 JT9 QJT9"),
    bud: [], spel: ["CQ", "C3", "C5", "CA", "S2", "S8"], ratt: ["SA", "SK"] },
  { namn: "Försvar: ducka esset mot bordets långfärg", text: "6NT, bordet har ♦KQJT9 utan sidoingång. Syd spelar ♦2: väst ska ducka och ta esset först i andra rundan, så att bordets färg dör.",
    kontrakt: "6NT", spelforare: "S", hander: hands("432 432 KQJT9 32", "8765 8765 876 87", "AKQ AKQ 32 AK654", "JT9 JT9 A54 QJT9"),
    bud: [], spel: ["CQ", "C2", "C7", "CA", "D2"], ratt: ["D4", "D5"] },
];
let tot = 0, okAll = 0;
for (const p of L) {
  const st = position(p);
  // Kontroll av läget: double dummy på den verkliga given (rätt kort ska vara minst lika bra)
  const dd = solveMany([{ hands: st.hands, trump: st.trump, trick: st.trick, turn: st.turn }])[0].map((x) => `${cardStr(x)} ${x.score}`).join(", ");
  let ok = 0, mixed = 0; const picks = new Map();
  for (let s = 1; s <= nSeed; s++) {
    const r = decide(st, p.bud, s * 7919);
    const good = r.best.filter((c) => p.ratt.includes(c));
    if (good.length === r.best.length) ok++; else if (good.length) mixed++;
    const k = r.best.join("/"); picks.set(k, (picks.get(k) || 0) + 1);
  }
  tot++; if (ok === nSeed) okAll++;
  console.log(`\n${ok === nSeed ? "RÄTT" : ok + mixed ? "OSÄKER" : "FEL"}  ${p.namn}: ${ok}/${nSeed} rätt${mixed ? `, ${mixed} blandat` : ""}  (rätt: ${p.ratt.join(" ")})`);
  console.log(`      ${p.text}`);
  console.log(`      datorn valde: ${[...picks.entries()].map(([k, v]) => `${k} ×${v}`).join(", ")}`);
  console.log(`      double dummy på den verkliga given (stick för syd-sidan resp. försvaret): ${dd}`);
}
console.log(`\n${okAll}/${tot} lägen spelades rätt varje gång (${nSamp} slumpar, ${nSeed} frön).`);
if (process.argv.includes("--test") && okAll < tot) process.exit(1);
