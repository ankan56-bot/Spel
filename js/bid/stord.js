/* Budmotorn – STÖRD: vår budgivning efter motståndarnas inkliv eller dubbling (familjerna A–N).
   Del av budmotorn; laddas före js/bid/ostord.js (se README). Delarna delar objektet BidDelar (js/bid/delar.js). */
(function (root) {
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.BidCore;
  const { STRAINS, SYM, NAME, hand, parseCall, bid, rankOf, isBid, pretty, sideOf, nextSeat, partnerOf, auctionInfo, unknown, narrow, legal } = C;
  const B = typeof module !== "undefined" && module.exports ? require("./delar.js") : (root.BidDelar = root.BidDelar || {});
  const { lvl, str, S_, K, pickSuit, len, isSuit, cheapLvl } = B;
  const NT = (...a) => B.NT(...a);
  const ostordNode = (...a) => B.ostordNode(...a);

  /* =====================================================================
     STÖRD – vår sida har öppnat och motståndarna har agerat (Jonas STÖRD v1.4, hans val)
     Modulen tar över permanent. Allt som visats före störningen följer med.
     ===================================================================== */

  /** Familj A: naturligt färginkliv efter 1 i färg. Y = inklivsfärg, L = inklivsnivå. */
  function stA(X, Y, L) {
    const U = [2, 3].filter((m) => m !== X && m !== Y);
    const negMin = L === 1 ? 6 : L === 2 ? 8 : 11;
    const major = X >= 2;
    const stpX = (h) => h.stp(X, 4);
    const natLen = (s, lv) => (s >= 2 && U.includes(s) && U.length === 1 ? 5 : lv >= 2 && s >= 2 ? 5 : 4);
    const natOK = (h, S, s) => {
      const lv = cheapLvl(S, s);
      if (!lv || lv > 3 || s === X || s === Y) return false;
      if (h.len[s] < natLen(s, lv)) return false;
      if (lv === 1) return h.hp >= 6;
      if (lv === 2) return (h.hp >= 10 && h.len[s] >= 6) || h.hp >= 11;
      return h.hp >= 11;
    };
    const negOK = (h, S) => {
      if (h.hp < negMin) return false;
      if (U.length === 1) return h.len[U[0]] === 4 || (h.len[U[0]] >= 5 && !natOK(h, S, U[0]));
      // STÖRD 14.2: exakt fyra kort i högfärgen ger DUBBELT, minst fem kort ger naturligt färgbud
      if (U.length === 2) return ![2, 3].some((m) => h.len[m] >= 5 && natOK(h, S, m)) && [2, 3].some((m) => h.len[m] >= 4);
      // 1♥-(1♠): naturligt 2♣/2♦ med tvånivåstyrka och femkortsfärg går före dubbelt (STÖRD 14.2)
      if (L === 1) return h.hp >= 8 && [0, 1].some((m) => m !== X && h.len[m] >= 4) && ![0, 1].some((m) => h.len[m] >= 5 && natOK(h, S, m));
      return L === 2 && h.hp >= 8;
    };
    const negShows = () => {
      const l = { pts: [negMin, 37], neg: true };
      if (U.length === 1) l.len = len(U[0], 4);
      return l;
    };
    const negText = U.length === 1 ? `negativ dubbling – fyra ${NAME[U[0]]}, ${negMin}+ hp.` : U.length === 2 ? `negativ dubbling – fyrkortshögfärg, ${negMin}+ hp.` : `negativ dubbling – ${negMin}+ hp${L === 1 ? " och fyrkortslågfärg" : ""}.`;
    const pickNat = (h, S) => { const c = [0, 1, 2, 3].filter((s) => natOK(h, S, s)); return c.length ? S.cheapest(pickSuit(h, c)) : null; };
    return [
      K("STORD-A-STENBERG", "2NT", (h) => major && h.len[X] >= 4 && stpX(h) >= 13, { pts: [13, 37], len: len(X, 4), gf: true },
        `2NT Stenberg: fyrkortsstöd i ${NAME[X]} och 13+ stödpoäng, utgångskrav (även efter inkliv).`),
      K("STORD-A-DUBBELHOJ", bid(3, X), (h) => major && h.len[X] >= 4 && stpX(h) >= 10 && stpX(h) <= 12, { pts: [10, 12], len: len(X, 4), invite: true },
        `3${S_(X)}: fyrkortsstöd och 10–12 stödpoäng (invit).`),
      K("STORD-A-ENKELHOJ", (h, S) => (cheapLvl(S, X) <= 2 ? S.cheapest(X) : null), (h) => major && h.len[X] >= 4 && stpX(h) >= 6 && stpX(h) <= 9,
        { pts: [6, 9], len: len(X, 4) }, `2${S_(X)}: fyrkortsstöd och 6–9 stödpoäng.`, (c) => c === bid(2, X)),
      K("STORD-A-NEGDBL", "Double", (h, S) => negOK(h, S), negShows, negText),
      K("STORD-A-NY", pickNat, (h, S) => !!pickNat(h, S), (c, S) => {
        const lv = lvl(c), s = str(c);
        return { pts: lv === 1 ? [6, 37] : lv === 2 ? [10, 37] : [11, 37], len: len(s, natLen(s, lv)), force: "R", gf: lv === 3 };
      }, (h, S, c) => `${pretty(c)}: naturligt, ${lvl(c) === 1 ? "6+ hp" : lvl(c) === 2 ? "11+ hp (10+ med sexkortsfärg)" : "11+ hp – utgångskrav"} – rondkrav.`,
        (c) => isSuit(c) && str(c) !== X && str(c) !== Y && lvl(c) <= 3),
      K("STORD-A-1NT", "1NT", (h) => h.hp >= 6 && h.hp <= 10 && h.stopper(Y) && h.len.every((l) => l >= 2), { pts: [6, 10], stop: Y },
        `1NT: 6–10 hp med håll i ${NAME[Y]}.`),
      K("STORD-A-2NT", "2NT", (h) => !major && h.hp >= 11 && h.hp <= 12 && h.stopper(Y) && h.balanced, { pts: [11, 12], stop: Y, invite: true },
        `2NT: 11–12 hp, balanserad med håll i ${NAME[Y]} (invit).`),
      K("STORD-A-OVERBUD", (h, S) => S.cheapest(Y), (h) => !major && h.len[X] >= 4 && stpX(h) >= 13, { pts: [13, 37], len: len(X, 4), gf: true },
        (h, S, c) => `${pretty(c)}: överbud – kravstöd i ${NAME[X]}, 13+ stödpoäng.`, (c) => isSuit(c) && str(c) === Y),
      K("STORD-A-HOJ3-LAG", bid(3, X), (h) => !major && h.len[X] >= 4 && stpX(h) >= 10 && stpX(h) <= 12, { pts: [10, 12], len: len(X, 4), invite: true },
        `3${S_(X)}: fyrkortsstöd och 10–12 stödpoäng (invit).`),
      K("STORD-A-HOJ2-LAG", (h, S) => (cheapLvl(S, X) <= 2 ? S.cheapest(X) : null), (h) => !major && h.len[X] >= 4 && stpX(h) >= 6 && stpX(h) <= 9,
        { pts: [6, 9], len: len(X, 4) }, `2${S_(X)}: fyrkortsstöd och 6–9 stödpoäng.`, (c) => c === bid(2, X)),
      K("STORD-A-3NT-KOMPL", "3NT", (h) => h.hp >= 13 && h.balanced && h.stopper(Y), { pts: [13, 37], stop: Y, signoff: true },
        `3NT: 13+ hp, balanserad med håll i ${NAME[Y]} (kompletterad logik).`),
      K("STORD-A-OVERBUD-KOMPL", (h, S) => S.cheapest(Y), (h) => h.hp >= 13, { pts: [13, 37], gf: true },
        (h, S, c) => `${pretty(c)}: överbud – utgångskrav utan naturligt bud (kompletterad logik).`, () => false),
      K("STORD-A-PASS", "Pass", () => true, { pts: [0, 12] }, "Pass: inget obligatoriskt bud – passets betydelse följer av vad som inte bjöds."),
    ];
  }

  /** Öppnaren efter negativ dubbling: 1X–(Y)–D–(?) */
  function stOH_NEG(X, Y, L, interfAgain) {
    const U = [2, 3].filter((m) => m !== X && m !== Y);
    const supSuit = (h) => { const c = U.filter((m) => h.len[m] >= 4); return c.length ? pickSuit(h, c) : null; };
    const st = (h) => { const m = supSuit(h); return m == null ? 0 : h.stp(m, 4); };
    const jump = (S, s, k) => { const l = cheapLvl(S, s); return l && l + k <= 7 ? bid(l + k, s) : null; };
    const ntStop = (h) => h.stopper(Y);
    return [
      K("STORD-NEG-PASS", "Pass", (h) => interfAgain && h.hp <= 14, { pts: [12, 14] }, "Pass: minimum, och motståndarna har bjudit igen – partnern får en ny chans."),
      K("STORD-NEG-STOD-UTG", (h) => bid(4, supSuit(h)), (h) => supSuit(h) != null && st(h) >= 19, (c) => ({ pts: [19, 21], len: len(str(c), 4) }),
        (h, S, c) => `${pretty(c)}: fyrkortsstöd till den visade högfärgen och 19+ stödpoäng.`, (c) => c === "4H" || c === "4S"),
      K("STORD-NEG-STOD-HOPP", (h, S) => jump(S, supSuit(h), 1), (h) => supSuit(h) != null && st(h) >= 16, (c) => ({ pts: [16, 18], invite: true, len: len(str(c), 4) }),
        (h, S, c) => `${pretty(c)}: fyrkortsstöd och 16–18 stödpoäng (hopp, invit).`, (c, S) => isSuit(c) && U.includes(str(c)) && lvl(c) === cheapLvl(S, str(c)) + 1),
      K("STORD-NEG-STOD", (h, S) => S.cheapest(supSuit(h)), (h) => supSuit(h) != null, (c) => ({ pts: [12, 15], len: len(str(c), 4) }),
        (h, S, c) => `${pretty(c)}: fyrkortsstöd till högfärgen som dubblingen visade, 12–15 stödpoäng.`, (c) => isSuit(c) && U.includes(str(c))),
      K("STORD-NEG-OMBUD6", (h, S) => (h.hp >= 16 ? jump(S, X, 1) : S.cheapest(X)), (h) => h.len[X] >= 6, (c) => ({ len: len(X, 6) }),
        (h, S, c) => `${pretty(c)}: sexkortsfärg.`, (c) => isSuit(c) && str(c) === X),
      K("STORD-NEG-NT", (h, S) => (h.hp >= 18 ? jump(S, 4, 1) : S.cheapest(4)), (h) => h.balanced && ntStop(h) && (h.hp <= 14 || h.hp >= 18),
        (c) => ({ pts: lvl(c) >= 2 && c !== "2NT" ? [18, 19] : c === "1NT" ? [12, 14] : [12, 19], stop: Y, bal: true }),
        (h, S, c) => `${pretty(c)}: balanserad hand med håll i ${NAME[Y]}.`, (c) => /NT$/.test(c) && lvl(c) <= 3),
      K("STORD-NEG-NYFARG", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s !== X && s !== Y && !U.includes(s) && h.len[s] >= 4 && cheapLvl(S, s) <= 3); return c.length ? S.cheapest(pickSuit(h, c)) : null; },
        () => true, (c) => ({ len: len(str(c), 4) }), (h, S, c) => `${pretty(c)}: ny färg, minst 5–4.`, (c) => isSuit(c) && str(c) !== X && str(c) !== Y && !U.includes(str(c))),
      K("STORD-NEG-OMBUD5-KOMPL", (h, S) => S.cheapest(X), (h, S) => cheapLvl(S, X) <= 3, { len: len(X, 5) }, (h, S, c) => `${pretty(c)}: öppningsfärgen igen (kompletterad logik).`, () => false),
      K("STORD-NEG-NT-KOMPL", (h, S) => S.cheapest(4), (h, S) => cheapLvl(S, 4) <= 3, {}, (h, S, c) => `${pretty(c)}: billigaste sang (kompletterad logik).`, () => false),
    ];
  }

  /** Familj B: 1X–(D)–? */
  function stB(X) {
    return [
      K("STORD-B-RD", "Redouble", (h) => h.hp >= 10, { pts: [10, 37], penalty: true }, "Redubbelt: 10+ hp och intresse för straff."),
      K("STORD-B-HOJ", bid(2, X), (h) => h.len[X] >= 4 && h.stp(X, 4) >= 6, { pts: [6, 9], len: len(X, 4) }, `2${S_(X)}: fyrkortsstöd, 6–9 stödpoäng.`),
      K("STORD-B-NY1", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s > X && h.len[s] >= 4); return c.length ? bid(1, pickSuit(h, c)) : null; }, (h) => h.hp >= 6,
        (c) => ({ pts: [6, 9], len: len(str(c), 4) }), (h, S, c) => `${pretty(c)}: naturligt, 6–9 hp (inte krav).`, (c) => lvl(c) === 1 && isSuit(c)),
      K("STORD-B-1NT", "1NT", (h) => h.hp >= 6 && h.balanced, { pts: [6, 9], bal: true }, "1NT: 6–9 hp och balanserad hand."),
      K("STORD-B-NY2", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s < X && h.len[s] >= 6); return c.length ? bid(2, pickSuit(h, c)) : null; }, (h) => h.hp >= 5,
        (c) => ({ pts: [5, 9], len: len(str(c), 6) }), (h, S, c) => `${pretty(c)}: sexkortsfärg, svag hand (inte krav).`, (c) => lvl(c) === 2 && isSuit(c) && str(c) < X),
      K("STORD-B-PASS", "Pass", () => true, { pts: [0, 9] }, "Pass: inget bud passar handen."),
    ];
  }
  /** Öppnaren efter 1X–(D)–RD–(?) */
  function stB_OH(X, run) {
    return [
      K("STORD-B-STRAFF", "Double", (h) => run != null && h.len[run] >= 4, { penalty: true }, "Dubbelt: straff – fyra kort i motståndarnas flyktfärg."),
      K("STORD-B-OH-PASS", "Pass", () => true, {}, run == null ? "Pass: spelar redubblat." : "Pass: överlåter till partnern, som har visat 10+ hp."),
    ];
  }

  /** Familj C: 1X–(1NT)–? */
  function stC(X) {
    return [
      K("STORD-C-STRAFF", "Double", (h) => h.hp >= 10, { pts: [10, 37], penalty: true }, "Dubbelt: straff, 10+ hp."),
      K("STORD-C-HOJ", bid(2, X), (h) => h.len[X] >= 4 && h.stp(X, 4) >= 6, { pts: [6, 10], len: len(X, 4) }, `2${S_(X)}: fyrkortsstöd, 6–10 stödpoäng.`),
      K("STORD-C-NY", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s !== X && h.len[s] >= 6); return c.length ? S.cheapest(pickSuit(h, c)) : null; }, (h) => h.hp >= 5,
        (c) => ({ pts: [5, 9], len: len(str(c), 6) }), (h, S, c) => `${pretty(c)}: sexkortsfärg, svag hand.`, (c) => isSuit(c) && lvl(c) === 2),
      K("STORD-C-PASS", "Pass", () => true, { pts: [0, 9] }, "Pass."),
    ];
  }

  /** Familj D: 2♣–(Y)–? (med Herbert-strukturens gränser: positivt = 6+ hp) */
  function stD(Y) {
    return [
      K("STORD-D-PASS", "Pass", (h) => h.hp <= 5, { pts: [0, 5] }, "Pass: 0–5 hp."),
      K("STORD-D-FARG", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s !== Y && h.len[s] >= 5 && cheapLvl(S, s) <= 3); return c.length ? S.cheapest(pickSuit(h, c)) : null; },
        () => true, (c) => ({ pts: [6, 37], len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: positivt, 6+ hp och femkortsfärg.`, (c) => isSuit(c) && lvl(c) <= 3),
      K("STORD-D-NT", (h, S) => S.cheapest(4), (h, S) => Y == null || (h.balanced && h.stopper(Y)), { pts: [6, 37], stop: Y },
        (h, S, c) => `${pretty(c)}: positivt, balanserad med håll.`, (c) => /NT$/.test(c) && lvl(c) <= 3),
      K("STORD-D-POSDBL", "Double", () => true, { pts: [6, 37], positive: true }, "Dubbelt: positivt svar (6+ hp) utan femkortsfärg eller håll – inte straff."),
    ];
  }

  /** Familj E: störning efter svag tvåa eller spärr. */
  function stE(X, openLvl, Y) {
    const st = (h) => h.stp(X, openLvl === 2 ? 6 : 7);
    return [
      K("STORD-E-STRAFF", "Double", (h) => Y != null && h.len[Y] >= 4 && h.hp >= 10, { penalty: true, pts: [10, 37] }, "Dubbelt: straff."),
      K("STORD-E-UTGANG", (h, S) => (S.ok(bid(4, X)) ? bid(4, X) : null), (h) => X >= 2 && h.len[X] >= 2 && st(h) >= (openLvl === 2 ? 17 : 15), { signoff: true },
        `4${S_(X)}: stöd och utgångsstyrka.`, (c) => c === bid(4, X)),
      K("STORD-E-3NT", "3NT", (h) => h.hp >= 17 && h.len[X] >= 2 && [0, 1, 2, 3].filter((s) => s !== X).every((s) => h.stopper(s)), { signoff: true, stop: Y }, "3NT: 17+ hp och håll."),
      K("STORD-E-NY", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s !== X && s !== Y && h.len[s] >= 6 && cheapLvl(S, s) <= 3); return c.length ? S.cheapest(pickSuit(h, c)) : null; },
        (h) => h.hp >= 15, (c) => ({ pts: [15, 37], len: len(str(c), 6), force: "R" }), (h, S, c) => `${pretty(c)}: sexkortsfärg och 15+ hp – rondkrav.`,
        (c) => isSuit(c) && str(c) !== X && lvl(c) <= 3),
      K("STORD-E-PASS", "Pass", () => true, {}, "Pass."),
    ];
  }

  /** Familj H: störning efter vår 1NT/2NT (naturligt enligt NS). */
  function stH(b, lo, hi, Y, act) {
    if (act === "Double") return [
      K("STORD-H-RD", "Redouble", (h) => h.hp >= 8, { pts: [8, 37], penalty: true }, "Redubbelt: minst 8 hp."),
      K("STORD-H-FLYKT", (h, S) => { const c = [0, 1, 2, 3].filter((s) => h.len[s] >= 5); return c.length ? S.cheapest(pickSuit(h, c)) : null; }, () => true,
        (c) => ({ pts: [0, 7], len: len(str(c), 5), signoff: true }), (h, S, c) => `${pretty(c)}: 0–7 hp och femkortsfärg – passbart.`, (c) => isSuit(c) && lvl(c) === b + 1),
      K("STORD-H-PASS-D", "Pass", () => true, { pts: [0, 7] }, "Pass: 0–7 hp utan femkortsfärg."),
    ];
    return [
      K("STORD-H-4M", (h) => bid(4, h.len[3] >= 6 ? 3 : 2), (h) => Math.max(h.len[2], h.len[3]) >= 6 && h.hp + lo >= 25, { signoff: true },
        (h, S, c) => `${pretty(c)}: sexkortshögfärg och utgångsstyrka.`, (c) => c === "4H" || c === "4S"),
      K("STORD-H-3NT", "3NT", (h) => h.hp + lo >= 25 && h.stopper(Y), { signoff: true, stop: Y }, `3NT: utgångsstyrka och håll i ${NAME[Y]}.`),
      K("STORD-H-NY3", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s !== Y && h.len[s] >= 5 && cheapLvl(S, s) === 3); return c.length ? S.cheapest(pickSuit(h, c)) : null; },
        (h) => h.hp + lo >= 25, (c) => ({ len: len(str(c), 5), gf: true }), (h, S, c) => `${pretty(c)}: femkortsfärg – utgångskrav.`, (c) => isSuit(c) && lvl(c) === 3),
      K("STORD-H-UD", "Double", (h) => h.hp + hi >= 25 && h.len[Y] <= 3 && [0, 1, 2, 3].filter((s) => s !== Y).every((s) => h.len[s] >= 3 || (s < 2 && h.len[s] >= 2)),
        { pts: [25 - hi, 37], len: len(Y, 0, 3), takeout: true }, "Dubbelt: upplysning – minst invit och stöd i objudna färger (NS)."),
      K("STORD-H-NY2", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s !== Y && h.len[s] >= 5 && cheapLvl(S, s) === 2); return c.length ? S.cheapest(pickSuit(h, c)) : null; },
        (h) => b === 1 && h.hp + hi >= 25, (c) => ({ len: len(str(c), 5), invite: true }), (h, S, c) => `${pretty(c)}: naturligt med femkortsfärg och invit (NS).`, (c) => isSuit(c) && lvl(c) === 2),
      K("STORD-H-PASS", "Pass", () => true, {}, "Pass."),
    ];
  }

  /** Familj F: öppnarens återbud när motståndarna kliver in efter vårt svar – samma ostörda logik, men pass blir tillåtet. */
  function stF(base, respCall) {
    const rs = isSuit(respCall) ? str(respCall) : null;
    const pass = K("STORD-F-PASS", "Pass", (h) => h.hp <= 14 && (rs == null || h.len[rs] < 4) && h.len.every((l) => l < 6),
      {}, "Pass: motståndarna har bjudit, så partnern får en ny chans – minimum utan något extra att visa.");
    return base ? [pass, ...base] : [pass];
  }

  function stordNode(S) {
    const tl = S.tl, n = tl.length, o0 = tl[0].call;
    const X = isSuit(o0) ? str(o0) : null;
    if (n === 2 && !tl[1].we) {
      const act = tl[1].call, Y = isSuit(act) ? str(act) : null;
      if (/^1[CDHS]$/.test(o0)) {
        if (Y != null) return stA(X, Y, lvl(act));
        if (act === "Double") return stB(X);
        if (act === "1NT") return stC(X);
        return null;
      }
      if (o0 === "1NT") return stH(1, 15, 17, Y, act);
      if (o0 === "2NT") return stH(2, 20, 21, Y, act);
      if (o0 === "2C") return stD(Y);
      if (/^[234][DHS]$/.test(o0) || /^[34]C$/.test(o0)) return stE(X, lvl(o0), Y);
      return null;
    }
    if (n === 4 && /^1[CDHS]$/.test(o0)) {
      const act = tl[1].call, resp = tl[2].call, act2 = tl[3].call;
      const Y = isSuit(act) ? str(act) : null;
      if (act !== "Pass" && resp === "Double" && Y != null) return stOH_NEG(X, Y, lvl(act), act2 !== "Pass");
      if (act === "Double" && resp === "Redouble") return stB_OH(X, isSuit(act2) ? str(act2) : null);
      if (resp === "Pass" || resp === "Double" || resp === "Redouble") return null;
      if (X < 2 && resp === "2NT" && act !== "Pass") return null; // naturligt 2NT efter inkliv – MÅLVAL
      const base = ostordNode({ ...S, our: [o0, resp] });
      if (act === "Pass" && act2 !== "Pass") return stF(base, resp);
      return base;
    }
    return null;
  }


  Object.assign(B, { stA, stB, stB_OH, stC, stD, stE, stF, stH, stOH_NEG, stordNode });
})(typeof self !== "undefined" ? self : this);
