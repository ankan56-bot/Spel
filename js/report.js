/* Rapportera en giv: given, buden och spelade kort skickas till vår worker (push/worker.js), som sparar dem
   som ett ärende i GitHub. Inga namn eller konton följer med. Repot är öppet, så rapporten går att läsa av alla. */
(function () {
  "use strict";
  const SERVER = "https://spel-push.ankan56.workers.dev";
  const btn = document.querySelector("#report-deal");
  if (!btn) return;
  const holding = (x) => (Array.isArray(x) ? x.join("") : String(x || ""));
  const hand = (h) => (typeof h === "string" ? h : ["S", "H", "D", "C"].map((x) => holding(h[x])).join("."));
  const trick = (cards) => cards.map((c) => Engine.SEATS[c.seat] + ":" + Engine.cardName(c)).join(" ");

  function collect() {
    const d = s.deal, st = s.pl && s.pl.st;
    const hands = {};
    for (const [seat, h] of Object.entries(d.hands || {})) hands[seat] = hand(h);
    const tricks = st ? st.history.map((t) => trick(t.cards)) : [];
    if (st && st.trick.length) tricks.push(trick(st.trick));
    return {
      giv: String(dealNo(d)),
      version: (document.querySelector("#build") || {}).textContent || "",
      givare: d.dealer, zon: d.realVul || d.vulnerability, forsvar: !!d.defense,
      hander: hands,
      bud: (s.bids || []).map((b) => b.seat + ":" + b.call),
      stick: tricks,
      enhet: document.body.classList.contains("phone") ? "iphone" : "ipad/dator",
    };
  }

  let box = null, data = null;
  function build() {
    box = document.createElement("div");
    box.className = "rotate-note report-note hidden";
    box.innerHTML = '<div class="rn-card" role="dialog" aria-labelledby="rep-title"><h3 id="rep-title"></h3>'
      + '<p>Vad verkar fel? (valfritt)</p><textarea id="rep-text" rows="3" maxlength="500"></textarea>'
      + '<p class="rep-note">Rapporten sparas öppet. Skriv inga namn.</p><p id="rep-status" aria-live="polite"></p>'
      + '<div class="rep-actions"><button type="button" class="rep-cancel">Avbryt</button><button type="button" class="rn-ok">Skicka</button></div></div>';
    document.body.append(box);
    box.querySelector(".rep-cancel").onclick = () => box.classList.add("hidden");
    box.querySelector(".rn-ok").onclick = send;
  }
  const status = (t) => { box.querySelector("#rep-status").textContent = t; };

  async function send() {
    const ok = box.querySelector(".rn-ok"), mine = data;
    ok.disabled = true; status("Skickar…");
    try {
      const res = await fetch(SERVER + "/rapport", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...mine, kommentar: box.querySelector("#rep-text").value.trim() }) });
      const answer = (await res.text()).trim();
      // En äldre worker svarar 200 med en hälsning på alla adresser, så bara "tack" räknas
      if (!res.ok || answer !== "tack") throw new Error(res.status + " " + answer.slice(0, 40));
      status("Tack! Giv " + mine.giv + " är rapporterad.");
      setTimeout(() => { if (data === mine) box.classList.add("hidden"); }, 1500);
    } catch (e) {
      console.warn("rapport", e);
      status("Det gick inte att skicka. Säg givnumret " + mine.giv + " till Claude i stället.");
      ok.disabled = false;
    }
  }

  btn.onclick = () => {
    if (!s.deal) return;
    if (!box) build();
    data = collect(); // läget när man tryckte, även om spelet fortsätter bakom rutan
    box.querySelector("#rep-title").textContent = "Rapportera giv " + data.giv;
    box.querySelector("#rep-text").value = "";
    box.querySelector(".rn-ok").disabled = false;
    status("");
    box.classList.remove("hidden");
    const bar = document.querySelector(".game-toolbar"); if (bar) bar.classList.remove("menu-open");
  };
})();
