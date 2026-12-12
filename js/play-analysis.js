/* Spelanalys: vilka kort kostade (eller räddade) mest, bedömt med ärligt spel (js/single-dummy.js).
   Ren logik utan DOM. positions() återskapar lägena före varje val; judge() jämför det spelade kortet med övriga lagliga. */
(function (root) {
  const E = root.Engine || (typeof require !== "undefined" ? require("./engine.js") : null);
  const clone = (st) => ({
    hands: st.hands.map((h) => h.slice()), trump: st.trump, level: st.level, declarer: st.declarer, dummy: st.dummy,
    leader: st.leader, turn: st.turn, trick: st.trick.map((c) => ({ seat: c.seat, suit: c.suit, rank: c.rank })),
    tricks: st.tricks.slice(), done: false, pending: false,
    history: st.history.map((t) => ({ winner: t.winner, cards: t.cards.map((c) => ({ seat: c.seat, suit: c.suit, rank: c.rank })) })),
  });
  /** Lägena före varje val med minst två lagliga kort, för de platser som isControlled pekar ut.
      history = färdiga stick [{cards:[{seat,suit,rank}], winner}]. */
  function positions(hands, contract, declarer, history, isControlled) {
    const st = E.newPlay({ hands, contract, declarer }), out = [];
    history.forEach((t, ti) => {
      t.cards.forEach((c, pi) => {
        if (st.turn === c.seat && isControlled(c.seat) && E.legalCards(st, c.seat).length >= 2)
          out.push({ trick: ti + 1, pos: pi, seat: c.seat, card: { suit: c.suit, rank: c.rank }, st: clone(st) });
        E.playCard(st, { suit: c.suit, rank: c.rank });
      });
      E.finishTrick(st);
    });
    return out;
  }
  const same = (a, b) => a.suit === b.suit && a.rank === b.rank;
  /** stats = [{suit,rank,hit,tricks}] från SingleDummy.decide. Returnerar null om inget anmärkningsvärt, annars
      {kind:"miss"|"good", loss, best, mine, other}. hit = andel slumpade givar där kortet når målet. */
  function judge(stats, card) {
    const mine = stats.find((x) => same(x, card));
    if (!mine || stats.length < 2) return null;
    const val = (x) => x.hit * 10 + x.tricks;
    const top = stats.reduce((a, b) => (val(b) > val(a) ? b : a));
    const loss = top.hit - mine.hit, tloss = top.tricks - mine.tricks;
    if (loss >= 0.12 || tloss >= 0.5) return { kind: "miss", score: val(top) - val(mine), best: top, mine };
    if (val(top) - val(mine) < 0.05) {
      const others = stats.filter((x) => !same(x, mine) && val(x) < val(mine) - 0.05).sort((a, b) => val(a) - val(b));
      if (others.length && others.length >= (stats.length - 1) / 2) {
        const med = others[others.length >> 1];
        if (mine.hit - med.hit >= 0.3 || mine.tricks - med.tricks >= 1) return { kind: "good", score: val(mine) - val(med), best: mine, mine, other: med };
      }
    }
    return null;
  }
  /** Väljer de viktigaste: upp till 3 misstag och 2 bra drag, i spelordning. */
  function pick(moments) {
    const top = (k, n) => moments.filter((m) => m.kind === k).sort((a, b) => b.score - a.score).slice(0, n);
    return top("miss", 3).concat(top("good", 2)).sort((a, b) => a.trick - b.trick || a.pos - b.pos);
  }
  const api = { positions, judge, pick, clone };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PlayAnalysis = api;
})(typeof self !== "undefined" ? self : this);
