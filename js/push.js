/* Notiser: varje enhet anmäler sig i push/{uid} = { devices: [adress] }.
   Den som bjuder in eller utmanar ber vår Cloudflare-worker (push/worker.js) att pinga mottagarens enheter. */
(function () {
  "use strict";
  const SERVER = "https://spel-push.ankan56.workers.dev";
  const MAX = 8; // enheter per spelare (samma gräns i firestore.rules)
  const btn = document.querySelector("#push-test"), note = document.querySelector("#push-note");
  const say = (t) => { note.textContent = t; };
  const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const same = (buf, b) => !!buf && buf.byteLength === b.length && new Uint8Array(buf).every((x, i) => x === b[i]);
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = () => navigator.standalone === true || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
  const supported = () => "serviceWorker" in navigator && !!window.PushManager && !!window.Notification;
  const ref = (c, uid) => c.fs.doc(c.db, "push", uid);
  const devices = async (c, uid) => { const d = await c.fs.getDoc(ref(c, uid)); return d.exists() ? d.data().devices || [] : []; };
  let registered = "", busy = false;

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
  async function save(endpoint) {
    const c = Online.ctx();
    const list = (await devices(c, c.uid)).filter((x) => x !== endpoint).concat(endpoint).slice(-MAX);
    await c.fs.setDoc(ref(c, c.uid), { devices: list });
    registered = c.uid;
  }
  const send = (endpoint) => fetch(SERVER + "/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint }) });

  function label() {
    btn.textContent = supported() && Notification.permission === "granted" ? "🔔 Notiser på – testa" : "🔔 Slå på notiser";
  }
  btn.addEventListener("click", async () => {
    if (ios && !installed()) return say("Lägg först appen på hemskärmen (Dela → Lägg till på hemskärmen) och öppna den därifrån.");
    if (!supported()) return say("Den här webbläsaren klarar inte notiser.");
    if (busy) return;
    busy = true; say("Ett ögonblick …");
    try {
      // måste frågas direkt vid trycket, före allt annat som tar tid
      if ((await Notification.requestPermission()) !== "granted") return say("Notiser är inte tillåtna. Slå på dem för appen i Inställningar → Notiser.");
      const sub = await subscribe();
      await save(sub.endpoint);
      const res = await send(sub.endpoint);
      if (!res.ok) throw new Error("servern svarar " + res.status);
      say("Notiser är på för den här enheten. En testnotis är skickad.");
    } catch (e) {
      console.warn("push", e);
      say(e.code === "permission-denied" ? "Notiser är inte påslagna ännu (databasreglerna behöver uppdateras)." : "Det gick inte: " + (e.message || e));
    } finally { busy = false; label(); }
  });

  window.Push = {
    /* Pingar alla enheter hos de här spelarna. Får aldrig stoppa det man höll på med. */
    async notify(uids) {
      try {
        const c = Online.ctx();
        const lists = await Promise.all(uids.map((u) => devices(c, u).catch(() => [])));
        await Promise.all(lists.flat().map((e) => send(e).catch(() => {})));
      } catch (e) { console.warn("push", e); }
    },
    /* Vid utloggning: enheten ska inte längre få den spelarens notiser. */
    async forget() {
      const c = Online.ctx();
      if (!supported() || !c.loggedIn) return;
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && (await reg.pushManager.getSubscription());
      if (sub) await c.fs.setDoc(ref(c, c.uid), { devices: (await devices(c, c.uid)).filter((x) => x !== sub.endpoint) });
      registered = "";
    },
  };

  /* Redan tillåtet: anmäl enheten igen i tysthet (adressen kan bytas av webbläsaren). */
  Online.subscribe(() => {
    label();
    const c = Online.ctx();
    if (!c.loggedIn || !c.db || registered === c.uid || !supported() || Notification.permission !== "granted") return;
    registered = c.uid;
    subscribe().then((sub) => save(sub.endpoint)).catch((e) => { registered = ""; console.warn("push", e); });
  });
})();
