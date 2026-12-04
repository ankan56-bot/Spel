/* Tunt JS-lager ovanpå DDS-modulen (dds/dist/spel_dds.js + .wasm).
   Fungerar i Web Worker och i Node. Samma konventioner som js/engine.js:
   platser 0=N 1=E 2=S 3=W, färger 0=S 1=H 2=D 3=C, valörer 0..12, trumf -1 = sang. */
function wrapSpelDds(M) {
  const masksPtr = M._malloc(16 * 4), trickPtr = M._malloc(6 * 4), outPtr = M._malloc(40 * 4);
  const heap = () => M.HEAP32; // HEAP32 byts ut om minnet växer
  const den = (trump) => (trump < 0 ? 4 : trump);
  function setHands(hands) {
    const h = heap(), b = masksPtr >> 2;
    for (let p = 0; p < 4; p++) for (let s = 0; s < 4; s++) h[b + p * 4 + s] = hands[p][s];
  }
  const fail = (code) => { throw new Error("DDS-fel " + code); };
  return {
    /** Som createSolver().solve: {value: NS:s stick av de återstående (inkl. pågående),
        optimal: [{suit,rank}] för den som spelar, cards: [{suit,rank,score}] för alla lagliga kort}. */
    solve(hands, trump, trick, turn) {
      setHands(hands);
      const h = heap(), tb = trickPtr >> 2;
      for (let i = 0; i < 3; i++) { h[tb + 2 * i] = trick[i] ? trick[i].suit : 0; h[tb + 2 * i + 1] = trick[i] ? trick[i].rank : 0; }
      const leader = trick.length ? trick[0].seat : turn;
      const r = M._spel_dds_solve(den(trump), leader, trick.length, trickPtr, masksPtr, outPtr);
      if (r !== 1) fail(r);
      const o = heap(), ob = outPtr >> 2, n = o[ob], cards = [];
      for (let k = 0; k < n; k++) cards.push({ suit: o[ob + 1 + 3 * k], rank: o[ob + 2 + 3 * k], score: o[ob + 3 + 3 * k] });
      let left = 0;
      for (let s = 0; s < 4; s++) for (let m = hands[turn][s]; m; m &= m - 1) left++;
      const best = Math.max(...cards.map((c) => c.score));
      return {
        value: (turn & 1) === 0 ? best : left - best,
        optimal: cards.filter((c) => c.score === best).map((c) => ({ suit: c.suit, rank: c.rank })),
        cards,
      };
    },
    /** NS:s stick när leader spelar ut från en ställning med hela stick. */
    tricksNS(hands, trump, leader) {
      setHands(hands);
      const r = M._spel_dds_tricks(den(trump), leader, masksPtr);
      if (r < 0) fail(r);
      let left = 0;
      for (let s = 0; s < 4; s++) for (let m = hands[leader][s]; m; m &= m - 1) left++;
      return (leader & 1) === 0 ? r : left - r;
    },
  };
}
if (typeof module !== "undefined" && module.exports) module.exports = { wrapSpelDds };
