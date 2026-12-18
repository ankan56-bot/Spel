/* Räknar double dummy-tabellen (20 rutor) för alla givar i data/*.json och skriver ddtabeller.json.
   Kör: node tools/dd-tabell.js            – räknar bara givar som saknar tabell eller fått nya händer
        node tools/dd-tabell.js --alla     – räknar om allt
        node tools/dd-tabell.js --kontroll – räknar om och jämför, ändrar ingenting (avslutar med fel om något skiljer)
   Kräver dds/build/cli (bash dds/build-native.sh). Samma lösare och samma anrop som tabellen i appen. */
const fs = require("fs"), path = require("path");
const E = require("../js/engine.js"), T = require("../js/dd-tabell.js");
const { createNativeSolver } = require("./native-dds.js");
const arg = process.argv.slice(2), ALL = arg.includes("--alla"), CHECK = arg.includes("--kontroll");
const out = path.join(__dirname, "../ddtabeller.json");
const old = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : {};
const solver = createNativeSolver();
const tableOf = (hands) => {
  const cells = {};
  for (const d of T.DEN) for (let seat = 0; seat < 4; seat++) {
    const st = E.newPlay({ hands, contract: "1" + d, declarer: E.SEATS[seat] });
    const ns = solver.solve(st.hands, st.trump, [], st.turn).value;
    cells[seat + d] = (seat & 1) === 0 ? ns : 13 - ns;
  }
  return cells;
};
const dir = path.join(__dirname, "../data"), next = {};
let n = 0, redo = 0, bad = 0;
for (const f of fs.readdirSync(dir).sort()) {
  if (!f.endsWith(".json")) continue;
  for (const d of JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).deals || []) {
    n++;
    const have = old[d.id], same = typeof have === "string" && have.startsWith(T.hash(d.hands) + ":");
    if (same && !ALL && !CHECK) { next[d.id] = have; continue; }
    const e = T.encode(d.hands, tableOf(d.hands));
    if (CHECK && have !== e) { bad++; console.log("Skiljer:", d.id, have, e); }
    next[d.id] = e; redo++;
  }
}
solver.close();
console.log(n + " givar, " + redo + " räknade" + (CHECK ? ", " + bad + " skiljer" : ""));
if (CHECK) process.exit(bad ? 1 : 0);
const ids = Object.keys(next).sort((a, b) => a.localeCompare(b, "sv", { numeric: true }));
fs.writeFileSync(out, "{\n" + ids.map((k) => " " + JSON.stringify(k) + ": " + JSON.stringify(next[k])).join(",\n") + "\n}\n");
