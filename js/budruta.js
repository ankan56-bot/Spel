/* Budrutan (PROTOTYP): rutan under budhistoriken som visar vad buden hittills har sagt om dig, partnern och motståndarna –
   poängspann och färglängder – och som smalnar av för varje bud. Man kan stega bud för bud (◀ ▶) eller trycka på ett bud.

   BARA BUDEN TALAR: rutan använder aldrig någons riktiga hand, inte heller din. Underlaget är budmotorns tolkning av buden
   (BidOstord.shownAll), alltså samma som "tryck på ett bud".

   Det indirekta, det som bridge handlar om, räknas ut ur två fasta fakta:
     - alla fyra händer har 40 hp tillsammans: har motståndarna visat minst X har paret högst 40 − X, och tvärtom
     - varje hand har 13 kort och varje färg 13 kort: visar paret 8 spader har motståndarna högst 5 tillsammans,
       och en hand som visat 4+ spader och 4+ hjärter har högst 5 kort i de två andra färgerna ihop
   Uträknade värden visas kursivt. 1NT/2NT visas som balanserad hand, utan påhittade fördelningar.
   OBS: motorns "pts" är hp i de flesta bud men stödpoäng i höjningar (se noder.js), så summan är ungefärlig efter en höjning.
   Det som inte bjöds (att partnern inte höjde, att motståndaren inte klev in) ligger i motorns kandidatordning, inte i siffror,
   och är inte med än.

   Den rena logiken längst upp fungerar utan gränssnitt (tests/budruta.test.js); gränssnittet längst ned hakar i index.html. */
(function (root) {
  const isNode = typeof module !== "undefined" && module.exports;
  const C = isNode ? require("./bid/core.js") : root.BidCore;
  const BO = () => (isNode ? require("./bid/ostord.js") : root.BidOstord);
  const SEATS = ["N", "E", "S", "W"];
  const SYM = ["♣", "♦", "♥", "♠"];
  const SHOW = [3, 2, 1, 0]; // visningsordning: ♠ ♥ ♦ ♣
  const OPEN = 37, TOTAL = 40; // 37 = "okänt uppåt" i motorn (högsta hand); alla fyra händer har 40 hp tillsammans
  const POT = 7, FIT = 8; // från vilken summa ett möjligt fit visas / ett fit markeras

  /* ---------- Ren logik ---------- */
  /** Vad varje plats har visat efter de k första buden: {N,E,S,W: {pts:[lo,hi], len:[[lo,hi]×4], bal}}. */
  function shownAfter(calls, dealer, k, rules) {
    // rules: false = bara motorns bud; true/utelämnad = alla tumregler; {takeout, gf, reverse, third} = bara de som är true (för kontrollen)
    const RL = rules === false ? {} : rules && typeof rules === "object" ? rules : { takeout: true, gf: true, reverse: true, third: true };
    const out = {};
    let all = null;
    if (k > 0) { try { all = BO().shownAll(calls.slice(0, k), dealer); } catch (e) { all = null; } }
    for (const s of SEATS) out[s] = (all && all[s]) || C.unknown();
    // Motorn kan ge ett omvänt spann (t.ex. invit med "26 minus partnerns högst" större än taket): då gäller bara miniminivån
    for (const s of SEATS) if (out[s].pts && out[s].pts[0] > out[s].pts[1]) out[s] = { ...out[s], pts: [out[s].pts[0], OPEN] };
    // Upplysningsdubbling: minst 3 kort i varje objuden färg, högst 3 (efter spärr 2) i färgen som dubblas. Med 17+ hp dubblar man med vad som helst; det syns först när dubblaren bjuder igen, och då tas kravet bort.
    for (const d of (RL.takeout ? takeouts(calls, dealer, k) : [])) {
      const o = out[d.seat];
      if (!o || !o.len || o.pts[0] >= 17) continue; // en senare visad stark hand (17+) dubblade med vad som helst: regeln gäller inte
      o.len = o.len.map((l) => l.slice());
      for (const su of d.unbid) o.len[su][0] = Math.max(o.len[su][0], 3);
      if (d.target != null) o.len[d.target][1] = Math.min(o.len[d.target][1], d.preempt ? 2 : 3);
      if (d.target != null && o.len[d.target][0] > o.len[d.target][1]) o.len[d.target][0] = 0;
    }
    if (RL.reverse || RL.third) {
      const R = suitRules(calls, dealer, k);
      if (!RL.reverse) R.reverse = [];
      if (!RL.third) R.third = [];
      for (const r of R.reverse) { const o = out[r.seat]; if (!o || !o.pts) continue; o.pts = [Math.max(o.pts[0], 16), Math.max(16, o.pts[1])]; o.len = o.len.map((l) => l.slice()); o.len[r.su][0] = Math.max(o.len[r.su][0], 4); }
      for (const r of R.third) { const o = out[r.seat]; if (!o || !o.len) continue; o.len = o.len.map((l) => l.slice()); if (o.len[r.su][0] === 4) o.len[r.su][0] = 3; }
    }
    // Utgångskrav utan egen poänggräns (t.ex. ny färg på 3-läget efter en överföring): paret ska ha utgång (25), alltså minst 25 minus partnerns minimum, högst 12
    if (RL.gf && k > 0) {
      let m = null;
      try { m = BO().meanings(calls.slice(0, k), dealer); } catch (e) { m = null; }
      if (m) for (let i = 0; i < k; i++) {
        const n = m.get(i);
        if (!n || !n.shows || !n.shows.gf || n.shows.pts) continue;
        const seat = C.nextSeat(dealer, i), o = out[seat], pa = out[C.partnerOf(seat)];
        if (!o || !o.pts || !pa || !pa.pts) continue;
        const lo = Math.min(12, 25 - pa.pts[0]);
        if (lo > o.pts[0]) o.pts = [lo, Math.max(lo, o.pts[1])];
      }
    }
    return out;
  }
  /** Tumregler ur Jonas: (1) öppnarens andra färg högre än den första på 2-läget = reverse (16+ hp, första färgen minst 5);
      (2) tredje färgen en spelare bjuder (naturligt) lovar håll och minst 3 kort, inte 4. Returnerar {reverse:[{seat,first,su}], third:[{seat,su}]}. */
  function suitRules(calls, dealer, k) {
    const res = { reverse: [], third: [] };
    if (k <= 0) return res;
    let m = null, al = [];
    try { m = BO().meanings(calls.slice(0, k), dealer); al = BO().alerts(calls.slice(0, k), dealer) || []; } catch (e) { return res; }
    if (!m) return res;
    const raised = (seat, su, before) => { // höjde partnern färgen su (naturligt, i 2-läget eller högre) före bud nummer before?
      const pa = C.partnerOf(seat);
      for (let j = before - 1; j >= 0; j--) if (C.nextSeat(dealer, j) === pa && calls[j] !== "Pass") return calls[j] === "2" + "CDHS"[su] || calls[j] === "3" + "CDHS"[su];
      return false;
    };
    const seen = {}; // plats -> färger i den ordning de bjöds
    let firstCall = -1;
    for (let i = 0; i < k; i++) {
      const c = calls[i];
      if (firstCall < 0 && c !== "Pass") firstCall = i;
      const q = /^([1-7])([CDHS])$/.exec(c);
      if (!q || al.indexOf(i) >= 0) continue;
      const seat = C.nextSeat(dealer, i), lvl = +q[1], su = "CDHS".indexOf(q[2]), L = seen[seat] || (seen[seat] = []);
      const n = m.get(i), len = n && n.shows && n.shows.len && n.shows.len[su], nat = !!len && len[0] >= 4 && !(n.shows && n.shows.art);
      if (L.indexOf(su) < 0) {
        // reverse efter höjning (Jonas): öppnaren bjuder en ny, högre färg på 2-läget efter att partnern höjt öppningsfärgen = 16+ hp.
        // Andra reverse (efter ny färg i 1-läget eller 1NT) har motorn redan som egna bud med 16+; efter 2-över-1 och i partnerns färg är det inget reverse.
        if (nat && n.id === "MALVAL-NY-FARG" && L.length === 1 && lvl === 2 && su > L[0] && L.firstIdx === firstCall && raised(seat, L[0], i)) res.reverse.push({ seat, first: L[0], su });
        if (nat && L.length >= 2 && len[0] === 4) res.third.push({ seat, su });
        if (L.length === 0) L.firstIdx = i;
        L.push(su);
      }
    }
    return res;
  }
  /** Upplysningsdubblingar bland de k första buden: {i, seat, unbid:[färger ingen på motståndarsidan bjudit], target: färgen som dubblas, preempt}. */
  function takeouts(calls, dealer, k) {
    const res = [];
    if (k <= 0) return res;
    let m = null;
    try { m = BO().meanings(calls.slice(0, k), dealer); } catch (e) { m = null; }
    if (!m) return res;
    for (let i = 0; i < k; i++) {
      const n = m.get(i);
      if (!n || !n.shows || !n.shows.takeout || calls[i] !== "Double") continue;
      const seat = C.nextSeat(dealer, i), pa = C.partnerOf(seat), bid = {};
      let target = null;
      for (let j = 0; j < i; j++) {
        const q = /^[1-7]([CDHS])$/.exec(calls[j]);
        if (!q) continue;
        const sj = C.nextSeat(dealer, j);
        if (sj === seat || sj === pa) continue;
        const su = "CDHS".indexOf(q[1]); bid[su] = true; target = su;
      }
      if (target == null) continue;
      res.push({ i, seat, target, unbid: [0, 1, 2, 3].filter((su) => !bid[su]), preempt: /SP-UD/.test(n.id || "") });
    }
    return res;
  }
  /** Poängspann som text: "12–21", "12+", "≤11", "–" (inget känt). top = där "uppåt öppet" börjar. */
  function ptsText(p, top) {
    const lo = p[0], hi = p[1], t = top || OPEN;
    if (lo <= 0 && hi >= t) return "–";
    if (hi >= t) return lo + "+";
    if (lo <= 0) return "≤" + hi;
    return lo === hi ? String(lo) : lo + "–" + hi;
  }
  /** Färglängd som text: "4+", "5", "2–5", "≤3", "–". Ett högsta värde över 6 är ointressant och visas inte. */
  function lenText(l) {
    const lo = l[0], hi = l[1];
    if (hi > 6) return lo > 0 ? lo + "+" : "–";
    if (lo <= 0) return "≤" + hi;
    return lo === hi ? String(lo) : lo + "–" + hi;
  }
  /** Låt de fyra poängspannen stämma med att alla händer har 40 hp tillsammans: ett spann kan inte vara större än
      40 minus de andras minimum, eller mindre än 40 minus de andras maximum. Motsägelser lämnas som de är. */
  function tighten(R, fin = null) {
    const out = {};
    for (const s of SEATS) out[s] = [Math.max(0, R[s][0]), Math.min(OPEN, R[s][1])];
    for (let it = 0; it < 8; it++) {
      let changed = false;
      for (const s of SEATS) {
        let sumLo = 0, sumHi = 0;
        for (const t of SEATS) if (t !== s) { sumLo += out[t][0]; sumHi += out[t][1]; }
        const lo = Math.max(out[s][0], TOTAL - sumHi), hi = Math.min(out[s][1], TOTAL - sumLo);
        if (lo <= hi && (lo !== out[s][0] || hi !== out[s][1])) { out[s] = [lo, hi]; changed = true; }
      }
      if (fin) { // slutbudets tak gäller paret som helhet: varje hand högst taket minus partnerns minimum, och motståndarna minst resten
        for (const s of SEATS) {
          const mate = C.partnerOf(s), onSide = fin.side.includes(s);
          const lo = onSide ? out[s][0] : Math.max(out[s][0], TOTAL - fin.cap - out[mate][1]);
          const hi = onSide ? Math.min(out[s][1], fin.cap - out[mate][0]) : out[s][1];
          if (lo <= hi && (lo !== out[s][0] || hi !== out[s][1])) { out[s] = [lo, hi]; changed = true; }
        }
      }
      if (!changed) break;
    }
    return out;
  }
  /** Samma sak för färglängderna: varje hand har 13 kort och varje färg 13 kort på de fyra händerna. */
  function tightenLens(shown) {
    const L = {};
    for (const s of SEATS) L[s] = shown[s].len.map((x) => [Math.max(0, x[0]), Math.min(13, x[1])]);
    const set = (s, su, lo, hi) => { if (lo <= hi && (lo !== L[s][su][0] || hi !== L[s][su][1])) { L[s][su] = [lo, hi]; return true; } return false; };
    for (let it = 0; it < 12; it++) {
      let changed = false;
      for (const s of SEATS) for (let su = 0; su < 4; su++) { // inom en hand: 13 kort
        let lo = 0, hi = 0;
        for (let v = 0; v < 4; v++) if (v !== su) { lo += L[s][v][0]; hi += L[s][v][1]; }
        changed = set(s, su, Math.max(L[s][su][0], 13 - hi), Math.min(L[s][su][1], 13 - lo)) || changed;
      }
      for (let su = 0; su < 4; su++) for (const s of SEATS) { // inom en färg: 13 kort på fyra händer
        let lo = 0, hi = 0;
        for (const t of SEATS) if (t !== s) { lo += L[t][su][0]; hi += L[t][su][1]; }
        changed = set(s, su, Math.max(L[s][su][0], 13 - hi), Math.min(L[s][su][1], 13 - lo)) || changed;
      }
      if (!changed) break;
    }
    return L;
  }
  /** Tak för parets hp när budgivningen är slut (tumregel, inte lag): delkontrakt 25, utgång 32, lilla slam 36, storslam inget.
      Gäller det par som bjöd slutkontraktet. Dubblade kontrakt och bortpassade givar ger inget tak. */
  const CAPS = { part: 25, game: 32, small: 36 };
  function finalCap(calls, dealer) {
    let a, c;
    try { a = C.auctionInfo(calls, dealer); c = a.over ? C.contract(calls, dealer) : null; } catch (e) { return null; }
    if (!c || c.dbl || !c.declarer) return null;
    const lv = c.level, st = c.strain; // 0=♣ 1=♦ 2=♥ 3=♠ 4=NT
    const kind = lv >= 7 ? "grand" : lv === 6 ? "small" : st === 4 ? (lv >= 3 ? "game" : "part") : st >= 2 ? (lv >= 4 ? "game" : "part") : (lv >= 5 ? "game" : "part");
    if (kind === "grand") return null;
    return { cap: CAPS[kind], kind, call: c.call, side: [c.declarer, C.partnerOf(c.declarer)] };
  }
  /** Allt rutan visar. shown = shownAfter(...), me = din plats. Bara buden används, aldrig någon hand. */
  function analyse(shown, me, extra = null, fin = null) {
    const pa = C.partnerOf(me), opps = [C.nextSeat(me, 1), C.nextSeat(me, 3)];
    const R = {};
    for (const s of SEATS) R[s] = shown[s].pts.slice();
    // extra (valfri): längder som stickprovet över motorns budval visar, t.ex. "inte 4 hjärter" efter 1♠ över 1♥: {plats: {len:[[lo,hi]×4]}}
    const base = {};
    for (const s of SEATS) base[s] = { ...shown[s], len: shown[s].len.map((x, i) => { const e = extra && extra[s] && extra[s].len && extra[s].len[i]; if (!e) return x; const lo = Math.max(x[0], e[0]), hi = Math.min(x[1], e[1]); return lo <= hi ? [lo, hi] : x; }) };
    const T = tighten(R, fin), L = tightenLens(base);
    // Poäng: paret och motståndarna har 40 hp tillsammans, så varandras spann begränsar varandra
    const pairRaw = [T[me][0] + T[pa][0], Math.min(TOTAL, T[me][1] + T[pa][1])];
    const oppRaw = [T[opps[0]][0] + T[opps[1]][0], Math.min(TOTAL, T[opps[0]][1] + T[opps[1]][1])];
    // Slutbudet sätter ett tak för det par som bjöd det (se finalCap)
    if (fin) { const r = fin.side.includes(me) ? pairRaw : oppRaw; if (r[0] <= fin.cap) r[1] = Math.min(r[1], fin.cap); }
    const meet = (raw, other, total) => { const lo = Math.max(raw[0], total - other[1]), hi = Math.min(raw[1], total - other[0]); return lo <= hi ? [lo, hi] : raw; };
    const pairPts = meet(pairRaw, oppRaw, TOTAL), oppPts = meet(oppRaw, pairRaw, TOTAL);
    // Vad motståndarna själva har visat (utan uträkning): underlag för förklaringen
    const oppShown = [shown[opps[0]].pts[0] + shown[opps[1]].pts[0], shown[opps[0]].pts[1] >= OPEN || shown[opps[1]].pts[1] >= OPEN ? TOTAL : Math.min(TOTAL, shown[opps[0]].pts[1] + shown[opps[1]].pts[1])];
    // Längder: paret och motståndarna har 13 kort i varje färg tillsammans
    const suits = [0, 1, 2, 3];
    const sumLen = (a, b) => suits.map((su) => [L[a][su][0] + L[b][su][0], Math.min(13, L[a][su][1] + L[b][su][1])]);
    const pairRawL = sumLen(me, pa), oppRawL = sumLen(opps[0], opps[1]);
    const pairLen = suits.map((su) => meet(pairRawL[su], oppRawL[su], 13)), oppLen = suits.map((su) => meet(oppRawL[su], pairRawL[su], 13));
    return {
      pts: T, len: L,
      partner: { shown: shown[pa].pts, calc: T[pa] },
      opp: { pts: oppPts, shown: oppShown, len: oppLen },
      pair: { pts: pairPts, len: pairLen, fit: [3, 2, 1, 0].filter((su) => pairLen[su][0] >= FIT) },
    };
  }
  const api = { suitRules, aceInfo, takeouts, holdAfter, finalCap, shownAfter, ptsText, lenText, tighten, tightenLens, analyse, OPEN, TOTAL };
  if (isNode) { module.exports = api; return; }

  /* ---------- Gränssnitt (webbläsaren) ---------- */
  const $ = (q) => document.querySelector(q);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  /** Färgsymboler i appens vanliga färger: ♠ blå, ♥ röd, ♦ orange, ♣ grön (klasserna sw-s/h/d/c finns i index.html). */
  const sw = (su) => '<span class="sw sw-' + "cdhs"[su] + '">' + SYM[su] + "</span>";
  const colorize = (html) => html.replace(/[♠♥♦♣]/g, (c) => sw("♣♦♥♠".indexOf(c)));
  const suitSym = (txt) => colorize(esc(txt));
  const st = { k: null, deal: null, n: 0, open: true, timer: 0 };
  
  let box = null;

  function place() {
    const anchor = $("#history-box");
    const nx = anchor && anchor.nextElementSibling; // reglaget "Visa budens betydelse" får ligga mellan budhistoriken och rutan
    const ok = nx === box || (nx && nx.id === "peek-toggle" && nx.nextElementSibling === box);
    if (box && anchor && anchor.parentNode && !ok && box.parentNode !== null) anchor.insertAdjacentElement("afterend", box);
  }
  function ensureBox() {
    if (box) return box;
    const anchor = $("#history-box");
    if (!anchor) return null;
    box = document.createElement("section");
    box.id = "range-box"; box.className = "bid-box range-box hidden"; box.setAttribute("aria-live", "polite");
    anchor.insertAdjacentElement("afterend", box);
    // När analysen lämnas lägger appen tillbaka budhistoriken sist i sidopanelen; rutan ska alltid ligga direkt efter den
    try {
      const side = anchor.parentNode;
      if (side && typeof MutationObserver !== "undefined") new MutationObserver(place).observe(side, { childList: true });
    } catch (e) { /* ingen observer: place() körs ändå vid varje uppritning */ }
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-rb]");
      if (!b) return;
      e.stopPropagation();
      const a = b.dataset.rb, n = visibleCount(), k = st.k === null ? n : Math.min(st.k, n);
      if (a === "prev") st.k = Math.max(0, k - 1);
      else if (a === "next") st.k = k + 1 >= n ? null : k + 1;
      else if (a === "now") st.k = null;
      render();
    });
    // Tryck på ett bud i budhistoriken: stega dit (budförklaringen öppnas som förut)
    document.addEventListener("click", (e) => {
      const cell = e.target.closest && e.target.closest("#history .auction-call");
      if (!cell || cell.style.visibility === "hidden") return;
      const cells = [...document.querySelectorAll("#history .auction-call")].filter((c) => c.style.visibility !== "hidden");
      const i = cells.indexOf(cell);
      if (i >= 0) { st.k = i + 1 >= visibleCount() ? null : i + 1; render(); }
    }, true);
    return box;
  }

  /** Antal bud som har "visats" på bordet (datorns bud läggs in direkt men visas ett i taget). */
  function visibleCount() {
    const n = s.bids.length;
    let v = n;
    if (typeof bidWait === "function") for (let i = 0; i < n; i++) if (bidWait(i) > 0) { v = i; break; }
    return v;
  }
  function viewerSeat() {
    try { const m = typeof mySeats === "function" ? mySeats() : ["S"]; return typeof realSeat === "function" ? realSeat(m[0]) : m[0]; } catch (e) { return "S"; }
  }
  const HIDE_CAP = 20;
  const nameOf = (real) => { try { return seatName[localSeat(real)] || real; } catch (e) { return real; } };
  const active = () => typeof s !== "undefined" && (!root.BudPeekOn || root.BudPeekOn()) && !!s.deal && !(typeof isTask === "function" && isTask()) && !s.playing &&
    !(document.body.classList.contains("challenge") && !document.body.classList.contains("ch-report")) && !document.body.classList.contains("phone");

  /** Håll per plats: färger som buden har visat (minst 4 kort, en tvåfärgare ger båda), de objudna färgerna efter en upplysningsdubbling, motorns egna stopp, "B" efter ett naturligt 2NT och de objudna färgerna efter 3NT. Bara buden talar. */
  function holdAfter(calls, dealer, k, shown) {
    const out = {};
    for (const x of "NESW") {
      const o = {}, sh = shown[x] || {};
      (sh.len || []).forEach((r, su) => { if (r && r[0] >= 4) o[su] = true; });
      const m = sh.stop || {};
      for (const q in m) if (m[q]) o[+q] = true;
      out[x] = o;
    }
    for (const d of takeouts(calls, dealer, k)) if (!((shown[d.seat] || {}).pts && shown[d.seat].pts[0] >= 17)) for (const su of d.unbid) out[d.seat][su] = true;
    // Naturligt 2NT (balanserad hand): "B" i stället för färger; 3NT lovar håll i de objudna färgerna (alertade bud nämner ingen färg)
    let m = null, al = [];
    try { m = BO().meanings(calls.slice(0, k), dealer); al = BO().alerts(calls.slice(0, k), dealer) || []; } catch (e) { m = null; }
    for (let i = 0; i < k; i++) {
      const x = C.nextSeat(dealer, i);
      if (calls[i] === "2NT") { const n = m && m.get(i); if (n && n.shows && n.shows.bal) out[x].B = true; }
      else if (calls[i] === "3NT") {
        const said = {};
        let ours = false; // har paret själv bjudit en naturlig färg? Annars är 3NT bara ett utgångsbud (1NT–Stayman–3NT, överföring, 2NT–3NT) och lovar inget om de objudna färgerna
        for (let j = 0; j < i; j++) { const q = /^[1-7]([CDHS])$/.exec(calls[j]); if (q && al.indexOf(j) < 0) { said["CDHS".indexOf(q[1])] = true; const sj = C.nextSeat(dealer, j); if (sj === x || sj === C.partnerOf(x)) ours = true; } }
        // ... och paret har bara bjudit naturligt (inga alertade bud och ingen NT-öppning): efter Stayman, överföring, Stenberg och 2♣ är 3NT inget löfte om håll
        let natural = true, firstOurs = true;
        for (let j = 0; j < i; j++) {
          const sj = C.nextSeat(dealer, j);
          if ((sj !== x && sj !== C.partnerOf(x)) || calls[j] === "Pass" || calls[j] === "Double" || calls[j] === "Redouble") continue;
          if (al.indexOf(j) >= 0 || (firstOurs && /^[1-3]NT$/.test(calls[j]))) natural = false; // alertat bud, eller paret öppnade i NT
          firstOurs = false;
        }
        if (ours && natural) for (let su = 0; su < 4; su++) if (!said[su]) { out[x][su] = true; out[x]["H" + su] = true; } // H<färg>: håll lovat av 3NT, visas som "H" i färgkolumnen
      }
    }
    for (const r of suitRules(calls, dealer, k).third) out[r.seat][r.su] = true; // tredje färgen lovar håll
    return out;
  }
  const holdSet = (...sets) => { const o = {}; for (const m of sets) for (const q in m || {}) if (m[q]) o[q === "B" || /^H\d$/.test(q) ? q : +q] = true; return o; };
  const holdCell = (set) => '<td class="hold">' + SHOW.filter((su) => set[su]).map(sw).join("") + "</td>"; // B visas i färgkolumnerna (under ♥ och ♦), inte här
  /** Essfråga (4NT med ask) och svaret på den, ur buden ensamt. Skalan skiljer: trumf = nyckelkort (4 ess + trumfkungen, av 5), sang = ess (av 4).
      Svaret visar partnerns antal; frågarens egna ess syns inte, så paret har minst svararens antal. Frågarens nästa bud:
      pass eller 5 i en färg = minst två saknas (högst K−2), 6 = högst ett saknas (minst K−1), 7 = alla. Returnerar null utan essfråga. */
  function aceInfo(calls, dealer, k) {
    let m = null;
    try { m = BO().meanings(calls.slice(0, k), dealer); } catch (e) { return null; }
    if (!m) return null;
    let ask = -1;
    for (let i = 0; i < k; i++) { const n = m.get(i); if (n && n.id === "SLAM-ESSFRAGA" && n.shows && n.shows.ask && !n.shows.quant) ask = i; }
    if (ask < 0) return null;
    const askSeat = C.nextSeat(dealer, ask), tr = m.get(ask).shows.trump, isT = tr != null && tr < 4, K = isT ? 5 : 4;
    const out = { seat: askSeat, pair: "NS".indexOf(askSeat) >= 0 ? "NS" : "EW", trump: isT ? tr : null, total: K, resp: null, opts: null, lo: null, hi: null, stage: "ask" };
    let ri = -1;
    for (let i = ask + 1; i < k; i++) { const n = m.get(i); if (C.nextSeat(dealer, i) === C.partnerOf(askSeat) && n && n.shows && n.shows.resp) { ri = i; break; } if (calls[i] !== "Pass") break; }
    if (ri < 0) return out;
    const resp = calls[ri];
    const opts = (isT ? { "5C": [0, 4], "5D": [1, 5], "5H": [2], "5S": [3] } : { "5C": [0, 4], "5D": [1], "5H": [2], "5S": [3] })[resp];
    if (!opts) return out;
    out.resp = resp; out.opts = opts; out.lo = Math.min(...opts); out.hi = K; out.stage = "resp";
    for (let j = ri + 1; j < k; j++) {
      if (C.nextSeat(dealer, j) === askSeat) {
        const c = calls[j], lv = /^\d/.test(c) ? +c[0] : 0;
        if (c === "Pass" || (lv === 5 && c !== "5NT")) { out.hi = K - 2; out.stage = "stop"; }
        else if (lv === 6 && !(c === "6NT" && !isT && resp === "5S")) { out.lo = Math.max(out.lo, K - 1); out.stage = "slam"; if (/^7/.test(c)) out.lo = K; }
        else if (lv === 7) { out.lo = K; out.stage = "grand"; }
        break;
      }
      if (calls[j] !== "Pass") break; // motståndarna har lagt sig i: ett pass säger inget
    }
    if (out.hi < out.lo) out.hi = out.lo;
    return out;
  }
  /** Rad "Ess" (sang) eller "Nyckel" (trumf): vad paret har visat efter en essfråga. */
  function aceRow(a) {
    if (!a) return "";
    const pr = a.pair === "NS" ? "N/S" : "Ö/V", isT = a.trump != null;
    let pt;
    if (a.stage === "ask") pt = "?";
    else if (a.opts.length > 1 && a.lo === Math.min(...a.opts) && a.hi === a.total) pt = a.opts.join("/") + "+";
    else pt = a.lo === a.hi ? String(a.lo) : a.hi === a.total ? a.lo + "+" : a.lo <= 0 ? "≤" + a.hi : a.lo + "–" + a.hi;
    const what = a.stage === "ask" ? "essfråga, inget svar än" : "av " + a.total + (a.resp ? " · svar " + C.pretty(a.resp) : "");
    return '<tr class="pl ace"><th class="who" title="' + (isT ? "Nyckelkort: fyra ess och trumfkungen (skala 0–5)" : "Ess (skala 0–4)") + '">' + (isT ? "Nyckel" : "Ess") + '</th><td class="pts">' + pt + '</td><td class="ace-t" colspan="5">' + pr + " " + what + "</td></tr>";
  }
  /** Rad för det en spelare har visat. Kursivt = uträknat, inte bjudet. label = platsens namn, mine = på ditt par (fetstil). */
  function row(label, cls, raw, pts, len, hold, rel) {
    rel = rel || {};
    const allPlain = (!!raw.bal && SHOW.every((su) => raw.len[su][0] < 4)) || SHOW.every((su) => len[su][0] === 2 && len[su][1] === 5); // 1NT/2NT: jämn hand, inga påhittade fördelningar
    // Bara "färre än …" som säger något visas (högst 4: nekar fyrkort/femkort); "≤5", "≤6" och liknande är brus och blir "–"
    const lt = (l) => (l[0] <= 0 && l[1] >= 5 ? "–" : lenText(l));
    const cell = (l, r) => { const t = lt(l); return '<td class="' + [l[0] > 2 ? "has" : "", t !== lt(r) ? "der" : "", t.charAt(0) === "≤" ? "den" : ""].join(" ") + '">' + t + "</td>"; };
    // B = balanserad hand (naturligt 2NT) i varje färg som inte visats; H = håll lovat av 3NT i de objudna färgerna
    const blank = (su) => (raw.bal && raw.len[su][0] < 4) || lt(len[su]) === "–";
    const marked = !!hold.B || SHOW.some((su) => hold["H" + su]);
    // Relevans: bara det som bjudits (minst 3 kort) och nekanden som rör en färg partnern har visat: högst 2 kort, eller högst 3 mot en fyrkortsfärg.
    // Allt annat (längdspann, "–", nekanden i färger ingen har visat) lämnas tomt.
    const relevant = (su) => {
      if (len[su][0] >= 3) return true;
      const t = lt(len[su]);
      if (t.charAt(0) !== "≤" || !rel.pl) return false;
      const p = rel.pl[su][0], h = len[su][1];
      return p >= 4 && (h <= 2 || (h <= 3 && p === 4));
    };
    const cs = SHOW.map((su) => {
      if (hold["H" + su] && len[su][0] < 4) return '<td class="hh" title="Håll">H</td>';
      if (hold.B && (allPlain || blank(su))) return '<td class="bb" title="Balanserad hand">B</td>';
      if (allPlain || !relevant(su)) return "<td></td>";
      return cell(len[su], raw.len[su]);
    });
    const cells = allPlain && !marked ? '<td class="bal" colspan="4">balanserad hand</td>' : cs.join("");
    // Ett uträknat tak (av de 40 hp) på 20 eller mer säger inget för en enskild hand och döljs; det kommer fram när det blir snävare
    const shownPts = pts[1] < raw.pts[1] && pts[1] >= HIDE_CAP ? [pts[0], raw.pts[1]] : pts;
    const pt = rel.hideHp ? "" : ptsText(shownPts);
    return '<tr class="pl"><th class="who ' + cls + '">' + esc(label) + '</th><td class="pts ' + (pt !== ptsText(raw.pts) ? "der" : "") + (pt.charAt(0) === "≤" ? " den" : "") + '">' + pt + "</td>" + cells + holdCell(hold) + "</tr>";
  }
  /** Rad med summerade längder (de två paren): möjligt fit från 7, fit från 8; "≤5" när färgen inte kan bli något. */
  function sumRow(label, cls, pts, len, extra, tip, hold) {
    const cells = SHOW.map((su) => {
      const lo = len[su][0], hi = len[su][1];
      if (lo >= POT) return '<td class="' + (lo >= FIT ? "fit" : "pot") + '"' + (lo >= FIT ? ' title="' + esc(tip) + '"' : "") + ">" + (hi <= 10 && hi > lo ? lo + "–" + hi : lo + "+") + "</td>";
      if (hi <= 5) return '<td class="cap der">≤' + hi + "</td>";
      return "<td></td>";
    }).join("");
    return '<tr class="' + extra + '"><th class="who ' + cls + '">' + esc(label) + '</th><td class="pts">' + ptsText(pts, TOTAL) + "</td>" + cells + holdCell(hold) + "</tr>";
  }
  /** Parets namn: N/S eller Ö/V (första bokstaven i platsernas namn). */
  const pairName = (a, b) => [a, b].map((x) => nameOf(x)).sort((x, y) => "NSÖV".indexOf(x[0]) - "NSÖV".indexOf(y[0])).map((x) => x[0]).join("/");
  /** Fem rader i historiken reserveras (budens höjd är orörd, tomt utrymme under), så att rutan under inte hoppar.
      Blir det fler än fem rader krymper buden så att historiken behåller sin höjd (högst till 20 px). */
  function reserveHistory() {
    const h = $("#history");
    if (!h) return;
    h.style.minHeight = "";
    const cells = [...h.querySelectorAll(".auction-call")];
    for (const c of cells) { c.style.height = ""; c.style.minHeight = ""; c.style.fontSize = ""; }
    if (!cells.length || h.offsetParent === null) return;
    const rows = Math.ceil(cells.length / 4), gap = parseFloat(getComputedStyle(h).rowGap) || 0, cellH = cells[0].getBoundingClientRect().height;
    const head = h.getBoundingClientRect().height - rows * (cellH + gap), h5 = head + 5 * (cellH + gap);
    if (rows <= 5) { h.style.minHeight = Math.round(h5) + "px"; return; }
    const ch = Math.max(20, Math.round(((h5 - head) / rows - gap) * 100) / 100); // bråkdels-pixlar: historiken behåller exakt sin höjd
    for (const c of cells) { c.style.height = ch + "px"; c.style.minHeight = ch + "px"; if (ch < 30) c.style.fontSize = ".8rem"; }
  }

  function render() {
    clearTimeout(st.timer);
    const b = ensureBox();
    if (!b) return;
    place();
    let ok = false;
    try { ok = active(); } catch (e) { ok = false; }
    b.classList.toggle("hidden", !ok);
    if (!ok) { const hh = $("#history"); if (hh) hh.style.minHeight = ""; return; }
    if (st.deal !== s.deal) { st.deal = s.deal; st.k = null; st.n = 0; }
    const calls = s.bids.map((x) => x.call), n = visibleCount();
    if (n > st.n) st.k = null; // ett nytt bud har lagts: följ det senaste
    st.n = n;
    if (st.k !== null && st.k > n) st.k = null;
    const k = st.k === null ? n : st.k;
    if (n < s.bids.length) st.timer = setTimeout(render, Math.max(30, bidWait(n)) + 20); // nästa bud visas strax
    const dealer = s.deal.dealer || "N", me = viewerSeat(), pa = C.partnerOf(me);
    const shown = shownAfter(calls, dealer, k), bid = shownAfter(calls, dealer, k, false); // bid = bara det som är bjudet; tumregeln för dubbling skrivs kursivt
    let extra = null;
    try { extra = root.BudSamp && root.BudSamp.get ? root.BudSamp.get(calls, dealer, k) : null; } catch (e) { extra = null; }
    const fin = k === calls.length ? finalCap(calls, dealer) : null;
    const A = analyse(shown, me, extra, fin), HD = holdAfter(calls, dealer, k, shown);

    // Rubrik och stegning
    let last = "Ingen har bjudit än. Allt är öppet.";
    if (k > 0) {
      const call = calls[k - 1], who = nameOf(s.bids[k - 1].seat);
      let why = "";
      try { why = window.BidInfo ? BidInfo.explain(calls.slice(0, k), k - 1, dealer) : ""; } catch (e) { why = ""; }
      last = '<span class="player-last-bid ' + bidSuitClass(call) + '">' + formatCallHtml(call) + "</span> <b>" + esc(who) + "</b> " + suitSym(why);
    }
    const pk = k === n && root.BudPeek ? root.BudPeek() : null; // vald men ännu inte bjudet bud (Visa budens betydelse)
    if (pk) {
      let why = "";
      try { why = window.BidInfo ? BidInfo.explain(calls.concat(pk.call), calls.length, dealer) : ""; } catch (e) { why = ""; }
      last = '<span class="player-last-bid ' + bidSuitClass(pk.call) + '">' + formatCallHtml(pk.call) + "</span> <b>" + esc(nameOf(C.nextSeat(dealer, calls.length))) + "</b> " + suitSym(why) + ' <small class="rb-peek-hint">Tryck på samma knapp igen för att bjuda.</small>';
    }
    const head = '<div class="rb-head"><span class="rb-wait" style="visibility:' + (root.BudSamp && root.BudSamp.pending && root.BudSamp.pending() ? "visible" : "hidden") + '">räknar …</span>' +
      '<div class="rb-step"><button type="button" data-rb="prev" aria-label="Föregående bud"' + (k <= 0 ? " disabled" : "") + ">◀</button>" +
      '<span class="rb-pos">' + k + " / " + s.bids.length + "</span>" +
      '<button type="button" data-rb="next" aria-label="Nästa bud"' + (k >= n ? " disabled" : "") + ">▶</button>" +
      (st.k !== null ? '<button type="button" data-rb="now" class="rb-now">Nu</button>' : "") + "</div></div>";
    b.classList.remove("folded");

    const headRow = "<tr><th></th><th title=\"Poäng: hp, ibland med fördelningspoäng\">hp(f)</th>" + SHOW.map((su) => "<th>" + sw(su) + "</th>").join("") + "<th>Håll</th></tr>";
    const tip = "Minst 8 kort ihop i färgen: ett fit.";
    const opps = [C.nextSeat(me, 1), C.nextSeat(me, 3)];
    const order = [me, pa, ...["S", "N", "E", "W"].filter((x) => x !== me && x !== pa)]; // ditt par först, du överst
    const mineSide = (x) => x === me || x === pa;
    const spoke = {}; // har platsen bjudit något annat än pass? (motståndare som bara passat: poängen är inte relevant)
    for (let i = 0; i < k; i++) if (calls[i] !== "Pass") spoke[C.nextSeat(dealer, i)] = true;
    const cls = (x) => (x === me ? "me" : mineSide(x) ? "mine" : ""); // du: understruket, ditt par: fet
    const table = '<table class="rb-table"><colgroup><col class="c-who"><col class="c-hp"><col class="c-s"><col class="c-s"><col class="c-s"><col class="c-s"><col class="c-hold"></colgroup>' + headRow + order.map((x) => row(nameOf(x), cls(x), bid[x], A.pts[x], A.len[x], HD[x], { pl: A.len[C.partnerOf(x)], hideHp: !mineSide(x) && !spoke[x] })).join("") +
      sumRow(pairName(me, pa), "mine", A.pair.pts, A.pair.len, "pair", tip, holdSet(HD[me], HD[pa])) +
      sumRow(pairName(opps[0], opps[1]), "", A.opp.pts, A.opp.len, "opp", tip, holdSet(HD[opps[0]], HD[opps[1]])) + aceRow(aceInfo(calls, dealer, k)) + "</table>";

    // Förklaringen under tabellen
    let foot = "";
    const oppLo = A.opp.shown[0], oppHi = A.opp.shown[1];
    if (oppLo > 0 && oppHi < TOTAL) foot += '<p class="rb-calc">Motståndarna har visat ' + oppLo + "–" + oppHi + " hp. Alla fyra händer har 40, så paret har " + (TOTAL - oppHi) + "–" + (TOTAL - oppLo) + ".</p>";
    else if (oppLo > 0) foot += '<p class="rb-calc">Motståndarna har visat minst ' + oppLo + " hp. Alla fyra händer har 40, så paret har högst " + (TOTAL - oppLo) + ".</p>";
    if (A.pair.fit.length) {
      foot += '<p class="rb-fit">Fit: ' + A.pair.fit.map((su) => SYM[su] + " minst " + A.pair.len[su][0] + " (du " + A.len[me][su][0] + " + partner " + A.len[pa][su][0] + ")").join(", ") + ".</p>";
      const capped = A.pair.fit.filter((su) => A.opp.len[su][1] <= 5);
      if (capped.length) foot += '<p class="rb-calc">Då har motståndarna högst ' + capped.map((su) => A.opp.len[su][1] + " " + SYM[su]).join(" och ") + " tillsammans.</p>";
    }
    if (fin) {
      const ours = fin.side.includes(me), who = ours ? "paret" : "motståndarna", what = fin.kind === "part" ? "ingen utgång" : fin.kind === "game" ? "inte slamvärden" : "inte storslam";
      foot += '<p class="rb-calc">Slutbudet ' + C.pretty(fin.call) + ": " + who + " har " + what + ", högst ungefär " + fin.cap + " hp ihop." + (ours ? "" : " Då har ni minst " + (TOTAL - fin.cap) + ".") + "</p>";
    }
    b.innerHTML = head + '<p class="rb-last">' + last + "</p>" + table + '<div class="rb-foot">' + colorize(foot) + "</div>";
    markCurrent(k);
    reserveHistory();
  }

  /** Markera budet i historiken som rutan just visar. */
  function markCurrent(k) {
    const cells = [...document.querySelectorAll("#history .auction-call")].filter((c) => c.style.visibility !== "hidden");
    cells.forEach((c, i) => c.classList.toggle("rb-cur", st.k !== null && i === k - 1));
  }

  root.BudRuta = { render, shownAfter, ptsText, lenText, analyse, tighten, tightenLens };
})(typeof window !== "undefined" ? window : globalThis);
