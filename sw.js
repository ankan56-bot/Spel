/* Visar notiser. Ingen cachning – appen hämtas som vanligt. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data.json(); } catch (x) {} // utan text: visa en allmän notis
  e.waitUntil(self.registration.showNotification("Jonas Bridge", {
    body: m.body || "Du har en ny inbjudan eller utmaning.", icon: "./assets/icon-192.png", tag: m.tag || "spel", data: { view: m.view || "" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const view = (e.notification.data || {}).view || "";
  // iOS tappar ofta adressen och meddelandet, så vart man ska sparas också där appen kan läsa det
  const save = view ? caches.open("spel-notis").then((c) => c.put("./visa", new Response(JSON.stringify({ view, t: Date.now() })))) : Promise.resolve();
  e.waitUntil(save.catch(() => {}).then(() => self.clients.matchAll({ type: "window", includeUncontrolled: true })).then((list) => {
    const open = list.find((c) => c.url.startsWith(self.registration.scope));
    if (!open) return self.clients.openWindow(view ? "./?visa=" + view : "./");
    open.postMessage({ view });
    return open.focus();
  }));
});
