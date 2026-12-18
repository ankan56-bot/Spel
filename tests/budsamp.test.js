// Slumpen över budmotorns val (js/budsamp-core.js): det som buden uteslöt ska synas som en gräns
"use strict";
const assert = require("assert");
const Core = require("../js/budsamp-core.js");
const O = require("../js/bid/ostord.js");
const run = (calls, dealer, k) => { const per = 40; const acc = Core.sampleShapes(O, { calls, dealer, k, per, seed: 77, part: 0, parts: 1 }); return Core.shapeSummary(acc, per); };
assert.strictEqual(Core.SHAPES.length, 560, "560 fördelningar");
assert.ok(Math.abs(Core.SHAPE_P.reduce((a, b) => a + b, 0) - 1) < 1e-9, "sannolikheterna summerar till 1");
const r = run("Pass 1H Pass 1S".split(" "), "E", 3); // 1♠ över 1♥: partnern har inte 4 hjärter (hade höjt), men minst 4 spader
assert.ok(r.len[2].max <= 3, "hjärter högst 3: " + r.len[2].max);
assert.ok(r.len[3].min >= 4, "spader minst 4: " + r.len[3].min);
assert.ok(r.share > 0.1 && r.share < 0.4, "andel händer som bjuder 1♠ här: " + r.share);
const r2 = run("Pass 1H Pass 1S Pass 2S".split(" "), "E", 5); // ditt 2♠ efter 1♥–1♠: exakt 4 spader, 4+ hjärter
assert.strictEqual(r2.len[3].min + "-" + r2.len[3].max, "4-4", "exakt 4 spader");
assert.ok(r2.len[2].min >= 4, "minst 4 hjärter");
const r3 = run(["Pass"], "N", 0); // ett första pass: nästan alla händer
assert.ok(r3.share > 0.4, "pass ger lite information: " + r3.share);
const none = run("1NT 1NT".split(" "), "N", 1); // omöjligt bud: ingen hand
assert.strictEqual(none.share, 0, "inget godkänns");
console.log("budsamp.test.js: OK");
