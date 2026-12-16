/* Spelanalys. Visar högst tre ögonblick som påverkade resultatet, graderade: först kontraktet,
   sedan extra betar, sist överstick. Säger också till när spelet var perfekt, och berömmer bra spel. Ren logik utan DOM – körs i
   lösarens Web Worker och i Node.
   1. Facit: dubbeldummy på den verkliga given visar vid vilka kort hemgången (eller beten) försvann.
      Gick det inte ens med perfekt spel sägs bara det.
   2. Kunde du veta det? Bara de korten prövas ärligt med många slumpade givar (js/single-dummy.js).
      Beröm prövas likadant: kortet ska vara klart bättre än de flesta andra utifrån vad du kunde se. */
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
        // ett högre kort som motspelarna fortfarande har: utan det finns inget att maska mot
        const above = (r) => { for (let x = 12; x > r; x--) if (!((own | seen[best.suit] | gone) >> x & 1)) return true; return false; };
        if (decl && seen && best.rank < 9 && other.some((r) => (r === 11 || r === 10) && !(own >> 12 & 1) && above(r))) return "spela mot honnören i den andra handen (maska)";
        // säkert stick i den andra handen
        if (decl && other.length && other[0] > best.rank && !above(other[0]) && !isMaster(best)) return "spela till " + txt({ suit: best.suit, rank: other[0] }) + " i den andra handen";
        if (isMaster(best)) return "ta toppsticket i " + GLYPH[best.suit] + " först";
        return (decl ? "börja på " : "byta till ") + GLYPH[best.suit] + " i stället för " + GLYPH[mine.suit];
      }
      return isMaster(best) ? "ta toppsticket direkt" : "spela " + (best.rank > mine.rank ? "högre" : "lägre") + " i färgen";
    }
    const led = st.trick[0].suit;
    if (best.suit !== led) {
      if (best.suit === t) {
        if (mine.suit !== t) return "stjäla";
        if (beats(best) && !beats(mine)) return "stjäla över med " + txt(best) + " i stället för att lägga under";
        if (best.rank > mine.rank && st.trick.length < 3) return "stjäla högre, så att sticket inte går att stjäla över";
        return "stjäla med " + txt(best) + " och spara " + txt(mine);
      }
      if (mine.suit === t) return "saka i stället för att stjäla";
      return best.suit === mine.suit ? "saka " + txt(best) + " och behålla " + txt(mine) : "saka i " + GLYPH[best.suit] + " och behålla " + txt(mine);
    }
    if (beats(best) && !beats(mine)) return "gå upp och ta sticket";
    if (!beats(best) && beats(mine)) return "ducka och spara " + txt(mine);
    if (beats(best) && beats(mine)) return best.rank < mine.rank ? "vinna billigare och spara " + txt(mine) : "lägga högre så att sticket inte går att ta billigt";
    return best.rank < mine.rank ? "spara " + txt(mine) + " till senare" : "lägga högre direkt";
  }
  /** Spelar färdigt med öppna kort från läget efter `card`. Ger de återstående sticken och vem som vann med vad. */
  function line(solver, st0, card) {
    const st = clone(st0), out = [];
    E.playCard(st, card);
    for (;;) {
      if (st.pending) {
        const cards = st.trick.slice(), w = E.finishTrick(st);
        out.push({ no: st.history.length, seat: w, led: cards[0].suit, card: cards.find((c) => c.seat === w) });
        if (st.done) return out;
        continue;
      }
      const r = solver.solve(st.hands, st.trump, st.trick, st.turn);
      const c = R() ? R().pickCard(r.optimal, st) : r.optimal[0];
      E.playCard(st, { suit: c.suit, rank: c.rank });
    }
  }
  const list = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " och " + a[a.length - 1]);
  /** Vad det bättre kortet leder till för egen del, taget ur hur sticken sedan går. Tom sträng om inget tydligt syns. */
  function gain(p, good, goodLine, mineLine, side) {
    const t = p.st.trump, ours = (l) => l.filter((x) => E.side(x.seat) === side);
    const kept = ours(goodLine).find((x) => x.seat === p.seat && same(x.card, p.card));
    if (kept) return kept.no === p.trick ? "" : "Då finns " + txt(p.card) + " kvar och tar stick " + kept.no + ".";
    const ruff = (x) => t >= 0 && x.led !== t && x.card.suit === t;
    const ruffs = ours(goodLine).filter(ruff);
    if (ruffs.length > ours(mineLine).filter(ruff).length) {
      const x = ruffs[0];
      return "Då hinner ni stjäla " + GLYPH[x.led] + " med " + txt(x.card) + " i stick " + x.no + ".";
    }
    // ett lågt kort som blir godspelat
    const long = ours(goodLine).find((x) => x.no > p.trick && x.card.suit === x.led && x.led !== t && x.card.rank <= 7 &&
      !ours(mineLine).some((y) => same(y.card, x.card)));
    return long ? "Då blir " + txt(long.card) + " god och tar stick " + long.no + "." : "";
  }
  /** Hur motspelarnas kort satt i färgen när det hände. */
  function holding(st, seats, s) {
    return "i " + GLYPH[s] + " hade " + list(seats.map((o) => {
      const r = bits(st.hands[o][s]);
      return NAME[o] + (r.length ? " " + r.map((x) => SV[x]).join(" ") : " renons");
    }));
  }
  /** "Så låg korten": vem som satt med vad, och vilka stick motparten tar efter respektive kort. */
  function layout(p, good, goodLine, mineLine, side) {
    const opp = [0, 1, 2, 3].filter((x) => E.side(x) !== side);
    const theirs = (l) => l.filter((x) => E.side(x.seat) !== side);
    const bad = theirs(mineLine), fine = theirs(goodLine);
    // färgen det handlar om, plus den färg där motparten tjänar mest på felet
    const more = [0, 1, 2, 3].map((s) => bad.filter((x) => x.card.suit === s).length - fine.filter((x) => x.card.suit === s).length);
    const other = more.indexOf(Math.max(...more));
    const show = [good.suit];
    if (other !== good.suit && more[other] > 0) show.push(other);
    // vinnarkorten samlade per hand, i den ordning de tas
    const cards = (l) => opp.filter((o) => l.some((x) => x.seat === o)).map((o) => {
      const own = l.filter((x) => x.seat === o).map((x) => txt(x.card));
      return NAME[o] + " " + own.slice(0, 4).join(" ") + (own.length > 4 ? " med flera" : "");
    }).join(", ");
    const after = (c, l) => "Efter " + txt(c) + (l.length ? " tar de " + l.length + " stick till (" + cards(l) + ")." : " får de inga fler stick.");
    const held = show.filter((s) => opp.some((o) => p.st.hands[o][s]));
    const out = [after(p.card, bad) + " " + after(good, fine)];
    if (held.length) out.unshift("Så låg korten: " + held.map((s) => holding(p.st, opp, s)).join("; ") + ".");
    return out;
  }

  /* ---------- Vad hade hänt ---------- */
  /** Sidans stick i den riktiga given om `card` spelas i läget p och alla därefter spelar perfekt. */
  function tricksWith(p, card, side) {
    const x = p.dd.find((y) => same(y, card)), left = 13 - p.st.history.length;
    return p.st.tricks[side] + (E.side(p.seat) === side ? x.score : left - x.score);
  }
  // "sakat", "stulit med" eller "spelat"
  const verb = (p, card) => {
    const led = p.st.trick[0];
    return led && card.suit !== led.suit ? (card.suit === p.st.trump ? "stulit med " : "sakat ") : "spelat ";
  };
  const downText = (n, weDeclare) => (weDeclare ? "det blivit " + n + " bet" : "kontraktet gått hem");


  /** Får man byta motspelarnas höga kort i färgen så att det spelade kortet blir rätt i stället för det bättre?
      Ger en mening om hur korten hade behövt ligga, annars null. */
  function whenRight(solver, p, alt, side, goal) {
    const s = p.card.suit;
    if (alt.suit !== s) return null;
    const opp = [0, 1, 2, 3].filter((x) => E.side(x) !== side), low = Math.min(p.card.rank, alt.rank);
    const has = (h, r) => (h[s] >> r) & 1;
    const honors = [];
    for (let r = 12; r > low; r--) for (const o of opp) if (has(p.st.hands[o], r)) honors.push({ r, o });
    if (!honors.length || honors.length > 3) return null;
    const sets = [];
    for (let m = 1; m < 1 << honors.length; m++) sets.push(honors.filter((_, i) => m >> i & 1));
    sets.sort((a, b) => a.length - b.length);
    for (const set of sets) {
      const st = clone(p.st);
      let ok = true;
      for (const h of set) {
        const other = opp.find((x) => x !== h.o);
        let back = 0; // lägsta kortet i färgen går åt andra hållet, så att antalet stämmer
        while (back < low && !has(st.hands[other], back)) back++;
        if (back >= low) { ok = false; break; }
        st.hands[h.o][s] = (st.hands[h.o][s] & ~(1 << h.r)) | (1 << back);
        st.hands[other][s] = (st.hands[other][s] & ~(1 << back)) | (1 << h.r);
      }
      if (!ok) continue;
      const q = { st, seat: p.seat, dd: solver.solve(st.hands, st.trump, st.trick, p.seat).cards };
      if (!q.dd.some((x) => same(x, p.card)) || !q.dd.some((x) => same(x, alt))) continue;
      if (tricksWith(q, p.card, side) < goal || tricksWith(q, alt, side) >= goal) continue;
      const where = honors.map((h) => ({ r: h.r, o: opp.find((x) => st.hands[x][s] >> h.r & 1) }));
      return txt(p.card) + " hade varit rätt om " + where.map((h) => NAME[h.o] + " hade haft " + txt({ suit: s, rank: h.r })).join(" och ") + ".";
    }
    return null;
  }

  /** Vad varje eget tapp kostade i slutresultatet: stick som motspelarna sedan gav tillbaka räknas bort.
      Nivå 1 = kontraktet, 2 = stick när målet ändå missades (marginal, extra bet), 3 = överstick eller missad bet. */
  function grade(steps, made) {
    const out = [];
    let back = 0;
    for (let i = steps.length - 1; i >= 0; i--) {
      const p = steps[i], d = p.after - p.before;
      if (d > 0) back += d;
      else if (d < 0 && p.user) {
        const returned = Math.min(-d, back);
        back -= returned;
        const cost = -d - returned;
        if (cost) out.push({ p, cost, level: made ? 3 : p.lost ? 1 : 2 });
      }
    }
    return out.sort((a, b) => a.level - b.level || b.cost - a.cost || a.p.trick - b.p.trick);
  }

  const STICK = ["", "ett", "två", "tre", "fyra", "fem", "sex", "sju", "åtta", "nio", "tio", "elva", "tolv", "tretton"];
  /** Rubrik, typ och förklaring för ett tapp som gick att se. */
  function describe(solver, g, good, sure, tl, weDeclare) {
    const p = g.p, n = STICK[g.cost], had = "Hade du " + verb(p, good) + txt(good) + " hade ";
    const goodLine = line(solver, p.st, good), mineLine = line(solver, p.st, p.card);
    const why = ["Tanken: " + idea(p.st, p.seat, good, p.card) + ".", gain(p, good, goodLine, mineLine, tl.side)].filter(Boolean).join(" ");
    if (g.level === 1) {
      const win = had + (weDeclare ? "kontraktet gått hem." : "ni betat kontraktet.");
      const title = "Här försvann " + (weDeclare ? "hemgången" : "beten");
      if (!sure) return { kind: "close", title, text: [why, win, "Det var ett svårt val."] };
      return { kind: "miss", title, text: [why, win].concat(layout(p, good, goodLine, mineLine, tl.side)) };
    }
    if (g.level === 2 && p.before >= tl.goal) return { kind: "margin", title: "Tappat stick", text: [why, had + "ni haft " + n + " stick mer att spela med."] };
    if (g.level === 2) return weDeclare ?
      { kind: "extra", title: "Extra bet", text: [why, had + "du gått " + (g.cost === 1 ? "en" : n) + " bet mindre."] } :
      { kind: "extra", title: "Extra överstick", text: [why, had + "spelföraren fått " + n + " överstick mindre."] };
    const more = weDeclare ? (g.cost === 1 ? "ett överstick till" : n + " överstick till") : (g.cost === 1 ? "en bet till" : n + " betar till");
    return { kind: "over", title: weDeclare ? "Missat överstick" : "Missad bet", text: [why, had + "det blivit " + more + "."] };
  }

  /** Hela analysen. opts: {bids, controlled, seed, deep, budget, claimed: {side, n} om resten av sticken godtogs,
      onProgress(klara, totalt)} */
  function analyse(solver, deal, contract, declarer, history, opts) {
    const o = Object.assign({ seed: 1, deep: 200, budget: 3500 }, opts || {});
    const tl = timeline(solver, deal.hands, contract, declarer, history, o.controlled);
    const side = tl.side, weDeclare = side === E.side(E.seatIndex(declarer));
    const last = tl.steps[tl.steps.length - 1];
    const made = !!last && last.after >= tl.goal;
    // Dömt: inte ens med perfekt spel, och motparten gav aldrig någon chans
    const doomed = tl.start < tl.goal && !tl.steps.some((p) => p.gift);
    const perfect = !tl.steps.some((p) => p.user && p.after < p.before);
    const sample = (p) => SD().decide(solver, p.st, { seed: (o.seed + p.trick * 97 + p.pos * 13) >>> 0, min: 100, max: o.deep, budget: o.budget, bids: o.bids, detail: true });
    const base = (p, best) => ({ trick: p.trick, pos: p.pos, seat: p.seat, mine: p.card, best: { suit: best.suit, rank: best.rank } });
    const opening = (p) => p.trick === 1 && p.pos === 0;

    const graded = grade(tl.steps, made);
    const cand = graded.filter((g) => !opening(g.p)).slice(0, 8); // utspelet rättas för sig, i utspelsrutan
    const points = [];
    let unlucky = null, unsure = cand.length < graded.length;
    const perfectText = history.length === 13 || o.claimed ? " Du spelade perfekt, mer gick inte att få." : " Du har inte tappat något stick så långt.";
    const ending = made ? "" : played(history, contract, side, weDeclare, o.claimed);
    const intro = () => summary(tl, deal, contract, declarer, weDeclare, made, doomed) + (perfect ? perfectText : "");
    for (let i = 0; i < cand.length && points.length < 3; i++) {
      const g = cand[i], p = g.p;
      const r = sample(p);
      if (o.onProgress) o.onProgress(i + 1, cand.length);
      const mine = r && r.stats.find((x) => same(x, p.card));
      if (!mine || r.samples < 24) { unsure = true; continue; }
      // Bara kort som verkligen hade hjälpt i den här given jämförs, utifrån vad spelaren kunde se
      const works = r.stats.filter((x) => tricksWith(p, x, side) === p.before);
      let good, sure = true;
      if (g.level === 1) {
        const c = compare([mine].concat(works), p.card);
        if (c.diff < 0.05) { if (!unlucky) unlucky = { p, good: bestDD(p, c) }; continue; }
        good = bestDD(p, c); sure = clearly(c);
      } else {
        const better = works.sort((a, b) => b.tricks - a.tricks)[0];
        if (!better || better.tricks - mine.tricks < 0.15 || better.hit < mine.hit - 0.03) continue;
        good = { suit: better.suit, rank: better.rank };
      }
      points.push(Object.assign(base(p, good), describe(solver, g, good, sure, tl, weDeclare)));
    }
    const mistakes = points.length;
    const praise = mistakes < 3 ? goodCard(tl, sample, weDeclare ? "hemgång" : "bet", weDeclare, made) : null;
    if (praise && !points.some((x) => x.trick === praise.p.trick)) points.push(Object.assign(base(praise.p, praise.p.card), praise.point));
    points.sort((x, y) => x.trick - y.trick || x.pos - y.pos);

    let sum = intro();
    if (!perfect && !mistakes && graded.length) {
      if (!made && graded.some((g) => g.level === 1 && opening(g.p))) sum += " Det avgjordes redan i utspelet.";
      else if (!unsure && !graded.some((g) => opening(g.p))) {
        sum += " Du spelade rätt, korten satt emot.";
        const when = unlucky && whenRight(solver, unlucky.p, unlucky.good, side, tl.goal);
        if (when) sum += " " + when;
      } else sum += " Jag hittar inget stort misstag utifrån vad du kunde se.";
    }
    return { points, summary: sum + ending };
  }
  /** Ett eget kort att berömma: det höll kontraktet, de flesta andra kort hade tappat det, och det var
      även utifrån vad spelaren såg klart bäst. Självklarheter (sista kortet, rent toppstick) räknas inte. */
  function goodCard(tl, sample, goalWord, weDeclare, made) {
    const master = (p) => {
      const gone = new Set();
      for (const t of p.st.history) for (const c of t.cards) if (c.suit === p.card.suit) gone.add(c.rank);
      for (let r = 12; r > p.card.rank; r--) if (!gone.has(r) && !(p.st.hands[p.seat][p.card.suit] >> r & 1)) return false;
      return true;
    };
    const share = (p) => p.dd.filter((x) => p.st.tricks[tl.side] + x.score < tl.goal).length / p.dd.length;
    const cand = tl.steps.filter((p) => p.user && p.choices >= 3 && p.after >= tl.goal && p.after >= p.before && p.pos !== 3 && p.trick <= 11 && !(p.trick === 1 && p.pos === 0) && !master(p) && share(p) >= 0.5)
      .sort((a, b) => share(b) - share(a)).slice(0, 3);
    for (const p of cand) {
      const r = sample(p);
      if (!r || r.stats.length < 2 || r.samples < 24) continue;
      const mine = r.stats.find((x) => same(x, p.card));
      const others = r.stats.filter((x) => x !== mine).sort((a, b) => b.hit - a.hit);
      const typical = others[Math.floor(others.length / 2)].hit;
      if (mine.hit < others[0].hit - 0.03 || mine.hit - typical < 0.25) continue;
      // Det närmast till hands liggande alternativet som verkligen hade kostat kontraktet i den här given
      const alt = others.find((x) => tricksWith(p, x, tl.side) < tl.goal);
      if (!alt) continue;
      const after = made ? (weDeclare ? "Det gjorde att kontraktet gick hem." : "Det gjorde att ni betade kontraktet.") : "Det höll " + goalWord + "en vid liv.";
      return { p, point: { kind: "good", title: "Bra spelat", text: ["Du valde att " + idea(p.st, p.seat, p.card, alt) + ". " + after,
        "Hade du " + verb(p, alt) + txt(alt) + " hade " + (made ? downText(tl.goal - tricksWith(p, alt, tl.side), weDeclare) : goalWord + "en försvunnit redan där") + "."] } };
    }
    return null;
  }
  // Det bästa kortet på den riktiga given; finns det ärligt bästa bland dem väljs det
  function bestDD(p, c) {
    const top = Math.max(...p.dd.map((x) => x.score)), good = p.dd.filter((x) => x.score === top);
    const x = (c && good.find((y) => same(y, c.best))) || good[good.length - 1];
    return { suit: x.suit, rank: x.rank };
  }

  /** Hur det faktiskt gick (bara när alla tretton sticken spelades eller resten godtogs). */
  function played(history, contract, side, weDeclare, claimed) {
    if (history.length !== 13 && !claimed) return "";
    const ours = history.filter((t) => E.side(t.winner) === side).length + (claimed && claimed.side === side ? claimed.n : 0), level = E.parseContract(contract).level;
    const need = weDeclare ? level + 6 : 8 - level;
    if (ours >= need) return "";
    return weDeclare ? " Ni spelade hem " + ours + " stick och gick " + (need - ours) + " bet." : " Ni tog " + ours + " stick, det behövdes " + need + " för bet.";
  }

  /** Inledningen: hur given gick. */
  function summary(tl, deal, contract, declarer, weDeclare, made, doomed) {
    const need = E.parseContract(contract).level + 6, top = topTricks(deal.hands, declarer);
    if (made) {
      const head = weDeclare ? "Kontraktet gick hem." : "Ni betade kontraktet.";
      const gift = tl.steps.find((p) => p.gift);
      return tl.start < tl.goal && gift ? head + " Motspelet släppte till i stick " + gift.trick + ", och du tog vara på det." : head;
    }
    if (doomed) return weDeclare ? "Kontraktet gick inte att ta hem, inte ens med perfekt spel." : "Kontraktet gick inte att beta, inte ens med perfekt spel.";
    return weDeclare ? "Ni behövde " + need + " stick och hade " + (top === 1 ? "1 säkert högt stick" : top + " säkra höga stick") + " från början." :
      "Spelföraren behövde " + need + " stick, ni behövde " + (14 - need) + " för bet.";
  }

  const api = { timeline, compare, clearly, grade, tricksWith, topTricks, idea, line, analyse, clone, txt };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PlayAnalysis = api;
})(typeof self !== "undefined" ? self : this);
