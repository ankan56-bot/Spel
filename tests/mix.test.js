// node tests/mix.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const Mix = require("../js/mix.js");
const load = (names) => Object.fromEntries(names.map((n) => [n, JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", n + ".json"))).deals]));

for (let seed = 1; seed <= 50; seed++) {
  const names = Mix.files("mix:all", seed), deals = Mix.build("mix:all", load(names), seed);
  assert(deals.length >= 100, "få givar: " + deals.length);
  assert.strictEqual(new Set(deals.map((d) => d.id)).size, deals.length, "dubbletter");
  for (let i = 0; i + 10 <= deals.length; i += 10) {
    const b = deals.slice(i, i + 10);
    assert.strictEqual(b.filter((d) => d._fd).length, 2, "försvar");
    assert.strictEqual(b.filter((d) => !d._fd && Mix.disturbed(d)).length, 2, "störd");
    assert(b.every((d) => d._fd || Mix.disturbed(d) || "NS".includes(d.answer.declarer)), "vanlig giv ska spelas av NS");
  }
  assert.deepStrictEqual(Mix.build("mix:all", load(names), seed).map((d) => d.id), deals.map((d) => d.id), "samma slumptal, samma givar");
}
const def = Mix.build("mix:def", load(Mix.files("mix:def", 1)), 1);
assert(def.length > 150 && def.every((d) => d._fd && /^[FG]/.test(d.id)));
assert(def.slice(0, 19).every((d) => d.id[0] === "F"), "försvarsfällorna först");
const comp = Mix.build("mix:comp", load(Mix.files("mix:comp", 1)), 1);
assert(comp.length > 250 && comp.every(Mix.disturbed));
// spelade givar sorteras bort, men tar de slut kommer alla tillbaka
const first = comp[0].id;
assert(!Mix.build("mix:comp", load(Mix.files("mix:comp", 1)), 1, (id) => id === first).some((d) => d.id === first));
assert.strictEqual(Mix.build("mix:comp", load(Mix.files("mix:comp", 1)), 1, () => true).length, comp.length);
console.log("ok mix");
