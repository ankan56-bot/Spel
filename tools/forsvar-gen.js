/* Försvarsfällor: slumpar givar, bjuder med budmotorn och sparar dem där rätt utspel slår kontraktet
   men datorns vanliga utspel (js/play-rules.js) låter det gå hem.
   Kör: node tools/forsvar-gen.js [antal = 40] [startfrö = 1] [--ut=fil.json]   (DDS krävs: bash dds/build-native.sh)
   Filter för att utspelet ska gå att hitta för en människa:
   - det dödande utspelet är bokens kort i sin färg (leadCard) – alltså ett utspel man kan motivera;
   - färgen är inte en färg som spelförarsidan har bjudit naturligt;
   - högst två färger har dödande utspel, och datorns utspel är i en annan färg;
   - datorns utspel låter kontraktet gå hem på pricken, det dödande slår det precis (en straff);
   - högst fyra (och högst 35 % av) utspelen slår kontraktet, så det är ingen slump att man hittar det.
   Nord–Syd spelar alltid kontraktet, Öst och Väst försvarar (försvarsläget vrider givarna efter behov). */
const fs = require("fs"), path = require("path");
const C = require("../js/bid/core.js");
const E = require("../js/engine.js"), R = require("../js/play-rules.js");
const { createNativeSolver } = require("./native-dds.js");
const { dealFromSeed, bid, buildDeal, ENGINE } = require("./generera.js");

const args = process.argv.slice(2);
const N = +(args.find((a) => /^\d+$/.test(a)) || 40);
const SEED0 = +(args.filter((a) => /^\d+$/.test(a))[1] || 1);
const out = (args.find((a) => a.startsWith("--ut=")) || "").split("=")[1];
const VUL = ["Ingen", "NS", "ÖV", "Alla", "NS", "ÖV", "Alla", "Ingen", "ÖV", "Alla", "Ingen", "NS", "Alla", "Ingen", "NS", "ÖV"];
const SU = "SHDC", RK = "23456789TJQKA", SEATS = "NESW";
const ranksOf = (m) => { const o = []; for (let r = 12; r >= 0; r--) if (m >> r & 1) o.push(r); return o; };
const cardName = (c) => SU[c.suit] + RK[c.rank];
const handKey = (h) => ["N", "S"].map((p) => SU.split("").map((s) => h[p][s]).join(".")).join("|");

function findTrap(solver, d, log, calls, ct) {
  const st = E.newPlay({ hands: d.hands, contract: ct.call, declarer: ct.declarer });
  const need = 6 + ct.level, nt = st.trump < 0;
  const r = solver.solve(st.hands, st.trump, [], st.turn);
  const cards = r.cards.map((c) => ({ suit: c.suit, rank: c.rank, decl: 13 - c.score }));
  const best = Math.max(...cards.map((c) => c.decl));
  if (best < need) return null;
  const hand = st.hands[st.turn];
  const auction = log.map((x) => ({ seat: x.seat, call: x.call }));
  const comp = R.openingLead(hand, st.trump, auction, st.turn);
  const compScore = cards.find((c) => c.suit === comp.suit && c.rank === comp.rank);
  if (!compScore || compScore.decl !== need) return null; // datorns utspel: kontraktet går hem på pricken
  const info = R.auctionInfo(auction, st.turn);
  const killers = cards.filter((c) => c.decl === need - 1);
  if (!killers.length || cards.some((c) => c.decl < need - 1)) return null;
  const suits = new Set(killers.map((c) => c.suit));
  if (suits.size > 2 || suits.has(comp.suit) || killers.length > 4 || killers.length > 0.35 * cards.length) return null;
  // Det dödande utspelet ska vara bokens kort i sin färg, i en färg motståndarna inte har bjudit
  const natural = killers.filter((c) => {
    if (info.opp.has(c.suit) || c.suit === st.trump) return false;
    const rs = ranksOf(hand[c.suit]);
    const b = R.leadCard(rs, nt);
    return b && b.rank === c.rank;
  });
  if (!natural.length) return null;
  const k = natural[0], rs = ranksOf(hand[k.suit]);
  const tag = info.partner.includes(k.suit) ? "partnerns färg" : rs.length === 1 ? "singel" : "objuden färg";
  return { leader: SEATS[st.turn], computer: { card: cardName(comp), why: comp.why, declTricks: compScore.decl },
    killer: { card: cardName(k), why: R.cardReason(rs, k.rank, nt), declTricks: k.decl, tag },
    allKillers: killers.map(cardName), need };
}

const solver = createNativeSolver();
const deals = [], seenKeys = new Set(), byContract = {};
let tries = 0, considered = 0;
const t0 = Date.now();
for (let seed = SEED0 * 7000003; deals.length < N && tries < 4e6; seed++, tries++) {
  const d = dealFromSeed(seed);
  d.vulnerability = VUL[deals.length % 16];
  const { calls, log } = bid(d);
  const ct = C.contract(calls, d.dealer);
  if (!ct || "NS".indexOf(ct.declarer) < 0) continue;
  if (ct.level < 2 && ct.strain === 4) continue; // inga lätta 1NT-givar: för litet att försvara
  const key = handKey(d.hands);
  if (seenKeys.has(key)) continue;
  const sk = ct.call;
  if ((byContract[sk] || 0) >= Math.ceil(N * 0.3)) continue;
  considered++;
  const trap = findTrap(solver, d, log, calls, ct);
  if (!trap) continue;
  seenKeys.add(key);
  byContract[sk] = (byContract[sk] || 0) + 1;
  const n = deals.length + 1;
  const deal = buildDeal({ ...d, auction: log }, log, calls, trap.need - 1, { name: "Försvarsfälla" }, { id: `F-${n}`, section: "F", board: n, seed });
  deal.meta.forsvar = trap;
  deals.push(deal);
}
solver.close();
console.log(`${deals.length} fällor av ${considered} bjudna givar (${tries} försök, ${((Date.now() - t0) / 1000).toFixed(0)} s). Kontrakt: ${JSON.stringify(byContract)}`);
const tags = deals.reduce((a, x) => ((a[x.meta.forsvar.killer.tag] = (a[x.meta.forsvar.killer.tag] || 0) + 1), a), {});
console.log("Typ av dödande utspel:", JSON.stringify(tags));
if (out) fs.writeFileSync(out, JSON.stringify({ section: "F", source: "Budmotorn (försvarsgenerator)", engine: ENGINE, deals }, null, 1) + "\n");
