/* Jämför budmotorn med bokens facit (data/A*, B*, C*.json). För varje bud i facit frågas motorn vad den hade bjudit
   med samma hand och samma budgivning fram till dess. Avvikelser flaggas med typ:
     NT-ÖVERFÖRING – boken bjuder naturligt efter 1NT där vi har överföringar (eller tvärtom)
     ESS/KUNG      – essfråga/kungfråga och svaren på den (bokens skala skiljer sig)
     EFTER-SYSTEM  – budet kommer efter en systemskillnad i samma budgivning (motorn tolkar då bokens bud fel)
     NIVÅ          – samma färg/sang men annan nivå, eller pass mot bud (ofta poänggränser)
     ANNAT         – annat bud – möjligt motorfel att granska
   Kör: node tools/bokjamforelse.js [--json=fil] */
const fs = require("fs"), path = require("path");
const C = require("../js/bid/core.js"), O = require("../js/bid/ostord.js");
const dir = path.join(__dirname, "../data");
const rows = []; let total = 0, same = 0, deals = 0;
const isNT1 = (c) => c === "1NT" || c === "2NT";
for (const f of fs.readdirSync(dir).filter((x) => /^[ABCDE]\d+\.json$/.test(x)).sort((a, b) => a.localeCompare(b, "sv", { numeric: true }))) {
  for (const d of JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).deals) {
    const auc = (d.auction || []).map((a) => a.call);
    if (!auc.length) continue;
    if (d.auction[0].seat !== d.dealer) { rows.push({ id: d.id, i: 0, type: "DATA", note: "budgivningen börjar inte hos given" }); continue; }
    deals++;
    let sysBreak = false;
    for (let i = 0; i < auc.length; i++) {
      const seat = d.auction[i].seat, prefix = auc.slice(0, i), facit = auc[i];
      let r; try { r = O.decide(d.hands[seat], prefix, d.dealer, d.vulnerability); } catch (e) { r = { call: "FEL", id: "KRASCH", text: e.message }; }
      total++;
      if (r.call === facit) { same++; continue; }
      const ours = C.sideOf ? C.sideOf(seat) : null;
      // Typ
      const our = prefix.filter((_, k) => "NSEW".indexOf(d.auction[k].seat) % 2 === "NSEW".indexOf(seat) % 2 || (seat === "N" || seat === "S") === (d.auction[k].seat === "N" || d.auction[k].seat === "S"));
      const pOurs = prefix.filter((_, k) => (d.auction[k].seat === "N" || d.auction[k].seat === "S") === (seat === "N" || seat === "S"));
      let type = "ANNAT";
      const afterNT = pOurs.length && isNT1(pOurs[0]) || pOurs.some((c, k) => isNT1(c) && k <= 2);
      if (/^(4NT|5NT)$/.test(facit) || /^(4NT|5NT)$/.test(r.call) || pOurs.includes("4NT") || pOurs.includes("5NT")) type = "ESS/KUNG";
      else if (afterNT && (/^[23][DH]$/.test(r.call) || /^[23][HS]$/.test(facit) || /TRF|OVERF/.test(r.id || ""))) type = "NT-ÖVERFÖRING";
      else if (sysBreak) type = "EFTER-SYSTEM";
      else {
        const a = C.parseCall ? null : null;
        const den = (c) => (/^\d/.test(c) ? c.slice(1) : c);
        if (den(facit) === den(r.call) || facit === "Pass" || r.call === "Pass") type = "NIVÅ";
      }
      if (type === "NT-ÖVERFÖRING" || type === "ESS/KUNG") sysBreak = true;
      const h = C.hand(d.hands[seat]);
      rows.push({ id: d.id, i, seat, hp: h.hp, shape: h.len.slice().reverse().join("-"), prefix: prefix.join(" "), facit, motor: r.call, regel: r.id, text: (r.text || "").slice(0, 140), type });
    }
  }
}
const by = {}; for (const r of rows) (by[r.type] = by[r.type] || []).push(r);
console.log(`${deals} bokgivar med budgivning, ${total} bud: ${same} lika (${Math.round((100 * same) / total)} %), ${total - same} avvikelser.`);
for (const t of ["ANNAT", "NIVÅ", "NT-ÖVERFÖRING", "ESS/KUNG", "EFTER-SYSTEM", "DATA"]) if (by[t]) console.log(`  ${t}: ${by[t].length}`);
const jf = process.argv.find((a) => a.startsWith("--json="));
if (jf) fs.writeFileSync(jf.split("=")[1], JSON.stringify(rows, null, 1));
