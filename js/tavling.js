/* Tävling: veckotävlingen. Alla spelar samma 10 givar, ny omgång varje måndag kl 00:00, var och en spelar varje giv en gång.
   weekly/{vecka}_{uid} = { week, uid, name, r }   r = JSON-text, ett resultat (med givens id) per spelad giv.
   Ställningen räknas i cross-IMP: varje giv jämförs med alla andra som spelat den, snittet summeras. */
(function (root) {
  "use strict";
  const HANDS = 10;

  /* ---------- Ren logik (testas i node) ---------- */
  const pad = (n) => (n < 10 ? "0" : "") + n;
  function weekStart(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }
  const weekId = (t) => { const d = weekStart(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const nextWeek = (t) => { const d = weekStart(t); d.setDate(d.getDate() + 7); return d; };
  /* Samma nummer för alla, bestämda av veckan */
  function picks(week, total, n) {
    let h = 2166136261;
    for (const c of week) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const rnd = () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const out = new Set();
    while (out.size < Math.min(n, total)) out.add(Math.floor(rnd() * total));
    return [...out];
  }
  const round = (v) => Math.round(v * 10) / 10;
  /* entries = [{uid, name, results:[{id, score}|null]}] för en vecka. imps = IMP-funktionen. */
  function board(entries, imps) {
    const byDeal = {};
    entries.forEach((e) => e.results.forEach((r) => { if (r) (byDeal[r.id] = byDeal[r.id] || []).push({ uid: e.uid, score: r.score }); }));
    return entries.map((e) => {
      let total = 0, played = 0;
      e.results.forEach((r) => {
        if (!r) return;
        played++;
        const others = byDeal[r.id].filter((o) => o.uid !== e.uid);
        if (others.length) total += others.reduce((sum, o) => sum + imps(r.score - o.score), 0) / others.length;
      });
      return { uid: e.uid, name: e.name, played, imp: round(total) };
    }).sort((a, b) => (b.played > 0) - (a.played > 0) || b.imp - a.imp || b.played - a.played || a.name.localeCompare(b.name, "sv"));
  }
  /* Totalt över veckorna: summan av veckornas IMP och antal tävlingar där man spelat minst en giv. */
  function season(all, imps) {
    const weeks = {}, sum = {};
    all.forEach((e) => (weeks[e.week] = weeks[e.week] || []).push(e));
    Object.keys(weeks).sort().forEach((w) => board(weeks[w], imps).forEach((row) => {
      if (!row.played) return;
      const s = sum[row.uid] || (sum[row.uid] = { uid: row.uid, name: row.name, events: 0, imp: 0 });
      s.name = row.name; s.events++; s.imp = round(s.imp + row.imp);
    }));
    return Object.values(sum).sort((a, b) => b.imp - a.imp || b.events - a.events || a.name.localeCompare(b.name, "sv"));
  }
  function countdown(ms) {
    const min = Math.max(0, Math.floor(ms / 60000)), d = Math.floor(min / 1440), h = Math.floor(min / 60) % 24, m = min % 60;
    return d ? d + (d === 1 ? " dag " : " dagar ") + h + " tim" : h ? h + " tim " + m + " min" : m + " min";
  }

  const api = { HANDS, weekStart, weekId, nextWeek, picks, board, season, countdown };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  root.Tavling = api;

  /* ---------- Data ---------- */
  const $ = (q) => document.querySelector(q);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const num = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + String(Math.abs(v)).replace(".", ",");
  const KEY = "spel-vecka"; // egna resultat sparas även på iPaden
  const mine = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } };
  let entries = [], stop = null, watching = "", loaded = false, note = "", busy = false, current = null; // current = utmaningsobjektet för pågående spel

  const parse = (t) => { try { const r = JSON.parse(t); return Array.from({ length: HANDS }, (_, i) => r[i] || null); } catch (e) { return Array(HANDS).fill(null); } };
  const count = (r) => r.filter(Boolean).length;
  const docId = (week) => week + "_" + Online.ctx().uid;
  function myEntry(week) {
    const c = Online.ctx(), e = entries.find((x) => x.week === week && x.uid === c.uid), saved = mine()[c.uid + week];
    if (saved && (!e || count(saved) > count(e.results))) return { week, uid: c.uid, name: c.me && c.me.name, results: saved, unsent: true };
    return e || null;
  }
  function write(week, results) {
    const c = Online.ctx();
    return c.fs.setDoc(c.fs.doc(c.db, "weekly", docId(week)), { week, uid: c.uid, name: c.me.name, r: JSON.stringify(results) })
      .catch((e) => { note = e.code === "permission-denied" ? "Tävlingen är inte påslagen ännu (databasreglerna behöver uppdateras)." : "Kunde inte spara (" + (e.code || e.message) + ")"; draw(); });
  }
  function watch() {
    const c = Online.ctx(), id = c.loggedIn && c.db ? c.uid : "";
    if (id === watching) return draw();
    if (stop) stop();
    watching = id; stop = null; entries = []; loaded = false;
    if (id) stop = c.fs.onSnapshot(c.fs.collection(c.db, "weekly"), (q) => {
      note = ""; loaded = true;
      entries = q.docs.map((d) => d.data()).map((d) => ({ week: d.week, uid: d.uid, name: d.name, results: parse(d.r) }));
      entries.filter((e) => e.uid === id).forEach((e) => { const saved = mine()[id + e.week]; if (saved && count(saved) > count(e.results)) write(e.week, saved); });
      draw();
    }, (e) => { note = e.code === "permission-denied" ? "Tävlingen är inte påslagen ännu (databasreglerna behöver uppdateras)." : "Kunde inte läsa tävlingen."; draw(); });
    draw();
  }

  async function weekDeals(week) {
    const gi = books.findIndex((b) => b.prefix === "G"), sizes = books[gi].sizes;
    const where = picks(week, sizes.reduce((a, b) => a + b, 0), HANDS).map((n) => { let j = 0; while (n >= sizes[j]) { n -= sizes[j]; j++; } return [j, n]; });
    const data = {};
    await Promise.all([...new Set(where.map((w) => w[0]))].map(async (j) => {
      const r = await fetch(dealFiles[gi + "-" + j], { cache: "no-cache" });
      if (!r.ok) throw Error("HTTP " + r.status);
      data[j] = (await r.json()).deals;
    }));
    return where.map(([j, n]) => JSON.parse(JSON.stringify(data[j][n])));
  }

  /* Veckans spel går genom utmaningens spelläge (js/challenge.js). */
  Challenge.weekly = {
    get: (id) => (current && current.id === id ? current : null),
    put(c) {
      const uid = Online.ctx().uid, results = c.results[0].map((r, i) => (r ? Object.assign({ id: c.deals[i].id }, r) : null));
      c.results[0] = results;
      const o = mine(); o[uid + c.week] = results; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
      write(c.week, results);
      return c;
    },
  };

  async function play() {
    if (busy) return;
    busy = true; note = ""; draw();
    try {
      const week = weekId(Date.now()), deals = await weekDeals(week), e = myEntry(week), c = Online.ctx();
      current = { id: "vecka-" + week, week, mode: "weekly", created: Date.now(), players: [{ name: c.me.name }], deals,
        results: [e ? e.results.slice() : Array(HANDS).fill(null)], turn: 0, status: "p1" };
      Challenge.playChallenge(current.id);
    } catch (e) { note = "Kunde inte läsa givarna: " + (e.message || e); }
    busy = false; draw();
  }

  /* ---------- Vyn ---------- */
  const dayTxt = (d) => d.toLocaleDateString("sv-SE", { day: "numeric", month: "short" });
  function table(head, rows) {
    const uid = Online.ctx().uid;
    return '<table class="tv-tab"><tr><th></th><th>Namn</th><th>' + head + "</th><th>IMP</th></tr>" + rows.map((r, i) =>
      '<tr class="' + (r.uid === uid ? "me" : "") + '"><td>' + (i + 1) + "</td><td>" + esc(r.name) + "</td><td>" + r.n + "</td><td>" + num(r.imp) + "</td></tr>").join("") + "</table>";
  }
  function draw() {
    if ($("#tavling").classList.contains("hidden")) return;
    const now = Date.now(), week = weekId(now), c = Online.ctx();
    const end = nextWeek(now), last = new Date(end - 1);
    const e = c.loggedIn && c.uid ? myEntry(week) : null, done = e ? count(e.results) : 0;
    const btn = !loaded ? '<p class="note">Kontaktar servern …</p>'
      : !e ? '<button type="button" class="primary" data-tv="join">Anmäl mig</button>'
      : done >= HANDS ? '<p class="tv-done">Du har spelat alla ' + HANDS + " givarna.</p>"
      : '<button type="button" class="primary" data-tv="play"' + (busy ? " disabled" : "") + ">" + (busy ? "Laddar …" : "Spela giv " + (e.results.findIndex((r) => !r) + 1) + " av " + HANDS) + "</button>";
    const list = entries.filter((x) => x.week === week);
    if (e && e.unsent && !list.some((x) => x.uid === c.uid)) list.push(e);
    const rows = board(list, Challenge.imps).map((r) => Object.assign(r, { n: r.played + " / " + HANDS }));
    const all = season(entries, Challenge.imps).map((r) => Object.assign(r, { n: r.events }));
    $("#tv-week").innerHTML = "<h2>Veckans tävling</h2><p class=\"note\">" + dayTxt(weekStart(now)) + " – " + dayTxt(last) + " · " + HANDS + " givar, samma för alla. Varje giv spelas en gång.</p>" +
      '<p class="tv-count">Ny omgång om <b>' + countdown(end - now) + "</b></p>" + btn + '<p class="note warn-msg">' + esc(note) + "</p>";
    $("#tv-board").innerHTML = "<h2>Topplista denna vecka</h2>" + (rows.length ? table("Givar", rows) : '<p class="note">Ingen har anmält sig ännu.</p>');
    $("#tv-season").innerHTML = "<h2>Totalt</h2>" + (all.length ? table("Tävlingar", all) : '<p class="note">Inga spelade tävlingar ännu.</p>');
  }
  function show() { root.page("tavling"); draw(); }
  api.show = show;

  $("#go-tavling").onclick = show;
  $("#tv-back").onclick = () => root.page("home");
  $("#tavling").addEventListener("click", (ev) => {
    const t = ev.target.closest("[data-tv]"); if (!t) return;
    const c = Online.ctx(), week = weekId(Date.now());
    if (t.dataset.tv === "join") { t.disabled = true; write(week, Array(HANDS).fill(null)); }
    else if (c.me) play();
  });
  setInterval(() => { if (!document.hidden) draw(); }, 30000); // nedräkningen
  Online.subscribe(watch);
})(typeof window !== "undefined" ? window : this);
