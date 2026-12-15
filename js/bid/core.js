/* Budmotorns kärna (CORE): handvärdering, bud och auktion.
   Ren logik utan gränssnitt – fungerar i webbläsare och Node.
   Budordning internt: 0=♣ 1=♦ 2=♥ 3=♠ 4=NT. Platser som i resten av Spel: "N","E","S","W".
   Bud skrivs som i givfilerna: "1C".."7NT", "Pass", "Double", "Redouble". */
(function (root) {
  const STRAINS = ["C", "D", "H", "S", "NT"];
  const SYM = ["♣", "♦", "♥", "♠", "NT"];
  const NAME = ["klöver", "ruter", "hjärter", "spader", "sang"];
  const SEATS = "NESW";
  const HP = { A: 4, K: 3, Q: 2, J: 1 };

  /* ---------- Hand ---------- */
  /** {S:"AK52",H:"",D:"...",C:"..."} -> handobjekt. Färgindex 0=♣ 1=♦ 2=♥ 3=♠. */
  function hand(h) {
    const cards = [h.C, h.D, h.H, h.S].map((s) => String(s || "").toUpperCase().replace(/10/g, "T").replace(/[^AKQJT2-9]/g, ""));
    const len = cards.map((s) => s.length);
    const hpS = cards.map((s) => [...s].reduce((a, c) => a + (HP[c] || 0), 0));
    const hp = hpS.reduce((a, b) => a + b, 0);
    const shape = len.slice().sort((a, b) => b - a).join("");
    const has = (s, r) => cards[s].includes(r);
    const o = {
      raw: h, cards, len, hpS, hp, shape,
      balanced: shape === "4333" || shape === "4432" || shape === "5332",
      has,
      /** Håll: A, Kx, Dxx eller Knxxx (gemensam definition). */
      stopper: (s) => has(s, "A") || (has(s, "K") && len[s] >= 2) || (has(s, "Q") && len[s] >= 3) || (has(s, "J") && len[s] >= 4),
      /** Antal av A, K, D i färgen. */
      top3: (s) => ["A", "K", "Q"].filter((r) => has(s, r)).length,
      top4: (s) => ["A", "K", "Q", "J"].filter((r) => has(s, r)).length,
      aces: () => [0, 1, 2, 3].filter((s) => has(s, "A")).length,
      /** Fördelningspoäng i sidofärgerna: renons 3, singelton 2, dubbelton 1. */
      shortPts(trump) {
        let p = 0;
        for (let s = 0; s < 4; s++) if (s !== trump) p += [3, 2, 1][len[s]] || 0;
        return p;
      },
      /** Stödpoäng med fastställd trumf: hp + fördelnings-EP + längd-EP (9 trumf +1, 10 +2, 11–13 +3). */
      stp(trump, partnerMin) {
        if (trump == null || trump > 3) return hp;
        const fit = len[trump] + (partnerMin || 0);
        return hp + o.shortPts(trump) + (fit >= 9 ? Math.min(fit - 8, 3) : 0);
      },
      /** Nyckelkort: fyra ess plus trumfkung. */
      keycards: (trump) => o.aces() + (trump != null && trump < 4 && has(trump, "K") ? 1 : 0),
      longest() {
        let best = 0;
        for (let s = 1; s < 4; s++) if (len[s] > len[best] || (len[s] === len[best] && s > best)) best = s;
        return best;
      },
      tens: () => [0, 1, 2, 3].filter((s) => has(s, "T")).length,
    };
    return o;
  }

  /* ---------- Bud ---------- */
  function parseCall(c) {
    const s = String(c).trim().toUpperCase();
    if (s === "PASS" || s === "P") return { type: "pass" };
    if (s === "DOUBLE" || s === "X" || s === "D") return { type: "double" };
    if (s === "REDOUBLE" || s === "XX" || s === "RD") return { type: "redouble" };
    const m = s.match(/^([1-7])(C|D|H|S|NT|N)$/);
    if (!m) throw new Error("Okänt bud: " + c);
    const strain = m[2] === "N" ? 4 : STRAINS.indexOf(m[2]);
    return { type: "bid", level: +m[1], strain, rank: (+m[1] - 1) * 5 + strain };
  }
  const bid = (level, strain) => level + STRAINS[strain];
  const rankOf = (level, strain) => (level - 1) * 5 + strain;
  const isBid = (c) => /^[1-7](C|D|H|S|NT)$/.test(c);
  /** "2H" -> "2♥" */
  const pretty = (c) => (isBid(c) ? c[0] + SYM[STRAINS.indexOf(c.slice(1))] : c === "Pass" ? "pass" : c === "Double" ? "dubbelt" : c === "Redouble" ? "redubbelt" : c);

  /* ---------- Auktion ---------- */
  const sideOf = (seat) => (SEATS.indexOf(seat) & 1);
  const nextSeat = (seat, k = 1) => SEATS[(SEATS.indexOf(seat) + k) & 3];
  const partnerOf = (seat) => nextSeat(seat, 2);

  /** Sammanfattning av auktionen: vems tur, senaste bud, om den är slut. calls = ["1H","Pass",...] från givaren. */
  function auctionInfo(calls, dealer) {
    let last = null, lastBy = null, dbl = 0, dblBy = null;
    calls.forEach((c, i) => {
      const p = parseCall(c), seat = nextSeat(dealer, i);
      if (p.type === "bid") { last = p; lastBy = seat; dbl = 0; dblBy = null; }
      else if (p.type === "double") { dbl = 1; dblBy = seat; }
      else if (p.type === "redouble") { dbl = 2; dblBy = seat; }
    });
    const n = calls.length;
    const trailingPasses = (() => { let k = 0; for (let i = n - 1; i >= 0 && parseCall(calls[i]).type === "pass"; i--) k++; return k; })();
    const over = (n >= 4 && !last && trailingPasses >= 4) || (last && trailingPasses >= 3);
    return { last, lastBy, dbl, dblBy, turn: nextSeat(dealer, n), over: !!over, n };
  }

  /** Är budet lagligt för den som har tur? */
  function legal(calls, dealer, call) {
    const a = auctionInfo(calls, dealer), p = parseCall(call);
    if (a.over) return false;
    if (p.type === "pass") return true;
    if (p.type === "bid") return !a.last || p.rank > a.last.rank;
    if (p.type === "double") return a.last && a.dbl === 0 && sideOf(a.lastBy) !== sideOf(a.turn);
    if (p.type === "redouble") return a.last && a.dbl === 1 && sideOf(a.dblBy) !== sideOf(a.turn);
    return false;
  }

  /** Slutkontrakt: {call:"4H", declarer:"S", dbl:""} eller null om alla passar. */
  function contract(calls, dealer) {
    const a = auctionInfo(calls, dealer);
    if (!a.last) return null;
    const pair = sideOf(a.lastBy);
    let declarer = null;
    calls.forEach((c, i) => {
      const p = parseCall(c), seat = nextSeat(dealer, i);
      if (!declarer && p.type === "bid" && p.strain === a.last.strain && sideOf(seat) === pair) declarer = seat;
    });
    return { call: bid(a.last.level, a.last.strain), level: a.last.level, strain: a.last.strain, declarer, dbl: ["", "X", "XX"][a.dbl] };
  }

  /* ---------- Intervall (sekvensminne) ---------- */
  /** Nytt, okänt intervall för en spelare. */
  const unknown = () => ({ pts: [0, 37], len: [[0, 13], [0, 13], [0, 13], [0, 13]], bal: null });
  /** Monoton inskränkning: NEW_MIN = max, NEW_MAX = min. Vidgar aldrig. Motsägelse -> behåll det nya (budet gäller). */
  function narrow(r, shows) {
    if (!shows) return r;
    const n = { pts: r.pts.slice(), len: r.len.map((x) => x.slice()), bal: r.bal, stop: r.stop };
    const cut = (old, nw) => {
      const lo = Math.max(old[0], nw[0] ?? 0), hi = Math.min(old[1], nw[1] ?? 99);
      return lo <= hi ? [lo, hi] : [nw[0] ?? lo, nw[1] ?? hi];
    };
    if (shows.pts) n.pts = cut(n.pts, shows.pts);
    if (shows.len) for (const s in shows.len) n.len[s] = cut(n.len[s], shows.len[s]);
    if (shows.bal != null) n.bal = shows.bal;
    if (n.bal) for (let s = 0; s < 4; s++) n.len[s] = cut(n.len[s], [2, 5]);
    return n;
  }

  const api = { STRAINS, SYM, NAME, SEATS, hand, parseCall, bid, rankOf, isBid, pretty, sideOf, nextSeat, partnerOf, auctionInfo, legal, contract, unknown, narrow };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.BidCore = api;
})(typeof self !== "undefined" ? self : this);
