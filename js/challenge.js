/* Utmana – två spelare spelar samma 6 givar som Syd (datorn sköter övriga platser) och jämförs i IMP.
   Datalagret sparar lokalt på iPaden nu. Formen är vald så att den kan flyttas till Firebase utan ändring:
     utmaningar/{id} = { id, v, created, mode:"local", players:[{name},{name}], deals:[giv x6],
                         results:[[res|null x6],[res|null x6]], turn:0|1, status:"p1"|"p2"|"done", finished }
     res = { call:"4H"|"PASS", dbl:""|"X"|"XX", decl:"S", tricks, score (för Nord–Syd), lead:"SK"|null, bids:["1NT",…] }
   Bara Store behöver bytas mot en serverversion; sidor och räkning ligger kvar. */
(function (root) {
  "use strict";
  const N_DEALS = 6;

  /* ---------- Räkning (ren logik, testas i node) ---------- */
  function contractScore(level, strain, dbl, vul, tricks) {
    const need = level + 6, over = tricks - need, d = dbl === "XX" ? 2 : dbl === "X" ? 1 : 0;
    if (over < 0) {
      const u = -over;
      if (!d) return -(vul ? 100 : 50) * u;
      let p = 0;
      for (let i = 1; i <= u; i++) p += i === 1 ? (vul ? 200 : 100) : i <= 3 ? (vul ? 300 : 200) : 300;
      return -p * d;
    }
    const per = strain === "C" || strain === "D" ? 20 : 30;
    let t = per * level + (strain === "NT" ? 10 : 0);
    t *= d === 2 ? 4 : d === 1 ? 2 : 1;
    let sc = t + (t >= 100 ? (vul ? 500 : 300) : 50);
    if (level === 6) sc += vul ? 750 : 500;
    if (level === 7) sc += vul ? 1500 : 1000;
    if (d) sc += d === 2 ? 100 : 50;
    if (over > 0) sc += d ? over * (vul ? 200 : 100) * d : over * per;
    return sc;
  }
  const IMP_STEPS = [20, 50, 90, 130, 170, 220, 270, 320, 370, 430, 500, 600, 750, 900, 1100, 1300, 1500, 1750, 2000, 2250, 2500, 3000, 3500, 4000];
  function imps(diff) { const a = Math.abs(diff); let n = 0; while (n < IMP_STEPS.length && a >= IMP_STEPS[n]) n++; return diff < 0 ? -n : n; }
  function isVul(vulnerability, seat) {
    const v = String(vulnerability || "").toUpperCase();
    if (v === "ALLA" || v === "BOTH" || v === "ALL") return true;
    if (v === "NS") return "NS".includes(seat);
    if (v === "ÖV" || v === "EW" || v === "OV") return "EW".includes(seat);
    return false;
  }
  /* Poäng för Nord–Syd för ett spelat kontrakt */
  function nsScore(deal, res) {
    if (!res || res.call === "PASS") return 0;
    const m = String(res.call).match(/^([1-7])(C|D|H|S|NT)$/);
    if (!m) return 0;
    const sc = contractScore(+m[1], m[2], res.dbl || "", isVul(deal.vulnerability, res.decl), res.tricks);
    return "NS".includes(res.decl) ? sc : -sc;
  }
  /* Sammanställning av en utmaning: imp per giv (för spelare 0) och totalt */
  function summary(ch) {
    const rows = ch.deals.map((d, i) => {
      const a = ch.results[0][i], b = ch.results[1][i];
      const imp = a && b ? imps(a.score - b.score) : null;
      return { a, b, imp };
    });
    let pa = 0, pb = 0;
    rows.forEach((r) => { if (r.imp > 0) pa += r.imp; else if (r.imp < 0) pb -= r.imp; });
    return { rows, pa, pb, winner: pa > pb ? 0 : pb > pa ? 1 : -1 };
  }
  /* Statistik per par av namn (oberoende av ordning) */
  function pairStats(list) {
    const map = {};
    list.filter((c) => c.status === "done").sort((x, y) => x.finished - y.finished).forEach((c) => {
      const names = c.players.map((p) => p.name);
      const key = names.slice().sort((x, y) => x.localeCompare(y, "sv")).join("\u0000");
      const first = key.split("\u0000")[0];
      const e = map[key] || (map[key] = { a: first, b: key.split("\u0000")[1], wa: 0, wb: 0, draw: 0, last: [] });
      const sm = summary(c);
      let w = sm.winner < 0 ? null : names[sm.winner];
      if (w === null) e.draw++; else if (w === e.a) e.wa++; else e.wb++;
      e.last.push(w === null ? "=" : w === e.a ? "a" : "b");
      if (e.last.length > 5) e.last.shift();
      e.when = c.finished;
    });
    return Object.values(map).sort((x, y) => y.when - x.when);
  }

  const api = { contractScore, imps, isVul, nsScore, summary, pairStats, N_DEALS };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  root.Challenge = api;

  /* ---------- Datalager (lokalt) ---------- */
  /* ?server=local: testläge där två flikar i samma webbläsare spelar som två iPads (varje flik är en egen "enhet"). */
  const TEST = /[?&]server=local\b/.test(location.search);
  let DEV = "";
  if (TEST) { try { DEV = sessionStorage.getItem("spel-dev") || ""; if (!DEV) { DEV = "-" + Math.random().toString(36).slice(2, 6); sessionStorage.setItem("spel-dev", DEV); } } catch (e) {} }
  const KEY = "spel-utmaningar" + DEV;
  const Store = {
    all() { try { const o = JSON.parse(localStorage.getItem(KEY) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } },
    list() { return Object.values(this.all()).sort((a, b) => b.created - a.created); },
    get(id) { return this.all()[id] || null; },
    put(c) { const o = this.all(); o[c.id] = c; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { console.warn("Kunde inte spara utmaningen", e); } return c; },
    remove(id) { const o = this.all(); delete o[id]; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} },
  };
  api.Store = Store;

  /* ---------- Serverlager för utmaningar mellan iPads ----------
     Gränssnitt (samma för testversionen nedan och kommande Firebase-version):
       create(rec) → Promise   join(code, name) → Promise<rec>   submit(code, p, results, done) → Promise
       subscribe(code, fn) → avsluta()   (fn anropas med senaste rec vid varje ändring)
     rec = { code, created, expires, deals, players:[{name}], results:[[…],[…]], done:[tid|0, tid|0] } */
  const LocalRemote = (function () {
    const K = "spel-delade-utmaningar", subs = {};
    const all = () => { try { return JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) { return {}; } };
    const save = (o) => localStorage.setItem(K, JSON.stringify(o));
    const fire = (code) => { const r = all()[code]; if (r) (subs[code] || []).forEach((f) => f(r)); };
    window.addEventListener("storage", (e) => { if (e.key === K) Object.keys(subs).forEach(fire); });
    // Missade händelser medan fliken låg i bakgrunden: läs om när den syns igen
    document.addEventListener("visibilitychange", () => { if (!document.hidden) Object.keys(subs).forEach(fire); });
    window.addEventListener("focus", () => Object.keys(subs).forEach(fire));
    return {
      label: "testserver (två flikar)",
      async create(rec) { const o = all(); o[rec.code] = rec; save(o); },
      async join(code, name) {
        const o = all(), r = o[code];
        if (!r) throw Error("Hittar ingen utmaning med koden " + code + ".");
        if (r.players.length > 1 && r.players[1].name.toLowerCase() !== name.toLowerCase()) throw Error("Utmaningen har redan två spelare.");
        if (r.players[0].name.toLowerCase() === name.toLowerCase()) throw Error("Ni behöver olika namn.");
        if (r.players.length < 2) r.players.push({ name });
        save(o); setTimeout(() => fire(code), 0); return r;
      },
      async submit(code, p, results, done) { const o = all(), r = o[code]; if (!r) return; r.results[p] = results; r.done[p] = done ? Date.now() : 0; save(o); setTimeout(() => fire(code), 0); },
      subscribe(code, fn) { (subs[code] = subs[code] || []).push(fn); setTimeout(() => fire(code), 0); return () => { subs[code] = (subs[code] || []).filter((f) => f !== fn); }; },
    };
  })();
  const Remote = TEST ? LocalRemote : (root.ChallengeServer || null); // Firebase-versionen sätter window.ChallengeServer
  api.Remote = Remote;

  /* ---------- Hjälpare ---------- */
  const $ = (q) => document.querySelector(q);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const SUIT_HTML = { S: '<span class="cs">♠</span>', H: '<span class="ch red">♥</span>', D: '<span class="cd red">♦</span>', C: '<span class="cc">♣</span>', NT: "NT" };
  const SEAT_SV = { N: "N", E: "Ö", S: "S", W: "V" };
  const rankTxt = (r) => (r === "T" ? "10" : r);
  function callHtml(c) {
    if (!c || c === "PASS") return "Pass";
    const m = String(c).match(/^([1-7])(C|D|H|S|NT)$/);
    return m ? m[1] + SUIT_HTML[m[2]] : esc(c);
  }
  function overTxt(res) {
    if (!res || res.call === "PASS") return "";
    const o = res.tricks - (+res.call[0] + 6);
    return o === 0 ? "=" : o > 0 ? "+" + o : "−" + -o;
  }
  const signed = (n) => (n > 0 ? "+" + n : n < 0 ? "−" + -n : "0");
  const fmtDate = (t) => { try { return new Date(t).toLocaleDateString("sv-SE", { day: "numeric", month: "short" }) + " " + new Date(t).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* ---------- Givar: 6 slumpade budgivningsgivar från bok G (Budträning) ---------- */
  async function pickDeals() {
    const gi = books.findIndex((b) => b.prefix === "G");
    const bk = books[gi], total = bk.sizes.reduce((a, b) => a + b, 0), picks = new Set();
    while (picks.size < N_DEALS) picks.add(Math.floor(Math.random() * total));
    const where = [...picks].map((n) => { let j = 0; while (n >= bk.sizes[j]) { n -= bk.sizes[j]; j++; } return [j, n]; });
    const files = [...new Set(where.map((w) => w[0]))];
    const data = {};
    await Promise.all(files.map(async (j) => {
      const r = await fetch(dealFiles[gi + "-" + j], { cache: "no-cache" });
      if (!r.ok) throw Error("HTTP " + r.status);
      data[j] = (await r.json()).deals;
    }));
    return where.map(([j, n]) => { const d = data[j][n % data[j].length]; return JSON.parse(JSON.stringify(d)); });
  }
  function makeChallenge(names, deals) {
    return { id: newId(), v: 1, created: Date.now(), mode: "local", players: names.map((n) => ({ name: n })), deals,
      results: [Array(N_DEALS).fill(null), Array(N_DEALS).fill(null)], turn: 0, status: "p1", finished: 0 };
  }
  const nextIndex = (ch, p) => ch.results[p].findIndex((r) => !r);
  const newCode = () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let c = ""; for (let i = 0; i < 6; i++) c += A[Math.floor(Math.random() * A.length)]; return c; };

  /* ---------- Samtidigt spel på olika iPads ---------- */
  const unsub = {};
  function watch(id) {
    const ch = Store.get(id); if (!Remote || !ch || ch.mode !== "online" || ch.status === "done" || unsub[id]) return;
    unsub[id] = Remote.subscribe(ch.code, (r) => merge(id, r));
  }
  function merge(id, r) {
    const ch = Store.get(id); if (!ch) return;
    const o = 1 - ch.me, before = ch.status;
    ch.players = [0, 1].map((k) => r.players[k] || { name: "" });
    ch.otherDone = !!r.done[o];
    // Motståndarens resultat tas bara in när hen är helt klar (servern lämnar inte ut dem förrän båda är klara)
    if (r.done[o]) ch.results[o] = r.results[o].slice(0, N_DEALS);
    const mine = nextIndex(ch, ch.me) < 0;
    ch.status = mine && r.done[o] && r.done[ch.me] ? "done" : mine ? "waiting" : "p1";
    if (ch.status === "done" && !ch.finished) ch.finished = Math.max(r.done[0], r.done[1]) || Date.now();
    Store.put(ch);
    if (ch.status === "done") { if (unsub[id]) { unsub[id](); delete unsub[id]; } }
    if (before !== "done" && ch.status === "done") {
      if (r.done[o] < r.done[ch.me]) return; // jag blev klar sist: resultatet visas direkt via "Klar →"
      pling(ch);
      const onWait = !$("#ch-pass").classList.contains("hidden") && $("#ch-pass").dataset.id === id;
      if (onWait) showResult(id); else toast(id, ch.players[o].name + " är klar – resultatet är klart!");
    } else if (!$("#ch-pass").classList.contains("hidden") && $("#ch-pass").dataset.id === id) showPass(id);
    else if (!$("#utmana").classList.contains("hidden")) showHub();
  }
  function pling(ch) {
    try {
      const A = root.AudioContext || root.webkitAudioContext, a = new A();
      [880, 1320].forEach((f, i) => { const o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + i * 0.18; o.frequency.value = f; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5); o.start(t0); o.stop(t0 + 0.55); });
    } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate(120); } catch (e) {}
    try {
      if (document.hidden && root.Notification && Notification.permission === "granted" && navigator.serviceWorker)
        navigator.serviceWorker.ready.then((reg) => reg.showNotification("Utmaningen är klar", { body: ch.players[1 - ch.me].name + " har spelat klart. Se resultatet!", icon: "assets/icon-192.png", tag: ch.code, data: { challenge: ch.id } }));
    } catch (e) {}
  }
  function toast(id, text) {
    $("#ch-toast-text").textContent = text; $("#ch-toast").dataset.id = id; $("#ch-toast").classList.remove("hidden");
  }
  $("#ch-toast-go").onclick = () => { const id = $("#ch-toast").dataset.id; $("#ch-toast").classList.add("hidden"); if (!cur) showResult(id); else { $("#ch-toast-text").textContent = "Resultatet finns under Utmana när du spelat klart."; $("#ch-toast").classList.remove("hidden"); } };
  $("#ch-toast-x").onclick = () => $("#ch-toast").classList.add("hidden");
  function askNotify() { try { if (root.Notification && Notification.permission === "default") Notification.requestPermission(); } catch (e) {} }
  async function createOnline(name, deals) {
    const code = newCode(), now = Date.now();
    await Remote.create({ code, created: now, expires: now + 24 * 3600e3, deals, players: [{ name }], results: [[], []], done: [0, 0] });
    const ch = makeChallenge([name, ""], deals);
    Object.assign(ch, { id: code, code, mode: "online", me: 0, turn: 0, expires: now + 24 * 3600e3 });
    Store.put(ch); watch(ch.id); return ch;
  }
  async function joinOnline(code, name) {
    const r = await Remote.join(code, name);
    const ch = makeChallenge([r.players[0].name, name], r.deals);
    Object.assign(ch, { id: code, code, mode: "online", me: 1, turn: 1, created: r.created, expires: r.expires });
    if (!Store.get(code)) Store.put(ch);
    watch(code); return Store.get(code);
  }

  /* ---------- Startsidan: tre knappar ---------- */
  function homeView(v) {
    $("#home-main").classList.toggle("hidden", v !== "main");
    $("#home-room").classList.toggle("hidden", v !== "room");
  }
  const basePage = root.page;
  root.page = function (p) {
    if (p === "home") homeView("main");
    if (p === "players") { // Träna själv: egen rubrik och tillbakaknapp i stället för rum
      const solo = document.body.classList.contains("solo"), h = document.querySelector("#players .page-title");
      if (h) h.textContent = solo ? "Träna själv" : "Spelarrum";
      $("#back-home").textContent = solo ? "← Tillbaka" : "Byt rum";
    }
    if (p !== "players" && p !== "themes" && p !== "game") document.body.classList.remove("solo");
    return basePage(p);
  };
  $("#go-room").onclick = () => { document.body.classList.remove("solo"); homeView("room"); };
  $("#room-back").onclick = () => homeView("main");
  $("#go-solo").onclick = () => {
    leaveChallenge(false);
    if (typeof leaveRoom === "function") try { leaveRoom(); } catch (e) {}
    s.room = ""; try { s.name = localStorage.getItem("spel-namn") || ""; } catch (e) { s.name = ""; }
    document.body.classList.add("solo");
    root.page("players");
    const one = document.querySelector('[data-count="1"]'); if (one) one.click();
  };
  $("#go-utmana").onclick = () => showHub();
  // QR-länk med rumskod: gå direkt till rumsvyn
  if ($("#room").value) homeView("room");
  const toThemes = $("#to-themes").onclick;
  $("#to-themes").onclick = function () { toThemes.apply(this, arguments); if (document.body.classList.contains("solo")) $("#theme-line").textContent = "Träna själv"; };

  /* ---------- Utmana: navet ---------- */
  function showHub(msg) {
    leaveChallenge(false);
    const list = Store.list();
    let last = []; try { last = JSON.parse(localStorage.getItem("spel-utmana-namn") || "[]"); } catch (e) {}
    if (!$("#ch-p1").value) $("#ch-p1").value = last[0] || (localStorage.getItem("spel-namn") || "");
    if (!$("#ch-p2").value) $("#ch-p2").value = last[1] || "";
    $("#ch-msg").textContent = msg || "";
    $("#ch-online").classList.toggle("hidden", !Remote);
    document.querySelector(".ch-soon").classList.toggle("hidden", !!Remote);
    if (Remote) { $("#ch-on-msg").textContent = ""; if (!$("#ch-on-name").value) $("#ch-on-name").value = last[0] || (localStorage.getItem("spel-namn") || ""); $("#ch-on-label").textContent = Remote.label ? "Kopplad till " + Remote.label + "." : ""; }
    // Pågående
    const open = list.filter((c) => c.status !== "done");
    $("#ch-open").innerHTML = open.length ? "<h2>Pågående</h2>" + open.map((c) => {
      const p = c.turn, i = nextIndex(c, p), on = c.mode === "online", other = c.players[1 - (on ? c.me : p)].name || "?";
      const info = on ? (c.status === "waiting" ? "Du är klar · väntar på " + esc(other) : "Du spelar giv " + (i + 1) + " av " + N_DEALS + (c.otherDone ? " · " + esc(other) + " är klar" : "")) + " · kod " + esc(c.code)
        : esc(c.players[p].name) + " spelar · giv " + (i + 1) + " av " + N_DEALS + " · " + fmtDate(c.created);
      const btn = on && c.status === "waiting" ? '<button data-cont="' + c.id + '" class="ch-ghost">Visa</button>' : '<button data-cont="' + c.id + '" class="primary">Fortsätt</button>';
      return '<div class="ch-row"><div><b>' + esc(c.players[0].name) + " mot " + esc(c.players[1].name || "…") + (on ? ' <span class="ch-tag">på olika iPads</span>' : "") + '</b><small>' + info + '</small></div><div class="ch-row-btns"><button data-del="' + c.id + '" class="ch-ghost">Ta bort</button>' + btn + "</div></div>";
    }).join("") : "";
    // Statistik per par
    const st = pairStats(list);
    $("#ch-stats").innerHTML = st.length ? "<h2>Statistik</h2>" + st.map((e) => {
      const dots = e.last.map((x) => '<i class="dot ' + (x === "=" ? "d" : x) + '" title="' + (x === "=" ? "Oavgjort" : "Vinst " + esc(x === "a" ? e.a : e.b)) + '">' + (x === "=" ? "=" : esc((x === "a" ? e.a : e.b).slice(0, 1).toUpperCase())) + "</i>").join("");
      return '<div class="ch-row ch-stat"><div class="st-names"><b class="pa">' + esc(e.a) + '</b><span class="st-score"><b>' + e.wa + '</b> – <b>' + e.draw + '</b> – <b>' + e.wb + '</b></span><b class="pb">' + esc(e.b) + '</b></div><div class="st-last"><small>Senaste 5</small>' + dots + "</div></div>";
    }).join("") + '<p class="note">Vinster – oavgjorda – vinster.</p>' : "";
    // Historik
    const done = list.filter((c) => c.status === "done");
    $("#ch-hist").innerHTML = done.length ? "<h2>Historik</h2>" + done.map((c) => {
      const sm = summary(c);
      return '<button class="ch-row ch-histrow" data-show="' + c.id + '"><span class="hd">' + fmtDate(c.finished || c.created) + '</span><span class="hn' + (sm.winner === 0 ? " win" : "") + '">' + esc(c.players[0].name) + '</span><span class="hs">' + sm.pa + " – " + sm.pb + '</span><span class="hn' + (sm.winner === 1 ? " win" : "") + '">' + esc(c.players[1].name) + '</span><span class="hgo">›</span></button>';
    }).join("") : "";
    root.page("utmana");
  }
  $("#ch-back").onclick = () => root.page("home");
  $("#ch-new").onclick = async () => {
    const a = $("#ch-p1").value.trim(), b = $("#ch-p2").value.trim();
    if (!a || !b) { $("#ch-msg").textContent = "Skriv båda spelarnas namn."; return; }
    if (a.toLowerCase() === b.toLowerCase()) { $("#ch-msg").textContent = "Spelarna behöver olika namn."; return; }
    try { localStorage.setItem("spel-utmana-namn", JSON.stringify([a, b])); } catch (e) {}
    const btn = $("#ch-new"); btn.disabled = true; btn.textContent = "Laddar givar …";
    try {
      const deals = await pickDeals();
      const ch = Store.put(makeChallenge([a, b], deals));
      showPass(ch.id);
    } catch (e) { $("#ch-msg").textContent = "Kunde inte läsa givarna: " + (e.message || e); }
    finally { btn.disabled = false; btn.textContent = "Starta utmaningen"; }
  };
  $("#ch-on-new").onclick = async () => {
    const name = $("#ch-on-name").value.trim(); if (!name) { $("#ch-on-msg").textContent = "Skriv ditt namn."; return; }
    askNotify();
    const btn = $("#ch-on-new"); btn.disabled = true;
    try { const ch = await createOnline(name, await pickDeals()); showPass(ch.id); }
    catch (e) { $("#ch-on-msg").textContent = "Det gick inte att skapa utmaningen: " + (e.message || e); }
    finally { btn.disabled = false; }
  };
  $("#ch-on-join").onclick = async () => {
    const name = $("#ch-on-name").value.trim(), code = $("#ch-on-code").value.trim().toUpperCase();
    if (!name) { $("#ch-on-msg").textContent = "Skriv ditt namn."; return; }
    if (!code) { $("#ch-on-msg").textContent = "Skriv koden du fått."; return; }
    askNotify();
    try { const ch = await joinOnline(code, name); showPass(ch.id); }
    catch (e) { $("#ch-on-msg").textContent = e.message || String(e); }
  };
  $("#utmana").addEventListener("click", (e) => {
    const t = e.target.closest("[data-cont],[data-show],[data-del]");
    if (!t) return;
    if (t.dataset.cont) showPass(t.dataset.cont);
    else if (t.dataset.show) showResult(t.dataset.show);
    else if (t.dataset.del) { if (t.dataset.sure) { Store.remove(t.dataset.del); showHub(); } else { t.dataset.sure = "1"; t.textContent = "Säker?"; t.classList.add("warn"); } }
  });

  /* ---------- Överlämning mellan spelarna ---------- */
  function showPass(id) {
    const ch = Store.get(id); if (!ch) return showHub();
    if (ch.status === "done") return showResult(id);
    $("#ch-pass").dataset.id = id;
    $("#ch-go").classList.remove("hidden");
    if (ch.mode === "online") {
      const other = ch.players[1 - ch.me].name, i = nextIndex(ch, ch.me), code = '<div class="ch-code">' + esc(ch.code) + "</div>";
      let h;
      if (ch.status === "waiting") {
        h = '<p class="pass-done">Du är klar!</p><h2>Väntar på ' + esc(other || "din vän") + "</h2><p>" + (other ? esc(other) + " spelar fortfarande" : "Ingen har gått med än. Ge din vän koden") + ". Resultatet visas här när båda är klara, och du får ett pling.</p>" + (other ? "" : code);
        $("#ch-go").classList.add("hidden");
      } else if (i > 0) h = "<h2>Fortsätt utmaningen</h2><p>Giv " + (i + 1) + " av " + N_DEALS + (other ? " · mot " + esc(other) : "") + ".</p>";
      else h = "<h2>" + (other ? "Du utmanar " + esc(other) : "Utmaning skapad") + "</h2><p>Ni spelar samma " + N_DEALS + " givar som Syd, samtidigt eller när det passar.</p>" + (ch.me === 0 && !other ? "<p>Ge koden till din vän:</p>" + code : "") + "<p>När båda är klara visas resultatet, och den som blev klar först får ett pling.</p>";
      $("#ch-pass-text").innerHTML = h;
      $("#ch-go").textContent = i > 0 ? "Fortsätt" : "Börja spela";
      $("#ch-go").onclick = () => playChallenge(id);
      watch(id);
      return root.page("ch-pass");
    }
    const p = ch.turn, me = ch.players[p].name, other = ch.players[1 - p].name, i = nextIndex(ch, p);
    let h;
    if (i > 0) h = "<h2>" + esc(me) + " fortsätter</h2><p>Giv " + (i + 1) + " av " + N_DEALS + ".</p>";
    else if (p === 0) h = "<h2>" + esc(me) + " börjar</h2><p>Du spelar " + N_DEALS + " givar som Syd. Datorn är partner och motspelare.</p><p>Sedan spelar " + esc(other) + " samma givar, och ni jämförs giv för giv i IMP.</p>";
    else h = '<p class="pass-done">' + esc(other) + " är klar!</p><h2>Lämna över till " + esc(me) + "</h2><p>" + esc(other) + " ska inte titta. " + esc(me) + " spelar nu samma " + N_DEALS + " givar.</p>";
    $("#ch-pass-text").innerHTML = h;
    $("#ch-go").textContent = "Jag är " + me + " – " + (i > 0 ? "fortsätt" : "börja");
    $("#ch-go").onclick = () => playChallenge(id);
    root.page("ch-pass");
  }
  $("#ch-pass-back").onclick = () => showHub();

  /* ---------- Spel i utmaningsläge ---------- */
  let cur = null, timer = 0;
  const saved = {};
  function playChallenge(id) {
    const ch = Store.get(id); if (!ch) return showHub();
    const p = ch.turn, i = nextIndex(ch, p);
    if (i < 0) return showPass(id);
    if (!cur) { saved.name = s.name; saved.count = s.count; saved.seats = s.seats; saved.mySeat = s.mySeat; saved.defense = s.defense; saved.topics = s.topics; }
    if (typeof leaveRoom === "function" && s.room) try { leaveRoom(); } catch (e) {}
    cur = { id, p, i, done: false, started: false };
    s.room = ""; s.count = 1; s.seats = ["S"]; s.mySeat = null; s.defense = false; s.competitive = false; s.name = ch.players[p].name || "Du";
    setView();
    s.b4data = { deals: ch.deals }; s.dealIndex = i;
    document.body.classList.add("challenge");
    $("#ch-next").classList.add("hidden");
    beginB4();
    drawChip();
    clearInterval(timer); timer = setInterval(tick, 250);
  }
  function drawChip() {
    const ch = cur && Store.get(cur.id); if (!ch) return;
    $("#ch-chip").innerHTML = "Utmaning · <b>" + esc(ch.players[cur.p].name || "Du") + "</b> · giv " + (cur.i + 1) + " av " + N_DEALS;
  }
  function tick() {
    if (!cur || cur.done || !s.deal) return;
    if (s.ended && !s.playing && !s.pl) {
      const fc = Engine.finalContract(s.bids);
      if (!fc) return record({ call: "PASS", dbl: "", decl: "", tricks: 0, lead: null });
      if (!cur.started) { cur.started = true; setTimeout(() => { if (cur && !cur.done && s.ended && !s.playing) startPlay(); }, 900); }
      return;
    }
    const pl = s.pl;
    if (pl && pl.st.done) {
      const st = pl.st, fc = Engine.finalContract(s.bids);
      const first = st.history.length ? st.history[0].cards[0] : null;
      record({ call: fc.call, dbl: fc.dbl || "", decl: fc.declarer, tricks: st.tricks[Engine.side(st.declarer)],
        lead: first ? Engine.SUITS[first.suit] + Engine.RANKS[first.rank] : null });
    }
  }
  function record(res) {
    const ch = Store.get(cur.id); if (!ch) return;
    cur.done = true; clearInterval(timer);
    res.bids = s.bids.map((b) => b.call);
    res.score = nsScore(ch.deals[cur.i], res);
    ch.results[cur.p][cur.i] = res;
    const more = nextIndex(ch, cur.p) >= 0, on = ch.mode === "online";
    if (!more) {
      if (on) ch.status = "waiting";
      else if (cur.p === 0) { ch.turn = 1; ch.status = "p2"; }
      else { ch.status = "done"; ch.finished = Date.now(); }
    }
    Store.put(ch);
    if (on && Remote) Remote.submit(ch.code, ch.me, ch.results[ch.me], !more).catch((e) => console.warn("Kunde inte skicka resultatet", e));
    const nb = $("#ch-next");
    nb.textContent = more ? "Nästa giv →" : on ? (ch.otherDone ? "Se resultatet →" : "Klar →") : cur.p === 0 ? "Klar – lämna över →" : "Se resultatet →";
    nb.classList.remove("hidden");
    if (res.call === "PASS") $("#play-note").textContent = "Alla passade – 0 poäng.";
    const pm = $("#play-msg");
    if (pm && res.call !== "PASS") pm.textContent = "Poäng för Nord–Syd: " + signed(res.score);
  }
  $("#ch-next").onclick = () => {
    if (!cur) return;
    const id = cur.id, ch = Store.get(id);
    $("#ch-next").classList.add("hidden");
    if (!ch) return showHub();
    if (ch.status === "done") { leaveChallenge(true); return showResult(id); }
    if (ch.status === "waiting") { leaveChallenge(true); return showPass(id); }
    if (ch.turn !== cur.p) { leaveChallenge(true); return showPass(id); }
    playChallenge(id);
  };
  $("#ch-pause").onclick = () => { const id = cur && cur.id; leaveChallenge(true); if (id) showPass(id); else showHub(); };
  function leaveChallenge(restore) {
    clearInterval(timer);
    if (!cur) return;
    cur = null;
    if (typeof stopPlay === "function") try { stopPlay(); } catch (e) {}
    document.body.classList.remove("challenge");
    $("#ch-next").classList.add("hidden");
    s.deal = null; s.b4data = null;
    { s.name = saved.name; s.count = saved.count || 0; s.seats = saved.seats || []; s.mySeat = saved.mySeat; s.defense = saved.defense; if (saved.topics) s.topics = saved.topics; }
  }

  /* ---------- Resultat ---------- */
  function handHtml(h) {
    return ["S", "H", "D", "C"].map((x) => '<div class="hl">' + SUIT_HTML[x] + " " + (h[x] ? h[x].split("").map(rankTxt).join(" ") : "—") + "</div>").join("");
  }
  function auctionHtml(deal, bids) {
    const order = ["W", "N", "E", "S"], start = order.indexOf(deal.dealer);
    let h = '<div class="aud"><b>V</b><b>N</b><b>Ö</b><b>S</b>';
    for (let k = 0; k < start; k++) h += "<span></span>";
    (bids || []).forEach((c) => { h += "<span>" + (c === "Pass" ? "pass" : c === "Double" ? "X" : c === "Redouble" ? "XX" : callHtml(String(c).toUpperCase())) + "</span>"; });
    return h + "</div>";
  }
  function resRow(name, r, imp, mine) {
    const lead = r && r.lead ? SUIT_HTML[r.lead[0]] + rankTxt(r.lead[1]) : "";
    const ct = !r ? "—" : r.call === "PASS" ? "Pass" : callHtml(r.call) + (r.dbl ? " " + r.dbl : "") + " " + SEAT_SV[r.decl];
    return '<div class="rr' + (imp > 0 ? " up" : "") + '"><span class="rn">' + esc(name) + '</span><span class="rc">' + ct + '</span><span class="ro">' + (r ? overTxt(r) : "") + '</span><span class="rl">' + lead + '</span><span class="rs">' + (r ? signed(r.score) : "") + '</span><span class="ri">' + (imp > 0 ? imp + " IMP" : "") + "</span></div>";
  }
  function showResult(id) {
    const ch = Store.get(id); if (!ch) return showHub();
    const sm = summary(ch), [A, B] = ch.players.map((p) => p.name);
    const head = '<div class="res-top"><div class="rt-p' + (sm.winner === 0 ? " win" : "") + '"><span>' + esc(A) + "</span><b>" + sm.pa + '</b></div><div class="rt-mid">IMP</div><div class="rt-p' + (sm.winner === 1 ? " win" : "") + '"><b>' + sm.pb + "</b><span>" + esc(B) + "</span></div></div>" +
      '<p class="res-verdict">' + (sm.winner < 0 ? "Oavgjort!" : esc(sm.winner === 0 ? A : B) + " vinner med " + Math.abs(sm.pa - sm.pb) + " IMP") + "</p>";
    const cols = '<div class="rr rh"><span class="rn"></span><span class="rc">Kontrakt</span><span class="ro">Res.</span><span class="rl">Utspel</span><span class="rs">Poäng</span><span class="ri"></span></div>';
    const body = sm.rows.map((r, i) => {
      const d = ch.deals[i];
      return '<div class="res-deal"><div class="rd-head"><span>Giv ' + (i + 1) + " <small>· " + esc(d.id || "") + " · zon " + esc(d.vulnerability) + " · giv " + esc(SEAT_SV[d.dealer] || d.dealer) + '</small></span><button class="rd-look" data-look="' + i + '" aria-label="Visa given">Visa giv</button></div>' +
        resRow(A, r.a, r.imp, true) + resRow(B, r.b, r.imp == null ? null : -r.imp) + "</div>";
    }).join("");
    $("#ch-res-body").innerHTML = head + cols + body;
    $("#ch-res-body").dataset.id = id;
    $("#ch-again").classList.toggle("hidden", ch.mode === "online");
    root.page("ch-result");
  }
  $("#ch-res-back").onclick = () => showHub();
  $("#ch-again").onclick = () => { // samma givar, omvänd ordning
    const ch = Store.get($("#ch-res-body").dataset.id); if (!ch) return;
    const nc = Store.put(makeChallenge([ch.players[1].name, ch.players[0].name], ch.deals));
    showPass(nc.id);
  };
  $("#ch-rematch").onclick = () => {
    const ch = Store.get($("#ch-res-body").dataset.id); if (!ch) return;
    if (ch.mode === "online") { $("#ch-on-name").value = ch.players[ch.me].name; showHub(); $("#ch-on-new").click(); return; }
    $("#ch-p1").value = ch.players[0].name; $("#ch-p2").value = ch.players[1].name;
    showHub(); $("#ch-new").click();
  };
  $("#ch-res-body").addEventListener("click", (e) => {
    const t = e.target.closest("[data-look]"); if (!t) return;
    const ch = Store.get($("#ch-res-body").dataset.id), i = +t.dataset.look, d = ch.deals[i];
    const [A, B] = ch.players.map((p) => p.name);
    $("#ch-look-body").innerHTML = "<h3>Giv " + (i + 1) + " <small>" + esc(d.id || "") + " · zon " + esc(d.vulnerability) + "</small></h3>" +
      '<div class="dg"><div class="dn">' + handHtml(d.hands.N) + '</div><div class="dw">' + handHtml(d.hands.W) + '</div><div class="dc">N<br>V Ö<br>S</div><div class="de">' + handHtml(d.hands.E) + '</div><div class="ds">' + handHtml(d.hands.S) + "</div></div>" +
      '<div class="aucs"><div><h4>' + esc(A) + "</h4>" + auctionHtml(d, ch.results[0][i] && ch.results[0][i].bids) + "</div><div><h4>" + esc(B) + "</h4>" + auctionHtml(d, ch.results[1][i] && ch.results[1][i].bids) + "</div></div>";
    $("#ch-look").classList.remove("hidden");
  });
  /* Start: bevaka pågående utmaningar, registrera service worker (för push), öppna ?utmaning=… */
  Store.list().forEach((c) => watch(c.id));
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("./sw.js").catch((e) => console.warn("Service worker:", e));
    navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.t === "open-challenge" && e.data.id && !cur) showResult(e.data.id); });
  }
  try { const u = new URLSearchParams(location.search).get("utmaning"); if (u && Store.get(u)) setTimeout(() => (Store.get(u).status === "done" ? showResult(u) : showPass(u)), 0); } catch (e) {}
  $("#ch-look").onclick = (e) => { if (e.target.id === "ch-look" || e.target.id === "ch-look-close") $("#ch-look").classList.add("hidden"); };
})(typeof window !== "undefined" ? window : this);
