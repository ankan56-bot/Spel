/* Synk mellan två enheter i samma rum (t.ex. två iPads).
   Ingen egen server: PeerJS (WebRTC) använder rumskoden som nyckel. Efter anslutningen går trafiken direkt mellan enheterna.
   Med ?sync=local används BroadcastChannel i stället – för tester och för två flikar på samma enhet. */
const Sync = (function () {
  const id = Math.random().toString(36).slice(2, 10);
  const PEERJS = "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js";
  let transport = null, handlers = {}, statusFn = () => {}, counter = 0, peerId = null, connected = false;
  const seen = new Set();

  function dispatch(msg) {
    if (!msg || typeof msg !== "object" || msg.from === id) return;
    if (msg.mid) { if (seen.has(msg.mid)) return; seen.add(msg.mid); }
    if (msg.t === "hello") peerId = msg.from;
    const fn = handlers[msg.t];
    if (fn) { try { fn(msg); } catch (e) { console.error("Synk:", msg.t, e); } }
  }
  const setStatus = (st) => { connected = st === "ansluten"; statusFn(st); };

  function broadcastTransport(room) {
    const ch = new BroadcastChannel("spel-bridge-" + room);
    ch.onmessage = (e) => dispatch(e.data);
    setTimeout(() => setStatus("ansluten"), 0);
    return { send: (m) => ch.postMessage(m), close: () => ch.close() };
  }

  function loadPeerJs() {
    return new Promise((resolve, reject) => {
      if (window.Peer) return resolve();
      const sc = document.createElement("script");
      sc.src = PEERJS; sc.onload = () => resolve(); sc.onerror = () => reject(new Error("Kunde inte ladda PeerJS"));
      document.head.append(sc);
    });
  }
  function peerTransport(room) {
    const base = "spel-bridge-" + room.toLowerCase();
    let conn = null, peer = null, closed = false, retry = null;
    const t = { send: (m) => { if (conn && conn.open) conn.send(m); }, close: () => { closed = true; clearTimeout(retry); try { peer && peer.destroy(); } catch (e) {} } };
    function attach(c) {
      conn = c;
      c.on("open", () => setStatus("ansluten"));
      c.on("data", dispatch);
      c.on("close", () => { if (!closed) { setStatus("bruten"); } });
      c.on("error", () => setStatus("bruten"));
    }
    function start() {
      if (closed) return;
      setStatus("ansluter");
      peer = new Peer(base + "-1");
      peer.on("open", () => peer.on("connection", attach)); // första enheten väntar på den andra
      peer.on("error", (e) => {
        if (e.type === "unavailable-id") { // någon annan är redan -1: bli -2 och anslut
          try { peer.destroy(); } catch (x) {}
          peer = new Peer(base + "-2");
          peer.on("open", () => attach(peer.connect(base + "-1", { reliable: true })));
          peer.on("error", (e2) => { if (e2.type === "peer-unavailable") retry = setTimeout(start, 3000); else setStatus("bruten"); });
        } else setStatus("bruten");
      });
    }
    loadPeerJs().then(start).catch(() => setStatus("bruten"));
    return t;
  }

  return {
    id,
    /** Öppnar rummet. onStatus får "ansluter" | "ansluten" | "bruten". */
    open(room, onStatus) {
      this.close();
      statusFn = onStatus || (() => {});
      const local = /(?:^|[?&])sync=local(?:&|$)/.test(location.search);
      transport = local ? broadcastTransport(room) : peerTransport(room);
    },
    close() { if (transport) transport.close(); transport = null; connected = false; peerId = null; },
    on(type, fn) { handlers[type] = fn; },
    send(type, data) { if (!transport) return false; transport.send(Object.assign({ t: type, from: id, mid: id + ":" + (counter++) }, data || {})); return true; },
    isOpen: () => !!transport,
    isConnected: () => connected,
    /** Värd = den enhet med lägst id. Värden räknar ut datorns kort. */
    isHost: () => peerId === null || id < peerId,
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = { Sync };
