/* Budmotorn – OSTÖRD: öppningar, svar, återbud, sangsystemet (Stayman, överföringar), 2♣/Herbert och svaga tvåor.
   Del av budmotorn; laddas före js/bid/ostord.js (se README). Delarna delar objektet BidDelar (js/bid/delar.js). */
(function (root) {
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.BidCore;
  const { STRAINS, SYM, NAME, hand, parseCall, bid, rankOf, isBid, pretty, sideOf, nextSeat, partnerOf, auctionInfo, unknown, narrow, legal } = C;
  const B = typeof module !== "undefined" && module.exports ? require("./delar.js") : (root.BidDelar = root.BidDelar || {});
  const { lvl, str, S_, K, pickSuit, controls, len, openSuit } = B;

  const OPEN = [
    K("O-1NT", "1NT", (h) => h.balanced && h.hp >= 15 && h.hp <= 17, { pts: [15, 17], bal: true }, "1NT: 15–17 hp och balanserad hand (har alltid företräde, även med femkortshögfärg)."),
    K("O-2NT", "2NT", (h) => h.balanced && h.hp >= 20 && h.hp <= 21, { pts: [20, 21], bal: true }, "2NT: 20–21 hp och balanserad hand."),
    // Undantag (beslut 2026-12-07): obalanserad hand med 19 hp och minst nio säkra stick öppnar också 2♣ (bokens AKQT973 3 AKQ4 8)
    K("O-2C", "2C", (h) => (h.balanced && h.hp >= 22) || (!h.balanced && h.hp >= 20) || (!h.balanced && h.hp === 19 && B.sureTricks(h) >= 9), { pts: [19, 37], gf: true, force: "R" },
      (h) => (h.balanced ? "2♣: 22+ hp och balanserad hand." : h.hp >= 20 ? "2♣: 20+ hp med obalanserad hand – utgångskrav." : "2♣: 19 hp men nio säkra stick på egen hand – utgångskrav.")),
    K("O-4", (h, S) => { const s = [3, 2, 1, 0].find((s) => (h.len[s] >= 8 || (h.len[s] === 7 && h.len.some((l, t) => t !== s && l >= 4))) && B.goodSuit(h, s, S)); return s == null ? null : bid(4, s); },
      (h) => h.hp >= 6 && h.hp <= 10, (c) => ({ pts: [6, 10], len: len(str(c), 7) }),
      (h, S, c) => `${pretty(c)}: spärr, 6–10 hp med bra åttakortsfärg eller 7–4.`, (c) => /^4[CDHS]$/.test(c)),
    K("O-3", (h, S) => { const s = [3, 2, 1, 0].find((s) => h.len[s] === 7 && B.goodSuit(h, s, S)); return s == null ? null : bid(3, s); },
      (h) => h.hp >= 6 && h.hp <= 10, (c) => ({ pts: [6, 10], len: len(str(c), 7, 7) }),
      (h, S, c) => `${pretty(c)}: spärr, 6–10 hp och bra sjukortsfärg.`, (c) => /^3[CDHS]$/.test(c)),
    K("O-SVAG2", (h, S) => {
      const s = [3, 2, 1].find((s) => h.len[s] === 6 && B.goodSuit(h, s, S) && [2, 3].every((m) => m === s || h.len[m] < 4));
      return s == null ? null : bid(2, s);
    }, (h) => h.hp >= 6 && h.hp <= 10, (c) => ({ pts: [6, 10], len: len(str(c), 6, 6) }),
      (h, S, c) => `${pretty(c)}: svag tvåa, 6–10 hp och bra exakt sexkortsfärg.`, (c) => /^2[DHS]$/.test(c)),
    // Beslut 2026-12-07: 11 hp öppnar med sexkortsfärg eller singleton/renons (E1-1, E1-2, E1-6 m.fl. i Plus-boken)
    K("O-1F", (h) => bid(1, openSuit(h)), (h) => (h.hp >= 12 && h.hp <= 19) || (h.hp === 11 && h.len.some((l) => l >= 6 || l <= 1)),
      (c) => ({ pts: [11, 19], len: len(str(c), 4) }),
      (h, S, c) => `${pretty(c)}: 12–19 hp och minst fyrkortsfärg. ${h.len[str(c)] >= 5 ? "Längsta färgen (vid två lika långa femkortsfärger den högsta)." : (h.shape === "4441" ? "Med 4–4–4–1 öppnas den lägsta fyrkortsfärgen." : "Med flera fyrkortsfärger: hjärter, sedan spader, sedan den lågfärg som har mest honnörer.")}`,
      (c) => /^1[CDHS]$/.test(c)),
    K("O-PASS", "Pass", () => true, { pts: [0, 19] }, "Pass: ingen öppning passar handen."),
  ];

  /* =====================================================================
     Nod: svar på 1 i färg (Nod 2, med NS-höjningarna 6–9 / 10–12)
     ===================================================================== */
  function R1(X) {
    const major = X >= 2;
    const stpX = (h) => h.stp(X, 4);
    const sup = (h) => h.len[X] >= 4;
    const oneLevel = [0, 1, 2, 3].filter((s) => s > X);
    const twoLevel = [0, 1, 2, 3].filter((s) => s < X);
    const can2o1 = (h, s) => (h.len[s] >= 4 && h.hp >= 11 && !(X === 3 && s === 2 && h.len[s] < 5)) || (h.len[s] >= 6 && h.hp >= 10);
    return [
      K("R1-STENBERG", "2NT", (h) => major && sup(h) && stpX(h) >= 13, { pts: [13, 37], len: len(X, 4), gf: true, fit: X },
        `2NT Stenberg: minst fyra kort i ${NAME[X]} och 13+ stödpoäng, utgångskrav.`),
      K("R1-DUBBELHOJ", bid(3, X), (h) => major && sup(h) && stpX(h) >= 10 && stpX(h) <= 12, { pts: [10, 12], len: len(X, 4), invite: true },
        `3${S_(X)}: dubbelhöjning, 4+ stöd och 10–12 stödpoäng (invit).`),
      K("R1-ENKELHOJ", bid(2, X), (h) => major && sup(h) && stpX(h) >= 6 && stpX(h) <= 9, { pts: [6, 9], len: len(X, 4) },
        `2${S_(X)}: enkelhöjning, 4+ stöd och 6–9 stödpoäng.`),
      K("R1-PASS", "Pass", (h) => h.hp <= 5 && !(major && sup(h) && stpX(h) >= 6), { pts: [0, 5] }, "Pass: 0–5 hp räcker inte för att svara."),
      // Expertgranskning 2: med två-över-en-styrka bjuds den längsta färgen först, även om en kortare färg går på ettnivån
      K("R1-2OVER1-LANGST", (h) => {
        const one = Math.max(0, ...oneLevel.filter((s) => h.len[s] >= 4).map((s) => h.len[s]));
        const c = twoLevel.filter((s) => can2o1(h, s) && h.hp >= 11 && h.len[s] >= 5 && h.len[s] > one);
        const s = c.length ? pickSuit(h, c) : null; return s == null || one === 0 ? null : bid(2, s);
      }, () => true, (c) => ({ pts: [10, 37], len: len(str(c), X === 3 && str(c) === 2 ? 5 : 4), force: "R", twoOverOne: true }),
        (h, S, c) => `${pretty(c)}: två-över-en – längsta färgen först med 11+ hp, rondkrav.`, () => false),
      K("R1-1OVER1", (h) => { const s = pickSuit(h, oneLevel.filter((s) => h.len[s] >= 4)); return s == null ? null : bid(1, s); },
        (h) => h.hp >= 6, (c) => ({ pts: [6, 37], len: len(str(c), 4), force: "R" }),
        (h, S, c) => `${pretty(c)}: en-över-en, 6+ hp och minst fyrkortsfärg – rondkrav.`, (c) => /^1[DHS]$/.test(c)),
      K("R1-STENBERG-LAG", "2NT", (h) => !major && sup(h) && stpX(h) >= 13, { pts: [13, 37], len: len(X, 4), gf: true, fit: X },
        `2NT Stenberg: minst fyra kort i ${NAME[X]} och 13+ stödpoäng, utgångskrav.`),
      K("R1-DUBBELHOJ-LAG", bid(3, X), (h) => !major && sup(h) && stpX(h) >= 10 && stpX(h) <= 12, { pts: [10, 12], len: len(X, 4), invite: true },
        `3${S_(X)}: dubbelhöjning, 4+ stöd och 10–12 stödpoäng (invit).`),
      K("R1-ENKELHOJ-LAG", bid(2, X), (h) => !major && sup(h) && stpX(h) >= 6 && stpX(h) <= 9, { pts: [6, 9], len: len(X, 4) },
        `2${S_(X)}: enkelhöjning, 4+ stöd och 6–9 stödpoäng.`),
      K("R1-2OVER1", (h) => { const s = pickSuit(h, twoLevel.filter((s) => can2o1(h, s))); return s == null ? null : bid(2, s); },
        () => true, (c) => ({ pts: [10, 37], len: len(str(c), X === 3 && str(c) === 2 ? 5 : 4), force: "R", twoOverOne: true }),
        (h, S, c) => `${pretty(c)}: två-över-en, 11+ hp med fyrkortsfärg (10+ med sexkortsfärg) – rondkrav.`,
        (c) => /^2[CDH]$/.test(c) && str(c) < X),
      K("R1-1NT", "1NT", (h) => h.hp >= 6 && h.hp <= 10,
        () => { const l = { pts: [6, 10], len: {} }; oneLevel.forEach((s) => (l.len[s] = [0, 3])); if (major) l.len[X] = [0, 3]; return l; },
        "1NT: 6–10 hp utan fyrkortsfärg som kan bjudas på entricksnivån och utan 4-kortsstöd."),
      K("R1-RESERV-2LAG", (h) => (X !== 0 && h.len[0] >= 3 ? "2C" : X >= 2 && h.len[1] >= 3 ? "2D" : null), (h) => h.hp >= 11,
        (c) => ({ pts: [11, 37], len: len(str(c), 3), force: "R" }),
        (h, S, c) => `${pretty(c)}: 11+ hp utan naturligt svar – lägsta lågfärg som rondkrav (kompletterad logik, jfr NS: 2♣ med 4333).`,
        () => false),
    ];
  }

  /* =====================================================================
     Nod: öppnarens återbud efter en-över-en (Nod 3, stöd 12–15 / 16–18 / 19–21)
     ===================================================================== */
  function OH_1o1(X, Y) {
    const higher1 = (h) => [0, 1, 2, 3].filter((s) => s > Y && s !== X && h.len[s] >= 4);
    const reverseSuits = [0, 1, 2, 3].filter((s) => s > X && s < Y);
    const lower = [0, 1, 2, 3].filter((s) => s < X && s !== Y);
    const raiseOK = (h) => (Y >= 2 && h.len[Y] >= 4) || (X === 0 && Y === 1 && h.len[1] >= 4);
    const st = (h) => h.stp(Y, 4);
    const unbidStop = (h) => [0, 1, 2, 3].filter((s) => s !== X && s !== Y).every((s) => h.stopper(s));
    return [
      K("OH3-HOJ2", bid(2, Y), (h) => raiseOK(h) && st(h) <= 15, { pts: [12, 15], len: len(Y, 4) }, `2${S_(Y)}: fyrkortsstöd och 12–15 stödpoäng.`),
      K("OH3-HOJ3", bid(3, Y), (h) => raiseOK(h) && st(h) >= 16 && st(h) <= 18, { pts: [16, 18], len: len(Y, 4), invite: true }, `3${S_(Y)}: fyrkortsstöd och 16–18 stödpoäng (invit).`),
      K("OH3-HOJ4", (h) => (Y >= 2 ? bid(4, Y) : h.stopper(2) && h.stopper(3) ? "3NT" : "4D"), (h) => raiseOK(h) && st(h) >= 19,
        (c) => ({ pts: [19, 21], len: len(Y, 4), gf: true }), (h, S, c) => `${pretty(c)}: fyrkortsstöd och 19–21 stödpoäng.`,
        (c) => c === bid(4, Y) || (X === 0 && Y === 1 && (c === "4D" || c === "3NT"))),
      K("OH3-2NT", "2NT", (h) => h.balanced && h.hp >= 18 && h.hp <= 19, { pts: [18, 19], bal: true, invite: true }, "2NT: 18–19 hp och balanserad hand."),
      K("OH3-NYFARG1", (h) => { const s = higher1(h); return s.length ? bid(1, Math.min(...s)) : null; }, (h) => h.hp <= 17,
        (c) => ({ pts: [12, 17], len: { [X]: [4, 13], [str(c)]: [4, 13] } }), (h, S, c) => `${pretty(c)}: ny färg på entricksnivån, 12–17 hp och minst fyra kort.`,
        (c) => lvl(c) === 1 && str(c) > Y && str(c) < 4),
      K("OH3-HOPP1", (h) => { const s = higher1(h); return s.length ? bid(2, Math.min(...s)) : null; }, (h) => h.hp >= 18,
        (c) => ({ pts: [18, 19], len: { [X]: [4, 13], [str(c)]: [4, 13] }, force: "R" }), (h, S, c) => `${pretty(c)}: hopp i ny färg, 18–19 hp – rondkrav.`,
        (c) => lvl(c) === 2 && str(c) > Y && str(c) < 4 && str(c) !== X),
      K("OH3-REVERSE", (h) => { const s = reverseSuits.filter((s) => h.len[s] >= 4); return s.length ? bid(2, pickSuit(h, s)) : null; },
        (h) => h.len[X] >= 5 && h.hp >= 16, (c) => ({ pts: [16, 19], len: { [X]: [5, 13], [str(c)]: [4, 13] }, force: "R" }),
        (h, S, c) => `${pretty(c)}: stigande budgivning (reverse), 16+ hp och minst 5–4 – rondkrav.`, (c) => lvl(c) === 2 && reverseSuits.includes(str(c))),
      K("OH3-OMBUD", (h) => (h.hp <= 14 ? bid(2, X) : h.hp <= 17 ? bid(3, X) : X >= 2 ? bid(4, X) : unbidStop(h) ? "3NT" : bid(3, X)),
        (h) => h.len[X] >= 6, (c) => ({ pts: lvl(c) === 2 ? [12, 14] : c === "3NT" || lvl(c) === 4 ? [18, 19] : X >= 2 ? [15, 17] : [15, 19], len: len(X, 6), invite: lvl(c) === 3 && c !== "3NT" }),
        (h, S, c) => `${pretty(c)}: sexkortsfärg, ${h.hp <= 14 ? "12–14" : h.hp <= 17 ? "15–17" : "18–19"} hp.`,
        (c) => c === bid(2, X) || c === bid(3, X) || c === bid(4, X)),
      K("OH3-LAGRE", (h) => { const s = lower.filter((s) => h.len[s] >= 4); return s.length ? bid(h.hp >= 18 ? 3 : 2, pickSuit(h, s)) : null; },
        (h) => h.len[X] >= 5 || h.shape === "4441", (c) => ({ pts: lvl(c) === 3 ? [18, 19] : [12, 17], len: { [X]: [5, 13], [str(c)]: [4, 13] }, force: lvl(c) === 3 ? "R" : null }),
        (h, S, c) => `${pretty(c)}: tvåfärgshand, ${lvl(c) === 3 ? "18–19 hp (hopp, rondkrav)" : "12–17 hp"}.`, (c) => lower.includes(str(c)) && lvl(c) <= 3),
      K("OH3-1NT", "1NT", (h) => h.hp <= 14, { pts: [12, 14], len: len(Y, 0, 3) }, "1NT: 12–14 hp utan stöd."),
      K("OH3-RESERV-OMBUD5", bid(2, X), () => true, { pts: [12, 17], len: len(X, 5) }, `2${S_(X)}: femkortsfärg utan annat passande bud (kompletterad logik, NS s.3).`),
    ];
  }

  /* ---------- Nod: öppnaren efter 1X–1NT ---------- */
  function OH_1NT(X) {
    const lower = [0, 1, 2, 3].filter((s) => s < X), higher = [0, 1, 2, 3].filter((s) => s > X);
    const stopRest = (h) => [0, 1, 2, 3].filter((s) => s !== X).every((s) => h.stopper(s));
    return [
      K("OH4-OMBUD", (h) => (h.hp <= 14 ? bid(2, X) : h.hp <= 17 ? bid(3, X) : X >= 2 ? bid(4, X) : stopRest(h) ? "3NT" : bid(3, X)),
        (h) => h.len[X] >= 6, (c) => ({ pts: lvl(c) === 2 ? [12, 14] : lvl(c) === 3 && c !== "3NT" ? (X >= 2 ? [15, 17] : [15, 19]) : [18, 19], len: len(X, 6), invite: lvl(c) === 3 && c !== "3NT" }),
        (h, S, c) => `${pretty(c)}: sexkortsfärg.`, (c) => c === bid(2, X) || c === bid(3, X) || c === bid(4, X)),
      K("OH4-REVERSE", (h) => { const s = higher.filter((s) => h.len[s] >= 4); return s.length ? bid(2, pickSuit(h, s)) : null; },
        (h) => h.len[X] >= 5 && h.hp >= 16, (c) => ({ pts: [16, 19], len: { [X]: [5, 13], [str(c)]: [4, 13] }, force: "R" }),
        "Stigande budgivning (reverse): 16+ hp och minst 5–4 – rondkrav.", (c) => lvl(c) === 2 && higher.includes(str(c))),
      K("OH4-LAGRE", (h) => { const s = lower.filter((s) => h.len[s] >= 4); return s.length ? bid(h.hp >= 18 ? 3 : 2, pickSuit(h, s)) : null; },
        (h) => h.len[X] >= 5, (c) => ({ pts: lvl(c) === 3 ? [18, 19] : [12, 17], len: { [X]: [5, 13], [str(c)]: [4, 13] }, force: lvl(c) === 3 ? "R" : null }),
        (h, S, c) => `${pretty(c)}: tvåfärgshand${lvl(c) === 3 ? ", 18–19 hp (hopp)" : ", 12–17 hp"}.`, (c) => lower.includes(str(c))),
      K("OH4-3NT-20", "3NT", (h) => h.balanced && h.hp >= 20, { pts: [20, 21], bal: true }, "3NT: 20+ hp och balanserad (handen öppnades i färg) – utgång även mittemot minimum (bokjämförelse)."),
      K("OH4-2NT", "2NT", (h) => h.balanced && h.hp >= 18, { pts: [18, 19], bal: true, invite: true }, "2NT: 18–19 hp och balanserad hand."),
      K("OH4-PASS", "Pass", (h) => h.balanced && h.hp <= 14, { pts: [12, 14] }, "Pass: 12–14 hp och balanserad – 1NT är rätt kontrakt."),
      K("OH4-RESERV-OMBUD5", bid(2, X), () => true, { pts: [12, 17], len: len(X, 5) }, `2${S_(X)}: femkortsfärg (kompletterad logik, NS s.3).`),
    ];
  }

  /* ---------- Nod: öppnaren efter två-över-en (1X–2Y) ---------- */
  function OH_2o1(X, Y) {
    return [
      K("OH4-2O1-HOJ", bid(3, Y), (h) => h.len[Y] >= 4 && h.stp(Y, 4) <= 18 && !(X >= 2 && Y < 2 && h.len[X] < 5 && h.balanced), { pts: [12, 18], len: X >= 2 && Y < 2 ? { ...len(Y, 4), ...len(X, 5) } : len(Y, 4), gf: true },
        X >= 2 && Y < 2 ? `3${S_(Y)}: fyrkortsstöd, 12–18 stödpoäng – utgångskrav. Visar också femkorts ${NAME[X]} (med 4–4 hade öppnaren bjudit sang eller öppnat i lågfärgen).` : `3${S_(Y)}: fyrkortsstöd, 12–18 stödpoäng – fit är fastställd, utgångskrav.`),
      K("OH4-2O1-HOPP", bid(4, Y), (h) => h.len[Y] >= 4 && !(X >= 2 && Y < 2 && h.len[X] < 5 && h.balanced), { pts: [19, 21], len: len(Y, 4), gf: true }, `4${S_(Y)}: fyrkortsstöd, 19–21 stödpoäng.`),
      K("OH4-2O1-NYFARG", (h, S) => {
        const s = [0, 1, 2, 3].filter((s) => s !== X && s !== Y && h.len[s] >= 4);
        if (!s.length) return null;
        const t = pickSuit(h, s);
        return bid(rankOf(2, t) > rankOf(2, Y) ? 2 : 3, t);
      }, (h) => h.len[X] >= 5, (c) => ({ pts: [12, 19], len: { [X]: [5, 13], [str(c)]: [4, 13] }, force: "R" }),
        (h, S, c) => `${pretty(c)}: ny färg, minst 5–4 – krav.`, (c) => isBid(c) && str(c) !== X && str(c) !== Y && str(c) < 4 && lvl(c) <= 3),
      K("OH4-2O1-NY4", (h, S) => {
        const s = [0, 1, 2, 3].filter((s) => s !== X && s !== Y && h.len[s] >= 4);
        return s.length ? S.cheapest(Math.min(...s)) : null;
      }, (h) => !h.balanced && h.len[X] < 6, (c) => ({ len: len(str(c), 4), force: "R" }),
        (h, S, c) => `${pretty(c)}: ny fyrkortsfärg (t.ex. 4441) – krav.`, () => false),
      K("OH4-2O1-OMBUD", (h) => bid(h.hp <= 14 ? 2 : 3, X), (h) => h.len[X] >= 6, (c) => ({ pts: lvl(c) === 2 ? [12, 14] : [15, 19], len: len(X, 6) }),
        (h, S, c) => `${pretty(c)}: sexkortsfärg${lvl(c) === 3 ? ", 15+ hp (krav)" : ", 12–14 hp"}.`, (c) => c === bid(2, X) || c === bid(3, X)),
      K("OH4-2O1-2NT", "2NT", (h) => h.balanced && h.hp <= 14, { pts: [12, 14], bal: true }, "2NT: 12–14 hp och balanserad hand."),
      K("OH4-2O1-3NT", "3NT", (h) => h.balanced && h.hp >= 18, { pts: [18, 19], bal: true }, "3NT: 18–19 hp och balanserad hand."),
      K("OH4-2O1-RESERV", bid(2, X), () => true, { pts: [12, 19], len: len(X, 5) }, `2${S_(X)}: femkortsfärg (kompletterad logik).`),
    ];
  }

  /* ---------- Nod: svar på Stenbergs 2NT ---------- */
  function STEN(X) {
    return [
      K("STEN-KORT", (h) => { const s = [0, 1, 2, 3].find((s) => s !== X && h.len[s] <= 1); return s == null ? null : bid(3, s); }, () => true,
        (c) => ({ pts: [12, 19], len: len(str(c), 0, 1) }), (h, S, c) => `${pretty(c)}: kortfärg (singelton eller renons) i ${NAME[str(c)]}.`,
        (c) => lvl(c) === 3 && str(c) !== X && str(c) < 4),
      K("STEN-STARK", bid(3, X), (h) => h.stp(X, 4) >= 16, { pts: [16, 19] }, `3${S_(X)}: ingen kortfärg, 16+ stödpoäng.`),
      K("STEN-MIN", X >= 2 ? bid(4, X) : "3NT", () => true, { pts: [12, 15], signoff: X >= 2 }, X >= 2 ? `4${S_(X)}: ingen kortfärg, 12–15 stödpoäng.` : "3NT: ingen kortfärg, 12–15."),
    ];
  }

  /* =====================================================================
     Sangsystemet: 1NT (15–17), 2NT (20–21) och 2♣–2♦–2NT (22–24)
     b = nivån för sangbudet, lo–hi = öppnarens intervall, noPass = svararen får inte passa
     ===================================================================== */
  function NT(b, lo, hi, noPass) {
    const stay = bid(b + 1, 0), trH = bid(b + 1, 1), trS = bid(b + 1, 2);
    const nt = (n) => bid(n, 4);
    const R = [
      // Sexkorts högfärg förs alltid över (Jonas 2026-12-14): öppnaren har minst två, så fiten finns redan
      K("NT-STAYMAN-54", stay, (h) => h.len[2] >= 4 && h.len[3] >= 4 && Math.max(h.len[2], h.len[3]) === 5 && (h.hp + hi >= 25 || (b === 1 && h.hp >= 7)),
        { pts: [b === 1 ? 7 : 25 - hi, 37], force: "R", art: true }, `${pretty(stay)}: Stayman – frågar efter fyrkortshögfärg (5–4 i högfärgerna).`),
      // Regelboken sida 20 och 23: 1NT–3♥/3♠ = sexkortsfärg utan kortfärg och 15+ stp, slaminvit med kontrollbud
      K("NT-SLAM3M", (h) => { const m = [3, 2].find((m) => h.len[m] >= 6); return m == null || h.len.some((l) => l <= 1) || h.stp(m, 2) < 15 ? null : bid(3, m); },
        () => b === 1, (c) => ({ pts: [13, 37], len: len(str(c), 6), force: "R" }),
        (h, S, c) => `${pretty(c)}: slaminvit – sexkorts ${NAME[str(c)]} utan kortfärg och minst 15 stödpoäng.`, (c) => b === 1 && (c === "3H" || c === "3S")),
      K("NT-OVERFORING", (h) => { const m = h.len[3] >= 5 && h.len[3] >= h.len[2] ? 3 : h.len[2] >= 5 ? 2 : null; return m == null ? null : m === 2 ? trH : trS; }, () => true,
        (c) => ({ len: len(c === trH ? 2 : 3, 5), art: true, force: "R" }),
        (h, S, c) => `${pretty(c)}: överföring – minst femkorts ${c === trH ? "hjärter" : "spader"}.`, (c) => c === trH || c === trS),
      K("NT-STAYMAN", stay, (h) => (h.len[2] >= 4 || h.len[3] >= 4) && h.hp + hi >= 25, { pts: [25 - hi, 37], force: "R", art: true },
        `${pretty(stay)}: Stayman – frågar efter fyrkortshögfärg.`),
      K("NT-7NT", "7NT", (h) => h.hp + lo >= 36 && h.len.every((l) => l >= 2), { pts: [36 - lo, 37], signoff: true }, "7NT: tillsammans minst 36 hp."),
      // Regelboken sida 24–25: 2NT–4♣/4♦ = sexkorts lågfärg och tillsammans minst 29 hp, slaminvit
      K("NT-SLAM4m", (h) => { const m = [1, 0].find((m) => h.len[m] >= 6); return m == null || h.len[2] >= 4 || h.len[3] >= 4 || h.hp + lo < 29 ? null : bid(4, m); },
        () => b === 2, (c) => ({ pts: [29 - lo, 37], len: len(str(c), 6), force: "R" }),
        (h, S, c) => `${pretty(c)}: slaminvit – minst sexkorts ${NAME[str(c)]}.`, (c) => b === 2 && (c === "4C" || c === "4D")),
      K("NT-6NT", "6NT", (h) => h.hp + lo >= 32 && h.len.every((l) => l >= 2), { pts: [32 - lo, 35 - lo], signoff: true }, "6NT: tillsammans minst 32 hp."),
      K("NT-4NT-KVANT", "4NT", (h) => (b === 1 && h.hp === 16) || (b === 2 && h.hp === 11), { pts: b === 1 ? [16, 16] : [11, 11], quant: true },
        "4NT: kvantitativ invit till 6NT."),
      K("NT-3NT", "3NT", (h) => h.hp + lo >= 25, { pts: [25 - lo, 31 - lo], signoff: true }, "3NT: tillsammans minst 25 hp – slutbud."),
      // Beslut 2026-12-11 (Jonas, FunBridge K1-G2, K4-G11, K4-G12): 1NT–3♣/3♦ är invit med bra sexkortsfärg och 6–9 hp
      K("NT-3LAG", (h) => { const s = [1, 0].find((s) => h.len[s] >= 6 && B.goodSuit(h, s)); return s == null ? null : bid(3, s); },
        (h) => b === 1 && h.hp >= 6 && h.hp + lo < 25, (c) => ({ pts: [6, 9], len: len(str(c), 6), invite: true }),
        (h, S, c) => `${pretty(c)}: invit med bra sexkorts ${NAME[str(c)]}.`, (c) => b === 1 && (c === "3C" || c === "3D")),
      K("NT-2NT", "2NT", (h) => b === 1 && h.hp + hi >= 25, { pts: [25 - hi, 24 - lo], invite: true, len: { 2: [0, 3], 3: [0, 3] } }, "2NT: invit, 8–9 hp utan fyrkortshögfärg."),
      K("NT-TVINGAD-3NT", "3NT", () => noPass, { pts: [0, 37] }, "3NT: svararen får inte passa efter 2♣–2♦–2NT."),
      K("NT-PASS", "Pass", () => true, { pts: [0, 24 - hi] }, "Pass: för svagt för utgång."),
    ];
    const ANS = [
      K("NT-ST-HJ", bid(b + 1, 2), (h) => h.len[2] >= 4, { len: len(2, 4) }, `${pretty(bid(b + 1, 2))}: fyra hjärter (kan också ha fyra spader).`),
      K("NT-ST-SP", bid(b + 1, 3), (h) => h.len[3] >= 4, { len: { 3: [4, 5], 2: [0, 3] } }, `${pretty(bid(b + 1, 3))}: fyra spader, inte fyra hjärter.`),
      K("NT-ST-NEJ", bid(b + 1, 1), () => true, { len: { 2: [0, 3], 3: [0, 3] }, art: true }, `${pretty(bid(b + 1, 1))}: ingen fyrkortshögfärg.`),
    ];
    const COMPL = (M) => [
      // Bara efter 1NT: efter 2NT är 3M en vanlig fullföljning och ska inte tolkas som superaccept (samstämmighetstest)
      K("NT-SUPERACC", () => (b === 1 ? bid(3, M) : null), (h) => h.hp >= 16 && h.len[M] >= 4, { pts: [16, 17], len: len(M, 4), invite: true },
        `${pretty(bid(3, M))}: superaccept – 16–17 hp och fyrkortsstöd.`, (c) => b === 1 && c === bid(3, M)),
      // Beslut 2026-12-11 (Jonas, FunBridge K10-G11): efter 2NT hoppar öppnaren till utgång med maximum (21 hp) och fyrkortsstöd
      K("NT-SUPERACC-2NT", bid(4, M), (h) => b === 2 && h.hp >= hi && h.len[M] >= 4, { pts: [hi, hi], len: len(M, 4), signoff: true },
        `${pretty(bid(4, M))}: superaccept – maximum och fyrkortsstöd.`),
      K("NT-FULLFOLJ", bid(b + 1, M), () => true, { len: len(M, 2) }, `${pretty(bid(b + 1, M))}: fullföljer överföringen.`),
    ];
    // Svar på 1NT–3♣/3♦ (invit, bra sexkortsfärg 6–9 hp): 3NT med maximum, eller med 15 hp och honnör i färgen; annars pass
    const LAG3 = (m) => [
      K("NT-3LAG-3NT", "3NT", (h) => h.hp >= 16 || (h.hp >= 15 && h.top3(m) >= 1), { signoff: true }, `3NT: accepterar inviten – färgen bör löpa i sang.`),
      K("NT-3LAG-PASS", "Pass", () => true, { pts: [15, 15] }, "Pass: minimum – spelar i lågfärgen."),
    ];
    // Öppnarens svar på 1NT–3♥/3♠. Kontroll = ess/renons eller kung/singelton; en överhoppad färg förnekar kontroll.
    const SLAM3_O = (M) => {
      const ctrl = (h, s) => h.has(s, "A") || h.has(s, "K") || h.len[s] <= 1;
      const cue = (s) => bid(s > M ? 3 : 4, s);
      const next = (h) => (M === 2 ? [3, 0, 1] : [0, 1, 2]).find((s) => ctrl(h, s));
      return [
        K("NT-SLAM3M-3NT", "3NT", (h) => (M === 3 ? h.top3(M) >= 2 : h.len[M] === 2 && h.top3(M) === 0), { pts: [15, 17] },
          M === 3 ? "3NT: två av de tre högsta honnörerna i spader." : "3NT: två hackor i hjärter."),
        K("NT-SLAM3M-KONTROLL", (h) => { const s = h.hp >= 16 ? next(h) : undefined; return s == null ? null : cue(s); }, () => true,
          (c) => ({ pts: [16, 17], art: true, force: "R", ctrl: str(c) }), (h, S, c) => `${pretty(c)}: kontrollbud i ${NAME[str(c)]} – inte minimum.`,
          (c) => isBid(c) && str(c) < 4 && str(c) !== M && c === cue(str(c))),
        K("NT-SLAM3M-MIN", bid(4, M), () => true, { pts: [15, 15] }, `4${S_(M)}: minimum.`),
      ];
    };
    // Svararen efter öppnarens svar: essfråga med slamvärden och ingen färg med två snabba förlorare, annars utgång
    const SLAM3_R = (M, ans) => {
      const low = ans === bid(4, M) ? 15 : ans === "3NT" ? 15 : 16;
      const s = str(ans), order = M === 2 ? [3, 0, 1] : [0, 1, 2];
      const denied = s === 4 || s === M ? [] : order.slice(0, order.indexOf(s));
      return [
        K("NT-SLAM3M-ASS", "4NT", (h) => h.stp(M, 2) + low >= (M === 3 ? 29 : 32) && h.hp + low >= 28 && denied.every((t) => h.has(t, "A") || h.has(t, "K") || h.len[t] <= 1),
          { ask: true, trump: M }, "4NT: essfråga – sexkortsfärg och slamvärden."),
        K("NT-SLAM3M-SLUT", ans === bid(4, M) ? "Pass" : bid(4, M), () => true, { signoff: true }, "Slutbud: ingen slam."),
      ];
    };
    // Öppnarens svar på 2NT–4♣/4♦ (boken anger bara "slaminvit (SLAM)"): alltid essfråga – simulering 2026-12-17 gav mest IMP så
    const SLAM4_O = (m) => [
      K("NT-SLAM4m-ASS", "4NT", () => true, { ask: true, trump: m }, `4NT: essfråga med ${NAME[m]} som trumf.`),
    ];
    return { R, ANS, COMPL, LAG3, SLAM3_O, SLAM3_R, SLAM4_O, stay, trH, trS };
  }

  /* =====================================================================
     Stark 2♣ med 2♦-väntbud och Herbertavslag (Nordisk Standard)
     ===================================================================== */
  function REV_R(X, Y, Z) {
    const shown = [X, Z].concat(Y == null ? [] : [Y]);
    const fourth = Y == null ? null : [0, 1, 2, 3].find((t) => !shown.includes(t));
    const ntStop = (h) => (fourth != null ? h.stopper(fourth) : [0, 1, 2, 3].filter((t) => !shown.includes(t)).every((t) => h.stopper(t)));
    return [
      // 9+ hp: utgångskrav (16 + 9 = 25)
      K("REV-R-STOD-UTG", (h, S) => (Z >= 2 ? bid(4, Z) : fourth != null ? S.cheapest(fourth) : "3NT"), (h) => h.len[Z] >= 4 && h.stp(Z, 4) >= 9,
        (c) => ({ pts: [9, 37], len: len(Z, 4), gf: true }), (h, S, c) => `${pretty(c)}: fyrkortsstöd i ${NAME[Z]} och minst 9 stp – utgång.`, (c) => Z >= 2 && c === bid(4, Z)),
      K("REV-R-HOPP", (h, S) => (Y != null && h.len[Y] >= 6 ? (Y >= 2 ? bid(4, Y) : bid(3, Y)) : null), (h) => h.hp >= 9,
        (c) => ({ pts: [9, 37], len: len(str(c), 6), gf: true }), (h, S, c) => `${pretty(c)}: egen sexkortsfärg och 9+ hp – utgångskrav.`, (c) => Y != null && c === (Y >= 2 ? bid(4, Y) : bid(3, Y))),
      K("REV-R-2NT", "2NT", (h) => h.hp >= 9 && ntStop(h), { pts: [9, 37], gf: true }, "2NT: 9+ hp och håll – utgångskrav efter reverse."),
      K("REV-R-4F", (h, S) => (fourth != null ? S.cheapest(fourth) : null), (h) => h.hp >= 9, { pts: [9, 37], gf: true }, "Fjärde färg: 9+ hp, utgångskrav efter reverse.", (c) => fourth != null && isBid(c) && str(c) === fourth && lvl(c) <= 3),
      K("REV-R-3NT", "3NT", (h) => h.hp >= 9, { pts: [9, 37], signoff: true }, "3NT: 9+ hp – utgång efter reverse."),
      // 6–8 hp: svaga fortsättningar, ej krav
      K("REV-R-STOD", (h, S) => S.cheapest(Z), (h) => h.len[Z] >= 4, { pts: [6, 8], len: len(Z, 4) }, (h, S, c) => `${pretty(c)}: fyrkortsstöd och 6–8 stp – ej krav.`, (c) => c === bid(3, Z)),
      K("REV-R-OMBUD", (h, S) => (Y != null && h.len[Y] >= 5 ? S.cheapest(Y) : null), () => true, (c) => ({ pts: [6, 8], len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: femkortsfärg och 6–8 hp – ej krav.`, (c, S) => Y != null && c === S.cheapest(Y)),
      K("REV-R-PREF", (h, S) => S.cheapest(X), (h) => h.len[X] >= 2, { pts: [6, 8], len: len(X, 2) }, (h, S, c) => `${pretty(c)}: preferens till öppningsfärgen, 6–8 hp – svagaste fortsättningen.`, (c, S) => c === S.cheapest(X)),
      // Kompletterad logik: ingen tabellrad passar (t.ex. singel i öppningsfärgen efter 1NT-svar) – egen långa färg eller stöd på trekort
      K("REV-R-KOMPL", (h, S) => { const c = [0, 1, 2, 3].filter((t) => !shown.includes(t) && h.len[t] >= 5); return c.length ? S.cheapest(c[0]) : S.cheapest(Z); }, () => true,
        { pts: [6, 8] }, (h, S, c) => `${pretty(c)}: svag hand utan preferens – billigaste naturliga bud (kompletterad logik).`, (c) => isBid(c) && str(c) < 4 && lvl(c) <= 3),
    ];
  }
  const C2R = [
    K("2C-POS-HO", (h) => { const s = [3, 2].filter((s) => h.len[s] >= 5 && h.top3(s) >= 2); return s.length ? bid(2, pickSuit(h, s)) : null; }, (h) => h.hp >= 6,
      (c) => ({ pts: [6, 37], len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: positivt svar, 6+ hp och bra femkortshögfärg.`, (c) => c === "2H" || c === "2S"),
    K("2C-POS-LA", (h) => { const s = [1, 0].find((s) => h.len[s] >= 6 && h.top3(s) >= 2); return s == null ? null : bid(3, s); }, (h) => h.hp >= 6,
      (c) => ({ pts: [6, 37], len: len(str(c), 6) }), (h, S, c) => `${pretty(c)}: positivt svar, 6+ hp och bra sexkortslågfärg.`, (c) => c === "3C" || c === "3D"),
    K("2C-2D", "2D", () => true, { art: true }, "2♦: väntbud – säger inget om styrkan ännu."),
  ];
  const C2_OH = [
    K("2C-2NT", "2NT", (h) => h.balanced && h.hp <= 24, { pts: [22, 24], bal: true, gfOff: true }, "2NT: 22–24 hp och balanserad hand."),
    K("2C-3NT", "3NT", (h) => h.balanced, { pts: [25, 27], bal: true }, "3NT: 25–27 hp och balanserad hand."),
    K("2C-FARG", (h) => { const s = pickSuit(h, [0, 1, 2, 3].filter((s) => h.len[s] >= 4)); return s >= 2 ? bid(2, s) : bid(3, s); }, () => true,
      (c) => ({ len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: femkortsfärg – utgångskrav.`, (c) => ["2H", "2S", "3C", "3D"].includes(c)),
  ];
  function C2_RR(X) {
    const herbert = { 2: "2S", 3: "2NT", 0: "3D", 1: "3H" }[X];
    const major = X >= 2;
    return [
      K("2C-STOLD", major ? bid(4, X) : bid(5, X), (h) => h.hp <= 5 && h.len[X] >= 4 && h.shortPts(X) >= 2,
        { pts: [0, 5], len: len(X, 4) }, `${major ? "4" : "5"}${S_(X)}: 0–5 hp med bra trumfstöd och stöldvärde.`),
      K("2C-HERBERT", herbert, (h) => h.hp <= 5, { pts: [0, 5], art: true, herbert: true }, `${pretty(herbert)}: Herbertavslag – 0–5 hp, säger inget om färgen.`),
      K("2C-STOD3", bid(3, X), (h) => major && h.len[X] >= 3, { pts: [6, 37], len: len(X, 3), fit: X }, `3${S_(X)}: 6+ hp och minst trekortsstöd.`),
      K("2C-HO4", (h) => { const s = [2, 3].filter((s) => s !== X && h.len[s] >= 4); return !major && s.length ? bid(3, pickSuit(h, s)) : null; }, () => true,
        (c) => ({ pts: [6, 37], len: len(str(c), 4) }), (h, S, c) => `${pretty(c)}: 6+ hp och fyrkortshögfärg.`, (c) => !major && (c === "3H" || c === "3S")),
      K("2C-NYFARG", (h, S) => { const s = [0, 1, 2, 3].filter((s) => s !== X && h.len[s] >= 5); if (!s.length) return null; const t = pickSuit(h, s); return S.cheapest(t); }, () => true,
        (c) => ({ pts: [6, 37], len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: 6+ hp och femkortsfärg.`, (c) => isBid(c) && str(c) < 4 && str(c) !== X && lvl(c) <= 3),
      K("2C-LAGSTOD", bid(4, X), (h) => !major && h.len[X] >= 3 && !h.balanced, { pts: [6, 37], len: len(X, 3) }, `4${S_(X)}: 6+ hp, stöd och slamintresse.`),
      K("2C-3NT", "3NT", () => true, { pts: [6, 37] }, "3NT: 6+ hp och jämn hand."),
    ];
  }

  /* =====================================================================
     Svag tvåa (Jonas system: höjning till tre = invit 14–16 stp, 2NT används inte)
     ===================================================================== */
  function W2R(X) {
    const s3 = (h) => [0, 1, 2, 3].filter((s) => s !== X).every((s) => h.stopper(s));
    const st = (h) => h.stp(X, 6);
    return [
      K("W2-SLAM", "4NT", (h, S) => h.len[X] >= 2 && st(h) + 6 >= (X === 3 ? 29 : 32) && h.hp + 6 >= 28 && X >= 2, { ask: true, trump: X }, "4NT: essfråga – slam är möjlig."),
      K("W2-UTGANG", bid(4, X), (h) => X >= 2 && h.len[X] >= 2 && st(h) >= 17, { pts: [17, 37], signoff: true }, `4${S_(X)}: minst dubbeltonstöd och 17+ stödpoäng – slutbud.`),
      K("W2-3NT", "3NT", (h) => h.hp >= 17 && s3(h), { pts: [17, 37], signoff: true }, "3NT: 17+ hp och håll i de tre andra färgerna."),
      K("W2-5D", "5D", (h) => X === 1 && h.len[1] >= 2 && st(h) >= 22, { pts: [22, 37], signoff: true }, "5♦: stöd och styrka för lågfärgsutgång."),
      K("W2-NYFARG", (h, S) => { const s = [0, 1, 2, 3].filter((s) => s !== X && h.len[s] >= 6); return s.length ? S.cheapest(pickSuit(h, s)) : null; },
        (h) => h.hp >= 15, (c) => ({ pts: [15, 37], len: len(str(c), 6), force: "R" }), (h, S, c) => `${pretty(c)}: sexkortsfärg och 15+ hp – rondkrav.`,
        (c) => isBid(c) && str(c) < 4 && str(c) !== X && lvl(c) <= 3),
      K("W2-INVIT", bid(3, X), (h) => h.len[X] >= 2 && st(h) >= 14 && st(h) <= 16, { pts: [14, 16], invite: true }, `3${S_(X)}: invit, minst dubbeltonstöd och 14–16 stödpoäng.`),
      K("W2-PASS", "Pass", () => true, {}, "Pass: utgång är inte möjlig."),
    ];
  }
  const W2_ACC = (X) => [
    K("W2-ACC", X >= 2 ? bid(4, X) : "3NT", (h) => h.hp >= 8, { pts: [8, 10], signoff: true }, "Accepterar inviten med 8–10 hp."),
    K("W2-AVSLAG", "Pass", () => true, { pts: [6, 7] }, "Avslår inviten med 6–7 hp."),
  ];
  const W2_NYFARG = (X, Y) => [
    K("W2-STOD-NY", (h, S) => S.cheapest(Y), (h) => h.len[Y] >= 3, { len: len(Y, 3) }, `Stöd i ${NAME[Y]} med minst tre kort.`, (c) => isBid(c) && str(c) === Y),
    K("W2-OMBUD", (h, S) => S.cheapest(X), () => true, {}, `Bjuder om ${NAME[X]} utan stöd.`, (c) => isBid(c) && str(c) === X),
  ];

  function ostordNode(S) {
    const o = S.our, n = o.length;
    if (n === 0) return OPEN;
    const o0 = o[0];
    if (/^1[CDHS]$/.test(o0)) {
      const X = str(o0);
      if (n === 1) return R1(X);
      if (n === 2) {
        const o1 = o[1];
        if (o1 === "1NT") return OH_1NT(X);
        if (o1 === "2NT") return STEN(X);
        if (/^1[DHS]$/.test(o1)) return OH_1o1(X, str(o1));
        if (/^2[CDH]$/.test(o1) && str(o1) < X) return OH_2o1(X, str(o1));
      }
      // SH efter öppnarens reverse: 1x–1y/1NT–2z (z högre än x, ny färg) – OSTÖRD sida 14, "Reverse: separat regel"
      if (n === 3 && /^1([DHS]|NT)$/.test(o[1]) && /^2[DHS]$/.test(o[2])) {
        const Y = o[1] === "1NT" ? null : str(o[1]), Z = str(o[2]);
        if (Z > X && Z !== Y) return REV_R(X, Y, Z);
      }
      return null;
    }
    let k0 = -1, b = 0, lo = 0, hi = 0, noPass = false;
    if (o0 === "1NT") { k0 = 0; b = 1; lo = 15; hi = 17; }
    else if (o0 === "2NT") { k0 = 0; b = 2; lo = 20; hi = 21; }
    else if (o0 === "2C" && o[1] === "2D" && o[2] === "2NT") { k0 = 2; b = 2; lo = 22; hi = 24; noPass = true; }
    if (k0 >= 0 && n > k0) {
      const sys = NT(b, lo, hi, noPass), rel = o.slice(k0), m = rel.length;
      if (m === 1) return sys.R;
      if (m === 2 && rel[1] === sys.stay) return sys.ANS;
      if (m === 2 && (rel[1] === sys.trH || rel[1] === sys.trS)) return sys.COMPL(rel[1] === sys.trH ? 2 : 3);
      if (m === 2 && b === 1 && (rel[1] === "3C" || rel[1] === "3D")) return sys.LAG3(str(rel[1]));
      if (b === 1 && (rel[1] === "3H" || rel[1] === "3S")) {
        const M = str(rel[1]);
        if (m === 2) return sys.SLAM3_O(M);
        if (m === 3) return sys.SLAM3_R(M, rel[2]);
      }
      if (m === 2 && b === 2 && (rel[1] === "4C" || rel[1] === "4D")) return sys.SLAM4_O(str(rel[1]));
      if (m === 2 && rel[1] === "4NT" && S.side.quant) return QUANT(b);
      if (m === 3 && rel[1] === sys.stay) return STAY_R(b, lo, hi, str(rel[2]));
      if (m === 4 && rel[1] === sys.stay) return STAY_O(b, lo, hi, str(rel[2]), rel[3]);
      if (m === 3 && (rel[1] === sys.trH || rel[1] === sys.trS)) return TRF_R(b, lo, hi, rel[1] === sys.trH ? 2 : 3, rel[2] === bid(3, rel[1] === sys.trH ? 2 : 3) && b === 1);
      if (m === 4 && (rel[1] === sys.trH || rel[1] === sys.trS)) return TRF_O(b, rel[1] === sys.trH ? 2 : 3, rel[3]);
      return null;
    }
    if (o0 === "2C") {
      if (n === 1) return C2R;
      if (n === 2 && o[1] === "2D") return C2_OH;
      if (n === 3 && o[1] === "2D" && o[2] !== "2NT" && o[2] !== "3NT") return C2_RR(str(o[2]));
      if (n === 3 && o[1] === "2D" && o[2] === "3NT") return C2_3NT;
      if (n >= 4 && o[1] === "2D" && o[2] === "3NT") return C2_3NT_FORTS(o.slice(3));
      return null;
    }
    if (/^2[DHS]$/.test(o0)) {
      const X = str(o0);
      if (n === 1) return W2R(X);
      if (n === 2 && o[1] === bid(3, X)) return W2_ACC(X);
      if (n === 2 && isBid(o[1]) && str(o[1]) < 4 && str(o[1]) !== X && lvl(o[1]) <= 3) return W2_NYFARG(X, str(o[1]));
      return null;
    }
    // Svar på partnerns spärröppning på trenivån (bokjämförelse B11-2): utgång med styrka, annars pass
    if (/^3[CDHS]$/.test(o0) && n === 1) {
      const X = str(o0), others = [0, 1, 2, 3].filter((t) => t !== X);
      return [
        K("SP3-4M", bid(4, X), (h) => X >= 2 && (h.hp >= 16 || (h.hp >= 14 && h.len[X] >= 2)), { pts: [14, 37], signoff: true }, `4${S_(X)}: utgång – styrka nog mittemot spärren (partnerns långa färg ger stick).`),
        K("SP3-NY", (h, S) => { const c = [3, 2].filter((t) => t !== X && h.len[t] >= 5 && S.ok(bid(3, t))); return c.length ? bid(3, c[0]) : null; },
          (h) => h.hp >= 14, (c) => ({ pts: [14, 37], len: len(str(c), 5), force: "R" }), (h, S, c) => `${pretty(c)}: egen femkortsfärg och 14+ hp – krav, öppnaren stöder med tre kort.`, (c) => /^3[HS]$/.test(c) && str(c) !== X),
        // 3NT kräver ingång till partnerns långa lågfärg (honnör eller trekortsstöd); annars 5 i lågfärgen (bokjämförelse D teori 11 k–l)
        K("SP3-5m", bid(5, X), (h) => X < 2 && h.hp >= 15 && h.len[X] >= 2 && h.len[X] <= 2 && h.top3(X) === 0, { pts: [15, 37], signoff: true }, `5${S_(X)}: utgång – egna snabbstick plus partnerns långa färg; utan ingång till partnerns hand går 3NT inte.`),
        K("SP3-3NT", "3NT", (h) => X < 2 && h.hp >= 15 && (h.top3(X) >= 1 || h.len[X] >= 3) && others.every((t) => h.stopper(t)), { pts: [15, 37], signoff: true }, "3NT: 15+ hp och håll i de andra färgerna – partnerns lågfärg ger stick."),
        K("SP3-PASS", "Pass", () => true, {}, "Pass: spärren är ett slutbud utan stora värden mittemot."),
      ];
    }
    if (/^[34][CDHS]$/.test(o0) && n === 2 && isBid(o[1])) {
      const c = o[1], L = lvl(c), s = str(c);
      const game = c === "3NT" || L >= 6 || (L === 4 && s >= 2) || (L === 5 && s < 4);
      if (game && c !== "4NT") return [K("SP-SLUTBUD-PASS", "Pass", () => true, {}, "Pass: partnern har bestämt kontraktet efter spärren.")];
    }
    return null;
  }

  /* ---------- Sangsystemets fortsättningar ---------- */
  const QUANT = (b) => [
    K("KVANT-JA", "6NT", (h) => (b === 1 ? h.hp >= 17 || (h.hp === 16 && (h.len.some((l) => l >= 5) || controls(h) >= 5 || (h.shape === "4432" && h.tens() >= 2))) : h.hp >= 21),
      { signoff: true }, "6NT: accepterar den kvantitativa inviten."),
    K("KVANT-NEJ", "Pass", () => true, {}, "Pass: avslår den kvantitativa inviten."),
  ];
  function STAY_R(b, lo, hi, ansS) {
    const fitM = (h) => ansS >= 2 && h.len[ansS] >= 4;
    const st = (h) => h.stp(ansS, 4);
    return [
      K("ST-R-SLAM", "4NT", (h) => fitM(h) && st(h) + lo >= (ansS === 3 ? 29 : 32) && h.hp + lo >= 28, { ask: true, trump: ansS }, "4NT: essfråga – fit och slamvärden."),
      // OSTÖRD sida 20: 4M med 4+ stöd och 10–15 stp, 3M med 8–9 stp
      K("ST-R-UTGANG", bid(4, ansS), (h) => fitM(h) && (b === 1 ? st(h) >= 10 : st(h) + lo >= 26), { signoff: true, len: len(ansS, 4) }, `${pretty(bid(4, ansS))}: fyrkortsfit och utgångsstyrka.`),
      K("ST-R-INVIT", bid(3, ansS), (h) => fitM(h) && b === 1 && st(h) >= 8, { invite: true, pts: [26 - hi, 25 - lo], len: len(ansS, 4) }, `${pretty(bid(3, ansS))}: fyrkortsfit och invit.`),
      // OSTÖRD sida 20: 1NT–2♣–2♦–2♥/2♠ = 5–4 i högfärgerna, 7–9 hp, naturlig invit
      K("ST-R-SVAG54", (h) => bid(2, h.len[3] >= 5 ? 3 : 2), (h) => b === 1 && ansS === 1 && h.hp <= 9 && Math.max(h.len[2], h.len[3]) >= 5 && Math.min(h.len[2], h.len[3]) >= 4,
        (c) => ({ invite: true, pts: [7, 9], len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: femkortsfärg och fyra i andra högfärgen, 7–9 hp – invit.`, (c) => b === 1 && ansS === 1 && (c === "2H" || c === "2S")),
      K("ST-R-5HO-UK", (h, S) => { const m = [3, 2].find((m) => h.len[m] >= 5 && m !== ansS); return m == null ? null : ansS === 1 ? bid(3, m) : S.cheapest(m); }, (h) => h.hp + lo >= 25,
        (c) => ({ gf: true, len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: femkortsfärg och utgångskrav.`, (c) => isBid(c) && str(c) >= 2 && str(c) < 4),
      K("ST-R-6NT", "6NT", (h) => h.hp + lo >= 32, { signoff: true }, "6NT: tillsammans minst 32 hp."),
      K("ST-R-3NT", "3NT", (h) => h.hp + (b === 2 ? hi : lo) >= 25, { pts: [25 - lo, 31 - lo] }, "3NT: utgångsstyrka utan fit."),
      K("ST-R-2NT", "2NT", (h) => b === 1 && h.hp + hi >= 25, { pts: [25 - hi, 24 - lo], invite: true }, "2NT: invit utan fit."),
      K("ST-R-PASS", "Pass", () => true, {}, "Pass."),
    ];
  }
  function STAY_O(b, lo, hi, ansS, r2) {
    // Efter 1NT: 15 hp avslår, 16–17 hp accepterar (OSTÖRD sida 21, tabellerna "OH efter 2NT-invit")
    const accept = (h, S) => (b === 1 ? h.hp >= 16 : h.hp + (S.his.pts[0] + S.his.pts[1]) / 2 >= 25);
    if (r2 === "2NT" || r2 === "3NT") return [
      K("ST-O-SPADER", (h, S) => (r2 === "3NT" || accept(h, S) ? "4S" : "3S"), (h) => ansS === 2 && h.len[3] >= 4, { len: len(3, 4) },
        (h, S, c) => `${pretty(c)}: partnern har visat fyra spader – vi har spaderfit.`, (c) => c === "3S" || c === "4S"),
      K("ST-O-ACC", "3NT", (h, S) => r2 === "2NT" && accept(h, S), { signoff: true }, "3NT: accepterar inviten."),
      K("ST-O-PASS", "Pass", () => true, {}, "Pass."),
    ];
    if (isBid(r2) && lvl(r2) === 3 && str(r2) === ansS) return [
      K("ST-O-ACC-M", bid(4, ansS), (h, S) => h.stp(ansS, 4) + (S.his.pts[0] + S.his.pts[1]) / 2 >= 26, { signoff: true }, "Accepterar inviten."),
      K("ST-O-AVSLAG", "Pass", () => true, {}, "Avslår inviten."),
    ];
    if (isBid(r2) && str(r2) >= 2 && str(r2) < 4 && b === 1 && ansS === 1 && lvl(r2) === 2)
      return [
        K("ST-O-54-UTG", bid(4, str(r2)), (h) => h.hp >= 16 && h.len[str(r2)] >= 3, { signoff: true }, "Accepterar inviten med trekortsstöd och 16–17 hp."),
        K("ST-O-54-3NT", "3NT", (h) => h.hp >= 16, { signoff: true }, "3NT: accepterar inviten utan stöd."),
        K("ST-O-PASS-SVAG", "Pass", () => true, {}, "Pass: minimum – avslår inviten."),
      ];
    if (isBid(r2) && str(r2) >= 2 && str(r2) < 4 && str(r2) !== ansS && lvl(r2) <= 3) {
      const M = str(r2);
      return [
        K("ST-O-STOD5", bid(4, M), (h) => h.len[M] >= 3, { signoff: true }, `4${S_(M)}: trekortsstöd till partnerns femkortsfärg.`),
        K("ST-O-3NT", "3NT", () => true, { signoff: true }, "3NT: inget stöd."),
      ];
    }
    return [K("ST-O-PASS", "Pass", (h, S) => !S.forced, {}, "Pass.")];
  }
  function TRF_R(b, lo, hi, M, superacc) {
    if (superacc) return null;
    const side = (h) => [0, 1, 2, 3].filter((s) => s !== M && h.len[s] >= 4);
    return [
      K("TRF-R-SLAM", "4NT", (h) => h.len[M] >= 6 && h.stp(M, 2) + lo >= (M === 3 ? 29 : 32) && h.hp + lo >= 28, { ask: true, trump: M }, "4NT: essfråga – sexkortsfärg och slamvärden."),
      K("TRF-R-4M", bid(4, M), (h) => h.len[M] >= 6 && h.stp(M, 2) + lo >= 25, // 6+ högfärg: stp (OSTÖRD sida 21: 10–15 stp)
        { signoff: true, len: len(M, 6) }, `4${S_(M)}: sexkortsfärg och utgångsstyrka – slutbud.`),
      K("TRF-R-NYFARG", (h, S) => { const s = side(h); const c = s.length ? S.cheapest(pickSuit(h, s)) : null; return c && lvl(c) <= 3 ? c : null; }, (h) => h.hp + lo >= 25 && !h.balanced,
        (c) => ({ gf: true, len: len(str(c), 4) }), (h, S, c) => `${pretty(c)}: ny färg – utgångskrav med minst 5–4.`, (c) => isBid(c) && str(c) < 4 && str(c) !== M && lvl(c) <= 3),
      K("TRF-R-3NT", "3NT", (h) => h.hp + lo >= 25, { pts: [25 - lo, 31 - lo], len: len(M, 5, 5) }, `3NT: exakt fem ${NAME[M]} och utgångsstyrka – öppnaren väljer.`),
      K("TRF-R-3M", bid(3, M), (h) => b === 1 && h.len[M] >= 6 && h.stp(M, 2) + hi >= 25, { pts: [25 - hi, 24 - lo], invite: true, len: len(M, 6) }, `3${S_(M)}: invit med sexkortsfärg.`),
      K("TRF-R-2NT", "2NT", (h) => b === 1 && h.hp + hi >= 25, { pts: [25 - hi, 24 - lo], invite: true, len: len(M, 5, 5) }, `2NT: invit med exakt fem ${NAME[M]}.`),
      K("TRF-R-PASS", "Pass", () => true, { pts: [0, 24 - hi] }, "Pass: svag hand, spelar hellre trumf än sang."),
    ];
  }
  function TRF_O(b, M, r2) {
    const acc = (h, S) => (b === 1 ? h.hp >= 16 : h.hp + (S.his.pts[0] + S.his.pts[1]) / 2 >= 25);
    if (r2 === "2NT") return [
      K("TRF-O-4M", bid(4, M), (h, S) => h.len[M] >= 3 && acc(h, S), { signoff: true }, `4${S_(M)}: trekortsstöd och accept.`),
      K("TRF-O-3M", bid(3, M), (h) => h.len[M] >= 3, { signoff: true }, `3${S_(M)}: trekortsstöd, avslår inviten.`),
      K("TRF-O-3NT", "3NT", (h, S) => acc(h, S), { signoff: true }, "3NT: dubbelton och accept."),
      K("TRF-O-PASS", "Pass", () => true, {}, "Pass: dubbelton och minimum."),
    ];
    if (r2 === "3NT") return [
      K("TRF-O-4M-3NT", bid(4, M), (h) => h.len[M] >= 3, { signoff: true }, `4${S_(M)}: trekortsstöd – högfärgsutgång före 3NT.`),
      K("TRF-O-PASS", "Pass", () => true, {}, "Pass: dubbelton."),
    ];
    if (r2 === bid(3, M)) return [
      K("TRF-O-ACC6", bid(4, M), (h, S) => acc(h, S), { signoff: true }, "Accepterar inviten."),
      K("TRF-O-PASS", "Pass", () => true, {}, "Avslår inviten."),
    ];
    return null;
  }
  const C2_3NT = [
    K("2C3NT-OVERF", (h) => { const m = [3, 2].find((m) => h.len[m] >= 5); return m == null ? null : m === 2 ? "4D" : "4H"; }, (h) => h.hp >= 4 && h.hp <= 6,
      (c) => ({ len: len(c === "4D" ? 2 : 3, 5), art: true }), (h, S, c) => `${pretty(c)}: överföring till femkorts ${c === "4D" ? "hjärter" : "spader"}.`, (c) => c === "4D" || c === "4H"),
    K("2C3NT-STAYMAN", "4C", (h) => h.hp >= 4 && h.hp <= 6 && (h.len[2] >= 4 || h.len[3] >= 4), { art: true }, "4♣: Stayman."),
    K("2C3NT-4NT", "4NT", (h) => h.hp >= 4 && h.hp <= 6, { ask: true, trump: 4 }, "4NT: essfråga utan fastställd trumf (sangskalan)."),
    K("2C3NT-7NT", "7NT", (h) => h.hp >= 11, { signoff: true }, "7NT: tillsammans minst 36 hp."),
    K("2C3NT-6NT", "6NT", (h) => h.hp >= 7, { signoff: true }, "6NT: tillsammans minst 32 hp."),
    K("2C3NT-PASS", "Pass", () => true, {}, "Pass: 0–3 hp."),
  ];

  /** Fortsättning efter 2♣–2♦–3NT–4♣/4♦/4♥ (Stayman och överföringar på fyrnivån). */
  function C2_3NT_FORTS(r) {
    const m = r.length;
    if (m === 1 && r[0] === "4C") return [
      K("2C3NT-ST-4H", "4H", (h) => h.len[2] >= 4, { len: len(2, 4) }, "4♥: fyra hjärter (kan också ha fyra spader)."),
      K("2C3NT-ST-4S", "4S", (h) => h.len[3] >= 4, { len: len(3, 4) }, "4♠: fyra spader, inte fyra hjärter."),
      K("2C3NT-ST-4D", "4D", () => true, { art: true, len: len(2, 0, 3) }, "4♦: ingen fyrkortshögfärg."),
    ];
    if (m === 1 && (r[0] === "4D" || r[0] === "4H")) {
      const M = r[0] === "4D" ? 2 : 3;
      return [K("2C3NT-TRF-KOMPL", bid(4, M), () => true, {}, `4${S_(M)}: fullföljer överföringen.`)];
    }
    if (m === 2 && r[0] === "4C") {
      const fit = (h) => (r[1] === "4H" && h.len[2] >= 4) || (r[1] === "4S" && h.len[3] >= 4);
      if (r[1] === "4H") return [
        K("2C3NT-ST-PASS", "Pass", (h) => h.len[2] >= 4, { signoff: true }, "Pass: fit i hjärter – utgång räcker."),
        K("2C3NT-ST-4S", "4S", (h) => h.len[3] >= 4, { signoff: true, len: len(3, 4) }, "4♠: fyra spader – öppnaren väljer."),
        K("2C3NT-ST-4NT", "4NT", () => true, { signoff: true }, "4NT: ingen fit – slutbud."),
      ];
      return [
        K("2C3NT-ST-PASS", "Pass", fit, { signoff: true }, "Pass: fit – utgång räcker."),
        K("2C3NT-ST-4NT", "4NT", () => true, { signoff: true }, "4NT: ingen fit – slutbud."),
      ];
    }
    if (m === 2) return [K("2C3NT-TRF-PASS", "Pass", () => true, {}, "Pass: 4–6 hp, utgång räcker.")];
    if (m === 3 && r[2] === "4S") return [
      K("2C3NT-4S-PASS", "Pass", (h) => h.len[3] >= 4, {}, "Pass: fit i spader."),
      K("2C3NT-4S-4NT", "4NT", () => true, { signoff: true }, "4NT: ingen spaderfit – slutbud."),
    ];
    if (m === 3) return [K("2C3NT-SLUT-PASS", "Pass", () => true, {}, "Pass: slutbud.")];
    if (m === 4) return [K("2C3NT-SLUT-PASS", "Pass", () => true, {}, "Pass: slutbud.")];
    return null;
  }


  Object.assign(B, { C2R, C2_3NT, C2_3NT_FORTS, C2_OH, C2_RR, NT, OH_1NT, OH_1o1, OH_2o1, OPEN, QUANT, R1, STAY_O, STAY_R, STEN, TRF_O, TRF_R, W2R, W2_ACC, W2_NYFARG, ostordNode });
})(typeof self !== "undefined" ? self : this);
