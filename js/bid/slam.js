/* Budmotorn – SLAM: svar på essfrågan och fortsättningen efter svaret (EGEN skala).
   Del av budmotorn; laddas före js/bid/ostord.js (se README). Delarna delar objektet BidDelar (js/bid/delar.js). */
(function (root) {
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.BidCore;
  const { STRAINS, SYM, NAME, hand, parseCall, bid, rankOf, isBid, pretty, sideOf, nextSeat, partnerOf, auctionInfo, unknown, narrow, legal } = C;
  const B = typeof module !== "undefined" && module.exports ? require("./delar.js") : (root.BidDelar = root.BidDelar || {});
  const NT = (...a) => B.NT(...a);

  /* =====================================================================
     Slammodul (profil EGEN – essfrågan och kungfrågan enligt regelboken OSTÖRD v14, "Egen ess- och kungfråga")
     Trumf (fem nyckelkort: fyra ess och trumfkungen): 5♣ 0/4, 5♦ 1/5, 5♥ 2, 5♠ 3. Sang: 5♣ 0/4, 5♦ 1, 5♥ 2, 5♠ 3 (beslut 2026-12-07).
     Kungfrågan (5NT) när alla nyckelkort finns och styrkan räcker för storslam (36+). Trumfdamen frågas aldrig.
     Med trumf visar partnern och frågaren turvis sina sidokungar i stigande ordning med 6 i kungens färg;
     6 i trumf = ingen mer kung att visa.
     Den som kan räkna in alla tre bjuder 7. Klövertrumf har inget utrymme: frågaren bjuder 7♣ med alla tre själv, annars 6♣.
     Utan trumf svarar partnern antal kungar: 6♣ 0/4, 6♦ 1, 6♥ 2, 6♠ 3.
     ===================================================================== */
  function answerAsk(h, S) {
    const tr = S.side.trump;
    if (tr != null && tr < 4) {
      const kc = h.keycards(tr);
      const c = kc === 0 || kc === 4 ? "5C" : kc === 1 || kc === 5 ? "5D" : kc === 2 ? "5H" : "5S";
      return { call: c, id: "SLAM-SVAR", text: `${pretty(c)}: svar på essfrågan med ${NAME[tr]} som trumf.`, shows: { resp: c } };
    }
    const a = h.aces(), c = ["5C", "5D", "5H", "5S", "5C"][a];
    return { call: c, id: "SLAM-SVAR-NT", text: `${pretty(c)}: svar på essfrågan utan fastställd trumf.`, shows: { resp: c } };
  }
  function afterAnswer(h, S) {
    // Utan uttryckligen fastställd trumf: en känd åttakortsfit (t.ex. partnerns spärrfärg) är trumf (bokjämförelse D11-8)
    const fitT = [3, 2, 1, 0].find((s) => h.len[s] + S.his.len[s][0] >= 8);
    const tr = S.side.trump != null ? S.side.trump : fitT != null ? fitT : null, resp = S.side.resp, isT = tr != null && tr < 4;
    const own = isT ? h.keycards(tr) : h.aces();
    const opts = isT ? { "5C": [0, 4], "5D": [1, 5], "5H": [2], "5S": [3] }[resp] : { "5C": [0, 4], "5D": [1], "5H": [2], "5S": [3] }[resp];
    const total = isT ? 5 : 4;
    const fits = opts.filter((v) => own + v <= total);
    const pa = fits.length ? (S.his.pts[0] >= 10 ? Math.max(...fits) : Math.min(...fits)) : opts[0];
    const missing = total - own - pa;
    const strain = isT ? tr : 4;
    const E = isT ? h.stp(tr, S.his.len[tr][0]) : h.hp;
    const Tmin = E + S.his.pts[0];
    const out = (c, txt) => ({ call: c, id: "SLAM-BESLUT", text: txt, shows: { slamEnd: true, signoff: true } });
    if (missing >= 2) {
      // Utan trumf och utan känd fit: 5NT vore kungfråga, så man stannar via ett konstgjort relä (6NT efter 5♠)
      if (!isT) {
        if (resp === "5S") return out("6NT", "6NT: två ess saknas, men det går inte att stanna lägre.");
        const relay = bid(5, ["5C", "5D", "5H"].indexOf(resp) + 1);
        if (S.ok(relay)) return { call: relay, id: "SLAM-RELA", text: `${pretty(relay)}: konstgjort – ${missing} ess saknas, partnern ska bjuda 5NT som blir slutbud.`, shows: { relay: true, art: true } };
      }
      const stop = isT ? bid(5, tr) : "5NT";
      if (S.last && bid(S.last.level, S.last.strain) === stop) return out("Pass", `pass: ${missing >= 2 ? `vi saknar ${missing} ${isT ? "nyckelkort" : "ess"}` : "för lite styrka för slam"} – partnerns svar är rätt slutkontrakt.`);
      if (S.ok(stop)) return out(stop, `${pretty(stop)}: ${missing >= 2 ? `vi saknar ${missing} ${isT ? "nyckelkort" : "ess"}` : "för lite styrka för slam"} – stannar.`);
      return out(bid(6, strain), `${pretty(bid(6, strain))}: kan inte stanna lägre.`);
    }
    if (missing === 0 && Tmin >= 36) {
      const fixed = S.side.trump != null && S.side.trump < 4;
      if (isT && !fixed) return out(bid(7, strain), `${pretty(bid(7, strain))}: alla nyckelkort och minst 36 poäng.`); // trumfen bara underförstådd: ingen kungfråga
      const suits = sideSuits(strain), own4 = suits.filter((s) => h.has(s, "K")).length;
      if (own4 === suits.length) return out(bid(7, strain), `${pretty(bid(7, strain))}: alla ${isT ? "nyckelkort och sidokungar" : "ess och kungar"}, minst 36 poäng.`);
      if (strain === 0) return out("6C", "6♣: alla nyckelkort, men en sidokung saknas på egen hand.");
      return { call: "5NT", id: "SLAM-KUNGFRAGA", text: `5NT: kungfråga – alla ${isT ? "nyckelkort" : "ess"} finns.`, shows: { kingAsk: true, art: true } };
    }
    return out(bid(6, strain), `${pretty(bid(6, strain))}: ${missing ? "ett ess saknas" : "alla ess finns"} och minst 32 poäng – lillslam.`);
  }


  /** Kungarna som räknas: alla fyra i sang, annars de tre utanför trumffärgen. */
  const sideSuits = (tr) => [0, 1, 2, 3].filter((s) => s !== tr);

  /* Ett bud i kungfrågan efter 5NT: partnerns svar eller en fortsättning. */
  function kingTurn(h, S) {
    const k = S.side.king, end = (call, text) => ({ call, id: "SLAM-BESLUT", text, shows: { slamEnd: true, signoff: true } });
    const suits = sideSuits(k.tr), mine = suits.filter((s) => h.has(s, "K"));
    if (k.tr === 4) {
      if (S.me !== k.by) {
        const c = ["6C", "6D", "6H", "6S", "6C"][mine.length];
        return { call: c, id: "SLAM-KUNGSVAR", text: `${pretty(c)}: svar på kungfrågan (${mine.length} kungar).`, shows: { kingResp: c, art: true } };
      }
      const opts = { "6C": [0, 4], "6D": [1], "6H": [2], "6S": [3] }[k.resp] || [0];
      const fits = opts.filter((v) => mine.length + v <= 4), total = mine.length + (fits.length ? Math.min(...fits) : 0);
      return total === 4 ? end("7NT", "7NT: alla ess och kungar.") : end("6NT", "6NT: en kung saknas.");
    }
    const trump = bid(6, k.tr), seven = bid(7, k.tr);
    if (suits.every((s) => k.shown.includes(s) || h.has(s, "K"))) return end(seven, `${pretty(seven)}: alla tre sidokungarna kan räknas in.`);
    // Egna sidokungar visas i stigande ordning; en färg som hoppas över förnekar den kungen
    const next = mine.find((s) => !k.shown.includes(s) && s < k.tr && S.ok(bid(6, s)));
    if (!k.stopped && next != null) {
      const c = bid(6, next);
      return { call: c, id: "SLAM-KUNGSVAR", text: `${pretty(c)}: visar ${SYM[next]}K.`, shows: { kingShown: next, art: true } };
    }
    if (S.last && bid(S.last.level, S.last.strain) === trump) return end("Pass", "Pass: en sidokung saknas.");
    return { call: trump, id: "SLAM-BESLUT", text: `${pretty(trump)}: ingen mer sidokung att visa.`, shows: { kingStop: true, signoff: true } };
  }

  /* Svaret på stoppreläet i sang: 5NT som slutbud (har jag själv fit i reläfärgen är det ett naturligt stopp). */
  function relayTurn(h, S) {
    const x = S.last.strain;
    if (x < 4 && h.len[x] + S.his.len[x][0] >= 8) return { call: "Pass", id: "SLAM-PASS", text: "Pass: partnern har bestämt slutkontraktet." };
    return { call: "5NT", id: "SLAM-RELASVAR", text: "5NT: svar på reläet – slutbud.", shows: { slamEnd: true, signoff: true } };
  }

  Object.assign(B, { afterAnswer, answerAsk, kingTurn, relayTurn });
})(typeof self !== "undefined" ? self : this);
