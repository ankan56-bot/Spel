// Kör: node tests/challenge.test.js – utmaningens poäng, IMP och statistik
const assert = require("assert");
const C = require("../js/challenge.js");
const eq = (a, b, m) => assert.strictEqual(a, b, m + ": fick " + a + ", väntade " + b);

// Kontraktspoäng
eq(C.contractScore(4, "H", "", false, 10), 420, "4♥ hem ozon");
eq(C.contractScore(4, "H", "", true, 11), 650, "4♥+1 i zon");
eq(C.contractScore(3, "NT", "", true, 9), 600, "3NT hem i zon");
eq(C.contractScore(1, "C", "", false, 7), 70, "1♣ hem");
eq(C.contractScore(2, "H", "X", false, 8), 470, "2♥X hem (in i utgång)");
eq(C.contractScore(6, "NT", "", false, 12), 990, "6NT ozon");
eq(C.contractScore(7, "S", "", true, 13), 2210, "7♠ i zon");
eq(C.contractScore(4, "S", "X", true, 8), -500, "4♠X −2 i zon");
eq(C.contractScore(3, "D", "X", false, 5), -800, "3♦X −4 ozon");
eq(C.contractScore(3, "D", "X", false, 4), -1100, "3♦X −5 ozon");
eq(C.contractScore(1, "NT", "XX", false, 8), 760, "1NTXX+1 ozon");
eq(C.contractScore(3, "NT", "", false, 6), -150, "3NT −3 ozon");

// IMP-skalan
eq(C.imps(0), 0, "0"); eq(C.imps(10), 0, "10"); eq(C.imps(20), 1, "20"); eq(C.imps(250), 6, "250");
eq(C.imps(-650), -12, "−650"); eq(C.imps(4000), 24, "4000"); eq(C.imps(6000), 24, "max");

// Zon och poäng för Nord–Syd
assert.ok(C.isVul("ÖV", "E") && !C.isVul("ÖV", "N") && C.isVul("Alla", "S") && !C.isVul("Ingen", "W"));
const deal = { vulnerability: "NS" };
eq(C.nsScore(deal, { call: "4H", dbl: "", decl: "S", tricks: 10 }), 620, "4♥ Syd i zon");
eq(C.nsScore(deal, { call: "3NT", dbl: "", decl: "W", tricks: 8 }), 50, "3NT Väst −1 ozon");
eq(C.nsScore(deal, { call: "PASS" }), 0, "Passad giv");

// Sammanställning och statistik
const mk = (a, b, t, sa, sb) => ({ status: "done", finished: t, players: [{ name: a }, { name: b }], deals: sa.map(() => ({})),
  results: [sa.map((x) => ({ score: x })), sb.map((x) => ({ score: x }))] });
const c1 = mk("Jonas", "Anna", 1, [420, -100, 0], [170, -100, 50]);
const sm = C.summary(c1);
eq(sm.pa, 6, "Jonas IMP"); eq(sm.pb, 2, "Anna IMP"); eq(sm.winner, 0, "vinnare");
const st = C.pairStats([c1, mk("Anna", "Jonas", 2, [0], [0]), mk("Anna", "Jonas", 3, [600], [-100])]);
eq(st.length, 1, "ett par");
eq(st[0].a, "Anna", "sorterat namn"); eq(st[0].wa, 1, "Annas vinster"); eq(st[0].wb, 1, "Jonas vinster"); eq(st[0].draw, 1, "oavgjorda");
eq(st[0].last.join(""), "b=a", "senaste");
console.log("challenge.test: OK");
