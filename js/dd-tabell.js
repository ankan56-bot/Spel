/* Förräknade double dummy-tabeller (ddtabeller.json). Ren logik utan DOM – fungerar i webbläsare och Node.
   Filen har ett id per giv: "<kontrollsumma>:<20 tecken>". Tecknen är antal stick (0–13, hex) för spelföraren
   på N, Ö, S, V i ordningen NT, ♠, ♥, ♦, ♣. Kontrollsumman gäller händerna, så en giv som bytts ut (eller vridits)
   hittar ändå rätt värden – och en giv med andra kort får ingen tabell utan räknas som förut.
   Skapas av tools/dd-tabell.js. */
(function (root) {
  const SEATS = "NESW", DEN = ["NT", "S", "H", "D", "C"], SUITS = "SHDC", ORDER = "AKQJT98765432";
  const NEXT = { N: "E", E: "S", S: "W", W: "N" };

  const hand = (h) => SUITS.split("").map((s) => String(h[s] || "").toUpperCase().replace(/10/g, "T").split("").sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join("")).join(".");
  /** Kontrollsumma (FNV-1a, 8 hextecken) över de fyra händerna. */
  function hash(hands) {
    const t = SEATS.split("").map((p) => p + hand(hands[p])).join("|");
    let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, "0");
  }
  /** cells: {[platsindex + valör]: stick} med platsindex 0=N … 3=V och valör NT/S/H/D/C → "<summa>:<20 tecken>". */
  function encode(hands, cells) {
    let s = "";
    for (let seat = 0; seat < 4; seat++) for (const d of DEN) s += cells[seat + d].toString(16);
    return hash(hands) + ":" + s;
  }
  /** Hämtar tabellen för en giv ur filens innehåll. Hittar den också när givens händer vridits 1–3 steg medsols
      (försvarsläget). Ger {[platsindex + valör]: stick} för givens egna platser, eller null. */
  function lookup(table, deal) {
    const e = table && deal && table[deal.id];
    if (typeof e !== "string" || !deal.hands) return null;
    const [h, v] = e.split(":");
    if (!v || v.length !== 20) return null;
    // r = antal steg givens händer vridits från originalet; originalhanden på plats p ligger nu på NEXT^r(p)
    let back = deal.hands;
    for (let r = 0; r < 4; r++) {
      if (hash(back) === h) {
        const cells = {};
        for (let p = 0; p < 4; p++) {
          let q = SEATS[p];
          for (let i = 0; i < r; i++) q = NEXT[q];
          DEN.forEach((d, k) => { cells[SEATS.indexOf(q) + d] = parseInt(v[p * 5 + k], 16); });
        }
        return cells;
      }
      const prev = {};
      for (const p of SEATS) prev[p] = back[NEXT[p]]; // vrid ett steg tillbaka och pröva igen
      back = prev;
    }
    return null;
  }
  const api = { hash, encode, lookup, DEN };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DdTabell = api;
})(typeof self !== "undefined" ? self : this);
