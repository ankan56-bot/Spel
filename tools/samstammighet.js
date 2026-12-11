/* Samstämmighetstest: stämmer handen som bjöd med det partnern tror att budet visar?
   Slumpar givar, låter motorn bjuda och jämför efter varje bud den verkliga handen med partnerns bild av den
   (poängintervall, färglängder, jämn hand). Den första avvikelsen räknas på budet som orsakade den.
   Poäng: avvikelse om hp > max+1 eller hp + fördelningspoäng < min−1 (bilden kan vara räknad i stödpoäng).
   Kör: node tools/samstammighet.js [antal=3000] [seed=1] [--exempel=3] */
const C = require("../js/bid/core.js"), O = require("../js/bid/ostord.js");
const args = process.argv.slice(2);
const N = +(args.find((a) => /^\d+$/.test(a)) || 3000); let seed = +(args.filter((a) => /^\d+$/.test(a))[1] || 1);
const nEx = +((args.find((a) => a.startsWith("--exempel=")) || "=3").split("=")[1]);
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const RK = "23456789TJQKA", SU = "SHDC", SEATS = "NESW", FN = ["♣", "♦", "♥", "♠"];
function deal() {
  const c = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  const hands = {};
  SEATS.split("").forEach((p, k) => { const h = { S: "", H: "", D: "", C: "" }; c.slice(k * 13, k * 13 + 13).sort((a, b) => b - a).forEach((x) => { h[SU[Math.floor(x / 13)]] += RK[x % 13]; }); hands[p] = h; });
  return { hands, dealer: SEATS[rnd(4)] };
}
function problems(h, R) {
  const out = [], dist = h.len.reduce((a, l) => a + ([5, 3, 1][l] || 0), 0); // stödpoäng med fyrkortsstöd: renons 5, singel 3, dubbelton 1
  if (h.hp > R.pts[1] + 1) out.push(`för stark: ${h.hp} hp, visat ${R.pts[0]}–${R.pts[1]}`);
  if (h.hp + dist < R.pts[0] - 1) out.push(`för svag: ${h.hp} hp (+${dist} fördelning), visat ${R.pts[0]}–${R.pts[1]}`);
  for (let s = 0; s < 4; s++) {
    if (h.len[s] < R.len[s][0]) out.push(`för kort i ${FN[s]}: ${h.len[s]} kort, visat minst ${R.len[s][0]}`);
    if (h.len[s] > R.len[s][1]) out.push(`för lång i ${FN[s]}: ${h.len[s]} kort, visat högst ${R.len[s][1]}`);
  }
  if (R.bal === true && !/^(4333|4432|5332)$/.test(h.shape)) out.push(`inte jämn (${h.shape}), visat jämn hand`);
  return out;
}
const view = (calls, dealer, seat) => O.buildState(calls, dealer, C.partnerOf(seat)).R[seat];
const byRule = new Map(); let total = 0, bad = 0;
for (let k = 0; k < N; k++) {
  const d = deal(), calls = [], ok = { N: true, E: true, S: true, W: true };
  for (let n = 0; n < 60; n++) {
    const info = C.auctionInfo(calls, d.dealer); if (info.over) break;
    const seat = info.turn, r = O.decide(d.hands[seat], calls, d.dealer);
    calls.push(r.call); total++;
    if (!ok[seat]) continue;
    let p;
    try { p = problems(C.hand(d.hands[seat]), view(calls, d.dealer, seat)); } catch (e) { p = ["krasch: " + e.message]; }
    if (p.length) {
      ok[seat] = false; bad++;
      // Kategorier per regel och typ av avvikelse
      const kind = p[0].replace(/[0-9]+/g, "#").replace(/ i [♣♦♥♠]/, " i färg").replace(/\(.*?\)/g, "").split(":")[0];
      const key = `${r.id} – ${kind}`;
      const e = byRule.get(key) || { n: 0, ex: [] }; e.n++;
      if (e.ex.length < nEx) { const h = C.hand(d.hands[seat]); e.ex.push(`${calls.map(C.pretty).join(" ")}  | ${SU.split("").map((s) => d.hands[seat][s] || "-").join(".")} ${h.hp} hp | ${p.join("; ")}`); }
      byRule.set(key, e);
    }
  }
}
console.log(`# Samstämmighet – ${N} givar (seed ${seed}): ${bad} avvikelser på ${total} bud\n`);
[...byRule.entries()].sort((a, b) => b[1].n - a[1].n).forEach(([k, e]) => { console.log(`${String(e.n).padStart(5)}  ${k}`); e.ex.forEach((x) => console.log("         " + x)); });
