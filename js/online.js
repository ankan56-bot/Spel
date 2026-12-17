/* Konto och utmaningar mellan två iPads via Firebase (e-postinloggning + Firestore, se firestore.rules).
   users/{uid}             = { name, code, played:[givnummer] }
   players/{uid}           = { name }   – spelarlistan
   challenges/{id}         = { v:2, created, deadline, uids[1–4], names[], buddy, deals, r0–r3, rb }
   deals och r* är JSON-text (Firestore tillåter inte listor i listor), r* kan också vara "no" (avböjt).
   Varje spelare får bara skriva sitt eget r; utmanaren skriver Buddies (rb) en gång. */
(function () {
  "use strict";
  const root = window;
  const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  const DAY = 24 * 60 * 60 * 1000;
  const $ = (q) => document.querySelector(q);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const count = (r) => r.filter(Boolean).length;

  const subs = [], tell = () => subs.forEach((f) => { try { f(); } catch (e) { console.warn(e); } });
  let fs, db, uid, fbAuth, au, email = "", me = null, players = [], starting = null, note = "", listNote = "", query = "";
  const picked = new Set(), BUDDIE = "buddie"; // valda motståndare till nästa utmaning
  const items = {}, raw = {}; // id → utmaning i samma form som de lokala, och serverns dokument

  /* Egna resultat sparas också på iPaden, så att de kan skickas om nätet saknas just då. */
  const KEY = "spel-online-mina";
  const mine = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } };
  const keep = (id, r) => { const o = mine(); o[id] = r; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };
  const forget = (id) => { const o = mine(); delete o[id]; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };

  const limit = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("servern svarar inte")), 15000))]);
  function start() {
    if (starting) return starting;
    starting = limit((async () => {
      const [{ firebaseConfig }, app, auth, store] = await Promise.all([
        import("./firebase-config.js"), import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js"), import(SDK + "firebase-firestore.js")]);
      fs = store;
      const a = app.getApps()[0] || app.initializeApp(firebaseConfig);
      fbAuth = auth; au = auth.getAuth(a);
      if (au.authStateReady) await au.authStateReady(); // behåll den sparade inloggningen
      db = fs.getFirestore(a);
      const user = au.currentUser; // inget konto skapas förrän man väljer att göra ett
      if (!user) return signedOut();
      uid = user.uid; email = user.email || "";
      const u = await fs.getDoc(fs.doc(db, "users", uid));
      if (u.exists()) listen(u.data());
      else if (email) await createProfile(email.split("@")[0].slice(0, 20));
      if (!email) signedOut(); // gammalt anonymt konto: vänkod och vänner följer med när man skapar användare
    })()).catch((e) => { starting = null; throw e; });
    return starting;
  }
  function fail(what) { return (e) => { console.warn(what, e); note = what + " (" + (e.code || e.message || e) + ")"; draw(); }; }

  function listen(profile) {
    if (me) return;
    me = profile;
    if (email) signedIn();
    fs.onSnapshot(fs.doc(db, "users", uid), (d) => { if (d.exists()) { me = d.data(); if (email) signedIn(); } }, fail("Kunde inte läsa kontot"));
    fs.onSnapshot(fs.query(fs.collection(db, "challenges"), fs.where("uids", "array-contains", uid)), (q) => {
      const seen = new Set();
      q.docs.forEach((d) => { seen.add(d.id); raw[d.id] = d.data(); take(d.id, raw[d.id]); });
      Object.keys(items).forEach((id) => { if (!seen.has(id)) { delete items[id]; delete raw[id]; forget(id); } });
      draw(); badge();
    }, fail("Kunde inte läsa utmaningarna"));
  }

  /* Spelarlistan: alla med konto, bara namnet (players/{uid}). */
  let listed = false, shownName = "";
  const LIST_HELP = "Spelarlistan är inte påslagen ännu (databasreglerna behöver uppdateras).";
  function publish() {
    if (!email || !me) return;
    if (shownName !== me.name) { shownName = me.name; fs.setDoc(fs.doc(db, "players", uid), { name: me.name }).catch((e) => { shownName = ""; console.warn("players", e); }); }
    if (listed) return;
    listed = true;
    fs.onSnapshot(fs.collection(db, "players"), (q) => {
      listNote = "";
      players = q.docs.filter((d) => d.id !== uid).map((d) => ({ uid: d.id, name: d.data().name })).sort((x, y) => x.name.localeCompare(y.name, "sv"));
      draw(); tell();
    }, (e) => { console.warn("players", e); listed = false; listNote = e.code === "permission-denied" ? LIST_HELP : "Kunde inte läsa spelarlistan."; draw(); });
  }

  /* Utmaningen: uids = människorna (den första utmanar), r0–r3 deras resultat ("no" = avböjt), rb = Buddies. */
  function take(id, d) {
    if (d.pair) return takePair(id, d);
    const p = d.uids.indexOf(uid), deals = items[id] ? items[id].deals : JSON.parse(d.deals), n = deals.length;
    const parse = (t) => { try { const r = t && t !== "no" ? JSON.parse(t) : null; return r || Array(n).fill(null); } catch (e) { return Array(n).fill(null); } };
    const results = d.uids.map((_, k) => parse(d["r" + k]));
    const declined = d.uids.map((_, k) => k).filter((k) => d["r" + k] === "no");
    const local = mine()[id];
    if (local && !declined.includes(p) && count(local) > count(results[p])) { results[p] = local; send(id, p, local); }
    const names = d.names.slice();
    if (d.buddy) { names.push("Buddie"); results.push(parse(d.rb)); }
    const full = (r) => count(r) === n;
    const ref = d.buddy && d.uids.length > 1 ? d.uids.length : -1; // Buddie som jämförelse: ingen väntar på honom
    const done = Date.now() > d.deadline || results.every((r, k) => k === ref || declined.includes(k) || full(r));
    const finished = !done ? 0 : Math.min(d.deadline, Math.max(d.created, ...results.flat().filter(Boolean).map((r) => r.at || 0)));
    const ch = items[id] || { id, mode: "online" };
    Object.assign(ch, { v: d.v, created: d.created, deadline: d.deadline, uids: d.uids, buddy: !!d.buddy, declined, deals,
      players: names.map((x) => ({ name: x })), results, turn: p, finished,
      counted: results.filter((r, k) => r.some(Boolean) && !(d.buddy && d.uids.length > 1 && k === d.uids.length)).length > 1,
      status: done ? "done" : declined.includes(p) ? "no" : full(results[p]) ? "waiting" : "p1" });
    items[id] = ch;
    if (d.buddy && p === 0 && full(results[0]) && !d.rb) buddyPlay(ch);
  }
  /* Par mot par: uids = [jag, partner, motståndare, motståndare]. Paren är 0–1 och 2–3, jämn plats sitter Syd och sparar parets resultat.
     Utmaningen visas som två "spelare" (paren) plus Buddie-paret som jämförelse. */
  function takePair(id, d) {
    const at = d.uids.indexOf(uid), p = at >> 1, deals = items[id] ? items[id].deals : JSON.parse(d.deals), n = deals.length;
    const parse = (t) => { try { const r = t && t !== "no" ? JSON.parse(t) : null; return r || Array(n).fill(null); } catch (e) { return Array(n).fill(null); } };
    const results = [parse(d.r0), parse(d.r2)];
    const declined = [0, 1].filter((k) => d["r" + 2 * k] === "no" || d["r" + (2 * k + 1)] === "no");
    const local = mine()[id + "@" + uid]; // kopian är per konto: båda paren kan ha använt samma enhet
    if (local && at === 2 * p && !declined.includes(p) && count(local) > count(results[p])) { results[p] = local; send(id, at, local); }
    const names = [d.names[0] + " & " + d.names[1], d.names[2] + " & " + d.names[3], "Buddie"];
    results.push(parse(d.rb));
    const full = (r) => count(r) === n;
    const done = Date.now() > d.deadline || [0, 1].every((k) => declined.includes(k) || full(results[k]));
    const finished = !done ? 0 : Math.min(d.deadline, Math.max(d.created, ...results.flat().filter(Boolean).map((r) => r.at || 0)));
    const ch = items[id] || { id, mode: "online", pair: true };
    Object.assign(ch, { v: d.v, created: d.created, deadline: d.deadline, uids: [d.uids[0] + "&" + d.uids[1], d.uids[2] + "&" + d.uids[3]], members: d.uids,
      me: d.names[at], partner: d.names[at ^ 1], seat: at % 2 ? "N" : "S", at, buddy: true, declined, deals,
      players: names.map((x) => ({ name: x })), results, turn: p, finished, counted: full(results[0]) || full(results[1]) ? results.slice(0, 2).every((r) => r.some(Boolean)) : false,
      status: done ? "done" : declined.includes(p) ? "no" : full(results[p]) ? "waiting" : "p1" });
    items[id] = ch;
    if (at === 0 && full(results[0]) && !d.rb) buddyPlay(ch);
  }
  function send(id, p, results) {
    return fs.updateDoc(fs.doc(db, "challenges", id), { ["r" + p]: JSON.stringify(results) }).then(() => true, (e) => { fail("Resultatet kunde inte skickas, försöker igen nästa gång")(e); return false; });
  }

  /* Buddie spelar given på utmanarens enhet, i bakgrunden, när utmanaren själv har spelat. */
  const buddyBusy = new Set();
  let buddyQueue = Promise.resolve();
  function buddyPlay(ch) {
    if (buddyBusy.has(ch.id)) return;
    buddyBusy.add(ch.id);
    buddyQueue = buddyQueue.then(async () => {
      const out = [];
      for (const deal of ch.deals) {
        const bids = window.botAuction(deal);
        if (!bids) throw new Error("budmotorn kunde inte bjuda given");
        const res = Engine.finalContract(bids) ? await window.simulateDeal(deal, bids) : { call: "PASS", dbl: "", decl: "", tricks: 0, lead: null };
        res.bids = bids.map((b) => b.call); res.score = Challenge.nsScore(deal, res); res.at = Date.now();
        out.push(res);
      }
      await fs.updateDoc(fs.doc(db, "challenges", ch.id), { rb: JSON.stringify(out) });
    }).catch((e) => { buddyBusy.delete(ch.id); fail("Buddie kunde inte spela given")(e); });
  }

  /* Sedda resultat (för siffran på Utmana) */
  const SEEN = "spel-sedda";
  const seenList = () => read(SEEN, []);

  Challenge.remote = {
    get: (id) => items[id] || null,
    put(c) {
      if (c.pair && c.at !== 2 * c.turn) return c; // i ett par sparar den som sitter Syd
      keep(c.pair ? c.id + "@" + uid : c.id, c.results[c.turn]);
      const sent = send(c.id, c.pair ? c.at : c.turn, c.results[c.turn]);
      if (window.Push && count(c.results[c.turn]) === c.deals.length) sent.then((ok) => ok && c.uids.forEach((u, k) => {
        if (k !== c.turn && !c.declined.includes(k)) String(u).split("&").forEach((id) => Push.notify([id], count(c.results[k]) === c.deals.length ? "result" : "turn"));
      }));
      return c;
    },
    hubOpened() { note = ""; draw(); start().then(draw, fail("Ingen kontakt med servern")); },
    seen(id) { const l = seenList(); if (!l.includes(id)) { write(SEEN, l.concat(id).slice(-200)); badge(); } },
    list: () => Object.values(items),
    again(key) { // utmana samma motståndare eller sällskap igen
      const e = Challenge.standings(Object.values(items)).find((x) => x.key === key);
      if (!e) return;
      if (e.pair) this.rematch(e.list[0]); else challenge(e.ids);
    },
    rematch(ch) { if (ch.pair) return pairChallenge([ch.members[ch.at ^ 1]].concat(ch.members.filter((u, k) => k >> 1 !== ch.turn))); const who = ch.uids.filter((u, k) => k !== ch.turn); challenge(who.length ? who : [BUDDIE]); },
  };

  /* ---------- Konton och nya utmaningar ---------- */
  const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => ABC[n % ABC.length]).join("");
  async function createProfile(name) {
    for (let tries = 0; tries < 5; tries++) {
      const code = newCode();
      const ok = await limit(fs.runTransaction(db, async (t) => {
        const ref = fs.doc(db, "codes", code);
        if ((await t.get(ref)).exists()) return false;
        t.set(ref, { uid, name });
        t.set(fs.doc(db, "users", uid), { name, code });
        return true;
      }));
      if (ok) return listen({ name, code });
    }
    throw new Error("kunde inte skapa kontot, försök igen");
  }
  const DURATION = 2 * DAY;
  const nameOf = (id) => (players.find((p) => p.uid === id) || {}).name || Object.values(items).map((c) => c.players[c.uids.indexOf(id)]).filter(Boolean).map((p) => p.name)[0] || "Spelare";
  let busy = false;
  async function challenge(ids) {
    if (busy || !ids.length) return;
    busy = true;
    try {
      await start();
      const deals = await Challenge.pickDeals(), now = Date.now(), humans = ids.filter((x) => x !== BUDDIE);
      const ref = fs.doc(fs.collection(db, "challenges"));
      const data = { v: 2, created: now, deadline: now + DURATION, uids: [uid].concat(humans), names: [me.name].concat(humans.map(nameOf)),
        buddy: true /* motståndare ensam, annars jämförelse */, deals: JSON.stringify(deals), r0: "", r1: "", r2: "", r3: "", rb: "" };
      await limit(fs.setDoc(ref, data));
      if (window.Push) Push.notify(humans, "challenge");
      picked.clear(); raw[ref.id] = data;
      take(ref.id, data);
      Challenge.showPass(ref.id);
    } catch (e) {
      fail("Kunde inte starta utmaningen")(e.code === "permission-denied" ? new Error("databasreglerna behöver uppdateras") : e);
      Challenge.showHub();
    } finally { busy = false; }
  }

  /* Ny par mot par: others = [partner, motståndare, motståndare] */
  async function pairChallenge(others) {
    if (busy || new Set(others).size !== 3) return;
    busy = true;
    try {
      await start();
      const deals = await Challenge.pickDeals(), now = Date.now();
      const ref = fs.doc(fs.collection(db, "challenges"));
      const data = { v: 2, pair: true, created: now, deadline: now + DURATION, uids: [uid].concat(others), names: [me.name].concat(others.map(nameOf)),
        buddy: true, deals: JSON.stringify(deals), r0: "", r1: "", r2: "", r3: "", rb: "" };
      await limit(fs.setDoc(ref, data));
      if (window.Push) Push.notify(others, "challenge");
      raw[ref.id] = data; take(ref.id, data);
      Challenge.showPass(ref.id);
    } catch (e) {
      fail("Kunde inte starta par mot par")(e); Challenge.showHub();
    } finally { busy = false; }
  }
  const pairPick = ["", "", ""];
  let newMode = "solo"; // Ny utmaning: "solo" (själv) eller "pair" (par mot par)
  function showNew() {
    if (!$("#new-solo")) return;
    $("#new-solo").classList.toggle("hidden", newMode !== "solo");
    $("#on-pair").classList.toggle("hidden", newMode !== "pair");
    document.querySelectorAll("#on-friends [data-new]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.new === newMode));
  }
  function drawPair() {
    const box = $("#on-pair"); if (!box) return;
    const label = ["Din partner", "Motståndare 1", "Motståndare 2"];
    box.innerHTML = '<p class="note">Ni två mot ett annat par, 5 givar. Partners måste vara online samtidigt, men paren kan spela vid olika tider. Buddie-paret visas som jämförelse.</p>' +
      (players.length < 3 ? '<p class="note">Det behövs minst tre andra spelare med konto.</p>' : label.map((t, i) => (i < 2 ? "<h3>" + (i ? "2. Motståndarparet" : "1. Ert par") + "</h3>" : "") + '<div class="field pair-field"><label for="pair-' + i + '">' + t + '</label><select id="pair-' + i + '" data-pair="' + i + '"><option value="">Välj …</option>' +
        players.map((p) => '<option value="' + esc(p.uid) + '"' + (pairPick[i] === p.uid ? " selected" : "") + (pairPick.some((v, k) => k !== i && v === p.uid) ? " disabled" : "") + ">" + esc(p.name) + "</option>").join("") + "</select></div>").join("") +
        '<button type="button" class="primary" id="pair-go"' + (pairPick.every(Boolean) ? "" : " disabled") + ">Utmana paret</button>");
  }

  /* ---------- Konto: alias, e-post och lösenord ----------
     Ett gammalt anonymt konto kopplas till e-posten, så att uid, vänkod, vänner och utmaningar följer med. */
  const ERR = {
    "auth/email-already-in-use": "det finns redan ett konto med den adressen – välj Logga in",
    "auth/invalid-email": "e-postadressen ser fel ut",
    "auth/missing-email": "skriv din e-postadress",
    "auth/weak-password": "lösenordet behöver minst 6 tecken",
    "auth/invalid-credential": "fel e-post eller lösenord",
    "auth/too-many-requests": "för många försök, vänta en stund",
    "auth/operation-not-allowed": "inloggning med e-post är inte påslagen i Firebase",
    "auth/network-request-failed": "ingen kontakt med servern",
  };
  const ACC = "spel-konto";
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let account = read(ACC, null); // { uid, alias } – visas direkt, även innan servern har svarat
  let mode = "login", msg = "", registering = false;

  /* Spelade givar: sparas på kontot (users/{uid}.played) och på enheten. */
  const played = new Set();
  const playedKey = () => "spel-spelade-" + (account ? account.uid : "");
  if (account) read(playedKey(), []).forEach((id) => played.add(id));
  function upload(ids) {
    if (db && email && ids.length) fs.updateDoc(fs.doc(db, "users", uid), { played: fs.arrayUnion(...ids) }).catch((e) => console.warn("Kunde inte spara spelade givar", e));
  }
  function signedIn() {
    if (registering) return;
    const fresh = !account || account.uid !== uid;
    account = { uid, alias: me.name }; write(ACC, account);
    if (fresh) { played.clear(); read(playedKey(), []).forEach((id) => played.add(id)); }
    const server = new Set(me.played || []);
    server.forEach((id) => played.add(id));
    write(playedKey(), [...played]);
    upload([...played].filter((id) => !server.has(id))); // det som spelats utan nät
    publish();
    drawHome(); badge(); tell();
  }
  function signedOut() {
    if (registering) return;
    account = null; played.clear();
    try { localStorage.removeItem(ACC); } catch (e) {}
    drawHome(); badge(); tell();
  }
  root.Account = {
    loggedIn: () => !!account,
    has: (id) => !!account && played.has(id),
    markPlayed(deal) {
      const id = deal && deal.id;
      if (!account || !id || played.has(id)) return;
      played.add(id); write(playedKey(), [...played]); upload([id]);
    },
  };

  /* Röd siffra på Utmana: din tur, eller ett nytt resultat som du inte har tittat på */
  const fresh = (c, seen) => c.v > 1 && c.status === "done" && c.counted && !seen.includes(c.id) && count(c.results[c.turn]) > 0;
  function badge() {
    const seen = seenList();
    const n = account ? Object.values(items).filter((c) => (c.status === "p1" && c.deadline > Date.now()) || fresh(c, seen)).length : 0;
    const b = $("#utmana-badge");
    b.textContent = n; b.classList.toggle("hidden", !n);
    b.setAttribute("aria-label", n + " saker väntar på Utmana");
  }

  /* ---------- Förstasidan: välkommen eller inloggning ---------- */
  let drawn = "", wantRoom = !!$("#room").value || /[?&]bjud=/.test(location.search);
  const input = (id, label, type, auto, extra) => '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" type="' + type + '" autocomplete="' + auto + '"' + (extra || "") + "></div>";
  function drawHome() {
    const open = !!account;
    ["#go-room", "#go-utmana", "#go-tavling"].forEach((q) => {
      const b = $(q), small = b.querySelector("small");
      if (!small.dataset.text) small.dataset.text = small.textContent;
      b.disabled = !open; b.classList.toggle("locked", !open);
      small.textContent = open ? small.dataset.text : "Logga in för att spela";
    });
    const box = $("#home-account"), state = open ? "in:" + account.alias : mode;
    if (state !== drawn) {
      drawn = state;
      if (open) box.innerHTML = '<p class="welcome">Välkommen <b>' + esc(account.alias) + '</b></p><button type="button" class="acc-link" id="acc-logout">Logga ut</button>';
      else {
        const create = mode === "create";
        box.innerHTML = '<form class="panel acc-form' + (create ? " create" : "") + '" novalidate><h2>' + (create ? "Skapa ny användare" : "Logga in") + '</h2><div class="acc-fields">' +
          (create ? input("acc-alias", "Namn (alias)", "text", "nickname", ' maxlength="20"') : "") +
          input("acc-mail", "E-post", "email", create ? "email" : "username", ' autocapitalize="off"') +
          input("acc-pw", create ? "Lösenord (minst 6 tecken)" : "Lösenord", "password", create ? "new-password" : "current-password") +
          '<button type="submit" class="primary">' + (create ? "Skapa användare" : "Logga in") + "</button></div>" +
          '<div class="acc-links">' + (create ? '<button type="button" class="acc-link" data-mode="login">← Jag har redan ett konto</button>'
            : '<button type="button" class="acc-link" id="acc-reset">Glömt lösenord?</button><button type="button" class="acc-link" data-mode="create">Skapa ny användare</button>') +
          '</div><p class="note warn-msg" id="acc-msg" aria-live="polite"></p></form>';
      }
    }
    if ($("#acc-msg")) $("#acc-msg").textContent = msg || (wantRoom ? "Logga in för att gå med i rummet." : "");
    if (open && wantRoom) { wantRoom = false; $("#go-room").click(); } // QR-länk till ett rum eller en delad inbjudan
  }
  const val = (id) => ($("#" + id) ? $("#" + id).value.trim() : "");
  function busyForm(on) { document.querySelectorAll("#home-account button").forEach((b) => { b.disabled = on; }); }
  async function submit(what) {
    const alias = val("acc-alias"), mail = val("acc-mail"), pw = $("#acc-pw").value;
    if (what === "create" && !alias) throw new Error("skriv ett namn (alias)");
    if (!mail) throw new Error("skriv din e-postadress");
    if (what !== "reset" && !pw) throw new Error("skriv ett lösenord");
    await start();
    if (what === "reset") {
      await limit(fbAuth.sendPasswordResetEmail(au, mail));
      msg = "Om det finns ett konto får du ett mejl om nytt lösenord. Titta även i skräpposten.";
    } else if (what === "login") {
      await limit(fbAuth.signInWithEmailAndPassword(au, mail, pw));
      location.reload(); // enklast: börja om som den inloggade spelaren
    } else {
      registering = true;
      try {
        const old = au.currentUser;
        const cred = old
          ? await limit(fbAuth.linkWithCredential(old, fbAuth.EmailAuthProvider.credential(mail, pw)))
          : await limit(fbAuth.createUserWithEmailAndPassword(au, mail, pw));
        uid = cred.user.uid; email = mail;
        if (!me) await createProfile(alias);
        else {
          await limit(fs.updateDoc(fs.doc(db, "users", uid), { name: alias }));
          await limit(fs.setDoc(fs.doc(db, "codes", me.code), { uid, name: alias }));
          me = Object.assign({}, me, { name: alias });
        }
      } finally { registering = false; }
      if (me) signedIn();
    }
  }
  function run(what) {
    msg = ""; drawHome(); busyForm(true);
    submit(what).catch((e) => { msg = "Det gick inte: " + (ERR[e.code] || e.message); })
      .then(() => { busyForm(false); drawHome(); });
  }
  $("#home-account").addEventListener("submit", (e) => { e.preventDefault(); run(mode === "create" ? "create" : "login"); });
  $("#home-account").addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.mode) {
      const mail = val("acc-mail");
      mode = t.dataset.mode; msg = ""; drawHome();
      $("#acc-mail").value = mail;
    } else if (t.id === "acc-reset") run("reset");
    else if (t.id === "acc-logout") {
      t.disabled = true;
      start().then(() => window.Push && limit(Push.forget()).catch((er) => console.warn("push", er))).then(() => fbAuth.signOut(au)).then(() => {
        try { localStorage.removeItem(ACC); localStorage.removeItem(KEY); } catch (er) {}
        location.reload();
      }, () => { t.disabled = false; t.textContent = "Kunde inte logga ut – försök igen"; });
    }
  });

  /* ---------- Utmana-sidan ---------- */
  const fmtLeft = (ms) => { const h = Math.floor(ms / 3600000); return h >= 1 ? h + " tim kvar" : Math.max(1, Math.ceil(ms / 60000)) + " min kvar"; };
  const isRef = (c, k) => k === Challenge.buddyOut(c);
  const others = (c) => c.players.filter((p, k) => k !== c.turn && !isRef(c, k)).map((p) => p.name).join(", ");
  function row(c, seen) {
    const left = c.deadline - Date.now(), played = count(c.results[c.turn]);
    let text, btn = "";
    if (c.status === "done") {
      if (!c.counted) text = "Räknas inte – bara en spelade";
      else {
        const sm = Challenge.summary(c), w = sm.winner;
        text = (fresh(c, seen) ? "<b>Nytt resultat</b> · " : "") + (w < 0 ? "Oavgjort" : w === c.turn ? "Du vann" : esc(c.players[w].name) + " vann");
        btn = '<button type="button" data-res="' + c.id + '">Resultat</button>';
      }
      btn += '<button type="button" class="ch-ghost" data-again="' + c.id + '">Utmana igen</button>';
    } else if (c.status === "no") text = "Du avböjde";
    else if (c.status === "waiting") {
      const wait = c.players.filter((p, k) => k !== c.turn && !isRef(c, k) && !c.declined.includes(k) && count(c.results[k]) < c.deals.length).map((p) => p.name);
      text = (wait.join() === "Buddie" ? "Buddie spelar given …" : "Väntar på " + esc(wait.join(", ")) + " · " + fmtLeft(left));
    } else {
      text = "<b>Din tur</b> · " + fmtLeft(left) + (left < DAY ? " – glöm inte att spela!" : "");
      btn = (c.turn > 0 && !played ? '<button type="button" class="ch-ghost" data-no="' + c.id + '">Avböj</button>' : "") +
        '<button type="button" class="primary" data-play="' + c.id + '">' + (played ? "Fortsätt" : "Spela") + "</button>";
    }
    const title = c.pair ? "Par: du och " + c.partner + " mot " + others(c) : "Mot " + others(c);
    return '<div class="ch-row"><div><b>' + esc(title) + "</b><small>" + text + '</small></div><div class="ch-row-btns">' + btn + "</div></div>";
  }
  const many = (n, one, more) => n + " " + (n === 1 ? one : more);
  let tab = "one"; // Din ställning: "one" = en mot en, "group" = flera spelare
  function playerRows() {
    const full = picked.size >= 3, q = query.trim().toLocaleLowerCase("sv");
    // utan sökord visas Buddie, valda och tidigare motståndare; * visar alla
    const known = new Set(Object.values(items).flatMap((c) => c.uids));
    const list = [{ uid: BUDDIE, name: "Buddie (datorn)" }].concat(players).filter((p) => q === "*" || (q ? p.name.toLocaleLowerCase("sv").includes(q) : p.uid === BUDDIE || picked.has(p.uid) || known.has(p.uid)));
    return list.map((p) => {
      const on = picked.has(p.uid);
      return '<div class="ch-row"><div><b>' + esc(p.name) + '</b></div><div class="ch-row-btns"><button type="button" class="on-pick' + (on ? " on" : "") + '" data-pick="' + esc(p.uid) + '" aria-pressed="' + on + '"' + (!on && full ? " disabled" : "") + ">" + (on ? "✓ Vald" : "Välj") + "</button></div></div>";
    }).join("") + (!q ? '<p class="note">Sök på namn, eller skriv * för att se alla.</p>' : "") || '<p class="note">Ingen spelare heter så.</p>';
  }
  function drawPlayers() {
    const box = $("#on-players"); if (!box) return;
    box.innerHTML = playerRows();
    const go = $("#on-go");
    go.disabled = !picked.size; go.textContent = picked.size ? "Utmana " + (picked.size + 1 > 2 ? "(" + (picked.size + 1) + " spelare)" : "") : "Välj vem du vill utmana";
  }
  function draw() {
    const box = $("#on-friends");
    if (!box || $("#utmana").classList.contains("hidden")) return;
    if (!$("#on-search")) box.innerHTML = '<h2>Ny utmaning</h2><div class="ch-tabs">' + [["solo", "Själv"], ["pair", "Par mot par"]].map(([id, t]) => '<button type="button" class="ch-tab" data-new="' + id + '" aria-pressed="' + (newMode === id) + '">' + t + "</button>").join("") + '</div><div id="new-solo"><p class="note">5 givar. Välj upp till tre motståndare, eller Buddie ensam. Alla har 48 timmar på sig.</p><input id="on-search" type="search" placeholder="Sök spelare (* visar alla)" autocomplete="off" aria-label="Sök spelare"><div id="on-players" class="on-players"></div><button type="button" class="primary" id="on-go">Utmana</button></div><div id="on-pair"></div><p class="note warn-msg" id="on-note" aria-live="polite"></p>';
    $("#on-search").value = query;
    showNew();
    drawPlayers(); drawPair();
    $("#on-note").textContent = note || listNote || (me ? "" : "Kontaktar servern …");

    const seen = seenList(), all = Object.values(items).sort((a, b) => b.created - a.created);
    all.forEach((c) => { if (raw[c.id]) take(c.id, raw[c.id]); }); // tiden kan ha gått ut
    const open = all.filter((c) => c.status !== "done" && c.status !== "no").sort((a, b) => (a.status === "p1" ? 0 : 1) - (b.status === "p1" ? 0 : 1));
    const done = all.filter((c) => c.status === "done");
    const part = (title, list) => (list.length ? '<div class="on-part"><h2>' + title + "</h2>" + list.map((c) => row(c, seen)).join("") + "</div>" : "");
    const mine = open.filter((c) => c.status === "p1"), theirs = open.filter((c) => c.status !== "p1");
    $("#on-list").innerHTML = part("Din tur", mine) + part("Väntar på motståndaren", theirs) || (Challenge.Store.list().some((c) => c.mode !== "online" && c.status !== "done") ? "" : '<h2>Pågående utmaningar</h2><p class="note">Inga</p>');
    // Vinster och förluster mot varje motståndare och sällskap, och på samma iPad. Ett tryck visar datumlistan.
    const st = Challenge.standings(done), shown = st.filter((e) => (tab === "pair" ? e.pair : !e.pair && e.group === (tab === "group"))), local = Challenge.localStatsHtml();
    const tabBtn = (id, label) => '<button type="button" class="ch-tab" data-tab="' + id + '" aria-pressed="' + (tab === id) + '">' + label + "</button>";
    const rows = () => shown.map((e) => {
      const news = e.list.some((c) => c.counted && fresh(c, seen));
      const mine = e.imp.me || 0, v = Math.round((e.group ? mine : e.won - e.lost) * 10) / 10, imp = (v > 0 ? "+" : v < 0 ? "−" : "") + String(Math.abs(v)).replace(".", ",") + " IMP";
      return '<button type="button" class="ch-row ch-opp" data-opp="' + esc(e.key) + '"><span><b>' + esc((e.pair ? e.own + " mot " : "") + e.names.join(", ")) + "</b><small>" + (news ? "<b>Nytt resultat</b> · " : "") + many(e.w, "vinst", "vinster") + " · " + many(e.d, "oavgjord", "oavgjorda") + " · " + many(e.l, "förlust", "förluster") + " · " + imp + '</small></span><i aria-hidden="true">›</i></button>';
    }).join("") || '<p class="note">Inga utmaningar ' + (tab === "group" ? "med flera spelare" : tab === "pair" ? "par mot par" : "en mot en") + " ännu.</p>";
    $("#on-stats").innerHTML = '<h2>Din ställning mot andra</h2><div class="ch-tabs">' + tabBtn("one", "En mot en") + tabBtn("group", "Flera spelare") + tabBtn("pair", "Par mot par") + tabBtn("local", "På samma iPad") + "</div>" +
      (tab === "local" ? local || '<p class="note">Inga avslutade utmaningar på den här iPaden ännu.</p>' : rows());
  }

  $("#utmana").addEventListener("change", (e) => { const i = e.target.dataset && e.target.dataset.pair; if (i != null && e.target.tagName === "SELECT") { pairPick[+i] = e.target.value; drawPair(); } });
  $("#utmana").addEventListener("input", (e) => { if (e.target.id === "on-search") { query = e.target.value; drawPlayers(); } });
  $("#utmana").addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    const d = t.dataset;
    if (d.new) { newMode = d.new; return showNew(); }
    if (t.id === "pair-go") { t.disabled = true; t.textContent = "Laddar …"; return pairChallenge(pairPick.slice()); }
    if (d.opp) Challenge.showOpp(d.opp);
    else if (d.local) Challenge.showLocalPair(d.local);
    else if (d.tab) { tab = d.tab; draw(); }
    else if (d.pick) { // Buddie spelar man mot ensam; med andra visas Buddie bara som jämförelse
      if (picked.has(d.pick)) picked.delete(d.pick);
      else { if (d.pick === BUDDIE) picked.clear(); else picked.delete(BUDDIE); if (picked.size < 3) picked.add(d.pick); }
      drawPlayers(); }
    else if (t.id === "on-go") { note = ""; t.disabled = true; t.textContent = "Laddar …"; challenge([...picked]); }
    else if (d.play) Challenge.showPass(d.play);
    else if (d.res) Challenge.showResult(d.res);
    else if (d.again) { note = ""; t.disabled = true; t.textContent = "Laddar …"; Challenge.remote.rematch(items[d.again]); }
    else if (d.no) {
      if (!d.sure) { t.dataset.sure = "1"; t.textContent = "Säker?"; return; }
      fs.updateDoc(fs.doc(db, "challenges", d.no), { ["r" + (items[d.no].pair ? items[d.no].at : items[d.no].turn)]: "no" }).catch(fail("Kunde inte avböja"));
    }
  });

  /* Det som js/together.js behöver av kontot och databasen. */
  root.Online = { ctx: () => ({ fs, db, uid, me, players, loggedIn: !!account && !!email }), subscribe(f) { subs.push(f); f(); } };

  drawHome();
  start().catch((e) => console.warn("Ingen kontakt med servern", e));
})();
