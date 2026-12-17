/* Blandade pass på valsidan. s.topics innehåller då bara en nyckel: "mix:all" (Spela), "mix:def" (Försvar)
   eller "mix:comp" (Störd budgivning). Allt räknas ur slumptalet, så flera iPads får samma givar.
   Ren logik utan DOM – fungerar i webbläsare och Node. */
(function (root) {
  const range = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i));
  const PLAIN = [...range("G", 1, 10), ...range("G", 17, 35), "G41"]; // Budträning utan motbud
  const COMP = [...range("G", 11, 16), ...range("G", 36, 40), "G42"];
  const FALLOR = range("F", 1, 3);
  const BLOCK = { plain: 6, comp: 2, def: 2 };

  function random(seed) {
    let t = seed >>> 0;
    return () => { t = (t + 0x6D2B79F5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  }
  function shuffle(list, rnd) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const disturbed = (d) => (d.auction || []).some((b) => "EW".includes(b.seat) && String(b.call).toUpperCase() !== "PASS");

  /** Vilka givfiler (namn utan .json) som behövs. Spela hämtar ett urval kapitel så att det går snabbt. */
  function files(mode, seed) {
    if (mode === "mix:def") return [...FALLOR, ...shuffle(PLAIN, random(seed)).slice(0, 8)];
    if (mode === "mix:comp") return COMP.slice();
    const rnd = random(seed);
    return [...shuffle(PLAIN, rnd).slice(0, 8), ...shuffle(COMP, rnd).slice(0, 3), ...FALLOR];
  }

  /** Färdig givlista. data = {filnamn: [givar]}. seen(id) = redan spelad (de sorteras bort så länge det finns andra).
      Givar med _fd vrids sedan så att man försvarar. */
  function build(mode, data, seed, seen) {
    const rnd = random(seed ^ 0x5bf03635);
    const fresh = (list) => { const f = seen ? list.filter((d) => !seen(d.id)) : list; return shuffle(f.length ? f : list, rnd); };
    const defend = (list) => list.map((d) => Object.assign({}, d, { _fd: 1 }));
    const names = files(mode, seed), take = (test) => names.filter(test).flatMap((n) => data[n] || []);
    if (mode === "mix:def") return defend([...fresh(take((n) => n[0] === "F")), ...fresh(take((n) => n[0] === "G").filter((d) => !disturbed(d)))]);
    if (mode === "mix:comp") return fresh(take(() => true).filter(disturbed));
    const bidding = take((n) => n[0] === "G"), quiet = fresh(bidding.filter((d) => !disturbed(d)));
    // Försvar: försvarsfällorna plus var fjärde vanlig giv, vriden
    const pools = {
      plain: quiet.filter((_, i) => i % 4 !== 3),
      comp: fresh(bidding.filter(disturbed)),
      def: defend(fresh([...take((n) => n[0] === "F"), ...quiet.filter((_, i) => i % 4 === 3)])),
    };
    const out = [];
    while (Object.keys(BLOCK).every((k) => pools[k].length >= BLOCK[k])) {
      const block = Object.keys(BLOCK).flatMap((k) => pools[k].splice(0, BLOCK[k]));
      out.push(...shuffle(block, rnd));
    }
    return out.length ? out : shuffle([...pools.plain, ...pools.comp, ...pools.def], rnd);
  }

  const api = { files, build, disturbed, BLOCK };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Mix = api;
})(typeof self !== "undefined" ? self : this);
