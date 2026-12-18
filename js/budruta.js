/* Budrutan (PROTOTYP): rutan under budhistoriken som visar vad buden hittills har sagt om dig, partnern och motståndarna –
   poängspann och minsta färglängd – och som smalnar av för varje bud. Man kan stega bud för bud (◀ ▶) eller trycka på ett bud.
   Underlaget är budmotorns egen tolkning (BidOstord.shownAll), alltså samma som "tryck på ett bud", aldrig händerna.

   Parets summa räknas så här: alla fyra händer har tillsammans 40 hp. Motståndarnas visade poäng dras därför av
   (de har minst X, alltså har ni högst 40 − X), och dina egna riktiga hp gör partnerns spann smalare. Färgfit räknas på din
   riktiga hand: dina kort i färgen + partnerns visade minimum (en jämn hand/sang visar minst 2 i varje färg).
   OBS: motorns "pts" är hp i de flesta bud men stödpoäng i höjningar (se noder.js), så summan är ungefärlig efter en höjning.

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
  function shownAfter(calls, dealer, k) {
    const out = {};
    let all = null;
    if (k > 0) { try { all = BO().shownAll(calls.slice(0, k), dealer); } catch (e) { all = null; } }
    for (const s of SEATS) out[s] = (all && all[s]) || C.unknown();
    return out;
  }
  /** Poängspann som text: "12–21", "12+", "≤11", "–" (inget känt). top = där "uppåt öppet" börjar. */
  function ptsText(p, top) {
    const lo = p[0], hi = p[1], t = top || OPEN;
    if (lo <= 0 && hi >= t) return "–";
    if (hi >= t) return lo + "+";
    if (lo <= 0) return "≤" + hi;
    return lo === hi ? String(lo) : lo + "–" + hi;
  }
  /** Färglängd som text: "4+", "5", "2–5", "≤3", "–". */
  function lenText(l) {
    const lo = l[0], hi = l[1];
    if (lo <= 0 && hi >= 13) return "–";
    if (hi >= 13) return lo + "+";
    if (lo <= 0) return "≤" + hi;
    return lo === hi ? String(lo) : lo + "–" + hi;
  }
  /** Låt de fyra spannen stämma med att alla händer har 40 hp tillsammans: varje spann kan inte vara större än
      40 minus de andras minimum, eller mindre än 40 minus de andras maximum. Motsägelser lämnas som de är. */
  function tighten(R) {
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
      if (!changed) break;
    }
    return out;
  }
  /** Allt rutan visar utöver de visade spannen.
      shown = shownAfter(...), me = din plats, own = {hp, len:[♣,♦,♥,♠]} (din riktiga hand) eller null om den inte ska användas. */
  function analyse(shown, me, own) {
    const pa = C.partnerOf(me), opps = [C.nextSeat(me, 1), C.nextSeat(me, 3)];
    const R = {};
    for (const s of SEATS) R[s] = shown[s].pts.slice();
    if (own) R[me] = [own.hp, own.hp];
    const T = tighten(R);
    // Paret och motståndarna har 40 hp tillsammans: varandras spann begränsar varandra
    const pairRaw = [T[me][0] + T[pa][0], Math.min(TOTAL, T[me][1] + T[pa][1])];
    const oppRaw = [T[opps[0]][0] + T[opps[1]][0], Math.min(TOTAL, T[opps[0]][1] + T[opps[1]][1])];
    const meet = (raw, other) => { const lo = Math.max(raw[0], TOTAL - other[1]), hi = Math.min(raw[1], TOTAL - other[0]); return lo <= hi ? [lo, hi] : raw; };
    const pairPts = meet(pairRaw, oppRaw), oppPts = meet(oppRaw, pairRaw);
    // Vad motståndarna själva har visat (utan uträkning): underlag för förklaringen
    const oppShown = [shown[opps[0]].pts[0] + shown[opps[1]].pts[0], shown[opps[0]].pts[1] >= OPEN || shown[opps[1]].pts[1] >= OPEN ? TOTAL : Math.min(TOTAL, shown[opps[0]].pts[1] + shown[opps[1]].pts[1])];
    const suits = [0, 1, 2, 3];
    const myLen = own ? own.len : suits.map((su) => shown[me].len[su][0]);
    const len = suits.map((su) => myLen[su] + shown[pa].len[su][0]);
    return {
      partner: { shown: shown[pa].pts, calc: T[pa] },
      opp: { pts: oppPts, shown: oppShown, len: suits.map((su) => shown[opps[0]].len[su][0] + shown[opps[1]].len[su][0]) },
      pair: { pts: pairPts, len, myLen, partnerLen: suits.map((su) => shown[pa].len[su][0]), basis: own ? "hand" : "visat", fit: [3, 2, 1, 0].filter((su) => len[su] >= FIT) },
    };
  }
  const api = { shownAfter, ptsText, lenText, tighten, analyse, OPEN, TOTAL };
  if (isNode) { module.exports = api; return; }

  /* ---------- Gränssnitt (webbläsaren) ---------- */
  const $ = (q) => document.querySelector(q);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const suitSym = (txt) => esc(txt).replace(/([♥♦])/g, '<span class="rb-red">$1</span>');
  const st = { k: null, deal: null, n: 0, open: true, timer: 0 };
  try { st.open = localStorage.getItem("spel-budruta") !== "0"; } catch (e) { /* ingen lagring */ }
  let box = null;

  function ensureBox() {
    if (box) return box;
    const anchor = $("#history-box");
    if (!anchor) return null;
    box = document.createElement("section");
    box.id = "range-box"; box.className = "bid-box range-box hidden"; box.setAttribute("aria-live", "polite");
    anchor.insertAdjacentElement("afterend", box);
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-rb]");
      if (!b) return;
      e.stopPropagation();
      const a = b.dataset.rb, n = visibleCount(), k = st.k === null ? n : Math.min(st.k, n);
      if (a === "prev") st.k = Math.max(0, k - 1);
      else if (a === "next") st.k = k + 1 >= n ? null : k + 1;
      else if (a === "now") st.k = null;
      else if (a === "fold") { st.open = !st.open; try { localStorage.setItem("spel-budruta", st.open ? "1" : "0"); } catch (x) { /* */ } }
      render();
    });
    // Tryck på ett bud i budhistoriken: stega dit (budförklaringen öppnas som förut)
    document.addEventListener("click", (e) => {
      const cell = e.target.closest && e.target.closest("#history .auction-call");
      if (cell && cell.style.visibility !== "hidden") {
        const cells = [...document.querySelectorAll("#history .auction-call")].filter((c) => c.style.visibility !== "hidden");
        const i = cells.indexOf(cell);
        if (i >= 0) { st.k = i + 1 >= visibleCount() ? null : i + 1; render(); }
      }
      // "Visa hp / Dölj hp": dolda poäng ska inte avslöjas av rutan
      if (e.target.closest && e.target.closest(".stats-btn")) setTimeout(render, 0);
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
  const nameOf = (real) => { try { return seatName[localSeat(real)] || real; } catch (e) { return real; } };
  const active = () => typeof s !== "undefined" && !!s.deal && !(typeof isTask === "function" && isTask()) && !s.playing &&
    !(document.body.classList.contains("challenge") && !document.body.classList.contains("ch-report")) && !document.body.classList.contains("phone");

  /** Rad för det en spelare har visat (Du, Partner). */
  function row(who, seat, r, extra) {
    // Jämn hand: 2–5 i varje färg är bara en följd av "jämn" och visas som en enda cell (annars blir det brus)
    const plain = (l) => r.bal && l[0] === 2 && l[1] === 5;
    const allPlain = SHOW.every((su) => plain(r.len[su]));
    const cells = allPlain ? '<td class="bal" colspan="4">jämn hand</td>' :
      SHOW.map((su) => '<td class="' + (r.len[su][0] > 2 ? "has" : "") + '">' + (plain(r.len[su]) ? "" : lenText(r.len[su])) + "</td>").join("");
    return '<tr class="' + (extra || "") + '"><th>' + esc(who) + (seat ? " <small>" + esc(seat) + "</small>" : "") + '</th><td class="pts">' + ptsText(r.pts) + "</td>" + cells + "</tr>";
  }
  /** Rad med summerade färglängder (Motstånd, Paret): visas först när ett fit är möjligt. */
  function sumRow(label, small, pts, len, extra) {
    const cells = SHOW.map((su) => '<td class="' + (len[su] >= FIT ? "fit" : len[su] >= POT ? "pot" : "") + '">' + (len[su] >= POT ? len[su] + "+" : "") + "</td>").join("");
    return '<tr class="' + extra + '"><th>' + esc(label) + (small ? " <small>" + esc(small) + "</small>" : "") + '</th><td class="pts">' + ptsText(pts, TOTAL) + "</td>" + cells + "</tr>";
  }

  function render() {
    clearTimeout(st.timer);
    const b = ensureBox();
    if (!b) return;
    let ok = false;
    try { ok = active(); } catch (e) { ok = false; }
    b.classList.toggle("hidden", !ok);
    if (!ok) return;
    if (st.deal !== s.deal) { st.deal = s.deal; st.k = null; st.n = 0; }
    const calls = s.bids.map((x) => x.call), n = visibleCount();
    if (n > st.n) st.k = null; // ett nytt bud har lagts: följ det senaste
    st.n = n;
    if (st.k !== null && st.k > n) st.k = null;
    const k = st.k === null ? n : st.k;
    if (n < s.bids.length) st.timer = setTimeout(render, Math.max(30, bidWait(n)) + 20); // nästa bud visas strax
    const dealer = s.deal.dealer || "N", me = viewerSeat(), pa = C.partnerOf(me);
    const shown = shownAfter(calls, dealer, k);
    // Din riktiga hand används bara om poängen är synliga (annars skulle rutan avslöja det du dolt)
    let own = null;
    if (s.showPts) { try { const h = C.hand(s.deal.hands[me]); own = { hp: h.hp, len: h.len }; } catch (e) { own = null; } }
    const A = analyse(shown, me, own);

    // Rubrik och stegning
    let last = "Ingen har bjudit än. Allt är öppet.";
    if (k > 0) {
      const call = calls[k - 1], who = nameOf(s.bids[k - 1].seat);
      let why = "";
      try { why = window.BidInfo ? BidInfo.explain(calls.slice(0, k), k - 1, dealer) : ""; } catch (e) { why = ""; }
      last = '<span class="player-last-bid ' + bidSuitClass(call) + '">' + formatCallHtml(call) + "</span> <b>" + esc(who) + "</b> " + suitSym(why);
    }
    const head = '<div class="rb-head"><div class="rb-title"><button type="button" data-rb="fold" class="rb-fold" aria-label="Fäll ihop eller visa">' + (st.open ? "▾" : "▸") + "</button><h2>Visat</h2></div>" +
      '<div class="rb-step"><button type="button" data-rb="prev" aria-label="Föregående bud"' + (k <= 0 ? " disabled" : "") + ">◀</button>" +
      '<span class="rb-pos">' + k + " / " + s.bids.length + "</span>" +
      '<button type="button" data-rb="next" aria-label="Nästa bud"' + (k >= n ? " disabled" : "") + ">▶</button>" +
      (st.k !== null ? '<button type="button" data-rb="now" class="rb-now">Nu</button>' : "") + "</div></div>";
    if (!st.open) { b.innerHTML = head; b.classList.add("folded"); markCurrent(k); return; }
    b.classList.remove("folded");

    const opps = [C.nextSeat(me, 1), C.nextSeat(me, 3)];
    const headRow = "<tr><th></th><th>hp</th>" + SHOW.map((su) => '<th class="' + (su === 1 || su === 2 ? "red" : "") + '">' + SYM[su] + "</th>").join("") + "</tr>";
    const table = '<table class="rb-table">' + headRow + row("Du", nameOf(me), shown[me], "me") + row("Partner", nameOf(pa), shown[pa], "pa") +
      sumRow("Motstånd", "", A.opp.pts, A.opp.len, "opp") + sumRow("Paret", A.pair.basis === "hand" ? "din hand" : "visat", A.pair.pts, A.pair.len, "pair") + "</table>";

    // Förklaringen under tabellen: varifrån parets spann kommer
    let foot = "";
    const oppLo = A.opp.shown[0], oppHi = A.opp.shown[1];
    if (oppLo > 0 && oppHi < TOTAL) foot += '<p class="rb-calc">Motståndarna har visat ' + oppLo + "–" + oppHi + " hp. Alla fyra händer har 40, så paret har " + (TOTAL - oppHi) + "–" + (TOTAL - oppLo) + ".</p>";
    else if (oppLo > 0) foot += '<p class="rb-calc">Motståndarna har visat minst ' + oppLo + " hp. Alla fyra händer har 40, så paret har högst " + (TOTAL - oppLo) + ".</p>";
    else if (oppHi < TOTAL) foot += '<p class="rb-calc">Motståndarna har visat högst ' + oppHi + " hp. Alla fyra händer har 40, så paret har minst " + (TOTAL - oppHi) + ".</p>";
    const pc = A.partner.calc, ps = A.partner.shown;
    if (pc[0] !== ps[0] || pc[1] !== ps[1]) foot += '<p class="rb-calc">Räknat: partner har <b>' + ptsText(pc) + " hp</b> (visat " + ptsText(ps) + ").</p>";
    if (A.pair.fit.length) {
      foot += '<p class="rb-fit">Fit: ' + A.pair.fit.map((su) => SYM[su] + " minst " + A.pair.len[su] + " (" + (A.pair.basis === "hand" ? "dina " : "dina visade ") + A.pair.myLen[su] + " + partnerns minst " + A.pair.partnerLen[su] + ")").join(", ") + ".</p>";
    }
    b.innerHTML = head + '<p class="rb-last">' + last + "</p>" + table + foot.replace(/([♥♦])/g, '<span class="rb-red">$1</span>') +
      '<p class="rb-note">' + (own ? "Paret räknas med dina egna hp och dina kort." : "Paret räknas bara på vad buden visat.") + "</p>";
    markCurrent(k);
  }

  /** Markera budet i historiken som rutan just visar. */
  function markCurrent(k) {
    const cells = [...document.querySelectorAll("#history .auction-call")].filter((c) => c.style.visibility !== "hidden");
    cells.forEach((c, i) => c.classList.toggle("rb-cur", st.k !== null && i === k - 1));
  }

  root.BudRuta = { render, shownAfter, ptsText, lenText, analyse, tighten };
})(typeof window !== "undefined" ? window : globalThis);
