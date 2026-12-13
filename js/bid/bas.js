/* Budmotorn – Gemensamma hjälpfunktioner: kandidatlistor, val och tolkning, färgval vid öppning.
   Del av budmotorn; laddas före js/bid/ostord.js (se README). Delarna delar objektet BidDelar (js/bid/delar.js). */
(function (root) {
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.BidCore;
  const { STRAINS, SYM, NAME, hand, parseCall, bid, rankOf, isBid, pretty, sideOf, nextSeat, partnerOf, auctionInfo, unknown, narrow, legal } = C;
  const B = typeof module !== "undefined" && module.exports ? require("./delar.js") : (root.BidDelar = root.BidDelar || {});
  const NT = (...a) => B.NT(...a);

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
  // Av: unionen gör tolkningen ärligare men kostade 27 IMP på 5000 givar (tools/jamfor.js, 2026-12-11) – partnern blir för försiktig
  const UNION = false;
  function interpret(list, call, S) {
    const match = (k) => (typeof k.call === "string" ? k.call === call : k.can ? k.can(call, S) : false);
    const showsOf = (k) => (typeof k.shows === "function" ? k.shows(call, S) : k.shows) || {};
    const i = list.findIndex(match);
    if (i < 0) return null;
    let shows = showsOf(list[i]);
    // Samstämmighet: ett senare reservbud (RESERV/KOMPL) med samma bud kan väljas med en hand utanför det första budets intervall –
    // partnern ska då räkna med båda (unionen av intervallen), annars missförstår hon handen (tools/samstammighet.js)
    if (UNION) for (const k of list.slice(i + 1)) if (/RESERV|KOMPL/.test(k.id) && !/RESERV|KOMPL/.test(list[i].id) && match(k)) shows = union(shows, showsOf(k));
    return { id: list[i].id, shows, text: list[i].text };
  }
  function union(a, b) {
    const n = { ...a };
    if (a.pts || b.pts) n.pts = a.pts && b.pts ? [Math.min(a.pts[0], b.pts[0]), Math.max(a.pts[1], b.pts[1])] : undefined;
    if (a.len || b.len) {
      n.len = {};
      for (const s of Object.keys(a.len || {})) if (b.len && b.len[s]) n.len[s] = [Math.min(a.len[s][0], b.len[s][0]), Math.max(a.len[s][1], b.len[s][1])];
    }
    if (a.bal !== b.bal) delete n.bal;
    if (n.pts === undefined) delete n.pts;
    return n;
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

  const isSuit = (c) => isBid(c) && str(c) < 4;
  const cheapLvl = (S, s) => S.cheapestLevel(s);

  /** Bra färg för spärröppning, svag tvåa och hoppinkliv: minst en topphonnör (A/K/D) plus en till,
      eller knekt med tia eller nia (Nordisk Standard har inget honnörskrav; bokjämförelse B10, B11, C9, C10, D11).
      I ogynnsam zon (vi i zonen, motståndarna inte) krävs två topphonnörer. */
  function goodSuit(h, s, S) {
    const t = h.top3(s);
    if (t >= 2) return true;
    if (S && S.unfav) return false;
    if (h.has(s, "A") && h.has(s, "J")) return true; // ess + knekt räcker (beslut 2026-12-08)
    return t >= 1 && h.has(s, "J") && (h.has(s, "T") || h.has(s, "9"));
  }
  /** Säkra stick på egen hand: toppstick i följd från esset; med ess-kung-dam räknas hela färgen (den löper). */
  function sureTricks(h) {
    let t = 0;
    for (let s = 0; s < 4; s++) {
      let k = 0;
      for (const r of ["A", "K", "Q", "J", "T"]) { if (h.has(s, r)) k++; else break; }
      t += k >= 3 ? Math.max(k, h.len[s]) : Math.min(k, h.len[s]);
    }
    return t;
  }
  Object.assign(B, { sureTricks, goodSuit, GAMELVL, GOAL, K, MAJ, S_, cheapLvl, choose, controls, fixed, interpret, isSuit, len, lvl, openSuit, pickSuit, str });
})(typeof self !== "undefined" ? self : this);
