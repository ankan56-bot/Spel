/* Utmana mellan två iPads via Firebase (anonym inloggning + Firestore, se firestore.rules).
   users/{uid}             = { name, code }
   users/{uid}/friends/{f} = { name, code }
   codes/{vänkod}          = { uid, name }
   challenges/{id}         = { v, created, deadline, uids[2], names[2], codes[2], deals, r0, r1 }
   deals, r0 och r1 är JSON-text (Firestore tillåter inte listor i listor). Varje spelare får bara skriva sitt eget r. */
(function () {
  "use strict";
  const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  const DAY = 24 * 60 * 60 * 1000;
  const $ = (q) => document.querySelector(q);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const empty = () => Array(Challenge.N_DEALS).fill(null);
  const count = (r) => r.filter(Boolean).length;

  let fs, db, uid, fbAuth, au, email = "", showLogin = false, me = null, friends = [], starting = null, note = "";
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
      const user = au.currentUser || (await auth.signInAnonymously(au)).user;
      uid = user.uid; email = user.email || "";
      db = fs.getFirestore(a);
      const u = await fs.getDoc(fs.doc(db, "users", uid));
      if (u.exists()) listen(u.data());
    })()).catch((e) => { starting = null; throw e; });
    return starting;
  }
  function fail(what) { return (e) => { console.warn(what, e); note = what + " (" + (e.code || e.message || e) + ")"; draw(); }; }

  function listen(profile) {
    if (me) return;
    me = profile;
    fs.onSnapshot(fs.collection(db, "users", uid, "friends"), (q) => {
      friends = q.docs.map((d) => Object.assign({ uid: d.id }, d.data())).sort((x, y) => x.name.localeCompare(y.name, "sv"));
      draw();
    }, fail("Kunde inte läsa vänlistan"));
    fs.onSnapshot(fs.query(fs.collection(db, "challenges"), fs.where("uids", "array-contains", uid)), (q) => {
      const seen = new Set();
      q.docs.forEach((d) => { seen.add(d.id); take(d.id, d.data()); });
      Object.keys(items).forEach((id) => { if (!seen.has(id)) { delete items[id]; forget(id); } });
      draw();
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
    await start();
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

  /* ---------- Konto med e-post ----------
     Det anonyma kontot kopplas till e-posten, så att uid, vänkod, vänner och utmaningar följer med. */
  const ERR = {
    "auth/email-already-in-use": "det finns redan ett konto med den adressen – välj Logga in",
    "auth/invalid-email": "e-postadressen ser fel ut",
    "auth/weak-password": "lösenordet behöver minst 6 tecken",
    "auth/invalid-credential": "fel e-post eller lösenord",
    "auth/too-many-requests": "för många försök, vänta en stund",
    "auth/operation-not-allowed": "inloggning med e-post är inte påslagen i Firebase",
  };
  async function account(what, mail, pw) {
    await start();
    if (!mail) throw new Error("skriv din e-postadress");
    if (what === "reset") {
      await limit(fbAuth.sendPasswordResetEmail(au, mail));
      note = "Om det finns ett konto får du ett mejl om nytt lösenord.";
      return draw();
    }
    if (!pw) throw new Error("skriv ett lösenord");
    if (what === "save") {
      await limit(fbAuth.linkWithCredential(au.currentUser, fbAuth.EmailAuthProvider.credential(mail, pw)));
      email = mail;
      return draw();
    }
    await limit(fbAuth.signInWithEmailAndPassword(au, mail, pw));
    location.reload(); // enklast: börja om som den inloggade spelaren
  }
  function accountHtml() {
    if (email) return '<p class="note">Inloggad som ' + esc(email) + '</p><button type="button" class="ch-ghost" id="on-logout">Logga ut</button>';
    const login = showLogin || !me;
    if (!me && !showLogin) return '<button type="button" class="ch-ghost" id="on-showlogin">Jag har redan ett konto</button>';
    return "<h3>" + (login ? "Logga in" : "Spara ditt konto") + "</h3>" +
      (login ? "" : '<p class="note">Då behåller du vänkod, vänner och resultat även på en ny iPad.</p>') +
      '<div class="field"><label for="on-mail">E-post</label><input id="on-mail" type="email" autocomplete="email" autocapitalize="off"></div>' +
      '<div class="field"><label for="on-pw">Lösenord (minst 6 tecken)</label><input id="on-pw" type="password" autocomplete="' + (login ? "current-password" : "new-password") + '"></div>' +
      '<div class="actions">' + (login
        ? '<button type="button" class="ch-ghost" id="on-reset">Glömt lösenordet</button><button type="button" class="ch-ghost" id="on-hidelogin">Avbryt</button><button type="button" class="primary" id="on-login">Logga in</button>'
        : '<button type="button" class="ch-ghost" id="on-showlogin">Jag har redan ett konto</button><button type="button" class="primary" id="on-save">Spara konto</button>') + "</div>";
  }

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
    else if (!me) {
      h += '<p class="note">Välj det namn dina vänner ska se. Du får en vänkod att ge till dem.</p><div class="on-add"><div class="field"><label for="on-name">Ditt namn</label><input id="on-name" maxlength="20" autocomplete="off"></div><button type="button" class="primary" id="on-create">Skapa vänkod</button></div>';
    } else {
      h += '<p class="note">' + esc(me.name) + ", din vänkod är</p><div class=\"on-code\">" + esc(me.code) + "</div>" +
        friends.map((f) => '<div class="ch-row"><div><b>' + esc(f.name) + '</b></div><div class="ch-row-btns"><button type="button" class="primary" data-ch="' + f.uid + '">Utmana</button></div></div>').join("") +
        '<div class="on-add"><div class="field"><label for="on-code">Lägg till en vän med vänkod</label><input id="on-code" maxlength="8" autocomplete="off" autocapitalize="characters"></div><button type="button" id="on-addbtn">Lägg till</button></div>';
    }
    if (uid) h += accountHtml();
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
    const what = { "on-save": "save", "on-login": "login", "on-reset": "reset" }[t.id];
    if (what) {
      note = ""; t.disabled = true;
      account(what, $("#on-mail").value.trim(), $("#on-pw").value).then(() => { t.disabled = false; }, (err) => { note = "Det gick inte: " + (ERR[err.code] || err.message); draw(); });
    } else if (t.id === "on-showlogin" || t.id === "on-hidelogin") { showLogin = t.id === "on-showlogin"; note = ""; draw(); }
    else if (t.id === "on-logout") fbAuth.signOut(au).then(() => location.reload(), fail("Kunde inte logga ut"));
    else if (t.id === "on-create") {
      const name = $("#on-name").value.trim();
      if (!name) { note = "Skriv ditt namn."; return draw(); }
      note = ""; t.disabled = true;
      createProfile(name).then(draw, fail("Kunde inte skapa vänkod"));
    } else if (t.id === "on-addbtn") {
      note = "";
      addFriend($("#on-code").value).then(() => { $("#on-code").value = ""; draw(); }, fail("Kunde inte lägga till"));
    } else if (d.ch) { note = ""; t.disabled = true; t.textContent = "Laddar …"; challenge(friends.find((f) => f.uid === d.ch)); }
    else if (d.play) Challenge.showPass(d.play);
    else if (d.res) Challenge.showResult(d.res);
    else if (d.drop) fs.deleteDoc(fs.doc(db, "challenges", d.drop)).catch(fail("Kunde inte ta bort"));
  });
})();
