/* Spela tillsammans: bjud in registrerade spelare till samma bord (Firestore), sedan synkar js/sync.js som vanligt.
   invites/{id} = { created, expires, started, room, uids[2–4], names[], s0–s3 }
   uids[0] är värden och sitter alltid Syd. s1–s3: "" = inte svarat, "N"/"E"/"W" = vald plats, "no" = avböjt. */
(function () {
  "use strict";
  const root = window;
  const JOIN = 15 * 60 * 1000, TABLE = 3 * 60 * 60 * 1000;
  const SEAT = { N: "Nord", E: "Öst", S: "Syd", W: "Väst" };
  const $ = (q) => document.querySelector(q);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  /* Kommer ihåg även efter omladdning: bord jag väntar på, och bord jag redan har varit vid. */
  const stored = (store, key) => {
    let list = []; try { list = JSON.parse(root[store].getItem(key)) || []; } catch (e) {}
    const set = new Set(list), save = () => { try { root[store].setItem(key, JSON.stringify([...set].slice(-20))); } catch (e) {} };
    return { has: (x) => set.has(x), add(x) { set.add(x); save(); }, delete(x) { set.delete(x); save(); } };
  };
  let query = "";
  const picked = new Set(), waiting = stored("sessionStorage", "spel-vantar"), seated = stored("localStorage", "spel-bord"), shownOnce = stored("sessionStorage", "spel-visad");
  let invites = [], watching = "", stop = null, note = "", busy = false, before = new Map(); // id → väntande inbjudan jag har sett

  const view = () => !$("#home").classList.contains("hidden") && !$("#home-room").classList.contains("hidden");
  const mine = (v) => { const c = Online.ctx(); return v.uids.indexOf(c.uid); };
  const seat = (v, k) => (k === 0 ? "S" : v["s" + k] || "");
  const sitting = (v) => v.uids.map((_, k) => k).filter((k) => SEAT[seat(v, k)]);
  const open = (v) => !v.started && Date.now() < v.expires;
  const live = (v) => v.started && Date.now() < v.started + TABLE && SEAT[seat(v, mine(v))];
  const left = (v) => Math.max(1, Math.ceil((v.expires - Date.now()) / 60000)) + " min kvar";
  const ref = (id) => { const c = Online.ctx(); return c.fs.doc(c.db, "invites", id); };
  function fail(what) {
    return (e) => { console.warn(what, e); note = e.code === "permission-denied" ? "Inbjudningar är inte påslagna ännu (databasreglerna behöver uppdateras)." : what + " (" + (e.code || e.message || e) + ")"; busy = false; draw(); };
  }

  function watch() {
    const c = Online.ctx(), id = c.loggedIn && c.db ? c.uid : "";
    if (id === watching) return draw();
    if (stop) stop();
    watching = id; stop = null; invites = []; before = new Map(); note = "";
    if (id) stop = c.fs.onSnapshot(c.fs.query(c.fs.collection(c.db, "invites"), c.fs.where("uids", "array-contains", id)), (q) => {
      note = "";
      invites = q.docs.map((d) => Object.assign({ id: d.id }, d.data())).sort((a, b) => b.created - a.created);
      gone(); autoEnter(); autoShow(); draw();
    }, fail("Kunde inte läsa inbjudningarna"));
    draw();
  }

  /* Säg varför en inbjudan försvinner: värden tog bort den, tiden gick ut eller spelet startade utan mig. */
  function gone() {
    const now = new Map();
    invites.forEach((v) => { if (mine(v) >= 0 && open(v) && seat(v, mine(v)) !== "no") now.set(v.id, v); });
    before.forEach((old, id) => {
      if (now.has(id)) return;
      const v = invites.find((x) => x.id === id), host = old.uids[0] === watching;
      if (v && (live(v) || seat(v, mine(v)) === "no")) return;
      if (!v) { if (!host) note = old.names[0] + " tog bort inbjudan."; }
      else if (v.started) note = "Spelet startade utan dig.";
      else note = host ? "Din inbjudan gick ut. Bjud in igen om ni vill spela." : "Inbjudan från " + old.names[0] + " gick ut.";
      waiting.delete(id);
    });
    before = now;
  }

  /* Värden har startat: den som sitter och väntar tas direkt till bordet. */
  function autoEnter() {
    const v = invites.find((x) => waiting.has(x.id) && live(x));
    if (!v || $("#home").classList.contains("hidden")) return;
    waiting.delete(v.id); enterTable(v);
  }

  function autoShow() {
    const v = invites.find((x) => mine(x) > 0 && open(x) && !seat(x, mine(x)) && !shownOnce.has(x.id));
    if (!v || $("#home").classList.contains("hidden") || $("#home-main").classList.contains("hidden")) return;
    shownOnce.add(v.id); $("#go-room").click();
  }

  function enterTable(v) {
    seated.add(v.id);
    const k = mine(v), people = sitting(v);
    if (typeof leaveRoom === "function") leaveRoom();
    document.body.classList.remove("solo"); document.body.classList.add("invited");
    s.room = v.room; s.name = v.names[k]; s.count = people.length;
    s.mySeat = seat(v, k); s.seats = [s.mySeat]; s.linked = false; s.autoOn = false;
    s.invite = people.map((i) => v.names[i] + " (" + SEAT[seat(v, i)] + ")").join(" · ");
    s.table = {}; people.forEach((i) => { s.table[seat(v, i)] = v.names[i]; });
    connectRoom(); sendHello(false);
    $("#roomline").textContent = s.invite;
    page("players");
    $("#seat-section").classList.remove("hidden");
    drawSeats();
  }

  async function invite() {
    const c = Online.ctx();
    if (busy || !picked.size || !c.me) return;
    busy = true; note = ""; draw();
    const ids = [...picked], now = Date.now();
    const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const data = { created: now, expires: now + JOIN, started: 0,
      room: "BORD" + Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => abc[n % abc.length]).join(""),
      uids: [c.uid].concat(ids), names: [c.me.name].concat(ids.map((id) => (c.players.find((p) => p.uid === id) || {}).name || "Spelare")),
      s0: "S", s1: "", s2: "", s3: "" };
    try {
      // bara en egen inbjudan i taget
      await Promise.all(invites.filter((v) => v.uids[0] === c.uid).map((v) => c.fs.deleteDoc(ref(v.id))));
      const r = c.fs.doc(c.fs.collection(c.db, "invites"));
      await c.fs.setDoc(r, data);
      if (window.Push) Push.notify(ids, "invite");
      waiting.add(r.id); picked.clear(); busy = false; draw();
    } catch (e) { fail("Kunde inte bjuda in")(e); }
  }

  /* Platser en inbjuden får välja: Nord måste bli bemannad. */
  function choices(v, k) {
    const free = ["N", "E", "W"].filter((x) => !v.uids.some((_, i) => i !== k && seat(v, i) === x));
    const others = v.uids.some((_, i) => i > 0 && i !== k && !v["s" + i]); // någon annan kan fortfarande ta Nord
    return free.map((x) => ({ x, ok: x === "N" || !free.includes("N") || others }));
  }
  function take(id, what) {
    const c = Online.ctx();
    note = "";
    c.fs.runTransaction(c.db, async (t) => {
      const d = await t.get(ref(id));
      if (!d.exists()) throw new Error("inbjudan är borttagen");
      const v = d.data(), k = v.uids.indexOf(c.uid);
      if (v.started || Date.now() > v.expires) throw new Error("tiden har gått ut");
      if (SEAT[what] && v.uids.some((_, i) => i !== k && v["s" + i] === what)) throw new Error("platsen är redan tagen");
      t.update(ref(id), { ["s" + k]: what });
    }).then(() => { if (SEAT[what]) waiting.add(id); else waiting.delete(id); }, fail("Det gick inte"));
  }

  function share(v) {
    const u = new URL(location.href); u.search = ""; u.hash = ""; u.searchParams.set("bjud", v.id);
    const data = { title: "Bridge", text: v.names[0] + " bjuder in dig att spela bridge. Öppna inom 15 minuter:", url: u.toString() };
    const copy = () => navigator.clipboard.writeText(data.text + " " + data.url).then(() => { note = "Länken är kopierad – klistra in den i ett meddelande."; draw(); }, () => { note = data.url; draw(); });
    if (navigator.share) navigator.share(data).catch((e) => { if (e.name !== "AbortError") copy(); });
    else copy();
  }

  /* ---------- Vyn ---------- */
  function people(v) {
    return v.uids.map((id, k) => {
      const at = seat(v, k), who = esc(v.names[k]) + (k === mine(v) ? " (du)" : "");
      const state = SEAT[at] ? "✓ " + SEAT[at] : at === "no" ? "Avböjde" : "Väntar …";
      return '<li class="' + (SEAT[at] ? "in" : "") + '"><span>' + who + "</span><span>" + state + "</span></li>";
    }).join("");
  }
  const btn = (act, id, label, cls, off) => '<button type="button" class="' + (cls || "") + '" data-act="' + act + '" data-id="' + id + '"' + (off ? " disabled" : "") + ">" + label + "</button>";
  function card(v) {
    const k = mine(v), host = k === 0, at = seat(v, k);
    let title, body = "", buttons = "";
    if (live(v)) {
      title = "Ert bord";
      buttons = (host ? btn("cancel", v.id, "Avsluta bordet") : "") + btn("table", v.id, "Gå till bordet", "primary");
    } else if (host) {
      const north = sitting(v).some((i) => seat(v, i) === "N");
      title = "Din inbjudan · " + left(v);
      const unsure = v.uids.some((_, i) => i > 0 && !v["s" + i]), movable = sitting(v).filter((i) => i > 0).map((i) => v.names[i]);
      const why = unsure ? "Du kan starta när någon sitter Nord." : movable.length ? "Nord är tom. Be " + movable[0] + " trycka Byt plats." : "Alla har avböjt. Tryck Avbryt och bjud in igen.";
      body = north ? "" : '<p class="note">' + esc(why) + "</p>";
      buttons = btn("cancel", v.id, "Avbryt") + btn("share", v.id, "Dela länk") + btn("start", v.id, "Starta", "primary", !north);
    } else if (SEAT[at]) {
      title = "Du sitter " + SEAT[at] + " · " + left(v);
      body = '<p class="note">Väntar på att ' + esc(v.names[0]) + " startar.</p>";
      buttons = btn("unseat", v.id, "Byt plats");
    } else {
      title = esc(v.names[0]) + " bjuder in dig · " + left(v);
      body = '<p class="note">' + (v.uids.length === 2 ? "Du sitter Nord." : "Välj din plats:") + "</p>";
      const list = choices(v, k).filter((o) => v.uids.length > 2 || o.x === "N");
      buttons = btn("no", v.id, "Avböj") + list.map((o) => btn("seat-" + o.x, v.id, v.uids.length === 2 ? "Gå med" : SEAT[o.x], "primary", !o.ok)).join("");
    }
    return '<section class="panel tg-card"><h2>' + title + '</h2><ul class="tg-people">' + people(v) + "</ul>" + body + '<div class="actions">' + buttons + "</div></section>";
  }
  function shown() {
    return invites.filter((v) => { const k = mine(v); return k >= 0 && (live(v) || (open(v) && seat(v, k) !== "no")); });
  }
  function badge() {
    // obesvarade inbjudningar, och startade bord där jag har en plats men inte har satt mig
    const n = watching ? invites.filter((v) => mine(v) > 0 && ((open(v) && !seat(v, mine(v))) || (live(v) && !seated.has(v.id)))).length : 0;
    const b = $("#room-badge");
    b.textContent = n; b.classList.toggle("hidden", !n);
    b.setAttribute("aria-label", n + " inbjudningar väntar");
  }
  function draw() {
    gone(); badge();
    if (!view()) return;
    const c = Online.ctx(), list = watching ? shown() : [];
    $("#tg-cards").innerHTML = list.map(card).join("");
    const hosting = list.some((v) => mine(v) === 0 && !v.started);
    const asked = list.some((v) => open(v)); // en öppen inbjudan i taget räcker på skärmen
    $("#tg-new").classList.toggle("hidden", hosting || asked || !c.loggedIn);
    const others = c.players || [], full = picked.size >= 3;
    const q = query.trim().toLocaleLowerCase("sv"), found = others.filter((p) => !q || q === "*" || p.name.toLocaleLowerCase("sv").includes(q));
    $("#tg-search").classList.toggle("hidden", !others.length);
    $("#tg-players").innerHTML = found.map((p) => {
      const on = picked.has(p.uid);
      return '<div class="ch-row"><div><b>' + esc(p.name) + '</b></div><div class="ch-row-btns"><button type="button" class="on-pick' + (on ? " on" : "") + '" data-act="pick" data-id="' + esc(p.uid) + '" aria-pressed="' + on + '"' + (!on && full ? " disabled" : "") + ">" + (on ? "✓ Vald" : "Välj") + "</button></div></div>";
    }).join("") || '<p class="note">' + (others.length ? "Ingen spelare heter så." : c.db ? "Inga andra spelare har konto ännu." : "Kontaktar servern …") + "</p>";
    const go = $("#tg-go");
    go.disabled = !picked.size || busy;
    go.textContent = busy ? "Skickar …" : picked.size ? "Bjud in" + (picked.size > 1 ? " (" + picked.size + " spelare)" : "") : "Välj vem du vill bjuda in";
    $("#tg-note").textContent = note;
  }

  $("#home-room").addEventListener("click", (e) => {
    const t = e.target.closest("button[data-act], #tg-go"); if (!t) return;
    if (t.id === "tg-go") return invite();
    const { act, id } = t.dataset, v = invites.find((x) => x.id === id), c = Online.ctx();
    if (act === "pick") { if (!picked.delete(id) && picked.size < 3) picked.add(id); return draw(); }
    if (!v) return;
    note = "";
    if (act.startsWith("seat-")) take(id, act.slice(5));
    else if (act === "no") take(id, "no");
    else if (act === "unseat") take(id, "");
    else if (act === "share") share(v);
    else if (act === "table") enterTable(v);
    else if (act === "cancel") { waiting.delete(id); before.delete(id); c.fs.deleteDoc(ref(id)).catch(fail("Kunde inte ta bort")); }
    else if (act === "start") { t.disabled = true; waiting.add(id); c.fs.updateDoc(ref(id), { started: Date.now() }).catch(fail("Kunde inte starta")); }
  });

  $("#tg-search").addEventListener("input", (e) => { query = e.target.value; draw(); });

  /* Vem sitter var vid bordet (platsvalen är dolda när man kommit via en inbjudan). */
  function drawTable() {
    let list = $("#tg-table");
    if (!list) { list = document.createElement("ul"); list.id = "tg-table"; list.className = "tg-people"; $("#seat-status").before(list); }
    list.classList.toggle("hidden", !s.invite);
    if (!s.invite) return;
    $("#back-home").textContent = "Lämna bordet";
    const here = Object.values(s.peers || {}).map((p) => p.seat);
    list.innerHTML = ["N", "E", "S", "W"].map((x) => {
      const who = s.table[x], me = x === s.mySeat, on = !!who && (me || here.includes(x));
      return '<li class="' + (on ? "in" : "") + '"><span>' + SEAT[x] + " · " + esc(who || "Buddie") + (me ? " (du)" : "") + "</span><span>" + (!who ? "Datorn" : on ? "✓ Ansluten" : "Väntar …") + "</span></li>";
    }).join("");
  }
  const baseSeats = root.drawSeats;
  root.drawSeats = function () { baseSeats.apply(this, arguments); drawTable(); };
  const basePage = root.page;
  root.page = function (p) { const r = basePage.apply(this, arguments); if (p === "players") drawTable(); return r; };

  /* Lämnar man bordet, byter till rumskod eller tränar själv gäller inte inbjudan längre. */
  const baseLeave = root.leaveRoom;
  root.leaveRoom = function () { baseLeave(); s.invite = ""; document.body.classList.remove("invited"); };
  const toThemes = $("#to-themes").onclick;
  $("#to-themes").onclick = function () { toThemes.apply(this, arguments); if (s.invite) $("#theme-line").textContent = s.invite; };
  const goRoom = $("#go-room").onclick;
  $("#go-room").onclick = function () { goRoom.apply(this, arguments); note = ""; draw(); };
  const back = $("#room-back").onclick;
  $("#room-back").onclick = function () { back.apply(this, arguments); badge(); };
  setInterval(() => { if (!document.hidden) draw(); }, 20000); // nedräkningen

  Online.subscribe(watch);
})();
