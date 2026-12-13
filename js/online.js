/* Konto och utmaningar mellan två iPads via Firebase (e-postinloggning + Firestore, se firestore.rules).
   users/{uid}             = { name, code, played:[givnummer] }
   users/{uid}/friends/{f} = { name, code }
   codes/{vänkod}          = { uid, name }
   challenges/{id}         = { v, created, deadline, uids[2], names[2], codes[2], deals, r0, r1 }
   deals, r0 och r1 är JSON-text (Firestore tillåter inte listor i listor). Varje spelare får bara skriva sitt eget r. */
(function () {
  "use strict";
  const root = window;
  const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  const DAY = 24 * 60 * 60 * 1000;
  const $ = (q) => document.querySelector(q);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const empty = () => Array(Challenge.N_DEALS).fill(null);
  const count = (r) => r.filter(Boolean).length;

  let fs, db, uid, fbAuth, au, email = "", me = null, friends = [], starting = null, note = "";
  const items = {}; // id → utmaning i samma form som de lokala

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
    fs.onSnapshot(fs.collection(db, "users", uid, "friends"), (q) => {
      friends = q.docs.map((d) => Object.assign({ uid: d.id }, d.data())).sort((x, y) => x.name.localeCompare(y.name, "sv"));
      draw();
    }, fail("Kunde inte läsa vänlistan"));
    fs.onSnapshot(fs.query(fs.collection(db, "challenges"), fs.where("uids", "array-contains", uid)), (q) => {
      const seen = new Set();
      q.docs.forEach((d) => { seen.add(d.id); take(d.id, d.data()); });
      Object.keys(items).forEach((id) => { if (!seen.has(id)) { delete items[id]; forget(id); } });
      draw(); badge();
    }, fail("Kunde inte läsa utmaningarna"));
  }

  function take(id, d) {
    const p = d.uids.indexOf(uid);
    const results = [d.r0, d.r1].map((t) => { try { return t ? JSON.parse(t) : empty(); } catch (e) { return empty(); } });
    const local = mine()[id];
    if (local && count(local) > count(results[p])) { results[p] = local; send(id, p, local); }
    const done = results.every((r) => count(r) === Challenge.N_DEALS);
    const finished = done ? Math.max(...results.flat().map((r) => r.at || d.created)) : 0;
    const old = items[id];
    const ch = old || { id, mode: "online" };
    Object.assign(ch, { v: d.v, created: d.created, deadline: d.deadline, uids: d.uids, codes: d.codes,
      players: d.names.map((n) => ({ name: n })), deals: old ? old.deals : JSON.parse(d.deals),
      results, turn: p, finished, status: done ? "done" : count(results[p]) === Challenge.N_DEALS ? "waiting" : "p1" });
    items[id] = ch;
    // Den som utmanar mig hamnar i min vänlista
    const f = d.uids[1 - p];
    if (p === 1 && !friends.some((x) => x.uid === f)) fs.setDoc(fs.doc(db, "users", uid, "friends", f), { name: d.names[0], code: d.codes[0] }).catch(() => {});
  }
  function send(id, p, results) {
    fs.updateDoc(fs.doc(db, "challenges", id), { ["r" + p]: JSON.stringify(results) }).catch(fail("Resultatet kunde inte skickas, försöker igen nästa gång"));
  }

  Challenge.remote = {
    get: (id) => items[id] || null,
    put(c) { keep(c.id, c.results[c.turn]); send(c.id, c.turn, c.results[c.turn]); return c; },
    hubOpened() { note = ""; draw(); start().then(draw, fail("Ingen kontakt med servern")); },
    rematch(ch) { const i = 1 - ch.turn; challenge({ uid: ch.uids[i], name: ch.players[i].name, code: ch.codes[i] }); },
  };

  /* ---------- Vänkod, vänner och nya utmaningar ---------- */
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
    throw new Error("hittade ingen ledig vänkod");
  }
  async function addFriend(text) {
    const code = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 6) throw new Error("vänkoden har 6 tecken");
    if (code === me.code) throw new Error("det är din egen kod");
    const d = await limit(fs.getDoc(fs.doc(db, "codes", code)));
    if (!d.exists()) throw new Error("ingen har den koden");
    await limit(fs.setDoc(fs.doc(db, "users", uid, "friends", d.data().uid), { name: d.data().name, code }));
  }
  let busy = false;
  async function challenge(friend) {
    if (busy) return;
    busy = true;
    try {
      await start();
      const deals = await Challenge.pickDeals(), now = Date.now();
      const ref = fs.doc(fs.collection(db, "challenges"));
      const data = { v: 1, created: now, deadline: now + DAY, uids: [uid, friend.uid], names: [me.name, friend.name],
        codes: [me.code, friend.code], deals: JSON.stringify(deals), r0: "", r1: "" };
      await limit(fs.setDoc(ref, data));
      take(ref.id, data);
      Challenge.showPass(ref.id);
    } catch (e) { fail("Kunde inte starta utmaningen")(e); Challenge.showHub(); }
    finally { busy = false; }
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
    drawHome(); badge();
  }
  function signedOut() {
    if (registering) return;
    account = null; played.clear();
    try { localStorage.removeItem(ACC); } catch (e) {}
    drawHome(); badge();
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

  /* Röd siffra på Utmana: utmaningar där det är din tur */
  function badge() {
    const n = account ? Object.values(items).filter((c) => c.status === "p1" && c.deadline > Date.now()).length : 0;
    const b = $("#utmana-badge");
    b.textContent = n; b.classList.toggle("hidden", !n);
    b.setAttribute("aria-label", n + " utmaningar väntar");
  }

  /* ---------- Förstasidan: välkommen eller inloggning ---------- */
  let drawn = "", wantRoom = !!$("#room").value;
  const input = (id, label, type, auto, extra) => '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" type="' + type + '" autocomplete="' + auto + '"' + (extra || "") + "></div>";
  function drawHome() {
    const open = !!account;
    ["#go-room", "#go-utmana"].forEach((q) => {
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
    if ($("#acc-msg")) $("#acc-msg").textContent = msg;
    if (open && wantRoom) { wantRoom = false; $("#go-room").click(); } // QR-länk till ett rum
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
      start().then(() => fbAuth.signOut(au)).then(() => {
        try { localStorage.removeItem(ACC); localStorage.removeItem(KEY); } catch (er) {}
        location.reload();
      }, () => { t.disabled = false; t.textContent = "Kunde inte logga ut – försök igen"; });
    }
  });

  /* ---------- Utmana-sidan ---------- */
  const fmtLeft = (ms) => { const h = Math.floor(ms / 3600000); return h >= 1 ? h + " tim kvar" : Math.max(1, Math.ceil(ms / 60000)) + " min kvar"; };
  function row(c) {
    const other = c.players[1 - c.turn].name, left = c.deadline - Date.now(), played = count(c.results[c.turn]);
    let text, btn = "";
    if (c.status === "done") {
      const sm = Challenge.summary(c), a = c.turn === 0 ? sm.pa : sm.pb, b = c.turn === 0 ? sm.pb : sm.pa;
      text = (a > b ? "Du vann " : a < b ? "Du förlorade " : "Oavgjort ") + a + "–" + b + " IMP";
      btn = '<button type="button" data-res="' + c.id + '">Resultat</button>';
    } else if (left <= 0) {
      text = "Tiden har gått ut";
      btn = '<button type="button" class="ch-ghost" data-drop="' + c.id + '">Ta bort</button>';
    } else if (c.status === "waiting") {
      text = "Väntar på " + esc(other) + " · " + fmtLeft(left);
    } else {
      text = "<b>Din tur</b> · " + played + " av " + Challenge.N_DEALS + " spelade · " + fmtLeft(left);
      btn = '<button type="button" class="primary" data-play="' + c.id + '">' + (played ? "Fortsätt" : "Spela") + "</button>";
    }
    return '<div class="ch-row"><div><b>Mot ' + esc(other) + "</b><small>" + text + '</small></div><div class="ch-row-btns">' + btn + "</div></div>";
  }
  function draw() {
    const box = $("#on-friends");
    if (!box || $("#utmana").classList.contains("hidden")) return;
    const typed = {}; box.querySelectorAll("input").forEach((i) => { typed[i.id] = i.value; });
    const focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : "";
    let h = "<h2>Mot en vän på en annan iPad</h2>";
    if (!uid) h += '<p class="note">' + (note ? "" : "Kontaktar servern …") + "</p>";
    else if (!me) h += '<p class="note">Hämtar ditt konto …</p>';
    else {
      h += '<p class="note">' + esc(me.name) + ", din vänkod är</p><div class=\"on-code\">" + esc(me.code) + "</div>" +
        friends.map((f) => '<div class="ch-row"><div><b>' + esc(f.name) + '</b></div><div class="ch-row-btns"><button type="button" class="primary" data-ch="' + f.uid + '">Utmana</button></div></div>').join("") +
        '<div class="on-add"><div class="field"><label for="on-code">Lägg till en vän med vänkod</label><input id="on-code" maxlength="8" autocomplete="off" autocapitalize="characters"></div><button type="button" id="on-addbtn">Lägg till</button></div>';
    }
    if (note) h += '<p class="note warn-msg">' + esc(note) + "</p>";
    box.innerHTML = h;
    Object.keys(typed).forEach((id) => { const i = $("#" + id); if (i) i.value = typed[id]; });
    if (focus && $("#" + focus)) $("#" + focus).focus();

    const all = Object.values(items).sort((a, b) => b.created - a.created);
    const rank = (c) => (c.status === "p1" && c.deadline > Date.now() ? 0 : c.status === "waiting" ? 1 : 2);
    $("#on-list").innerHTML = all.length ? "<h2>Utmaningar mot vänner</h2>" + all.sort((a, b) => rank(a) - rank(b)).slice(0, 20).map(row).join("") : "";
    // Vinster och förluster per vän
    const tally = {};
    all.filter((c) => c.status === "done").forEach((c) => {
      const f = c.uids[1 - c.turn], t = tally[f] || (tally[f] = { name: c.players[1 - c.turn].name, w: 0, d: 0, l: 0 });
      const w = Challenge.summary(c).winner;
      if (w < 0) t.d++; else if (w === c.turn) t.w++; else t.l++;
    });
    const st = Object.values(tally);
    $("#on-stats").innerHTML = st.length ? "<h2>Ställning mot vänner</h2>" + st.map((t) => '<div class="ch-row"><div><b>' + esc(t.name) + "</b><small>" + t.w + " vinster · " + t.d + " oavgjorda · " + t.l + " förluster</small></div></div>").join("") : "";
  }

  $("#utmana").addEventListener("click", async (e) => {
    const t = e.target.closest("button"); if (!t) return;
    const d = t.dataset;
    if (t.id === "on-addbtn") {
      note = "";
      addFriend($("#on-code").value).then(() => { $("#on-code").value = ""; draw(); }, fail("Kunde inte lägga till"));
    } else if (d.ch) { note = ""; t.disabled = true; t.textContent = "Laddar …"; challenge(friends.find((f) => f.uid === d.ch)); }
    else if (d.play) Challenge.showPass(d.play);
    else if (d.res) Challenge.showResult(d.res);
    else if (d.drop) fs.deleteDoc(fs.doc(db, "challenges", d.drop)).catch(fail("Kunde inte ta bort"));
  });

  drawHome();
  start().catch((e) => console.warn("Ingen kontakt med servern", e));
})();
