/* Teman för givgeneratorn. Varje tema har
     name   – namnet i appen
     base   – grundsvårighet (lätt/medel/svår)
     mix    – andel givar per styrkeklass för Nord–Syd: strong (NS ≥ 23 hp), even (19–22), ew (NS ≤ 19)
     pre    – snabb kontroll av händerna innan budmotorn bjuder (h = {N,E,S,W} handobjekt från js/bid/core.js)
     ok     – kontroll av budmotorns auktion: temats bud måste finnas, bjudet av Nord–Syd
     comp   – motståndarna får (och ska ofta) kliva in
   Nord–Syd är alltid sidan som öppnar. */
const NS = (x) => x.seat === "N" || x.seat === "S";
const hasNS = (log, re) => log.some((x) => NS(x) && re.test(x.id));
const either = (h, f) => f(h.N, h.S) || f(h.S, h.N);
const bal = (a, lo, hi) => a.balanced && a.hp >= lo && a.hp <= hi;
const quiet = (h) => [h.E, h.W].every((a) => a.hp <= 11 && Math.max(...a.len) <= 5); // Öst–Väst öppnar och kliver inte in
const noEW = (log) => !log.some((x) => !NS(x) && x.call !== "Pass");
const nsLevel = (log) => log.filter((x) => NS(x) && /^[1-7]/.test(x.call)).length;

const OST = { strong: 0.8, even: 0.2 };
const COMP = { strong: 0.5, even: 0.35, ew: 0.15 };

const THEMES = [
  { name: "1NT – Stayman", base: "medel", mix: OST,
    pre: (h) => quiet(h) && either(h, (a, b) => bal(a, 15, 17) && b.hp >= 7 && (b.len[2] >= 4 || b.len[3] >= 4)),
    ok: (l) => noEW(l) && hasNS(l, /^NT-STAYMAN/) },
  { name: "1NT – överföring", base: "medel", mix: OST,
    pre: (h) => quiet(h) && either(h, (a, b) => bal(a, 15, 17) && (b.len[2] >= 5 || b.len[3] >= 5)),
    ok: (l) => noEW(l) && hasNS(l, /^NT-OVERFORING$/) },
  { name: "1NT – invit och utgång", base: "lätt", mix: { strong: 1 },
    pre: (h) => quiet(h) && either(h, (a, b) => bal(a, 15, 17) && b.hp >= 8 && b.len[2] < 4 && b.len[3] < 4),
    ok: (l) => noEW(l) && hasNS(l, /^(NT-2NT|NT-3NT|NT-3LAG|NT-4NT-KVANT|NT-6NT)$/) },
  { name: "2NT-öppning", base: "medel", mix: { strong: 1 },
    pre: (h) => quiet(h) && either(h, (a, b) => bal(a, 20, 21) && b.hp >= 4),
    ok: (l) => noEW(l) && hasNS(l, /^O-2NT$/) && nsLevel(l) >= 2 },
  { name: "Höjningar", base: "lätt", mix: OST,
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && a.hp <= 19 && [2, 3].some((m) => a.len[m] >= 5 && b.len[m] >= 4) && b.hp >= 5 && b.hp <= 12),
    ok: (l) => noEW(l) && hasNS(l, /^R1-(ENKELHOJ|DUBBELHOJ)$/) },
  { name: "Stenbergs 2NT", base: "medel", mix: { strong: 1 },
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && [2, 3].some((m) => a.len[m] >= 5 && b.len[m] >= 4) && b.hp >= 11),
    ok: (l) => noEW(l) && hasNS(l, /^R1-STENBERG$/) },
  { name: "Öppnarens återbud", base: "medel", mix: OST,
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && a.hp <= 19 && b.hp >= 6),
    ok: (l) => noEW(l) && hasNS(l, /^R1-1OVER1$/) && hasNS(l, /^OH3-/) && nsLevel(l) >= 3 },
  { name: "Reverse", base: "svår", mix: OST,
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 16 && a.hp <= 19 && b.hp >= 6 && !a.balanced),
    ok: (l) => noEW(l) && hasNS(l, /REVERSE/) },
  { name: "Två-över-en", base: "medel", mix: { strong: 1 },
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && b.hp >= 11),
    ok: (l) => noEW(l) && hasNS(l, /^R1-2OVER1$/) && nsLevel(l) >= 3 },
  { name: "Stark 2♣ och Herbert", base: "svår", mix: { strong: 1 },
    pre: (h) => quiet(h) && either(h, (a) => (a.balanced && a.hp >= 22) || (!a.balanced && a.hp >= 20)),
    ok: (l) => noEW(l) && hasNS(l, /^O-2C$/) && nsLevel(l) >= 3 },
  { name: "Svag tvåa och spärr", base: "lätt", mix: { strong: 0.5, even: 0.5 },
    pre: (h) => either(h, (a, b) => a.hp >= 6 && a.hp <= 10 && Math.max(...a.len) >= 6 && b.hp >= 8),
    ok: (l) => { const f = l.find((x) => x.call !== "Pass"); return !!f && NS(f) && /^(O-SVAG2|O-3|O-4)$/.test(f.id); } },
  { name: "Slam och essfråga", base: "svår", mix: { strong: 1 }, mustMake: true,
    pre: (h) => h.N.hp + h.S.hp >= 29,
    ok: (l) => noEW(l) && hasNS(l, /^(SLAM-ESSFRAGA|ST-R-SLAM|TRF-R-SLAM|MALVAL-LILLSLAM|MALVAL-STORSLAM|NT-6NT|NT-7NT|NT-4NT-KVANT)$/) },
  { name: "Negativ dubbling", base: "medel", mix: COMP, comp: true,
    pre: (h) => either(h, (a, b) => a.hp >= 12 && b.hp >= 6) && [h.E, h.W].some((a) => Math.max(...a.len) >= 5 && a.hp >= 8),
    ok: (l) => hasNS(l, /^STORD-A-NEGDBL$/) },
  { name: "Svar efter inkliv", base: "medel", mix: COMP, comp: true,
    pre: (h) => either(h, (a, b) => a.hp >= 12 && b.hp >= 6) && [h.E, h.W].some((a) => Math.max(...a.len) >= 5 && a.hp >= 8),
    ok: (l) => hasNS(l, /^STORD-A-(NY|1NT|2NT|ENKELHOJ|DUBBELHOJ|STENBERG|HOJ2-LAG|HOJ3-LAG|OVERBUD|3NT-KOMPL)$/) },
  { name: "Upplysningsdubbling av vår öppning", base: "medel", mix: COMP, comp: true,
    pre: (h) => either(h, (a) => a.hp >= 12) && [h.E, h.W].some((a) => a.hp >= 12),
    ok: (l) => hasNS(l, /^STORD-B-(RD|HOJ|NY1|1NT|NY2)$/) },
  { name: "Konkurrens om delkontrakt", base: "svår", mix: COMP, comp: true,
    pre: (h) => Math.abs(h.N.hp + h.S.hp - h.E.hp - h.W.hp) <= 8,
    ok: (l) => hasNS(l, /^STORD-KONKURRENS$/) },

  /* ---- Nya teman (2026-12-08): 40 givar vardera. Gemensamt för dem: n = 40 och qc = true, dvs. generatorn kontrollerar
     med dubbeldummy att kontraktet inte är för lågt (inga missade utgångar/slam, högst ett överstick), högst 20 % går en straff och
     minst 90 % spelas av Nord–Syd. Nord–Syd öppnar alltid. ---- */
  { name: "Svar med 1NT på ettbud", base: "lätt", n: 40, qc: true, mix: { strong: 0.2, even: 0.5, ew: 0.3 },
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && a.hp <= 16 && b.hp >= 6 && b.hp <= 10 && b.len[2] < 4 && b.len[3] < 4),
    ok: (l) => noEW(l) && hasNS(l, /^R1-1NT$/) },
  { name: "Höjning i lågfärg", base: "medel", n: 40, qc: true, mix: OST,
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && [0, 1].some((m) => a.len[m] >= 5 && b.len[m] >= 4) && b.hp >= 6),
    ok: (l) => noEW(l) && hasNS(l, /^R1-(ENKELHOJ|DUBBELHOJ|STENBERG)-LAG$/) },
  { name: "Öppnarens höjning efter ett-över-ett", base: "medel", n: 40, qc: true, mix: OST,
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && a.hp <= 19 && b.hp >= 6),
    ok: (l) => noEW(l) && hasNS(l, /^(OH3-HOJ[234]|OH4-2O1-HOJ|OH4-2O1-HOPP)$/) },
  { name: "Öppnaren visar sexkortsfärg", base: "medel", n: 40, qc: true, mix: { strong: 0.2, even: 0.4, ew: 0.4 },
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && a.hp <= 16 && Math.max(...a.len) >= 6 && b.hp >= 6),
    ok: (l) => noEW(l) && hasNS(l, /^(OH3-OMBUD|OH4-OMBUD|OH4-2O1-OMBUD)$/) },
  { name: "Öppnaren visar tvåfärgshand", base: "medel", n: 40, qc: true, mix: OST,
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && a.hp <= 19 && !a.balanced && b.hp >= 6),
    ok: (l) => noEW(l) && hasNS(l, /^(OH3-LAGRE|OH4-LAGRE|OH4-2O1-NYFARG|OH4-2O1-NY4)$/) },
  { name: "Öppnarens sangåterbud", base: "medel", n: 40, qc: true, mix: { strong: 0.4, even: 0.4, ew: 0.2 },
    pre: (h) => quiet(h) && either(h, (a, b) => a.balanced && a.hp >= 12 && a.hp <= 19 && b.hp >= 6),
    ok: (l) => noEW(l) && hasNS(l, /^(OH3-2NT|OH4-2NT|OH4-2O1-2NT|OH4-2O1-3NT)$/) },
  { name: "Hopp i ny färg (18–19 hp)", base: "svår", n: 40, qc: true, mix: { strong: 1 },
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 17 && a.hp <= 19 && !a.balanced && b.hp >= 6),
    ok: (l) => noEW(l) && hasNS(l, /^(OH3-HOPP1|OH4-3NT-20)$/) },
  { name: "Reverse – svararens fortsättning", base: "svår", n: 40, qc: true, mix: OST,
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 16 && a.hp <= 19 && !a.balanced && b.hp >= 6),
    ok: (l) => noEW(l) && hasNS(l, /^REV-R-/) },
  { name: "Stayman med 5–4 och superaccept", base: "svår", n: 40, qc: true, mix: OST,
    pre: (h) => quiet(h) && either(h, (a, b) => bal(a, 15, 17) && b.hp >= 7),
    ok: (l) => noEW(l) && hasNS(l, /^(NT-SUPERACC|NT-STAYMAN-54)$/) },
  { name: "Överföring – svararens fortsättning", base: "medel", n: 40, qc: true, mix: { strong: 0.6, even: 0.3, ew: 0.1 },
    pre: (h) => quiet(h) && either(h, (a, b) => bal(a, 15, 17) && (b.len[2] >= 5 || b.len[3] >= 5)),
    ok: (l) => noEW(l) && hasNS(l, /^TRF-R-(2NT|3M|3NT|4M|NYFARG|SLAM)$/) },
  { name: "Överföring – öppnarens accept", base: "svår", n: 40, qc: true, maxSame: 6, mix: { strong: 1 },
    pre: (h) => quiet(h) && either(h, (a, b) => bal(a, 15, 17) && (b.len[2] >= 5 || b.len[3] >= 5) && b.hp >= 8),
    ok: (l) => noEW(l) && hasNS(l, /^TRF-O-(3M|3NT|4M|4M-3NT|ACC6)$/) },
  { name: "Svag tvåa – svar", base: "medel", n: 40, qc: true, mix: { strong: 0.5, even: 0.4, ew: 0.1 },
    pre: (h) => either(h, (a, b) => a.hp >= 6 && a.hp <= 10 && Math.max(...a.len) >= 6 && b.hp >= 9),
    ok: (l) => { const f = l.find((x) => x.call !== "Pass"); return !!f && NS(f) && f.id === "O-SVAG2" && noEW(l) && hasNS(l, /^W2-(INVIT|ACC|AVSLAG|UTGANG|3NT|NYFARG|OMBUD|STOD-NY|SLAM|5D)$/); } },
  { name: "Spärr på trenivå – svar", base: "medel", n: 40, qc: true, mix: { strong: 0.5, even: 0.4, ew: 0.1 },
    pre: (h) => either(h, (a, b) => a.hp >= 6 && a.hp <= 10 && Math.max(...a.len) >= 7 && b.hp >= 12),
    ok: (l) => { const f = l.find((x) => x.call !== "Pass"); return !!f && NS(f) && /^(O-3|O-4)$/.test(f.id) && noEW(l) && hasNS(l, /^SP3-(3NT|4M|5m|NY|PASS)$/) && nsLevel(l) >= 2; } },
  { name: "Håll – sang eller färg", base: "svår", n: 40, qc: true, mix: { strong: 0.7, even: 0.3 },
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && b.hp >= 10),
    ok: (l) => noEW(l) && hasNS(l, /^MALVAL-(FRAGA-HALL|UTAN-HALL-FARG|UTAN-HALL-STOD|FJARDE-FARG-UTAN-HALL|2NT-HALL)$/) },
  { name: "Fjärde färg", base: "svår", n: 40, qc: true, mix: { strong: 0.8, even: 0.2 },
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && b.hp >= 11),
    ok: (l) => noEW(l) && hasNS(l, /^MALVAL-FJARDE-FARG$/) },
  { name: "Preferens och reserv", base: "medel", n: 40, qc: true, mix: { strong: 0.1, even: 0.4, ew: 0.5 },
    pre: (h) => quiet(h) && either(h, (a, b) => a.hp >= 12 && a.hp <= 16 && b.hp >= 6 && b.hp <= 10),
    ok: (l) => noEW(l) && hasNS(l, /^MALVAL-(PREFERENS|RESERV|STOPP-PREFERENS)$/) },
  { name: "Kvantitativ 4NT", base: "svår", n: 40, qc: true, maxSame: 14, capShare: 0.7, mix: { strong: 1 },
    pre: (h) => quiet(h) && either(h, (a, b) => (bal(a, 15, 17) && b.balanced && b.hp === 16) || (a.balanced && a.hp >= 20 && a.hp <= 21 && b.balanced && b.hp === 11)),
    ok: (l) => noEW(l) && hasNS(l, /^KVANT-(JA|NEJ)$/) },
  { name: "Essfråga – stanna i femläget", base: "svår", n: 40, qc: true, mix: { strong: 1 },
    pre: (h) => quiet(h) && h.N.hp + h.S.hp >= 27 && h.N.hp + h.S.hp <= 33,
    ok: (l) => noEW(l) && hasNS(l, /^SLAM-ESSFRAGA$/) && lastLevel(l) === 5 },
  { name: "Storslam", base: "svår", n: 40, qc: true, mix: { strong: 1 }, mustMake: true,
    pre: (h) => h.N.hp + h.S.hp >= 33,
    ok: (l) => noEW(l) && lastLevel(l) === 7 },
  { name: "Stenberg och överbud efter inkliv", base: "svår", n: 40, qc: true, mix: COMP, comp: true,
    pre: (h) => either(h, (a, b) => a.hp >= 12 && b.hp >= 10) && [h.E, h.W].some((a) => Math.max(...a.len) >= 5 && a.hp >= 8),
    ok: (l) => hasNS(l, /^(STORD-A-STENBERG|STORD-A-OVERBUD|STORD-A-OVERBUD-KOMPL)$/) },
  { name: "Höjningar efter inkliv", base: "medel", n: 40, qc: true, mix: COMP, comp: true,
    pre: (h) => either(h, (a, b) => a.hp >= 12 && b.hp >= 6) && [h.E, h.W].some((a) => Math.max(...a.len) >= 5 && a.hp >= 8),
    ok: (l) => hasNS(l, /^(STORD-A-(ENKELHOJ|DUBBELHOJ|HOJ2-LAG|HOJ3-LAG)|STORD-B-HOJ|STORD-C-HOJ)$/) },
  { name: "Redubbling", base: "svår", n: 40, qc: true, mix: COMP, comp: true,
    pre: (h) => either(h, (a, b) => a.hp >= 12 && b.hp >= 10) && [h.E, h.W].some((a) => a.hp >= 12),
    ok: (l) => hasNS(l, /^STORD-B-RD$/) },
  { name: "Svar när motståndarna kliver in med 1NT", base: "medel", n: 40, qc: true, mix: COMP, comp: true,
    pre: (h) => either(h, (a, b) => a.hp >= 12 && a.hp <= 19 && b.hp >= 6) && [h.E, h.W].some((a) => a.balanced && a.hp >= 15 && a.hp <= 17),
    ok: (l) => hasNS(l, /^STORD-C-(HOJ|NY)$/) },
  { name: "Negativ dubbling – öppnarens återbud", base: "svår", n: 40, qc: true, mix: COMP, comp: true,
    pre: (h) => either(h, (a, b) => a.hp >= 12 && b.hp >= 6) && [h.E, h.W].some((a) => Math.max(...a.len) >= 5 && a.hp >= 8),
    ok: (l) => hasNS(l, /^STORD-NEG-(NT|NYFARG|OMBUD6|STOD|STOD-HOPP|STOD-UTG|OMBUD5-KOMPL)$/) },
  { name: "Stayman – invit och utgång med fit", base: "medel", n: 40, qc: true, mix: OST,
    pre: (h) => quiet(h) && either(h, (a, b) => bal(a, 15, 17) && b.hp >= 8 && (b.len[2] >= 4 || b.len[3] >= 4)),
    ok: (l) => noEW(l) && hasNS(l, /^(ST-R-INVIT|ST-R-UTGANG|ST-O-ACC|ST-O-ACC-M|ST-O-AVSLAG|ST-O-SPADER|ST-O-STOD5)$/) },
  /* Balansering (2026-12-17): Öst–Väst öppnar och Nord–Syd balanserar. Givarna skapas av tools/gen-balansering.js. */
  { name: "Balansering", base: "medel", n: 20, mix: COMP, comp: true, ewOpens: true, tool: "tools/gen-balansering.js",
    pre: () => true, ok: (l) => hasNS(l, /^MH-BAL-/) },
];

/** Nivån på det sista budet som inte är pass, dubbelt eller redubbelt. */
function lastLevel(log) {
  for (let i = log.length - 1; i >= 0; i--) { const m = /^([1-7])/.exec(log[i].call); if (m) return +m[1]; }
  return 0;
}

/** Svårighet: temats grund, justerad efter auktionens längd och nivå. */
function difficulty(theme, log, contract) {
  const nb = log.filter((x) => NS(x) && x.call !== "Pass").length;
  if (contract && contract.level >= 6) return "svår";
  if (nb >= 5) return "svår";
  if (nb <= 2 && theme.base !== "svår") return "lätt";
  return theme.base;
}

module.exports = { THEMES, difficulty, NS };
