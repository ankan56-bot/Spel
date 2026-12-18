/* Budrutan (PROTOTYP): rutan under budhistoriken som visar vad buden hittills har sagt om spelaren och partnern –
   poängspann och minsta färglängd – och som smalnar av för varje bud. Man kan stega bud för bud (◀ ▶) eller trycka på ett bud.
   Underlaget är budmotorns egen tolkning (BidOstord.shownAll), alltså samma som "tryck på ett bud", aldrig händerna.
   Den rena logiken längst upp fungerar utan gränssnitt (tests/budruta.test.js); gränssnittet längst ned hakar i index.html. */
(function (root) {
  const isNode = typeof module !== "undefined" && module.exports;
  const C = isNode ? require("./bid/core.js") : root.BidCore;
  const BO = () => (isNode ? require("./bid/ostord.js") : root.BidOstord);
  const SEATS = ["N", "E", "S", "W"];
  const SYM = ["♣", "♦", "♥", "♠"];
  const SHOW = [3, 2, 1, 0]; // visningsordning: ♠ ♥ ♦ ♣
  const OPEN = 37, CAP = 40; // 37 = "okänt uppåt" i motorn; ett par har högst 40 hp

  /* ---------- Ren logik ---------- */
  /** Vad varje plats har visat efter de k första buden: {N,E,S,W: {pts:[lo,hi], len:[[lo,hi]×4], bal}}. */
  function shownAfter(calls, dealer, k) {
    const out = {};
    let all = null;
    if (k > 0) { try { all = BO().shownAll(calls.slice(0, k), dealer); } catch (e) { all = null; } }
    for (const s of SEATS) out[s] = (all && all[s]) || C.unknown();
    return out;
  }
  /** Poängspann som text: "12–21", "12+", "≤11", "–" (inget känt). */
  function ptsText(p, cap) {
    const lo = p[0], hi = p[1], top = cap || OPEN;
    if (lo <= 0 && hi >= top) return "–";
    if (hi >= top) return lo + "+";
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
  /** Parets summa. me/pa = visat för dig och partnern; ownHp = dina riktiga hp (eller null). */
  function pairSummary(me, pa, ownHp) {
    const sum = (a, b) => [a[0] + b[0], a[1] >= OPEN || b[1] >= OPEN ? CAP : Math.min(CAP, a[1] + b[1])];
    const shown = sum(me.pts, pa.pts);
    const minLen = [0, 1, 2, 3].map((s) => me.len[s][0] + pa.len[s][0]);
    const out = { shown, minLen, fit: [3, 2, 1, 0].filter((s) => minLen[s] >= 8), own: null };
    if (ownHp != null) out.own = [ownHp + pa.pts[0], pa.pts[1] >= OPEN ? CAP : Math.min(CAP, ownHp + pa.pts[1])];
    return out;
  }
  const api = { shownAfter, ptsText, lenText, pairSummary, OPEN, CAP };
  if (isNode) { module.exports = api; return; }

  /* ---------- Gränssnitt (webbläsaren) ---------- */
  const $ = (q) => document.querySelector(q);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const suitSym = (txt) => esc(txt).replace(/([♥♦])/g, '<span class="rb-red">$1</span>');
  const st = { k: null, deal: null, open: true, timer: 0 };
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
      if (!cell || cell.style.visibility === "hidden") return;
      const cells = [...document.querySelectorAll("#history .auction-call")].filter((c) => c.style.visibility !== "hidden");
      const i = cells.indexOf(cell);
      if (i < 0) return;
      st.k = i + 1 >= visibleCount() ? null : i + 1;
      render();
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

  function row(who, seat, r, extra) {
    // Jämn hand: 2–5 i varje färg är bara en följd av "jämn" och visas som en enda cell (annars blir det brus)
    const plain = (l) => r.bal && l[0] === 2 && l[1] === 5;
    const allPlain = SHOW.every((su) => plain(r.len[su]));
    const cells = allPlain ? '<td class="bal" colspan="4">jämn hand</td>' :
      SHOW.map((su) => '<td class="' + (r.len[su][0] > 2 ? "has" : "") + '">' + (plain(r.len[su]) ? "" : lenText(r.len[su])) + "</td>").join("");
    return '<tr class="' + (extra || "") + '"><th>' + esc(who) + " <small>" + esc(seat) + '</small></th><td class="pts">' + ptsText(r.pts) + "</td>" + cells + "</tr>";
  }

  function render() {
    clearTimeout(st.timer);
    const b = ensureBox();
    if (!b) return;
    let ok = false;
    try { ok = active(); } catch (e) { ok = false; }
    b.classList.toggle("hidden", !ok);
    if (!ok) return;
    if (st.deal !== s.deal) { st.deal = s.deal; st.k = null; }
    const calls = s.bids.map((x) => x.call), n = visibleCount();
    if (st.k !== null && st.k > n) st.k = null;
    const k = st.k === null ? n : st.k;
    if (n < s.bids.length) st.timer = setTimeout(render, Math.max(30, bidWait(n)) + 20); // nästa bud visas strax
    const dealer = s.deal.dealer || "N", me = viewerSeat(), pa = C.partnerOf(me);
    const shown = shownAfter(calls, dealer, k);
    const mine = shown[me], his = shown[pa];
    let ownHp = null;
    try { ownHp = C.hand(s.deal.hands[me]).hp; } catch (e) { ownHp = null; }
    const pr = pairSummary(mine, his, ownHp);

    // Rubrik och stegning
    let last = "Ingen har bjudit än. Allt är öppet.";
    if (k > 0) {
      const call = calls[k - 1], who = nameOf(s.bids[k - 1].seat);
      let why = "";
      try { why = window.BidInfo ? BidInfo.explain(calls.slice(0, k), k - 1, dealer) : ""; } catch (e) { why = ""; }
      last = '<span class="player-last-bid ' + bidSuitClass(call) + '">' + formatCallHtml(call) + "</span> <b>" + esc(who) + "</b> " + suitSym(why);
    }
    const head = '<div class="rb-head"><h2>Vad är visat</h2><div class="rb-step">' +
      '<button type="button" data-rb="prev" aria-label="Föregående bud"' + (k <= 0 ? " disabled" : "") + ">◀</button>" +
      '<span class="rb-pos">' + k + " / " + s.bids.length + "</span>" +
      '<button type="button" data-rb="next" aria-label="Nästa bud"' + (k >= n ? " disabled" : "") + ">▶</button>" +
      (st.k !== null ? '<button type="button" data-rb="now" class="rb-now">Nu</button>' : "") +
      '<button type="button" data-rb="fold" class="rb-fold" aria-label="Fäll ihop">' + (st.open ? "▾" : "▸") + "</button></div></div>";
    if (!st.open) { b.innerHTML = head; b.classList.add("folded"); markCurrent(k); return; }
    b.classList.remove("folded");

    const headRow = "<tr><th></th><th>hp</th>" + SHOW.map((su) => '<th class="' + (su === 1 || su === 2 ? "red" : "") + '">' + SYM[su] + "</th>").join("") + "</tr>";
    const pairRow = '<tr class="pair"><th>Paret</th><td class="pts">' + ptsText(pr.shown, CAP) + "</td>" +
      SHOW.map((su) => '<td class="' + (pr.minLen[su] >= 8 ? "fit" : "pot") + '">' + (pr.minLen[su] >= 6 ? pr.minLen[su] + "+" : "") + "</td>").join("") + "</tr>";
    let foot = "";
    if (pr.fit.length) foot += "<p class=\"rb-fit\">Fit: " + pr.fit.map((su) => SYM[su] + " minst " + pr.minLen[su]).join(", ") + ".</p>";
    if (pr.own && ownHp != null) foot += '<p class="rb-own">Med dina egna ' + ownHp + " hp: <b>" + ptsText(pr.own, CAP) + " hp</b> för paret.</p>";
    b.innerHTML = head + '<p class="rb-last">' + last + "</p>" +
      '<table class="rb-table">' + headRow + row("Du", nameOf(me), mine, "me") + row("Partner", nameOf(pa), his, "pa") + pairRow + "</table>" + foot +
      '<p class="rb-note">Visat av buden. Smalnar av för varje bud.</p>';
    markCurrent(k);
  }

  /** Markera budet i historiken som rutan just visar. */
  function markCurrent(k) {
    const cells = [...document.querySelectorAll("#history .auction-call")].filter((c) => c.style.visibility !== "hidden");
    cells.forEach((c, i) => c.classList.toggle("rb-cur", st.k !== null && i === k - 1));
  }

  root.BudRuta = { render, shownAfter, ptsText, lenText, pairSummary };
})(typeof window !== "undefined" ? window : globalThis);
