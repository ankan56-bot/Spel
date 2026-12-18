// Kör: node tests/dd-tabell.test.js
// Förräknade DD-tabeller (ddtabeller.json): format, vridna givar och stickprov mot lösaren.
const assert = require("assert");
const fs = require("fs"), path = require("path");
const T = require("../js/dd-tabell.js"), E = require("../js/engine.js"), { rotateDeal } = require("../js/deal-rotate.js");

const root = path.join(__dirname, "..");
const deals = fs.readdirSync(path.join(root, "data")).filter((f) => f.endsWith(".json")).sort()
  .flatMap((f) => JSON.parse(fs.readFileSync(path.join(root, "data", f), "utf8")).deals || []);
assert(deals.length > 0);

// Kodning och läsning, även när givens händer vridits 1–3 steg
const d = deals[0], cells = {};
for (let seat = 0; seat < 4; seat++) T.DEN.forEach((den, k) => { cells[seat + den] = (seat * 5 + k) % 14; });
const table = { [d.id]: T.encode(d.hands, cells) };
assert.deepStrictEqual(T.lookup(table, d), cells);
for (let r = 1; r < 4; r++) {
  const got = T.lookup(table, rotateDeal(d, r));
  assert(got, "vriden " + r + " steg hittas");
  for (let p = 0; p < 4; p++) T.DEN.forEach((den) => assert.strictEqual(got[((p + r) & 3) + den], cells[p + den], "plats " + p + " vriden " + r));
}
assert.strictEqual(T.lookup(table, Object.assign({}, d, { hands: deals[1].hands })), null, "andra händer ger ingen tabell");
assert.strictEqual(T.lookup({ [d.id]: "xyz" }, d), null);
assert.strictEqual(T.lookup({}, d), null);

// Filen: rätt format, och stickprov mot den riktiga lösaren
const file = path.join(root, "ddtabeller.json");
if (fs.existsSync(file)) {
  const all = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const [id, v] of Object.entries(all)) assert(/^[0-9a-f]{8}:[0-9a-d]{20}$/.test(v), "format " + id);
  const missing = deals.filter((x) => !all[x.id] || !all[x.id].startsWith(T.hash(x.hands) + ":"));
  if (missing.length) console.log("OBS: " + missing.length + " givar saknar aktuell DD-tabell (kör node tools/dd-tabell.js), t.ex. " + missing.slice(0, 3).map((x) => x.id).join(", "));
  const cli = path.join(root, "dds/build/cli");
  if (fs.existsSync(cli)) {
    const { createNativeSolver } = require("../tools/native-dds.js");
    const solver = createNativeSolver();
    let checked = 0;
    for (let i = 0; i < deals.length; i += 97) {
      const x = deals[i], got = T.lookup(all, x);
      if (!got) continue;
      for (const den of T.DEN) for (let seat = 0; seat < 4; seat++) {
        const st = E.newPlay({ hands: x.hands, contract: "1" + den, declarer: E.SEATS[seat] });
        const ns = solver.solve(st.hands, st.trump, [], st.turn).value;
        assert.strictEqual(got[seat + den], (seat & 1) === 0 ? ns : 13 - ns, x.id + " " + seat + den);
      }
      checked++;
    }
    solver.close();
    console.log(checked + " tabeller kontrollerade mot lösaren");
  }
}
console.log("dd-tabell: OK");
