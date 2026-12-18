/* Håller appen uppdaterad utan att spelaren behöver göra något. Publiceringen stämplar ett nytt versionsnummer
   längst ned i index.html; här jämförs den egna med den publicerade. Appen laddar om sig själv så fort man är på
   startsidan (och inte vid ett bord), så att ingen giv avbryts. */
(function (root) {
  const tag = () => document.getElementById("build");
  const mine = () => (tag() ? tag().textContent.trim() : "");
  const el = (id) => document.getElementById(id);
  let latest = "", checking = false, lastCheck = 0;

  // Lugnt = ingen giv kan avbrytas. Vid bordet före given räknas bara om spelarna har olika versioner.
  function calm() {
    const on = (id) => el(id) && !el(id).classList.contains("hidden");
    const table = typeof Sync !== "undefined" && Sync.isOpen();
    const stuck = table && (on("players") || on("themes")) && typeof otherVersion === "function" && otherVersion();
    if (!stuck && (table || !on("home"))) return false;
    const a = document.activeElement;
    return !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); // inte mitt i att man skriver
  }
  function reload() {
    const u = new URL(location.href);
    u.searchParams.delete("bjud");
    u.searchParams.set("uppdatering", latest.replace(/^v/, "")); // ny adress, så att den sparade sidan inte används
    if (typeof s !== "undefined" && s.invite) u.searchParams.set("bjud", "1"); // tillbaka till Spela tillsammans (inga namn i adressen)
    try { sessionStorage.setItem("spel-uppdaterad", latest + "|" + Date.now()); } catch (e) {}
    location.replace(u.toString());
  }
  // högst ett försök var tionde minut per version, så att en trög server inte ger en omladdning om och om igen
  function tried() {
    try { const [v, at] = (sessionStorage.getItem("spel-uppdaterad") || "").split("|"); return v === latest && Date.now() - at < 600000; } catch (e) { return true; }
  }
  function apply() { if (latest && calm() && !tried()) reload(); }
  async function check(force) {
    if (checking || (!force && Date.now() - lastCheck < 15000)) return apply(); // fråga servern högst var 15:e sekund (vid byte av sida) och annars var 15:e minut
    checking = true; lastCheck = Date.now();
    try {
      const r = await fetch("./index.html?nc=" + Date.now(), { cache: "no-store" });
      const m = r.ok && (await r.text()).match(/id="build">(v[^<]+)</);
      if (m && m[1].trim() !== mine()) latest = m[1].trim();
    } catch (e) {} // utan nät: försök igen senare
    checking = false;
    apply();
  }
  root.Update = { version: mine, check };
  // efter en omladdning: säg varför det blinkade till
  function done() {
    try {
      if ((sessionStorage.getItem("spel-uppdaterad") || "").split("|")[0] !== mine()) return;
      sessionStorage.removeItem("spel-uppdaterad");
    } catch (e) { return; }
    const t = document.createElement("div"); t.id = "update-done"; t.setAttribute("role", "status"); t.textContent = "Appen har uppdaterats";
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 4000);
  }
  addEventListener("load", () => { done(); check(true); });
  setInterval(() => { if (document.visibilityState === "visible" && calm()) check(); }, 15 * 60000); // på startsidan: var 15:e minut: titta efter ny version med jämna mellanrum
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
})(window);
