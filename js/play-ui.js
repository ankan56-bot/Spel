/* Spelvyn: kopplar ihop reglerna (Engine) och lösaren med bordet.
   Använder globalerna $, all, s, seatName, playerName, humanSeats, suitGlyph, renderStats från index.html. */
(function () {
  const IDX = { N: 0, E: 1, S: 2, W: 3 };
  const POS = ["north", "east", "south", "west"];
  // Vridet bord under spelet: när Nord är spelförare (och du spelar Nords kort) byter händerna plats så att
  // spelförarens hand ligger längst ner (rot = 2). Gäller bara på en iPad (inte vid synk) och nollställs när spelet stängs.
  let rot = 0;
  const P = (seat) => POS[(seat + rot) % 4];
  const TC = (seat) => ".tc." + "nesw"[(seat + rot) % 4];
  const SUITCH = "SHDC";
  const rankLabel = (r) => (Engine.RANKS[r] === "T" ? "10" : Engine.RANKS[r]);
  const glyph = (suit) => suitGlyph[SUITCH[suit]];
  const isRed = (suit) => suit === 1 || suit === 2;
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  const alive = (id) => s.pl && s.pl.id === id;

  /* ---------- Lösaren: DDS (WebAssembly) i en Web Worker, se js/dds-worker.js ----------
     Två workers: en för spelet och en för dubbeldummytabellen, så att tabellen inte fördröjer datorns kort.
     Går ingen worker att starta räknar den gamla JS-lösaren på huvudtråden. */
  const BUILD = ((document.getElementById("build") || {}).textContent || "").replace(/^v/, "");
  function makeWorker() {
    let w = null, nextId = 1, broken = false;
    const waiting = new Map();
    const fail = (err) => { broken = true; w = null; for (const p of waiting.values()) p.reject(err); waiting.clear(); };
    return {
      get broken() { return broken; },
      ask(msg, progress) {
        return new Promise((resolve, reject) => {
          try {
            if (!w) {
              w = new Worker("./js/dds-worker.js?v=" + encodeURIComponent(BUILD));
              w.onmessage = (e) => {
                const d = e.data, p = waiting.get(d.id);
                if (!p) return;
                if (d.progress) { if (p.progress) p.progress(d.progress[0], d.progress[1]); return; }
                waiting.delete(d.id);
                if (d.error) p.reject(new Error(d.error)); else { if (d.engine) s.ddsEngine = d.engine; p.resolve(d); }
              };
              w.onerror = (err) => fail(err);
            }
            const id = nextId++;
            waiting.set(id, { resolve, reject, progress });
            w.postMessage(Object.assign({}, msg, { id }));
          } catch (e) { reject(e); }
        });
      },
      stop() { if (w) { w.terminate(); w = null; } for (const p of waiting.values()) p.reject(new Error("avbruten")); waiting.clear(); },
    };
  }
  const playWorker = makeWorker();

  /* Ärlig dator på flera kärnor: slumpningarna delas mellan högst tre workers och svaren slås ihop.
     Taket är tre för att spara minne (varje worker har en egen DDS). */
  const SAMPLES = { min: 16, max: 64 }, CORES = Math.max(1, Math.min(3, navigator.hardwareConcurrency || 2));
  function makeThinker(first) {
    const workers = [first || makeWorker()];
    while (workers.length < CORES) workers.push(makeWorker());
    return {
      async single(st, seed, bids) {
        const n = workers.length;
        const asks = workers.map((w, i) => w.ask({ kind: "single", full: true, st, opts: { seed: (seed + Math.imul(i, 0x9e3779b1)) >>> 0, budget: 1200, min: Math.ceil(SAMPLES.min / n), max: Math.ceil(SAMPLES.max / n), bids } }));
        const done = await Promise.allSettled(asks);
        const ok = done.filter((r) => r.status === "fulfilled").map((r) => r.value);
        if (!ok.length) throw done[0].reason;
        return SingleDummy.combine(ok);
      },
      stop() { for (const w of workers) w.stop(); },
    };
  }
  const playThinker = makeThinker(playWorker);
  let fallback = null;
  async function solve(msg) {
    if (!playWorker.broken) { try { return await playWorker.ask(Object.assign({ kind: "solve" }, msg)); } catch (e) { if (!playWorker.broken) throw e; } }
    await delay(30);
    if (!fallback) fallback = createSolver();
    return fallback.solve(msg.hands, msg.trump, msg.trick, msg.turn);
  }

  /* ---------- Ärlig dator ----------
     Datorn spelar alltid ärligt: den ser bara sin hand, träkarlen och spelade kort, slumpar de dolda händerna
     utifrån budgivningen (budmotorn) och väljer det kort som fungerar bäst i snitt (js/single-dummy.js).
     Bara om lösaren inte kan startas (ingen DDS) används dubbeldummy som nödlösning. */
  try { localStorage.removeItem("spel-ai"); } catch (e) {}
  const snapshot = (st) => ({ hands: st.hands, trump: st.trump, level: st.level, declarer: st.declarer, dummy: st.dummy, turn: st.turn, trick: st.trick, history: st.history, tricks: st.tricks });
  function seedFor(st) {
    let h = 2166136261;
    for (const ch of String((s.deal && s.deal.id) || "") + ":" + st.history.length + ":" + st.trick.length + ":" + st.turn) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return h >>> 0;
  }
  // De kort datorn anser bäst i ställningen (bland dem väljer bokens regler)
  async function bestCards(st) {
    if (!playWorker.broken) {
      try {
        const r = await playThinker.single(snapshot(st), seedFor(st), s.bids);
        if (r.cards && r.cards.length) return r.cards;
      } catch (e) { console.warn("Ärlig dator misslyckades – använder dubbeldummy.", e && e.message); }
    }
    const r = await solve({ hands: st.hands, trump: st.trump, trick: st.trick, turn: st.turn });
    return r.optimal;
  }

  /* ---------- Vem styr vad ---------- */
  // Vem styr en plats? "me" (den här iPaden), "peer" (en annan människa) eller null (datorn).
  // Spelförarsidan styrs av spelföraren – eller av träkarlen om spelföraren är datorn: en människa spelar alltid hellre än datorn.
  const ownerIdx = (i) => seatOwner(Engine.SEATS[i]);
  function controllerOf(st, seat) {
    if (Engine.side(seat) === Engine.side(st.declarer)) return ownerIdx(st.declarer) || ownerIdx(st.dummy) || null;
    return ownerIdx(seat) || null;
  }
  const controlled = (st, seat) => controllerOf(st, seat) === "me";
  const remoteHuman = (st, seat) => controllerOf(st, seat) === "peer"; // styrs från en annan iPad
  const waitsForRemote = (st, seat) => s.count >= 2 && (remoteHuman(st, seat) || (controllerOf(st, seat) === null && !Sync.isHost()));
  const sendPlay = (pl, c) => { if (s.count >= 2) Sync.send("play", { suit: c.suit, rank: c.rank, n: pl.sent++ }); };
  const dummyShown = (st) => st.history.length > 0 || st.trick.length > 0;
  const visible = (st, seat) => controlled(st, seat) || ownerIdx(seat) === "me" || (seat === st.dummy && dummyShown(st));

  /* ---------- Datorns val bland optimala kort ---------- */
  function choose(opt, st) {
    const t = st.trump;
    if (!st.trick.length) return opt.slice().sort((a, b) => b.rank - a.rank)[0];
    let best = st.trick[0];
    for (const c of st.trick.slice(1)) if (c.suit === best.suit ? c.rank > best.rank : c.suit === t && best.suit !== t) best = c;
    const wins = (c) => (c.suit === best.suit ? c.rank > best.rank : c.suit === t && best.suit !== t);
    const partnerWins = ((best.seat + 2) & 3) === st.turn;
    const w = opt.filter(wins);
    const pool = !partnerWins && w.length ? w : opt;
    return pool.slice().sort((a, b) => (a.suit === t) - (b.suit === t) || a.rank - b.rank)[0];
  }

  /* ---------- Ritning ---------- */
  function cardEl(suit, rank, tag) {
    const b = document.createElement(tag || "button");
    if (tag !== "div") b.type = "button";
    b.className = "card" + (isRed(suit) ? " red" : "") + (suit === 1 || suit === 3 ? " gray-suit" : "");
    const g = glyph(suit);
    if ("AKQJ".includes(rankLabel(rank))) b.classList.add("fc", "fc-" + rankLabel(rank) + "SHDC"[suit]);
    b.innerHTML = '<span class="r">' + rankLabel(rank) + '</span><span class="s">' + g + '</span><span class="pip">' + g + "</span>";
    b.setAttribute("aria-label", rankLabel(rank) + " " + g);
    return b;
  }
  const count = (hand) => hand.reduce((n, m) => n + Engine.popcount(m), 0);
  const backs = (n) => window.backFan(n);

  // Den färg som ska följas (bara när man har den och måste följa) får gul ram; övriga kort går inte att trycka på.
  function followSuit(st, seat) {
    if (!st.trick.length || st.turn !== seat) return -1;
    return st.hands[seat][st.trick[0].suit] ? st.trick[0].suit : -1;
  }
  /* Två tryck för att lägga ett kort: första trycket lyfter kortet, andra trycket på samma kort lägger det (skydd mot felklick). */
  let armed = null;
  const playsDone = (st) => st.history.length * 4 + st.trick.length;
  const isArmed = (st, su, r) => !!armed && armed.suit === su && armed.rank === r && armed.n === playsDone(st) && armed.turn === st.turn;
  function tapCard(st, b, su, r) {
    justTapped = true;
    if (isArmed(st, su, r)) { armed = null; if (s.pl) s.pl.src = { seat: st.turn, rect: b.getBoundingClientRect() }; onPlay(su, r); return; }
    armed = { suit: su, rank: r, n: playsDone(st), turn: st.turn };
    const m = $("#play-msg"); if (m) m.textContent = "Tryck igen på kortet för att lägga det.";
    if (b.classList.contains("card")) {
      // det tryckta kortet ska ligga kvar under fingret när färgen breder ut sig
      const anchor = { hand: b.closest(".seat-hand").id, label: b.getAttribute("aria-label"), x: cardPos(b).x + cardPos(b).tx }; // där kortet syns just nu, även om handen fortfarande glider
      fan = { n: playsDone(st), su, off: false, anchor }; render(); return; } // färgen breder ut sig på en rad
    document.querySelectorAll(".card.lift,.rchip.lift").forEach((x) => x.classList.remove("lift"));
    b.classList.add("lift");
  }
  /* Utbredd färg: ett tryck på ett kort breder ut hela färgen på en rad. Utspelad färg breder ut sig själv.
     Ett tryck bredvid korten fäller ihop handen igen (gäller till nästa kort läggs). */
  let fan = null, justTapped = false;
  function fanSuit(st, led) {
    if (fan && fan.n !== playsDone(st)) fan = null;
    return fan ? (fan.off ? -1 : fan.su) : led;
  }
  document.addEventListener("click", (e) => {
    if (justTapped) { justTapped = false; return; }
    if (e.target.closest && e.target.closest("button, .card, .rchip, #trick-area")) return; // bara tryck på själva bordet fäller ihop
    if (!s.pl || !s.pl.st || s.pl.st.done) return;
    const st = s.pl.st;
    if (!document.querySelector(".sgroup.fan")) return;
    armed = null; fan = { n: playsDone(st), su: -1, off: true };
    const m = $("#play-msg"); if (m) m.textContent = "";
    render();
  });
  const SPREAD_MAX = 7; // så få kort får plats utbredda: då ligger hela handen utbredd och inget trycks ihop eller breddas under sticken
  function fitFan(root) {
    const fanned = root.querySelectorAll(".sgroup.fan");
    if (!fanned.length || !root.clientWidth) return;
    const kids = root.children;
    for (let ov = 0.12; ov <= 0.5; ov += 0.04) {
      fanned.forEach((g) => g.style.setProperty("--fan-ov", String(ov)));
      const w = kids[kids.length - 1].getBoundingClientRect().right - kids[0].getBoundingClientRect().left;
      if (w <= root.clientWidth - 6) break;
    }
  }
  // Skjuter handen i sidled så att det tryckta kortet står kvar. Går det inte inom bordet breds färgen ut lite mindre.
  function anchorFan(root) {
    root.style.position = root.style.left = "";
    const a = fan && fan.anchor;
    if (!a || a.hand !== root.id || document.body.classList.contains("phone")) return;
    const cards = [...root.querySelectorAll(".card")], el = cards.find((c) => c.getAttribute("aria-label") === a.label);
    if (!el) return;
    const fanned = root.querySelectorAll(".sgroup.fan"), board = root.closest(".center-board");
    const min = cardPos(board).x + 6, max = cardPos(board).x + board.offsetWidth - 6;
    let ov = parseFloat(fanned.length ? fanned[0].style.getPropertyValue("--fan-ov") : "") || 0.12, dx = 0;
    for (;;) {
      dx = a.x - cardPos(el).x;
      const first = cardPos(cards[0]).x, last = cardPos(cards[cards.length - 1]).x + cards[cards.length - 1].offsetWidth;
      const fits = first + dx >= min && last + dx <= max;
      if (fits || ov >= 0.56) { dx = Math.max(min - first, Math.min(max - last, dx)); break; }
      ov += 0.04;
      fanned.forEach((g) => g.style.setProperty("--fan-ov", String(ov)));
    }
    root.style.position = "relative"; root.style.left = dx + "px";
  }
  /* ---------- Mjuka rörelser: korten glider till sina nya platser i stället för att hoppa (FLIP) ---------- */
  const GAP_DELAY = 140; // ms: det spelade kortet har lämnat handen innan luckan sluts
  const HAND_SEL = "#north-hand,#south-hand,#east-hand,#west-hand";
  // Kortets plats i layouten (utan pågående rörelser) och hur långt från den det syns just nu.
  function cardPos(el) {
    let x = 0, y = 0;
    for (let n = el; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    const t = getComputedStyle(el).translate, v = t && t !== "none" ? t.split(" ").map(parseFloat) : [];
    return { el, x, y, tx: v[0] || 0, ty: v[1] || 0 };
  }
  function snapCards() {
    const m = new Map();
    document.querySelectorAll(HAND_SEL).forEach((root) => root.querySelectorAll(".card:not(.face),.rchip").forEach((el) => {
      m.set(root.id + "|" + el.getAttribute("aria-label"), cardPos(el));
    }));
    return m;
  }
  function glideCards(before) {
    if (!before || !before.size || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.querySelectorAll(HAND_SEL).forEach((root) => root.querySelectorAll(".card:not(.face),.rchip").forEach((el) => {
      const p0 = before.get(root.id + "|" + el.getAttribute("aria-label"));
      if (!p0) return;
      const p1 = cardPos(el);
      if (p0.el === el && p0.x === p1.x && p0.y === p1.y) return; // samma plats: en pågående glidning får löpa klart
      const dx = p0.x + p0.tx - p1.x, dy = p0.y + p0.ty - p1.y;
      if (el._glide) el._glide.cancel();
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return; // under 2 px syns inte – en sådan glidning gjorde bara att kortet startade annorlunda än sina grannar
      // Alla kort i handen får exakt samma start och kurva, så handen sluter sig som en enhet
      // (inget "redan i rörelse"-läge som fick vissa kort att starta före andra).
      // Luckan sluts först när det spelade kortet hunnit lämna handen.
      el._glide = el.animate([{ translate: dx + "px " + dy + "px" }, { translate: "0px 0px" }], {
        duration: Math.min(520, 340 + Math.hypot(dx, dy) * .8), delay: GAP_DELAY,
        easing: "cubic-bezier(.33,0,.2,1)", fill: "backwards" }); // backwards: annars kan kortet blinka till på sin nya plats första bildrutan
    }));
  }
  // Byter innehåll utan att flytta noder som redan ligger rätt, så att korten lever kvar och kan röra sig mjukt.
  function syncChildren(parent, nodes) {
    [...parent.childNodes].forEach((n) => { if (!nodes.includes(n)) n.remove(); });
    nodes.forEach((n, i) => { if (parent.childNodes[i] !== n) parent.insertBefore(n, parent.childNodes[i] || null); });
  }
  function fillFan(root, st, seat) {
    const hand = st.hands[seat];
    if (!visible(st, seat)) { root.style.position = root.style.left = ""; const n = count(hand), now = root.querySelector(".backs");
      if (!n) root.innerHTML = ""; else if (now && root.childNodes.length === 1) window.setFan(now, n); else root.innerHTML = backs(n);
      return; }
    const oldCards = new Map(), oldGroups = new Map(), groups = [];
    root.querySelectorAll(".sgroup").forEach((g) => {
      const cards = [...g.querySelectorAll(".card")];
      if (cards.length) oldGroups.set(cards[0].getAttribute("aria-label").slice(-1), g);
      cards.forEach((c) => oldCards.set(c.getAttribute("aria-label"), c));
    });
    const legal = controlled(st, seat) && st.turn === seat ? Engine.legalCards(st, seat) : null;
    const led = legal ? followSuit(st, seat) : -1;
    const open = legal ? fanSuit(st, led) : -1;
    const spread = count(hand) <= SPREAD_MAX;
    for (let su = 0; su < 4; su++) {
      if (!hand[su]) continue;
      const grp = oldGroups.get(glyph(su).slice(-1)) || document.createElement("div"), cards = [];
      grp.className = "sgroup" + (su === led ? " active" : "") + (spread ? " fan spread" : su === open ? " fan" : "");
      for (let r = 12; r >= 0; r--) {
        if (!(hand[su] >> r & 1)) continue;
        const fresh = cardEl(su, r), b = oldCards.get(fresh.getAttribute("aria-label")) || fresh;
        if (b !== fresh) {
          b.className = fresh.className;
          b.disabled = false; b.onclick = null;
          if (!isAuto(su, r)) b.removeAttribute("style");
        }
        if (legal) {
          const ok = legal.some((c) => c.suit === su && c.rank === r);
          b.classList.add(ok ? "playable" : "illegal");
          b.disabled = !ok;
          if (ok) b.onclick = () => tapCard(st, b, su, r);
          if (ok && isArmed(st, su, r)) b.classList.add("lift");
          if (ok && isAuto(su, r)) b.classList.add("auto-pick");
        }
        cards.push(b);
      }
      syncChildren(grp, cards);
      groups.push(grp);
    }
    syncChildren(root, groups);
    fitFan(root);
    anchorFan(root);
    if (window.PhoneFit) window.PhoneFit(root);
  }
  function fillSide(root, st, seat) {
    root.replaceChildren();
    const hand = st.hands[seat];
    const dom = root.closest(".dummy");
    const show = visible(st, seat);
    dom.classList.toggle("show-hand", show || !count(hand));
    const fanEl = dom.querySelector(":scope > .backs");
    if (fanEl) window.setFan(fanEl, count(hand));
    if (!show) return; // dold hand: det finns redan en solfjäder av baksidor i plattan
    const legal = controlled(st, seat) && st.turn === seat ? Engine.legalCards(st, seat) : null;
    const led = legal ? followSuit(st, seat) : -1;
    const rowH = s.pl.rowH && s.pl.rowH.w === innerWidth ? s.pl.rowH : (s.pl.rowH = { w: innerWidth });
    for (let su = 0; su < 4; su++) {
      // en färg som spelats slut tas bort så att de andra raderna dras ihop (en färg som saknats från början visar sitt tecken)
      if (!hand[su] && st.history.map((t) => t.cards).concat([st.trick]).some((cards) => cards.some((c) => c.seat === seat && c.suit === su))) continue;
      const row = document.createElement("div");
      row.className = "suitrow" + (su === led ? " active" : "");
      const gl = document.createElement("span");
      gl.className = "sgl" + (isRed(su) ? " red" : "");
      gl.textContent = glyph(su);
      row.append(gl);
      for (let r = 12; r >= 0; r--) {
        if (!(hand[su] >> r & 1)) continue;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "rchip" + (isRed(su) ? " red" : "") + (su === 1 || su === 3 ? " gray-suit" : "");
        b.textContent = rankLabel(r);
        b.dataset.suit = "SHDC"[su];
        const face = cardEl(su, r, "span"); // hela kortet (syns bara på iPad, där träkarlens kort ligger vridna)
        face.classList.add("face"); face.removeAttribute("aria-label"); face.setAttribute("aria-hidden", "true");
        b.append(face);
        b.setAttribute("aria-label", rankLabel(r) + " " + glyph(su));
        if (legal) {
          const ok = legal.some((c) => c.suit === su && c.rank === r);
          b.classList.add(ok ? "playable" : "illegal");
          b.disabled = !ok;
          if (ok) b.onclick = () => tapCard(st, b, su, r);
          if (ok && isArmed(st, su, r)) b.classList.add("lift");
          if (ok && isAuto(su, r)) b.classList.add("auto-pick");
        }
        row.append(b);
      }
      root.append(row);
      const key = seat * 4 + su;
      row.style.minHeight = (rowH[key] || 0) + "px"; // tomma och kortare färger flyttar inte de andra
      rowH[key] = Math.max(rowH[key] || 0, row.offsetHeight);
    }
  }

  /* ---------- Alla fyra händer (efter "Avsluta handen", spelat klart eller "Avsluta given") ----------
     Visar hela given som den delades. N/S som vanligt, Ö/V med små kort och en rad per färg (♠ överst, ♣ nederst). */
  function fillMini(root, hand) {
    root.replaceChildren();
    root.classList.add("mini-hand");
    for (let su = 0; su < 4; su++) {
      const row = document.createElement("div");
      row.className = "mini-row";
      if (!hand[su]) {
        const v = document.createElement("span");
        v.className = "mini-void" + (isRed(su) ? " red" : "");
        v.textContent = glyph(su) + " –";
        row.append(v);
      }
      for (let r = 12; r >= 0; r--) if (hand[su] >> r & 1) row.append(cardEl(su, r, "div"));
      root.append(row);
    }
  }
  /* ---------- Analyssida: när given är slut ligger alla fyra händerna kompakt uppe till vänster, resten är analys ---------- */
  const rankTxt = (r) => (r === "T" ? "10" : r);
  function buildAnalysisHands() {
    const side = document.querySelector(".side"); if (!side || !s.deal) return;
    let box = $("#analysis-hands");
    if (!box) { box = document.createElement("section"); box.id = "analysis-hands"; box.className = "analysis-hands"; side.prepend(box); }
    box.replaceChildren();
    const decl = s.pl && s.pl.st ? Engine.SEATS[s.pl.st.declarer] : (Engine.finalContract(s.bids) ? Engine.SEATS[Engine.finalContract(s.bids).declarer] : null);
    const cell = (cls, seat) => {
      const d = document.createElement("div"); d.className = "ah " + cls + (seat === decl ? " decl" : "");
      const st = handStats(s.deal.hands[seat]);
      const h = document.createElement("div"); h.className = "ah-head";
      h.innerHTML = "<b></b><span></span>"; h.querySelector("b").textContent = seatName[seat] + (seat === decl ? " (spelförare)" : "");
      h.querySelector("span").textContent = st.hp + " hp · " + st.shape;
      d.append(h);
      for (const su of ["S", "H", "D", "C"]) {
        const row = document.createElement("div"); row.className = "ah-row" + (su === "H" || su === "D" ? " red" : "");
        const cards = [...(s.deal.hands[seat][su] || [])].map(rankTxt).join(" ");
        row.innerHTML = '<i class="ah-s"></i><span class="ah-c"></span>';
        row.querySelector(".ah-s").textContent = suitGlyph[su];
        row.querySelector(".ah-c").textContent = cards || "–";
        d.append(row);
      }
      return d;
    };
    const mid = document.createElement("div"); mid.className = "ah-cap"; mid.id = "ah-mid";
    box.append(cell("ah-n", "N"), cell("ah-w", "W"), cell("ah-e", "E"), cell("ah-s", "S"), mid);
    syncAnalysisCenter();
  }
  function syncAnalysisCenter() {
    const mid = $("#ah-mid"), c = $("#center-result"); if (!mid || !c) return;
    const res = c.classList.contains("hidden") ? "" : c.innerHTML.replace(/<small>/g, " <small>");
    const vul = s.deal ? (s.deal.realVul || s.deal.vulnerability) : "";
    const info = s.deal && vul !== "Okänd" ? '<span class="ah-info">Zon ' + vul + " · giv " + seatName[s.deal.dealer] + "</span>" : "";
    mid.innerHTML = res + info;
  }
  (function () {
    const c = $("#center-result"); if (!c || typeof MutationObserver === "undefined") return;
    new MutationObserver(syncAnalysisCenter).observe(c, { childList: true, subtree: true, attributes: true });
  })();
  /* Rutorna läggs i tre spalter: given och buden, det viktiga om spelet, bakgrunden. På smala skärmar löses spalterna upp (display:contents). */
  const COLS = [["analysis-hands", "history-box", "history-correct-box", "dds-box", "lead-box"], ["explanation-box", "story-box"], ["moments-box", "play-result"]];
  // Ordningen i sidopanelen utanför analysen
  const HOME = ["history-box", "lt-side", "lead-box", "moments-box", "dds-box", "play-result", "history-correct-box", "explanation-box", "story-box", "answer"];
  function trimExplanation() {
    const el = $("#explanation"); if (!el || el.querySelector(":scope > :not(.sw)")) return;
    const t = el.textContent.replace(/\n+Slutkontrakt:[\s\S]*$/, "").replace(/ \((vid två lika|sang annars)[^()]*\)/g, "");
    if (t !== el.textContent) el.textContent = t;
  }
  /* Historien om spelet (historier.json) gäller bara datorns budgivning och utspel – annars visas den vanliga analysen */
  let stories = null;
  async function showStory() {
    const box = $("#story-box"); if (!box) return;
    box.classList.add("hidden");
    const deal = s.deal, st = s.pl && s.pl.st;
    const first = st && ((st.history[0] && st.history[0].cards[0]) || st.trick[0]);
    if (!deal || !first) return;
    const bids = (s.bids || []).map((b) => b.call).join(" "), lead = Engine.cardName(first);
    if (!stories) stories = fetch("./historier.json").then((r) => (r.ok ? r.json() : {})).catch(() => { stories = null; return {}; });
    const h = (await stories)[deal.id];
    // Man kan ha hunnit byta giv eller lämna analysen medan filen hämtades
    if (!h || s.deal !== deal || !$("#game").classList.contains("analysis") || h.bud.join(" ") !== bids || h.utspel !== lead) return;
    $("#story-text").textContent = h.text;
    $("#story-def").textContent = [h.varning && "Varning: " + h.varning, h.tur && "Extra: " + h.tur, h.forsvar && "Försvaret: " + h.forsvar].filter(Boolean).join("\n");
    box.classList.remove("hidden");
  }
  function enterAnalysis() {
    $("#game").classList.add("analysis");
    buildAnalysisHands();
    showStory();
    trimExplanation();
    const side = document.querySelector(".side");
    if (!side || side.querySelector(".an-col")) return;
    for (const ids of COLS) {
      const col = document.createElement("div"); col.className = "an-col";
      for (const id of ids) { const e = document.getElementById(id); if (e) col.append(e); }
      side.append(col);
    }
  }
  function exitAnalysis() {
    $("#game").classList.remove("analysis");
    { const sb = $("#story-box"); if (sb) sb.classList.add("hidden"); }
    const b = $("#analysis-hands"); if (b) b.remove();
    const side = document.querySelector(".side");
    if (!side || !side.querySelector(".an-col")) return;
    for (const id of HOME) { const e = document.getElementById(id); if (e && side.contains(e)) side.append(e); }
    side.querySelectorAll(".an-col").forEach((c) => c.remove());
  }
  function revealHands() {
    if (!s.deal || !s.deal.hands) return;
    s.revealed = true;
    renderCards($("#" + P(0) + "-hand"), s.deal.hands.N);
    renderCards($("#" + P(2) + "-hand"), s.deal.hands.S);
    fillMini($("#" + P(1) + "-hand"), Engine.parseHand(s.deal.hands.E));
    fillMini($("#" + P(3) + "-hand"), Engine.parseHand(s.deal.hands.W));
    ["east", "west"].forEach((p) => document.querySelector(".dummy." + p).classList.add("show-hand"));
    $(".center-board").classList.add("wide-sides", "reveal");
    $("#play-wrap").classList.add("hidden");
    $(".bid-panel").classList.add("hidden");
    $("#trick-area").classList.add("hidden");
    $("#play-msg").textContent = "";
    // efter "Avsluta handen" utan spel: möjlighet att ändå spela given (knapp i verktygsraden)
    { const rb = $("#replay-hand"); if (rb) { rb.textContent = s.pl ? "Spela om" : "Spela given"; rb.classList.toggle("hidden", !(s.pl || Engine.finalContract(s.bids))); } }
    // poäng och fördelning för alla fyra i namnskyltarna
    ["N", "E", "S", "W"].forEach((seat, i) => {
      const plate = document.querySelector(".dummy." + P(i) + " strong");
      if (!plate) return;
      plate.querySelectorAll(".hp-chip").forEach((x) => x.remove());
      const st = handStats(s.deal.hands[seat]), chip = document.createElement("span");
      chip.className = "hp-chip";
      chip.innerHTML = "<b>" + st.hp + "</b> hp<i></i>" + st.shape;
      plate.append(chip);
    });
    enterAnalysis();
  }
  // Resultattext mitt på bordet, t.ex. "4♥ Syd – går hem med 1 överstick"
  const playedOutcome = (over) => (over > 0 ? "går hem med " + over + " överstick" : over === 0 ? "går hem" : "går " + -over + " bet");
  const outcome = (over) => (over > 0 ? "går hem med " + over + " överstick" : over === 0 ? "går hem" : "går " + -over + " bet");
  function setCenter(head, rest, note) {
    const c = $("#center-result");
    c.innerHTML = '<span class="cr-head"></span> <span class="cr-rest"></span>' + (note ? "<small></small>" : "");
    c.querySelector(".cr-head").innerHTML = head;
    c.querySelector(".cr-rest").textContent = rest ? "– " + rest : "";
    if (note) c.querySelector("small").textContent = note;
    c.classList.remove("hidden");
  }
  const headHtml = (level, trump, dbl, declarer) =>
    level + (trump < 0 ? "NT" : suitHtml(trump)) + (dbl || "") + " " + seatName[Engine.SEATS[declarer]];
  // Avsluta handen utan att spela: visa vad kontraktet ger med bästa spel (DDS)
  async function endHand(fromRemote) {
    if (!s.deal || !s.ended || s.pl || s.revealed) return;
    if (s.count >= 2 && fromRemote !== true) Sync.send("endhand");
    revealHands();
    if (typeof showB4Answer === "function") showB4Answer(); // rättningen visas först nu, när man valt att inte spela
    const deal = s.deal, live = () => s.deal === deal && s.revealed && !s.pl;
    const fc = Engine.finalContract(s.bids);
    let st = null;
    if (fc) { try { st = Engine.newPlay({ hands: s.deal.hands, contract: fc.call, declarer: fc.declarer }); } catch (e) { st = null; } }
    if (!st) setCenter("Alla passade", "");
    else {
      const head = headHtml(st.level, st.trump, fc.dbl, st.declarer);
      setCenter(head, "", "Räknar …");
      try {
        let tricks = await preTricks(deal, st.declarer, st.trump);
        if (tricks == null) {
          const ns = await ddsAsk({ hands: st.hands, trump: st.trump, turn: st.turn });
          tricks = Engine.side(st.declarer) === 0 ? ns : 13 - ns;
        }
        if (!live()) return;
        setCenter(head, outcome(tricks - Engine.needed(st)), "med bästa spel");
      } catch (e) {
        if (live()) setCenter(head, "");
      }
    }
    // tabellen "Bästa möjliga kontrakt" (bara med DDS – den gamla lösaren tar minuter)
    if (!live()) return;
    if (live()) showDds({ st: st || { declarer: -1, trump: null } }, live);
  }

  const suitHtml = (suit) => '<span class="' + (isRed(suit) ? "rd" : "") + '">' + glyph(suit) + "</span>";
  function contractHtml(st) {
    return st.level + (st.trump < 0 ? "NT" : suitHtml(st.trump)) + (st.dbl || "");
  }

  function render() {
    const pl = s.pl, st = pl.st;
    const g = $("#game");
    g.classList.add("play-mode");
    // namnplattor
    for (let seat = 0; seat < 4; seat++) {
      const node = document.querySelector(".dummy." + P(seat));
      node.classList.toggle("active", st.turn === seat);
      node.classList.toggle("bot", controllerOf(st, seat) === null);
      const strong = node.querySelector("strong");
      strong.replaceChildren();
      const name = document.createElement("span"), badge = document.createElement("span"), role = document.createElement("span");
      name.className = "player-name"; name.textContent = playerName(Engine.SEATS[seat]);
      badge.className = "seat-badge"; badge.textContent = seatName[Engine.SEATS[seat]];
      role.className = "player-last-bid";
      role.textContent = seat === st.declarer ? "Spelförare" : seat === st.dummy ? "Träkarl" : "";
      if (seat & 1) strong.append(badge, role, name); else strong.append(name, badge, role);
    }
    const before = snapCards();
    if (st.done || pl.ended) {
      revealHands();
      // Budrättningen (facit) visas när given är slut – spelad klart, avslutad i förtid eller godtagen – på samma sätt som efter "Avsluta handen".
      if (!pl.answerShown) { pl.answerShown = true; if (typeof showB4Answer === "function") showB4Answer(); }
    } else {
      ["#east-hand", "#west-hand"].forEach((q) => $(q).classList.remove("mini-hand"));
      // bredden sätts innan händerna ritas, så att radhöjderna mäts i rätt kolumnbredd
      $(".center-board").classList.toggle("wide-sides", visible(st, 1) || visible(st, 3));
      fillFan($("#" + P(0) + "-hand"), st, 0);
      fillFan($("#" + P(2) + "-hand"), st, 2);
      fillSide($("#" + P(1) + "-hand"), st, 1);
      fillSide($("#" + P(3) + "-hand"), st, 3);
      glideCards(before);
    }

    // stickyta
    const cells = { 0: ".tc.n", 1: ".tc.e", 2: ".tc.s", 3: ".tc.w" };
    Object.values(cells).forEach((q) => $("#trick-grid " + q).replaceChildren());
    const winner = st.pending ? Engine.trickWinner(st.trick, st.trump) : -1;
    const total = playsDone(st), prevTotal = pl.animTotal == null ? total : pl.animTotal;
    let flyEl = null;
    st.trick.forEach((c, i) => {
      const el = cardEl(c.suit, c.rank, "div");
      el.classList.add("trick-card");
      el.style.zIndex = String(i + 1);
      if (c.seat === winner) { el.classList.add("winner"); el.style.zIndex = "9"; }
      $("#trick-grid " + TC(c.seat)).append(el);
      if (i === st.trick.length - 1) flyEl = { el, c };
    });
    // kortet glider från handen till bordet (inte när ett tvingat kort redan glidit in). Render körs flera gånger i följd, så glidningen återupptas i varje ny kortbild.
    // iPhone: kortet lyfter från sin riktiga plats i handen, i samma storlek, och glider lugnt ner på bordet
    const phone = document.body.classList.contains("phone"), flyMs = phone ? 460 : 420;
    if (flyEl && total > prevTotal && !pl.flown) {
      const held = phone ? before.get(P(flyEl.c.seat) + "-hand|" + flyEl.el.getAttribute("aria-label")) : null;
      const card = pl.src && pl.src.seat === flyEl.c.seat ? pl.src.rect : held;
      const from = card || (document.querySelector(".dummy." + P(flyEl.c.seat)) || document.body).getBoundingClientRect();
      const to = flyEl.el.getBoundingClientRect();
      const size = card && card.width && to.width ? Math.min(1.5, Math.max(.5, card.width / to.width)) : .85;
      pl.fly = { suit: flyEl.c.suit, rank: flyEl.c.rank, t0: performance.now(), size, dx: from.left + from.width / 2 - (to.left + to.width / 2), dy: from.top + from.height / 2 - (to.top + to.height / 2) };
    }
    if (flyEl && pl.fly && pl.fly.suit === flyEl.c.suit && pl.fly.rank === flyEl.c.rank) {
      const used = performance.now() - pl.fly.t0;
      if (used < flyMs) {
        const cell = flyEl.el.parentElement;
        try {
          const anim = flyEl.el.animate([{ transform: "translate(" + pl.fly.dx + "px," + pl.fly.dy + "px) scale(" + pl.fly.size + ")" }, { transform: "translate(0,0) scale(1)" }], { duration: flyMs, delay: -used, easing: phone ? "cubic-bezier(.4,0,.2,1)" : "cubic-bezier(.2,.8,.2,1)" });
          if (phone) { cell.classList.add("flying"); anim.onfinish = anim.oncancel = () => cell.classList.remove("flying"); } // ovanpå handens kort under färden
        } catch (e) {}
      }
    }
    if (total > prevTotal) { pl.flown = false; pl.src = null; }
    pl.animTotal = total;
    drawLastTrickBtn();
    const declNS = Engine.side(st.declarer) === 0, need = Engine.needed(st);
    $("#play-info").innerHTML = '<span class="pchip"><b>' + contractHtml(st) + "</b> " + seatName[Engine.SEATS[st.declarer]] + "</span>";
    // Lokal sida 0 är de riktiga N/S – utom vid vänt bord (Öst/Väst), där den är Ö/V
    // Sticken mot målet: spelförarsidan "3 av 9", motspelarna "1 av 5 för bet"
    const chip = (label, side, full) => '<span class="pchip">' + label + " <b>" + st.tricks[side] + "</b>" + (full ? ((side === 0) === declNS ? " av " + need : " av " + (14 - need) + " för bet") : "") + "</span>";
    $("#play-score").innerHTML = (s.view & 1) ? chip("N/S", 1, true) + chip("Ö/V", 0, false) : chip("N/S", 0, true) + chip("Ö/V", 1, false);
    const decl = st.tricks[Engine.side(st.declarer)];

    let msg = "";
    const ended = !!pl.ended && !st.done;
    const rb = $("#replay-hand"); if (rb) { rb.textContent = "Spela om"; rb.classList.toggle("hidden", !(st.done || ended)); }
    const endBtn = $("#end-deal"); if (endBtn) endBtn.classList.toggle("hidden", st.done || ended);
    if (st.done) {
      const over = decl - Engine.needed(st);
      msg = (over >= 0 ? "Kontraktet går hem" + (over ? " med " + over + " överstick" : "") : "Kontraktet går " + -over + " bet") + " (" + decl + " stick).";
    } else if (ended) msg = "Given avslutad i förtid.";
    // Ingen text om vems tur det är – den gula ramen visar det.
    $("#play-msg").textContent = st.done || ended ? "" : msg;
    if (st.done) setCenter(headHtml(st.level, st.trump, st.dbl, st.declarer), playedOutcome(decl - Engine.needed(st)));
    else if (ended) {
      setCenter(headHtml(st.level, st.trump, st.dbl, st.declarer), "given avslutad i förtid", pl.bestText == null ? "Räknar …" : pl.bestText);
      // Som efter "Avsluta handen": vad kontraktet ger med bästa spel (dubbeldummy från given som den delades)
      if (!pl.bestAsked) {
        pl.bestAsked = true;
        const id = pl.id;
        window.ddContractTricks(st.level + (st.trump < 0 ? "NT" : SUITCH[st.trump]), Engine.SEATS[st.declarer]).then((tr) => {
          if (!alive(id)) return;
          pl.bestText = tr == null ? "" : "med bästa spel: " + outcome(tr - Engine.needed(st));
          if (pl.ended && !st.done) setCenter(headHtml(st.level, st.trump, st.dbl, st.declarer), "given avslutad i förtid", pl.bestText);
        });
      }
    }
    const pr = $("#play-result");
    if (st.done || ended) {
      pr.innerHTML = "<h2>Kommentar till spelet</h2><p class=\"book\"></p><p class=\"res\"></p>";
      pr.querySelector(".res").textContent = ended ? "Given avslutad innan spelet var klart." : msg;
      const ans = (s.deal && s.deal.answer) || {};
      if (ans.play) pr.querySelector(".book").textContent = withSymbols((pl.facit ? "" : "(Bokens text gäller " + ans.contract + " av " + seatName[ans.declarer] + ".)\n") + ans.play);
      const pc = s.deal && s.deal.meta && s.deal.meta.playComment;
      if (pc && !ans.play) {
        const b = pr.querySelector(".book"); b.replaceChildren(); b.classList.add("pc");
        const add = (tag, cls, txt) => { const e = document.createElement(tag); e.className = cls; e.textContent = txt; b.append(e); };
        if (!pl.facit) add("span", "pc-note", "Kommentaren gäller facits kontrakt, " + withSymbols(ans.contract) + " av " + seatName[ans.declarer] + ".");
        add("span", "cm-title", pc.title); add("span", "cm-text", pc.text);
        if (pc.tip) add("span", "cm-tip", "Tips: " + pc.tip);
      }
      // Resultatet står under händerna och i Viktiga ögonblick – rutan visas bara när det finns en skriven kommentar
      pr.classList.toggle("hidden", !pr.querySelector(".book").textContent);
      showDds(pl);
    }
    else pr.classList.add("hidden");
    drawLead(pl);
    if ((st.done || ended) && !pl.analysed) analysePlay(pl);
  }


  /* ---------- Viktiga ögonblick: var given avgjordes, om du kunde veta det och varför (js/play-analysis.js) ---------- */
  let anWorker = null; // egen worker, så att en pågående analys kan avbrytas när given byts
  let anJob = null;
  function stopAnalysis() { anJob = null; if (anWorker) { anWorker.stop(); anWorker = null; } }
  const suitText = (t) => t.replace(/[♠♥♦♣]/g, (g) => suitHtml("♠♥♦♣".indexOf(g)));
  // "4S" i givtexterna visas som 4♠
  const withSymbols = (t) => t.replace(/\b([1-7])([SHDC])\b/g, (m, n, c) => n + "♠♥♦♣"["SHDC".indexOf(c)]);
  const playedCards = (st) => st.history.map((t) => ({ winner: t.winner, cards: t.cards.map((c) => ({ seat: c.seat, suit: c.suit, rank: c.rank })) }));
  /** Startar analysen, eller ger den som redan räknar på samma kort. claimed = {side, n} om resten godtas. */
  function analysisJob(pl, claimed) {
    const st = pl.st, fc = Engine.finalContract(s.bids);
    if (!fc || !s.deal || !st.history.length) return null;
    const hist = playedCards(st), key = JSON.stringify([hist, claimed]);
    if (anJob && anJob.key === key && anJob.pl === pl) return anJob;
    stopAnalysis();
    anWorker = makeWorker();
    const job = anJob = { key, pl, pct: 0, onPct: null };
    job.done = anWorker.ask({ kind: "analyse", deal: { hands: s.deal.hands }, contract: fc.call, declarer: fc.declarer, history: hist,
      opts: { claimed, bids: s.bids, seed: seedFor(st), controlled: [0, 1, 2, 3].map((seat) => controlled(st, seat)) } },
      (k, n) => { job.pct = Math.round(100 * k / Math.max(1, n)); if (job.onPct) job.onPct(); }).then((d) => d.result);
    job.done.catch(() => {}); // avbruten innan någon väntar på den
    return job;
  }
  async function analysePlay(pl) {
    pl.analysed = true;
    const box = $("#moments-box"), st = pl.st, id = pl.id;
    if (!box || !st.history.length) { stopAnalysis(); return; }
    s.lastPlayed = playedCards(st);
    const deal = s.deal, job = analysisJob(pl, pl.claimed || null); // kan redan vara igång sedan rutan om resten av sticken
    if (!job) return;
    const live = () => s.pl === pl && pl.id === id && s.deal === deal && anJob === job;
    const add = (parent, tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; parent.append(e); return e; };
    box.innerHTML = "<h2>Viktiga ögonblick</h2><p class=\"mm-prog\">Analyserar …</p>";
    box.classList.remove("hidden");
    job.onPct = () => { const e = box.querySelector(".mm-prog"); if (e && live()) e.textContent = "Analyserar spelet … " + job.pct + " %"; };
    if (job.pct) job.onPct();
    let result;
    try { result = await job.done; } // ingen tidsgräns: workern räknar klart, och avbryts om given lämnas
    catch (e) { console.warn("Analysen misslyckades", e && e.message); if (live()) box.classList.add("hidden"); return; }
    if (!live()) return;
    stopAnalysis();
    box.innerHTML = "<h2>Viktiga ögonblick</h2>";
    if (result.summary) add(box, "p", "mm-sum", suitText(result.summary));
    for (const m of result.points) {
      const d = add(box, "div", "mm " + m.kind, "");
      add(d, "div", "mm-k", "Stick " + m.trick + " · " + m.title);
      add(d, "div", "mm-t", seatName[Engine.SEATS[m.seat]] + " spelade " + cardHtml(m.mine) + (m.kind !== "good" ? " – bättre var " + cardHtml(m.best) : ""));
      for (const line of m.text) add(d, "p", "mm-d", suitText(line));
      const b = add(d, "button", "", "Spela om från stick " + m.trick);
      b.type = "button"; b.onclick = () => replayHand(false, m.trick - 1);
    }
  }

  /* ---------- Utspelsrättning: utspelet jämfört med bokens rekommendation ---------- */
  const cardHtml = (c) => suitHtml(c.suit) + rankLabel(c.rank);
  function drawLead(pl) {
    const box = $("#lead-box"), st = pl.st;
    if (!box) return;
    const first = st.history.length ? st.history[0].cards[0] : st.trick[0];
    if (!(st.done || pl.ended) || !first || typeof PlayRules === "undefined") { box.classList.add("hidden"); return; }
    let advice = [];
    try {
      const hand = s.deal.hands[Engine.SEATS[first.seat]];
      const book = pl.facit && s.deal.openingLead ? Engine.parseCard(s.deal.openingLead) : null;
      advice = PlayRules.leadAdvice(Engine.parseHand(hand), st.trump, s.bids, first.seat, book);
      // Försvarsfällor: bara de utspel som slår kontraktet är rätt (datorns vanliga utspel är det inte)
      const fv = s.deal.meta && s.deal.meta.forsvar;
      if (fv) {
        const ks = fv.allKillers.map((n) => Engine.parseCard(n));
        const nat = Engine.parseCard(fv.killer.card);
        advice = [{ suit: nat.suit, rank: nat.rank, why: fv.killer.why + " – straffar kontraktet" }];
        if ((first.suit !== nat.suit || first.rank !== nat.rank) && ks.some((c) => c.suit === first.suit && c.rank === first.rank)) advice.push({ suit: first.suit, rank: first.rank, why: "straffar också kontraktet" });
      }
    } catch (e) { advice = []; }
    if (!advice.length) { box.classList.add("hidden"); return; }
    const grade = PlayRules.leadGrade(first, advice);
    // Rätt: bara grönt kort och varför (ingen "Bästa"-rad). Fel: rött kort, sedan rätt kort och varför.
    const same = (a) => a.suit === first.suit && a.rank === first.rank;
    const hit = advice.find(same);
    const seatLbl = seatName[Engine.SEATS[first.seat]];
    box.classList.remove("ok", "warn", "bad");
    if (grade === "ok") {
      box.innerHTML = '<div class="c-head"><span>Utspel</span><span class="lead-verdict ok">Rätt</span></div>' +
        '<div class="lead-row"><span class="lbl">' + seatLbl + '</span><span class="lead-chip ok">' + cardHtml(first) + '</span><span class="why">' + ((hit || advice[0]).why || "") + "</span></div>";
    } else {
      box.innerHTML = '<div class="c-head"><span>Utspel</span><span class="lead-verdict bad">' + (grade === "warn" ? "Rätt färg, fel kort" : "Fel") + "</span></div>" +
        '<div class="lead-row"><span class="lbl">' + seatLbl + '</span><span class="lead-chip bad">' + cardHtml(first) + "</span></div>" +
        advice.map((a, i) => '<div class="lead-row"><span class="lbl">' + (i ? "eller" : "Rätt kort") + '</span><span class="lead-chip ok">' + cardHtml(a) + '</span><span class="why">' + a.why + "</span></div>").join("");
    }
    box.classList.remove("hidden");
  }

  /* ---------- Dubbeldummy-tabell: alla spelförare och trumffärger, räknas i bakgrunden ---------- */
  // Tabellen visas bara när DDS (WebAssembly) är laddad – med den gamla JS-lösaren tar den flera minuter.
  let ddsWorker = null; // worker för tabellen (stängs när given byts, så att en pågående uträkning avbryts)
  const DEN = ["NT", "S", "H", "D", "C"], DEN_GLYPH = { NT: "NT", S: "♠", H: "♥", D: "♦", C: "♣" };
  function stopDds() {
    if (ddsWorker) { ddsWorker.stop(); ddsWorker = null; }
    const b = $("#dds-box"); if (b) { b.classList.add("hidden"); b.replaceChildren(); }
  }
  async function ddsAsk(msg) {
    if (!ddsWorker) ddsWorker = makeWorker();
    const r = await ddsWorker.ask({ kind: "tricks", hands: msg.hands, trump: msg.trump, leader: msg.turn });
    return r.value;
  }
  function bestContracts(cells) {
    const out = [];
    const ns = IDX[localSeat("N")] & 1; // vid vänt bord är de riktiga N/S de lokala platserna 1 och 3
    for (const [label, seats] of [["N/S", ns ? [1, 3] : [0, 2]], ["Ö/V", ns ? [0, 2] : [1, 3]]]) {
      let found = null;
      for (let lvl = 7; lvl >= 1 && !found; lvl--) {
        for (const d of DEN) {
          const best = seats.map((x) => [x, cells[x + d]]).filter((c) => c[1] !== undefined).sort((a, b) => b[1] - a[1])[0];
          if (best && best[1] >= lvl + 6) { found = lvl + (d === "NT" ? "NT" : glyphHtml(d)) + " (" + seatName[Engine.SEATS[best[0]]] + ", " + best[1] + " stick)"; break; }
        }
      }
      out.push("<div><b>" + label + ":</b> " + (found || "inget kontrakt går hem") + "</div>");
    }
    return out.join("");
  }
  const glyphHtml = (d) => '<span class="' + (d === "H" || d === "D" ? "red" : "") + '">' + DEN_GLYPH[d] + "</span>";
  function drawDds(pl, done, total) {
    const box = $("#dds-box"), played = pl.st;
    let html = "<h2>Bästa möjliga kontrakt</h2><table class=\"dds\"><tr><th></th>" + DEN.map((d) => "<th>" + glyphHtml(d) + "</th>").join("") + "</tr>";
    for (const seat of ["N", "E", "S", "W"].map((r) => IDX[localSeat(r)])) {
      html += "<tr><th>" + seatName[Engine.SEATS[seat]][0] + "</th>";
      for (const d of DEN) {
        const v = pl.dds.cells[seat + d];
        const isPlayed = seat === played.declarer && (played.trump < 0 ? d === "NT" : d === "SHDC"[played.trump]);
        html += "<td" + (isPlayed ? ' class="played"' : v !== undefined && v >= 7 ? ' class="ok"' : "") + ">" + (v === undefined ? "·" : v) + "</td>";
      }
      html += "</tr>";
    }
    html += "</table>";
    html += done >= total ? '<div class="dds-best">' + bestContracts(pl.dds.cells) + "</div>" : '<div class="dds-prog">Räknar … ' + done + " av " + total + "</div>";
    box.innerHTML = html;
    box.classList.remove("hidden");
  }
  // pl: spelet (eller {st:{declarer,trump}} när handen avslutats efter budgivningen); live(): gäller tabellen fortfarande?
  // Är DDS (WebAssembly) laddad? Frågar workern en gång om det inte är känt än.
  async function ddsReady() {
    if (!s.ddsEngine && s.deal) {
      try { await ddsAsk({ hands: Engine.newPlay({ hands: s.deal.hands, contract: "7NT", declarer: "S" }).hands, trump: -1, turn: 0 }); } catch (e) { return false; }
    }
    return s.ddsEngine === "dds";
  }
  // ddtabeller.json hämtas en gång; saknas filen eller givens händer, räknas tabellen som förut
  let ddTables = null;
  // Filen hämtas i bakgrunden redan när appen startar (se sista raden i den här blocken), så den ligger klar när given är slut
  function loadDdTables() {
    if (!ddTables) ddTables = fetch("./ddtabeller.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : {})).catch(() => { ddTables = null; return {}; });
    return ddTables;
  }
  async function preDds(deal) {
    try {
      return typeof DdTabell !== "undefined" ? DdTabell.lookup(await loadDdTables(), deal) : null;
    } catch (e) { return null; }
  }
  // Spelförarens stick med bästa spel ur den förräknade tabellen (null om givens händer saknas där)
  async function preTricks(deal, declarer, trump) {
    const cells = await preDds(deal);
    const v = cells && cells[declarer + DEN[trump + 1]];
    return typeof v === "number" ? v : null;
  }
  setTimeout(loadDdTables, 0);
  // Tabellen visas om den finns förräknad, annars räknas den (kräver DDS)
  async function showDds(pl, live) {
    if (pl.dds || !s.deal) return;
    if ((await preDds(s.deal)) || (await ddsReady())) startDds(pl, live);
  }
  async function startDds(pl, live) {
    if (pl.dds || !s.deal) return;
    pl.dds = { cells: {} };
    const id = pl.id, total = 20;
    if (!live) live = () => alive(id);
    // Förräknad tabell (ddtabeller.json) – finns den för just de här händerna räknas ingenting
    const deal = s.deal, pre = await preDds(deal);
    if (!live() || s.deal !== deal) return;
    if (pre) { pl.dds.cells = pre; drawDds(pl, total, total); return; }
    let done = 0;
    // trumffärgen för det spelade kontraktet först; samma trumffärg i följd så att lösarens minne återanvänds
    const order = DEN.slice().sort((a, b) => (b === (pl.st.trump < 0 ? "NT" : "SHDC"[pl.st.trump])) - (a === (pl.st.trump < 0 ? "NT" : "SHDC"[pl.st.trump])));
    drawDds(pl, 0, total);
    for (const d of order) {
      for (const seat of [0, 1, 2, 3]) {
        if (!live()) return;
        let v;
        try {
          const st = Engine.newPlay({ hands: s.deal.hands, contract: "1" + d, declarer: Engine.SEATS[seat] });
          const ns = await ddsAsk({ id: done, hands: st.hands, trump: st.trump, turn: st.turn });
          v = (seat & 1) === 0 ? ns : 13 - ns;
        } catch (e) { if (live()) console.error("DDS-tabell:", e); return; }
        if (!live()) return;
        pl.dds.cells[seat + d] = v; done++;
        drawDds(pl, done, total);
      }
    }
  }

  /* ---------- Tvingade kort och säkra stick ---------- */
  const AUTO_MS = 450, LIFT_MS = 170; // lyfts, åker sedan in i sticket
  const isAuto = (su, r) => { const a = s.pl && s.pl.autoCard; return !!a && a.suit === su && a.rank === r; };
  const left = (st) => Math.max(...st.hands.map(count));
  const topBit = (m) => 31 - Math.clz32(m);
  const lowBit = (m) => 31 - Math.clz32(m & -m);
  // Snabb regel: alla sidans kort är högst i sin färg, motståndarna har ingen trumf,
  // och leder motståndarna har sidan minst ett kort i varje färg de kan spela ut.
  function ruleAll(st, sd) {
    const mine = [sd, sd + 2], opp = [1 - sd, 3 - sd];
    for (let su = 0; su < 4; su++) {
      const m = st.hands[mine[0]][su] | st.hands[mine[1]][su], o = st.hands[opp[0]][su] | st.hands[opp[1]][su];
      if (m && o && lowBit(m) < topBit(o)) return false;
      if (o && su === st.trump) return false;
    }
    if (Engine.side(st.turn) !== sd) {
      for (let su = 0; su < 4; su++) if (st.hands[st.turn][su] && !(st.hands[mine[0]][su] | st.hands[mine[1]][su])) return false;
    }
    return true;
  }
  // Exakt kontroll mot slutet: sidan vinner varje stick oavsett hur alla fyra spelar.
  function exactAll(st, sd) {
    const h = st.hands.map((x) => x.slice()), trump = st.trump;
    function rec(trick, turn) {
      if (trick.length === 4) {
        if (Engine.side(Engine.trickWinner(trick, trump)) !== sd) return false;
        if (h[0].every((m) => !m)) return true;
        return rec([], Engine.trickWinner(trick, trump));
      }
      const hand = h[turn], led = trick.length ? trick[0].suit : -1, follow = led >= 0 && hand[led] !== 0;
      for (let su = 0; su < 4; su++) {
        if (follow && su !== led) continue;
        for (let r = 0; r < 13; r++) {
          if (!(hand[su] >> r & 1)) continue;
          hand[su] &= ~(1 << r);
          const ok = rec(trick.concat([{ seat: turn, suit: su, rank: r }]), (turn + 1) & 3);
          hand[su] |= 1 << r;
          if (!ok) return false;
        }
      }
      return true;
    }
    return rec([], st.turn);
  }
  // Det lyfta kortet glider in till sin plats i sticket
  function flyIn(seat) {
    if (s.pl) s.pl.flown = true;
    const el = document.querySelector(".auto-pick"), cell = $("#trick-grid " + TC(seat));
    if (!el || !cell) return;
    const a = el.getBoundingClientRect(), b = cell.getBoundingClientRect();
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const cur = getComputedStyle(el).transform, lifted = cur && cur !== "none" ? " " + cur : "";
    el.style.animation = "none"; el.style.transform = lifted.trim() || "none"; el.style.zIndex = "50";
    void el.offsetWidth; // håll kvar lyftet innan glidningen börjar
    el.style.transition = "transform " + (AUTO_MS - LIFT_MS - 30) + "ms ease-in";
    el.style.transform = "translate(" + dx + "px," + dy + "px)" + lifted;
  }
  function findClaim(st) {
    if (st.done || st.pending || st.trick.length || !st.history.length) return null; // tidigast efter första sticket
    const n = left(st);
    if (n < 2) return null;
    const decl = Engine.side(st.declarer);
    for (const sd of [decl, 1 - decl]) if (ruleAll(st, sd) || (n <= 4 && exactAll(st, sd))) return { side: sd, n };
    return null;
  }
  const mySide = (sd) => [sd, sd + 2].some((seat) => controlled(s.pl.st, seat) || ownerIdx(seat) === "me");
  function showClaim(pl) {
    const cl = pl.claim, st = pl.st, box = $("#claim-box");
    const who = mySide(cl.side) ? "Ni tar" : Engine.side(st.declarer) === cl.side ? "Spelföraren tar" : "Försvararna tar";
    $("#claim-text").innerHTML = who + " resten av sticken: <b>" + cl.n + " stick</b>";
    box.classList.remove("hidden");
    analysisJob(pl, { side: cl.side, n: cl.n }); // korten ändras inte om man godtar, så räkna redan nu
  }
  function hideClaim() { const b = $("#claim-box"); if (b) b.classList.add("hidden"); }
  function acceptClaim(fromRemote) {
    const pl = s.pl; if (!pl || !pl.claim || pl.st.done) return;
    const st = pl.st, cl = pl.claim;
    if (s.count >= 2 && fromRemote !== true) Sync.send("claim", { h: st.history.length });
    st.tricks[cl.side] += cl.n;
    st.hands.forEach((h) => h.fill(0));
    st.done = true; st.turn = -1; pl.claim = null; pl.claimed = { side: cl.side, n: cl.n };
    hideClaim(); render();
  }
  function declineClaim(fromRemote) {
    const pl = s.pl; if (!pl || !pl.claim) return;
    if (s.count >= 2 && fromRemote !== true) Sync.send("claimskip", { h: pl.st.history.length });
    pl.noClaim = true; pl.claim = null; stopAnalysis(); // nej en gång: rutan kommer inte tillbaka under given
    hideClaim(); render(); advance();
  }

  /* ---------- Spelflöde ---------- */
  function onPlay(suit, rank) {
    const pl = s.pl;
    if (!pl || pl.running) return;
    const st = pl.st;
    if (pl.ended || st.pending || st.done || !controlled(st, st.turn)) return;
    armed = null;
    try { Engine.playCard(st, { suit, rank }); } catch (e) { return; }
    sendPlay(pl, { suit, rank });
    render();
    advance();
  }
  function waitTrick(pl) {
    return new Promise((resolve) => {
      const t = setTimeout(resolve, 1000);
      pl.skip = () => { clearTimeout(t); resolve(); };
    });
  }
  // Bokens utspel (om det finns och är lagligt) – annars null och lösaren får välja.
  function bookLead(pl, st) {
    if (!pl.facit || st.history.length || st.trick.length || !s.deal || !s.deal.openingLead) return null;
    try {
      const lead = Engine.parseCard(s.deal.openingLead);
      return Engine.legalCards(st, st.turn).some((c) => c.suit === lead.suit && c.rank === lead.rank) ? lead : null;
    } catch (e) { return null; }
  }
  async function advance() {
    const pl = s.pl;
    if (!pl || pl.running) return;
    const id = pl.id, st = pl.st;
    pl.running = true;
    try {
      while (alive(id)) {
        if (pl.ended) { pl.thinking = false; render(); return; }
        if (st.done) { render(); return; }
        if (st.pending) {
          render();
          await waitTrick(pl);
          if (!alive(id)) return;
          Engine.finishTrick(st);
          render();
          continue;
        }
        // Alla återstående stick säkra för ena sidan? Erbjud att godta (tills man har sagt nej).
        if (!st.trick.length && !pl.noClaim && !pl.claim) {
          const cl = findClaim(st);
          if (cl) { pl.claim = cl; pl.thinking = false; render(); showClaim(pl); return; }
        }
        if (pl.claim) return;
        // Kort som en annan enhet redan har (hämtade ikapp) läggs först, oavsett vems tur det är
        if (s.count >= 2 && pl.queue.length) {
          const c = pl.queue.shift();
          try { Engine.playCard(st, c); } catch (e) { console.error("Ogiltigt kort från andra iPaden", e); return; }
          pl.sent++; pl.thinking = false; render();
          await delay(250);
          continue;
        }
        if (controlled(st, st.turn)) {
          // Bara ett tillåtet kort: det spelas automatiskt efter en kort stund
          const lg = Engine.legalCards(st, st.turn);
          if (lg.length === 1) {
            const seat = st.turn, n = st.history.length * 4 + st.trick.length;
            pl.autoCard = lg[0]; pl.thinking = false; render();
            await delay(LIFT_MS);
            if (alive(id) && !document.body.classList.contains("phone")) flyIn(seat); // på iPhone glider kortet som alla andra
            await delay(AUTO_MS - LIFT_MS);
            pl.autoCard = null;
            if (!alive(id) || pl.ended) return;
            if (st.turn === seat && st.history.length * 4 + st.trick.length === n) {
              Engine.playCard(st, lg[0]);
              sendPlay(pl, lg[0]);
              render();
              await delay(250);
            }
            continue;
          }
          pl.thinking = false; render(); return;
        }
        if (waitsForRemote(st, st.turn)) { // kortet kommer från andra iPaden (människa, eller datorn som värden räknar ut)
          const c = pl.queue.shift();
          if (!c) { pl.thinking = !remoteHuman(st, st.turn) && !bookLead(pl, st); render(); return; }
          try { Engine.playCard(st, c); } catch (e) { console.error("Ogiltigt kort från andra iPaden", e); return; }
          pl.sent++; pl.thinking = false; render();
          await delay(250);
          continue;
        }
        let card = bookLead(pl, st); // utspelet är redan bestämt i boken – spela det direkt, utan "Datorn tänker"
        if (!card && !st.history.length && !st.trick.length && typeof PlayRules !== "undefined") {
          // Utspelet väljs med bokens regler, inte med lösaren (den ser alla händer)
          card = PlayRules.openingLead(st.hands[st.turn], st.trump, s.bids, st.turn);
        }
        if (!card) {
          pl.thinking = true; render();
          // Datorn söker under pausen, inte efter den
          const [best] = await Promise.all([bestCards(st), delay(350)]);
          if (!alive(id)) return;
          // Bland korten som lösaren anser lika bra tar datorn det som boken föreskriver (js/play-rules.js)
          card = (typeof PlayRules !== "undefined" && PlayRules.pickCard(best, st)) || choose(best, st);
        }
        if (s.count >= 2 && pl.queue.length) continue; // kortet hann komma från en annan enhet – det gäller
        Engine.playCard(st, card);
        sendPlay(pl, card);
        pl.thinking = false; render();
        await delay(250);
      }
    } finally {
      if (s.pl === pl) { pl.running = false; pl.thinking = false; }
    }
  }

  function startPlay(fromRemote, pre) {
    if (!s.deal || !s.ended) { $("#play-note").textContent = "Välj temat B4 – Exempelgivar för att spela korten."; return; }
    const fc = Engine.finalContract(s.bids);
    if (!fc) { $("#play-note").textContent = "Alla passade, så ingen giv spelas. Tryck på Nästa giv."; return; }
    let st;
    try { st = Engine.newPlay({ hands: s.deal.hands, contract: fc.call, declarer: fc.declarer }); }
    catch (e) { $("#play-note").textContent = "Kan inte starta spelet: " + e.message; return; }
    st.dbl = fc.dbl;
    // Omspel från stick N: de första N-1 sticken spelas om automatiskt som förra gången
    pre = (pre > 0 && s.lastPlayed && s.lastPlayed.length >= pre) ? pre : 0;
    for (let i = 0; i < pre; i++) {
      for (const c of s.lastPlayed[i].cards) Engine.playCard(st, { suit: c.suit, rank: c.rank });
      Engine.finishTrick(st);
    }
    const ans = s.deal.answer || {};
    s.playing = true;
    if (typeof renderBidHistory === "function") renderBidHistory(); // budlapparnas rätt/fel-färger visas bara efter budgivningen
    // Facits utspel används bara om man spelar samma kontrakt som i facit
    if (s.count >= 2 && fromRemote !== true) Sync.send("playstart");
    s.pl = { queue: [], sent: pre * 4, st, id: ((s.pl && s.pl.id) || 0) + 1, running: false, thinking: false, skip: null, facit: fc.call === String(ans.contract).toUpperCase() && fc.declarer === ans.declarer };
    rot = 0; // man ser alltid sin egen hand nederst (Syd)
    { const mb = $("#moments-box"); if (mb) mb.classList.add("hidden"); }
    $(".bid-panel").classList.add("hidden");
    $("#play-wrap").classList.add("hidden");
    $("#trick-area").classList.remove("hidden");
    // Höger sida: bara budhistoriken, med neutral bakgrund
    $("#history-box").classList.remove("ok", "bad");
    ["#history-correct-box", "#explanation-box", "#answer", "#bid-result"].forEach((q) => $(q).classList.add("hidden"));
    renderStats("N", null);
    render();
    advance();
  }
  /* När Nord är spelförare: kort förklaring innan första utspelet (spelet väntar tills man tryckt Spela) */
  function showRotateNote(done) {
    let box = $("#rotate-note");
    if (!box) {
      box = document.createElement("div"); box.id = "rotate-note"; box.className = "rotate-note";
      box.innerHTML = '<div class="rn-card"><h3>Du spelar som Nord</h3><p>Nord är spelförare. Händerna har bytt plats, så att spelförarens hand ligger längst ner och träkarlen (Syd) överst.</p><button type="button" class="rn-ok">Spela</button></div>';
      document.body.append(box);
    }
    box.classList.remove("hidden");
    const id = s.pl && s.pl.id;
    box.querySelector(".rn-ok").onclick = () => { box.classList.add("hidden"); if (s.pl && s.pl.id === id) done(); };
  }
  /* Spela om handen: samma giv och samma kontrakt, spelet börjar om från första utspelet */
  function replayHand(fromRemote, pre) {
    if (!s.deal || !s.ended || !Engine.finalContract(s.bids)) return;
    if (s.count >= 2 && fromRemote !== true) Sync.send("replay", { pre: pre || 0, v: bumpVer() });
    stopPlay();
    startPlay(true, pre || 0);
  }
  function endDeal(fromRemote) {
    const pl = s.pl;
    if (!pl || pl.st.done || pl.ended) return;
    pl.ended = true; pl.thinking = false;
    if (pl.skip) pl.skip();
    if (s.count >= 2 && fromRemote !== true) Sync.send("endplay");
    render();
  }
  function stopPlay() {
    const wasPlaying = !!s.playing;
    s.playing = false;
    const rn = $("#rotate-note"); if (rn) rn.classList.add("hidden");
    if (s.pl) s.pl.id++; // avbryter pågående drag
    s.pl = null;
    stopDds();
    stopAnalysis();
    $("#end-deal").classList.add("hidden");
    const rh = $("#replay-hand"); if (rh) rh.classList.add("hidden");
    $("#play-result").classList.add("hidden");
    $("#lead-box").classList.add("hidden");
    { const mb = $("#moments-box"); if (mb) mb.classList.add("hidden"); }
    $("#trick-area").classList.add("hidden");
    $("#play-info").replaceChildren();
    $("#play-score").replaceChildren();
    $("#play-msg").textContent = "";
    const g = $("#game"); if (g) g.classList.remove("play-mode");
    hideLastTrick(); drawLastTrickBtn(); hideClaim();
    const wasRevealed = !!s.revealed;
    $("#center-result").classList.add("hidden");
    s.revealed = false;
    exitAnalysis();
    $(".center-board").classList.remove("wide-sides", "reveal");
    ["east", "west"].forEach((p) => { $("#" + p + "-hand").replaceChildren(); $("#" + p + "-hand").classList.remove("mini-hand"); const d = document.querySelector(".dummy." + p); d.classList.remove("show-hand"); });
    if (wasPlaying || wasRevealed) ["north", "south"].forEach((p) => $("#" + p + "-hand").replaceChildren());
    rot = 0;
    fan = null; armed = null;
  }

  document.addEventListener("click", (e) => {
    if (s.pl && s.pl.st.pending && s.pl.skip && e.target.closest("#trick-area")) s.pl.skip();
  });
  $("#play").onclick = () => startPlay(false);
  $("#claim-ok").onclick = () => acceptClaim(false);
  $("#claim-no").onclick = () => declineClaim(false);
  $("#end-deal").onclick = () => endDeal(false);
  $("#replay-hand").onclick = () => replayHand(false);
  $("#end-hand").onclick = () => endHand(false);
  if (typeof Sync !== "undefined") {
    Sync.on("endplay", () => endDeal(true));
    Sync.on("replay", (m) => { if (s.count >= 2) { s.ver = (m && m.v) || s.ver; replayHand(true, m && m.pre); } });
    Sync.on("claim", (m) => { const pl = s.pl; if (pl && m.h === pl.st.history.length) { if (!pl.claim) { const cl = findClaim(pl.st); if (cl) pl.claim = cl; } acceptClaim(true); } });
    Sync.on("claimskip", (m) => { const pl = s.pl; if (pl && pl.claim && m.h === pl.st.history.length) declineClaim(true); });
    Sync.on("endhand", () => { if (s.count >= 2) endHand(true); });
    Sync.on("playstart", () => { if (s.count >= 2 && s.deal && s.ended && !s.pl) startPlay(true); });
    Sync.on("play", (m) => {
      const pl = s.pl;
      if (s.count < 2 || !pl) return;
      if (m.n !== pl.sent + pl.queue.length) return; // redan spelat eller dubblett
      pl.queue.push({ suit: m.suit, rank: m.rank });
      advance();
    });
  }
  /* ---------- Förra sticket: håll inne knappen nere till höger på bordet ---------- */
  function drawLastTrickBtn() {
    const b = $("#last-trick-btn"); if (!b) return;
    const st = s.pl && s.pl.st;
    const show = !!(st && st.history.length && !st.done && !s.pl.ended);
    b.classList.toggle("hidden", !show);
    if (!show) hideLastTrick();
    drawLastTrickSide(show);
  }
  /* På iPad ligger senaste sticket alltid kvar i sidopanelen */
  function drawLastTrickSide(show) {
    const box = $("#lt-side"); if (!box) return;
    const st = s.pl && s.pl.st;
    box.classList.toggle("hidden", !show);
    if (!show || !st) return;
    const last = st.history[st.history.length - 1];
    ["n", "e", "s", "w"].forEach((q) => $("#lt-side .tc." + q).replaceChildren());
    last.cards.forEach((c, i) => {
      const el = cardEl(c.suit, c.rank, "div");
      el.classList.add("trick-card");
      el.style.zIndex = String(i + 1);
      if (c.seat === last.winner) { el.classList.add("winner"); el.style.zIndex = "9"; }
      $("#lt-side " + TC(c.seat)).append(el);
    });
    $("#lt-side-head").innerHTML = "Senaste sticket (" + st.history.length + ") · <b>" + seatName[Engine.SEATS[last.winner]] + "</b> tog det";
  }
  function showLastTrick() {
    const st = s.pl && s.pl.st; if (!st || !st.history.length) return;
    const last = st.history[st.history.length - 1];
    const cells = { 0: ".tc.n", 1: ".tc.e", 2: ".tc.s", 3: ".tc.w" };
    Object.values(cells).forEach((q) => $("#last-trick-box " + q).replaceChildren());
    last.cards.forEach((c, i) => {
      const el = cardEl(c.suit, c.rank, "div");
      el.classList.add("trick-card");
      el.style.zIndex = String(i + 1);
      if (c.seat === last.winner) { el.classList.add("winner"); el.style.zIndex = "9"; }
      $("#last-trick-box " + TC(c.seat)).append(el);
    });
    $("#last-trick-head").innerHTML = "Stick " + st.history.length + " · <b>" + seatName[Engine.SEATS[last.winner]] + "</b> tog det";
    $("#last-trick-box").classList.remove("hidden");
    $("#last-trick-btn").classList.add("held");
  }
  function hideLastTrick() {
    const box = $("#last-trick-box"), b = $("#last-trick-btn");
    if (box) box.classList.add("hidden");
    if (b) b.classList.remove("held");
  }
  (function () {
    const b = $("#last-trick-btn"); if (!b) return;
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) {} showLastTrick(); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) => b.addEventListener(ev, hideLastTrick));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
    b.addEventListener("click", (e) => e.preventDefault());
  })();

  window.replay = () => { if (s.pl && !s.pl.ended && !s.pl.st.done) { render(); advance(); } };
  // Dubbeldummy-stick för ett kontrakt (bara med DDS – annars null). Används av jämförelsen med facit.
  window.ddContractTricks = async (call, declarer) => {
    try {
      const m = /^\d(NT|N|[SHDC])$/.exec(call);
      if (m && s.deal) {
        const t = await preTricks(s.deal, Engine.SEATS.indexOf(declarer), m[1][0] === "N" ? -1 : SUITCH.indexOf(m[1]));
        if (t != null) return t;
      }
      if (!(await ddsReady())) return null;
      const st = Engine.newPlay({ hands: s.deal.hands, contract: call, declarer });
      const ns = await ddsAsk({ hands: st.hands, trump: st.trump, turn: st.turn });
      return "NS".includes(declarer) ? ns : 13 - ns;
    } catch (e) { return null; }
  };
  // Hjälp för återanslutning (se index.html): hur många kort som spelats, och skicka om kort som en annan iPad missat
  window.playCount = () => (s.pl ? s.pl.sent + s.pl.queue.length : -1);
  window.sendPlaysFrom = (from, playing) => {
    const pl = s.pl; if (!pl) return;
    if (!playing) Sync.send("playstart");
    const all = pl.st.history.flatMap((x) => x.cards).concat(pl.st.trick);
    for (let n = from; n < all.length; n++) Sync.send("play", { suit: all[n].suit, rank: all[n].rank, n });
  };
  /* Datorn spelar en hel giv på alla fyra platser (Buddie i Utmana), i en egen worker så att bordet inte störs.
     Samma regler som i vanligt spel: ärlig dator och bokens kortspelsregler. */
  window.simulateDeal = async function (deal, bids) {
    const fc = Engine.finalContract(bids), ans = deal.answer || {}, thinker = makeThinker();
    const st = Engine.newPlay({ hands: deal.hands, contract: fc.call, declarer: fc.declarer });
    let lead = null;
    try {
      while (!st.done) {
        if (st.pending) { Engine.finishTrick(st); continue; }
        const legal = Engine.legalCards(st, st.turn);
        let card = legal.length === 1 ? legal[0] : null;
        const first = !st.history.length && !st.trick.length;
        if (!card && first && deal.openingLead && fc.call === String(ans.contract).toUpperCase() && fc.declarer === ans.declarer) {
          const l = Engine.parseCard(deal.openingLead);
          card = legal.find((c) => c.suit === l.suit && c.rank === l.rank) || null;
        }
        if (!card && first && typeof PlayRules !== "undefined") card = PlayRules.openingLead(st.hands[st.turn], st.trump, bids, st.turn);
        if (!card) {
          let h = 2166136261;
          for (const ch of String(deal.id || "") + ":" + st.history.length + ":" + st.trick.length + ":" + st.turn) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
          const r = await thinker.single(snapshot(st), h >>> 0, bids);
          card = (typeof PlayRules !== "undefined" && PlayRules.pickCard(r.cards, st)) || choose(r.cards, st);
        }
        if (first) lead = Engine.SUITS[card.suit] + Engine.RANKS[card.rank];
        Engine.playCard(st, card);
      }
    } finally { thinker.stop(); }
    return { call: fc.call, dbl: fc.dbl || "", decl: fc.declarer, tricks: st.tricks[Engine.side(st.declarer)], lead, play: Challenge.packPlay(st.history) };
  };
  window.startPlay = startPlay;
  window.stopPlay = stopPlay;
  window.revealHands = revealHands;
})();
