/* iPhone (stående, smal skärm): knapparna bakom ‹ och ⋯, budhistoriken mitt på bordet och handen i en rad.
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

  /* Lika mycket överlapp mellan alla kort, så att hela handen får plats på en rad. */
  function fit(hand) {
    const cards = hand.querySelectorAll(".card");
    if (cards.length < 2 || !hand.clientWidth) return;
    const w = cards[0].offsetWidth, step = Math.min(w + 3, (hand.clientWidth - 10 - w) / (cards.length - 1));
    hand.style.setProperty("--ph-ov", step - w + "px");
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
    if (!narrow.matches) return close();
    hands.forEach(fit);
  }
  let queued = false;
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); } };
  const watch = new MutationObserver(later);
  hands.forEach((h) => watch.observe(h, { childList: true, subtree: true }));
  watch.observe(game, { attributes: true, attributeFilter: ["class"] });
  narrow.addEventListener("change", update);
  addEventListener("resize", later);
  update();
})();
