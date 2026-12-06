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
];

/** Svårighet: temats grund, justerad efter auktionens längd och nivå. */
function difficulty(theme, log, contract) {
  const nb = log.filter((x) => NS(x) && x.call !== "Pass").length;
  if (contract && contract.level >= 6) return "svår";
  if (nb >= 5) return "svår";
  if (nb <= 2 && theme.base !== "svår") return "lätt";
  return theme.base;
}

module.exports = { THEMES, difficulty, NS };
