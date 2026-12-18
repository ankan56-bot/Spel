/* Stickprov över budmotorns val: vilka händer får just det här budet? (ren logik, delas av webbläsaren, workern och Node)
   Varje fördelning (560 st) får lika många slumpade händer; motorn (decide) avgör vilka som ger exakt de bud platsen gav.
   Det som aldrig förekommer är det som buden uteslöt (t.ex. 4 hjärter efter 1♠ över 1♥). Se tools/budsample.js. */
(function (root) {
  const RANKS = "AKQJT98765432", SUITS = ["S", "H", "D", "C"];
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const COMB = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
  const SHAPES = (() => { const o = []; for (let a = 0; a <= 13; a++) for (let b = 0; b <= 13 - a; b++) for (let c = 0; c <= 13 - a - b; c++) o.push([a, b, c, 13 - a - b - c]); return o; })(); // ♠ ♥ ♦ ♣
  const SHAPE_P = SHAPES.map((l) => l.reduce((p, n) => p * COMB(13, n), 1) / COMB(52, 13));
  function handOfShape(rand, lens) {
    const h = { S: "", H: "", D: "", C: "" };
    SUITS.forEach((s, i) => { const r = [...RANKS]; for (let j = r.length - 1; j > 0; j--) { const x = Math.floor(rand() * (j + 1)); [r[j], r[x]] = [r[x], r[j]]; } h[s] = r.slice(0, lens[i]).sort((a, b) => RANKS.indexOf(a) - RANKS.indexOf(b)).join(""); });
    return h;
  }
  /** O = BidOstord. Fördelningarna part, part+parts, ...: per händer i varje. Returnerar acc[fördelning] = antal godkända. */
  function sampleShapes(O, { calls, dealer, k, per, seed, part, parts }) {
    const rand = rng(seed), mine = []; for (let i = k % 4; i <= k; i += 4) mine.push(i);
    const acc = new Array(SHAPES.length).fill(0);
    for (let si = part; si < SHAPES.length; si += parts) for (let n = 0; n < per; n++) {
      const h = handOfShape(rand, SHAPES[si]); let ok = true;
      for (const i of mine) { let r; try { r = O.decide(h, calls.slice(0, i), dealer); } catch (e) { ok = false; break; } if (r.call !== calls[i]) { ok = false; break; } }
      if (ok) acc[si]++;
    }
    return acc;
  }
  /** Längdgränser per färg (index 0–3 = ♣♦♥♠) och viktade fördelningar ur acc. */
  function shapeSummary(acc, per) {
    const len = [0, 1, 2, 3].map(() => ({ min: 99, max: -1, dist: Array(14).fill(0) })); let tot = 0;
    SHAPES.forEach((l, si) => { if (!acc[si]) return; const w = SHAPE_P[si] * acc[si] / per; tot += w; l.forEach((n, i) => { const o = len[3 - i]; o.min = Math.min(o.min, n); o.max = Math.max(o.max, n); o.dist[n] += w; }); });
    len.forEach((o) => { o.dist = o.dist.map((x) => (tot ? x / tot : 0)); });
    return { len, share: tot };
  }
  const api = { SHAPES, SHAPE_P, rng, handOfShape, sampleShapes, shapeSummary };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.BudSampCore = api;
})(typeof self !== "undefined" ? self : this);
