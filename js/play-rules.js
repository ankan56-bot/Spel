/* Datorns kortspelsregler, ur boken "Spelföring" (lektion 1–9). Ren logik utan DOM – fungerar i webbläsare och Node.
   Samma konventioner som js/engine.js: platser 0=N 1=E 2=S 3=W, färger 0=S 1=H 2=D 3=C, valörer 0..12 (2..A), trumf -1 = sang.

   1. openingLead(): utspelet väljs med bokens regler och inte med lösaren – en riktig spelare ser inte de andras kort.
   2. pickCard(): under spelet får datorn bara välja bland de kort lösaren anser lika bra (resultatet blir aldrig sämre),
      men bland dem tar den kortet boken föreskriver: lågt i andra hand men täck ensam honnör, högt i tredje hand men inte
      högre än nödvändigt, markering (låg = positiv, hög = negativ), vänd med rätt kort, spela tillbaka partnerns färg,
      korta handens honnörer först och trumfa ut. */
(function (root) {
  const T = 8, J = 9, Q = 10, K = 11, A = 12;
  const SUITCH = "SHDC";
  const ranksOf = (m) => { const out = []; for (let r = 12; r >= 0; r--) if (m >> r & 1) out.push(r); return out; };
  const count = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
  const hcp = (hand) => hand.reduce((a, m) => a + (m >> A & 1) * 4 + (m >> K & 1) * 3 + (m >> Q & 1) * 2 + (m >> J & 1), 0);
  const partnerOf = (seat) => (seat + 2) & 3;
  const sideOf = (seat) => seat & 1;
  const isMajor = (s) => s === 0 || s === 1;
  const low = (cards) => cards.reduce((a, c) => (c.rank < a.rank ? c : a));
  const high = (cards) => cards.reduce((a, c) => (c.rank > a.rank ? c : a));
  const sameCard = (a, b) => a && b && a.suit === b.suit && a.rank === b.rank;

  /* ---------- Vilket kort i en färg (lektion 1, 3 och 7) ----------
     ranks: korten i färgen, högst först. nt: sang (annars trumfkontrakt).
     Samma regel gäller utspel, byte till ny färg och vändning i partnerns färg (räknat på de kort man har kvar). */
  function leadCard(rs, nt) {
    const n = rs.length;
    if (!n) return null;
    if (n === 1) return { rank: rs[0], why: "enda kortet i färgen" };
    if (!nt && rs[0] === A && rs[1] === K) return { rank: A, why: "ess från ess-kung" };
    if (!nt && rs[0] === A) return { rank: A, why: "spelar inte ut under esset mot trumf" };
    if (n >= 3 && rs[0] >= T && rs[0] - rs[1] === 1 && rs[1] - rs[2] <= 2) return { rank: rs[0], why: "sekvens – högsta" };
    if (n >= 3 && rs[0] >= J && rs[0] - rs[1] >= 2 && rs[1] >= T && rs[1] - rs[2] === 1) return { rank: rs[2], why: "mellansekvens – tredje högsta" };
    if (!nt && rs[0] >= J && rs[0] - rs[1] === 1 && rs[1] >= T) return { rank: rs[0], why: "kort sekvens – högsta" };
    if (n === 2) return { rank: rs[0], why: "dubbelton – högsta" };
    if (n >= 5) return { rank: rs[4], why: "drag – 5:e högsta" };
    return { rank: rs[2], why: "drag – 3:e högsta" };
  }
  const isSequence = (rs) => rs.length >= 3 && rs[0] >= T && rs[0] - rs[1] === 1 && rs[1] - rs[2] <= 2;
  const isShortSequence = (rs) => rs.length >= 2 && rs[0] >= J && rs[0] - rs[1] === 1 && rs[1] >= T;

  /* ---------- Budgivningen: vad har partnern och motståndarna bjudit? (lektion 8) ---------- */
  const SEATIDX = { N: 0, E: 1, S: 2, W: 3 };
  // Alertade bud (konstgjorda: Stayman, överföring, fjärde färg, håll-frågor, Stenberg, 2♣ …) visar ingen färg och räknas inte som någons färg.
  function alertIndexes(bids) {
    try {
      const B = root.BidOstord || (typeof require !== "undefined" ? require("./bid/ostord.js") : null);
      if (!B || !bids || !bids.length) return new Set();
      return new Set(B.alerts(bids.map((x) => x.call), bids[0].seat));
    } catch (e) { return new Set(); }
  }
  function auctionInfo(bids, leader) {
    const partner = [], opp = new Set(), alerted = alertIndexes(bids);
    let stayman = false, lastNT = -1;
    (bids || []).forEach((b, i) => {
      const seat = SEATIDX[b.seat], call = String(b.call || "").trim().toUpperCase();
      const m = call.match(/^([1-7])(C|D|H|S|NT|N)$/);
      if (seat === undefined || !m) return;
      const conv = String(b.convention || "");
      if (/stayman/i.test(conv)) { if (sideOf(seat) !== sideOf(leader)) stayman = true; return; }
      if (m[2] === "NT" || m[2] === "N") { if (sideOf(seat) !== sideOf(leader)) lastNT = i; return; }
      // 2♣ direkt efter partnerns 1NT räknas som Stayman även om det inte är märkt
      if (call === "2C" && lastNT >= 0 && sideOf(seat) !== sideOf(leader) && bids.slice(lastNT + 1, i).every((x) => !/^[1-7]/.test(String(x.call)))) { stayman = true; return; }
      if (conv || alerted.has(i)) return; // konventionella och alertade bud lovar inte färgen
      const suit = SUITCH.indexOf(m[2]);
      if (seat === partnerOf(leader)) { const k = partner.indexOf(suit); if (k >= 0) partner.splice(k, 1); partner.unshift(suit); }
      else if (sideOf(seat) !== sideOf(leader)) opp.add(suit);
    });
    return { partner, opp, stayman };
  }

  /* ---------- Utspelet (lektion 1, 3 och 8) ----------
     hand: [maskS, maskH, maskD, maskC]. Returnerar {suit, rank, why}. */
  function openingLead(hand, trump, bids, leader) {
    const nt = trump < 0, info = auctionInfo(bids, leader);
    const rs = [0, 1, 2, 3].map((s) => ranksOf(hand[s]));
    const make = (suit, reason) => { const c = leadCard(rs[suit], nt); return { suit, rank: c.rank, why: reason + ", " + c.why }; };
    const level = (bids || []).reduce((l, b) => { const m = String(b.call || "").match(/^([1-7])/); return m ? +m[1] : l; }, 0);
    const all = [0, 1, 2, 3].filter((s) => rs[s].length && s !== trump);
    if (!all.length) return make(trump, "bara trumf kvar");
    const unbid = all.filter((s) => !info.opp.has(s));
    const side = unbid.length ? unbid : all;
    const solid = (s) => rs[s].length >= 3 && rs[s][1] - rs[s][2] === 1; // sekvens utan lucka
    const partnerSuit = info.partner.find((s) => rs[s].length && s !== trump);

    if (nt) {
      // 1. Partnerns färg – för husfridens skull
      if (partnerSuit !== undefined) return make(partnerSuit, "partnerns färg");
      // Hopplösa kort: försök hitta partnerns färg – helst en högfärg (om Stayman inte använts) med höga kort i följd
      if (hcp(hand) <= 2) {
        const score = (s) => (rs[s].length >= 3 ? 0 : -10) + (isSequence(rs[s]) ? 3 : 0) + (rs[s][0] >= T && rs[s][0] - rs[s][1] === 1 ? 3 : 0) + (isMajor(s) && !info.stayman ? 2 : 0) - (info.opp.has(s) ? 10 : 0);
        const best = all.slice().sort((a, b) => score(b) - score(a) || rs[b].length - rs[a].length)[0];
        if (rs[best][0] >= Q || isSequence(rs[best])) return make(best, "hopplösa kort – försöker hitta partnerns färg");
        return { suit: best, rank: rs[best][0], why: "hopplösa kort – högt kort för att hitta partnerns färg" };
      }
      // 2. Din längsta färg. Undvik motståndarnas färger; sekvenser och högfärger (om de inte använt Stayman) går före.
      //    Mot slam är en sekvens ett säkert utspel.
      const score = (s) => rs[s].length * 10 + (isSequence(rs[s]) ? (level >= 6 ? 25 : 6) : 0) + (isMajor(s) && !info.stayman ? 3 : 0) - (info.opp.has(s) ? 15 : 0);
      const best = all.slice().sort((a, b) => score(b) - score(a))[0];
      return make(best, info.opp.size && rs[best].length < 4 ? "objuden färg" : "längsta färgen");
    }

    // Trumfkontrakt, i bokens rangordning (Nordisk standard, utspel mot trumfkontrakt):
    // partnerns färg, singel för stöld, ess från ess-kung, sekvens, kort sekvens, trumf i brist på bättre, drag, dubbelton för stöld
    const trumps = rs[trump].length;
    if (partnerSuit !== undefined) return make(partnerSuit, "partnerns färg");
    const single = all.filter((s) => rs[s].length === 1 && rs[s][0] < K);
    if (single.length && trumps) return make(single.sort((a, b) => rs[a][0] - rs[b][0])[0], "singel – för stöld");
    const ak = all.find((s) => rs[s][0] === A && rs[s][1] === K);
    if (ak !== undefined) return make(ak, "ess från ess-kung");
    const seq = all.filter((s) => isSequence(rs[s])).sort((a, b) => rs[b][0] - rs[a][0] || solid(b) - solid(a));
    if (seq.length) return make(seq[0], "sekvens");
    const short = all.filter((s) => isShortSequence(rs[s])).sort((a, b) => rs[b][0] - rs[a][0]);
    if (short.length) return make(short[0], "kort sekvens");
    // Trumf i brist på bättre (ofarligt från tre små trumf; aldrig från dubbelton – den hör till sidofärger, för stöld), annars drag i en objuden färg med minst tre kort – helst inte från ett ess
    const drag = side.filter((s) => rs[s].length >= 3)
      .sort((a, b) => (rs[a][0] === A) - (rs[b][0] === A) || rs[b].length - rs[a].length || rs[b][0] - rs[a][0]);
    if (trumps === 3 && rs[trump][0] < J) return make(trump, "trumf – i brist på bättre");
    if (drag.length && rs[drag[0]][0] !== A) return make(drag[0], "drag");
    const dbl = side.filter((s) => rs[s].length === 2);
    if (dbl.length && trumps) return make(dbl[0], "dubbelton – för stöld");
    if (drag.length) return make(drag[0], "drag");
    return make(side[0], "enda möjligheten");
  }

  /* ---------- Under spelet ---------- */
  function currentBest(trick, trump) {
    let best = trick[0];
    for (const c of trick.slice(1)) if (c.suit === best.suit ? c.rank > best.rank : c.suit === trump && best.suit !== trump) best = c;
    return best;
  }
  const beats = (c, best, trump) => (c.suit === best.suit ? c.rank > best.rank : c.suit === trump && best.suit !== trump);
  const played = (st, suit) => { let m = 0; for (const t of st.history) for (const c of t.cards) if (c.suit === suit) m |= 1 << c.rank; for (const c of st.trick) if (c.suit === suit) m |= 1 << c.rank; return m; };

  // Vill jag ha fortsättning i färgen? (lektion 2: en honnör, eller dubbelton för stöld i trumfkontrakt)
  function wantsSuit(st, seat, suit) {
    const m = st.hands[seat][suit];
    if (m >> A & 1 || m >> K & 1 || m >> Q & 1) return true;
    if (st.trump >= 0 && suit !== st.trump && count(m) === 2 && st.hands[seat][st.trump]) return true;
    return false;
  }
  // Markering när man bekänner: låg = positiv, hög = negativ (utan att slösa en honnör)
  function attitude(mine, st, seat, suit) {
    if (wantsSuit(st, seat, suit)) return low(mine);
    const spots = mine.filter((c) => c.rank < J);
    return spots.length ? high(spots) : low(mine);
  }
  // Saka (kan inte bekänna): högt kort i en färg man inte vill ha, annars lågt i den man vill ha
  function discard(opt, st, seat) {
    const side = opt.filter((c) => c.suit !== st.trump);
    if (!side.length) return low(opt);
    const want = (s) => { const m = st.hands[seat][s]; return (m >> A & 1) || ((m >> K & 1) && (m >> Q & 1)) || isSequence(ranksOf(m)); };
    const suits = [...new Set(side.map((c) => c.suit))];
    const unwanted = suits.filter((s) => !want(s)).sort((a, b) => hcp([st.hands[seat][a], 0, 0, 0]) - hcp([st.hands[seat][b], 0, 0, 0]) || count(st.hands[seat][b]) - count(st.hands[seat][a]));
    if (unwanted.length) {
      const mine = side.filter((c) => c.suit === unwanted[0]), spots = mine.filter((c) => c.rank < J);
      return spots.length ? high(spots) : low(mine);
    }
    return low(side.filter((c) => c.suit === suits[0]));
  }
  // Ensam honnör: utspelaren har inte kortet närmast under (vi kan bara se det om det är träkarlen som spelat ut)
  function loneHonor(st, lead) {
    if (lead.rank < J) return false;
    if (lead.seat !== st.dummy) return true;
    return !(st.hands[lead.seat][lead.suit] >> (lead.rank - 1) & 1);
  }
  // Håller partnerns kort sticket? Vi räknar bara med det vi ser: egen hand, träkarlen och spelade kort.
  function partnerSafe(st, seat, best) {
    const higher = ((1 << 13) - 1) & ~((1 << (best.rank + 1)) - 1);
    const out = higher & ~played(st, best.suit) & ~st.hands[seat][best.suit];
    if (!out) return true;
    const last = (st.trick[0].seat + 3) & 3; // den som spelar sist i sticket
    if (last !== st.dummy) return false;
    const d = st.hands[st.dummy];
    return !(d[best.suit] & out) && !(d[best.suit] === 0 && st.trump >= 0 && d[st.trump] && best.suit !== st.trump);
  }

  // Tredje hand: högsta kortet, men det lägsta av likvärdiga kort. Kort räknas som likvärdiga när alla valörer
  // mellan dem är spelade eller syns (egen hand, träkarlen). Spelar träkarlen sist räcker det att slå hans kort.
  function thirdHand(winners, st, seat, lead) {
    const suit = lead.suit, last = (lead.seat + 3) & 3;
    if (last === st.dummy) {
      const d = st.hands[st.dummy][suit], dTop = d ? 31 - Math.clz32(d) : -1;
      const enough = winners.filter((c) => c.rank > dTop);
      return enough.length ? low(enough) : low(winners);
    }
    const known = played(st, suit) | st.hands[seat][suit] | st.hands[st.dummy][suit];
    const sorted = winners.slice().sort((a, b) => b.rank - a.rank);
    let pick = sorted[0];
    for (const c of sorted.slice(1)) {
      let eq = true;
      for (let r = c.rank + 1; r < pick.rank; r++) if (!(known >> r & 1)) { eq = false; break; }
      if (!eq) break;
      pick = c;
    }
    return pick;
  }

  function defenderLead(opt, st, seat) {
    const nt = st.trump < 0, first = st.history.length ? st.history[0].cards[0] : null, order = [];
    if (first && first.seat === partnerOf(seat)) order.push({ s: first.suit, why: "spelar tillbaka partnerns färg" });
    if (first && first.seat === seat) order.push({ s: first.suit, why: "fortsätter i utspelsfärgen" });
    for (const s of [0, 1, 2, 3]) if (!order.some((o) => o.s === s)) order.push({ s, why: "byter färg" });
    for (const { s, why } of order) {
      if (!opt.some((c) => c.suit === s)) continue;
      const lc = leadCard(ranksOf(st.hands[seat][s]), nt), c = lc && opt.find((o) => o.suit === s && o.rank === lc.rank);
      if (c) return Object.assign({}, c, { why: why + ", " + lc.why });
    }
    return null;
  }
  function declarerLead(opt, st, seat) {
    const p = partnerOf(seat), t = st.trump;
    // Har motståndarna trumf kvar? Räknas ur det spelföraren ser (egna kort, träkarlen, spelade kort).
    const oppTrumps = t >= 0 && count(st.hands[seat][t]) + count(st.hands[p][t]) + count(played(st, t)) < 13;
    let suit = -1, why = "";
    if (oppTrumps && opt.some((c) => c.suit === t)) { suit = t; why = "trumfar ut"; }
    else {
      const suits = [...new Set(opt.map((c) => c.suit))];
      suit = suits.sort((a, b) => count(st.hands[seat][b] | st.hands[p][b]) - count(st.hands[seat][a] | st.hands[p][a]))[0];
      why = "odlar den långa färgen";
    }
    const mine = opt.filter((c) => c.suit === suit);
    const short = count(st.hands[seat][suit]) < count(st.hands[p][suit]) && high(mine).rank >= T;
    return Object.assign({}, short ? high(mine) : low(mine), { why: short ? "korta handens honnörer först" : why });
  }

  /** Väljer bland lösarens lika bra kort (opt). Returnerar ett av korten i opt, med .why. */
  function pickCard(opt, st) {
    if (!opt || !opt.length) return null;
    const seat = st.turn, defender = sideOf(seat) !== sideOf(st.declarer), t = st.trump;
    const res = (c, why) => Object.assign({}, c, { why });
    if (!st.trick.length) return (defender ? defenderLead(opt, st, seat) : declarerLead(opt, st, seat)) || res(high(opt), "lösarens val");

    const lead = st.trick[0], pos = st.trick.length, best = currentBest(st.trick, t);
    const mine = opt.filter((c) => c.suit === lead.suit);
    const partnerWinning = best.seat === partnerOf(seat);
    const winners = opt.filter((c) => beats(c, best, t));

    if (!mine.length) { // kan inte bekänna
      if (!partnerWinning) { const ruff = winners.filter((c) => c.suit === t); if (ruff.length) return res(low(ruff), "stjäl så billigt som möjligt"); }
      return res(discard(opt, st, seat), defender ? "sakar – markering" : "sakar");
    }

    if (!defender) {
      if (pos === 2 && lead.seat === partnerOf(seat) && count(st.hands[seat][lead.suit]) <= count(st.hands[lead.seat][lead.suit]) + 1 && mine.some((c) => c.rank >= T))
        return res(high(mine), "korta handens honnörer först");
      if (partnerWinning) return res(low(mine), "partnern vinner sticket");
      return winners.length ? res(low(winners), "vinner så billigt som möjligt") : res(low(mine), "lägger lågt");
    }

    if (pos === 1) { // andra hand: lågt – men täck ensam honnör
      if (loneHonor(st, lead)) { const cover = winners.filter((c) => c.suit === lead.suit); if (cover.length) return res(low(cover), "täcker ensam honnör"); }
      return res(low(mine), "lågt i andra hand");
    }
    if (pos === 2) { // tredje hand: högt – men inte högre än nödvändigt
      if (partnerWinning && partnerSafe(st, seat, best)) return res(attitude(mine, st, seat, lead.suit), "markering");
      const follow = winners.filter((c) => c.suit === lead.suit);
      if (follow.length) return res(thirdHand(follow, st, seat, lead), "högt i tredje hand, men inte högre än nödvändigt");
      if (winners.length) return res(low(winners), "stjäl så billigt som möjligt");
      return res(attitude(mine, st, seat, lead.suit), "markering");
    }
    // fjärde hand
    if (partnerWinning) return res(low(mine), "partnern vinner sticket");
    return winners.length ? res(low(winners), "vinner så billigt som möjligt") : res(low(mine), "lägger lågt");
  }

  /* ---------- Utspelsrättning: bokens namn på varför just det kortet spelas ut ---------- */
  const CARD_NAMES = {
    "enda kortet i färgen": "singel", "ess från ess-kung": "ess från ess-kung",
    "spelar inte ut under esset mot trumf": "esset – spela inte ut under esset mot trumf",
    "sekvens – högsta": "högst från sekvens", "mellansekvens – tredje högsta": "högst i mellansekvensen",
    "kort sekvens – högsta": "högst från kort sekvens", "dubbelton – högsta": "högst från dubbelton",
    "drag – 5:e högsta": "5:e högsta (drag)", "drag – 3:e högsta": "3:e högsta (drag)",
  };
  // Namnet på ett utspelat kort: bokens kategori om kortet följer regeln, annars kortets plats i färgen
  function cardReason(rs, rank, nt) {
    const c = leadCard(rs, nt);
    if (c && c.rank === rank) return CARD_NAMES[c.why] || c.why;
    const i = rs.indexOf(rank), n = rs.length;
    if (i < 0) return "";
    if (n === 1) return "singel";
    if (n === 2) return i === 0 ? "högst från dubbelton" : "lägst från dubbelton";
    if (i === 0) return isSequence(rs) ? "högst från sekvens" : isShortSequence(rs) ? "högst från kort sekvens" : rank === A && rs[1] === K ? "ess från ess-kung" : "högsta kortet";
    return (i + 1) + ":e högsta";
  }
  // Rekommenderade utspel: bokens (om given spelas i bokens kontrakt) och reglernas, om de skiljer sig
  function leadAdvice(hand, trump, bids, leader, book) {
    const nt = trump < 0, out = [];
    const add = (suit, rank) => {
      if (suit == null || out.some((x) => x.suit === suit && x.rank === rank)) return;
      const why = cardReason(ranksOf(hand[suit]), rank, nt);
      out.push({ suit, rank, why: suit === trump ? "trumfutspel, " + why.replace(" (drag)", "") : why });
    };
    if (book && hand[book.suit] >> book.rank & 1) add(book.suit, book.rank);
    const r = openingLead(hand, trump, bids, leader);
    add(r.suit, r.rank);
    return out;
  }
  // grön = samma kort som något rekommenderat, gul = rätt färg men fel kort, röd = annan färg
  function leadGrade(card, advice) {
    if (advice.some((a) => a.suit === card.suit && a.rank === card.rank)) return "ok";
    return advice.some((a) => a.suit === card.suit) ? "warn" : "bad";
  }

  const api = { leadCard, openingLead, pickCard, auctionInfo, cardReason, leadAdvice, leadGrade };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PlayRules = api;
})(typeof self !== "undefined" ? self : this);
