// Kör: node tests/bid.test.js – budmotorns kärna och OSTÖRD
const assert = require("assert");
const C = require("../js/bid/core.js");
const O = require("../js/bid/ostord.js");

const H = (s) => { const [S, Hh, D, Cc] = s.split(" "); return { S: S === "-" ? "" : S, H: Hh === "-" ? "" : Hh, D: D === "-" ? "" : D, C: Cc === "-" ? "" : Cc }; };
const bidOf = (hand, calls, dealer = "N") => O.decide(H(hand), calls, dealer);
const expect = (hand, calls, want, msg) => {
  const r = bidOf(hand, calls);
  assert.strictEqual(r.call, want, `${msg}: fick ${r.call} (${r.id})`);
  assert.ok(C.legal(calls, "N", r.call), msg + ": olagligt");
  return r;
};

// Sexkorts högfärg förs över direkt, även med fyra i den andra; 5–4 frågar med Stayman
expect("KJT5 KJT865 T6 K", ["1NT", "Pass"], "2D", "4–6 för över i hjärter");
expect("KJT865 KJT5 T6 K", ["1NT", "Pass"], "2H", "6–4 för över i spader");
expect("KJT5 KJT86 T65 K", ["1NT", "Pass"], "2C", "4–5 frågar med Stayman");

// Kärnan
const h = C.hand(H("AK52 KQ3 Q74 J52"));
assert.strictEqual(h.hp, 15); assert.ok(h.balanced); assert.ok(h.stopper(3)); assert.ok(!h.stopper(0), "J52 är inte håll"); assert.ok(C.hand(H("J852 Q32 K2 A32")).stopper(0) && C.hand(H("J852 Q32 K2 A32")).stopper(3) && C.hand(H("J852 Q32 K2 A32")).stopper(1) && C.hand(H("J852 Q32 K2 A32")).stopper(2), "A, Kx, Dxx, Knxxx");
assert.strictEqual(C.hand(H("A5432 K2 Q32 J32")).shape, "5332");
assert.ok(C.legal(["1H"], "N", "1S")); assert.ok(!C.legal(["1H"], "N", "1D"));
assert.deepStrictEqual(C.contract(["1H", "Pass", "2H", "Pass", "Pass", "Pass"], "N"), { call: "2H", level: 2, strain: 2, declarer: "N", dbl: "" });
const n = C.narrow(C.unknown(), { pts: [6, 10] }); assert.deepStrictEqual(C.narrow(n, { pts: [8, 37] }).pts, [8, 10], "monoton inskränkning");

// Balansering (1X–pass–pass): 1NT 12–14, 2NT 19–21, lättare inkliv och dubbling; partnern drar av
expect("KJ4 A83 Q976 K95", ["1H", "Pass", "Pass"], "1NT", "balansering: 1NT 12–14");
expect("KJ4 A83 Q976 K95", ["1H"], "Double", "direkt läge: samma hand dubblar");
expect("AQ4 AQ3 KQ76 K95", ["1H", "Pass", "Pass"], "2NT", "balansering: 2NT 19–21");
expect("KQJ95 83 Q76 954", ["1H", "Pass", "Pass"], "1S", "balansering: inkliv med 8 hp");
expect("KQJ95 83 Q76 954", ["1H"], "Pass", "direkt läge: 8 hp passar");
expect("KJ94 83 QJ62 K54", ["1H", "Pass", "Pass"], "Double", "balansering: upplysning med 10 hp");

// Öppningar
expect("AK52 KQ3 Q74 J52", [], "1NT", "1NT 15–17 balanserad");
expect("AKJ52 KQ3 Q74 52", [], "1NT", "1NT även med femkortshögfärg");
expect("AK52 KQ3 AJ4 QJ2", [], "2NT", "2NT 20–21");
expect("AKQJ52 AK3 A4 K2", [], "2C", "2♣ obalanserad 20+");
expect("KQJ952 43 852 42", [], "2S", "svag tvåa");
expect("K52 Q43 AQ8532 2", [], "1D", "11 hp med singleton öppnar (beslut 2026-12-07)");
expect("KQ8532 A43 Q52 4", [], "1S", "11 hp med sexkortsfärg öppnar");
expect("KQ85 A43 Q52 742", [], "Pass", "11 hp utan lång färg eller singleton öppnar inte");
expect("KQ852 A43 Q52 74", [], "Pass", "11 hp, femkortsfärg och ingen singleton: Pass");
expect("A852 K643 A72 K2", [], "1H", "två fyrkortsfärger: lägsta");
expect("AQ852 KJ643 A2 2", [], "1S", "5–5: högsta");
expect("K852 A643 Q752 A", [], "1D", "4441: lägsta fyrkortsfärg");

// Svar på 1 i färg
expect("Q852 K63 752 Q42", ["1H", "Pass"], "1S", "en-över-en");
expect("Q852 K632 752 42", ["1H", "Pass"], "2H", "enkelhöjning 6–9");
expect("Q852 K632 A52 42", ["1H", "Pass"], "3H", "dubbelhöjning 10–12");
expect("Q852 K632 A52 A2", ["1H", "Pass"], "2NT", "Stenberg 13+");
expect("Q85 K63 Q752 J42", ["1H", "Pass"], "1NT", "1NT 6–10");
expect("Q85 K6 Q752 AJ42", ["1H", "Pass"], "2C", "två-över-en, två fyrkortsfärger: lägsta");
expect("852 63 Q752 J842", ["1H", "Pass"], "Pass", "0–5 hp passar");
expect("Q8 KQ963 752 A42", ["1S", "Pass"], "2H", "1♠–2♥ kräver femkorts hjärter");
expect("Q8 KQ96 7652 A42", ["1S", "Pass"], "2D", "1♠–2♥ med bara fyra hjärter: annan färg");

// Öppnarens återbud
expect("AK52 KQ53 J4 J52", ["1C", "Pass", "1H", "Pass"], "2H", "stöd 12–15");
expect("AK52 KQ53 A4 J52", ["1C", "Pass", "1H", "Pass"], "3H", "stöd 16–18");
expect("AK5 Q53 J4 KJ752", ["1C", "Pass", "1H", "Pass"], "1NT", "1NT 12–14");
expect("A5 KQ5 A4 KJ7532", ["1C", "Pass", "1H", "Pass"], "3C", "sexkortsfärg 15–17");
expect("A5 KQ52 A4 KJ753", ["1C", "Pass", "1S", "Pass"], "2H", "reverse 16+");
expect("A5 KQ52 64 KJ753", ["1C", "Pass", "1S", "Pass"], "1NT", "ingen reverse under 16 – 1NT med 12–14");

// 1NT-systemet
expect("Q852 K632 752 42", ["1NT", "Pass"], "Pass", "svag utan femkortsfärg");
expect("Q8652 K3 752 842", ["1NT", "Pass"], "2H", "överföring till spader");
expect("Q852 K632 A52 42", ["1NT", "Pass"], "2C", "Stayman");
expect("Q85 K63 Q752 J42", ["1NT", "Pass"], "2NT", "invit 8–9");
expect("Q85 K63 A752 K42", ["1NT", "Pass"], "3NT", "utgång");
expect("AK52 KQ3 Q74 J52", ["1NT", "Pass", "2C", "Pass"], "2S", "Stayman-svar: spader");
expect("AK5 KQ3 Q742 J52", ["1NT", "Pass", "2C", "Pass"], "2D", "Stayman-svar: ingen högfärg");
expect("AK5 KQ3 Q742 J52", ["1NT", "Pass", "2D", "Pass"], "2H", "fullföljer överföringen");
expect("AK5 KQ32 A742 J2", ["1NT", "Pass", "2D", "Pass"], "3H", "superaccept 16–17 med fyrkortsstöd");

// 2♣ med Herbert
expect("852 632 752 8432", ["2C", "Pass"], "2D", "2♦ väntbud");
expect("852 AQ632 752 32", ["2C", "Pass"], "2H", "positivt 2♥");
expect("852 632 Q752 J32", ["2C", "Pass", "2D", "Pass", "2H", "Pass"], "2S", "Herbert efter 2♥");
expect("852 632 Q752 J32", ["2C", "Pass", "2D", "Pass", "2S", "Pass"], "2NT", "Herbert efter 2♠");

// Svag tvåa
expect("A52 Q2 Q7532 AJ2", ["2S", "Pass"], "3S", "invit 14–16 stp");
expect("A52 K2 KQ752 AJ2", ["2S", "Pass"], "4S", "utgång 17+ stp");

// Hela auktioner – exakt ett lagligt bud hela vägen
const deal = { N: H("AK52 KQ3 Q74 J52"), E: H("T96 J98 KJ32 AT9"), S: H("Q843 A742 Q6 K43"), W: H("J7 T65 T985 Q876") };
const calls = [];
while (!C.auctionInfo(calls, "N").over) { const t = C.auctionInfo(calls, "N").turn; const r = O.decide(deal[t], calls, "N"); assert.ok(C.legal(calls, "N", r.call)); calls.push(r.call); }
assert.strictEqual(C.contract(calls, "N").call, "4S", "1NT–2♣–2♠–4♠: " + calls.join(" "));
// Slamundersökning från 29 stp: essfråga, svaret 5♥ saknar ett nyckelkort – saknas högst ett går vi till 6♠ (beslut 2026-12-15)
const deal2 = { ...deal, S: H("Q843 A742 A6 K43") }, c2 = [];
while (!C.auctionInfo(c2, "N").over) { const t = C.auctionInfo(c2, "N").turn; c2.push(O.decide(deal2[t], c2, "N").call); }
assert.strictEqual(C.contract(c2, "N").call, "6S", "essfråga och stopp i 5♠: " + c2.join(" "));

console.log("bid.test.js: alla tester gick igenom");

// STÖRD
const E2 = (hand, calls, want, msg) => { const r = O.decide(H(hand), calls, "N"); assert.strictEqual(r.call, want, `${msg}: fick ${r.call} (${r.id})`); assert.strictEqual(r.module, "STORD", msg + ": modul"); };
E2("Q852 K63 752 Q42", ["1C", "1H"], "Double", "1♣–(1♥): negativ dubbling med exakt fyra spader");
E2("Q8652 K63 72 Q42", ["1C", "1H"], "1S", "1♣–(1♥): 1♠ med femkortsfärg");
E2("Q85 K63 Q752 J42", ["1C", "1H"], "1NT", "1♣–(1♥): 1NT med håll");
E2("Q852 K632 A52 A2", ["1H", "1S"], "2NT", "1♥–(1♠)–2NT Stenberg");
E2("Q8 K632 752 Q542", ["1H", "1S"], "2H", "1♥–(1♠): enkelhöjning");
E2("Q85 K63 A752 K42", ["1H", "Double"], "Redouble", "1♥–(D): redubbelt 10+");
E2("Q85 K63 A752 K42", ["1H", "1NT"], "Double", "1♥–(1NT): straffdubbling 10+");
E2("985 K632 A752 K4", ["1NT", "2S"], "Double", "1NT–(2♠): upplysningsdubbling (NS)");
E2("Q8 K6 AQ752 K432", ["1NT", "2S"], "3S", "1NT–(2♠) utan håll: överbud, utgångskrav (ny färg på trenivån är svag, beslut 2026-12-11)");
const mh = O.decide(H("AQ852 K63 72 A42"), ["1C"], "N");
assert.strictEqual(mh.call, "1S", "MOTHAND: inkliv 1♠"); assert.strictEqual(mh.module, "MOTHAND");
assert.strictEqual(O.decide(H("A852 KJ63 Q72 A2"), ["1C"], "N").call, "Double", "MOTHAND: upplysningsdubbling");
// Beslut 2026-12-07 (E11-1): 12+ hp och minst tre kort i varje objuden färg ger aldrig pass
assert.strictEqual(O.decide(H("KJ98 A7 A32 9872"), ["1S"], "E").call, "Pass", "kontroll: 4-2-3-4 med 4 i öppningsfärgen passar");
assert.strictEqual(O.decide(H("K98 AJ72 K32 J72"), ["1S"], "E").call, "Double", "MOTHAND: 12 hp 3-4-3-3 över 1♠ dubblar (E11-1)");
console.log("bid.test.js: STÖRD-tester gick igenom");

// Expertgranskning 2026-12-06
expect("AKT3 Q84 AKQ8 84", [], "1S", "Flera fyrkortsfärger utan hjärter: spader före ruter");
expect("AJ73 KQ85 42 Q52", [], "1H", "Fyra hjärter och fyra spader: hjärter först");
expect("KQ9 QJT76 7 K865", ["1H", "2D"], "2NT", "Stenberg efter inkliv kräver inget håll");
expect("A764 AK85 42 JT2", ["1H", "2D", "3C", "Pass"], "3S", "Ingen 3NT utan håll i motståndarnas färg");
expect("K96543 9742 K3 Q", ["Pass", "Pass", "1C", "Pass", "1S", "Pass", "4S", "Pass"], "Pass", "Ingen essfråga med 8 hp mittemot 19–21");
console.log("bid.test.js: expertfallen gick igenom");
expect("AKQ4 J AK8763 92", ["1H", "Pass"], "2D", "Granskning 2: längsta färgen först med två-över-en-styrka");
expect("AQ74 J8 KJ8763 2", ["1H", "Pass"], "2D", "11 hp och sex ruter: 2♦ före 1♠");
expect("AQ74 J8 KJ873 92", ["1H", "Pass"], "2D", "Femkorts ruter och fyra spader med 11+: 2♦");
console.log("bid.test.js: granskning 2 gick igenom");
expect("J64 J2 AQ93 K832", ["1S", "Pass", "2C", "Pass", "3C", "Pass"], "4S", "Granskning 2 giv 4: öppnarens klöverhöjning visar femkorts spader – 4♠ med trekortsstöd");
expect("AKQ3 72 864 KQ75", ["1S", "Pass", "2C", "Pass"], "2NT", "Jämn hand med fyra spader höjer inte klövern (höjningen lovar fem spader)");
console.log("bid.test.js: granskning 2 giv 4 gick igenom");

// Bra färg för spärr/svag tvåa (beslut 2026-12-07): en topphonnör + en till, eller knekt med tia/nia; ogynnsam zon kräver två topphonnörer
assert.strictEqual(O.decide(H("KJT843 42 K95 J3"), [], "N").call, "2S", "svag tvåa med KJT");
assert.strictEqual(O.decide(H("AJT8643 872 7 J6"), [], "N").call, "3S", "spärr med AJT");
assert.strictEqual(O.decide(H("AJ9872 42 K95 J3"), [], "N").call, "2S", "svag tvåa med AJ och nia (beslut 2026-12-08)");
assert.strictEqual(O.decide(H("KJ9843 42 K95 J3"), [], "N").call, "2S", "svag tvåa med KJ och nia (beslut 2026-12-08)");
assert.strictEqual(O.decide(H("KJ8643 42 K95 J3"), [], "N").call, "Pass", "KJ utan tia eller nia räknas inte som bra färg (beslut 2026-12-08)");
assert.strictEqual(O.decide(H("AJ8643 42 K95 J3"), [], "N").call, "2S", "AJ räknas som bra färg även utan tia eller nia (beslut 2026-12-08)");
assert.strictEqual(O.decide(H("AJ8643 42 K95 J3"), [], "N", "NS").call, "Pass", "ogynnsam zon kräver två topphonnörer även med AJ");
assert.strictEqual(O.decide(H("KQJT9765 4 98 87"), [], "N").call, "4S", "4-spärr med bra åttakortsfärg (beslut 2026-12-08)");
assert.strictEqual(O.decide(H("T9876543 4 K8 87"), [], "N").call, "Pass", "4-spärr kräver bra färg (beslut 2026-12-08)");
assert.strictEqual(O.decide(H("J976532 K6 A7 64"), [], "N").call, "Pass", "ingen topphonnör – pass");
assert.strictEqual(O.decide(H("KJT843 42 K95 J3"), [], "N", "NS").call, "Pass", "ogynnsam zon kräver två topphonnörer");
assert.strictEqual(O.decide(H("KJT843 42 K95 J3"), [], "N", "Alla").call, "2S", "båda i zonen – inte ogynnsam");
// Rättningar efter bokjämförelsen (beslut 2026-12-08): färgval i svar på dubbling, stark sexkortsfärg före upplysningsdubbling mot spärr
assert.strictEqual(O.decide(H("A976 53 862 K984"), ["1D", "Double", "Pass"], "E", "NS").call, "1S", "fyrkortshögfärg före lågfärg, 7 hp räcker inte till hopp – som boken (E8-2, FunBridge K6-G11)");
assert.strictEqual(O.decide(H("984 5 AKQJ74 KQ2"), ["Pass", "2H"], "W", "Ingen").call, "3D", "naturligt inkliv med stark sexkortsfärg i stället för dubbelt (E11-11)");
assert.strictEqual(O.decide(H("AQ53 9754 84 853"), ["1C", "Double", "Pass"], "E", "NS").call, "1H", "fyra-fyra i högfärgerna: hjärter före spader (E8-9)");
// SH efter reverse (OSTÖRD sida 14)
assert.strictEqual(O.decide(H("K3 QT4 J92 98742"), ["1C", "Pass", "1H", "Pass", "2D", "Pass"], "N").call, "3C", "preferens 6–8 efter reverse");
assert.strictEqual(O.decide(H("K3 KQ84 J92 A742"), ["1D", "Pass", "1H", "Pass", "2S", "Pass"], "N").call, "2NT", "2NT 9+ med håll efter reverse");
console.log("bid.test.js: bra färg och reverse-svar ok");
// Beslut 2026-12-07: stark tvåfärgshand konkurrerar med andra färgen, UD-svar i stödpoäng, 2♣ med 19 hp och nio säkra stick
assert.strictEqual(O.decide(H("AKQT94 AQ953 3 J"), ["1S", "Pass", "Pass", "2D", "2S", "3D", "Pass", "Pass"], "N").call, "3H", "6–5 konkurrerar med andra färgen");
assert.strictEqual(O.decide(H("A7 KQT74 KT3 962"), ["1C", "Double", "Pass"], "N").call, "4H", "UD-svar: 13 stp och femkortsfärg = utgång");
assert.strictEqual(O.decide(H("AKQJT9 AKQ 32 32"), [], "N").call, "2C", "2♣ med 19 hp och nio säkra stick");
assert.strictEqual(O.decide(H("AKQJ96 AKJ 32 32"), [], "N").call, "1S", "19 hp men bara åtta säkra stick: 1♠");
console.log("bid.test.js: beslut 2026-12-07 ok");

// Beslut 2026-12-07: utgång i högfärg före sang före lågfärg; fjärde färg = saknar håll; 2NT = håll i sista objudna färgen (E5-1, E6-10)
{
  const A = require("assert"), Ob = require("../js/bid/ostord.js"), Hh = (s) => { const [S, H, D, C] = s.split(" "); return { S, H, D, C }; };
  const dec = (hand, calls, dealer) => Ob.decide(Hh(hand), calls, dealer).call;
  A.strictEqual(dec("AQ543 AK87 87 Q8", ["1C", "Pass", "1S", "Pass", "2C", "Pass"], "N"), "2H", "E5-1: tredje färg i stället för 5♣");
  A.strictEqual(dec("72 QT3 K3 AKJ643", ["1C", "Pass", "1S", "Pass", "2C", "Pass", "2H", "Pass"], "N"), "2NT", "E5-1: 2NT = håll i ruter");
  A.strictEqual(dec("AQ543 AK87 87 Q8", ["1C", "Pass", "1S", "Pass", "2C", "Pass", "2H", "Pass", "2NT", "Pass"], "N"), "3NT", "E5-1: Syd bjuder 3NT");
  A.strictEqual(dec("AK743 AK53 74 T4", ["1D", "Pass", "1S", "Pass", "2D", "Pass"], "S"), "2H", "E6-10: tredje färg i stället för 5♦");
  A.strictEqual(dec("A2 QT3 KQ3 AKJ643", ["1C", "Pass", "1S", "Pass", "2C", "Pass", "2H", "Pass"], "N"), "3NT", "håll i fjärde färgen och utgångspoäng, slam inte möjlig: 3NT direkt");
  A.strictEqual(dec("A2 AQ3 KQ3 AKJ643", ["1C", "Pass", "1S", "Pass", "2C", "Pass", "2H", "Pass"], "N"), "3NT", "håll i fjärde färgen och utgångspoäng: 3NT direkt, även när slam kan finnas (beslut 2026-12-19, NS s.4)");
  console.log("bid.test.js: sang före lågfärg ok");
}

// Beslut 2026-12-17: 2NT–4♣/4♦ som slaminvit; öppnaren frågar bara med minst tre nyckelkort
{
  const A = require("assert"), Ob = require("../js/bid/ostord.js"), Hh = (s) => { const [S, H, D, C] = s.split(" "); return { S, H, D, C }; };
  const dec = (hand, calls, dealer) => Ob.decide(Hh(hand), calls, dealer).call;
  A.strictEqual(dec("52 93 A84 KQJ962", ["2NT", "Pass"], "N"), "4C", "sexkorts klöver och 10 hp: 4♣");
  A.strictEqual(dec("AK4 KJ6 AQ5 K43", ["2NT", "Pass", "4C", "Pass"], "N"), "4NT", "tre nyckelkort eller fler: essfråga");
  A.strictEqual(dec("KQ4 AQ6 KQ5 KQ43", ["2NT", "Pass", "4C", "Pass"], "N"), "5C", "färre än tre nyckelkort: 5♣");
  A.strictEqual(dec("52 93 A84 KQJ962", ["2NT", "Pass", "4C", "Pass", "5C", "Pass"], "N"), "Pass", "öppnaren har sagt nej");
  console.log("bid.test.js: 2NT–4 i lågfärg ok");
}
{
  const A = require("assert"), Ob = require("../js/bid/ostord.js"), Hh = (s) => { const [S, H, D, C] = s.split(" "); return { S, H, D, C }; };
  const dec = (hand, calls) => Ob.decide(Hh(hand), calls, "N").call;
  A.strictEqual(dec("KJ4 87 Q6 KT7432", ["2NT", "Pass"]), "4C", "9 hp och sexkorts klöver: 4♣ enligt boken");
  A.strictEqual(dec("KJ4 87 Q6 T98432", ["2NT", "Pass"]), "3NT", "7 hp: 3NT");
  console.log("bid.test.js: 4♣ vid 9 hp ok");
}

// Fjärde hand (beslut 2026-12-18): svag tvåa och spärröppningar passas när alla tre före har passat
expect("KQT965 72 Q63 84", [], "2S", "svag tvåa i första hand");
expect("KQT965 72 Q63 84", ["Pass", "Pass", "Pass"], "Pass", "svag tvåa passas i fjärde hand");
expect("KQJ9754 82 Q6 83", [], "3S", "spärr på trenivån i första hand");
expect("KQJ9754 82 Q6 83", ["Pass", "Pass", "Pass"], "Pass", "spärr passas i fjärde hand");
expect("KQJ98754 82 Q6 3", [], "4S", "spärr på fyranivån i första hand");
expect("KQJ98754 82 Q6 3", ["Pass", "Pass", "Pass"], "Pass", "fyranivåspärr passas i fjärde hand");
expect("AKJ965 72 Q63 K4", ["Pass", "Pass", "Pass"], "1S", "normal öppning i fjärde hand påverkas inte");

// Landy mot motståndarnas 1NT (beslut 2026-12-19): 2♣ båda högfärgerna, naturliga 2♦/2♥/2♠, dubbelt straff, pass eller korrigera
{
  const L = "1NT";
  expect("AKJ52 Q974 63 K5", [L], "2C", "Landy: 5–4 i högfärgerna och 13 hp");
  expect("KJ52 AJ74 73 Q82", [L], "Pass", "4–4 i högfärgerna räcker inte till Landy");
  expect("AKJ52 Q974 63 J5", [L], "2C", "Landy med 5–4 och tillräckliga honnörer");
  expect("AJ952 8743 63 K5", [L], "Pass", "Landy kräver 10 hp");
  expect("KQJ952 73 A4 862", [L], "2S", "naturligt 2♠: sexkortsfärg och 10 hp");
  expect("873 73 A4 KQJ962", [L], "Pass", "sexkorts klöver finns inte i Landy");
  expect("AKQ4 KJ2 AQ3 J52", [L], "Double", "straffdubbling med 20 hp");
  expect("AKQ4 KJ2 K63 652", [L], "Pass", "16 hp utan Landyform passar");
  // Balanseringsläget: samma regler
  expect("AKJ52 Q974 63 K5", [L, "Pass", "Pass"], "2C", "Landy även i fjärde hand");
  // Partnerns svar på 2♣
  const A = ["1NT", "2C", "Pass"], dealerW = (hand, calls, want, msg) => expect(hand, calls, want, msg);
  dealerW("Q9852 K73 J4 Q85", A, "2S", "svar: längsta högfärgen, spader");
  dealerW("Q985 K973 J4 Q85", A, "2H", "svar: lika långa – hjärter (öppnaren korrigerar)");
  dealerW("KJ85 A973 Q4 K85", A, "4H", "svar: utgång med fyra kort och 13 hp");
  dealerW("KJ85 Q973 AQ4 85", A, "3H", "svar: invit med fyra kort och 10–12 hp");
  // Landybudarens andra bud
  const R = ["1NT", "2C", "Pass", "2H", "Pass"];
  expect("AKJ52 Q974 63 K5", R, "2S", "korrigerar till spader med 5–4");
  expect("AJ4 KQ974 63 KJ5", R, "Pass", "passar partnerns hjärter");
  expect("AKJ52 Q974 63 K5", ["1NT", "2C", "Pass", "3H", "Pass"], "4H", "invit accepteras med 13 hp");
  expect("AJ952 Q974 63 K5", ["1NT", "2C", "Pass", "3H", "Pass"], "Pass", "invit avslås med minimum");
  // Tolkningen: 2♣ visar båda högfärgerna och är konstgjort (alert)
  const sh = O.shownAll(["1NT", "2C", "Pass"], "N");
  assert.ok(sh.alert.includes(1), "2♣ över 1NT alertas");
  assert.deepStrictEqual(sh.E.len[2][0] >= 4 && sh.E.len[3][0] >= 4, true, "2♣ visar minst fyra hjärter och fyra spader");
  console.log("bid.test.js: Landy ok");
}
