/* OSTÖRD – budgivning när motståndarna bara passar. Jonas system (OSTÖRD v14) med hans val från Nordisk Standard
   (höjningar 6–9/10–12, 2♣ med 2♦-väntbud och Herbert, inga svaga hopp i svar, naturligt efter 1NT med inkliv).

   Varje beslutsnod är en lista kandidater i prioritetsordning. Samma kandidat används åt två håll:
     - välja bud: första kandidat vars villkor handen uppfyller (och som är lagligt)
     - tolka bud: vad partnerns bud visar (poängintervall, längder, krav) – utan att se handen.
   Finns ingen specifik regel används MÅLVAL (TOTAL_MIN/TOTAL_MAX mot målgränserna 25/26/28/29/32/36).
   Varje utfall bär regel-ID och en kort förklaring, så att kommentarer kan byggas direkt från motorn. */
(function (root) {
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.BidCore;
  const { STRAINS, SYM, NAME, hand, parseCall, bid, rankOf, isBid, pretty, sideOf, nextSeat, partnerOf, auctionInfo, unknown, narrow, legal } = C;

  const GOAL = (s) => (s === 4 ? 25 : s >= 2 ? 26 : 28);
  const GAMELVL = (s) => (s === 4 ? 3 : s >= 2 ? 4 : 5);
  const lvl = (c) => +c[0];
  const str = (c) => STRAINS.indexOf(c.slice(1));
  const S_ = (s) => SYM[s];
  const MAJ = [2, 3];

  /* ---------- Kandidater ---------- */
  /** id, bud (sträng eller (h,S)=>bud), villkor, vad budet visar, förklaring, {can} för dynamiska bud */
  const K = (id, call, when, shows, text, can) => ({ id, call, when, shows, text, can });
  const fixed = (c) => (call) => call === c;

  function choose(list, h, S) {
    for (const k of list) {
      if (!k.when(h, S)) continue;
      const c = typeof k.call === "function" ? k.call(h, S) : k.call;
      if (!c || !S.ok(c)) continue;
      if (S.blockNT && /^[1-3]NT$/.test(c) && !/STENBERG|ESSFRAGA|STAYMAN|OVERFOR/.test(k.id) && !S.blockNT(h)) continue;
      return { call: c, id: k.id, text: typeof k.text === "function" ? k.text(h, S, c) : k.text, shows: typeof k.shows === "function" ? k.shows(c, S) : k.shows };
    }
    return null;
  }
  function interpret(list, call, S) {
    for (const k of list) {
      const m = typeof k.call === "string" ? k.call === call : k.can ? k.can(call, S) : false;
      if (m) return { id: k.id, shows: typeof k.shows === "function" ? k.shows(call, S) : k.shows };
    }
    return null;
  }

  /* ---------- Hjälp ---------- */
  /** Färgval vid öppning och svar: längsta; vid två 5+ högsta; vid flera 4-kort lägsta. */
  function pickSuit(h, suits) {
    if (!suits.length) return null;
    const max = Math.max(...suits.map((s) => h.len[s]));
    const top = suits.filter((s) => h.len[s] === max);
    return max >= 5 ? Math.max(...top) : Math.min(...top);
  }
  const controls = (h) => [0, 1, 2, 3].reduce((a, s) => a + (h.has(s, "A") ? 2 : 0) + (h.has(s, "K") ? 1 : 0), 0);
  const len = (s, a, b = 13) => ({ [s]: [a, b] });

  /* =====================================================================
     Nod: öppningsbud (OSTÖRD Nod 1)
     ===================================================================== */
  /** Öppningsfärg enligt OSTÖRD: längsta färg; två 5/6-kortsfärger → högsta; flera fyrkortsfärger → ♥, ♠, sedan ♣/♦ med flest hp
   *  (lika: högsta honnör stegvis, sedan ♣). 4–4–4–1 → lägsta fyrkortsfärgen. */
  function openSuit(h) {
    const max = Math.max(...h.len), c = [0, 1, 2, 3].filter((s) => h.len[s] === max);
    if (max >= 5 || c.length === 1) return c[c.length - 1];
    if (h.shape === "4441") return c[0];
    if (c.includes(2)) return 2;
    if (c.includes(3)) return 3;
    if (h.hpS[0] !== h.hpS[1]) return h.hpS[0] > h.hpS[1] ? 0 : 1;
    for (const r of "AKQJ") { const a = h.has(0, r), b = h.has(1, r); if (a !== b) return a ? 0 : 1; }
    return 0;
  }
  const OPEN = [
    K("O-1NT", "1NT", (h) => h.balanced && h.hp >= 15 && h.hp <= 17, { pts: [15, 17], bal: true }, "1NT: 15–17 hp och balanserad hand (har alltid företräde, även med femkortshögfärg)."),
    K("O-2NT", "2NT", (h) => h.balanced && h.hp >= 20 && h.hp <= 21, { pts: [20, 21], bal: true }, "2NT: 20–21 hp och balanserad hand."),
    K("O-2C", "2C", (h) => (h.balanced && h.hp >= 22) || (!h.balanced && h.hp >= 20), { pts: [20, 37], gf: true, force: "R" },
      (h) => (h.balanced ? "2♣: 22+ hp och balanserad hand." : "2♣: 20+ hp med obalanserad hand – utgångskrav.")),
    K("O-4", (h) => { const s = [3, 2, 1, 0].find((s) => h.len[s] >= 8 || (h.len[s] === 7 && h.len.some((l, t) => t !== s && l >= 4))); return s == null ? null : bid(4, s); },
      (h) => h.hp >= 6 && h.hp <= 10, (c) => ({ pts: [6, 10], len: len(str(c), 7) }),
      (h, S, c) => `${pretty(c)}: spärr, 6–10 hp med åttakortsfärg eller 7–4.`, (c) => /^4[CDHS]$/.test(c)),
    K("O-3", (h) => { const s = [3, 2, 1, 0].find((s) => h.len[s] === 7 && h.top3(s) >= 2); return s == null ? null : bid(3, s); },
      (h) => h.hp >= 6 && h.hp <= 10, (c) => ({ pts: [6, 10], len: len(str(c), 7, 7) }),
      (h, S, c) => `${pretty(c)}: spärr, 6–10 hp och sjukortsfärg med minst två av ess, kung, dam.`, (c) => /^3[CDHS]$/.test(c)),
    K("O-SVAG2", (h) => {
      const s = [3, 2, 1].find((s) => h.len[s] === 6 && h.top3(s) >= 2 && [2, 3].every((m) => m === s || h.len[m] < 4));
      return s == null ? null : bid(2, s);
    }, (h) => h.hp >= 6 && h.hp <= 10, (c) => ({ pts: [6, 10], len: len(str(c), 6, 6) }),
      (h, S, c) => `${pretty(c)}: svag tvåa, 6–10 hp och exakt sexkortsfärg med minst två av ess, kung, dam.`, (c) => /^2[DHS]$/.test(c)),
    K("O-1F", (h) => bid(1, openSuit(h)), (h) => h.hp >= 12 && h.hp <= 19,
      (c) => ({ pts: [12, 19], len: len(str(c), 4) }),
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
        (h) => h.len[X] >= 6, (c) => ({ pts: lvl(c) === 2 ? [12, 14] : c === "3NT" || lvl(c) === 4 ? [18, 19] : X >= 2 ? [15, 17] : [15, 19], len: len(X, 6) }),
        (h, S, c) => `${pretty(c)}: sexkortsfärg, ${h.hp <= 14 ? "12–14" : h.hp <= 17 ? "15–17" : "18–19"} hp.`,
        (c) => c === bid(2, X) || c === bid(3, X) || c === bid(4, X)),
      K("OH3-LAGRE", (h) => { const s = lower.filter((s) => h.len[s] >= 4); return s.length ? bid(h.hp >= 18 ? 3 : 2, pickSuit(h, s)) : null; },
        (h) => h.len[X] >= 5 || h.shape === "4441", (c) => ({ pts: lvl(c) === 3 ? [18, 19] : [12, 17], len: { [X]: [4, 13], [str(c)]: [4, 13] }, force: lvl(c) === 3 ? "R" : null }),
        (h, S, c) => `${pretty(c)}: tvåfärgshand, ${lvl(c) === 3 ? "18–19 hp (hopp, rondkrav)" : "12–17 hp"}.`, (c) => lower.includes(str(c)) && lvl(c) <= 3),
      K("OH3-1NT", "1NT", (h) => h.hp <= 14, { pts: [12, 14], len: len(Y, 0, 3) }, "1NT: 12–14 hp och balanserad hand utan stöd."),
      K("OH3-RESERV-OMBUD5", bid(2, X), () => true, { pts: [12, 17], len: len(X, 5) }, `2${S_(X)}: femkortsfärg utan annat passande bud (kompletterad logik, NS s.3).`),
    ];
  }

  /* ---------- Nod: öppnaren efter 1X–1NT ---------- */
  function OH_1NT(X) {
    const lower = [0, 1, 2, 3].filter((s) => s < X), higher = [0, 1, 2, 3].filter((s) => s > X);
    const stopRest = (h) => [0, 1, 2, 3].filter((s) => s !== X).every((s) => h.stopper(s));
    return [
      K("OH4-OMBUD", (h) => (h.hp <= 14 ? bid(2, X) : h.hp <= 17 ? bid(3, X) : X >= 2 ? bid(4, X) : stopRest(h) ? "3NT" : bid(3, X)),
        (h) => h.len[X] >= 6, (c) => ({ pts: lvl(c) === 2 ? [12, 14] : lvl(c) === 3 && c !== "3NT" ? (X >= 2 ? [15, 17] : [15, 19]) : [18, 19], len: len(X, 6) }),
        (h, S, c) => `${pretty(c)}: sexkortsfärg.`, (c) => c === bid(2, X) || c === bid(3, X) || c === bid(4, X)),
      K("OH4-REVERSE", (h) => { const s = higher.filter((s) => h.len[s] >= 4); return s.length ? bid(2, pickSuit(h, s)) : null; },
        (h) => h.len[X] >= 5 && h.hp >= 16, (c) => ({ pts: [16, 19], len: { [X]: [5, 13], [str(c)]: [4, 13] }, force: "R" }),
        "Stigande budgivning (reverse): 16+ hp och minst 5–4 – rondkrav.", (c) => lvl(c) === 2 && higher.includes(str(c))),
      K("OH4-LAGRE", (h) => { const s = lower.filter((s) => h.len[s] >= 4); return s.length ? bid(h.hp >= 18 ? 3 : 2, pickSuit(h, s)) : null; },
        (h) => h.len[X] >= 5, (c) => ({ pts: lvl(c) === 3 ? [18, 19] : [12, 17], len: { [X]: [5, 13], [str(c)]: [4, 13] }, force: lvl(c) === 3 ? "R" : null }),
        (h, S, c) => `${pretty(c)}: tvåfärgshand${lvl(c) === 3 ? ", 18–19 hp (hopp)" : ", 12–17 hp"}.`, (c) => lower.includes(str(c))),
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
      K("NT-STAYMAN-54", stay, (h) => h.len[2] >= 4 && h.len[3] >= 4 && Math.max(h.len[2], h.len[3]) >= 5 && (h.hp + hi >= 25 || (b === 1 && h.hp >= 7)),
        { pts: [b === 1 ? 7 : 25 - hi, 37], force: "R", art: true }, `${pretty(stay)}: Stayman – frågar efter fyrkortshögfärg (5–4 i högfärgerna).`),
      K("NT-OVERFORING", (h) => { const m = h.len[3] >= 5 && h.len[3] >= h.len[2] ? 3 : h.len[2] >= 5 ? 2 : null; return m == null ? null : m === 2 ? trH : trS; }, () => true,
        (c) => ({ len: len(c === trH ? 2 : 3, 5), art: true, force: "R" }),
        (h, S, c) => `${pretty(c)}: överföring – minst femkorts ${c === trH ? "hjärter" : "spader"}.`, (c) => c === trH || c === trS),
      K("NT-STAYMAN", stay, (h) => (h.len[2] >= 4 || h.len[3] >= 4) && h.hp + hi >= 25, { pts: [25 - hi, 37], force: "R", art: true },
        `${pretty(stay)}: Stayman – frågar efter fyrkortshögfärg.`),
      K("NT-7NT", "7NT", (h) => h.hp + lo >= 36 && h.len.every((l) => l >= 2), { pts: [36 - lo, 37], signoff: true }, "7NT: tillsammans minst 36 hp."),
      K("NT-6NT", "6NT", (h) => h.hp + lo >= 32 && h.len.every((l) => l >= 2), { pts: [32 - lo, 35 - lo], signoff: true }, "6NT: tillsammans minst 32 hp."),
      K("NT-4NT-KVANT", "4NT", (h) => (b === 1 && h.hp === 16) || (b === 2 && h.hp === 11), { pts: b === 1 ? [16, 16] : [11, 11], quant: true },
        "4NT: kvantitativ invit till 6NT."),
      K("NT-3NT", "3NT", (h) => h.hp + lo >= 25, { pts: [25 - lo, 31 - lo], signoff: true }, "3NT: tillsammans minst 25 hp – slutbud."),
      K("NT-3LAG", (h) => { const s = [1, 0].find((s) => h.len[s] >= 6 && h.top3(s) >= 2); return s == null ? null : bid(3, s); },
        (h) => b === 1 && h.hp + hi >= 25, (c) => ({ pts: [25 - hi, 24 - lo], len: len(str(c), 6), invite: true }),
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
      K("NT-SUPERACC", bid(3, M), (h) => b === 1 && h.hp >= 16 && h.len[M] >= 4, { pts: [16, 17], len: len(M, 4), invite: true },
        `${pretty(bid(3, M))}: superaccept – 16–17 hp och fyrkortsstöd.`),
      K("NT-FULLFOLJ", bid(b + 1, M), () => true, { len: len(M, 2) }, `${pretty(bid(b + 1, M))}: fullföljer överföringen.`),
    ];
    return { R, ANS, COMPL, stay, trH, trS };
  }

  /* =====================================================================
     Stark 2♣ med 2♦-väntbud och Herbertavslag (Nordisk Standard)
     ===================================================================== */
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

  /* =====================================================================
     Slammodul (profil EGEN, version 1 – essfrågan; kungfrågan läggs till senare)
     Trumf: 5♣ 0/3, 5♦ 1/4, 5♥ 2 med trumfdam, 5♠ 2 utan. Sang: 5♣ 0/4, 5♦ 1, 5♥ 2, 5♠ 3.
     ===================================================================== */
  function answerAsk(h, S) {
    const tr = S.side.trump;
    if (tr != null && tr < 4) {
      const kc = h.keycards(tr), q = h.has(tr, "Q");
      const c = kc === 0 || kc === 3 ? "5C" : kc === 1 || kc === 4 ? "5D" : q ? "5H" : "5S";
      return { call: c, id: "SLAM-SVAR", text: `${pretty(c)}: svar på essfrågan med ${NAME[tr]} som trumf.`, shows: { resp: c } };
    }
    const a = h.aces(), c = ["5C", "5D", "5H", "5S", "5C"][a];
    return { call: c, id: "SLAM-SVAR-NT", text: `${pretty(c)}: svar på essfrågan utan fastställd trumf.`, shows: { resp: c } };
  }
  function afterAnswer(h, S) {
    const tr = S.side.trump, resp = S.side.resp, isT = tr != null && tr < 4;
    const own = isT ? h.keycards(tr) : h.aces();
    const opts = isT ? { "5C": [0, 3], "5D": [1, 4], "5H": [2], "5S": [2] }[resp] : { "5C": [0, 4], "5D": [1], "5H": [2], "5S": [3] }[resp];
    const total = isT ? 5 : 4;
    const fits = opts.filter((v) => own + v <= total);
    const pa = fits.length ? (S.his.pts[0] >= 10 ? Math.max(...fits) : Math.min(...fits)) : opts[0];
    const missing = total - own - pa;
    const strain = isT ? tr : 4;
    const E = isT ? h.stp(tr, S.his.len[tr][0]) : h.hp;
    const Tmin = E + S.his.pts[0];
    const haveQ = isT && (h.has(tr, "Q") || resp === "5H");
    const out = (c, txt) => ({ call: c, id: "SLAM-BESLUT", text: txt, shows: { slamEnd: true, signoff: true } });
    if (missing >= 2 || Tmin < 32) {
      const stop = isT ? bid(5, tr) : "5NT";
      if (S.last && bid(S.last.level, S.last.strain) === stop) return out("Pass", `pass: ${missing >= 2 ? `vi saknar ${missing} ${isT ? "nyckelkort" : "ess"}` : "för lite styrka för slam"} – partnerns svar är rätt slutkontrakt.`);
      if (S.ok(stop)) return out(stop, `${pretty(stop)}: ${missing >= 2 ? `vi saknar ${missing} ${isT ? "nyckelkort" : "ess"}` : "för lite styrka för slam"} – stannar.`);
      return out(bid(6, strain), `${pretty(bid(6, strain))}: kan inte stanna lägre.`);
    }
    if (missing === 0 && Tmin >= 36 && (!isT || haveQ)) return out(bid(7, strain), `${pretty(bid(7, strain))}: alla ${isT ? "nyckelkort och trumfdamen" : "ess"} och minst 36 poäng.`);
    return out(bid(6, strain), `${pretty(bid(6, strain))}: ${missing ? "ett ess saknas" : "alla ess finns"} och minst 32 poäng – lillslam.`);
  }

  /* =====================================================================
     MÅLVAL – deterministisk reserv med TOTAL_MIN / TOTAL_MAX
     ===================================================================== */
  /** Fastställd trumf enligt det båda vet: färg där visade minimilängder ger minst 8 kort. */
  function publicTrump(S) {
    const c = [3, 2, 1, 0].filter((s) => S.mine.len[s][0] + S.his.len[s][0] >= 8);
    return c.length ? c.sort((a, b) => (S.mine.len[b][0] + S.his.len[b][0]) - (S.mine.len[a][0] + S.his.len[a][0]) || b - a)[0] : null;
  }
  function chooseStrain(h, S) {
    const his = S.his;
    const fits = [0, 1, 2, 3].filter((s) => h.len[s] + his.len[s][0] >= 8);
    const tot = (s) => h.len[s] + his.len[s][0];
    const maj = fits.filter((s) => s >= 2).sort((a, b) => tot(b) - tot(a) || b - a);
    if (maj.length) return maj[0];
    const own6 = [3, 2].filter((s) => h.len[s] >= 6 && his.len[s][1] >= 2 && !S.hisSuits().some((t) => t !== s && t >= 2 && his.len[t][0] >= 5 && h.len[t] >= 3));
    if (own6.length) return own6[0];
    // Partnern har bjudit naturlig sang i ostörd budgivning: räkna med håll i de objudna färgerna
    const paNT = !S.oppSuits.length && S.tl.some((x) => x.we && x.seat !== S.me && /^[1-3]NT$/.test(x.call)) && !(S.his.art);
    const ntOK = [0, 1, 2, 3].every((s) => h.len[s] >= 4 || his.len[s][0] >= 4 || h.stopper(s) || paNT) && h.len.every((l, s) => l >= 2 || his.len[s][0] >= 4)
      && (!S.blockNT || S.blockNT(h));
    if (ntOK) return 4;
    const mi = fits.filter((s) => s < 2).sort((a, b) => tot(b) - tot(a) || b - a);
    return mi.length ? mi[0] : null;
  }

  function malval(h, S) {
    const comp = S.interf || S.theyOpened;
    if (comp) {
      const c = competitive(h, S); if (c) return c;
      // Partnern har inte bjudit något: inga fria bud på partnerns okända styrka
      const paBid = S.tl.some((x) => x.we && x.seat !== S.me && x.call !== "Pass");
      if (S.theyOpened && !paBid && !S.forced) return { call: "Pass", id: "MH-PASS-TYST-PARTNER", text: "pass: partnern har inte visat något, och inget bud passar handen.", shows: {}, status: "MÅLVAL" };
    }
    const his = S.his;
    let strain = chooseStrain(h, S);
    // Svar på invit sker i den inviterade benämningen
    if (S.paInvite && S.last && !S.theirs) {
      const t = S.last.strain;
      if (t === 4 || h.len[t] + his.len[t][0] >= 8 || (h.len[t] >= 2 && his.len[t][0] >= 6)) strain = t;
    }
    const E = strain != null && strain < 4 ? h.stp(strain, his.len[strain][0]) : h.hp;
    const Pmin = his.pts[0], Pmax = comp ? Math.min(his.pts[1], his.pts[0] + 8) : his.pts[1];
    const Tmin = E + Pmin, Tmax = E + Pmax;
    const g = strain == null ? 25 : GOAL(strain);
    const cur = S.theirs ? null : S.last;
    const atGame = S.theirs ? S.last.level >= 5 : cur && cur.level >= GAMELVL(cur.strain);
    const must = (S.forced && !S.lastWasPass) || (S.gf && !atGame && !S.theirs);
    const R = (call, id, why) => ({ call, id, text: `${pretty(call)}: ${why}`, shows: interpMalval(call, S).shows, status: "MÅLVAL" });
    const unit = strain != null && strain < 4 ? "stp" : "hp";
    const sum = Tmax - Tmin > 15 ? `tillsammans minst ${Tmin} ${unit}` : `tillsammans ${Tmin}–${Tmax} ${unit}`;

    // Partnern har avslutat – respektera slutbudet
    if (S.paSignoff && cur && !must) return R("Pass", "MALVAL-RESPEKT-SLUTBUD", "partnern har gjort ett slutbud.");

    // Slam: essfråga när trumfen är fastställd och vi alltid kan stanna säkert efter svaret
    if (strain != null && Tmin >= 29) {
      const tr = publicTrump(S);
      const needKc = [3, 2, 2, 0][strain];
      // Med 29–31 kan vi bara fråga när alla svar går att stanna i (spader); annars krävs 32 (kompletterad logik, v1)
      // Slam kräver också verklig styrka: minst 28 hp tillsammans (kompletterad logik – stödpoäng kan annars blåsa upp en svag hand)
      const hpOK = h.hp + Pmin >= 28;
      if (strain < 4 && tr === strain && !S.side.asked && S.ok("4NT") && h.keycards(strain) >= needKc && (strain === 3 || Tmin >= 32) && hpOK)
        return { call: "4NT", id: "SLAM-ESSFRAGA", text: `4NT: essfråga med ${NAME[strain]} som trumf – ${sum}, slam kan finnas.`, shows: { ask: true, trump: strain } };
      const margin = strain < 4 && tr !== strain ? 1 : 0; // utan fastställd trumf och essfråga: lite marginal
      if (hpOK && Tmin >= 36 + margin && S.ok(bid(7, strain))) return R(bid(7, strain), "MALVAL-STORSLAM", `${sum} – storslam.`);
      if (hpOK && Tmin >= 32 + margin && S.ok(bid(6, strain))) return R(bid(6, strain), "MALVAL-LILLSLAM", `${sum} – lillslam.`);
    }

    let goal;
    if (S.paInvite) goal = E + (Pmin + Pmax) / 2 >= g ? "game" : "stop";
    else goal = Tmin >= g ? "game" : Tmax >= g ? "invite" : "stop";
    if (S.gf && !atGame) goal = "game";
    if (S.side.twoOverOne && strain != null && strain < 4 && h.len[strain] + his.len[strain][0] >= 8 && goal === "invite") goal = "game";
    if (comp && S.theirs && goal === "invite" && !S.paInvite) goal = "stop"; // över motståndarnas bud: bara uttryckligt godkända inviter

    if (goal === "game") {
      if (strain != null) {
        const gl = GAMELVL(strain);
        if (cur && cur.strain === strain && cur.level >= gl && !must) return R("Pass", "MALVAL-I-UTGANG", `${sum}, utgång är redan nådd.`);
        if (S.ok(bid(gl, strain))) return R(bid(gl, strain), "MALVAL-UTGANG", `${sum} – utgång${S.paInvite ? " (accepterar inviten)" : ""}.`);
        // Sang över 3NT är aldrig utgång (4NT är essfråga): välj lågfärgsfit eller stanna
        const alt = strain === 4 ? [1, 0].find((t) => h.len[t] + his.len[t][0] >= 8 && S.ok(bid(5, t))) : null;
        if (alt != null) return R(bid(5, alt), "MALVAL-UTGANG", `${sum} – lågfärgsutgång (3NT går inte längre att bjuda).`);
        const l = strain < 4 ? S.cheapestLevel(strain) : null;
        if (l && l <= 5) return R(bid(l, strain), "MALVAL-UTGANG-HOGRE", `${sum} – utgång.`);
        if (!must) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – utgång i sang går inte längre att nå.`);
      } else {
        // Ingen benämning ännu: kravbud i ny färg (tredje/fjärde färg), annars 3NT
        const ours = S.ourSuits();
        const nf = [0, 1, 2, 3].filter((s) => !ours.includes(s)).map((s) => ({ s, l: S.cheapestLevel(s) })).filter((x) => x.l && x.l <= 3)
          .sort((a, b) => rankOf(a.l, a.s) - rankOf(b.l, b.s));
        const pick = nf.find((x) => h.len[x.s] >= 4) || (ours.length === 3 ? nf[0] : null);
        const after1NT = S.our[1] === "1NT" && S.our.length % 2 === 1; // ny färg efter eget 1NT-svar är inte krav (NS s.4)
        if (pick && !after1NT && !(cur && cur.level >= 3)) return R(bid(pick.l, pick.s), ours.length === 3 ? "MALVAL-FJARDE-FARG" : "MALVAL-KRAV-NY-FARG",
          ours.length === 3 ? "fjärde färg – utgångskrav, söker håll." : `ny färg, krav – ${sum}, söker rätt utgång.`);
        const stopOK = !S.blockNT || S.blockNT(h);
        if (S.ok("3NT") && stopOK) return R("3NT", "MALVAL-3NT", `${sum} – utgång i sang.`);
        if (!stopOK) {
          // Sang utan håll i motståndarnas färg är förbjudet (expertgranskning): visa en fyrkortsfärg till, stöd partnern eller fråga efter håll
          const nf4 = nf.find((x) => h.len[x.s] >= 4 && !S.oppSuits.includes(x.s));
          if (nf4) return R(bid(nf4.l, nf4.s), "MALVAL-UTAN-HALL-FARG", `${sum}, men inget håll i ${NAME[S.oppSuits.find((t) => !h.stopper(t))]} – visar en fyrkortsfärg i stället för sang.`);
          const ps = S.hisSuits().filter((t) => t < 4 && h.len[t] >= 3 && S.cheapestLevel(t) && S.cheapestLevel(t) <= GAMELVL(t)).sort((a, b) => b - a)[0];
          if (ps != null) return R(S.cheapest(ps), "MALVAL-UTAN-HALL-STOD", `${sum}, men inget håll – stöder ${NAME[ps]} i stället för sang.`);
          const q = S.oppSuits.find((t) => !h.stopper(t));
          if (q != null && S.cheapestLevel(q) && S.cheapestLevel(q) <= 3) return R(S.cheapest(q), "MALVAL-FRAGA-HALL", `överbud – inget håll i ${NAME[q]}, frågar om partnern har håll.`);
          if (S.ok("3NT")) return R("3NT", "MALVAL-3NT", `${sum} – utgång i sang (inget bättre alternativ).`);
        }
      }
    }
    if (goal === "invite" && strain != null) {
      const il = strain < 2 && S.ok(bid(3, strain)) ? 3 : GAMELVL(strain) - 1;
      if (S.ok(bid(il, strain)) && !(cur && cur.strain === strain && cur.level === il)) return R(bid(il, strain), "MALVAL-INVIT", `${sum} – utgång möjlig men inte säker, invit.`);
    }
    return stopBid(h, S, strain, must, sum, R);
  }

  function stopBid(h, S, strain, must, sum, R) {
    const his = S.his;
    if (S.theirs && !must) {
      // Konkurrens om delkontrakt: lägsta lagliga stopp med säker fit, annars pass (Lagen om totala stick är inte aktiv)
      if (strain != null && strain < 4) {
        const fit = h.len[strain] + his.len[strain][0], l = S.cheapestLevel(strain);
        if (l && l <= (fit >= 9 ? 3 : 2)) return R(bid(l, strain), "STORD-KONKURRENS", `${sum} – konkurrerar med ${fit} gemensamma trumf.`);
      }
      return R("Pass", "STORD-PASS", `${sum} – inget mer att bjuda.`);
    }
    const cur = S.theirs ? null : S.last;
    if (!must && cur) {
      if (strain != null && cur.strain === strain) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar i nuvarande kontrakt.`);
      if (strain == null && cur.strain < 4 && h.len[cur.strain] >= 2 && !(S.paLastNatural === false)) {
        const pref = prefSuit(h, S);
        if (pref == null || pref === cur.strain) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar.`);
      }
      if (strain == null && cur.strain === 4 && h.len.every((l) => l >= 2)) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar i sang.`);
    }
    if (strain != null) {
      const l = S.cheapestLevel(strain);
      if (l && (l < GAMELVL(strain) || must)) return R(bid(l, strain), "MALVAL-STOPP-FIT", `${sum} – billigaste bud i ${strain === 4 ? "sang" : "fitfärgen"}.`);
    }
    const own6 = [3, 2, 1, 0].find((s) => h.len[s] >= 6 && S.cheapestLevel(s) && S.cheapestLevel(s) <= 3);
    if (own6 != null) return R(bid(S.cheapestLevel(own6), own6), "MALVAL-STOPP-EGEN6", `${sum} – egen sexkortsfärg.`);
    const pref = prefSuit(h, S);
    if (pref != null) {
      if (!must && cur && cur.strain === pref) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar.`);
      const l = S.cheapestLevel(pref);
      if (!must && cur && cur.strain < 4 && h.len[cur.strain] >= 2 && l > cur.level) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar hellre än att höja nivån.`);
      if (l) return R(bid(l, pref), "MALVAL-STOPP-PREFERENS", `${sum} – preferens till partnerns färg.`);
    }
    if (!must && cur) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar.`);
    const ntl = S.cheapestLevel(4);
    if (ntl && ntl <= 3) return R(bid(ntl, 4), "MALVAL-STOPP-NT", `${sum} – billigaste sang.`);
    const s = h.longest(), l = S.cheapestLevel(s);
    if (l) return R(bid(l, s), "MALVAL-RESERV", `${sum} – längsta färgen (reserv).`);
    return R("Pass", "MALVAL-RESERV-PASS", "inget lagligt beskrivande bud.");
  }

  /** Partnerns visade färger: den där handen har flest kort (lika: den som visades först). */
  function prefSuit(h, S) {
    const shown = S.hisSuits();
    if (!shown.length) return null;
    let best = null;
    const tot = (s) => h.len[s] + S.his.len[s][0];
    for (const s of shown) if (h.len[s] >= 2 && (best == null || tot(s) > tot(best))) best = s;
    return best;
  }

  /** Konkurrensbud sett utifrån: kravpass och straffdubblingar. */
  function interpComp(call, S) {
    if (!S.theirs) return null;
    const ourGame = S.side.gameReached || S.side.gf;
    if (call === "Pass" && ourGame && !S.theyOpened && !S.paForcingPass) return { id: "STORD-G-KRAVPASS", shows: { forcingPass: true } };
    if (call === "Double") return { id: "STORD-STRAFF", shows: { penalty: true } };
    if (call === "Pass") return { id: "STORD-PASS", shows: {} };
    return null;
  }

  /** Vad ett MÅLVAL-bud visar, sett utifrån (utan handen). */
  function interpMalval(call, S) {
    const his = S.his, p = parseCall(call);
    if (p.type !== "bid") return { id: "MALVAL", shows: {} };
    const s = p.strain, g = GOAL(s), gl = GAMELVL(s);
    if (call === "4NT") return { id: "SLAM-ESSFRAGA", shows: { ask: true, trump: publicTrump(S) } };
    if (p.level >= 6) return { id: "MALVAL-SLAM", shows: { pts: [Math.max(0, (p.level === 7 ? 36 : 32) - his.pts[1]), 37], signoff: true } };
    const ours = S.ourSuits();
    const hisS = S.hisSuits(), mineS = ours.filter((t) => !hisS.includes(t) || S.mine.len[t][0] >= 4);
    const extra = {};
    if (s < 4 && hisS.includes(s)) {
      extra.len = len(s, p.level >= gl - 1 ? Math.max(2, 8 - his.len[s][0]) : 2);
      if (S.side.twoOverOne && p.level >= gl - 1) extra.gf = true;
    } else if (s < 4 && ours.includes(s) && !hisS.includes(s)) extra.len = len(s, 6);
    const w = (r) => ({ id: r.id, shows: { ...r.shows, ...extra, len: { ...(r.shows.len || {}), ...(extra.len || {}) } } });
    const myPrev = S.our.filter((c, i) => (S.our.length - i) % 2 === 0);
    if (s < 4 && !ours.includes(s) && myPrev.includes("1NT") && S.our[1] === "1NT") {
      // SH:s nya färg efter eget 1NT-svar är inte krav (NS s.4): sexkortsfärg, svagt eller invit
      return { id: "MALVAL-EFTER-1NT", shows: { len: len(s, 6), pts: [6, 10], invite: p.level >= gl - 1 } };
    }
    if (s < 4 && !ours.includes(s)) {
      const fourth = ours.length === 3;
      return { id: fourth ? "MALVAL-FJARDE-FARG" : "MALVAL-NY-FARG", shows: { force: "R", len: fourth ? {} : len(s, 4), art: fourth } };
    }
    if (p.level >= gl) return w({ id: "MALVAL-UTGANG", shows: { pts: [Math.max(0, g - his.pts[1]), 37], signoff: true } });
    if (!((S.interf || S.theyOpened) && S.theirs) && (p.level === gl - 1 || (s < 2 && p.level === 3)) && (s === 4 || hisS.includes(s) || extra.len)) return w({ id: "MALVAL-INVIT", shows: { pts: [Math.max(0, g - his.pts[1]), Math.max(0, g - his.pts[0] - 1)], invite: !extra.gf } });
    // Ett stoppbud säger att utgång inte nås: egen styrka under 25 minus partnerns minimum
    return w({ id: "MALVAL-STOPP", shows: his.pts[0] >= 6 ? { pts: [0, Math.max(0, 24 - his.pts[0])] } : {} });
  }

  /* =====================================================================
     STÖRD – vår sida har öppnat och motståndarna har agerat (Jonas STÖRD v1.4, hans val)
     Modulen tar över permanent. Allt som visats före störningen följer med.
     ===================================================================== */
  const isSuit = (c) => isBid(c) && str(c) < 4;
  const cheapLvl = (S, s) => S.cheapestLevel(s);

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
      if (U.length === 2) return (h.len[2] >= 4 && h.len[3] >= 4) || ([2, 3].some((m) => h.len[m] >= 4) && ![2, 3].some((m) => natOK(h, S, m)));
      if (L === 1) return h.hp >= 8 && [0, 1].some((m) => m !== X && h.len[m] >= 4);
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
      K("STORD-E-UTGANG", (h, S) => (S.ok(bid(4, X)) ? bid(4, X) : null), (h) => X >= 2 && h.len[X] >= 2 && st(h) + 6 >= 26, { signoff: true },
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

  /* =====================================================================
     MOTHAND – motståndarna har öppnat (första version enligt Nordisk Standard)
     ===================================================================== */
  function mhDirect(oc) {
    const X = isSuit(oc) ? str(oc) : null, L = isBid(oc) ? lvl(oc) : 0;
    if (X == null || (oc === "2C")) return [K("MH-PASS-STARK", "Pass", () => true, {}, "Pass: motståndarna har öppnat starkt eller i sang.")];
    const others = (h) => [0, 1, 2, 3].filter((s) => s !== X).every((s) => h.len[s] >= 3);
    if (L === 1) return [
      K("MH-1NT", "1NT", (h) => h.balanced && h.hp >= 15 && h.hp <= 17 && h.stopper(X), { pts: [15, 17], bal: true, stop: X }, `1NT-inkliv: 15–17 hp med håll i ${NAME[X]} (NS).`),
      K("MH-UD", "Double", (h) => (h.hp >= 12 && h.len[X] <= 2 && others(h)) || h.hp >= 17, { pts: [12, 37], len: len(X, 0, 4), takeout: true },
        "Dubbelt: upplysning – 12+ hp och stöd i objudna färger, eller 17+ hp (NS)."),
      K("MH-HOPP", (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X && h.len[s] >= 6 && h.top3(s) >= 2); if (!c.length) return null; const l = cheapLvl(S, c[0]); return l + 1 <= 3 ? bid(l + 1, c[0]) : null; },
        (h) => h.hp >= 6 && h.hp <= 10, (c) => ({ pts: [6, 10], len: len(str(c), 6) }), (h, S, c) => `${pretty(c)}: hoppinkliv, 6–10 hp och sexkortsfärg (NS).`, () => false),
      K("MH-INKLIV", (h, S) => {
        const c = [0, 1, 2, 3].filter((s) => s !== X && h.len[s] >= 5 && cheapLvl(S, s) <= 2 && (h.hp >= 12 || (cheapLvl(S, s) === 1 && s >= 2 && h.hp >= 10 && h.top3(s) >= 2)));
        return c.length ? S.cheapest(pickSuit(h, c)) : null;
      }, (h) => h.hp <= 17 && h.hp >= 10, (c) => ({ pts: lvl(c) === 1 && str(c) >= 2 ? [10, 17] : [12, 17], len: len(str(c), 5) }),
        (h, S, c) => `${pretty(c)}: inkliv, ${lvl(c) === 1 && str(c) >= 2 ? "10+" : "12–17"} hp och femkortsfärg (NS).`, (c) => isSuit(c) && lvl(c) <= 2),
      K("MH-PASS", "Pass", () => true, { pts: [0, 16] }, "Pass."),
    ];
    return [
      K("MH-SP-UD", "Double", (h) => (h.hp >= 13 && h.len[X] <= 2 && others(h)) || h.hp >= 17, { pts: [13, 37], takeout: true, len: len(X, 0, 4) }, "Dubbelt: upplysning mot spärröppning (NS)."),
      K("MH-SP-2NT", "2NT", (h) => L === 2 && h.balanced && h.hp >= 16 && h.hp <= 18 && h.stopper(X), { pts: [16, 18], bal: true, stop: X }, "2NT: 16–18 hp, balanserad med håll (NS)."),
      K("MH-SP-INKLIV", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s !== X && h.len[s] >= (cheapLvl(S, s) >= 3 ? 6 : 5) && cheapLvl(S, s) <= 3); return c.length ? S.cheapest(pickSuit(h, c)) : null; },
        (h, S) => h.hp >= 12 && h.hp <= 17, (c) => ({ pts: [12, 17], len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: naturligt inkliv.`, (c) => isSuit(c) && lvl(c) <= 3),
      K("MH-PASS", "Pass", () => true, {}, "Pass."),
    ];
  }
  function mhAdv(oc, ours) {
    const X = str(oc);
    if (ours === "Double") return [
      K("MH-UD-STRAFFPASS", "Pass", (h) => h.len[X] >= 5 && h.hp >= 8 && h.top3(X) >= 1, { penalty: true, len: len(X, 5) }, "Pass: straff – lång och stark i öppningsfärgen (NS)."),
      K("MH-UD-OVERBUD", (h, S) => S.cheapest(X), (h) => h.hp >= 13, { pts: [13, 37], force: "R" }, (h, S, c) => `${pretty(c)}: överbud – 13+ hp, krav (NS: 10+).`, (c) => isSuit(c) && str(c) === X),
      K("MH-UD-3NT", "3NT", (h) => h.hp >= 13 && h.stopper(X), { pts: [13, 37], stop: X }, "3NT: 13+ hp och håll i öppningsfärgen (NS)."),
      K("MH-UD-HOPP3", (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X && h.len[s] >= 5); return c.length ? bid(3, c[0]) : null; }, (h) => h.hp >= 10 && h.hp <= 12,
        (c) => ({ pts: [10, 12], len: len(str(c), 5), invite: true }), (h, S, c) => `${pretty(c)}: 10–12 hp och femkortsfärg (NS).`, (c) => isSuit(c) && lvl(c) === 3),
      K("MH-UD-2NT", "2NT", (h) => h.hp >= 10 && h.hp <= 12 && h.stopper(X), { pts: [10, 12], stop: X, invite: true }, "2NT: 10–12 hp och håll (NS)."),
      K("MH-UD-OVERBUD2", (h, S) => S.cheapest(X), (h) => h.hp >= 10, { pts: [10, 37], force: "R" }, (h, S, c) => `${pretty(c)}: överbud – 10+ hp, krav (NS).`, () => false),
      K("MH-UD-HOPP", (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X && h.len[s] >= 4); if (!c.length) return null; const s = pickSuit(h, c) ?? c[0]; const l = cheapLvl(S, s); return l + 1 <= 3 ? bid(l + 1, s) : null; },
        (h) => h.hp >= 8 && h.hp <= 9, (c) => ({ pts: [8, 9], len: len(str(c), 4) }), (h, S, c) => `${pretty(c)}: hopp – 8–9 hp och fyrkortsfärg (NS).`, () => false),
      K("MH-UD-1NT", "1NT", (h) => h.hp >= 6 && h.hp <= 9 && h.stopper(X), { pts: [6, 9], stop: X }, "1NT: 6–9 hp och håll i öppningsfärgen (NS)."),
      K("MH-UD-FARG", (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X).sort((a, b) => h.len[b] - h.len[a] || b - a); return S.cheapest(c[0]); }, () => true,
        (c) => ({ pts: [0, 9], len: len(str(c), 3) }), (h, S, c) => `${pretty(c)}: lägsta nivå, 0–7 hp (NS) – längsta objudna färgen.`, (c) => isSuit(c) && str(c) !== X),
    ];
    if (ours === "1NT") return NT(1, 15, 17, false).R;
    if (!isSuit(ours)) return null;
    const Y = str(ours), jump = lvl(ours) > (rankOf(1, Y) > rankOf(lvl(oc), X) ? 1 : 2);
    if (jump) return null;
    return [
      K("MH-A-OVERBUD", (h, S) => S.cheapest(X), (h) => h.hp >= 10 && h.len[Y] >= 3, { pts: [10, 37], len: len(Y, 3), force: "R" }, (h, S, c) => `${pretty(c)}: överbud – 10+ hp och trekortsstöd (NS).`, (c) => isSuit(c) && str(c) === X),
      K("MH-A-3NT", "3NT", (h) => h.hp >= 14 && h.balanced && h.stopper(X), { pts: [14, 37], stop: X, signoff: true }, "3NT: 14+ hp, balanserad med bra håll (NS)."),
      K("MH-A-2NT", "2NT", (h) => h.hp >= 11 && h.hp <= 13 && h.balanced && h.stopper(X), { pts: [11, 13], stop: X, invite: true }, "2NT: 11–13 hp, balanserad med håll (NS)."),
      K("MH-A-1NT", "1NT", (h) => h.hp >= 8 && h.hp <= 10 && h.balanced && h.stopper(X), { pts: [8, 10], stop: X }, "1NT: 8–10 hp, balanserad med håll (NS)."),
      K("MH-A-HOJ3", (h, S) => { const l = cheapLvl(S, Y); return l + 2 <= 4 ? bid(l + 2, Y) : null; }, (h) => h.len[Y] >= 5 && h.hp >= 6 && h.hp <= 9, { pts: [6, 9], len: len(Y, 5) },
        (h, S, c) => `${pretty(c)}: trippelhöjning, 6–9 hp och femkortsstöd (NS).`, () => false),
      K("MH-A-HOJ2", (h, S) => { const l = cheapLvl(S, Y); return l + 1 <= 4 ? bid(l + 1, Y) : null; }, (h) => h.len[Y] === 4 && h.hp >= 6 && h.hp <= 9, { pts: [6, 9], len: len(Y, 4) },
        (h, S, c) => `${pretty(c)}: dubbelhöjning, 6–9 hp och fyrkortsstöd (NS).`, () => false),
      K("MH-A-HOJ1", (h, S) => S.cheapest(Y), (h) => h.len[Y] >= 3 && h.hp >= 6 && h.hp <= 9, { pts: [6, 9], len: len(Y, 3) },
        (h, S, c) => `${pretty(c)}: enkelhöjning, 6–9 hp och trekortsstöd (NS).`, (c) => isSuit(c) && str(c) === Y),
      K("MH-A-HOPPNY", (h, S) => { const c = [3, 2, 1, 0].filter((s) => s !== X && s !== Y && h.len[s] >= 6 && h.top3(s) >= 2); if (!c.length) return null; const l = cheapLvl(S, c[0]); return l + 1 <= 3 ? bid(l + 1, c[0]) : null; },
        (h) => h.hp >= 14, (c) => ({ pts: [14, 37], len: len(str(c), 6), gf: true }), (h, S, c) => `${pretty(c)}: hopp i ny färg – 14+ hp och bra sexkortsfärg, utgångskrav (NS).`, () => false),
      K("MH-A-NY", (h, S) => { const c = [0, 1, 2, 3].filter((s) => s !== X && s !== Y && h.len[s] >= 5 && cheapLvl(S, s) <= 2 && h.hp >= (cheapLvl(S, s) === 2 ? 10 : 8)); return c.length ? S.cheapest(pickSuit(h, c)) : null; },
        () => true, (c) => ({ pts: [8, 37], len: len(str(c), 5), force: "R" }), (h, S, c) => `${pretty(c)}: ny färg, femkortsfärg – rondkrav (NS).`, (c) => isSuit(c) && str(c) !== X && str(c) !== Y && lvl(c) <= 2),
      K("MH-A-PASS", "Pass", () => true, {}, "Pass."),
    ];
  }
  function mothandNode(S) {
    const tl = S.tl, n = tl.length, oc = tl[0].call;
    if (n === 1) return mhDirect(oc);
    if (n === 3 && tl[1].call === "Pass" && tl[2].call === "Pass") return mhDirect(oc);
    const ours = tl.filter((x) => x.we && x.call !== "Pass"), theirsActs = tl.filter((x) => !x.we && x.call !== "Pass");
    if (ours.length === 1 && theirsActs.length === 1 && ours[0].seat !== S.me && tl[n - 1].call === "Pass" && tl[n - 2] === ours[0] && isSuit(oc) && lvl(oc) === 1)
      return mhAdv(oc, ours[0].call);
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

  /* =====================================================================
     Val av nod utifrån vår sidas budsekvens
     ===================================================================== */
  function nodeFor(S) {
    if (S.theyOpened) return mothandNode(S);
    if (S.interf) return stordNode(S);
    return ostordNode(S);
  }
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
      K("ST-R-UTGANG", bid(4, ansS), (h) => fitM(h) && st(h) + lo >= 26, { signoff: true, len: len(ansS, 4) }, `${pretty(bid(4, ansS))}: fyrkortsfit och utgångsstyrka.`),
      K("ST-R-INVIT", bid(3, ansS), (h) => fitM(h) && b === 1 && st(h) + hi >= 26, { invite: true, pts: [26 - hi, 25 - lo], len: len(ansS, 4) }, `${pretty(bid(3, ansS))}: fyrkortsfit och invit.`),
      K("ST-R-SVAG54", (h) => bid(2, h.len[3] >= 5 ? 3 : 2), (h) => b === 1 && ansS === 1 && h.hp + hi < 25 && Math.max(h.len[2], h.len[3]) >= 5,
        (c) => ({ signoff: true, len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: svag hand med femkortsfärg – slutbud.`, (c) => b === 1 && ansS === 1 && (c === "2H" || c === "2S")),
      K("ST-R-5HO-UK", (h, S) => { const m = [3, 2].find((m) => h.len[m] >= 5 && m !== ansS); return m == null ? null : ansS === 1 ? bid(3, m) : S.cheapest(m); }, (h) => h.hp + lo >= 25,
        (c) => ({ gf: true, len: len(str(c), 5) }), (h, S, c) => `${pretty(c)}: femkortsfärg och utgångskrav.`, (c) => isBid(c) && str(c) >= 2 && str(c) < 4),
      K("ST-R-6NT", "6NT", (h) => h.hp + lo >= 32, { signoff: true }, "6NT: tillsammans minst 32 hp."),
      K("ST-R-3NT", "3NT", (h) => h.hp + (b === 2 ? hi : lo) >= 25, { pts: [25 - lo, 31 - lo] }, "3NT: utgångsstyrka utan fit."),
      K("ST-R-2NT", "2NT", (h) => b === 1 && h.hp + hi >= 25, { pts: [25 - hi, 24 - lo], invite: true }, "2NT: invit utan fit."),
      K("ST-R-PASS", "Pass", () => true, {}, "Pass."),
    ];
  }
  function STAY_O(b, lo, hi, ansS, r2) {
    const accept = (h, S) => h.hp + (S.his.pts[0] + S.his.pts[1]) / 2 >= 25;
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
      return [K("ST-O-PASS-SVAG", "Pass", () => true, {}, "Pass: partnern har en svag hand med femkortsfärg och har avslutat.")];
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
      K("TRF-R-4M", bid(4, M), (h) => h.len[M] >= 6 && h.hp + lo >= 25, { signoff: true, len: len(M, 6) }, `4${S_(M)}: sexkortsfärg och utgångsstyrka – slutbud.`),
      K("TRF-R-NYFARG", (h, S) => { const s = side(h); const c = s.length ? S.cheapest(pickSuit(h, s)) : null; return c && lvl(c) <= 3 ? c : null; }, (h) => h.hp + lo >= 25 && !h.balanced,
        (c) => ({ gf: true, len: len(str(c), 4) }), (h, S, c) => `${pretty(c)}: ny färg – utgångskrav med minst 5–4.`, (c) => isBid(c) && str(c) < 4 && str(c) !== M && lvl(c) <= 3),
      K("TRF-R-3NT", "3NT", (h) => h.hp + lo >= 25, { pts: [25 - lo, 31 - lo], len: len(M, 5, 5) }, `3NT: exakt fem ${NAME[M]} och utgångsstyrka – öppnaren väljer.`),
      K("TRF-R-3M", bid(3, M), (h) => b === 1 && h.len[M] >= 6 && h.hp + hi >= 25, { pts: [25 - hi, 24 - lo], invite: true, len: len(M, 6) }, `3${S_(M)}: invit med sexkortsfärg.`),
      K("TRF-R-2NT", "2NT", (h) => b === 1 && h.hp + hi >= 25, { pts: [25 - hi, 24 - lo], invite: true, len: len(M, 5, 5) }, `2NT: invit med exakt fem ${NAME[M]}.`),
      K("TRF-R-PASS", "Pass", () => true, { pts: [0, 24 - hi] }, "Pass: svag hand, spelar hellre trumf än sang."),
    ];
  }
  function TRF_O(b, M, r2) {
    const acc = (h, S) => h.hp + (S.his.pts[0] + S.his.pts[1]) / 2 >= 25;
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

  /* =====================================================================
     Sekvensminne: spela upp vår sidas bud och bygg det båda vet
     ===================================================================== */
  function buildState(calls, dealer, viewer) {
    const a = auctionInfo(calls, dealer);
    const me = viewer || a.turn, pa = partnerOf(me), mySide = sideOf(me);
    const opp = [], seq = [];
    let opened = -1;
    calls.forEach((c, i) => {
      const seat = nextSeat(dealer, i);
      if (opened < 0 && c !== "Pass") opened = i;
      if (sideOf(seat) !== mySide) { if (c !== "Pass") opp.push({ seat, call: c, i }); }
      else if (opened >= 0) seq.push({ seat, call: c, i });
    });
    const R = { [me]: unknown(), [pa]: unknown() };
    const lastShows = {};
    for (let i = 0; i < (opened < 0 ? calls.length : opened); i++) { const st = nextSeat(dealer, i); if (R[st]) R[st] = narrow(R[st], { pts: [0, 11] }); }
    const side = { gf: false, twoOverOne: false, asked: false, trump: null, resp: null, slamEnd: false, quant: false };
    const view = (seat, k, uptoI) => {
      const prior = seq.slice(0, k);
      const p = partnerOf(seat);
      const before = calls.slice(0, uptoI);
      const info = auctionInfo(before, dealer);
      const hisPrior = prior.filter((x) => x.seat === p);
      const paLast = hisPrior.length ? hisPrior[hisPrior.length - 1] : null;
      const pls = paLast ? lastShows[p] || {} : {};
      const okRank = info.last ? info.last.rank : -1;
      const tl = [];
      for (let i = Math.max(opened, 0); i < uptoI && opened >= 0; i++) { const st = nextSeat(dealer, i); tl.push({ we: sideOf(st) === sideOf(seat), call: calls[i], seat: st, i }); }
      const theyOpened = !!(tl.length && !tl[0].we);
      const oppActs = tl.filter((x) => !x.we && x.call !== "Pass");
      const interf = !theyOpened && oppActs.length > 0;
      const rhoActed = paLast ? oppActs.some((x) => x.i > paLast.i) : false;
      const oppSuits = [...new Set(oppActs.filter((x) => isBid(x.call) && str(x.call) < 4).map((x) => str(x.call)))];
      const theirs = !!(info.last && sideOf(info.lastBy) !== sideOf(seat));
      const S = {
        me: seat, our: prior.map((x) => x.call), mine: R[seat], his: R[p], side, last: info.last,
        forced: !!(pls.force === "R") && !rhoActed, lastWasPass: paLast && paLast.call === "Pass", gf: side.gf,
        paInvite: !!pls.invite && !rhoActed, paSignoff: !!pls.signoff, paLastNatural: !pls.art, paForcingPass: !!pls.forcingPass,
        tl, theyOpened, interf, oppSuits, theirs, rhoActed, dbl: info.dbl,
        blockNT: oppSuits.length ? (h) => oppSuits.every((t) => h.stopper(t) || R[p].stop?.[t]) : null,
        ok: (c) => legal(before, dealer, c),
        cheapestLevel: (s) => { for (let l = 1; l <= 7; l++) if (rankOf(l, s) > okRank) return l; return null; },
        cheapest: (s) => { for (let l = 1; l <= 7; l++) if (rankOf(l, s) > okRank) return bid(l, s); return null; },
        ourSuits: () => [...new Set(prior.filter((x) => isBid(x.call) && str(x.call) < 4 && !lastShowsArt(x)).map((x) => str(x.call)))],
        hisSuits: () => [...new Set(hisPrior.filter((x) => isBid(x.call) && str(x.call) < 4 && !lastShowsArt(x)).map((x) => str(x.call)))],
      };
      return S;
    };
    const artFlags = new Map();
    const lastShowsArt = (x) => !!artFlags.get(x.i);
    seq.forEach((x, k) => {
      const S = view(x.seat, k, x.i);
      if (x.call === "Pass" && !S.interf && !S.theyOpened) { lastShows[x.seat] = {}; return; }
      let r = null;
      if (side.asked && !side.resp && S.our[S.our.length - 1] === "4NT") r = { id: "SLAM-SVAR", shows: { resp: x.call } };
      else if (side.resp && !side.slamEnd && side.askBy === x.seat) r = { id: "SLAM-BESLUT", shows: { slamEnd: true, signoff: true } };
      else {
        const node = nodeFor(S);
        r = (node && interpret(node, x.call, S)) || ((S.interf || S.theyOpened) && interpComp(x.call, S)) || interpMalval(x.call, S);
      }
      const sh = r.shows || {};
      R[x.seat] = narrow(R[x.seat], sh);
      if (sh.stop != null) R[x.seat].stop = { ...(R[x.seat].stop || {}), [sh.stop]: true };
      if (isBid(x.call) && lvl(x.call) >= GAMELVL(str(x.call))) side.gameReached = true;
      if (sh.penalty) side.penalty = true;
      lastShows[x.seat] = sh;
      if (sh.art) artFlags.set(x.i, true);
      if (sh.gf) side.gf = true;
      if (sh.twoOverOne) side.twoOverOne = true;
      if (sh.gfOff) side.gf = false;
      if (sh.quant) side.quant = true;
      if (sh.ask) { side.asked = true; side.askBy = x.seat; side.trump = sh.trump; }
      if (sh.resp) side.resp = sh.resp;
      if (sh.slamEnd) side.slamEnd = true;
    });
    const S = view(me, seq.length, calls.length);
    return { S, R, me, pa, opp, seq, side, a, art: [...artFlags.keys()] };
  }

  /* =====================================================================
     Huvudfunktion
     ===================================================================== */
  /** Välj bud. rawHand = {S,H,D,C}, calls = bud från givaren, dealer = "N"/"E"/"S"/"W".
      Returnerar {call, id, text, module, status}. Alltid exakt ett lagligt bud. */
  function decide(rawHand, calls, dealer) {
    const h = hand(rawHand);
    const st = buildState(calls, dealer);
    const { S, opp, seq, side } = st;
    const wrap = (r, module, status) => ({ ...r, module, status: status || r.status || "BOKREGEL" });
    const mod = S.theyOpened ? "MOTHAND" : S.interf ? "STORD" : "OSTORD";
    // Slammodulen
    const ourLast = S.our[S.our.length - 1];
    if (side.asked && !side.resp && ourLast === "4NT" && side.askBy !== S.me && !side.quant) return wrap(answerAsk(h, S), "SLAM");
    if (side.asked && side.resp && !side.slamEnd && side.askBy === S.me) return wrap(afterAnswer(h, S), "SLAM");
    if (side.slamEnd) return wrap({ call: "Pass", id: "SLAM-PASS", text: "Pass: partnern har bestämt slutkontraktet." }, "SLAM");
    const node = nodeFor(S);
    if (node) {
      const r = choose(node, h, S);
      if (r) return wrap(r, mod, r.id.includes("RESERV") || r.id.includes("KOMPL") ? "KOMPLETTERAD" : "BOKREGEL");
    }
    return wrap(malval(h, S), mod, "MÅLVAL");
  }

  /** Vad varje spelare har visat med sina bud, enligt budmotorns tolkning: {N,E,S,W: {pts:[min,max], len:[[min,max]×4], bal}}.
      Används av den ärliga datorn i kortspelet (js/single-dummy.js). Färgindex 0=♣ 1=♦ 2=♥ 3=♠. art = index i budlistan för konstgjorda bud (Stayman, överföring, Herbert …). */
  function shownAll(calls, dealer) {
    const out = { art: [] };
    for (const seat of ["N", "E"]) {
      const st = buildState(calls, dealer, seat);
      out[seat] = st.R[seat]; out[partnerOf(seat)] = st.R[partnerOf(seat)];
      out.art.push(...st.art);
    }
    return out;
  }

  const api = { decide, buildState, shownAll, nodeFor, malval, interpMalval };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.BidOstord = api;
})(typeof self !== "undefined" ? self : this);
