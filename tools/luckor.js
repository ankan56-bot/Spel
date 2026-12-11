/* Luckletare: slumpar givar, låter motorn bjuda och listar budsituationer där ingen särskild regel finns
   (motorn faller tillbaka på målval – allmänna poängregler) tidigt i budgivningen.
   Situationerna abstraheras: våra färger a, b, c i den ordning de bjuds, deras x, y; sang NT.
   Så räknas t.ex. 1♥–(2♣)–2♦ och 1♠–(2♦)–3♣ som samma situation – reglerna ska vara generella.
   Kör: node tools/luckor.js [antal=5000] [seed=1] [--max-bud=4] [--exempel=2] [--starka]
   --starka: bara pass med en hand som borde bjuda (13+ hp, eller 11+ hp och sexkortsfärg). */
const C = require("../js/bid/core.js"), O = require("../js/bid/ostord.js");
const args = process.argv.slice(2);
const N = +(args.find((a) => /^\d+$/.test(a)) || 5000), seed0 = +(args.filter((a) => /^\d+$/.test(a))[1] || 1);
const maxOwn = +((args.find((a) => a.startsWith("--max-bud=")) || "=4").split("=")[1]);
const onlyStrong = args.includes("--starka");
const nEx = +((args.find((a) => a.startsWith("--exempel=")) || "=2").split("=")[1]);
let seed = seed0;
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const RK = "23456789TJQKA", SU = "SHDC", SEATS = "NESW";
function deal() {
  const c = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  const hands = {};
  SEATS.split("").forEach((p, k) => { const h = { S: "", H: "", D: "", C: "" }; c.slice(k * 13, k * 13 + 13).sort((a, b) => b - a).forEach((x) => { h[SU[Math.floor(x / 13)]] += RK[x % 13]; }); hands[p] = h; });
  return { hands, dealer: SEATS[rnd(4)] };
}
const side = (s) => "NS".includes(s) ? 0 : 1;
/** Budföljden sedd från den som ska bjuda: våra bud utan parentes, deras inom parentes; färger efter roll; inledande pass tas bort. */
function key(calls, dealer, me) {
  const ours = [], theirs = [], out = [];
  let seat = SEATS.indexOf(dealer), started = false;
  for (const c of calls) {
    const s = SEATS[seat]; seat = (seat + 1) % 4;
    if (!started && c === "Pass") continue;
    started = true;
    const we = side(s) === side(me);
    let t = c === "Pass" ? "P" : c === "Double" ? "X" : c === "Redouble" ? "XX" : null;
    if (!t) {
      const st = c.slice(1);
      if (st === "NT") t = c;
      else {
        const L = we ? ours : theirs, other = we ? theirs : ours;
        let lab;
        if (L.includes(st)) lab = (we ? "abc" : "xyz")[L.indexOf(st)];
        else if (other.includes(st)) lab = (we ? "xyz" : "abc")[other.indexOf(st)] + "!"; // den andra sidans färg (överbud)
        else { L.push(st); lab = (we ? "abc" : "xyz")[L.length - 1]; }
        // hopp: markera om budet hoppar över en nivå
        t = c[0] + lab;
      }
    }
    out.push(we ? t : `(${t})`);
  }
  return out.join(" ").replace(/\(P\)$/, "").trim() || "–";
}
const byKey = new Map();
let total = 0, early = 0;
for (let i = 0; i < N; i++) {
  const d = deal(), calls = [], own = { N: 0, E: 0, S: 0, W: 0 };
  for (let n = 0; n < 50; n++) {
    const info = C.auctionInfo(calls, d.dealer);
    if (info.over) break;
    const seat = info.turn;
    const r = O.decide(d.hands[seat], calls, d.dealer);
    total++;
    const isEarly = own[seat] < maxOwn && calls.some((c) => c !== "Pass");
    const hh = C.hand(d.hands[seat]);
    // Misstänkt lucka: målval eller reservpass med en hand som borde ha något att säga (13+ hp, eller 11+ hp och sexkortsfärg)
    const strong = hh.hp >= 13 || (hh.hp >= 11 && Math.max(...hh.len) >= 6);
    const fallback = r.status === "MÅLVAL" || /(^|-)PASS($|-)/.test(r.id) && r.call === "Pass";
    if (isEarly && fallback && (!onlyStrong || (strong && r.call === "Pass"))) {
      early++;
      const k = key(calls, d.dealer, seat);
      if (!byKey.has(k)) byKey.set(k, { n: 0, ids: new Map(), ex: [] });
      const e = byKey.get(k); e.n++; e.ids.set(r.id, (e.ids.get(r.id) || 0) + 1);
      if (e.ex.length < nEx) { const h = C.hand(d.hands[seat]); e.ex.push(`${calls.map(C.pretty).join(" ")} → ${C.pretty(r.call)} (${r.id}) | ${["S","H","D","C"].map((s) => d.hands[seat][s] || "-").join(".")} ${h.hp} hp`); }
    }
    if (r.call !== "Pass") own[seat]++;
    calls.push(r.call);
  }
}
console.log(`# Luckor – ${N} givar (seed ${seed0}), de ${maxOwn} första egna buden\n`);
console.log(`Beslut totalt: ${total}. Tidiga beslut utan särskild regel (målval): ${early}.\n`);
console.log("Situation (våra färger a b c, deras (x y); ! = den andra sidans färg) | antal | utfall");
[...byKey.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 60).forEach(([k, e]) => {
  console.log(`\n${e.n}  ${k}   [${[...e.ids.entries()].sort((a, b) => b[1] - a[1]).map(([i, v]) => `${i} ${v}`).join(", ")}]`);
  e.ex.forEach((x) => console.log("     " + x));
});
