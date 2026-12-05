// QR-koden: rätt storlek, sökmönster i hörnen och samma resultat varje gång (avkodning testad med OpenCV vid bygget)
const assert = require("assert");
const Q = require("../js/qr.js");
const url = "https://ankan56-bot.github.io/Spel/?rum=K7M2QX";
const m = Q.matrix(url);
assert.strictEqual(m.length, 33, "version 4 för en rumslänk");
for (const [x, y] of [[0, 0], [m.length - 7, 0], [0, m.length - 7]]) {
  for (let i = 0; i < 7; i++) assert.ok(m[y][x + i] && m[y + 6][x + i] && m[y + i][x] && m[y + i][x + 6], "sökmönstrets ram");
  assert.ok(m[y + 3][x + 3], "sökmönstrets mitt");
}
assert.deepStrictEqual(Q.matrix(url), m);
assert.ok(Q.svg(url).startsWith("<svg"));
assert.throws(() => Q.matrix("x".repeat(400)));
console.log("qr: alla tester gick igenom");
