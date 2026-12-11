/* Service worker för Jonas Bridge – bara för push-notiser (t.ex. "Anna är klar med utmaningen").
   Ingen cachning: appen hämtas alltid färskt, så nya versioner syns direkt.
   Push-innehåll: { title, body, data:{ challenge } } eller FCM-format { notification:{title,body}, data:{challenge} }. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  const n = d.notification || d, data = d.data || {};
  e.waitUntil(self.registration.showNotification(n.title || "Jonas Bridge", {
    body: n.body || "", icon: "assets/icon-192.png", badge: "assets/icon-192.png", tag: data.challenge || "spel", data,
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.challenge;
  const url = new URL("./" + (id ? "?utmaning=" + encodeURIComponent(id) : ""), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
    for (const w of ws) if ("focus" in w) { w.postMessage({ t: "open-challenge", id }); return w.focus(); }
    return self.clients.openWindow(url);
  }));
});
