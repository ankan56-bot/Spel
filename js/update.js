/* Håller appen uppdaterad utan att spelaren behöver göra något. Publiceringen stämplar ett nytt versionsnummer
   längst ned i index.html; här jämförs den egna med den publicerade. Är man på en lugn sida (startsidan,
   Utmana eller Tävling, inte vid ett bord) laddas appen om direkt, annars visas en rad med knappen Uppdatera. */
(function (root) {
  const tag = () => document.getElementById("build");
  const mine = () => (tag() ? tag().textContent.trim() : "");
  const el = (id) => document.getElementById(id);
  let latest = "", checking = false, lastCheck = 0;

  function calm() {
    if (typeof Sync !== "undefined" && Sync.isOpen()) return false; // vid ett bord
    if (!["home", "utmana", "tavling"].some((id) => el(id) && !el(id).classList.contains("hidden"))) return false;
    const a = document.activeElement;
    return !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); // inte mitt i att man skriver
  }
  function reload() {
    const u = new URL(location.href);
    u.searchParams.delete("bjud");
    u.searchParams.set("uppdatering", latest.replace(/^v/, "")); // ny adress, så att den sparade sidan inte används
    if (typeof s !== "undefined" && s.invite) u.searchParams.set("bjud", s.invite); // tillbaka till samma bord
    try { sessionStorage.setItem("spel-uppdaterad", latest); } catch (e) {}
    location.replace(u.toString());
  }
  // automatiskt bara en gång per version, så att en trög server inte ger en omladdning om och om igen
  function tried() { try { return sessionStorage.getItem("spel-uppdaterad") === latest; } catch (e) { return true; } }
  function apply() {
    if (!latest) return;
    if (calm() && !tried()) return reload();
    let bar = el("update-bar");
    if (!bar) {
      bar = document.createElement("div"); bar.id = "update-bar";
      bar.innerHTML = '<span>Det finns en ny version.</span><button type="button">Uppdatera</button>';
      bar.querySelector("button").onclick = reload;
      document.body.appendChild(bar);
    }
  }
  async function check(force) {
    if (checking || (!force && Date.now() - lastCheck < 60000)) return apply();
    checking = true; lastCheck = Date.now();
    try {
      const r = await fetch("./index.html?nc=" + Date.now(), { cache: "no-store" });
      const m = r.ok && (await r.text()).match(/id="build">(v[^<]+)</);
      if (m && m[1].trim() !== mine()) latest = m[1].trim();
    } catch (e) {} // utan nät: försök igen senare
    checking = false;
    apply();
  }
  root.Update = { version: mine, check, apply };
  addEventListener("load", () => check(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  setInterval(() => { if (document.visibilityState === "visible") check(); }, 5 * 60000);
})(window);
