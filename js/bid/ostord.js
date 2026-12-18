/* OSTÖRD – budgivning när motståndarna bara passar. Jonas system (OSTÖRD v14) med hans val från Nordisk Standard
   (höjningar 6–9/10–12, 2♣ med 2♦-väntbud och Herbert, inga svaga hopp i svar, naturligt efter 1NT med inkliv).

   Varje beslutsnod är en lista kandidater i prioritetsordning. Samma kandidat används åt två håll:
     - välja bud: första kandidat vars villkor handen uppfyller (och som är lagligt)
     - tolka bud: vad partnerns bud visar (poängintervall, längder, krav) – utan att se handen.
   Finns ingen specifik regel används MÅLVAL (TOTAL_MIN/TOTAL_MAX mot målgränserna 25/26/28/29/32/36).
   Varje utfall bär regel-ID och en kort förklaring, så att kommentarer kan byggas direkt från motorn.

   Filen är budmotorns ingång: tillståndet (buildState), valet av nod och decide/shownAll. Reglerna ligger i
   bas.js, noder.js (OSTÖRD), slam.js, malval.js, stord.js och mothand.js. */
(function (root) {
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.BidCore;
  const { STRAINS, SYM, NAME, hand, parseCall, bid, rankOf, isBid, pretty, sideOf, nextSeat, partnerOf, auctionInfo, unknown, narrow, legal } = C;
  // Delarna (i Node laddas de här; i webbläsaren och workern med <script>/importScripts i samma ordning före den här filen)
  if (typeof module !== "undefined" && module.exports) ["./bas.js", "./noder.js", "./slam.js", "./malval.js", "./stord.js", "./mothand.js"].forEach((f) => require(f));
  const B = typeof module !== "undefined" && module.exports ? require("./delar.js") : root.BidDelar;
  const { GAMELVL, lvl, str, choose, interpret, len } = B;
  const ostordNode = (...a) => B.ostordNode(...a);
  const answerAsk = (...a) => B.answerAsk(...a);
  const afterAnswer = (...a) => B.afterAnswer(...a);
  const kingTurn = (...a) => B.kingTurn(...a);
  const relayTurn = (...a) => B.relayTurn(...a);
  const malval = (...a) => B.malval(...a);
  const interpComp = (...a) => B.interpComp(...a);
  const interpMalval = (...a) => B.interpMalval(...a);
  const stordNode = (...a) => B.stordNode(...a);
  const mothandNode = (...a) => B.mothandNode(...a);

  /* =====================================================================
     Val av nod utifrån vår sidas budsekvens
     ===================================================================== */
  function nodeFor(S) {
    if (S.theyOpened) return mothandNode(S);
    if (S.interf) return stordNode(S);
    return ostordNode(S);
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
    const side = { gf: false, twoOverOne: false, asked: false, trump: null, resp: null, slamEnd: false, quant: false, king: null, relay: false };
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
        forced: !!(pls.force === "R") && !rhoActed && !(paLast && isBid(paLast.call) && (paLast.call === "3NT" || (!/NT$/.test(paLast.call) && lvl(paLast.call) >= GAMELVL(str(paLast.call)))) && !pls.ask && !pls.art), lastWasPass: paLast && paLast.call === "Pass", gf: side.gf,
        paInvite: !!pls.invite && !rhoActed, paSignoff: !!pls.signoff, paLastNatural: !pls.art, paForcingPass: !!pls.forcingPass,
        fourth: uptoI === 3 && calls.slice(0, 3).every((c) => c === "Pass"),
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
    const artFlags = new Map(), alertFlags = new Map(), notes = new Map();
    const lastShowsArt = (x) => !!artFlags.get(x.i);
    seq.forEach((x, k) => {
      const S = view(x.seat, k, x.i);
      if (x.call === "Pass" && !S.interf && !S.theyOpened) { lastShows[x.seat] = {}; return; }
      let r = null;
      if (side.asked && !side.resp && S.our[S.our.length - 1] === "4NT") r = { id: "SLAM-SVAR", shows: { resp: x.call } };
      else if (side.king && !side.slamEnd) r = readKing(x, side);
      else if (side.relay && !side.slamEnd) r = { id: "SLAM-RELASVAR", shows: { slamEnd: true, signoff: true } };
      else if (side.resp && !side.slamEnd && side.askBy === x.seat) r = readDecision(x, side);
      else {
        const node = nodeFor(S);
        r = (node && interpret(node, x.call, S)) || ((S.interf || S.theyOpened) && interpComp(x.call, S)) || interpMalval(x.call, S);
      }
      const sh = r.shows || {};
      R[x.seat] = narrow(R[x.seat], sh);
      if (sh.stop != null) R[x.seat].stop = { ...(R[x.seat].stop || {}), [sh.stop]: true };
      // Spärröppning (svag tvåa, tre- eller fyraläget): en senare utgång kan vara offerbud, så den skapar inget kravpassläge (bokjämförelse C10-5)
      if (isBid(x.call) && !S.theyOpened && seq.slice(0, k).every((y) => y.call === "Pass") && /^(2[DHS]|3[CDHS]|4[CDHS])$/.test(x.call)) side.preempt = true;
      if (isBid(x.call) && lvl(x.call) >= GAMELVL(str(x.call)) && !side.preempt) side.gameReached = true;
      if (sh.penalty) side.penalty = true;
      lastShows[x.seat] = sh;
      notes.set(x.i, { id: r.id, text: r.text, shows: sh });
      if (sh.art) artFlags.set(x.i, true);
      // Alert: konstgjorda bud, essfrågan (inte kvantitativ 4NT) och svaret på den, Stenberg, Herbert och öppning 2♣
      if (sh.art || (sh.ask && !sh.quant) || /^SLAM-(SVAR|KUNG|RELA)/.test(r.id || "") || /STENBERG|HERBERT/.test(r.id || "") || r.id === "O-2C") alertFlags.set(x.i, true);
      if (sh.gf) side.gf = true;
      if (sh.twoOverOne) side.twoOverOne = true;
      if (sh.gfOff) side.gf = false;
      if (sh.quant) side.quant = true;
      if (sh.ask) { side.asked = true; side.askBy = x.seat; side.trump = sh.trump; }
      if (sh.resp) side.resp = sh.resp;
      if (sh.slamEnd) side.slamEnd = true;
      if (sh.kingAsk) side.king = { by: x.seat, tr: side.trump != null && side.trump < 4 ? side.trump : 4, shown: [], resp: null, stopped: false };
      if (sh.kingShown != null) side.king.shown.push(sh.kingShown);
      if (sh.kingResp) side.king.resp = sh.kingResp;
      if (sh.kingStop) side.king.stopped = true;
      if (sh.relay) side.relay = true;
    });
    const S = view(me, seq.length, calls.length);
    return { S, R, me, pa, opp, seq, side, a, notes, art: [...artFlags.keys()], alert: [...alertFlags.keys()] };
  }

  /* Hur partnern läser buden efter essvaret: kungfråga, stopprelä eller slutbud. */
  function readDecision(x, side) {
    const trump = side.trump != null && side.trump < 4;
    if (x.call === "5NT") return { id: "SLAM-KUNGFRAGA", shows: { kingAsk: true, art: true } };
    if (!trump && side.resp !== "5S" && x.call === "5" + "DHS"[["5C", "5D", "5H"].indexOf(side.resp)]) return { id: "SLAM-RELA", shows: { relay: true, art: true } };
    return { id: "SLAM-BESLUT", shows: { slamEnd: true, signoff: true } };
  }
  function readKing(x, side) {
    const k = side.king, done = { id: "SLAM-BESLUT", shows: { slamEnd: true, signoff: true } };
    if (!isBid(x.call) || lvl(x.call) !== 6) return done;
    if (k.tr === 4) return x.seat !== k.by && !k.resp && str(x.call) < 4 ? { id: "SLAM-KUNGSVAR", shows: { kingResp: x.call, art: true } } : done;
    if (str(x.call) === k.tr) return { id: "SLAM-BESLUT", shows: { kingStop: true, signoff: true } };
    return str(x.call) < 4 ? { id: "SLAM-KUNGSVAR", shows: { kingShown: str(x.call), art: true } } : done;
  }

  /* =====================================================================
     Huvudfunktion
     ===================================================================== */
  /** Välj bud. rawHand = {S,H,D,C}, calls = bud från givaren, dealer = "N"/"E"/"S"/"W", vul = zonen (valfri).
      Returnerar {call, id, text, module, status}. Alltid exakt ett lagligt bud. */
  function decide(rawHand, calls, dealer, vul) {
    const h = hand(rawHand);
    const st = buildState(calls, dealer);
    const { S, opp, seq, side } = st;
    // Zon (valfri): "Ingen", "NS", "ÖV" eller "Alla". Ogynnsam zon = vi i zonen, motståndarna inte.
    if (vul) { const ns = S.me === "N" || S.me === "S"; const inz = (x) => vul === "Alla" || vul === x; S.unfav = inz(ns ? "NS" : "ÖV") && !inz(ns ? "ÖV" : "NS"); }
    const wrap = (r, module, status) => ({ ...r, module, status: status || r.status || "BOKREGEL" });
    const mod = S.theyOpened ? "MOTHAND" : S.interf ? "STORD" : "OSTORD";
    // Slammodulen
    const ourLast = S.our[S.our.length - 1];
    if (side.asked && !side.resp && ourLast === "4NT" && side.askBy !== S.me && !side.quant) return wrap(answerAsk(h, S), "SLAM");
    if ((side.king || side.relay) && !side.slamEnd) {
      if (ourLast === "Pass") return wrap({ call: "Pass", id: "SLAM-PASS", text: "Pass: partnern har bestämt slutkontraktet." }, "SLAM");
      if (side.king) return wrap(kingTurn(h, S), "SLAM");
      if (side.askBy !== S.me && ourLast !== "4NT") return wrap(relayTurn(h, S), "SLAM");
    }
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
    const out = { art: [], alert: [] };
    for (const seat of ["N", "E"]) {
      const st = buildState(calls, dealer, seat);
      out[seat] = st.R[seat]; out[partnerOf(seat)] = st.R[partnerOf(seat)];
      out.art.push(...st.art);
      out.alert.push(...st.alert);
    }
    return out;
  }


  /** Index (i budlistan) för bud som ska alertas: konstgjorda bud, essfråga med svar, Stenberg, Herbert. */
  function alerts(calls, dealer) {
    try { return [...new Set(shownAll(calls, dealer).alert)].sort((a, b) => a - b); } catch (e) { return []; }
  }

  /** Tolkningen av varje bud, sett utifrån (utan händerna): Map index → {id, text?, shows}. Pass före öppningen saknas. */
  function meanings(calls, dealer) {
    const out = new Map();
    for (const seat of ["N", "E"]) for (const [i, n] of buildState(calls, dealer, seat).notes) out.set(i, n);
    return out;
  }

  const api = { meanings, decide, buildState, shownAll, alerts, nodeFor, malval, interpMalval };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.BidOstord = api;
})(typeof self !== "undefined" ? self : this);
