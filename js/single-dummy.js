/* Ärlig dator: väljer kort utan att titta på de dolda händerna.
   Spelaren vid draget ser bara sin egen hand, träkarlen (när den är uppvänd), de spelade korten och vilka som
   visat renons. De dolda korten slumpas ut många gånger; för varje slump räknar lösaren ut hur bra varje kort är,
   och det kort som fungerar bäst i snitt vinner. Kort som är exakt lika bra lämnas till bokens regler (js/play-rules.js).
   Ren logik utan DOM – körs i lösarens Web Worker och i Node. Konventioner som js/engine.js. */
(function (root) {
  // Bokens regel för vilket kort som spelas ut i en färg (js/play-rules.js) – används för att tolka utspelet
  const Rules = root.PlayRules || (typeof require !== "undefined" ? (() => { try { return require("./play-rules.js"); } catch (e) { return null; } })() : null);
  // Budmotorn (js/bid) – vad varje bud visar enligt vårt system. Saknas den används bara de försiktiga reglerna nedan.
  const Bid = root.BidOstord || (typeof require !== "undefined" ? (() => { try { return require("./bid/ostord.js"); } catch (e) { return null; } })() : null);
  const pop = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  function rng(seed) {
    let x = (seed >>> 0) || 0x9e3779b9;
    return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  }

  /* ---------- Vad spelaren vid draget vet ---------- */
  const v_void = (voids, p, s) => (voids[p] >> s & 1) === 1;
  function view(st, bids) {
    const turn = st.turn;
    const ctrl = turn === st.dummy ? st.declarer : turn; // spelföraren styr träkarlen
    const dummyUp = st.history.length > 0 || st.trick.length > 0;
    const known = [ctrl];
    if (ctrl === st.declarer) known.push(st.dummy);
    else if (dummyUp) known.push(st.dummy);
    const hidden = [0, 1, 2, 3].filter((p) => !known.includes(p));
    const played = [0, 0, 0, 0];
    const voids = [0, 0, 0, 0]; // bitmask per plats: färger där platsen visat renons
    const tricks = st.history.map((t) => t.cards).concat(st.trick.length ? [st.trick] : []);
    for (const cards of tricks) {
      const led = cards[0].suit;
      for (const c of cards) { played[c.suit] |= 1 << c.rank; if (c.suit !== led) voids[c.seat] |= 1 << led; }
    }
    const pool = [];
    for (let s = 0; s < 4; s++) {
      let m = 0x1fff & ~played[s];
      for (const p of known) m &= ~st.hands[p][s];
      for (let r = 0; r < 13; r++) if (m >> r & 1) pool.push({ suit: s, rank: r });
    }
    // Antalet kort på varje dold hand är känt av alla (det följer av sticken)
    const sizes = hidden.map((p) => st.hands[p].reduce((a, m) => a + pop(m), 0));
    const byPlayer = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
    for (const cards of tricks) for (const c of cards) byPlayer[c.seat][c.suit] |= 1 << c.rank;
    // Slutsatser för de dolda händerna. "have" stryks för kort som syns eller redan spelats av någon annan.
    const cons = hidden.map((p) => {
      const x = JSON.parse(JSON.stringify(inferences(st, bids || [])[p]));
      for (let s = 0; s < 4; s++) {
        let elsewhere = played[s] & ~byPlayer[p][s];
        for (const k of known) elsewhere |= st.hands[k][s];
        x.have[s] &= ~elsewhere;
        x.have[s] &= ~byPlayer[p][s]; // redan spelat av platsen själv – uppfyllt
        if (v_void(voids, p, s)) x.len[s] = Math.min(x.len[s], pop(byPlayer[p][s]));
      }
      return x;
    });
    return { known, hidden, sizes, voids, pool, cons, byPlayer, hands: known.map((p) => st.hands[p].slice()) };
  }

  /* ---------- Slutsatser ur budgivning och utspel ----------
     Försiktiga gränser, så att de passar de flesta budsystem. Per plats: {min, max} hp, len[f] = minsta längd,
     maxLen[f] = högsta längd, balanced (ingen renons/singel), have = kort som platsen måste ha haft.
     Gäller handen som den var från början (kort på hand + kort platsen redan spelat). */
  const HCP = (m) => (m >> 12 & 1) * 4 + (m >> 11 & 1) * 3 + (m >> 10 & 1) * 2 + (m >> 9 & 1);
  const SEATIDX = { N: 0, E: 1, S: 2, W: 3 };
  const blank = () => ({ min: 0, max: 40, len: [0, 0, 0, 0], maxLen: [13, 13, 13, 13], balanced: false, have: [0, 0, 0, 0], follow: [null, null, null, null], discard: [null, null, null, null], trump: -1, lead: null });
  function inferences(st, bids) {
    const c = [0, 1, 2, 3].map(blank);
    const shown = bidMeanings(bids);
    const artIdx = new Set(shown ? shown.art : []);
    let opened = -1; // platsen som öppnade
    const acted = [false, false, false, false], bidSuits = [[], [], [], []];
    (bids || []).forEach((b, bi) => {
      const p = SEATIDX[b.seat];
      if (p === undefined) return;
      const call = String(b.call || "").trim().toUpperCase();
      const m = call.match(/^([1-7])(C|D|H|S|NT|N)$/);
      const first = !acted[p];
      acted[p] = true;
      if (!m) {
        if (call === "PASS" && first && opened < 0) c[p].max = Math.min(c[p].max, 12); // passade i första varvet utan öppning
        return;
      }
      const level = +m[1], nt = m[2] === "NT" || m[2] === "N", suit = nt ? -1 : "SHDC".indexOf(m[2]);
      const conv = !!b.convention || artIdx.has(bi);
      if (opened < 0) { // öppningsbud
        opened = p;
        if (nt && level === 1) { c[p].min = Math.max(c[p].min, 14); c[p].max = Math.min(c[p].max, 18); c[p].balanced = true; }
        else if (nt && level === 2) { c[p].min = Math.max(c[p].min, 19); c[p].max = Math.min(c[p].max, 24); c[p].balanced = true; }
        else if (!nt && level === 1) { c[p].min = Math.max(c[p].min, 10); c[p].max = Math.min(c[p].max, 22); }
        else if (!nt && level >= 3 && !conv) { c[p].max = Math.min(c[p].max, 11); c[p].len[suit] = Math.max(c[p].len[suit], 6); }
      } else if (Math.abs(p - opened) % 2 === 1 && first && !nt && !conv) { // inkliv i färg
        c[p].min = Math.max(c[p].min, 7); c[p].len[suit] = Math.max(c[p].len[suit], 5);
      } else if (first) c[p].min = Math.max(c[p].min, 5); // svarshandens första bud
      if (!nt && !conv) {
        const partner = (p + 2) & 3;
        const raise = bidSuits[partner].includes(suit);
        const n = bidSuits[p].includes(suit) ? 5 : raise ? 3 : level === 1 && suit >= 2 ? 3 : 4; // återbjuden färg 5+, höjning 3+, 1♣/1♦ 3+
        c[p].len[suit] = Math.max(c[p].len[suit], n);
        bidSuits[p].push(suit);
      }
    });
    // Markeringar (bokens: lågt = positivt, högt = negativt). Bara första kortet en spelare lägger i en färg räknas.
    //  - Bekänner när partnern spelat ut och försöker inte vinna sticket: lågt → honnör (E/K/D) eller dubbelton i
    //    trumfkontrakt, högt → ingen honnör.
    //  - Sakar: lågt → ess eller kung i färgen, högt → inget ess.
    const tricks = st.history.map((t) => t.cards).concat(st.trick.length ? [st.trick] : []);
    const seen = [0, 1, 2, 3].map(() => [false, false, false, false]);
    for (const cards of tricks) {
      const led = cards[0].suit;
      cards.forEach((card, i) => {
        const p = card.seat, first = !seen[p][card.suit];
        seen[p][card.suit] = true;
        if (!first || i === 0 || ((p & 1) === (st.declarer & 1)) || card.rank >= 9) return; // bara försvararnas småkort
        const kind = card.rank <= 3 ? "pos" : card.rank >= 5 ? "neg" : null; // 2–5 lågt, 7–10 högt, 6 neutralt
        if (!kind) return;
        if (card.suit !== led) { c[p].discard[card.suit] = kind; return; }
        if (cards[0].seat !== ((p + 2) & 3)) return; // partnern måste ha spelat ut
        let best = cards[0];
        for (const x of cards.slice(1, i)) if (x.suit === best.suit ? x.rank > best.rank : x.suit === st.trump && best.suit !== st.trump) best = x;
        const tries = card.suit === best.suit ? card.rank > best.rank : card.suit === st.trump && best.suit !== st.trump;
        if (!tries) c[p].follow[card.suit] = kind;
      });
    }
    // Utspelet: en honnör (kung ner till tia) lovar kortet närmast under – om det inte syns någon annanstans
    if (st.history.length || st.trick.length) {
      const lead = st.history.length ? st.history[0].cards[0] : st.trick[0];
      if (lead.rank >= 8 && lead.rank <= 11) c[lead.seat].have[lead.suit] |= 1 << (lead.rank - 1);
      // Utspelaren följde bokens regel för vilket kort i färgen (mjuk slutsats, släpps som markeringarna)
      c[lead.seat].lead = { suit: lead.suit, rank: lead.rank };
    }
    applyBidMeanings(c, shown);
    c.forEach((x) => { x.trump = st.trump; });
    return c;
  }
  /* Budmotorns tolkning av hela budgivningen (js/bid) ersätter de försiktiga gränserna: hp-intervall (±1 i marginal,
     eftersom stödpoäng ingår i vissa intervall), minsta längder och förnekade längder (högst 4 kort), för alla fyra.
     Konstgjorda bud (Stayman, överföring, Herbert …) räknas inte som längd i den bjudna färgen. */
  const bidCache = new Map();
  let useBid = true; // kan stängas av för mätningar (tools/measure-bud.js)
  function bidMeanings(bids) {
    if (!useBid || !Bid || !bids || !bids.length) return null;
    const norm = (x) => { const u = String(x || "").trim().toUpperCase(); return u === "PASS" ? "Pass" : u === "DOUBLE" || u === "X" ? "Double" : u === "REDOUBLE" || u === "XX" ? "Redouble" : u.replace(/^([1-7])N$/, "$1NT"); };
    const calls = bids.map((b) => norm(b.call)), key = bids[0].seat + calls.join(",");
    let shown = bidCache.get(key);
    if (shown === undefined) {
      try { shown = Bid.shownAll(calls, bids[0].seat); } catch (e) { shown = null; }
      if (bidCache.size > 50) bidCache.clear();
      bidCache.set(key, shown);
    }
    return shown;
  }
  function applyBidMeanings(c, shown) {
    if (!shown) return;
    for (const seat of "NESW") {
      const r = shown[seat], x = c[SEATIDX[seat]];
      if (!r) continue;
      // Budmotorn är auktoritet där den vet något; de försiktiga reglerna gäller annars
      if (r.pts[0] > 0 || r.pts[1] < 37) { x.min = Math.max(0, r.pts[0] - 1); x.max = Math.min(40, r.pts[1] + 1); }
      for (let b = 0; b < 4; b++) {
        const s = 3 - b; // budmotorn: 0=♣..3=♠, här: 0=♠..3=♣
        const [mn, mx] = r.len[b];
        x.len[s] = mn;
        if (mx <= 4) x.maxLen[s] = Math.max(mn, mx);
      }
      if (r.bal) x.balanced = true;
    }
  }
  // Uppfyller handen (som den var från början) slutsatserna?
  const HONORS = (1 << 12) | (1 << 11) | (1 << 10); // E K D
  function fits(h, cons, level) {
    if (level === undefined) level = 2;
    if (level <= 0) return true;
    const pts = h.reduce((a, m) => a + HCP(m), 0);
    if (pts < cons.min || pts > cons.max) return false;
    for (let s = 0; s < 4; s++) {
      const n = pop(h[s]);
      if (n < cons.len[s] || n > cons.maxLen[s]) return false;
      if (cons.balanced && n < 2) return false;
      if ((h[s] & cons.have[s]) !== cons.have[s]) return false;
      if (level < 2) continue;
      const f = cons.follow[s], d = cons.discard[s];
      if (f === "pos" && !(h[s] & HONORS) && !(cons.trump >= 0 && s !== cons.trump && n === 2)) return false;
      if (f === "neg" && (h[s] & HONORS)) return false;
      if (d === "pos" && !(h[s] & ((1 << 12) | (1 << 11)))) return false;
      if (d === "neg" && (h[s] >> 12 & 1)) return false;
    }
    if (level >= 2 && cons.lead && Rules) {
      const rs = [];
      for (let r = 12; r >= 0; r--) if (h[cons.lead.suit] >> r & 1) rs.push(r);
      const lc = Rules.leadCard(rs, cons.trump < 0);
      if (!lc || lc.rank !== cons.lead.rank) return false;
    }
    return true;
  }

  /* ---------- En slumpad giv som stämmer med det spelaren vet ---------- */
  // Slumpar en giv som uppfyller slutsatserna. Går det inte släpps först markeringarna, sedan allt (då är v.relaxed satt).
  function sample(v, rnd) {
    for (const [level, tries] of [[2, 200], [1, 200]]) {
      if (v.level !== undefined && v.level < level) continue; // redan nedtrappad i tidigare slump
      for (let k = 0; k < tries; k++) {
        const h = sampleFree(v, rnd);
        if (!h) return null;
        if (v.hidden.every((p, i) => fits(h[p].map((m, s) => m | v.byPlayer[p][s]), v.cons[i], level))) { v.level = level; return h; }
      }
    }
    v.level = 0;
    v.relaxed = true;
    return sampleFree(v, rnd);
  }
  function sampleFree(v, rnd) {
    const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    // Kort i färger där någon dold hand visat renons delas ut först, så att de alltid får plats
    const tight = (c) => v.hidden.some((p) => v.voids[p] >> c.suit & 1);
    for (let attempt = 0; attempt < 50; attempt++) {
      const order = shuffle(v.pool.filter(tight)).concat(shuffle(v.pool.filter((c) => !tight(c))));
      const h = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
      v.known.forEach((p, i) => { h[p] = v.hands[i].slice(); });
      const room = v.sizes.slice();
      let ok = true;
      for (const c of order) {
        const can = v.hidden.map((p, i) => (room[i] > 0 && !(v.voids[p] >> c.suit & 1) ? room[i] : 0));
        const total = can.reduce((a, b) => a + b, 0);
        if (!total) { ok = false; break; }
        let x = rnd() * total, i = 0;
        while (x >= can[i]) { x -= can[i]; i++; }
        h[v.hidden[i]][c.suit] |= 1 << c.rank;
        room[i]--;
      }
      if (ok) return h;
    }
    return null;
  }

  /* ---------- Lagliga kort och likvärdiga kort ---------- */
  function legal(st) {
    const hand = st.hands[st.turn], out = [];
    const led = st.trick.length ? st.trick[0].suit : -1, follow = led >= 0 && hand[led] !== 0;
    for (let s = 0; s < 4; s++) {
      if (follow && s !== led) continue;
      for (let r = 12; r >= 0; r--) if (hand[s] >> r & 1) out.push({ suit: s, rank: r });
    }
    return out;
  }
  // Kort i samma färg är likvärdiga i en giv om alla valörer mellan dem finns hos spelaren själv eller redan är spelade
  function sameGroup(h, turn, trick, a, b) {
    if (a.suit !== b.suit) return false;
    const lo = Math.min(a.rank, b.rank), hi = Math.max(a.rank, b.rank);
    let others = 0;
    for (let p = 0; p < 4; p++) if (p !== turn) others |= h[p][a.suit];
    for (const c of trick) if (c.suit === a.suit) others &= ~(1 << c.rank);
    for (let r = lo + 1; r < hi; r++) if (others >> r & 1) return false;
    return true;
  }

  // Alla lagliga kort i samma färg och inget kort emellan finns kvar hos någon annan (inte heller i pågående stick):
  // då spelar det ingen roll vilket som läggs, och det går att se utan att kika på de dolda händerna.
  function equivalent(st, cards) {
    const s = cards[0].suit;
    if (cards.some((c) => c.suit !== s)) return false;
    let mine = st.hands[st.turn][s];
    for (const t of st.history) for (const c of t.cards) if (c.suit === s) mine |= 1 << c.rank;
    for (let r = cards[cards.length - 1].rank + 1; r < cards[0].rank; r++) if (!(mine >> r & 1)) return false;
    return true;
  }

  /** Väljer kortet för st.turn utan att titta på de dolda händerna.
      solver.solve(hands, trump, trick, turn) -> {value, optimal, cards?} (DDS ger cards med stick för varje kort).
      opts: {seed, budget (ms), min, max, bids (budgivningen, för slutsatser om de dolda händerna)}. Returnerar {cards: de bästa korten, samples, stats: [{suit,rank,hit,tricks}]}. */
  function decide(solver, st, opts) {
    const o = Object.assign({ seed: 1, budget: 1200, min: 4, max: 24 }, opts || {});
    const cards = legal(st);
    if (cards.length <= 1 || (!o.detail && equivalent(st, cards))) return { cards, samples: 0, stats: [] };
    const v = view(st, o.bids), rnd = rng(o.seed);
    const side = st.turn & 1, declSide = st.declarer & 1, need = st.level + 6;
    const goal = side === declSide ? need - st.tricks[side] : 14 - need - st.tricks[side];
    const left = st.hands[st.turn].reduce((a, m) => a + pop(m), 0);
    const tot = cards.map(() => ({ hit: 0, tricks: 0 }));
    const per = o.detail ? cards.map(() => ({ hit: [], tricks: [] })) : null;
    const t0 = now();
    let n = 0;
    while (n < o.max && (n < o.min || now() - t0 < o.budget)) {
      const h = sample(v, rnd);
      if (!h) break;
      const r = solver.solve(h, st.trump, st.trick, st.turn);
      const mine = (ns) => ((st.turn & 1) === 0 ? ns : left - ns);
      cards.forEach((c, i) => {
        let t;
        if (r.cards) { const x = r.cards.find((y) => y.suit === c.suit && y.rank === c.rank); t = x ? x.score : 0; }
        else { // JS-lösaren: bara de optimala korten (ett per grupp av likvärdiga) och värdet
          const best = mine(r.value);
          t = r.optimal.some((y) => sameGroup(h, st.turn, st.trick, y, c)) ? best : best - 1;
        }
        tot[i].tricks += t;
        if (t >= goal) tot[i].hit++;
        if (per) { per[i].hit.push(t >= goal ? 1 : 0); per[i].tricks.push(t); }
      });
      n++;
    }
    if (!n) return null;
    // Först: hur ofta kortet når målet (hemgång resp. straff). Sedan: flest stick i snitt.
    const val = (x) => x.hit * 100 + x.tricks;
    const best = Math.max(...tot.map(val));
    const stats = cards.map((c, i) => Object.assign({ suit: c.suit, rank: c.rank, hit: tot[i].hit / n, tricks: tot[i].tricks / n }, per && { hits: per[i].hit, all: per[i].tricks }));
    return { cards: cards.filter((c, i) => val(tot[i]) === best), samples: n, stats, relaxed: !!v.relaxed };
  }

  /** Delar ett slumpprov i k delar med olika frön, en per worker. */
  function split(o, k) {
    return Array.from({ length: k }, (_, i) => Object.assign({}, o, { seed: (o.seed + i * 104729) >>> 0, min: Math.ceil(o.min / k), max: Math.ceil(o.max / k) }));
  }
  /** Slår ihop delarnas svar (kräver detail: true) till ett, som om alla givar räknats på samma ställe. */
  function merge(parts) {
    const got = parts.filter((p) => p && p.stats.length);
    if (got.length < 2) return got[0] || parts[0];
    const n = got.reduce((a, p) => a + p.samples, 0), sum = (a) => a.reduce((x, y) => x + y, 0);
    const stats = got[0].stats.map((c) => {
      const same = got.map((p) => p.stats.find((x) => x.suit === c.suit && x.rank === c.rank));
      const hits = [].concat(...same.map((x) => x.hits)), all = [].concat(...same.map((x) => x.all));
      return { suit: c.suit, rank: c.rank, hit: sum(hits) / n, tricks: sum(all) / n, hits, all };
    });
    const val = (x) => x.hit * 100 + x.tricks, best = Math.max(...stats.map(val));
    return { cards: stats.filter((x) => val(x) === best).map((x) => ({ suit: x.suit, rank: x.rank })), samples: n, stats, relaxed: got.some((p) => p.relaxed) };
  }

  const api = { split, merge, view, sample, decide, legal, rng, inferences, fits, setBidEngine: (on) => { useBid = !!on; } };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SingleDummy = api;
})(typeof self !== "undefined" ? self : this);
