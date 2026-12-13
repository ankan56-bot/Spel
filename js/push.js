/* Notiser: enheten anmäler sig hos webbläsaren, och vår Cloudflare-worker (push/worker.js) skickar. */
(function () {
  "use strict";
  const SERVER = "https://spel-push.ankan56.workers.dev";
  const btn = document.querySelector("#push-test"), note = document.querySelector("#push-note");
  const say = (t) => { note.textContent = t; };
  const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const same = (buf, b) => !!buf && buf.byteLength === b.length && new Uint8Array(buf).every((x, i) => x === b[i]);
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = () => navigator.standalone === true || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;

  async function subscribe() {
    const res = await fetch(SERVER + "/key", { cache: "no-store" });
    if (!res.ok) throw new Error("servern svarar " + res.status);
    const key = bytes((await res.text()).trim());
    await navigator.serviceWorker.register("./sw.js");
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub && !same(sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }
    return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }

  btn.addEventListener("click", async () => {
    if (ios && !installed()) return say("Lägg först appen på hemskärmen (Dela → Lägg till på hemskärmen) och öppna den därifrån.");
    if (!("serviceWorker" in navigator) || !window.PushManager || !window.Notification) return say("Den här webbläsaren klarar inte notiser.");
    btn.disabled = true; say("Skickar …");
    try {
      // måste frågas direkt vid trycket, före allt annat som tar tid
      if ((await Notification.requestPermission()) !== "granted") return say("Notiser är inte tillåtna. Slå på dem för appen i Inställningar → Notiser.");
      const sub = await subscribe();
      const res = await fetch(SERVER + "/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      if (!res.ok) throw new Error("servern svarar " + res.status + " " + (await res.text()));
      say("Skickad! Notisen bör dyka upp inom några sekunder.");
    } catch (e) { console.warn("push", e); say("Det gick inte: " + (e.message || e)); }
    finally { btn.disabled = false; }
  });
})();
