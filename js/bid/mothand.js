/* Budmotorn – MOTHAND: när motståndarna har öppnat (Nordisk Standard), samt konkurrens om delkontrakt.
   Del av budmotorn; laddas före js/bid/ostord.js (se README). Delarna delar objektet BidDelar (js/bid/delar.js). */
(function (root) {
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.BidCore;
  const { STRAINS, SYM, NAME, hand, parseCall, bid, rankOf, isBid, pretty, sideOf, nextSeat, partnerOf, auctionInfo, unknown, narrow, legal } = C;
  const B = typeof module !== "undefined" && module.exports ? require("./delar.js") : (root.BidDelar = root.BidDelar || {});
  const { lvl, str, K, pickSuit, len, isSuit, cheapLvl } = B;
  const NT = (...a) => B.NT(...a);

  /* =====================================================================
     MOTHAND – motståndarna har öppnat (första version enligt Nordisk Standard)
     ===================================================================== */
  function mhDirect(oc) {
    const X = isSuit(oc) ? str(oc) : null, L = isBid(oc) ? lvl(oc) : 0;
    if (X == null || (oc === "2C")) return [K("MH-PASS-STARK", "Pass", () => true, {}, "Pass: motståndarna har öppnat starkt eller i sang.")];
    const others = (h) => [0, 1, 2, 3].filter((s) => s !== X).every((s) => h.len[s] >= 3);
    if (L === 1) return [
      K("MH-1NT", "1NT", (h) => h.balanced && h.hp >= 15 && h.hp <= 17 && h.stopper(X), { pts: [15, 17], bal: true, stop: X }, `1NT-inkliv: 15–17 hp med håll i ${NAME[X]} (NS).`),
      // Med femkorts högfärg eller sexkorts lågfärg och 12–16 hp kliver man hellre in i färgen (OSTÖRD kap 9; bokjämförelse A11-1, B8-5, B8-7, C1-12, D teori 9b)
      // Beslut 2026-12-07: 12+ hp och minst tre kort i varje objuden färg ger aldrig pass (E11-1: 3-4-3-3 över 1♠); därför får öppningsfärgen vara trekortsfärg
      K("MH-UD", "Double", (h) => (h.hp >= 12 && h.len[X] <= 3 && others(h) && ![2, 3].some((s) => s !== X && h.len[s] >= 5) && ![0, 1].some((s) => s !== X && h.len[s] >= 6)) || h.hp >= 17, { pts: [12, 37], len: len(X, 0, 4), takeout: true },
        "Dubbelt: upplysning – 12+ hp och stöd i objudna färger, eller 17+ hp (NS)."),
      K("MH-HOPP", (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X && h.len[s] >= 6); if (!c.length) return null; const l = cheapLvl(S, c[0]); return l + 1 <= 3 ? bid(l + 1, c[0]) : null; },
        (h) => h.hp >= 6 && h.hp <= 10, (c) => ({ pts: [6, 10], len: len(str(c), 6) }), (h, S, c) => `${pretty(c)}: hoppinkliv, 6–10 hp och sexkortsfärg (NS).`, (c, S) => isSuit(c) && str(c) !== X && lvl(c) === cheapLvl(S, str(c)) + 1),
      K("MH-INKLIV", (h, S) => {
        const c = [0, 1, 2, 3].filter((s) => s !== X && h.len[s] >= 5 && cheapLvl(S, s) <= 2 && (h.hp >= 12 || (cheapLvl(S, s) === 1 && h.hp >= 10 && h.top4(s) >= 2)));
        return c.length ? S.cheapest(pickSuit(h, c)) : null;
      }, (h) => h.hp <= 17 && h.hp >= 10, (c) => ({ pts: lvl(c) === 1 ? [10, 17] : [12, 17], len: len(str(c), 5) }),
        (h, S, c) => `${pretty(c)}: inkliv, ${lvl(c) === 1 ? "10+" : "12–17"} hp och femkortsfärg (NS).`, (c) => isSuit(c) && lvl(c) <= 2),
      K("MH-PASS", "Pass", () => true, { pts: [0, 16] }, "Pass."),
    ];
    return [
      // Balanserad 16–18 med håll bjuder 2NT före upplysningsdubbling även med 17+ (bokjämförelse D11-2)
      K("MH-SP-2NT", "2NT", (h) => L === 2 && h.balanced && h.hp >= 16 && h.hp <= 18 && h.stopper(X), { pts: [16, 18], bal: true, stop: X }, "2NT: 16–18 hp, balanserad med håll (NS)."),
      K("MH-SP-UD", "Double", (h) => (h.hp >= 13 && h.len[X] <= 2 && others(h) && !(h.hp < 17 && [0, 1, 2, 3].some((s) => s !== X && h.len[s] >= 6 && h.top3(s) >= 2))) || h.hp >= 17, { pts: [13, 37], takeout: true, len: len(X, 0, 4) }, "Dubbelt: upplysning mot spärröppning (NS)."),
      // Inkliv på fyrnivån i högfärg över en spärr: sexkortsfärg och 15+ hp (kompletterad logik, bokjämförelse B11-7)
      K("MH-SP-4M", (h, S) => { const c = [3, 2].filter((s) => s !== X && h.len[s] >= 6 && cheapLvl(S, s) === 4); return c.length ? bid(4, c[0]) : null; },
        (h) => h.hp >= 15, (c) => ({ pts: [15, 37], len: len(str(c), 6), signoff: true }), (h, S, c) => `${pretty(c)}: sexkortsfärg och 15+ hp – utgång över spärren.`, () => false),
      // Bra femkorts högfärg räcker på trenivån (beslut 2026-12-11, FunBridge K12-G10); lågfärg på trenivån kräver sexkortsfärg
      K("MH-SP-INKLIV", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s !== X && h.len[s] >= 5 && (cheapLvl(S, s) <= 2 || h.len[s] >= 6 || (s >= 2 && B.goodSuit(h, s))) && cheapLvl(S, s) <= 3); return c.length ? S.cheapest(pickSuit(h, c)) : null; },
        (h, S) => h.hp >= 12 && h.hp <= 17, (c) => ({ pts: [12, 17], len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: naturligt inkliv.`, (c) => isSuit(c) && lvl(c) <= 3),
      K("MH-PASS", "Pass", () => true, {}, "Pass."),
    ];
  }
  /** Färgval i svar på partnerns dubbling: längsta färgen; lika långa färger → den högsta, utom två fyrkorts högfärger där hjärter går före spader (beslut 2026-12-08, bokjämförelse E8-2, E8-9). */
  const respSuit = (h, suits) => {
    const max = Math.max(...suits.map((s) => h.len[s])), top = suits.filter((s) => h.len[s] === max);
    if (max < 5 && top.includes(2) && top.includes(3)) return 2;
    // Två fyrkorts lågfärger (ingen högfärg lika lång): klöver – lägsta nivån (FunBridge K6-G16)
    if (max < 5 && top.length === 2 && top.includes(0) && top.includes(1)) return 0;
    return Math.max(...top);
  };
  function mhAdv(oc, ours) {
    const X = str(oc);
    if (ours === "Double") return [
      K("MH-UD-STRAFFPASS", "Pass", (h) => h.len[X] >= 5 && h.hp >= 8 && h.top3(X) >= 1, { penalty: true, len: len(X, 5) }, "Pass: straff – lång och stark i öppningsfärgen (NS)."),
      // Jämn hand med håll och 13–16 hp: 3NT direkt (OSTÖRD kap 9: NT 13–16 med håll; bokjämförelse D teori 9 ex 4)
      K("MH-UD-3NT-JAMN", "3NT", (h) => h.hp >= 13 && h.hp <= 16 && h.balanced && h.stopper(X), { pts: [13, 16], stop: X, signoff: true }, "3NT: 13–16 hp, jämn hand med håll i öppningsfärgen."),
      // Utgång i högfärg med femkortsfärg och 13–16 stp (partnern lovar trekortsstöd; beslut 2026-12-07: räkna stödpoäng, bokens 9g)
      K("MH-UD-UTG", (h, S) => { const c = [3, 2].filter((s) => s !== X && h.len[s] >= 5 && h.stp(s, 3) >= 13 && h.stp(s, 3) <= 16); return c.length ? bid(4, c[0]) : null; }, () => true,
        (c) => ({ pts: [11, 16], len: len(str(c), 5), signoff: true }), (h, S, c) => `${pretty(c)}: femkortsfärg och 13–16 stödpoäng – utgång.`, (c) => /^4[HS]$/.test(c)),
      K("MH-UD-OVERBUD", (h, S) => S.cheapest(X), (h) => h.hp >= 13, { pts: [13, 37], force: "R" }, (h, S, c) => `${pretty(c)}: överbud – 13+ hp, krav (NS: 10+).`, (c) => isSuit(c) && str(c) === X),
      K("MH-UD-3NT", "3NT", (h) => h.hp >= 13 && h.stopper(X), { pts: [13, 37], stop: X }, "3NT: 13+ hp och håll i öppningsfärgen (NS)."),
      K("MH-UD-HOPP3", (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X && h.len[s] >= 5 && h.stp(s, 3) >= 11 && h.stp(s, 3) <= 12); return c.length ? bid(3, c[0]) : null; }, (h) => h.hp >= 8 && h.hp <= 12,
        (c) => ({ pts: [10, 12], len: len(str(c), 5), invite: true }), (h, S, c) => `${pretty(c)}: 11–12 stp och femkortsfärg, invit.`, (c) => isSuit(c) && lvl(c) === 3),
      K("MH-UD-2NT", "2NT", (h) => h.hp >= 10 && h.hp <= 12 && h.stopper(X), { pts: [10, 12], stop: X, invite: true }, "2NT: 10–12 hp och håll (NS)."),
      K("MH-UD-OVERBUD2", (h, S) => S.cheapest(X), (h) => h.hp >= 10, { pts: [10, 37], force: "R" }, (h, S, c) => `${pretty(c)}: överbud – 10+ hp, krav (NS).`, () => false),
      K("MH-UD-HOPP", (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X && h.len[s] >= 4 && h.stp(s, 3) >= 9 && h.stp(s, 3) <= 11); if (!c.length) return null; const s = respSuit(h, c); const l = cheapLvl(S, s);
        // Hopp till trenivån i lågfärg bara med femkortsfärg; annars hellre 1NT med håll (FunBridge K6-G9)
        if (l + 1 === 3 && s < 2 && h.len[s] < 5 && h.stopper(X)) return null; return l + 1 <= 3 ? bid(l + 1, s) : null; },
        (h) => h.hp >= 7 && h.hp <= 10, (c) => ({ pts: [9, 11], len: len(str(c), 4) }), (h, S, c) => `${pretty(c)}: hopp – 9–11 stp och fyrkortsfärg (FunBridge: 9–12 htp).`, (c, S) => isSuit(c) && str(c) !== X && lvl(c) === S.cheapestLevel(str(c)) + 1),
      K("MH-UD-1NT", "1NT", (h) => h.hp >= 6 && h.hp <= 10 && h.stopper(X), { pts: [6, 10], stop: X }, "1NT: 6–9 hp och håll i öppningsfärgen (NS)."),
      K("MH-UD-FARG", (h, S) => S.cheapest(respSuit(h, [3, 2, 1, 0].filter((s) => s !== X))), () => true,
        (c) => ({ pts: [0, 9], len: len(str(c), 3) }), (h, S, c) => `${pretty(c)}: lägsta nivå, 0–7 hp (NS) – längsta objudna färgen.`, (c) => isSuit(c) && str(c) !== X),
    ];
    if (ours === "1NT") return NT(1, 15, 17, false).R;
    if (!isSuit(ours)) return null;
    const Y = str(ours), jump = lvl(ours) > (rankOf(1, Y) > rankOf(lvl(oc), X) ? 1 : 2);
    if (jump) return null;
    const g3 = lvl(ours) >= 2 ? 13 : 14;
    return [
      // Efter inkliv i lågfärg: balanserad hand med håll bjuder hellre sang (siktar på 3NT) än överbud (bokjämförelse A11-3, A11-8, B7-6)
      K("MH-A-OVERBUD", (h, S) => S.cheapest(X), (h) => h.hp >= 10 && h.len[Y] >= 3 && !(Y < 2 && h.balanced && h.stopper(X) && h.hp <= 13), { pts: [10, 37], len: len(Y, 3), force: "R" }, (h, S, c) => `${pretty(c)}: överbud – 10+ hp och trekortsstöd (NS).`, (c) => isSuit(c) && str(c) === X),
      // Efter inkliv på tvånivån (minst 12 hp) räcker 13 hp till 3NT; 3NT går före lågfärgsutgång med håll (FunBridge K5-G5)
      K("MH-A-3NT", "3NT", (h) => h.hp >= g3 && h.balanced && h.stopper(X), { pts: [g3, 37], stop: X, signoff: true }, `3NT: ${g3}+ hp, balanserad med håll.`),
      K("MH-A-2NT", "2NT", (h) => h.hp >= 11 && h.hp < g3 && h.balanced && h.stopper(X), { pts: [11, g3 - 1], stop: X, invite: true }, `2NT: 11–${g3 - 1} hp, balanserad med håll.`),
      // Femkorts högfärg på ettnivån visas före 1NT (bokjämförelse D10-2; NS: ny färg 8+ och femkortsfärg)
      K("MH-A-NY1M", (h, S) => { const c = [3, 2].filter((s) => s !== X && s !== Y && h.len[s] >= 5 && cheapLvl(S, s) === 1); return c.length ? bid(1, c[0]) : null; },
        (h) => h.hp >= 8 && h.hp <= 10, (c) => ({ pts: [8, 37], len: len(str(c), 5), force: "R" }), (h, S, c) => `${pretty(c)}: ny färg, femkortsfärg – rondkrav (NS).`, () => false),
      K("MH-A-1NT", "1NT", (h) => h.hp >= 8 && h.hp <= 10 && h.balanced && h.stopper(X), { pts: [8, 10], stop: X }, "1NT: 8–10 hp, balanserad med håll (NS)."),
      K("MH-A-HOJ3", (h, S) => { const l = cheapLvl(S, Y); return l + 2 <= 4 ? bid(l + 2, Y) : null; }, (h) => h.len[Y] >= 5 && h.hp >= 6 && h.hp <= 9, { pts: [6, 9], len: len(Y, 5) },
        (h, S, c) => `${pretty(c)}: trippelhöjning, 6–9 hp och femkortsstöd (NS).`, () => false),
      K("MH-A-HOJ2", (h, S) => { const l = cheapLvl(S, Y); return l + 1 <= 4 ? bid(l + 1, Y) : null; }, (h) => h.len[Y] === 4 && h.hp >= 10 && h.hp <= 12, { pts: [10, 12], len: len(Y, 4), invite: true },
        (h, S, c) => `${pretty(c)}: hopphöjning, 10–12 hp och fyrkortsstöd – invit (NS).`, () => false),
      K("MH-A-HOJ1", (h, S) => S.cheapest(Y), (h) => h.len[Y] >= 3 && h.hp >= 6 && h.hp <= 9, { pts: [6, 9], len: len(Y, 3) },
        (h, S, c) => `${pretty(c)}: enkelhöjning, 6–9 hp och trekortsstöd (NS).`, (c) => isSuit(c) && str(c) === Y),
      K("MH-A-HOPPNY", (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X && s !== Y && h.len[s] >= 6 && h.top3(s) >= 2); if (!c.length) return null; const l = cheapLvl(S, c[0]); return l + 1 <= 3 ? bid(l + 1, c[0]) : null; },
        (h) => h.hp >= 14, (c) => ({ pts: [14, 37], len: len(str(c), 6), gf: true }), (h, S, c) => `${pretty(c)}: hopp i ny färg – 14+ hp och bra sexkortsfärg, utgångskrav (NS).`, () => false),
      K("MH-A-NY", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s !== X && s !== Y && h.len[s] >= 5 && cheapLvl(S, s) <= 2 && h.hp >= (cheapLvl(S, s) === 2 ? 10 : 8)); return c.length ? S.cheapest(pickSuit(h, c)) : null; },
        () => true, (c) => ({ pts: [8, 37], len: len(str(c), 5), force: "R" }), (h, S, c) => `${pretty(c)}: ny färg, femkortsfärg – rondkrav (NS).`, (c) => isSuit(c) && str(c) !== X && str(c) !== Y && lvl(c) <= 2),
      K("MH-A-PASS", "Pass", () => true, {}, "Pass."),
    ];
  }
  /** Svar på partnerns upplysningsdubbling av en svag tvåa eller spärr (partnern har 13+ hp).
      Pass är bara straff med lång och stark trumf (STÖRD 30.4); annars måste svarshanden bjuda (bokjämförelse D11-1, D11-7). */
  function mhAdvSp(oc) {
    const X = str(oc);
    const majors = (h, S, min) => [3, 2].filter((s) => s !== X && h.len[s] >= min && cheapLvl(S, s) <= 4).sort((a, b) => h.len[b] - h.len[a] || b - a);
    const gameM = (h, S) => majors(h, S, 4).find((s) => h.stp(s, 3) >= (h.len[s] >= 5 ? 11 : 12));
    return [
      K("MH-SPUD-STRAFFPASS", "Pass", (h) => h.hp >= 8 && ((h.len[X] >= 5 && h.top3(X) >= 1) || (h.len[X] >= 4 && h.top3(X) >= 2)), { penalty: true, len: len(X, 4) },
        `Pass: straff – lång och stark i ${NAME[X]} (STÖRD 30.4).`),
      K("MH-SPUD-4M", (h, S) => { const s = gameM(h, S); return s != null ? bid(4, s) : null; }, () => true,
        (c) => ({ pts: [9, 37], len: len(str(c), 4), signoff: true }), (h, S, c) => `${pretty(c)}: utgång – partnern har minst 13 hp och stöd, och handen räcker till ${h.stp(str(c), 3)} stödpoäng.`, () => false),
      K("MH-SPUD-3NT", "3NT", (h, S) => h.hp >= 11 && h.stopper(X) && S.ok("3NT"), { pts: [11, 37], stop: X, signoff: true }, `3NT: 11+ hp och håll i ${NAME[X]}.`),
      K("MH-SPUD-OVERBUD", (h, S) => S.cheapest(X), (h) => h.hp >= 13, { pts: [13, 37], force: "R" }, (h, S, c) => `${pretty(c)}: överbud – 13+ hp, krav, söker rätt utgång.`, () => false),
      K("MH-SPUD-HOPP", (h, S) => { const c = majors(h, S, 4).filter((s) => cheapLvl(S, s) === 2); return c.length ? bid(3, c[0]) : null; }, (h) => h.hp >= 8 && h.hp <= 10,
        (c) => ({ pts: [8, 10], len: len(str(c), 4), invite: true }), (h, S, c) => `${pretty(c)}: hopp – 8–10 hp och fyrkortsfärg, invit.`, () => false),
      K("MH-SPUD-FARG", (h, S) => S.cheapest(respSuit(h, [3, 2, 1, 0].filter((s) => s !== X))), () => true,
        (c) => ({ pts: [0, 10], len: len(str(c), 3) }), (h, S, c) => `${pretty(c)}: lägsta nivå i längsta objudna färgen – partnern har bett mig bjuda.`, (c) => isSuit(c) && str(c) !== X),
    ];
  }
  /** Naturligt inkliv efter att motståndarna öppnat och svarat (partnern har passat): samma krav som direkt inkliv,
      men bara i objudna färger och utan upplysningsdubbling (bokjämförelse B8-8, B10-6, C9-2). */
  function mhAfterResp(oc, rc) {
    const opp = [str(oc)].concat(isSuit(rc) ? [str(rc)] : []);
    const pick = (h, S) => {
      const c = [3, 2, 1, 0].filter((s) => !opp.includes(s) && h.len[s] >= 5 && cheapLvl(S, s) <= 2 && (cheapLvl(S, s) === 1 ? h.hp >= 12 || (s >= 2 && h.hp >= 10 && h.top3(s) >= 2) : h.hp >= 12 && h.len[s] >= 5));
      if (!c.length) return null;
      c.sort((a, b) => h.len[b] - h.len[a] || b - a);
      return S.cheapest(c[0]);
    };
    return [
      K("MH-R-INKLIV", pick, (h) => h.hp <= 17, (c) => ({ pts: [10, 17], len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: inkliv efter motståndarnas svar – femkortsfärg och 12–17 hp (NS).`,
        (c) => isSuit(c) && !opp.includes(str(c)) && lvl(c) <= 2),
      // Luckor (luckletaren 2026-12-11), kompletterad logik: upplysningsdubbling av svaret med fyra-fyra i de objudna högfärgerna,
      // och styrkedubbling (16+ hp) när de har svarat 1NT
      K("MH-R-KOMPL-UD", "Double", (h) => isSuit(rc) ? h.hp >= 12 && h.hp <= 17 && [2, 3].filter((s) => !opp.includes(s)).length === 2 && h.len[2] >= 4 && h.len[3] >= 4 : h.hp >= 16,
        isSuit(rc) ? { pts: [12, 17], len: { 2: [4, 13], 3: [4, 13] }, takeout: true } : { pts: [16, 37] },
        isSuit(rc) ? "Dubbelt: upplysning – fyra kort i båda högfärgerna." : "Dubbelt: 16+ hp – styrka mot deras 1NT-svar."),
      K("MH-R-PASS", "Pass", () => true, {}, "Pass."),
    ];
  }
  /** Upplysningsdubblarens andra bud efter partnerns svar i färg (motståndarna tysta). Partnerns spann kommer från tolkningen av svaret.
      Med fyrkortsstöd efter ett svagt svar: 16–18 stp höjer ett steg, 19–21 hoppar, 22+ bjuder utgång; efter ett hopp räknas tillsammans mot utgång.
      Egen femkortsfärg eller jämn hand med håll: 17+ hp, annars pass med minimal dubbling (kompletterad logik, FunBridge K6-G10, K6-G11, K6-G16). */
  function mhDoublerRebid(oc, resp, S0, Z) {
    const X = str(oc), Y = str(resp), P = S0.his.pts, weak = P[0] < 7; // svagt svar = lägsta nivå (0–9); hopp visar 9–11 htp
    const G = B.GOAL(Y), GL = B.GAMELVL(Y);
    const fit = (h) => h.len[Y] >= 4;
    const E = (h) => h.stp(Y, Math.max(S0.his.len[Y][0], 4));
    const raise = (h, S) => {
      if (!fit(h)) return null;
      const e = E(h), cur = S.cheapestLevel(Y);
      let up;
      if (weak) up = e >= 22 ? 9 : e >= 19 ? 1 : e >= 16 ? 0 : null;
      else up = e + (P[0] + P[1]) / 2 >= G ? 9 : e + P[1] >= G ? 0 : null; // efter hopp: mittvärdet räcker (FunBridge K6-G10: 16 htp mot 9–12 → utgång)
      if (up == null) return null;
      const l = Math.min(up === 9 ? GL : cur + up, GL);
      return l >= cur && S.ok(bid(l, Y)) ? bid(l, Y) : null;
    };
    const own = (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X && s !== Y && s !== Z && h.len[s] >= 5 && S.cheapestLevel(s) && S.cheapestLevel(s) <= 3); return c.length ? S.cheapest(pickSuit(h, c)) : null; };
    return [
      K("MH-UDR-HOJ", raise, () => true, (c) => {
        const j = lvl(c) - lvl(resp) - 1;
        if (lvl(c) >= GL) return { pts: weak ? [22, 37] : [16, 37], len: len(Y, 4), signoff: true };
        return weak ? { pts: j >= 1 ? [19, 21] : [16, 18], len: len(Y, 4), invite: true } : { pts: [16, 37], len: len(Y, 4), invite: true };
      },
        (h, S, c) => `${pretty(c)}: stöd till partnerns ${NAME[Y]} – ${E(h)} stödpoäng${weak ? "" : " och partnern har visat styrka"}.`, (c) => isSuit(c) && str(c) === Y),
      K("MH-UDR-FARG", own, (h) => h.hp >= 17, (c) => ({ pts: [17, 37], len: len(str(c), 5) }),
        (h, S, c) => `${pretty(c)}: egen femkortsfärg – stark dubbling, 17+ hp (NS).`, (c, S) => isSuit(c) && str(c) !== X && str(c) !== Y && lvl(c) === S.cheapestLevel(str(c))),
      K("MH-UDR-NT", (h, S) => S.cheapest(4), (h) => h.balanced && h.hp >= 18 && h.hp <= 20 && h.stopper(X), { pts: [18, 20], bal: true, stop: X },
        (h, S, c) => `${pretty(c)}: 18–20 hp, jämn hand med håll i ${NAME[X]}.`, (c, S) => c === S.cheapest(4)),
      ...(weak ? [K("MH-UDR-PASS", "Pass", (h) => h.hp <= 16 || !fit(h), { pts: [12, 16] }, "Pass: minimal dubbling – partnern har visat en svag hand.")] : []),
    ];
  }
  /** Inklivarens andra bud efter partnerns överbud (krav, trekortsstöd) eller nya färg (rondkrav), motståndarna tysta.
      Minimum (högst 13 hp) visas med billigaste bud; extra styrka går till utgång eller hoppar (kompletterad logik, FunBridge K5-G2, K5-G8, K10-G14). */
  function mhOvercallerRebid(oc, ourCall, pa) {
    const X = str(oc), Y = str(ourCall), cue = isSuit(pa) && str(pa) === X, Z = isSuit(pa) && !cue && str(pa) !== Y ? str(pa) : null;
    if (!cue && Z == null) return null;
    const GL = B.GAMELVL(Y);
    const zSup = (h) => Z != null && h.len[Z] >= (Z >= 2 ? 3 : 4);
    return [
      K("MH-IR-UTG", (h, S) => (Y >= 2 && (cue || h.len[Y] >= 6) && S.ok(bid(GL, Y)) ? bid(GL, Y) : null), (h) => (cue ? h.stp(Y, 3) : h.hp) >= 14 && !zSup(h),
        { pts: [14, 17], len: len(Y, 5), signoff: true }, (h, S, c) => `${pretty(c)}: inkliv med extra styrka – utgång.`, (c) => c === bid(GL, Y)),
      K("MH-IR-3NT", "3NT", (h) => h.hp >= 14 && h.stopper(X) && Y < 2, { pts: [14, 17], stop: X, signoff: true }, `3NT: extra styrka och håll i ${NAME[X]}.`),
      K("MH-IR-STOD", (h, S) => (zSup(h) ? (h.hp >= 14 && S.cheapestLevel(Z) + 1 <= B.GAMELVL(Z) ? bid(S.cheapestLevel(Z) + 1, Z) : S.cheapest(Z)) : null), () => true,
        (c, S) => ({ pts: [10, 17], len: len(Z, 3) }), (h, S, c) => `${pretty(c)}: stöd till partnerns ${NAME[Z]}.`, (c) => Z != null && isSuit(c) && str(c) === Z),
      // Beslut 2026-12-19: billigaste bud är också det enda budet för starka lågfärgshänder utan utgång/håll, så spannet är 10–17;
      // efter ett svagt hoppinkliv (redan visat högst 10 hp) säger återbudet inget nytt om styrkan.
      K("MH-IR-MIN", (h, S) => S.cheapest(Y), () => true, (c, S) => ({ pts: S.mine && S.mine.pts && S.mine.pts[1] <= 10 ? [0, 37] : [10, 17], len: len(Y, 5) }), (h, S, c) => `${pretty(c)}: billigaste bud i egen färg.`, (c, S) => c === S.cheapest(Y)),
    ];
  }
  /* ---------- Balansering (OSTÖRD v14 kap 9: 2–3 hp svagare; 1NT 12–14, 2NT 19–21) ----------
     Läget: de har öppnat 1 i färg och det har gått pass–pass. */
  const isBalancing = (tl) => tl.length >= 3 && isSuit(tl[0].call) && lvl(tl[0].call) === 1 && tl[1].call === "Pass" && tl[2].call === "Pass";
  function mhBalance(oc) {
    const X = str(oc);
    const others = (h) => [0, 1, 2, 3].filter((s) => s !== X).every((s) => h.len[s] >= 3);
    const overcall = (h, S) => {
      const c = [0, 1, 2, 3].filter((s) => s !== X && h.len[s] >= 5 && cheapLvl(S, s) <= 2 && h.hp >= (cheapLvl(S, s) === 1 ? 8 : 10));
      return c.length ? S.cheapest(pickSuit(h, c)) : null;
    };
    return [
      K("MH-BAL-1NT", "1NT", (h) => h.balanced && h.hp >= 12 && h.hp <= 14 && h.stopper(X), { pts: [12, 14], bal: true, stop: X }, `1NT i balanseringsläget: 12–14 hp med håll i ${NAME[X]}.`),
      K("MH-BAL-2NT", "2NT", (h) => h.balanced && h.hp >= 19 && h.hp <= 21 && h.stopper(X), { pts: [19, 21], bal: true, stop: X }, `2NT i balanseringsläget: 19–21 hp med håll i ${NAME[X]}.`),
      K("MH-BAL-UD", "Double", (h) => (h.hp >= 10 && h.len[X] <= 3 && others(h) && ![2, 3].some((s) => s !== X && h.len[s] >= 5) && ![0, 1].some((s) => s !== X && h.len[s] >= 6)) || h.hp >= (h.balanced ? 15 : 16),
        { pts: [10, 37], len: len(X, 0, 4), takeout: true }, "Dubbelt i balanseringsläget: upplysning – 10+ hp och stöd i objudna färger, eller en stark hand."),
      K("MH-BAL-HOPP", (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X && h.len[s] >= 6); if (!c.length) return null; const l = cheapLvl(S, c[0]); return l + 1 <= 3 ? bid(l + 1, c[0]) : null; },
        (h) => h.hp >= 6 && h.hp <= 10, (c) => ({ pts: [6, 10], len: len(str(c), 6) }), (h, S, c) => `${pretty(c)}: hoppinkliv, 6–10 hp och sexkortsfärg.`, (c, S) => isSuit(c) && str(c) !== X && lvl(c) === cheapLvl(S, str(c)) + 1),
      K("MH-BAL-INKLIV", overcall, (h) => h.hp <= 15, (c) => ({ pts: lvl(c) === 1 ? [8, 15] : [10, 15], len: len(str(c), 5) }),
        (h, S, c) => `${pretty(c)}: inkliv i balanseringsläget, ${lvl(c) === 1 ? "8–15" : "10–15"} hp och femkortsfärg.`, (c) => isSuit(c) && str(c) !== X && lvl(c) <= 2),
      K("MH-BAL-PASS", "Pass", () => true, { pts: [0, 11] }, "Pass."),
    ];
  }
  /* Efter balanseringen räknar båda som om den balanserande handen vore starkare: han "lånar" poäng och partnern drar av lika många.
     Då gäller de vanliga svaren och återbuden. */
  function borrowed(node, oc, first, me) {
    const isJump = (o, c) => lvl(c) > (rankOf(1, str(c)) > rankOf(1, str(o)) ? 1 : 2);
    const d = first.call === "1NT" || first.call === "Double" ? 3 : isSuit(first.call) && !isJump(oc, first.call) ? 2 : 0;
    if (!d || !node) return node;
    const mine = first.seat === me, off = mine ? d : -d;
    const adj = (h) => Object.assign(Object.create(h), { hp: Math.max(h.hp + off, 0), stp: (t, p) => Math.max(h.stp(t, p) + off, 0) });
    const move = (sh) => (sh && sh.pts ? { ...sh, pts: sh.pts.map((v, i) => (i === 0 && v === 0 ? 0 : i === 1 && v >= 37 ? 37 : Math.max(0, Math.min(37, v - off)))) } : sh);
    return node.map((k) => ({
      ...k,
      call: typeof k.call === "function" ? (h, S) => k.call(adj(h), S) : k.call,
      when: (h, S) => k.when(adj(h), S),
      shows: typeof k.shows === "function" ? (c, S) => move(k.shows(c, S)) : move(k.shows),
      text: (h, S, c) => (typeof k.text === "function" ? k.text(adj(h), S, c) : k.text) + ` (Efter balanseringen ${mine ? "läggs" : "dras"} ${d} hp ${mine ? "till" : "av"}.)`,
    }));
  }
  function mothandNode(S) {
    const tl = S.tl;
    if (!isBalancing(tl)) return mothandBase(S);
    if (tl.length === 3) return mhBalance(tl[0].call);
    return tl[3].call === "Pass" ? mothandBase(S) : borrowed(mothandBase(S), tl[0].call, tl[3], S.me);
  }

  /* =====================================================================
     LANDY – försvar mot motståndarnas 1NT-öppning (beslut 2026-12-19, Jonas)
       2♣        båda högfärgerna, minst 5–4, 10–16 hp, konstgjort (alert); partnern bjuder sin bästa högfärg (pass eller korrigera)
       2♦/2♥/2♠  naturligt: sexkortsfärg med bra färg, 10–16 hp (klöver finns inte – med sexkorts klöver passar vi)
       Dubbelt   straff, 17+ hp
       2NT används inte. Samma regler i balanseringsläget (pass–pass efter 1NT).
     ===================================================================== */
  const landyDirect = () => [
    K("MH-L-DBL", "Double", (h) => h.hp >= 17, { pts: [17, 37], penalty: true }, "Dubbelt: ni tror att motståndarna går bet. Handen är mycket stark (17 hp eller mer)."),
    K("MH-L-2C", "2C", (h) => h.hp >= 10 && h.hp <= 16 && h.len[2] >= 4 && h.len[3] >= 4 && Math.max(h.len[2], h.len[3]) >= 5 && h.top3(2) + h.top3(3) >= 2,
      { pts: [10, 16], len: { 2: [4, 13], 3: [4, 13] }, art: true, force: "R" }, "2♣ betyder här inte klöver. Det visar hjärter och spader: minst fem kort i den ena och fyra i den andra. Partnern väljer högfärg."),
    ...[3, 2, 1].map((y) => K("MH-L-2" + "CDHS"[y], bid(2, y), (h, S) => h.hp >= 10 && h.hp <= 16 && h.len[y] >= 6 && B.goodSuit(h, y, S),
      { pts: [10, 16], len: len(y, 6) }, `${pretty(bid(2, y))}: egen lång färg – sex kort eller fler – och en hyfsad hand (10–16 hp).`)),
    K("MH-L-PASS", "Pass", () => true, {}, "Pass."),
  ];
  /** Partnerns svar på Landy eller på ett naturligt inkliv. k = platsen i budlistan där partnern bjöd, bid = partnerns bud. */
  function landyAdvancer(bidc) {
    if (bidc === "Double") return [K("MH-L-X-PASS", "Pass", () => true, {}, "Pass: partnern har dubblat och tror att motståndarna går bet.")];
    if (bidc === "2C") {
      const maj = (h) => (h.len[2] >= h.len[3] ? 2 : 3); // lika långa: hjärter – öppnaren korrigerar med femkorts spader
      const fit = (h) => { const m = maj(h); return h.len[m] >= 4 ? m : null; };
      return [
        K("MH-L-A-UTG", (h) => { const m = fit(h); return m != null && h.hp >= 13 ? bid(4, m) : null; }, () => true, (c) => ({ pts: [13, 37], len: len(str(c), 4), signoff: true }),
          (h, S, c) => `${pretty(c)}: utgång – minst fyra kort i högfärgen och en stark hand.`, (c) => /^4[HS]$/.test(c)),
        K("MH-L-A-INVIT", (h) => { const m = fit(h); return m != null && h.hp >= 10 && h.hp <= 12 ? bid(3, m) : null; }, () => true, (c) => ({ pts: [10, 12], len: len(str(c), 4), invite: true }),
          (h, S, c) => `${pretty(c)}: minst fyra kort i högfärgen och en ganska bra hand – frågar om partnern har extra.`, (c) => /^3[HS]$/.test(c)),
        K("MH-L-A-VAL", (h) => bid(2, maj(h)), () => true, () => ({}), (h, S, c) => `${pretty(c)}: välj högfärg – det är den högfärg jag har flest kort i (lika långa: hjärter). Partnern passar eller byter till sin längre.`, (c) => c === "2H" || c === "2S"),
      ];
    }
    const y = str(bidc);
    if (y < 2) return [K("MH-L-A-PASS", "Pass", () => true, {}, "Pass.")];
    return [
      K("MH-L-A-UTG", (h) => (h.len[y] >= 3 && h.hp >= 13 ? bid(4, y) : null), () => true, (c) => ({ pts: [13, 37], len: len(y, 3), signoff: true }), (h, S, c) => `${pretty(c)}: utgång – jag har stöd (minst tre kort) och en stark hand.`, (c) => c === bid(4, y)),
      K("MH-L-A-INVIT", (h) => (h.len[y] >= 3 && h.hp >= 10 && h.hp <= 12 ? bid(3, y) : null), () => true, (c) => ({ pts: [10, 12], len: len(y, 3), invite: true }), (h, S, c) => `${pretty(c)}: jag har stöd (minst tre kort) och en ganska bra hand – frågar om partnern har extra.`, (c) => c === bid(3, y)),
      K("MH-L-A-PASS", "Pass", () => true, {}, "Pass."),
    ];
  }
  /** Landy-budarens andra bud efter partnerns svar (motståndarna har passat). */
  function landyRebid(ours, resp) {
    const m = isSuit(resp) ? str(resp) : null;
    if (ours === "2C" && (resp === "2H" || resp === "2S")) {
      return resp === "2H" ? [
        K("MH-L-R-KORR", "2S", (h) => h.len[3] > h.len[2], { len: len(3, 5) }, "2♠: jag byter – jag har fem spader och bara fyra hjärter."),
        K("MH-L-R-PASS", "Pass", () => true, {}, "Pass: partnerns hjärter passar mig bra."),
      ] : [K("MH-L-R-PASS", "Pass", () => true, {}, "Pass: partnerns spader passar mig bra.")];
    }
    if (m != null && m >= 2 && lvl(resp) === 3 && (ours === "2C" || (isSuit(ours) && str(ours) === m)))
      return [K("MH-L-R-UTG", (h) => (h.hp >= 13 ? bid(4, m) : null), () => true, (c) => ({ pts: [13, 16], len: len(m, 4), signoff: true }), (h, S, c) => `${pretty(c)}: utgång – partnern frågade om jag har extra, och det har jag.`, (c) => c === bid(4, m)),
        K("MH-L-R-PASS", "Pass", () => true, {}, "Pass: jag har ingen extra styrka, så svaret är nej.")];
    return [K("MH-L-R-PASS", "Pass", () => true, {}, "Pass.")];
  }
  /** Läget efter motståndarnas 1NT. Returnerar null för lägen som Landy inte täcker (då gäller MÅLVAL). */
  function landyNode(S) {
    const tl = S.tl, n = tl.length;
    const k = tl.findIndex((x, i) => i > 0 && x.call !== "Pass");
    if (k < 0) return n === 1 || n === 3 ? landyDirect() : null;
    if (!tl[k].we) return null;
    if (tl[k].seat !== S.me && n === k + 2 && tl[n - 1].call === "Pass") return landyAdvancer(tl[k].call);
    if (tl[k].seat === S.me && n === k + 4 && tl[k + 1].call === "Pass" && tl[k + 2].we && tl[k + 2].seat !== S.me && tl[n - 1].call === "Pass") return landyRebid(tl[k].call, tl[k + 2].call);
    return null;
  }

  function mothandBase(S) {
    const tl = S.tl, n = tl.length, oc = tl[0].call;
    if (oc === "1NT") return landyNode(S);
    if (n === 1) return mhDirect(oc);
    if (n === 3 && tl[1].call === "Pass" && tl[2].call === "Pass") return mhDirect(oc); // svag tvåa och högre: samma krav som direkt
    if (n === 3 && tl[1].call === "Pass" && isBid(tl[2].call) && isSuit(oc) && lvl(oc) === 1 && lvl(tl[2].call) <= 2) return mhAfterResp(oc, tl[2].call);
    const ours = tl.filter((x) => x.we && x.call !== "Pass"), theirsActs = tl.filter((x) => !x.we && x.call !== "Pass");
    // Efter vårt 1NT-inkliv gäller samma system som efter 1NT-öppning (NS), så länge motståndarna inte bjuder igen
    if (ours.length >= 2 && ours[0].call === "1NT" && theirsActs.length === 1) {
      const node = B.ostordNode({ ...S, our: ours.map((x) => x.call) });
      if (node) return node;
    }
    if (ours.length === 1 && theirsActs.length === 1 && ours[0].seat !== S.me && tl[n - 1].call === "Pass" && tl[n - 2] === ours[0] && isSuit(oc) && lvl(oc) === 1)
      return mhAdv(oc, ours[0].call);
    // Partnern har klivit in och öppnarens partner bjuder ny färg: samma svar, så länge buden är lagliga (FunBridge K10-G12, överbud med stöd)
    if (ours.length === 1 && theirsActs.length === 2 && ours[0].seat !== S.me && tl[n - 2] === ours[0] && isSuit(tl[n - 1].call) && isSuit(ours[0].call) && isSuit(oc) && lvl(oc) === 1) {
      const node = mhAdv(oc, ours[0].call);
      if (node) {
        const Y = str(ours[0].call);
        // Lågfärgsinkliv och motståndarna höjer: med fyrkortsstöd och 13+ stödpoäng hoppar vi direkt till fem (FunBridge K12-G16)
        const five = K("MH-A-5LAG", (h, S) => (Y < 2 && S.ok(bid(5, Y)) ? bid(5, Y) : null), (h) => h.len[Y] >= 4 && h.stp(Y, 5) >= 13, { pts: [10, 37], len: len(Y, 4), signoff: true },
          (h, S, c) => `${pretty(c)}: stöd och fördelning – utgång i partnerns lågfärg.`, (c) => Y < 2 && c === bid(5, Y));
        return [five, ...node.filter((k) => /OVERBUD$|HOJ1|PASS/.test(k.id))];
      }
    }
    // Även när öppnarens partner har bjudit en färg, men bara efter partnerns överbud i öppningsfärgen (FunBridge K10-G12)
    const extra = theirsActs.length === 2 ? theirsActs[1].call : null;
    if (ours.length === 2 && ours[0].seat === S.me && isSuit(ours[0].call) && (theirsActs.length === 1 || (isSuit(extra) && isSuit(ours[1].call) && str(ours[1].call) === str(oc))) && tl[n - 1].call === "Pass" && tl[n - 2] === ours[1] && isSuit(oc) && lvl(oc) === 1) {
      const node = mhOvercallerRebid(oc, ours[0].call, ours[1].call);
      if (node) return node;
    }
    if (ours.length === 2 && ours[0].call === "Double" && ours[0].seat === S.me && isSuit(ours[1].call) && theirsActs.length === 1 && tl[n - 1].call === "Pass" && tl[n - 2] === ours[1] && isSuit(oc) && lvl(oc) <= 3 && oc !== "2C")
      return mhDoublerRebid(oc, ours[1].call, S);
    // Högerhand bjuder efter partnerns svar: dubblaren visar ändå stark hand med egen färg eller stöd (FunBridge K12-G3)
    if (ours.length === 2 && ours[0].call === "Double" && ours[0].seat === S.me && isSuit(ours[1].call) && theirsActs.length === 2 && isSuit(tl[n - 1].call) && tl[n - 2] === ours[1] && isSuit(oc) && lvl(oc) === 1)
      return mhDoublerRebid(oc, ours[1].call, S, str(tl[n - 1].call)).filter((k) => k.id !== "MH-UDR-NT");
    // Lucka (luckletaren 2026-12-11), kompletterad logik: dubblaren när motståndarna höjt och partnern passat – stark hand bjuder egen femkortsfärg eller dubblar igen
    if (ours.length === 1 && ours[0].call === "Double" && ours[0].seat === S.me && theirsActs.length === 2 && isSuit(oc) && n === 5 && isSuit(tl[2].call) && str(tl[2].call) === str(oc) && tl[3].call === "Pass" && tl[4].call === "Pass") {
      const X = str(oc);
      return [
        K("MH-UDR-KOMPL-FARG", (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X && h.len[s] >= 5 && S.cheapestLevel(s) && S.cheapestLevel(s) <= 3); return c.length ? S.cheapest(pickSuit(h, c)) : null; }, (h) => h.hp >= 17,
          (c) => ({ pts: [17, 37], len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: egen femkortsfärg – stark dubbling.`, (c) => isSuit(c) && str(c) !== X),
        K("MH-UDR-KOMPL-UD", "Double", (h) => h.hp >= 17 && h.len[X] <= 2, { pts: [17, 37], takeout: true }, "Dubbelt igen: stark hand, fortfarande upplysning."),
        K("MH-UDR-KOMPL-PASS", "Pass", () => true, {}, "Pass."),
      ];
    }
    if (ours.length === 1 && ours[0].call === "Double" && theirsActs.length === 1 && ours[0].seat !== S.me && tl[n - 1].call === "Pass" && tl[n - 2] === ours[0] && isSuit(oc) && lvl(oc) >= 2 && oc !== "2C")
      return mhAdvSp(oc);
    // Partnerns upplysningsdubbling och motståndarna bjuder igen: fritt bud med femkortsfärg och 7+ hp (pass visar svag hand; bokjämförelse B8-1, B10-4)
    if (ours.length === 1 && ours[0].call === "Double" && theirsActs.length === 2 && ours[0].seat !== S.me && tl[n - 2] === ours[0] && isBid(tl[n - 1].call) && isSuit(oc)) {
      const opp = theirsActs.filter((x) => isSuit(x.call)).map((x) => str(x.call));
      const pick = (h, S) => { const c = [3, 2, 1, 0].filter((s) => !opp.includes(s) && h.len[s] >= 5 && S.cheapestLevel(s) && S.cheapestLevel(s) <= 3); return c.length ? S.cheapest(c.sort((a, b) => h.len[b] - h.len[a] || b - a)[0]) : null; };
      const pmin = lvl(oc) >= 2 ? 13 : 12;
      const game = (h, S) => { const c = [3, 2].filter((s) => !opp.includes(s) && h.len[s] >= 5 && h.hp + pmin >= 25 && S.ok(bid(4, s))); return c.length ? bid(4, c[0]) : null; };
      return [
        // Utgångsstyrka mittemot dubblingen (13+ hp efter spärr): högfärgsutgång direkt med femkortsfärg (FunBridge K6-G14)
        K("MH-UD-FRI-UTG", game, () => true, (c) => ({ pts: [25 - pmin, 37], len: len(str(c), 5), signoff: true }),
          (h, S, c) => `${pretty(c)}: femkortsfärg och utgångsstyrka mittemot partnerns upplysningsdubbling.`, (c) => /^4[HS]$/.test(c) && !opp.includes(str(c))),
        K("MH-UD-FRI", pick, (h) => h.hp >= 7 && h.hp <= 12, (c) => ({ pts: [7, 12], len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: fritt bud efter partnerns upplysningsdubbling – femkortsfärg och 7–12 hp.`,
          (c) => isSuit(c) && !opp.includes(str(c)) && lvl(c) <= 3),
      ];
    }
    return null;
  }

  /** Konkurrensläge i MÅLVAL: kravpass och straffdubbling (familj G och M). */
  function competitive(h, S) {
    if (!S.theirs) return null;
    const ts = S.last.strain;
    const R = (call, id, why, shows) => ({ call, id, text: `${pretty(call)}: ${why}`, shows: shows || {}, status: "MÅLVAL" });
    const ourGame = S.side.gameReached || S.side.gf;
    if (ourGame && !S.theyOpened) {
      if (S.paForcingPass) {
        if (S.ok("Double")) return R("Double", "STORD-G-KRAVPASS-DBL", "straff – partnern har gjort kravpass och vi vill inte bjuda högre.", { penalty: true });
      } else if (S.ok("Double") && (ts === 4 || h.len[ts] >= 3)) {
        return R("Double", "STORD-G-STRAFF", "straff – motståndarna har bjudit över vår utgång.", { penalty: true });
      } else return R("Pass", "STORD-G-KRAVPASS", "kravpass – partnern måste dubbla eller bjuda.", { forcingPass: true });
    }
    if (S.side.penalty && ts < 4 && h.len[ts] >= 4 && S.ok("Double")) return R("Double", "STORD-M-STRAFF", "straff – vi har visat straffintresse och har fyra kort i deras färg.", { penalty: true });
    return null;
  }


  Object.assign(B, { competitive, mhAdv, mhAdvSp, mhDirect, mothandNode });
})(typeof self !== "undefined" ? self : this);
