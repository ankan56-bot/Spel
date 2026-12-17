/* Synk mellan två till fyra enheter i samma rum (t.ex. iPads).
   Inbjudningar (BORD…) och Par mot par (PAR…) går via Firestore: det fungerar på 5G och mellan olika nätverk.
   Rumskod går via PeerJS (WebRTC) direkt mellan enheterna – det kräver i praktiken samma wifi.
   Med ?sync=local används BroadcastChannel i stället – för tester och för två flikar på samma enhet. */
const Sync = (function () {
  const id = Math.random().toString(36).slice(2, 10);
  const PEERJS = "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js";
  let transport = null, handlers = {}, statusFn = () => {}, counter = 0, connected = false;
  const peers = new Set(); // id på de andra enheterna i rummet
  const seen = new Set();

  function dispatch(msg) {
    if (!msg || typeof msg !== "object" || msg.from === id) return;
    if (msg.mid) { if (seen.has(msg.mid)) return; seen.add(msg.mid); }
    if (msg.t === "hello") peers.add(msg.from);
    if (msg.t === "bye") peers.delete(msg.from);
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
  /* Nät: varje enhet tar första lediga plats (-1 … -4) och kopplar direkt till alla andra.
     Ingen enhet är mittpunkt – alla skickar sina egna bud och kort till alla. */
  const SLOTS = 4;
  function peerTransport(room) {
    const base = "spel-bridge-" + room.toLowerCase();
    const conns = new Map(); // peer-id → anslutning
    let peer = null, closed = false, retry = null, slot = 0;
    const update = () => { const open = [...conns.values()].some((c) => c.open); setStatus(open ? "ansluten" : peer && peer.open ? "väntar" : "ansluter"); };
    const t = {
      send: (m) => { for (const c of conns.values()) if (c.open) { try { c.send(m); } catch (e) {} } },
      close: () => { closed = true; clearInterval(retry); try { peer && peer.destroy(); } catch (e) {} conns.clear(); },
    };
    function attach(c) {
      const old = conns.get(c.peer);
      if (old && old.open && old !== c) { // dubbelkoppling: behåll den som enheten med lägst plats startade
        if (c.peer < base + "-" + slot) { try { old.close(); } catch (e) {} } else { try { c.close(); } catch (e) {} return; }
      }
      conns.set(c.peer, c);
      c.on("open", update);
      c.on("data", (m) => { if (m && m.from) owners.set(m.from, c.peer); dispatch(m); });
      c.on("close", () => { if (conns.get(c.peer) === c) conns.delete(c.peer); lost(c.peer); update(); });
      c.on("error", () => { if (conns.get(c.peer) === c) conns.delete(c.peer); update(); });
    }
    function linkAll() {
      if (closed || !peer || !peer.open) return;
      for (let k = 1; k <= SLOTS; k++) {
        const other = base + "-" + k;
        if (k === slot || (conns.get(other) && conns.get(other).open)) continue;
        if (k > slot) continue; // högre platser kopplar till oss
        attach(peer.connect(other, { reliable: true }));
      }
    }
    function take(k) {
      if (closed) return;
      if (k > SLOTS) { setStatus("fullt"); return; }
      setStatus("ansluter");
      peer = new Peer(base + "-" + k);
      const mine = peer;
      // Anslutningen till signalservern kan dö helt (t.ex. när iPaden sovit): ta en ny plats
      mine.on("close", () => { if (!closed && peer === mine && !mine._skip) { setStatus("ansluter"); setTimeout(() => { if (!closed && peer === mine) take(1); }, 800); } });
      peer.on("open", () => { slot = k; update(); linkAll(); clearInterval(retry); retry = setInterval(linkAll, 4000); });
      peer.on("connection", attach);
      peer.on("error", (e) => {
        if (e.type === "unavailable-id") { mine._skip = true; try { mine.destroy(); } catch (x) {} take(k + 1); }
        else if (e.type === "peer-unavailable") { /* platsen är tom – försöker igen senare */ }
        else update();
      });
      peer.on("disconnected", () => { if (!closed) { try { peer.reconnect(); } catch (x) {} } });
    }
    loadPeerJs().then(() => take(1)).catch(() => setStatus("bruten"));
    return t;
  }
  // Vilken anslutning en avsändare kom från – så att vi vet vem som försvann när en anslutning stängs
  const owners = new Map();
  function lost(connPeer) {
    for (const [from, cp] of owners) if (cp === connPeer) { owners.delete(from); peers.delete(from); const fn = handlers.bye; if (fn) { try { fn({ t: "bye", from }); } catch (e) {} } }
  }

  /* Via Firestore: rooms/{rum}/peers/{enhet} = senaste hälsningen (vem som är här),
     rooms/{rum}/msgs/{auto} = bud, kort och övriga händelser. m = meddelandet som JSON, at = avsändarens klocka. */
  const BEAT = 20000, GONE = 70000;
  function storeTransport(room) {
    let ctx = null, closed = false, wait = null, sweep = null, last = "", lastAt = 0;
    const stops = [], queue = [], here = new Map(); // avsändare → { m: senast sedda text, at: när den kom hit }
    const col = (kind) => ctx.fs.collection(ctx.db, "rooms", room, kind);
    const failed = (e) => { console.warn("Synk:", e && (e.code || e.message || e)); setStatus("bruten"); };
    const status = () => setStatus(here.size ? "ansluten" : "väntar");
    const gone = (from) => { if (!here.delete(from)) return; peers.delete(from); const fn = handlers.bye; if (fn) { try { fn({ t: "bye", from }); } catch (e) {} } };
    function write(m) {
      const data = { m: JSON.stringify(m), at: Date.now() };
      if (m.t === "hello") {
        // hälsningar skrivs bara när något ändrats, annars som livstecken med glesa mellanrum
        const sign = [m.seat, m.name, m.count, m.v, m.b, m.p].join("|");
        if (sign === last && data.at - lastAt < BEAT) return;
        last = sign; lastAt = data.at;
        return ctx.fs.setDoc(ctx.fs.doc(ctx.db, "rooms", room, "peers", id), data).catch(failed);
      }
      if (m.t === "bye") return ctx.fs.deleteDoc(ctx.fs.doc(ctx.db, "rooms", room, "peers", id)).catch(failed);
      return ctx.fs.setDoc(ctx.fs.doc(col("msgs")), data).catch(failed);
    }
    const parse = (d) => { try { const x = d.data(); return { msg: JSON.parse(x.m), m: x.m, at: x.at }; } catch (e) { return null; } };
    // första svaret från servern (inte ur minnet) är utgångsläget
    const listen = (kind, fn) => stops.push(ctx.fs.onSnapshot(col(kind), { includeMetadataChanges: true }, (q) => { if (!closed && !(q.metadata && q.metadata.fromCache)) fn(q.docs); }, failed));
    function start() {
      if (closed) return;
      ctx = typeof Online !== "undefined" && Online.ctx();
      if (!ctx || !ctx.db || !ctx.uid) { wait = setTimeout(start, 500); return; }
      const old = new Set(); let first = true;
      listen("peers", (docs) => {
        const present = new Set();
        docs.forEach((d) => {
          const p = parse(d); if (!p || p.msg.from === id) return;
          const from = p.msg.from, was = here.get(from);
          if (!was && Date.now() - p.at > GONE) return; // en gammal rad från förra gången
          present.add(from);
          if (was && was.m === p.m) return;
          here.set(from, { m: p.m, at: Date.now() });
          dispatch(Object.assign({}, p.msg, { reply: true })); // alla ser allas rad, så inget svar behövs
        });
        [...here.keys()].forEach((from) => { if (!present.has(from)) gone(from); });
        status();
      });
      listen("msgs", (docs) => {
        const fresh = docs.filter((d) => !old.has(d.id));
        fresh.forEach((d) => old.add(d.id));
        if (first) { first = false; return; } // det som hänt före anslutningen hämtas via hälsningarna i stället
        fresh.map(parse).filter(Boolean).sort((a, b) => a.at - b.at || (a.msg.from === b.msg.from ? seq(a.msg) - seq(b.msg) : 0)).forEach((p) => dispatch(p.msg));
      });
      sweep = setInterval(() => { here.forEach((v, from) => { if (Date.now() - v.at > GONE) { gone(from); status(); } }); }, 10000);
      queue.splice(0).forEach(write);
      setStatus("väntar");
    }
    const seq = (m) => +String(m.mid || "").split(":")[1] || 0;
    setTimeout(start, 0);
    return {
      send: (m) => { if (closed) return; if (!ctx || !ctx.db || !ctx.uid) queue.push(m); else write(m); },
      close: () => { closed = true; clearTimeout(wait); clearInterval(sweep); stops.splice(0).forEach((stop) => stop()); },
    };
  }

  let lastRoom = null;
  return {
    id,
    /** Öppnar rummet. onStatus får "ansluter" | "väntar" | "ansluten" | "bruten" | "fullt". */
    open(room, onStatus) {
      this.close();
      statusFn = onStatus || (() => {});
      lastRoom = room;
      const local = /(?:^|[?&])sync=local(?:&|$)/.test(location.search);
      transport = local ? broadcastTransport(room) : /^(BORD|PAR)/.test(room) ? storeTransport(room) : peerTransport(room);
    },
    /** Öppnar samma rum igen från grunden (efter skärmsläckare, flygplansläge eller tappad uppkoppling). */
    reconnect() { if (lastRoom == null) return false; const st = statusFn; this.open(lastRoom, st); return true; },
    close() { if (transport) transport.close(); transport = null; connected = false; peers.clear(); },
    on(type, fn) { handlers[type] = fn; },
    send(type, data) { if (!transport) return false; transport.send(Object.assign({ t: type, from: id, mid: id + ":" + (counter++) }, data || {})); return true; },
    isOpen: () => !!transport,
    isConnected: () => connected,
    /** Värd = den enhet med lägst id. Värden räknar ut datorns kort och skickar dem till de andra. */
    isHost: () => [...peers].every((p) => id < p),
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = { Sync };
