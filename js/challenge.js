/* Utmana – 2–4 spelare spelar samma giv(ar) som Syd (datorn sköter övriga platser) och jämförs i IMP.
   Med fler än två jämförs alla mot alla och man får snittet.
   Datalagret sparar lokalt på iPaden nu. Formen är vald så att den kan flyttas till Firebase utan ändring:
     utmaningar/{id} = { id, v, created, mode:"local", players:[{name},{name}], deals:[giv x6],
                         results:[[res|null x6],[res|null x6]], turn:0|1, status:"p1"|"p2"|"done", finished }
     res = { call:"4H"|"PASS", dbl:""|"X"|"XX", decl:"S", tricks, score (för Nord–Syd), lead:"SK"|null, bids:["1NT",…] }
   Bara Store behöver bytas mot en serverversion; sidor och räkning ligger kvar. */
(function (root) {
  "use strict";
  const N_DEALS = 5; // givar per utmaning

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
  /* Sammanställning av en utmaning: varje spelare jämförs mot alla andra som spelat given, snittet i IMP.
     rows[i] = { res, imps (per spelare), a, b, imp (för spelare 0) }. pa/pb = vunna IMP för spelare 0 och 1 vid två spelare. */
  /* Buddie påverkar inte när minst två människor är med: han jämförs inte och räknas inte. */
  const buddyOut = (ch) => (ch.buddy && ch.uids && ch.uids.length > 1 ? ch.players.length - 1 : -1);
  function summary(ch) {
    const skip = buddyOut(ch), n = ch.results.length, totals = Array(n).fill(0);
    const rows = ch.deals.map((d, i) => {
      const res = ch.results.map((r) => r[i] || null);
      const each = res.map((me, k) => {
        const others = res.filter((o, j) => o && j !== k && j !== skip);
        if (k === skip || !me || !others.length) return null;
        return Math.round((others.reduce((sum, o) => sum + imps(me.score - o.score), 0) / others.length) * 10) / 10;
      });
      each.forEach((v, k) => { if (v !== null) totals[k] += v; });
      return { res, imps: each, a: res[0], b: res[1], imp: each[0] };
    });
    let pa = 0, pb = 0;
    rows.forEach((r) => { if (r.imp > 0) pa += r.imp; else if (r.imp < 0) pb -= r.imp; });
    const who = totals.map((v, k) => k).filter((k) => k !== skip && rows.some((r) => r.res[k]));
    const top = Math.max(...who.map((k) => totals[k]));
    const best = who.filter((k) => totals[k] === top);
    return { rows, pa, pb, totals, winner: who.length > 1 && best.length === 1 ? best[0] : -1 };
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

  /* Din ställning mot andra, per motståndare eller sällskap (samma personer = samma rad, med eller utan Buddie).
     list = utmaningar mellan iPads (turn = din plats). w/d/l är dina; imp = summa IMP per deltagare ("me" = du). */
  function standings(list) {
    const map = {};
    list.filter((c) => c.status === "done").sort((a, b) => b.created - a.created).forEach((c) => {
      const me = c.turn, humans = c.uids.map((u, k) => k).filter((k) => k !== me);
      const seats = humans.length ? humans : [c.players.length - 1]; // bara mot Buddie
      const ids = seats.map((k) => c.uids[k] || "buddie"), key = (c.pair ? "par:" + c.uids[me] + "|" : "") + ids.slice().sort().join("+");
      const e = map[key] || (map[key] = { key, pair: !!c.pair, own: c.pair ? c.players[me].name : "", group: humans.length > 1, ids, names: seats.map((k) => c.players[k].name),
        buddy: !!c.buddy, w: 0, d: 0, l: 0, imp: {}, won: 0, lost: 0, list: [] });
      e.list.push(c);
      if (!c.counted) return;
      const sm = summary(c), played = (k) => c.results[k].some(Boolean);
      if (!played(me) || !seats.some(played)) return;
      [me].concat(seats).forEach((k) => {
        const id = k === me ? "me" : c.uids[k] || "buddie";
        e.imp[id] = Math.round(((e.imp[id] || 0) + sm.totals[k]) * 10) / 10;
      });
      const rivals = seats.filter(played).map((k) => sm.totals[k]), top = Math.max(...rivals), mine = sm.totals[me];
      if (mine > top) e.w++; else if (mine < top) e.l++; else e.d++;
      if (mine > 0) e.won += mine; else e.lost -= mine;
    });
    return Object.values(map).sort((a, b) => b.list[0].created - a.list[0].created);
  }
  /* Spelet stick för stick, kort nog att spara: "<utspelare><vinnare> SK S2 SA S3". */
  const SEATS = "NESW", SUIT = "SHDC", RANK = "23456789TJQKA";
  const packPlay = (history) => (history || []).map((t) => SEATS[t.cards[0].seat] + SEATS[t.winner] + " " + t.cards.map((c) => SUIT[c.suit] + RANK[c.rank]).join(" "));
  function unpackPlay(play) {
    return (play || []).map((line) => {
      const p = String(line).split(" "), lead = SEATS.indexOf(p[0][0]), cards = {};
      p.slice(1).forEach((c, i) => { cards[SEATS[(lead + i) % 4]] = c; });
      return { lead: p[0][0], winner: p[0][1], cards };
    });
  }

  const api = { standings, packPlay, unpackPlay, buddyOut, contractScore, imps, isVul, nsScore, summary, pairStats, N_DEALS };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  root.Challenge = api;

  /* ---------- Datalager (lokalt) ---------- */
  const KEY = "spel-utmaningar";
  const Store = {
    all() { try { const o = JSON.parse(localStorage.getItem(KEY) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } },
    list() { return Object.values(this.all()).sort((a, b) => b.created - a.created); },
    get(id) { return this.all()[id] || null; },
    put(c) { const o = this.all(); o[c.id] = c; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { console.warn("Kunde inte spara utmaningen", e); } return c; },
    remove(id) { const o = this.all(); delete o[id]; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} },
  };
  api.Store = Store;
  /* Utmaningar mot en annan iPad (js/online.js) ligger på servern, inte i localStorage. */
  api.remote = null;
  Object.assign(api, { showOpp: (k) => showOpp(k), showPass: (id) => showPass(id), showResult: (id) => showResult(id), showHub: (m) => showHub(m), playChallenge: (id) => playChallenge(id), pickDeals: () => pickDeals(), nextIndex: (c, p) => nextIndex(c, p) });
  const localGet = Store.get.bind(Store), localPut = Store.put.bind(Store);
  api.weekly = null; // veckotävlingen (js/tavling.js) spelas i samma spelläge
  Store.get = (id) => (api.weekly && api.weekly.get(id)) || (api.remote && api.remote.get(id)) || localGet(id);
  Store.put = (c) => (c.mode === "weekly" ? api.weekly.put(c) : c.mode === "online" && api.remote ? api.remote.put(c) : localPut(c));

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
    const locate = (n) => { let j = 0; while (n >= bk.sizes[j]) { n -= bk.sizes[j]; j++; } return [j, n]; };
    // Hellre givar som jag inte har spelat
    const seen = (n) => { const [j, k] = locate(n); return !!(root.Account && root.Account.has(bk.prefix + (j + 1) + "-" + (k + 1))); };
    let pool = [...Array(total).keys()].filter((n) => !seen(n));
    if (pool.length < N_DEALS) pool = [...Array(total).keys()];
    while (picks.size < N_DEALS) picks.add(pool[Math.floor(Math.random() * pool.length)]);
    const where = [...picks].map(locate);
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
    if (p === "home" || p === "game") s.fromGame = false;
    $("#to-table").classList.toggle("hidden", !(p === "players" && s.fromGame && s.deal));
    if (p === "game") { // knapparna säger vad de gör i just det här läget
      $("#change-room").textContent = s.invite ? "Lämna bordet" : document.body.classList.contains("solo") ? "Startsidan" : "Byt rum";
      $("#change-seat").classList.toggle("hidden", s.count < 2);
    }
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
  // Träna själv hoppar över sidan för antal spelare, så Tillbaka från temavalet går till startsidan
  const backPlayers = $("#back-players").onclick;
  $("#back-players").onclick = function () {
    if (thCat) { thUp(); return; }
    if (s.fromGame && s.deal) return root.page("game");
    if (document.body.classList.contains("solo")) root.page("home"); else backPlayers.apply(this, arguments);
  };
  $("#to-table").onclick = () => root.page("game");
  $("#go-utmana").onclick = () => showHub();
  const toThemes = $("#to-themes").onclick;
  $("#to-themes").onclick = function () { toThemes.apply(this, arguments); if (document.body.classList.contains("solo")) $("#theme-line").textContent = ""; /* rubriken säger redan Träna */ };

  /* ---------- Utmana: navet ---------- */
  function showHub(msg) {
    leaveChallenge(false);
    const list = Store.list();
    let last = []; try { last = JSON.parse(localStorage.getItem("spel-utmana-namn") || "[]"); } catch (e) {}
    if (!$("#ch-p1").value) $("#ch-p1").value = last[0] || (localStorage.getItem("spel-namn") || "");
    if (!$("#ch-p2").value) $("#ch-p2").value = last[1] || "";
    $("#ch-msg").textContent = msg || "";
    // Pågående
    const open = list.filter((c) => c.status !== "done");
    $("#ch-open").innerHTML = open.length ? "<h2>På den här iPaden</h2>" + open.map((c) => {
      const p = c.turn, i = nextIndex(c, p);
      return '<div class="ch-row"><div><b>' + esc(c.players[0].name) + " mot " + esc(c.players[1].name) + '</b><small>' + esc(c.players[p].name) + " spelar · giv " + (i + 1) + " av " + c.deals.length + " · " + fmtDate(c.created) + '</small></div><div class="ch-row-btns"><button data-del="' + c.id + '" class="ch-ghost">Ta bort</button><button data-cont="' + c.id + '" class="primary">Fortsätt</button></div></div>';
    }).join("") : "";
    root.page("utmana");
    if (api.remote) api.remote.hubOpened();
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
    if (ch.mode === "weekly") return root.Tavling.show();
    if (ch.status === "done") return showResult(id);
    if (ch.mode === "online" && nextIndex(ch, ch.turn) < 0) return showHub();
    const p = ch.turn, me = ch.players[p].name, i = nextIndex(ch, p), n = ch.deals.length;
    const others = ch.players.filter((x, k) => k !== p).map((x) => x.name).join(", "), other = ch.players[p === 0 ? 1 : 0].name;
    const what = n === 1 ? "1 giv" : n + " givar", same = n === 1 ? "samma giv" : "samma " + n + " givar";
    let h;
    if (ch.pair) h = "<h2>" + esc(me) + "</h2><p>mot " + esc(others) + "</p><p>" + (i > 0 ? "Giv " + (i + 1) + " av " + n + "." : what + ". Du sitter " + (ch.seat === "S" ? "Syd" : "Nord") + " och " + esc(ch.partner) + " " + (ch.seat === "S" ? "Nord" : "Syd") + ". Datorn är Öst och Väst.") + "</p><p>Ni måste vara online samtidigt.</p>";
    else if (i > 0) h = "<h2>" + esc(me) + " fortsätter</h2><p>Giv " + (i + 1) + " av " + n + ".</p>";
    else if (ch.mode === "online") h = "<h2>Du mot " + esc(others) + "</h2><p>Du spelar " + what + " som Syd. Datorn är partner och motspelare.</p><p>Alla spelar " + same + ", var och en för sig.</p>";
    else if (p === 0) h = "<h2>" + esc(me) + " börjar</h2><p>Du spelar " + what + " som Syd. Datorn är partner och motspelare.</p><p>Sedan spelar " + esc(other) + " " + same + ", och ni jämförs i IMP.</p>";
    else h = '<p class="pass-done">' + esc(other) + " är klar!</p><h2>Lämna över till " + esc(me) + "</h2><p>" + esc(other) + " ska inte titta. " + esc(me) + " spelar nu " + same + ".</p>";
    $("#ch-pass-text").innerHTML = h;
    $("#ch-go").textContent = ch.pair ? (i > 0 ? "Fortsätt tillsammans" : "Börja tillsammans") : "Jag är " + me + " – " + (i > 0 ? "fortsätt" : "börja");
    $("#ch-go").classList.remove("hidden");
    $("#ch-go").onclick = () => playChallenge(id);
    root.page("ch-pass");
  }
  $("#ch-pass-back").onclick = () => showHub();

  /* ---------- Spel i utmaningsläge ---------- */
  let cur = null, timer = 0;
  /* Paus: budgivningen och de färdigspelade sticken sparas, så att man kommer tillbaka dit man slutade (inte till givens början).
     Pågående stick spelas om från sin början. Gäller utmaningar med en iPad och tävlingen, inte par som spelar tillsammans. */
  const RKEY = "spel-utmaning-fortsatt";
  const resumeAll = () => { try { return JSON.parse(localStorage.getItem(RKEY) || "{}") || {}; } catch (e) { return {}; } };
  const resumeSet = (o) => { try { localStorage.setItem(RKEY, JSON.stringify(o)); } catch (e) {} };
  function saveProgress() {
    if (!cur || cur.done || cur.pair || !s.deal) return;
    const all = resumeAll();
    const tricks = s.pl && s.pl.st && !s.pl.st.done ? (s.pl.st.history || []).map((t) => t.cards.map((c) => [c.suit, c.rank])) : [];
    all[cur.id] = { i: cur.i, bids: s.bids.map((b) => [b.seat, b.call]), ended: !!s.ended, checks: s.checks, tricks, at: Date.now() };
    const keep = Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(0, 12); // högst tolv sparade lägen
    resumeSet(Object.fromEntries(keep.map((k) => [k, all[k]])));
  }
  function clearProgress(id) { const all = resumeAll(); if (all[id]) { delete all[id]; resumeSet(all); } }
  function restoreProgress(id, i) {
    const r = resumeAll()[id];
    if (!r || r.i !== i || cur.pair || !s.deal) return;
    clearTimeout(s.bidLockT); s.bidLock = 0; document.body.classList.remove("bids-incoming");
    s.bids = r.bids.map(([seat, call]) => ({ seat, call }));
    s.turnIndex = s.bids.length; s.revealAt = []; s.checks = r.checks || []; s.engineUsed = s.checks.some((c) => c.engine);
    s.passes = 0; for (let j = s.bids.length - 1; j >= 0 && s.bids[j].call === "Pass"; j--) s.passes++;
    s.ended = !!r.ended; s.pendingAnswer = false;
    if (s.ended && r.tricks && r.tricks.length) { s.lastPlayed = r.tricks.map((t) => ({ cards: t.map(([suit, rank]) => ({ suit, rank })) })); cur.pre = r.tricks.length; }
    renderAuctionState();
    if (!s.ended) advanceForcedEW();
  }
  const saved = {};
  let joining = 0;
  function playChallenge(id, at) {
    clearInterval(joining);
    const ch = Store.get(id); if (!ch) return showHub();
    const p = ch.turn, i = at == null ? nextIndex(ch, p) : at;
    if (i < 0 || i >= ch.deals.length) return showPass(id);
    if (!cur) { saved.name = s.name; saved.count = s.count; saved.seats = s.seats; saved.mySeat = s.mySeat; saved.defense = s.defense; saved.topics = s.topics; }
    const room = ch.pair ? "PAR" + id + "-" + p : "";
    if (typeof leaveRoom === "function" && s.room && s.room !== room) try { leaveRoom(); } catch (e) {}
    cur = { id, p, i, done: false, started: false, pair: !!ch.pair };
    s.defense = false; s.competitive = false;
    if (ch.pair) {
      if (s.room !== room) { s.room = room; s.count = 2; s.mySeat = ch.seat; s.seats = [ch.seat]; s.name = ch.me; s.linked = false; s.peers = {}; s.autoOn = false; }
      s.ver = i + 1; // samma giv = samma läge, så att ett tappat bud eller kort hämtas igen
      connectRoom(); sendHello(false);
      if (!s.linked) return waitForPartner(id, i, ch);
    } else { s.room = ""; s.count = 1; s.seats = ["S"]; s.mySeat = null; s.name = ch.players[p].name; }
    setView();
    s.b4data = { deals: s.view ? ch.deals.map(viewDeal) : ch.deals }; s.dealIndex = i; // Nord ser given vriden, med sin egen hand nederst
    document.body.classList.remove("ch-report", "ch-cover");
    document.body.classList.add("challenge");
    $("#ch-next").classList.add("hidden");
    beginB4();
    restoreProgress(id, i);
    drawChip();
    clearInterval(timer); timer = setInterval(tick, 250);
  }
  function waitForPartner(id, i, ch) {
    $("#ch-pass-text").innerHTML = "<h2>Väntar på " + esc(ch.partner) + " …</h2><p>" + esc(ch.partner) + " behöver öppna Utmana och trycka på Spela. Given delas ut när ni båda är inne.</p>";
    $("#ch-go").classList.add("hidden");
    root.page("ch-pass");
    joining = setInterval(() => {
      if (!cur || cur.id !== id) return clearInterval(joining);
      if (s.linked) { clearInterval(joining); $("#ch-go").classList.remove("hidden"); playChallenge(id, i); }
    }, 300);
  }
  /* Partnern har gått vidare till nästa giv */
  if (typeof Sync !== "undefined") Sync.on("pairnext", (m) => { if (cur && cur.pair && cur.id === m.id && cur.done && m.i === cur.i + 1) { $("#ch-next").classList.add("hidden"); playChallenge(m.id, m.i); } });
  function drawChip() {
    const ch = cur && Store.get(cur.id); if (!ch) return;
    $("#ch-chip").innerHTML = (ch.mode === "weekly" ? "Veckotävling" : "Utmaning") + " · <b>" + esc(ch.players[cur.p].name) + "</b> · giv " + (cur.i + 1) + " av " + ch.deals.length;
  }
  function tick() {
    if (!cur || cur.done || !s.deal) return;
    if (s.ended && !s.playing && !s.pl) {
      const fc = Engine.finalContract(s.bids);
      if (!fc) return record({ call: "PASS", dbl: "", decl: "", tricks: 0, lead: null });
      if (!cur.started) { cur.started = true; setTimeout(() => { if (cur && !cur.done && s.ended && !s.playing) startPlay(false, cur.pre || 0); }, 900); }
      return;
    }
    const pl = s.pl;
    if (pl && pl.st.done) {
      const st = pl.st, fc = Engine.finalContract(s.bids);
      const first = st.history.length ? st.history[0].cards[0] : null;
      record({ call: fc.call, dbl: fc.dbl || "", decl: fc.declarer, tricks: st.tricks[Engine.side(st.declarer)],
        lead: first ? Engine.SUITS[first.suit] + Engine.RANKS[first.rank] : null,
        play: packPlay(st.history), claim: pl.claimed || null });
    }
  }
  function record(res) {
    const ch = Store.get(cur.id); if (!ch) return;
    cur.done = true; clearInterval(timer); clearProgress(cur.id);
    res.bids = s.bids.map((b) => b.call);
    res.score = nsScore(ch.deals[cur.i], res);
    res.at = Date.now();
    ch.results[cur.p][cur.i] = res;
    const more = ch.pair ? cur.i + 1 < ch.deals.length : nextIndex(ch, cur.p) >= 0;
    const online = ch.mode !== "local", weekly = ch.mode === "weekly"; // egna iPads: facit får visas
    if (weekly) ch.status = more ? "p1" : "done";
    else if (!more && online) {
      const all = ch.results.every((r, k) => (ch.declined || []).includes(k) || r.every(Boolean));
      ch.status = all ? "done" : "waiting";
      if (all) ch.finished = Date.now();
    } else if (!more) {
      if (cur.p === 0) { ch.turn = 1; ch.status = "p2"; }
      else { ch.status = "done"; ch.finished = Date.now(); }
    }
    Store.put(ch);
    /* Mot andra på egna iPads: hela rapporten visas när given är spelad. På en delad iPad förblir facit dolt, så att nästa spelare inte ser det. */
    if (online) {
      document.body.classList.add("ch-report");
      if (typeof renderBidHistory === "function") renderBidHistory();
      if (s.revealed && typeof showB4Answer === "function") showB4Answer();
    }
    /* På en delad iPad spelar nästa spelare samma givar, så händerna döljs när spelare 1 är klar. */
    document.body.classList.toggle("ch-cover", !online && cur.p === 0);
    const nb = $("#ch-next");
    nb.textContent = more ? "Nästa giv →" : weekly ? "Se topplistan →" : online ? (ch.status === "done" ? "Se resultatet →" : "Klar – skicka →") : cur.p === 0 ? "Klar – lämna över →" : "Se resultatet →";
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
    if (ch.mode === "weekly") { if (ch.status === "done") { leaveChallenge(true); return root.Tavling.show(); } return playChallenge(id); }
    if (ch.status === "done") { leaveChallenge(true); return showResult(id); }
    if (ch.pair && cur.i + 1 < ch.deals.length) { const i = cur.i + 1; Sync.send("pairnext", { id, i }); return playChallenge(id, i); }
    if (ch.pair) { leaveChallenge(true); return showHub("Klart! Resultatet visas när båda paren har spelat."); }
    if (ch.mode === "online" && nextIndex(ch, cur.p) < 0) { leaveChallenge(true); return showHub(ch.players.some((x) => x.name === "Buddie") && ch.players.length === 2 ? "Klart! Buddie spelar given nu – resultatet visas strax." : "Klart! Resultatet visas när alla har spelat."); }
    if (ch.turn !== cur.p) { leaveChallenge(true); return showPass(id); }
    playChallenge(id);
  };
  $("#ch-pause").onclick = () => { saveProgress(); const id = cur && cur.id; leaveChallenge(true); if (id) showPass(id); else showHub(); };
  addEventListener("pagehide", saveProgress);
  function leaveChallenge(restore) {
    clearInterval(timer); clearInterval(joining);
    if (!cur) return;
    if (cur.pair && typeof leaveRoom === "function") try { leaveRoom(); } catch (e) {}
    cur = null; s.room = "";
    if (typeof stopPlay === "function") try { stopPlay(); } catch (e) {}
    document.body.classList.remove("challenge", "ch-report", "ch-cover");
    $("#ch-next").classList.add("hidden");
    s.deal = null; s.b4data = null;
    { s.name = saved.name; s.count = saved.count || 0; s.seats = saved.seats || []; s.mySeat = saved.mySeat; s.defense = saved.defense; if (saved.topics) s.topics = saved.topics; }
  }

  /* ---------- Resultat ---------- */
  function handHtml(h) {
    return ["S", "H", "D", "C"].map((x) => '<div class="hl">' + SUIT_HTML[x] + " " + (h[x] ? h[x].split("").map(rankTxt).join(" ") : "—") + "</div>").join("");
  }
  /* Samma budruta som vid spelbordet (färger, alert, stopp och tryck för betydelse). fillHistory läser given ur s.deal, så den lånas en stund. */
  function fillBids(el, deal, calls) {
    const keep = { deal: s.deal, view: s.view }, order = ["N", "E", "S", "W"], start = order.indexOf(deal.dealer);
    s.deal = deal; s.view = 0;
    try { fillHistory(el, calls.map((call, n) => ({ call, seat: order[(start + n) % 4] })), false); }
    finally { s.deal = keep.deal; s.view = keep.view; }
  }
  function resRow(name, r, imp, mine, bidKey) {
    const lead = r && r.lead ? SUIT_HTML[r.lead[0]] + rankTxt(r.lead[1]) : "";
    const ct = !r ? "—" : r.call === "PASS" ? "Pass" : callHtml(r.call) + (r.dbl ? " " + r.dbl : "") + " " + SEAT_SV[r.decl];
    const tap = r && bidKey ? ' role="button" tabindex="0" data-bids="' + bidKey + '"' : "";
    return '<div class="rr' + (imp > 0 ? " up" : imp < 0 ? " down" : "") + (tap ? " tap" : "") + '"' + tap + '><span class="rn">' + esc(name) + '</span><span class="rc">' + ct + '</span><span class="ro">' + (r ? overTxt(r) : "") + '</span><span class="rl">' + lead + '</span><span class="rs">' + (r ? signed(r.score) : "") + '</span><span class="ri">' + (imp ? impTxt(imp) : "") + "</span></div>";
  }
  const num = (v) => String(Math.round(v * 10) / 10).replace(".", ",");
  /* IMP alltid med tecken: det den ena får plus får den andra minus */
  const impTxt = (v) => signed(Math.round(v * 10) / 10).replace(".", ",") + " IMP";
  const zoneTxt = (d) => esc(d.id || "") + " · zon " + esc(d.vulnerability) + " · giv " + esc(SEAT_SV[d.dealer] || d.dealer);
  const dayTxt = (t) => new Date(t).toLocaleDateString("sv-SE", { day: "numeric", month: "short" });
  const colHead = '<div class="rr rh"><span class="rn"></span><span class="rc">Kontrakt</span><span class="ro">Res.</span><span class="rl">Utspel</span><span class="rs">Poäng</span><span class="ri"></span></div>';
  /* Spelarnas rader för en giv. När flera människor är med visas Buddie bara på begäran, som jämförelse. */
  let showBuddy = false;
  const shownPlayers = (ch) => ch.players.map((p, k) => k).filter((k) => showBuddy || k !== buddyOut(ch));
  function dealRows(ch, sm, i) {
    const r = sm.rows[i], skip = buddyOut(ch);
    return shownPlayers(ch).map((k) => resRow(ch.players[k].name + (k === skip ? " (jämförelse)" : ""), r.res[k], r.imps[k], true, i + ":" + k)).join("");
  }
  const buddyBtn = (ch) => (buddyOut(ch) < 0 ? "" : '<button type="button" class="ch-ghost buddy-btn" data-buddy aria-pressed="' + showBuddy + '">' + (showBuddy ? "Dölj Buddie" : "Visa Buddie") + "</button>");
  /* view: det som visas på sidan – ett resultat, eller datumlistan mot en motståndare */
  let view = null;
  function paint(title, back, html) {
    document.querySelector("#ch-result .page-title").textContent = title;
    $("#ch-res-back").textContent = back;
    $("#ch-res-body").innerHTML = html;
    root.page("ch-result");
  }
  function showResult(id, from) {
    const ch = Store.get(id); if (!ch) return showHub();
    const sm = summary(ch), names = ch.players.map((p) => p.name), skip = buddyOut(ch);
    const who = names.map((x, k) => k).filter((k) => k !== skip), two = who.length === 2;
    const played = who.filter((k) => ch.results[k].some(Boolean)).length;
    const tag = (k) => ((ch.declined || []).includes(k) ? "avböjde" : ch.results[k].some(Boolean) ? "" : "spelade inte");
    let head;
    if (two) {
      const [A, B] = names;
      head = '<div class="res-top"><div class="rt-p' + (sm.winner === 0 ? " win" : "") + '"><span>' + esc(A) + "</span><b>" + signed(sm.pa - sm.pb) + '</b></div><div class="rt-mid">IMP</div><div class="rt-p' + (sm.winner === 1 ? " win" : "") + '"><b>' + signed(sm.pb - sm.pa) + "</b><span>" + esc(B) + "</span></div></div>";
    } else {
      const order = who.slice().sort((a, b) => ch.results[b].some(Boolean) - ch.results[a].some(Boolean) || sm.totals[b] - sm.totals[a]);
      head = '<ol class="res-rank">' + order.map((k) => "<li" + (sm.winner === k ? ' class="win"' : "") + "><span>" + esc(names[k]) + "</span><b>" + (tag(k) || (sm.totals[k] > 0 ? "+" : "") + num(sm.totals[k]) + " IMP") + "</b></li>").join("") + "</ol>";
    }
    const margin = two ? " vinner med " + num(Math.abs(sm.pa - sm.pb)) + " IMP" : " vinner!";
    const verdict = played < 2 ? "Bara en spelade – utmaningen räknas inte." : sm.winner < 0 ? "Oavgjort!" : esc(names[sm.winner]) + margin;
    const body = sm.rows.map((r, i) => '<div class="res-deal" data-ch="' + esc(id) + '"><div class="rd-head"><span>Giv ' + (i + 1) + " <small>· " + zoneTxt(ch.deals[i]) + '</small></span><button class="rd-look" data-look="' + i + '">Visa buden och sticken</button></div>' + dealRows(ch, sm, i) + "</div>").join("");
    view = { id, from };
    paint(dayTxt(ch.created), from ? "← Datum" : "← Utmana", head + '<p class="res-verdict">' + verdict + "</p>" + buddyBtn(ch) + colHead + body);
    $("#ch-again").classList.toggle("hidden", ch.mode === "online");
    $("#ch-rematch").classList.remove("hidden");
    if (ch.mode === "online" && api.remote) api.remote.seen(id);
  }
  /* En rad per utmaning; ett tryck visar alla givar */
  function dateRow(c, meIdx) {
    const sm = summary(c), w = sm.winner, humans = c.players.length - (buddyOut(c) < 0 ? 0 : 1);
    const counted = c.mode !== "online" || c.counted;
    const out = !counted ? "Räknas inte – bara en spelade" : w < 0 ? "Oavgjort" : w === meIdx ? "Du vann" : esc(c.players[w].name) + " vann";
    const imp = !counted ? "" : meIdx >= 0 && humans > 2 ? signed(Math.round(sm.totals[meIdx] * 10) / 10).replace(".", ",") + " IMP"
      : impTxt(c.mode !== "online" ? Math.abs(sm.pa - sm.pb) : meIdx === 1 ? sm.pb - sm.pa : sm.pa - sm.pb);
    return '<button type="button" class="ch-row ch-opp" data-date="' + esc(c.id) + '"><span><b>' + fmtDate(c.created) + "</b><small>" + out + (imp ? " · " + imp : "") + " · " + (c.deals.length === 1 ? "1 giv" : c.deals.length + " givar") + '</small></span><i aria-hidden="true">›</i></button>';
  }
  /* Alla utmaningar mot en motståndare eller ett sällskap, listade med datum */
  function showOpp(key) {
    const e = standings(api.remote ? api.remote.list() : []).find((x) => x.key === key); if (!e) return showHub();
    const others = e.names.join(", ");
    const stat = (v, t) => '<div class="op-stat"><b>' + v + "</b><small>" + t + "</small></div>";
    let head = '<div class="op-stats">' + stat(e.w, "vinster") + stat(e.d, "oavgjorda") + stat(e.l, "förluster") + "</div>";
    if (e.group) {
      const rank = [["me", "Du"]].concat(e.ids.map((id, i) => [id, e.names[i]])).sort((a, b) => (e.imp[b[0]] || 0) - (e.imp[a[0]] || 0));
      head += '<ol class="res-rank">' + rank.map(([id, n]) => "<li><span>" + esc(n) + "</span><b>" + signed(Math.round((e.imp[id] || 0) * 10) / 10).replace(".", ",") + " IMP</b></li>").join("") + "</ol>";
    } else head += '<p class="res-verdict">Totalt: du ' + impTxt(e.won - e.lost) + ", " + esc(others) + " " + impTxt(e.lost - e.won) + "</p>";
    view = { opp: key };
    paint(others, "← Utmana", head + e.list.map((c) => dateRow(c, c.turn)).join(""));
    $("#ch-again").classList.add("hidden");
    $("#ch-rematch").classList.remove("hidden");
  }
  /* "På samma iPad": statistik per par och deras datumlista */
  const localDone = () => Store.list().filter((c) => c.mode !== "online" && c.status === "done");
  const localKey = (c) => c.players.map((p) => p.name).sort((x, y) => x.localeCompare(y, "sv")).join("\u0000");
  function localStatsHtml() {
    return pairStats(localDone()).map((e) => '<button type="button" class="ch-row ch-opp" data-local="' + esc(e.a + "\u0001" + e.b) + '"><span><b>' + esc(e.a) + " – " + esc(e.b) + "</b><small>" + e.wa + " – " + e.draw + " – " + e.wb + ' (vinster – oavgjorda – vinster)</small></span><i aria-hidden="true">›</i></button>').join("");
  }
  function showLocalPair(key) {
    const k = key.replace("\u0001", "\u0000"), list = localDone().filter((c) => localKey(c) === k);
    if (!list.length) return showHub();
    const e = pairStats(list)[0];
    const stat = (v, t) => '<div class="op-stat"><b>' + v + "</b><small>" + esc(t) + "</small></div>";
    view = { local: key };
    paint(e.a + " – " + e.b, "← Utmana", '<div class="op-stats">' + stat(e.wa, "vinster " + e.a) + stat(e.draw, "oavgjorda") + stat(e.wb, "vinster " + e.b) + "</div>" + list.map((c) => dateRow(c, -1)).join(""));
    $("#ch-again").classList.add("hidden");
    $("#ch-rematch").classList.add("hidden");
  }
  Object.assign(api, { localStatsHtml, showLocalPair });
  const openFrom = (f) => (f.opp ? showOpp(f.opp) : showLocalPair(f.local));
  $("#ch-res-back").onclick = () => (view && view.from ? openFrom(view.from) : showHub());
  $("#ch-again").onclick = () => { // samma givar, omvänd ordning
    const ch = view && Store.get(view.id); if (!ch) return;
    const nc = Store.put(makeChallenge([ch.players[1].name, ch.players[0].name], ch.deals));
    showPass(nc.id);
  };
  $("#ch-rematch").onclick = () => {
    if (view && view.opp) return api.remote.again(view.opp);
    const ch = view && Store.get(view.id); if (!ch) return;
    if (ch.mode === "online") return api.remote.rematch(ch);
    $("#ch-p1").value = ch.players[0].name; $("#ch-p2").value = ch.players[1].name;
    showHub(); $("#ch-new").click();
  };
  const cardTxt = (c) => (c ? SUIT_HTML[c[0]] + rankTxt(c[1]) : "");
  /* En spelares spel stick för stick: utspelet är understruket och det vinnande kortet markerat */
  function playHtml(r) {
    if (!r || r.call === "PASS") return "";
    if (!r.play) return '<p class="note">Spelet sparades inte för den här given.</p>';
    const order = ["N", "E", "S", "W"];
    const rows = unpackPlay(r.play).map((t, n) => "<tr><th>" + (n + 1) + "</th>" + order.map((x) =>
      '<td class="' + (t.lead === x ? "led " : "") + (t.winner === x ? "won" : "") + '">' + cardTxt(t.cards[x]) + "</td>").join("") + "</tr>").join("");
    const rest = r.claim ? '<p class="note">Resten godtogs: ' + (r.claim.side ? "Ö/V" : "N/S") + " tog " + r.claim.n + " stick.</p>" : "";
    return '<table class="pl-tab"><tr><th>Stick</th>' + order.map((x) => "<th>" + SEAT_SV[x] + "</th>").join("") + "</tr>" + rows + "</table>" + rest;
  }
  /* Given med allas budgivning sida vid sida och varje stick under */
  let looking = null;
  function showLook(id, i) {
    const ch = Store.get(id), d = ch.deals[i], cols = shownPlayers(ch).filter((k) => ch.results[k][i]), skip = buddyOut(ch);
    const imp = summary(ch).rows[i].imps;
    looking = { id, i };
    $("#ch-look-body").innerHTML = "<h3>Giv " + (i + 1) + " <small>" + zoneTxt(d) + "</small></h3>" +
      '<div class="dg"><div class="dn">' + handHtml(d.hands.N) + '</div><div class="dw">' + handHtml(d.hands.W) + '</div><div class="dc">N<br>V Ö<br>S</div><div class="de">' + handHtml(d.hands.E) + '</div><div class="ds">' + handHtml(d.hands.S) + "</div></div>" +
      '<div class="look-nav">' + (ch.deals.length > 1 ? '<button type="button" class="look-btn" data-step="-1"' + (i ? "" : " disabled") + ">← Förra given</button>" : "") +
      (skip < 0 ? "" : '<button type="button" class="look-btn" data-buddy>' + (showBuddy ? "Dölj Buddie" : "Visa Buddie") + "</button>") +
      (ch.deals.length > 1 ? '<button type="button" class="look-btn" data-step="1"' + (i < ch.deals.length - 1 ? "" : " disabled") + ">Nästa giv →</button>" : "") + "</div>" +
      '<div class="aucs" style="--n:' + Math.max(1, cols.length) + '">' + cols.map((k) => { const r = ch.results[k][i];
        const ct = r.call === "PASS" ? "Alla passade" : callHtml(r.call) + (r.dbl ? " " + r.dbl : "") + " " + SEAT_SV[r.decl] + " " + overTxt(r);
        return '<div class="auc"><h4>' + esc(ch.players[k].name) + (k === skip ? " <small>(jämförelse)</small>" : "") + "</h4><p>" + ct + " · " + signed(r.score) + (imp[k] === null ? "" : " · <b>" + impTxt(imp[k]) + "</b>") + '</p><div class="bids-one"><div class="auction-history" data-k="' + k + '"></div></div>' + playHtml(r) + "</div>"; }).join("") + "</div>";
    all("#ch-look-body .auction-history").forEach((el) => fillBids(el, d, ch.results[+el.dataset.k][i].bids));
    $("#ch-look").classList.remove("hidden");
  }
  $("#ch-look-body").addEventListener("click", (e) => {
    const t = e.target.closest("[data-step],[data-buddy]"); if (!t || !looking) return;
    if (t.dataset.step) return showLook(looking.id, looking.i + +t.dataset.step);
    showBuddy = !showBuddy; showResult(looking.id, view && view.from); showLook(looking.id, looking.i);
  });
  const chOf = (el) => el.closest("[data-ch]").dataset.ch;
  const look = (row) => showLook(chOf(row), +row.dataset.bids.split(":")[0]);
  $("#ch-res-body").addEventListener("keydown", (e) => {
    const t = e.target.closest("[data-bids]");
    if (t && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); look(t); }
  });
  $("#ch-res-body").addEventListener("click", (e) => {
    const date = e.target.closest("[data-date]"); if (date) return showResult(date.dataset.date, view && (view.opp ? { opp: view.opp } : { local: view.local }));
    if (e.target.closest("[data-buddy]")) { showBuddy = !showBuddy; return showResult(view.id, view.from); }
    const row = e.target.closest("[data-bids]"); if (row) return look(row);
    const t = e.target.closest("[data-look]"); if (t) showLook(chOf(t), +t.dataset.look);
  });
  $("#ch-look").onclick = (e) => { if (e.target.id === "ch-look" || e.target.id === "ch-look-close") $("#ch-look").classList.add("hidden"); };
})(typeof window !== "undefined" ? window : this);
