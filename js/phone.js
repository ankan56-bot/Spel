/* iPhone (stående, smal skärm): knapparna bakom ‹ och ⋯, budhistoriken mitt på bordet och handen på två rader.
   iPad och liggande skärm påverkas inte. Utseendet ligger i css/phone.css. */
(function () {
  "use strict";
  const $ = (q) => document.querySelector(q);
  const narrow = matchMedia("(max-width:600px) and (orientation:portrait)");
  const game = $("#game"), bar = $(".game-toolbar"), box = $("#history-box"), stack = $(".center-stack"), side = $("aside.side");
  const hands = ["#north-hand", "#south-hand"].map($);
  const make = (id, text, label) => { const b = document.createElement("button"); b.type = "button"; b.id = id; b.textContent = text; b.setAttribute("aria-label", label); return b; };
  const back = make("ph-back", "‹", "Tillbaka"), more = make("ph-more", "⋯", "Meny"), bids = make("ph-bids", "Visa budgivningen", "Visa budgivningen");
  bar.prepend(back); bar.append(more, bids);

  const close = () => bar.classList.remove("menu-open");
  more.onclick = () => bar.classList.toggle("menu-open");
  back.onclick = () => { close(); (document.body.classList.contains("challenge") ? $("#ch-pause") : $("#change-room")).click(); };
  bids.onclick = () => { close(); game.classList.toggle("ph-showbids"); update(); };
  bar.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && b !== more) close(); });
  document.addEventListener("click", (e) => { if (!bar.contains(e.target)) close(); });

  /* Handen på två rader: spader till vänster och hjärter från mitten, under dem ruter och klöver.
     Är en färg för lång för sin halva flyttas mitten, så länge grannfärgen får plats. */
  const ROWS = [["♠", "♥"], ["♦", "♣"]], STEP = 22, GAP = 5;
  function fit(hand) {
    const groups = [...hand.querySelectorAll(".sgroup")];
    if (!groups.length || !hand.clientWidth) return clearFit(hand);
    const w = groups[0].querySelector(".card").offsetWidth, h = w * 1.4, W = hand.clientWidth;
    const now = [...hand.querySelectorAll(".card")].map((c) => c.getAttribute("aria-label"));
    let base = hand._base;
    if (!base || base.W !== W || base.w !== w || !now.every((c) => base.cards.has(c))) base = hand._base = { W, w, cards: new Set(now) };
    const length = (su) => [...base.cards].filter((c) => c.endsWith(su)).length;
    ROWS.forEach((pair, row) => {
      const g = pair.map((su) => groups.find((x) => x.querySelector(".card").getAttribute("aria-label").endsWith(su)));
      const full = pair.map(length), need = full.map((n) => (n ? w + (n - 1) * STEP : 0));
      const split = !need[1] ? W : Math.max(W / 2, need[0]) + need[1] <= W ? Math.max(W / 2, need[0]) : need[0] + need[1] <= W ? W - need[1] : (W * need[0]) / (need[0] + need[1]);
      g.forEach((x, i) => {
        if (!x) return;
        const room = (i ? W - split : split) - GAP, n = full[i];
        x.style.left = (i ? split : 0) + "px";
        x.style.top = 8 + row * (h + 8) + "px";
        x.style.setProperty("--ph-ov", (n > 1 ? Math.min(w * 0.62, (room - w) / (n - 1)) : 0) - w + "px");
      });
    });
    hand.style.height = 2 * h + 22 + "px";
  }
  /* Spelkoden anropar direkt efter att handen ritats om, innan korten börjar glida. */
  window.PhoneFit = (hand) => { if (narrow.matches && hands.includes(hand)) fit(hand); };
  function clearFit(hand) {
    hand.style.height = "";
    hand.querySelectorAll(".sgroup").forEach((x) => { x.style.left = x.style.top = ""; x.style.removeProperty("--ph-ov"); });
  }
  /* Budhistoriken ligger mitt på bordet medan man bjuder och spelar, annars på sin vanliga plats. */
  function place() {
    const onTable = narrow.matches && !game.classList.contains("analysis");
    if (onTable && box.parentNode !== stack) stack.insertBefore(box, stack.querySelector(".bid-panel"));
    else if (!onTable && box.parentNode !== side) side.prepend(box);
  }
  function update() {
    document.body.classList.toggle("phone", narrow.matches);
    place();
    bids.textContent = game.classList.contains("ph-showbids") ? "Dölj budgivningen" : "Visa budgivningen";
    bids.classList.toggle("hidden", !game.classList.contains("play-mode"));
    if (!narrow.matches) { hands.forEach(clearFit); return close(); }
    hands.forEach(fit);
  }
  let queued = false;
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); } };
  // körs före nästa bildruta, så korten syns aldrig på fel plats
  const moved = new MutationObserver(() => { if (narrow.matches) hands.forEach(fit); });
  hands.forEach((h) => moved.observe(h, { childList: true, subtree: true }));
  const watch = new MutationObserver(later);
  watch.observe(game, { attributes: true, attributeFilter: ["class"] });
  narrow.addEventListener("change", update);
  addEventListener("resize", later);
  update();
})();
