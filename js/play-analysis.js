/* Spelanalys i tre steg. Ren logik utan DOM – körs i lösarens Web Worker och i Node.
   1. Facit: dubbeldummy på den verkliga given visar vid vilka kort hemgången (eller beten) försvann eller kom tillbaka.
   2. Kunde du veta det? De lägena (och val som såg klart sämre ut i en snabb sållning) prövas ärligt med många
      slumpade givar (js/single-dummy.js). Ett kort kallas misstag bara om skillnaden är större än slumpens brus.
   3. Berätta: högst två punkter, med varför – vad kortet gjorde och vad motparten får för stick efteråt. */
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
  const clearly = (c) => c.diff >= Math.max(0.10, 2.5 * c.se);
  const clearTricks = (c) => c.diff > -0.02 && c.tdiff >= Math.max(0.5, 2.5 * c.tse);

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

  /** Hela analysen. opts: {bids, controlled, seed, screen, deep, budget, onProgress(klara, totalt), onPartial(resultat)}
      Två steg: först korten som kostade stick med öppna kort (snabbt, lämnas via onPartial),
      sedan övriga val, för att hitta risker som råkade gå bra. */
  function analyse(solver, deal, contract, declarer, history, opts) {
    const o = Object.assign({ seed: 1, screen: 48, deep: 200, budget: 3500 }, opts || {});
    const tl = timeline(solver, deal.hands, contract, declarer, history, o.controlled);
    const side = tl.side, weDeclare = side === E.side(E.seatIndex(declarer));
    const goalWord = weDeclare ? "hemgång" : "bet";
    // utspelet rättas för sig (utspelsrutan), tvingade kort har inget val
    const mine = tl.steps.filter((p) => p.user && p.choices >= 2 && !(p.trick === 1 && p.pos === 0));
    const sample = (p, n, budget) => SD().decide(solver, p.st, { seed: (o.seed + p.trick * 97 + p.pos * 13) >>> 0, min: Math.min(n, 40), max: n, budget, bids: o.bids, detail: true });
    const points = [];
    // En punkt (eller ingen) för ett val, prövat med det stora urvalet
    const check = (p) => {
      const r = sample(p, o.deep, o.budget);
      if (!r || r.stats.length < 2 || r.samples < 24) return;
      const c = compare(r.stats, p.card);
      const base = { trick: p.trick, pos: p.pos, seat: p.seat, mine: p.card, best: { suit: c.best.suit, rank: c.best.rank }, n: c.n };
      const why = () => "Tanken: " + idea(p.st, p.seat, c.best, p.card) + ".";
      const odds = "Utifrån vad du kunde se gav " + txt(c.best) + " " + goalWord + " i ungefär " + pct(c.best.hit) + ", " + txt(p.card) + " i " + pct(c.mine.hit) + ".";
      // Vad det kostade på just den här given
      const cost = () => "Så låg korten: efter " + txt(p.card) + " får motparten " + theyText(solver, p, p.card, side) +
        ", men efter " + txt(bestDD(p, c)) + " får den " + theyText(solver, p, bestDD(p, c), side) + ".";
      if (p.lost && clearly(c)) points.push(Object.assign(base, { kind: "miss", rank: 100 + c.diff, title: "Här försvann " + goalWord + "en", text: [why(), odds, cost()] }));
      else if (p.lost) {
        const ok = c.diff < 0.05;
        points.push(Object.assign(base, { kind: ok ? "luck" : "close", rank: (ok ? 40 : 45) + p.trick / 100, best: bestDD(p, c),
          title: ok ? "Rätt tänkt, men korten satt emot" : "Ett svårt val",
          text: [ok ? "Utifrån vad du kunde se var " + txt(p.card) + " lika bra som något annat (" + goalWord + " i ungefär " + pct(c.mine.hit) + ")." : "Skillnaden var liten: " + txt(c.best) + " " + pct(c.best.hit) + " mot " + pct(c.mine.hit) + ". Det går inte att kalla det ett klart misstag.", cost()] }));
      } else if (clearly(c) && c.diff >= 0.2) points.push(Object.assign(base, { kind: "risk", rank: 60 + c.diff, title: "Onödig risk", text: [why(), odds, p.after >= tl.goal ? "Den här gången kostade det inget." : "Just så här korten låg gick det ändå inte, men valet var sämre."] }));
      else if (clearTricks(c)) points.push(Object.assign(base, { kind: "trickloss", rank: 20 + c.tdiff, title: "Ett stick lämnades kvar", text: [why(), txt(c.best) + " ger i snitt " + c.tdiff.toFixed(1).replace(".", ",") + " stick mer" + (c.mine.hit > 0.5 ? ", utan att äventyra " + goalWord + "en." : ".")] }));
    }
    const byRank = (a, b) => b.rank - a.rank, inOrder = (a, b) => a.trick - b.trick || a.pos - b.pos;
    const result = (shown, final) => ({ points: shown.slice().sort(inOrder), summary: summary(tl, deal, contract, declarer, history, weDeclare, shown, final) });

    // Steg 1: korten som kostade minst ett stick på den riktiga given
    const costly = mine.filter((p) => p.after < p.before).sort((a, b) => (b.lost - a.lost) || (b.before - b.after) - (a.before - a.after)).slice(0, 5);
    costly.forEach((p, i) => { check(p); if (o.onProgress) o.onProgress(i + 1, costly.length); });
    const first = points.splice(0).sort(byRank).slice(0, 2);
    if (o.onPartial) o.onPartial(result(first, false));

    // Steg 2: övriga val – först en snabb sållning, sedan det stora urvalet på det som sticker ut
    mine.filter((p) => !(p.after < p.before)).filter((p) => {
      const r = sample(p, o.screen, o.budget / 6);
      if (!r || r.stats.length < 2) return false;
      const c = p.screen = compare(r.stats, p.card);
      return c.diff >= 0.12 || (c.tdiff >= 0.6 && c.diff > -0.02);
    }).sort((a, b) => b.screen.diff - a.screen.diff).slice(0, 5).forEach(check);
    // Det som redan visats ligger kvar; bara ett mindre överstick får ge plats åt något viktigare
    const shown = first.slice();
    for (const x of points.sort(byRank)) {
      if (shown.length < 2) { shown.push(x); continue; }
      const k = shown.findIndex((y) => y.kind === "trickloss" && x.rank > y.rank);
      if (k >= 0) shown[k] = x;
    }
    return result(shown, true);
  }
  // Det bästa kortet på den riktiga given; finns det ärligt bästa bland dem väljs det
  function bestDD(p, c) {
    const top = Math.max(...p.dd.map((x) => x.score)), good = p.dd.filter((x) => x.score === top);
    const x = (c && good.find((y) => same(y, c.best))) || good[good.length - 1];
    return { suit: x.suit, rank: x.rank };
  }

  /** Inledningen: vad som behövdes och hur given gick. */
  function summary(tl, deal, contract, declarer, history, weDeclare, points, final) {
    const need = E.parseContract(contract).level + 6, out = [];
    let decl = 0;
    const d = E.side(E.seatIndex(declarer));
    for (const t of history) if (E.side(t.winner) === d) decl++;
    out.push(weDeclare ? "Ni behövde " + need + " stick och hade " + (topTricks(deal.hands, declarer) === 1 ? "1 säkert högt stick" : topTricks(deal.hands, declarer) + " säkra höga stick") + " från början." :
      "Spelföraren behövde " + need + " stick, ni behövde " + (14 - need) + " för bet.");
    const full = history.length === 13;
    const made = decl >= need;
    const gifts = tl.steps.filter((p) => p.gift);
    if (full && (weDeclare ? made : !made)) {
      out.push(weDeclare ? "Kontraktet gick hem." : "Ni betade kontraktet.");
      if (tl.start < tl.goal && gifts.length) out.push("Med bästa spel från alla hade det inte gått – chansen kom i stick " + gifts[0].trick + " och ni tog vara på den.");
      else if (final && !points.some((x) => x.kind === "risk")) out.push("Inget avgörande att anmärka på.");
    } else if (tl.start < tl.goal && !gifts.length) out.push((weDeclare ? "Så som korten låg kunde kontraktet inte gå hem mot bästa motspel." : "Så som korten låg gick kontraktet inte att beta mot bästa spelföring."));
    else if (final && !points.length && full) out.push("Jag hittar inget val som säkert var fel utifrån vad du kunde se.");
    return out.join(" ");
  }

  const api = { timeline, compare, clearly, topTricks, idea, line, analyse, clone, txt };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PlayAnalysis = api;
})(typeof self !== "undefined" ? self : this);
