/* Spelanalys. Visar bara stora misstag som kostade kontraktet (eller beten). Ren logik utan DOM – körs i
   lösarens Web Worker och i Node.
   1. Facit: dubbeldummy på den verkliga given visar vid vilka kort hemgången (eller beten) försvann.
      Gick det inte ens med perfekt spel sägs bara det.
   2. Kunde du veta det? Bara de korten prövas ärligt med många slumpade givar (js/single-dummy.js). */
(function (root) {
  const node = typeof require !== "undefined";
  const E = root.Engine || (node ? require("./engine.js") : null);
  const SD = () => root.SingleDummy || (node ? require("./single-dummy.js") : null);
  const R = () => root.PlayRules || (node ? require("./play-rules.js") : null);

  const GLYPH = ["♠", "♥", "♦", "♣"], SV = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]; // samma beteckningar som på korten
  const NAME = ["Nord", "Öst", "Syd", "Väst"];
  const txt = (c) => GLYPH[c.suit] + SV[c.rank];
  const same = (a, b) => a.suit === b.suit && a.rank === b.rank;
  const clone = (st) => ({
    hands: st.hands.map((h) => h.slice()), trump: st.trump, level: st.level, declarer: st.declarer, dummy: st.dummy,
    leader: st.leader, turn: st.turn, trick: st.trick.map((c) => ({ seat: c.seat, suit: c.suit, rank: c.rank })),
    tricks: st.tricks.slice(), done: false, pending: false,
    history: st.history.map((t) => ({ winner: t.winner, cards: t.cards.map((c) => ({ seat: c.seat, suit: c.suit, rank: c.rank })) })),
  });
  // Stick som sidan behöver: spelföraren för hemgång, försvaret för bet
  const goalOf = (st, side) => (side === E.side(st.declarer) ? st.level + 6 : 8 - st.level);

  /** Steg 1. Alla spelade kort med dubbeldummyvärden sett från "vår" sida (den som analyseras).
      history = färdiga stick, controlled = [bool x4] för platserna som användaren styr. */
  function timeline(solver, hands, contract, declarer, history, controlled) {
    const st = E.newPlay({ hands, contract, declarer }), out = [];
    const first = controlled.indexOf(true);
    if (first < 0) return { side: 0, steps: out };
    const side = E.side(first), goal = goalOf(st, side);
    history.forEach((t, ti) => {
      t.cards.forEach((c, pi) => {
        const card = { suit: c.suit, rank: c.rank }, seat = st.turn;
        const left = 13 - st.history.length;
        const r = solver.solve(st.hands, st.trump, st.trick, seat);
        const ours = (score) => st.tricks[side] + (E.side(seat) === side ? score : left - score);
        const best = Math.max(...r.cards.map((x) => x.score));
        const mine = r.cards.find((x) => same(x, card)).score;
        out.push({
          trick: ti + 1, pos: pi, seat, card, st: clone(st), user: controlled[seat] && E.side(seat) === side,
          choices: E.legalCards(st, seat).length, before: ours(best), after: ours(mine),
          lost: ours(best) >= goal && ours(mine) < goal, gift: ours(best) < goal && ours(mine) >= goal,
          dd: r.cards,
        });
        E.playCard(st, card);
      });
      E.finishTrick(st);
    });
    return { side, goal, steps: out, start: out.length ? out[0].before : 0 };
  }

  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const stderr = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / Math.max(1, a.length - 1) / a.length); };
  /** Jämför det spelade kortet med det ärligt bästa, givning för givning (samma slumpade givar). */
  function compare(stats, card) {
    const mine = stats.find((x) => same(x, card));
    const val = (x) => x.hit * 100 + x.tricks;
    const best = stats.reduce((a, b) => (val(b) > val(a) ? b : a), mine);
    const d = best.hits.map((h, i) => h - mine.hits[i]), t = best.all.map((v, i) => v - mine.all[i]);
    return { mine, best, diff: mean(d), se: stderr(d), tdiff: mean(t), tse: stderr(t), n: d.length };
  }
  // "Stort": minst 20 procentenheter sämre, och tydligt större än slumpens brus
  const clearly = (c) => c.diff >= Math.max(0.20, 2.5 * c.se);

  /* ---------- Varför ---------- */
  const bits = (m) => { const a = []; for (let r = 12; r >= 0; r--) if (m >> r & 1) a.push(r); return a; };
  /** Säkra höga stick för spelföraren och träkarlen från början. */
  function topTricks(hands, declarer) {
    const d = E.seatIndex(declarer), a = E.parseHand(hands[E.SEATS[d]]), b = E.parseHand(hands[E.SEATS[(d + 2) & 3]]);
    let sum = 0;
    for (let s = 0; s < 4; s++) {
      const both = a[s] | b[s], cap = Math.max(bits(a[s]).length, bits(b[s]).length);
      let n = 0;
      for (let r = 12; r >= 0 && (both >> r & 1); r--) n++;
      sum += Math.min(n, cap);
    }
    return sum;
  }
  /** Vad det bättre kortet gör, i spelspråk. Bygger bara på det spelaren såg. */
  function idea(st, seat, best, mine) {
    const t = st.trump, decl = E.side(seat) === E.side(st.declarer), partner = (seat + 2) & 3;
    const leadOut = !st.trick.length;
    let top = null;
    for (const c of st.trick) if (!top || (c.suit === top.suit ? c.rank > top.rank : c.suit === t)) top = c;
    const beats = (c) => !top || (c.suit === top.suit ? c.rank > top.rank : c.suit === t);
    const seen = decl || st.history.length || st.trick.length ? st.hands[decl ? partner : st.dummy] : null;
    let gone = 0;
    for (const tr of st.history) for (const c of tr.cards) if (c.suit === best.suit) gone |= 1 << c.rank;
    const isMaster = (c) => { for (let r = 12; r > c.rank; r--) if (!(gone >> r & 1) && !(st.hands[seat][c.suit] >> r & 1)) return false; return true; };
    if (leadOut) {
      // trumf som motparten fortfarande kan ha
      let out = t >= 0 ? 0x1fff & ~st.hands[seat][t] & ~(seen ? seen[t] : 0) : 0;
      for (const tr of st.history) for (const c of tr.cards) if (c.suit === t) out &= ~(1 << c.rank);
      if (decl && t >= 0 && best.suit === t && mine.suit !== t) return out ? "dra trumf innan motspelet hinner stjäla" : "spela trumf";
      if (decl && t >= 0 && mine.suit === t && best.suit !== t) return "vänta med trumfen och spela " + GLYPH[best.suit] + " först";
      if (best.suit !== mine.suit) {
        const other = seen ? bits(seen[best.suit]) : [];
        if (decl && seen && !seen[best.suit] && best.suit !== t && t >= 0) return "spela en färg där den andra handen är renons";
        const own = st.hands[seat][best.suit];
        if (decl && seen && best.rank < 9 && other.some((r) => (r === 11 || r === 10) && !(own >> 12 & 1) && !((own | seen[best.suit]) >> (r + 1) & 1))) return "spela mot honnören i den andra handen (maska)";
        if (isMaster(best)) return "ta toppsticket i " + GLYPH[best.suit] + " först";
        return (decl ? "börja på " : "byta till ") + GLYPH[best.suit] + " i stället för " + GLYPH[mine.suit];
      }
      return isMaster(best) ? "ta toppsticket direkt" : "spela " + (best.rank > mine.rank ? "högre" : "lägre") + " i färgen";
    }
    const led = st.trick[0].suit;
    if (best.suit !== led) {
      if (best.suit === t) return "stjäla";
      if (mine.suit === t) return "saka i stället för att stjäla";
      return best.suit === mine.suit ? "saka " + txt(best) + " och behålla " + txt(mine) : "saka i " + GLYPH[best.suit] + " och behålla " + txt(mine);
    }
    if (beats(best) && !beats(mine)) return "gå upp och ta sticket";
    if (!beats(best) && beats(mine)) return "ducka och spara " + txt(mine);
    if (beats(best) && beats(mine)) return best.rank < mine.rank ? "vinna billigare och spara " + txt(mine) : "lägga högre så att sticket inte går att ta billigt";
    return best.rank < mine.rank ? "spara " + txt(mine) + " till senare" : "lägga högre direkt";
  }
  /** Spelar färdigt med öppna kort från läget efter `card` och räknar motpartens stick per färg de spelas i. */
  function line(solver, st0, card, side) {
    const st = clone(st0), by = [0, 0, 0, 0];
    E.playCard(st, card);
    let n = 0;
    for (;;) {
      if (st.pending) {
        const led = st.trick[0].suit, w = E.finishTrick(st);
        if (E.side(w) !== side) { by[led]++; n++; }
        if (st.done) break;
        continue;
      }
      const r = solver.solve(st.hands, st.trump, st.trick, st.turn);
      const c = R() ? R().pickCard(r.optimal, st) : r.optimal[0];
      E.playCard(st, { suit: c.suit, rank: c.rank });
    }
    return { n, by };
  }
  const suits = (by) => by.map((n, s) => (n ? n + " i " + GLYPH[s] : "")).filter(Boolean).join(", ");
  const theyText = (solver, p, c, side) => {
    const l = line(solver, p.st, c, side);
    return l.n ? l.n + " stick till (" + suits(l.by) + ")" : "inga fler stick";
  };

  const pct = (x) => Math.round(x * 20) * 5 + " %";

  /** Hela analysen. opts: {bids, controlled, seed, deep, budget, onProgress(klara, totalt)} */
  function analyse(solver, deal, contract, declarer, history, opts) {
    const o = Object.assign({ seed: 1, deep: 200, budget: 3500 }, opts || {});
    const tl = timeline(solver, deal.hands, contract, declarer, history, o.controlled);
    const side = tl.side, weDeclare = side === E.side(E.seatIndex(declarer));
    const goalWord = weDeclare ? "hemgång" : "bet";
    // Dömt: inte ens med perfekt spel, och motparten gav aldrig någon chans
    if (tl.start < tl.goal && !tl.steps.some((p) => p.gift))
      return { points: [], summary: weDeclare ? "Kontraktet gick inte att ta hem, inte ens med perfekt spel." : "Kontraktet gick inte att beta, inte ens med perfekt spel." };
    const last = tl.steps[tl.steps.length - 1];
    if (last && last.after >= tl.goal) return { points: [], summary: weDeclare ? "Kontraktet gick hem." : "Ni betade kontraktet." };

    // utspelet rättas för sig (utspelsrutan), tvingade kort har inget val. Senaste tappet väger tyngst.
    const cand = tl.steps.filter((p) => p.user && p.lost && p.choices >= 2 && !(p.trick === 1 && p.pos === 0)).reverse().slice(0, 5);
    const points = [];
    for (let i = 0; i < cand.length && points.length < 2; i++) {
      const p = cand[i];
      const r = SD().decide(solver, p.st, { seed: (o.seed + p.trick * 97 + p.pos * 13) >>> 0, min: 40, max: o.deep, budget: o.budget, bids: o.bids, detail: true });
      if (o.onProgress) o.onProgress(i + 1, cand.length);
      if (!r || r.stats.length < 2 || r.samples < 24) continue;
      const c = compare(r.stats, p.card);
      if (!clearly(c)) continue;
      const good = bestDD(p, c);
      points.push({
        trick: p.trick, pos: p.pos, seat: p.seat, mine: p.card, best: { suit: c.best.suit, rank: c.best.rank }, n: c.n,
        kind: "miss", title: "Här försvann " + goalWord + "en",
        text: ["Tanken: " + idea(p.st, p.seat, c.best, p.card) + ".",
          "Utifrån vad du kunde se gav " + txt(c.best) + " " + goalWord + " i ungefär " + pct(c.best.hit) + ", " + txt(p.card) + " i " + pct(c.mine.hit) + ".",
          "Så låg korten: efter " + txt(p.card) + " får motparten " + theyText(solver, p, p.card, side) + ", men efter " + txt(good) + " får den " + theyText(solver, p, good, side) + "."],
      });
    }
    points.reverse();
    return { points, summary: summary(deal, contract, declarer, weDeclare, points) };
  }
  // Det bästa kortet på den riktiga given; finns det ärligt bästa bland dem väljs det
  function bestDD(p, c) {
    const top = Math.max(...p.dd.map((x) => x.score)), good = p.dd.filter((x) => x.score === top);
    const x = (c && good.find((y) => same(y, c.best))) || good[good.length - 1];
    return { suit: x.suit, rank: x.rank };
  }

  /** Inledningen när kontraktet missades fast det gick. */
  function summary(deal, contract, declarer, weDeclare, points) {
    const need = E.parseContract(contract).level + 6, top = topTricks(deal.hands, declarer);
    const head = weDeclare ? "Ni behövde " + need + " stick och hade " + (top === 1 ? "1 säkert högt stick" : top + " säkra höga stick") + " från början." :
      "Spelföraren behövde " + need + " stick, ni behövde " + (14 - need) + " för bet.";
    return points.length ? head : head + " Jag hittar inget stort misstag utifrån vad du kunde se.";
  }

  const api = { timeline, compare, clearly, topTricks, idea, line, analyse, clone, txt };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PlayAnalysis = api;
})(typeof self !== "undefined" ? self : this);
