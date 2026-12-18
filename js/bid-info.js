/* Tryck på ett bud i budrutan för att se vad det betyder. Betydelsen är budmotorns tolkning av budföljden
   (Jonas system) – den bygger bara på buden, aldrig på händerna. */
(function (root) {
  const SUIT = ["klöver", "ruter", "hjärter", "spader"], SYM = { C: "♣", D: "♦", H: "♥", S: "♠" };
  const WHO = { Nord: "Nord", "Öst": "Öst", Syd: "Syd", "Väst": "Väst" };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const callName = (c) => (c === "Pass" ? "Pass" : c === "Double" ? "Dubbelt" : c === "Redouble" ? "Redubbelt" : c.replace(/([CDHS])$/, (m) => SYM[m]));
  const redSuits = (html) => html.replace(/([♥♦])/g, '<span class="red">$1</span>');

  /* Text utifrån vad budet visar, när regeln inte har någon egen förklaring */
  function fromShows(call, sh) {
    const out = [];
    if (sh.resp) {
      const keys = { "5C": "0 eller 4", "5D": "1 eller 5", "5H": "2", "5S": "3" }[sh.resp];
      return keys ? "Svar på essfrågan: " + keys + " nyckelkort." : "Svar på essfrågan.";
    }
    if (sh.ask && !sh.quant) out.push("Essfråga: hur många av 5 nyckelkort har du?");
    if (sh.pts) {
      const [lo, hi] = sh.pts;
      if (lo > 0 && hi < 37) out.push((lo === hi ? lo : lo + "–" + hi) + " poäng");
      else if (lo > 0) out.push("minst " + lo + " poäng");
      else if (hi < 37) out.push("högst " + hi + " poäng");
    }
    for (const s of Object.keys(sh.len || {})) {
      const [lo, hi] = sh.len[s];
      if (lo === hi) out.push("exakt " + lo + " " + SUIT[s]);
      else if (lo > 0) out.push("minst " + lo + " " + SUIT[s]);
      else if (hi < 13) out.push("högst " + hi + " " + SUIT[s]);
    }
    if (sh.bal) out.push("balanserad hand");
    if (sh.stop != null) out.push("håll i " + SUIT[sh.stop]);
    if (sh.penalty) out.push("straff");
    if (sh.force === "R") out.push("rondkrav");
    if (sh.gf) out.push("utgångskrav");
    if (sh.forcingPass) out.push("kravpass – partnern får inte passa ut motståndarna");
    if (sh.invite) out.push("invit");
    if (sh.signoff) out.push("slutbud");
    if (sh.art) out.push("konstgjort bud");
    if (!out.length) {
      if (call === "Pass") return "Inget att tillägga.";
      if (call === "Double") return "Dubbelt. Systemet lägger ingen särskild betydelse i det här läget.";
      return "Naturligt bud utan närmare betydelse i systemet.";
    }
    const t = out.join(", ");
    return t[0].toUpperCase() + t.slice(1) + (t.endsWith("?") ? "" : ".");
  }

  function explain(calls, i, dealer) {
    let note = null;
    try { note = root.BidOstord.meanings(calls, dealer).get(i); } catch (e) { console.warn("budtolkning", e); }
    if (!note) {
      if (calls[i] === "Pass") return calls.slice(0, i).every((c) => c === "Pass") ? "Ingen öppningshand." : "Inget att tillägga.";
      return "Budmotorn har ingen tolkning av det här budet.";
    }
    if (typeof note.text === "string") {
      // "1NT: 15–17 hp …" → budet står redan i rubriken
      const t = note.text.replace(/^(pass|dubbelt|redubbelt|\d\s?(NT|[♣♦♥♠]))\s*:\s*/i, "").replace(/^\d(NT|[♣♦♥♠])\s+/, "").replace(/\?\.$/, "?");
      if (/^pass\.?$/i.test(t)) return "Inget att tillägga.";
      return t[0].toUpperCase() + t.slice(1);
    }
    // Regler vars förklaring beror på handen: allmän text utan handen
    const s = SUIT["CDHS".indexOf(calls[i].slice(-1))];
    const own = {
      "O-1F": "12–19 hp och minst fyra " + s + ". Kan vara 11 hp med en sexkortsfärg eller singel/renons.",
      "O-SVAG2": "Svag tvåa: 6–10 hp och bra, exakt sex " + s + ".",
      "O-3": "Spärr: 6–10 hp och bra sjukortsfärg i " + s + ".",
      "O-4": "Spärr: 6–10 hp med lång " + s + " (bra åttakortsfärg eller 7–4).",
    }[note.id];
    return own || fromShows(calls[i], note.shows || {});
  }

  /* Rutan ligger intill budrutan utan att täcka den, så att man kan byta bud direkt.
     Ett tryck utanför stänger den (och gör inget annat). */
  let box = null, current = null;
  function hide() {
    if (!box) return;
    box.classList.add("hidden");
    if (current) current.classList.remove("info-open");
    current = null;
  }
  const isOpen = () => !!box && !box.classList.contains("hidden");
  function create() {
    box = document.createElement("div"); box.id = "bid-info"; box.className = "bid-info hidden";
    box.setAttribute("role", "dialog");
    box.innerHTML = '<button type="button" class="bid-info-x" aria-label="Stäng">✕</button><h3></h3><p></p>';
    box.querySelector("button").onclick = hide;
    document.body.append(box);
    document.addEventListener("click", (e) => {
      if (!isOpen() || box.contains(e.target) || e.target.closest(".auction-call.tappable")) return;
      e.stopPropagation(); e.preventDefault(); hide();
    }, true);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
    root.addEventListener("scroll", (e) => { if (e.target !== box) hide(); }, true);
    root.addEventListener("resize", hide);
  }
  /* Under budrutan om det får plats, annars över den, annars längst ned på skärmen */
  function place(item) {
    const r = (item.closest(".auction-history") || item).getBoundingClientRect(), vw = root.innerWidth, vh = root.innerHeight;
    const w = box.offsetWidth, h = box.offsetHeight, pad = 8;
    const left = Math.max(pad, Math.min(vw - w - pad, r.left + r.width / 2 - w / 2));
    let top = r.bottom + 12;
    if (top + h > vh - pad) top = r.top - h - 12;
    if (top < pad) top = vh - h - pad;
    box.style.left = left + "px"; box.style.top = top + "px";
  }
  function show(item, calls, i, dealer, who) {
    if (root.BidInfoSuppress && root.BidInfoSuppress()) return;
    if (!box) create();
    if (current) current.classList.remove("info-open");
    current = item; item.classList.add("info-open");
    box.querySelector("h3").innerHTML = redSuits(esc(callName(calls[i]))) + (who ? " <small>" + esc(who) + "</small>" : "");
    box.querySelector("p").innerHTML = redSuits(esc(explain(calls, i, dealer)));
    if (root.colorSuits) root.colorSuits(box.querySelector("p"));
    box.classList.remove("hidden");
    place(item);
  }

  /* Gör en budruta tryckbar. bids = [{seat, call}] i ordning från givaren. */
  function attach(item, bids, i, dealer, who) {
    const calls = bids.map((b) => b.call);
    item.classList.add("tappable");
    item.setAttribute("role", "button");
    item.tabIndex = 0;
    item.onclick = (e) => { e.stopPropagation(); show(item, calls, i, dealer, who); };
    item.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); item.onclick(e); } };
  }

  root.BidInfo = { attach, explain };
  if (typeof module !== "undefined" && module.exports) module.exports = root.BidInfo;
})(typeof window !== "undefined" ? window : globalThis);
