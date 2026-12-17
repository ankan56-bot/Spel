/* Givgenerator: skapar tematiska givar där budmotorn skriver facit.
   Kör: node tools/generera.js [givar per tema = 20] [startfrö = 1] [--tema=12]   (DDS krävs: bash dds/build-native.sh)
   --tema skapar bara de angivna temana på nytt (handskrivna kommentarer för dem måste då skrivas om).
   Skriver data/G1.json … data/G16.json, en fil per tema, i samma format som böckerna.
   Varje giv sparar sina händer och sitt slumpfrö, så facit kan räknas om med tools/bjud-om.js när reglerna ändras. */
const fs = require("fs"), path = require("path");
const C = require("../js/bid/core.js"), O = require("../js/bid/ostord.js");
const E = require("../js/engine.js"), R = require("../js/play-rules.js");
const { createNativeSolver } = require("./native-dds.js");
const { THEMES, difficulty, NS } = require("./teman.js");

const PER = +(process.argv[2] || 20), SEED0 = +(process.argv[3] || 1);
const ONLY = (process.argv.find((a) => a.startsWith("--tema=")) || "").split("=")[1]; // t.ex. --tema=12 eller --tema=3,12
const ENGINE = "budmotor-2";
const RK = "23456789TJQKA", SU = "SHDC", SEATS = "NESW";
const SEATNAME = { N: "Nord", E: "Öst", S: "Syd", W: "Väst" };
const VUL = ["Ingen", "NS", "ÖV", "Alla", "NS", "ÖV", "Alla", "Ingen", "ÖV", "Alla", "Ingen", "NS", "Alla", "Ingen", "NS", "ÖV"];

function makeRng(seed) { let x = seed >>> 0 || 1; return (n) => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return (x >>> 8) % n; }; }
function dealFromSeed(seed) {
  const rnd = makeRng(seed);
  const c = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) { const j = rnd(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  const hands = {};
  SEATS.split("").forEach((p, k) => {
    const h = { S: "", H: "", D: "", C: "" };
    c.slice(k * 13, k * 13 + 13).sort((a, b) => b - a).forEach((x) => { h[SU[Math.floor(x / 13)]] += RK[x % 13]; });
    hands[p] = h;
  });
  return { hands, dealer: SEATS[rnd(4)] };
}
function bid(d) {
  const calls = [], log = [];
  while (!C.auctionInfo(calls, d.dealer).over && calls.length < 60) {
    const seat = C.auctionInfo(calls, d.dealer).turn;
    const r = O.decide(d.hands[seat], calls, d.dealer, d.vulnerability);
    calls.push(r.call); log.push({ seat, call: r.call, id: r.id, text: r.text });
  }
  return { calls, log };
}
const klass = (nsHp) => (nsHp >= 23 ? "strong" : nsHp >= 19 ? "even" : "ew");

/** Facitförklaring av budmotorns texter, plus en rad om resultatet med double dummy. */
function explain(log, ct, tricks) {
  const lines = log.filter((x) => x.call !== "Pass" || (NS(x) && log.some((y) => NS(y) && y.call !== "Pass")))
    .filter((x, i, a) => !(x.call === "Pass" && i === a.length - 1))
    .map((x) => `${SEATNAME[x.seat]}: ${x.text}`);
  const need = ct.level + 6, side = NS({ seat: ct.declarer }) ? "Nord–Syd" : "Öst–Väst";
  const res = tricks >= need ? `${C.pretty(ct.call)} går hem med ${tricks} stick om alla spelar perfekt.`
    : `Budgivningen följer systemet, men med den här kortsittningen går ${C.pretty(ct.call)} ${["", "en", "två", "tre", "fyra", "fem", "sex", "sju"][6 + +ct.call[0] - tricks] || 6 + +ct.call[0] - tricks} bet om alla spelar perfekt (${tricks} stick).`;
  return lines.join("\n") + `\n\nSlutkontrakt: ${C.pretty(ct.call)} av ${SEATNAME[ct.declarer]} (${side}). ${res}`;
}

function leadOf(d, ct) {
  const st = E.newPlay({ hands: d.hands, contract: ct.call, declarer: ct.declarer });
  const auction = d.auction;
  const c = R.openingLead(st.hands[st.turn], st.trump, auction, st.turn);
  return SU[c.suit] + RK[c.rank];
}

/** Hela givobjektet för en giv (används också av bjud-om). */
function buildDeal(d, log, calls, tricks, theme, meta) {
  const ct = C.contract(calls, d.dealer);
  const auction = log.map((x) => ({ seat: x.seat, call: x.call }));
  const out = {
    id: meta.id, section: meta.section, board: meta.board, dealer: d.dealer, vulnerability: VUL[(meta.board - 1) % 16],
    hands: d.hands, auction,
    answer: { contract: ct.call, declarer: ct.declarer, explanation: explain(log, ct, tricks) },
    meta: { theme: theme.name, difficulty: difficulty(theme, log, ct), seed: meta.seed, engine: ENGINE, ddTricks: tricks, rules: log.map((x) => x.id) },
  };
  out.openingLead = leadOf(out, ct);
  return out;
}

function ddTricks(solver, d, ct) {
  const st = E.newPlay({ hands: d.hands, contract: ct.call, declarer: ct.declarer });
  const r = solver.solve(st.hands, st.trump, [], st.turn);
  const ns = r.value;
  return "NS".includes(ct.declarer) ? ns : 13 - ns;
}

/** Bästa antal stick för en sida (N/S eller Ö/V) i varje trumffärg, med den av sidans två spelförare som ger flest. Index 0–4 = ♣ ♦ ♥ ♠ NT. */
function sideTricks(solver, hands, side) {
  const res = [];
  for (let strain = 0; strain < 5; strain++) {
    let best = 0;
    for (const decl of side === "NS" ? ["N", "S"] : ["E", "W"]) {
      const st = E.newPlay({ hands, contract: "1" + ["C", "D", "H", "S", "NT"][strain], declarer: decl });
      const ns = solver.solve(st.hands, st.trump, [], st.turn).value;
      best = Math.max(best, side === "NS" ? ns : 13 - ns);
    }
    res.push(best);
  }
  return res;
}
const gameNeed = (strain) => (strain === 4 ? 9 : strain >= 2 ? 10 : 11);
const isGame = (ct) => (ct.strain === 4 ? ct.level >= 3 : ct.strain >= 2 ? ct.level >= 4 : ct.level >= 5);
/** Hash av Nord–Syds händer, för att inte lägga in samma giv två gånger. */
const handKey = (hands) => ["N", "S"].map((p) => SU.split("").map((s) => hands[p][s]).join(".")).join("|");
function existingKeys() {
  const keys = new Set();
  for (const f of fs.readdirSync(path.join(__dirname, "../data")).filter((x) => /^G\d+\.json$/.test(x)))
    for (const d of JSON.parse(fs.readFileSync(path.join(__dirname, "../data", f), "utf8")).deals) keys.add(handKey(d.hands));
  return keys;
}

function generate(solver) {
  const files = [];
  const usedHands = existingKeys();
  THEMES.forEach((theme, ti) => {
    if (ONLY && !ONLY.split(",").map(Number).includes(ti + 1)) return;
    if (theme.tool) return; // temat har en egen generator
    const N = theme.n || PER; // nya teman har n = 40 och qc = true (extra kvalitetskontroll med dubbeldummy)
    const want = {}; let given = 0;
    const cls = Object.entries(theme.mix);
    cls.forEach(([k, v], i) => { want[k] = i === cls.length - 1 ? N - given : Math.round(N * v); given += want[k]; });
    const got = { strong: 0, even: 0, ew: 0 }, deals = [], seen = new Map(), byContract = new Map();
    let down = 0, tries = 0, ewDecl = 0, missed = 0, rejected = {};
    const rej = (why) => { rejected[why] = (rejected[why] || 0) + 1; };
    for (let seed = SEED0 * 1000003 + ti * 7919; deals.length < N && tries < 3e6; seed++, tries++) {
      const d = dealFromSeed(seed);
      d.vulnerability = VUL[deals.length % 16]; // samma zon som givens nummer ger (spärrbuden beror på zonen)
      const h = {}; for (const p of SEATS) h[p] = C.hand(d.hands[p]);
      let k = klass(h.N.hp + h.S.hp);
      if (!want[k] || got[k] >= want[k]) {
        // Efter många försök får en styrkeklass som inte går att fylla lämna plats åt de andra
        if (tries < 400000) continue;
        k = Object.keys(want).find((x) => got[x] < want[x]);
        if (!k) continue;
      }
      if (!theme.pre(h)) continue;
      const { calls, log } = bid(d);
      const first = log.find((x) => x.call !== "Pass");
      if (!first || !NS(first)) continue;
      if (!theme.ok(log)) continue;
      const ct = C.contract(calls, d.dealer);
      if (!ct) continue;
      const key = calls.filter((c) => c !== "Pass").join(" ");
      if ((seen.get(key) || 0) >= (theme.maxSame || (theme.qc ? 3 : 2))) continue; // högst två (nya teman: tre) givar med samma budsekvens per tema
      if (ct.strain < 4) { // minst sju gemensamma trumf i slutkontraktet
        const dh = C.hand(d.hands[ct.declarer]), ph = C.hand(d.hands[C.partnerOf(ct.declarer)]);
        if (dh.len[ct.strain] + ph.len[ct.strain] < 7) continue;
      }
      if (theme.qc) {
        if (usedHands.has(handKey(d.hands))) { rej("samma händer som en annan giv"); continue; }
        const ew = !NS({ seat: ct.declarer });
        if (ew && (!theme.comp || ewDecl >= Math.floor(N * 0.1))) { rej("Öst–Väst spelar"); continue; } // Nord–Syd ska spela minst 90 %
        if ((byContract.get(ct.call) || 0) >= Math.ceil(N * (theme.capShare || 0.45))) { rej("samma kontrakt för ofta"); continue; }
      }
      const tricks = ddTricks(solver, d, ct);
      const short = ct.level + 6 - tricks;
      if (short >= 2) continue; // motorn eller kortsittningen fel för en lärorik giv
      if (theme.mustMake && short > 0) continue;
      if (short === 1 && down >= Math.floor(N * (theme.qc ? 0.2 : 0.15))) continue; // högst 15 % (nya teman 20 %) otursgivar
      let miss = false;
      if (theme.qc) {
        if (-short >= 2) { rej("två överstick eller fler (för lågt kontrakt)"); continue; }
        // Missad utgång eller slam: kontraktet är lägre än vad sidan klarar med dubbeldummy i någon trumffärg
        const side = NS({ seat: ct.declarer }) ? "NS" : "EW", tt = sideTricks(solver, d.hands, side);
        const gameMissed = !isGame(ct) && ct.level < 6 && tt.some((v, s) => v >= gameNeed(s));
        const slamMissed = ct.level < 6 && tt.some((v) => v >= 12);
        if (gameMissed || slamMissed) {
          if (missed >= Math.floor(N * 0.05)) { rej("missad utgång eller slam"); continue; } // högst 5 % där facit är försiktigare än dubbeldummy
          miss = true;
        }
      }
      if (short === 1) down++;
      if (miss) missed++;
      if (theme.qc) { usedHands.add(handKey(d.hands)); byContract.set(ct.call, (byContract.get(ct.call) || 0) + 1); if (!NS({ seat: ct.declarer })) ewDecl++; }
      seen.set(key, (seen.get(key) || 0) + 1);
      got[k]++;
      const n = deals.length + 1;
      deals.push(buildDeal({ ...d, auction: log }, log, calls, tricks, theme, { id: `G${ti + 1}-${n}`, section: `G:${ti + 1}`, board: n, seed }));
    }
    const file = { section: `G${ti + 1}`, source: "Budmotorn (generator)", engine: ENGINE, theme: theme.name, deals };
    fs.writeFileSync(path.join(__dirname, `../data/G${ti + 1}.json`), JSON.stringify(file, null, 1) + "\n");
    const diff = deals.reduce((a, x) => ((a[x.meta.difficulty] = (a[x.meta.difficulty] || 0) + 1), a), {});
    console.log(`G${ti + 1} ${theme.name}: ${deals.length} givar (${tries} försök) – NS-styrka ${JSON.stringify(got)}, svårighet ${JSON.stringify(diff)}, otur ${down}` + (theme.qc ? `, Ö/V spelar ${ewDecl}, försiktigare än DD ${missed}, bortsorterade ${JSON.stringify(rejected)}` : ""));
    files.push({ name: theme.name, n: deals.length });
  });
  return files;
}

if (require.main === module) {
  const solver = createNativeSolver();
  const t0 = Date.now();
  const files = generate(solver);
  solver.close();
  console.log(`\nKlart på ${((Date.now() - t0) / 1000).toFixed(0)} s. Storlekar: [${files.map((f) => f.n).join(",")}]`);
}
/** Hittar EN ny giv för temat (ersätter en giv som inte längre passar). seen = budsekvenser som redan finns i temat. */
function findReplacement(solver, ti, seen, startSeed, meta) {
  const theme = THEMES[ti];
  for (let seed = startSeed, t = 0; t < 3e6; seed++, t++) {
    const d = dealFromSeed(seed);
    d.vulnerability = VUL[(meta.board - 1) % 16]; // zonen påverkar spärrbuden – samma zon som givens nummer ger
    const h = {}; for (const p of SEATS) h[p] = C.hand(d.hands[p]);
    if (!theme.pre(h)) continue;
    const { calls, log } = bid(d);
    const first = log.find((x) => x.call !== "Pass");
    if (!first || !NS(first) || !theme.ok(log)) continue;
    const ct = C.contract(calls, d.dealer);
    if (!ct) continue;
    const key = calls.filter((c) => c !== "Pass").join(" ");
    if ((seen.get(key) || 0) >= 2) continue;
    if (ct.strain < 4) { const dh = C.hand(d.hands[ct.declarer]), ph = C.hand(d.hands[C.partnerOf(ct.declarer)]); if (dh.len[ct.strain] + ph.len[ct.strain] < 7) continue; }
    const tricks = ddTricks(solver, d, ct);
    if (ct.level + 6 - tricks >= 1) continue; // ersättare ska gå hem
    seen.set(key, (seen.get(key) || 0) + 1);
    return buildDeal({ ...d, auction: log }, log, calls, tricks, theme, { ...meta, seed });
  }
  return null;
}
module.exports = { dealFromSeed, bid, buildDeal, ddTricks, findReplacement, ENGINE };
