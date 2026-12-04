// DDS i Node via testprogrammet dds/build/cli (bygg först: bash dds/build-native.sh).
// Ger samma gränssnitt som js/dds-wasm.js: solve(hands, trump, trick, turn) -> {value, optimal, cards}.
// Anropen är synkrona: programmet körs i bakgrunden och pratar via två namngivna rör (fifo).
const fs = require("fs"), path = require("path"), os = require("os"), { spawn, execFileSync } = require("child_process");

function createNativeSolver() {
  const cli = path.join(__dirname, "../dds/build/cli");
  if (!fs.existsSync(cli)) throw new Error("Saknar " + cli + " – kör bash dds/build-native.sh");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dds-"));
  const inP = path.join(dir, "in"), outP = path.join(dir, "out");
  execFileSync("mkfifo", [inP, outP]);
  const child = spawn("sh", ["-c", `exec "${cli}" < "${inP}" > "${outP}"`], { stdio: "ignore" });
  const wfd = fs.openSync(inP, "w"), rfd = fs.openSync(outP, "r");
  let buf = "";
  const line = () => {
    const chunk = Buffer.alloc(65536);
    while (!buf.includes("\n")) { const n = fs.readSync(rfd, chunk, 0, chunk.length, null); if (!n) throw new Error("DDS slutade svara"); buf += chunk.toString("utf8", 0, n); }
    const i = buf.indexOf("\n"), l = buf.slice(0, i); buf = buf.slice(i + 1);
    return l;
  };
  const ask = (q) => { fs.writeSync(wfd, q + "\n"); const l = line(); if (l.startsWith("ERR")) throw new Error("DDS-fel " + l); return l.split("|")[0].trim().split(/\s+/).map(Number); };
  const masks = (h) => [0, 1, 2, 3].flatMap((p) => [0, 1, 2, 3].map((s) => h[p][s]));
  const den = (t) => (t < 0 ? 4 : t);
  const count = (h) => h.reduce((a, m) => { let n = 0; while (m) { m &= m - 1; n++; } return a + n; }, 0);
  return {
    solve(hands, trump, trick, turn) {
      const leader = trick.length ? trick[0].seat : turn, t = [];
      for (let i = 0; i < 3; i++) t.push(trick[i] ? trick[i].suit : 0, trick[i] ? trick[i].rank : 0);
      const o = ask(["S", den(trump), leader, trick.length, ...t, ...masks(hands)].join(" "));
      const cards = [];
      for (let k = 0; k < o[0]; k++) cards.push({ suit: o[1 + 3 * k], rank: o[2 + 3 * k], score: o[3 + 3 * k] });
      const best = Math.max(...cards.map((c) => c.score)), left = count(hands[turn]);
      return { value: (turn & 1) === 0 ? best : left - best, optimal: cards.filter((c) => c.score === best).map((c) => ({ suit: c.suit, rank: c.rank })), cards };
    },
    close() { try { fs.closeSync(wfd); fs.closeSync(rfd); child.kill(); fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} },
  };
}
module.exports = { createNativeSolver };
