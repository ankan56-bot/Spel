/* Spelregler för stickspel. Ren logik utan gränssnitt – fungerar i webbläsare och Node.
   Platser: 0=N 1=E 2=S 3=W (medsols). Färger: 0=S 1=H 2=D 3=C. Valörer: 0='2' … 12='A'. */
(function (root) {
  const RANKS = "23456789TJQKA", SUITS = "SHDC", SEATS = "NESW";
  const seatIndex = (c) => SEATS.indexOf(c);
  const side = (seat) => seat & 1; // 0 = NS, 1 = ÖV
  const partner = (seat) => (seat + 2) & 3;
  const popcount = (x) => { let n = 0; while (x) { x &= x - 1; n++; } return n; };

  /** {S:"AJ85",H:"Q943",D:"7",C:"AJ73"} -> [maskS, maskH, maskD, maskC] */
  function parseHand(h) {
    return SUITS.split("").map((s) => {
      let m = 0;
      for (const ch of (h[s] || "")) {
        const r = RANKS.indexOf(ch);
        if (r < 0) throw new Error("Okänd valör: " + ch);
        m |= 1 << r;
      }
      return m;
    });
  }
  /** "4H" -> {level:4, trump:1}; trump -1 = sang */
  function parseContract(c) {
    const m = String(c).trim().toUpperCase().match(/^([1-7])(NT|N|S|H|D|C)/);
    if (!m) throw new Error("Okänt kontrakt: " + c);
    return { level: +m[1], trump: m[2] === "NT" || m[2] === "N" ? -1 : SUITS.indexOf(m[2]) };
  }
  /** "DA" (färg först) -> {suit:2, rank:12} */
  function parseCard(c) {
    const suit = SUITS.indexOf(c[0].toUpperCase()), rank = RANKS.indexOf(c[1].toUpperCase());
    if (suit < 0 || rank < 0) throw new Error("Okänt kort: " + c);
    return { suit, rank };
  }
  const cardName = (c) => SUITS[c.suit] + RANKS[c.rank];

  /** Skapar ett nytt spel. hands: {N:{S:"..",..},E:..,S:..,W:..}. */
  function newPlay({ hands, contract, declarer }) {
    const ct = parseContract(contract), decl = seatIndex(declarer);
    const h = SEATS.split("").map((s) => parseHand(hands[s]));
    const sizes = h.map((x) => x.reduce((a, m) => a + popcount(m), 0));
    if (sizes.some((n) => n !== 13)) throw new Error("Varje hand måste ha 13 kort: " + sizes.join(","));
    const leader = (decl + 1) & 3;
    return {
      hands: h, trump: ct.trump, level: ct.level, declarer: decl, dummy: partner(decl),
      leader, turn: leader, trick: [], tricks: [0, 0], history: [], done: false, pending: false,
    };
  }

  function legalCards(st, seat) {
    if (st.done || st.pending || seat !== st.turn) return [];
    const hand = st.hands[seat], out = [];
    const led = st.trick.length ? st.trick[0].suit : -1;
    const follow = led >= 0 && hand[led] !== 0;
    for (let s = 0; s < 4; s++) {
      if (follow && s !== led) continue;
      for (let r = 12; r >= 0; r--) if (hand[s] >> r & 1) out.push({ suit: s, rank: r });
    }
    return out;
  }

  function trickWinner(trick, trump) {
    let best = trick[0];
    for (let i = 1; i < trick.length; i++) {
      const c = trick[i];
      if (c.suit === best.suit) { if (c.rank > best.rank) best = c; }
      else if (c.suit === trump) best = c;
    }
    return best.seat;
  }

  /** Spelar ett kort. Efter fjärde kortet väntar sticket på finishTrick (så gränssnittet kan visa det). */
  function playCard(st, card) {
    const seat = st.turn;
    if (!legalCards(st, seat).some((c) => c.suit === card.suit && c.rank === card.rank))
      throw new Error("Olagligt kort: " + cardName(card));
    st.hands[seat][card.suit] &= ~(1 << card.rank);
    st.trick.push({ seat, suit: card.suit, rank: card.rank });
    if (st.trick.length === 4) { st.pending = true; st.turn = -1; }
    else st.turn = (seat + 1) & 3;
    return st;
  }

  function finishTrick(st) {
    if (!st.pending) throw new Error("Inget färdigt stick");
    const winner = trickWinner(st.trick, st.trump);
    st.tricks[side(winner)]++;
    st.history.push({ cards: st.trick, winner });
    st.trick = []; st.pending = false; st.leader = winner; st.turn = winner;
    if (st.hands.every((h) => h.every((m) => m === 0))) { st.done = true; st.turn = -1; }
    return winner;
  }

  /** Slutkontraktet ur en budgivning [{seat:"N",call:"1H"|"Pass"|"Double"|"Redouble"}].
      Spelförare = den i budgivande paret som först bjöd färgen/sangen. Returnerar null om alla passat. */
  function finalContract(bids) {
    const isBid = (c) => /^[1-7](C|D|H|S|NT)$/i.test(String(c).trim());
    let last = -1;
    bids.forEach((b, i) => { if (isBid(b.call)) last = i; });
    if (last < 0) return null;
    const call = String(bids[last].call).trim().toUpperCase(), den = call.slice(1);
    const pair = side(seatIndex(bids[last].seat));
    const first = bids.find((b) => isBid(b.call) && String(b.call).trim().toUpperCase().slice(1) === den && side(seatIndex(b.seat)) === pair);
    let dbl = "";
    for (let i = last + 1; i < bids.length; i++) {
      if (bids[i].call === "Double") dbl = "X"; else if (bids[i].call === "Redouble") dbl = "XX";
    }
    return { call, declarer: first.seat, dbl };
  }

  /** Antal stick spelföraren behöver för kontraktet. */
  const needed = (st) => st.level + 6;
  const declarerTricks = (st) => st.tricks[side(st.declarer)];

  const api = { RANKS, SUITS, SEATS, seatIndex, side, partner, popcount, parseHand, parseContract, parseCard, cardName,
    newPlay, finalContract, legalCards, trickWinner, playCard, finishTrick, needed, declarerTricks };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Engine = api;
})(typeof self !== "undefined" ? self : this);
