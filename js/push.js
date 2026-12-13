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
  async function save(sub) {
    const c = Online.ctx();
    const list = (await devices(c, c.uid)).filter((x) => unpack(x).e !== sub.endpoint).concat(pack(sub)).slice(-MAX);
    await c.fs.setDoc(ref(c, c.uid), { devices: list });
    registered = c.uid;
  }
  /* En enhet sparas som text: {e: adress, p: öppen nyckel, a: hemlighet för just den enheten} */
  const pack = (sub) => { const k = sub.toJSON().keys || {}; return JSON.stringify({ e: sub.endpoint, p: k.p256dh, a: k.auth }); };
  const unpack = (t) => { try { return t[0] === "{" ? JSON.parse(t) : { e: t }; } catch (e) { return { e: "" }; } };
  const send = (device, type, name) => fetch(SERVER + "/send", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: device.e, p256dh: device.p, auth: device.a, type, name }) });

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch((e) => console.warn("sw", e));
  /* Siffran på ikonen följer de notiser som ligger kvar. */
  async function badge() {
    try {
      if (!navigator.setAppBadge || !supported()) return;
      const reg = await navigator.serviceWorker.getRegistration();
      const n = reg && reg.getNotifications ? (await reg.getNotifications()).length : 0;
      await (n ? navigator.setAppBadge(n) : navigator.clearAppBadge());
    } catch (e) { console.warn("push", e); }
  }
  /* Ta bort notiser som redan är sedda, när man öppnar rätt sida. */
  async function clear(view) {
    try {
      const reg = supported() && (await navigator.serviceWorker.getRegistration());
      if (reg && reg.getNotifications) (await reg.getNotifications()).filter((n) => String(n.tag).startsWith(view + ":")).forEach((n) => n.close());
      await badge();
    } catch (e) { console.warn("push", e); }
  }
  /* Tryck på en notis: öppna rätt sida, men bara från startsidan så att inget pågående spel avbryts. */
  let wanted = new URLSearchParams(location.search).get("visa") || "";
  function go() {
    const c = Online.ctx(), home = !document.querySelector("#home").classList.contains("hidden") || !document.querySelector("#utmana").classList.contains("hidden");
    if (!wanted || !c.loggedIn) return;
    const to = wanted === "utmana" ? "#go-utmana" : "#go-room";
    wanted = "";
    if (home) document.querySelector(to).click();
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.view) { wanted = e.data.view; forgetTap(); go(); } });
  async function forgetTap() { try { await (await caches.open("spel-notis")).delete("./visa"); } catch (e) {} }
  async function readTap() {
    try {
      const c = await caches.open("spel-notis"), r = await c.match("./visa");
      if (!r) return;
      const m = await r.json(); await c.delete("./visa");
      if (Date.now() - m.t < 60000) { wanted = m.view; go(); }
    } catch (e) {}
  }
  // trycket kan registreras strax efter att appen kommit fram, därför några försök
  const lookForTap = () => { if (document.hidden) return; badge(); if (window.caches) [0, 800, 2500].forEach((ms) => setTimeout(readTap, ms)); };
  document.addEventListener("visibilitychange", lookForTap);
  addEventListener("pageshow", lookForTap);
  addEventListener("focus", lookForTap);
  lookForTap();
  document.querySelector("#go-utmana").addEventListener("click", () => clear("utmana"));
  document.querySelector("#go-room").addEventListener("click", () => clear("spela"));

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
      await save(sub);
      const res = await send(unpack(pack(sub)), "test");
      if (!res.ok) throw new Error("servern svarar " + res.status);
      say("Notiser är på för den här enheten. En testnotis är skickad.");
    } catch (e) {
      console.warn("push", e);
      say(e.code === "permission-denied" ? "Notiser är inte påslagna ännu (databasreglerna behöver uppdateras)." : "Det gick inte: " + (e.message || e));
    } finally { busy = false; label(); }
  });

  window.Push = {
    /* Pingar alla enheter hos de här spelarna: "invite", "challenge", "turn" eller "result". Får aldrig stoppa det man höll på med. */
    async notify(uids, type) {
      try {
        const c = Online.ctx();
        const lists = await Promise.all(uids.map((u) => devices(c, u).catch(() => [])));
        await Promise.all(lists.flat().map((t) => send(unpack(t), type, c.me && c.me.name).catch(() => {})));
      } catch (e) { console.warn("push", e); }
    },
    /* Vid utloggning: enheten ska inte längre få den spelarens notiser. */
    async forget() {
      const c = Online.ctx();
      if (!supported() || !c.loggedIn) return;
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && (await reg.pushManager.getSubscription());
      if (sub) await c.fs.setDoc(ref(c, c.uid), { devices: (await devices(c, c.uid)).filter((x) => unpack(x).e !== sub.endpoint) });
      registered = "";
      if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
    },
  };

  /* Redan tillåtet: anmäl enheten igen i tysthet (adressen kan bytas av webbläsaren). */
  Online.subscribe(() => {
    label(); setTimeout(go, 0);
    const c = Online.ctx();
    if (!c.loggedIn || !c.db || registered === c.uid || !supported() || Notification.permission !== "granted") return;
    registered = c.uid;
    subscribe().then(save).catch((e) => { registered = ""; console.warn("push", e); });
  });
})();
