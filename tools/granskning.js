/* Väljer givar för expertgranskning: en eller flera per tema, bjudna av budmotorn.
   Kör: node tools/granskning.js > granskning.json */
const C = require("../js/bid/core.js");
const O = require("../js/bid/ostord.js");

let seed = 4242;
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
function bidIt(d) {
  const calls = [], log = [];
  while (!C.auctionInfo(calls, d.dealer).over && calls.length < 60) {
    const seat = C.auctionInfo(calls, d.dealer).turn;
    const r = O.decide(d.hands[seat], calls, d.dealer, d.vulnerability);
    calls.push(r.call); log.push({ seat, call: r.call, id: r.id, text: r.text, module: r.module });
  }
  return { calls, log };
}

// Tema: namn, antal, villkor på auktionen
const has = (log, re) => log.some((x) => re.test(x.id));
const T = [
  ["1NT: Stayman", 2, (l) => has(l, /^NT-STAYMAN$/)],
  ["1NT: överföring", 2, (l) => has(l, /^NT-OVERFORING$/) && has(l, /^TRF-R-(2NT|3NT|3M|4M|NYFARG)$/)],
  ["1NT: invit och utgång", 1, (l) => has(l, /^NT-2NT$/)],
  ["Höjning och Stenberg", 3, (l) => has(l, /^(R1-STENBERG|R1-DUBBELHOJ|STEN-)/)],
  ["En-över-en och öppnarens återbud", 3, (l) => has(l, /^OH3-(NYFARG1|HOJ2|HOJ3|LAGRE|OMBUD)$/) && l.filter((x) => x.call !== "Pass").length >= 4],
  ["Reverse", 1, (l) => has(l, /REVERSE/)],
  ["Två-över-en", 2, (l) => has(l, /^R1-2OVER1$/)],
  ["2NT-öppning", 1, (l) => has(l, /^O-2NT$/) && l.filter((x) => x.call !== "Pass").length >= 2],
  ["Stark 2♣ och Herbert", 2, (l) => has(l, /^O-2C$/) && has(l, /^2C-/)],
  ["Svag tvåa och spärr", 2, (l) => has(l, /^(O-SVAG2|O-3)$/) && l.filter((x) => x.call !== "Pass").length >= 2],
  ["Slam och essfråga", 2, (l) => has(l, /^SLAM-ESSFRAGA$/)],
  ["Störd: negativ dubbling", 2, (l) => has(l, /^STORD-A-NEGDBL$/)],
  ["Störd: naturliga svar efter inkliv", 2, (l) => has(l, /^STORD-A-(NY|1NT|ENKELHOJ|DUBBELHOJ|STENBERG|HOJ2-LAG|HOJ3-LAG|OVERBUD)$/)],
  ["Störd: upplysningsdubbling av vår öppning", 2, (l) => has(l, /^STORD-B-/)],
  ["Störd: inkliv över vår 1NT", 1, (l) => has(l, /^STORD-H-/)],
  ["Konkurrens om delkontrakt", 2, (l) => has(l, /^STORD-KONKURRENS$/)],
];
const picked = T.map(() => []);
for (let k = 0; k < 40000 && picked.some((p, i) => p.length < T[i][1]); k++) {
  const d = deal(), r = bidIt(d);
  if (!C.contract(r.calls, d.dealer)) continue;
  const i = T.findIndex((t, j) => picked[j].length < t[1] && t[2](r.log));
  if (i >= 0) picked[i].push({ theme: T[i][0], dealer: d.dealer, hands: d.hands, auction: r.log, contract: C.contract(r.calls, d.dealer) });
}
const out = picked.flat().map((d, i) => ({ nr: i + 1, ...d }));
process.stdout.write(JSON.stringify(out));
