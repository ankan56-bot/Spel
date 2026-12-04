/* Dubbeldummy-lösare: optimalt spel när alla fyra händer är kända.
   createSolver() är helt fristående (inga yttre beroenden) så att samma kod kan köras i en Web Worker.
   Platser 0=N 1=E 2=S 3=W, färger 0=S 1=H 2=D 3=C, valörer 0..12 (2..A). */
function createSolver() {
  const H = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; // H[plats][färg] = bitmask
  const tS = [0, 0, 0, 0], tR = [0, 0, 0, 0]; // pågående stick
  let trump = -1, tt = new Map(), ttTrump = null;

  const popcount = (x) => { let n = 0; while (x) { x &= x - 1; n++; } return n; };
  const top = (m) => 31 - Math.clz32(m);
  const handSize = (p) => popcount(H[p][0]) + popcount(H[p][1]) + popcount(H[p][2]) + popcount(H[p][3]);

  function key(leader) {
    const codes = [];
    for (let s = 0; s < 4; s++) {
      const all = H[0][s] | H[1][s] | H[2][s] | H[3][s];
      const m = [0, 0, 0, 0];
      let idx = 0;
      for (let i = 0; i < 13; i++) {
        if (!(all >> i & 1)) continue;
        for (let p = 0; p < 4; p++) if (H[p][s] >> i & 1) m[p] |= 1 << idx;
        idx++;
      }
      codes.push(m[0], m[1], m[2], m[3]);
    }
    codes.push(leader);
    return String.fromCharCode.apply(null, codes);
  }

  // Säkra stick för den som spelar ut: toppkort i följd (sang: alla färger; färgkontrakt: bara trumf, eller alla om trumfen är slut)
  function quickTricks(leader) {
    const trumpGone = trump < 0 || (H[0][trump] | H[1][trump] | H[2][trump] | H[3][trump]) === 0;
    let qt = 0;
    for (let s = 0; s < 4; s++) {
      if (!trumpGone && s !== trump) continue;
      const mine = H[leader][s];
      if (!mine) continue;
      let all = H[0][s] | H[1][s] | H[2][s] | H[3][s], n = 0;
      const len = popcount(mine);
      while (all && n < len && (mine >> top(all) & 1)) { all &= ~(1 << top(all)); n++; }
      qt += n;
    }
    return qt;
  }

  function winnerOfTrick(leader) {
    let best = 0;
    for (let i = 1; i < 4; i++) {
      if (tS[i] === tS[best]) { if (tR[i] > tR[best]) best = i; }
      else if (tS[i] === trump) best = i;
    }
    return (leader + best) & 3;
  }

  // Kan NS ta minst `target` av de återstående sticken, när `leader` ska spela ut?
  function searchTrick(leader, target) {
    const left = handSize(leader);
    if (target <= 0) return true;
    if (target > left) return false;
    const qt = quickTricks(leader);
    if (qt > 0) {
      if ((leader & 1) === 0) { if (qt >= target) return true; }
      else if (left - qt < target) return false;
    }
    const k = key(leader);
    let e = tt.get(k);
    if (e) {
      if (e[0] >= target) return true;
      if (e[1] < target) return false;
    } else { e = [0, left]; tt.set(k, e); }
    const res = playIn(leader, 0, target);
    if (res) { if (target > e[0]) e[0] = target; } else if (target - 1 < e[1]) e[1] = target - 1;
    return res;
  }

  function candidates(seat, pos) {
    const hand = H[seat];
    const led = pos > 0 ? tS[0] : -1;
    const follow = led >= 0 && hand[led] !== 0;
    // bäst hittills i sticket
    let bs = -1, br = -1, bi = -1;
    for (let i = 0; i < pos; i++) {
      if (bs < 0 || (tS[i] === bs ? tR[i] > br : tS[i] === trump && bs !== trump)) { bs = tS[i]; br = tR[i]; bi = i; }
    }
    const partnerWins = pos > 0 && ((bi + 2) & 3) === pos;
    const out = [];
    for (let s = 0; s < 4; s++) {
      if (follow && s !== led) continue;
      const mine = hand[s];
      if (!mine) continue;
      let all = H[0][s] | H[1][s] | H[2][s] | H[3][s];
      for (let i = 0; i < pos; i++) if (tS[i] === s) all |= 1 << tR[i];
      const others = all & ~mine;
      let prev = -1;
      for (let r = 12; r >= 0; r--) {
        if (!(mine >> r & 1)) continue;
        if (prev >= 0 && (others & (((1 << prev) - 1) & ~((1 << (r + 1)) - 1))) === 0) { continue; } // likvärdigt med föregående
        prev = r;
        let score;
        if (pos === 0) score = (mine >> r & 1 && r === top(all) ? 300 : 100) + r + (s === trump ? 0 : 20);
        else {
          const wins = s === bs ? r > br : (s === trump && bs !== trump);
          if (wins && !partnerWins) score = 200 - r - (s === trump && !follow ? 30 : 0);
          else score = 50 - r - (s === trump ? 25 : 0);
        }
        out.push([score, s, r]);
      }
    }
    if (pos === 3) { // sist i sticket: av korten som tar sticket i en färg räcker det lägsta
      const lowest = [99, 99, 99, 99];
      const wins = (c) => (c[1] === bs ? c[2] > br : (c[1] === trump && bs !== trump));
      for (const c of out) if (wins(c) && c[2] < lowest[c[1]]) lowest[c[1]] = c[2];
      const kept = out.filter((c) => !wins(c) || c[2] === lowest[c[1]]);
      kept.sort((a, b) => b[0] - a[0]);
      return kept;
    }
    out.sort((a, b) => b[0] - a[0]);
    return out;
  }

  function playIn(leader, pos, target) {
    if (pos === 4) {
      const w = winnerOfTrick(leader);
      const s0 = tS[0], s1 = tS[1], s2 = tS[2], s3 = tS[3], r0 = tR[0], r1 = tR[1], r2 = tR[2], r3 = tR[3];
      const res = searchTrick(w, (w & 1) === 0 ? target - 1 : target);
      tS[0] = s0; tS[1] = s1; tS[2] = s2; tS[3] = s3; tR[0] = r0; tR[1] = r1; tR[2] = r2; tR[3] = r3;
      return res;
    }
    const seat = (leader + pos) & 3, ns = (seat & 1) === 0;
    const cs = candidates(seat, pos);
    for (let i = 0; i < cs.length; i++) {
      const s = cs[i][1], r = cs[i][2];
      H[seat][s] &= ~(1 << r); tS[pos] = s; tR[pos] = r;
      const v = playIn(leader, pos + 1, target);
      H[seat][s] |= 1 << r;
      if (ns && v) return true;
      if (!ns && !v) return false;
    }
    return !ns;
  }

  /** hands: [4][4] masker (utan korten i pågående stick), trick: [{seat,suit,rank}] i spelordning, turn: vems tur.
      Returnerar {value: NS:s totala stick av de som återstår (inkl. pågående), optimal: [{suit,rank}] för den som spelar}. */
  function solve(hands, trumpSuit, trick, turn) {
    if (ttTrump !== trumpSuit || tt.size > 3000000) { tt = new Map(); ttTrump = trumpSuit; }
    trump = trumpSuit;
    for (let p = 0; p < 4; p++) for (let s = 0; s < 4; s++) H[p][s] = hands[p][s];
    const pos = trick.length, leader = pos ? trick[0].seat : turn;
    for (let i = 0; i < pos; i++) { tS[i] = trick[i].suit; tR[i] = trick[i].rank; }
    const n = handSize(turn); // stick kvar inklusive det pågående
    const reach = (t) => (t <= 0 ? true : t > n ? false : playIn(leader, pos, t));
    let lo = 0, hi = n; // störst t så att NS når t
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (reach(mid)) lo = mid; else hi = mid - 1; }
    const value = lo, ns = (turn & 1) === 0;
    const optimal = [];
    for (const [, s, r] of candidates(turn, pos)) {
      H[turn][s] &= ~(1 << r); tS[pos] = s; tR[pos] = r;
      const ok = ns ? (value <= 0 ? true : playIn(leader, pos + 1, value)) : (value + 1 > n ? true : !playIn(leader, pos + 1, value + 1));
      H[turn][s] |= 1 << r;
      if (ok) optimal.push({ suit: s, rank: r });
    }
    return { value, optimal };
  }
  return { solve };
}
if (typeof module !== "undefined" && module.exports) module.exports = { createSolver };
