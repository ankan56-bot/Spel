#!/usr/bin/env node
// Kontrollerar givfiler: node tools/validate-deals.js data/B4.json [--dds]
// Fel (✗) måste rättas. Varningar (!) bör ses över. Med --dds räknar lösaren om kontraktet går hem.
const fs = require("fs");
const E = require("../js/engine.js");

const SUITS = "SHDC", SEATS = "NESW", RANKS = "23456789TJQKA";
const order = (c) => { const m = /^([1-7])(C|D|H|S|NT)$/.exec(c); return m ? +m[1] * 5 + ["C", "D", "H", "S", "NT"].indexOf(m[2]) : null; };

function checkDeal(d) {
  const errors = [], warnings = [];
  const err = (m) => errors.push(m), warn = (m) => warnings.push(m);
  for (const k of ["id", "board", "dealer", "hands", "auction", "answer"]) if (d[k] === undefined) err("saknar fältet " + k);
  if (errors.length) return { errors, warnings };
  if (!SEATS.includes(d.dealer)) err("ogiltig given: " + d.dealer);

  // Händer: 13 kort var, 52 unika, giltiga valörer
  const seen = new Map();
  for (const s of SEATS) {
    const h = d.hands[s];
    if (!h) { err("saknar hand " + s); continue; }
    let n = 0;
    for (const su of SUITS) {
      const str = String(h[su] ?? "");
      for (const ch of str) {
        if (!RANKS.includes(ch)) { err(`${s} ${su}: ogiltig valör "${ch}" (tian skrivs T)`); continue; }
        n++;
        const key = su + ch;
        if (seen.has(key)) err(`${su}${ch} finns hos både ${seen.get(key)} och ${s}`);
        seen.set(key, s);
      }
      if ([...str].some((c, i) => RANKS.indexOf(c) > 0 && i > 0 && RANKS.indexOf(str[i - 1]) < RANKS.indexOf(c))) warn(`${s} ${su}: korten bör stå i fallande ordning (${str})`);
    }
    if (n !== 13) err(`${s} har ${n} kort, ska ha 13`);
  }
  if (seen.size !== 52) err(`bara ${seen.size} unika kort, ska vara 52` + (seen.size < 52 ? " (saknas: " + SUITS.split("").flatMap((su) => RANKS.split("").map((r) => su + r)).filter((k) => !seen.has(k)).join(" ") + ")" : ""));

  // Givar utan budgivning (flags.noAuction, t.ex. Bok A kapitel 1–3): facit är bokens uppgift
  const noAuction = !!(d.flags && d.flags.noAuction);
  if (noAuction && d.auction.length) err("givar utan budgivning ska ha en tom auction");
  // Budgivning: rätt ordning, lagliga bud, rätt avslut
  if (!noAuction) {
  let seat = SEATS.indexOf(d.dealer), high = 0, passes = 0, lastBidSeat = null, dbl = "";
  d.auction.forEach((a, i) => {
    if (SEATS.indexOf(a.seat) !== seat) err(`bud ${i + 1}: ${a.seat} bjuder men det är ${SEATS[seat]}s tur`);
    const o = order(a.call);
    if (o !== null) {
      if (o <= high) err(`bud ${i + 1}: ${a.call} är inte högre än föregående bud`);
      high = o; lastBidSeat = SEATS.indexOf(a.seat); dbl = ""; passes = 0;
    } else if (a.call === "Pass") passes++;
    else if (a.call === "Double") {
      if (lastBidSeat === null || (lastBidSeat & 1) === (SEATS.indexOf(a.seat) & 1) || dbl) err(`bud ${i + 1}: otillåten dubbling`);
      dbl = "X"; passes = 0;
    } else if (a.call === "Redouble") {
      if (dbl !== "X" || (lastBidSeat & 1) !== (SEATS.indexOf(a.seat) & 1)) err(`bud ${i + 1}: otillåten redubbling`);
      dbl = "XX"; passes = 0;
    } else err(`bud ${i + 1}: okänt bud "${a.call}"`);
    seat = (seat + 1) & 3;
  });
  const need = high > 0 ? 3 : 4;
  if (passes < need) err(`budgivningen är inte avslutad (${need} pass i rad krävs)`);
  else if (d.auction.length && high > 0) {
    const tail = d.auction.slice(-need - 1);
    if (d.auction.length > need && order(tail[0]?.call) === null && d.auction.slice(-need).every((a) => a.call === "Pass") === false) err("budgivningen fortsätter efter sista passen");
  }

  }
  // Facit mot budgivningen
  const fc = noAuction ? { call: String(d.answer.contract).toUpperCase(), declarer: d.answer.declarer } : E.finalContract(d.auction);
  if (!fc) err("budgivningen har inget kontrakt");
  else {
    if (!noAuction && fc.call !== String(d.answer.contract).toUpperCase()) err(`facit säger ${d.answer.contract} men budgivningen slutar i ${fc.call}`);
    if (!noAuction && fc.declarer !== d.answer.declarer) err(`facit säger att ${d.answer.declarer} spelar men budgivningen ger ${fc.declarer}`);
    // Rimlighet: i färgkontrakt bör paret ha minst 7 kort i trumffärgen (annars är handen troligen fel inskriven)
    if (!errors.some((e) => e.includes("kort") || e.includes("hand"))) {
      const c = E.parseContract(fc.call);
      if (c.trump >= 0) {
        const decl = E.seatIndex(fc.declarer), su = SUITS[c.trump];
        const len = d.hands[SEATS[decl]][su].length + d.hands[SEATS[(decl + 2) & 3]][su].length;
        if (len < 7) warn(`${fc.declarer} och partnern har bara ${len} ${su} tillsammans i ${fc.call} – kolla händer och facit`);
      }
    }
    // Utspelskortet ska finnas hos utspelaren
    if (d.openingLead) {
      try {
        const lead = E.parseCard(d.openingLead), leader = SEATS[(E.seatIndex(fc.declarer) + 1) & 3];
        if (!String(d.hands[leader][SUITS[lead.suit]]).includes(RANKS[lead.rank])) warn(`utspelet ${d.openingLead} finns inte hos ${leader} (som spelar ut)`);
      } catch (e) { err("ogiltigt utspel: " + d.openingLead); }
    } else warn("saknar openingLead");
  }
  if (!d.answer.explanation) warn("saknar förklaring");
  return { errors, warnings, fc };
}

function main() {
  const args = process.argv.slice(2), file = args.find((a) => !a.startsWith("--"));
  if (!file) { console.error("Användning: node tools/validate-deals.js <fil.json> [--dds]"); process.exit(2); }
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const deals = data.deals || data;
  let bad = 0, warned = 0;
  const ids = new Set();
  for (const d of deals) {
    const r = checkDeal(d);
    if (ids.has(d.id)) { r.errors.push("id " + d.id + " används flera gånger"); }
    ids.add(d.id);
    if (args.includes("--dds") && !r.errors.length) {
      const { createSolver } = require("../js/dds.js");
      const st = E.newPlay({ hands: d.hands, contract: r.fc.call, declarer: r.fc.declarer });
      const v = createSolver().solve(st.hands, st.trump, [], st.turn).value; // NS-stick
      const decl = (E.seatIndex(r.fc.declarer) & 1) === 0 ? v : 13 - v;
      r.info = `dubbeldummy: spelföraren tar ${decl} stick (behöver ${E.parseContract(r.fc.call).level + 6})`;
    }
    console.log((r.errors.length ? "✗ " : r.warnings.length ? "! " : "✓ ") + (d.id || "?") + (r.info ? "  " + r.info : ""));
    r.errors.forEach((e) => console.log("    fel: " + e));
    r.warnings.forEach((w) => console.log("    varning: " + w));
    if (r.errors.length) bad++; else if (r.warnings.length) warned++;
  }
  console.log(`\n${deals.length} givar: ${deals.length - bad - warned} ok, ${warned} med varning, ${bad} med fel`);
  process.exit(bad ? 1 : 0);
}
if (require.main === module) main(); else module.exports = { checkDeal };
