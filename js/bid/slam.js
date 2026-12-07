/* Budmotorn – SLAM: svar på essfrågan och fortsättningen efter svaret (EGEN skala).
   Del av budmotorn; laddas före js/bid/ostord.js (se README). Delarna delar objektet BidDelar (js/bid/delar.js). */
(function (root) {
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.BidCore;
  const { STRAINS, SYM, NAME, hand, parseCall, bid, rankOf, isBid, pretty, sideOf, nextSeat, partnerOf, auctionInfo, unknown, narrow, legal } = C;
  const B = typeof module !== "undefined" && module.exports ? require("./delar.js") : (root.BidDelar = root.BidDelar || {});
  const NT = (...a) => B.NT(...a);

  /* =====================================================================
     Slammodul (profil EGEN, version 1 – essfrågan; kungfrågan läggs till senare)
     Trumf (fem nyckelkort: fyra ess och trumfkungen): 5♣ 0/4, 5♦ 1/5, 5♥ 2, 5♠ 3. Sang: 5♣ 0/4, 5♦ 1, 5♥ 2, 5♠ 3 (beslut 2026-12-07).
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
    const haveQ = isT && h.has(tr, "Q"); // skalan visar ingen trumfdam: storslam kräver att vi själva har den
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


  Object.assign(B, { afterAnswer, answerAsk });
})(typeof self !== "undefined" ? self : this);
