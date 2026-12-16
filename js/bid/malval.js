/* Budmotorn – MÅLVAL: reserven när ingen specifik regel finns (TOTAL_MIN/MAX mot målgränserna), stoppbud och tolkning.
   Del av budmotorn; laddas före js/bid/ostord.js (se README). Delarna delar objektet BidDelar (js/bid/delar.js). */
(function (root) {
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.BidCore;
  const { STRAINS, SYM, NAME, hand, parseCall, bid, rankOf, isBid, pretty, sideOf, nextSeat, partnerOf, auctionInfo, unknown, narrow, legal } = C;
  const B = typeof module !== "undefined" && module.exports ? require("./delar.js") : (root.BidDelar = root.BidDelar || {});
  const { GOAL, GAMELVL, len, str } = B;
  const NT = (...a) => B.NT(...a);
  const competitive = (...a) => B.competitive(...a);

  /* =====================================================================
     MÅLVAL – deterministisk reserv med TOTAL_MIN / TOTAL_MAX
     ===================================================================== */
  /** Fastställd trumf enligt det båda vet: färg där visade minimilängder ger minst 8 kort. */
  function publicTrump(S) {
    const c = [3, 2, 1, 0].filter((s) => S.mine.len[s][0] + S.his.len[s][0] >= 8);
    return c.length ? c.sort((a, b) => (S.mine.len[b][0] + S.his.len[b][0]) - (S.mine.len[a][0] + S.his.len[a][0]) || b - a)[0] : null;
  }
  function chooseStrain(h, S) {
    const his = S.his;
    const fits = [0, 1, 2, 3].filter((s) => h.len[s] + his.len[s][0] >= 8);
    const tot = (s) => h.len[s] + his.len[s][0];
    const maj = fits.filter((s) => s >= 2).sort((a, b) => tot(b) - tot(a) || b - a);
    if (maj.length) return maj[0];
    // Utgångsstyrka och egen femkorts högfärg som partnern gett preferens till (minst två kort) och en kort sidofärg: 5–2 i högfärg före sang
    const pref52 = h.hp + his.pts[0] < 25 ? null : [3, 2].find((s) => h.len[s] >= 5 && his.len[s][0] >= 2 && h.len.some((l, t) => t !== s && l <= 1) && S.tl.some((x) => x.we && x.seat !== S.me && isBid(x.call) && str(x.call) === s));
    if (pref52 != null) return pref52;
    const own6 = [3, 2].filter((s) => h.len[s] >= 6 && his.len[s][1] >= 2 && !S.hisSuits().some((t) => t !== s && t >= 2 && his.len[t][0] >= 5 && h.len[t] >= 3));
    if (own6.length) return own6[0];
    // Partnern har bjudit naturlig sang i ostörd budgivning: räkna med håll i de objudna färgerna
    const paNT = S.tl.some((x) => x.we && x.seat !== S.me && /^[1-3]NT$/.test(x.call)) && !(S.his.art);
    const ntOK = [0, 1, 2, 3].every((s) => h.len[s] >= 4 || his.len[s][0] >= 4 || h.stopper(s) || his.stop?.[s] || paNT) && h.len.every((l, s) => l >= 2 || his.len[s][0] >= 4)
      && (!S.blockNT || S.blockNT(h));
    if (ntOK) return 4;
    const mi = fits.filter((s) => s < 2).sort((a, b) => tot(b) - tot(a) || b - a);
    return mi.length ? mi[0] : null;
  }

  function malval(h, S) {
    const comp = S.interf || S.theyOpened;
    if (comp) {
      const c = competitive(h, S); if (c) return c;
      // Partnern har inte bjudit något: inga fria bud på partnerns okända styrka
      const paBid = S.tl.some((x) => x.we && x.seat !== S.me && x.call !== "Pass");
      if (S.theyOpened && !paBid && !S.forced) return { call: "Pass", id: "MH-PASS-TYST-PARTNER", text: "pass: partnern har inte visat något, och inget bud passar handen.", shows: {}, status: "MÅLVAL" };
    }
    const his = S.his;
    let strain = chooseStrain(h, S);
    // Svar på invit sker i den inviterade benämningen
    if (S.paInvite && S.last && !S.theirs) {
      const t = S.last.strain;
      const ownLong = strain != null && strain >= 2 && strain < 4 && h.len[strain] >= 6; // egen lång högfärg går före inviterad sang (bokjämförelse B9-3)
      if (!ownLong && !(t < 2 && strain === 4) && (t === 4 || h.len[t] + his.len[t][0] >= 8 || (h.len[t] >= 2 && his.len[t][0] >= 6))) strain = t;
    }
    const E = strain != null && strain < 4 ? h.stp(strain, his.len[strain][0]) : h.hp;
    const Pmin = his.pts[0], Pmax = comp ? Math.min(his.pts[1], his.pts[0] + 8) : his.pts[1];
    const Tmin = E + Pmin, Tmax = E + Pmax;
    const g = strain == null ? 25 : GOAL(strain);
    const cur = S.theirs ? null : S.last;
    const atGame = S.theirs ? S.last.level >= 5 : cur && cur.level >= GAMELVL(cur.strain);
    const must = (S.forced && !S.lastWasPass) || (S.gf && !atGame && !S.theirs);
    const R = (call, id, why) => ({ call, id, text: `${pretty(call)}: ${why}`, shows: interpMalval(call, S).shows, status: "MÅLVAL" });
    const unit = strain != null && strain < 4 ? "stp" : "hp";
    const sum = Tmax - Tmin > 15 ? `tillsammans minst ${Tmin} ${unit}` : `tillsammans ${Tmin}–${Tmax} ${unit}`;

    // Partnern har avslutat – respektera slutbudet
    if (S.paSignoff && cur && !must) return R("Pass", "MALVAL-RESPEKT-SLUTBUD", "partnern har gjort ett slutbud.");
    // Spärröppnaren (svag tvåa, spärr på tre- eller fyrnivån) har beskrivit handen och bjuder inte igen på eget initiativ (bokjämförelse)
    const opener = S.tl.find((x) => x.we && x.call !== "Pass");
    if (!must && !S.theyOpened && !S.paInvite && opener && opener.seat === S.me && /^[2-4][DHS]$|^[34]C$/.test(opener.call) && S.our[0] === opener.call)
      return R("Pass", "MALVAL-SPARROPPNARE-PASS", "spärröppnaren har redan beskrivit handen – partnern bestämmer.");

    // Slam: essfråga när trumfen är fastställd och vi alltid kan stanna säkert efter svaret
    if (strain != null && Tmin >= 29) {
      const tr = publicTrump(S);
      const needKc = [3, 2, 2, 0][strain];
      // Essfråga kräver 32 (beslut 2026-12-16): efter svaret bjuds slam när högst ett nyckelkort saknas, så en fråga på 29–31 kan sällan stanna
      // Slam kräver också verklig styrka: minst 28 hp tillsammans (kompletterad logik – stödpoäng kan annars blåsa upp en svag hand)
      const hpOK = h.hp + Pmin >= 28;
      if (strain < 4 && tr === strain && !S.side.asked && S.ok("4NT") && h.keycards(strain) >= needKc && Tmin >= 32 && hpOK)
        return { call: "4NT", id: "SLAM-ESSFRAGA", text: `4NT: essfråga med ${NAME[strain]} som trumf – ${sum}, slam kan finnas.`, shows: { ask: true, trump: strain } };
      // Med slamstyrka men för få egna nyckelkort: fråga hellre än att bjuda slam i blindo (bokjämförelse D teori 2 ex 4)
      if (strain < 4 && tr === strain && !S.side.asked && S.ok("4NT") && Tmin >= 32 && hpOK)
        return { call: "4NT", id: "SLAM-ESSFRAGA", text: `4NT: essfråga med ${NAME[strain]} som trumf – ${sum}, slam om inte för många ess saknas.`, shows: { ask: true, trump: strain } };
      const margin = strain < 4 && tr !== strain ? 1 : 0; // utan fastställd trumf och essfråga: lite marginal
      if (hpOK && Tmin >= 36 + margin && S.ok(bid(7, strain))) return R(bid(7, strain), "MALVAL-STORSLAM", `${sum} – storslam.`);
      if (hpOK && Tmin >= 32 + margin && S.ok(bid(6, strain))) return R(bid(6, strain), "MALVAL-LILLSLAM", `${sum} – lillslam.`);
    }

    let goal;
    if (S.paInvite) goal = E + (Pmin + Pmax) / 2 >= g - (strain != null && strain >= 2 && strain < 4 ? 1 : 0) ? "game" : "stop";
    else goal = Tmin >= g ? "game" : Tmax >= g ? "invite" : "stop";
    // SH:s andra bud efter öppnarens enkla återbud (OSTÖRD sida 14): 6–10 svag, 11–12 invit, 13+ utgång – tabellen går före formeln
    if (!comp && !S.paInvite && sh2Simple(S)) goal = E >= 13 ? "game" : E >= 11 ? "invite" : "stop";
    if (S.gf && !atGame) goal = "game";
    if (S.side.twoOverOne && strain != null && strain < 4 && h.len[strain] + his.len[strain][0] >= 8 && goal === "invite") goal = "game";
    // Fastställd högfärgsfit (minst åtta kort) räknat i stödpoäng: 25 räcker till utgång i konkurrens, där det inte finns utrymme att invitera (FunBridge K8-G10)
    if (comp && goal === "invite" && !S.paInvite && strain != null && strain >= 2 && strain < 4 && h.len[strain] + his.len[strain][0] >= 8 && Tmin >= g - 1) goal = "game";
    if (comp && S.theirs && goal === "invite" && !S.paInvite) goal = "stop"; // över motståndarnas bud: bara uttryckligt godkända inviter
    // Passad hand i konkurrens (har bara passat hittills): inga inviter på partnerns okända extra (konkurrensen visar inte styrka)
    if (comp && goal === "invite" && !S.paInvite && (strain == null || strain === 4) && S.tl.filter((x) => x.seat === S.me).every((x) => x.call === "Pass")) goal = "stop";

    // Beslut 2026-12-07: 3NT kräver minst 24 hp tillsammans efter partnerns visade minimum, även när mittvärdet av hans spann räcker
    if (goal === "game" && !must && (strain === 4 || strain == null) && E + Pmin < 24) goal = Tmax >= 24 && !S.paInvite ? "invite" : "stop";
    if (goal === "game") {
      if (strain != null) {
        // Beslut 2026-12-07: utgång i högfärg först, sedan sang och sist lågfärg (minst åtta gemensamma kort). Före lågfärgsutgång letas sang:
        // objuden färg bjuds (fyrkortsfärg, annars den där vi saknar håll); fjärde färg lovar att bjudaren SAKNAR håll.
        if (strain < 2 && !S.theirs && !comp) { const ns = ntSearch(h, S, sum, R, strain); if (ns) return ns; }
        // Håll i sista objudna färgen efter partnerns tredje färg: 3NT direkt när poängen räcker till utgång och slam inte är möjlig, annars 2NT (beslut 2026-12-07)
        if (strain === 4 && !S.theirs && !comp) {
          const lu = lastUnbidSuit(S);
          if (lu != null && h.stopper(lu) && Tmin >= 29 && S.ok("2NT")) return R("2NT", "MALVAL-2NT-HALL", `${sum} – håll i ${NAME[lu]}, slam kan finnas: 2NT i stället för 3NT.`);
        }
        const gl = GAMELVL(strain);
        if (cur && cur.strain === strain && cur.level >= gl && !must) return R("Pass", "MALVAL-I-UTGANG", `${sum}, utgång är redan nådd.`);
        if (S.ok(bid(gl, strain))) return R(bid(gl, strain), "MALVAL-UTGANG", `${sum} – utgång${S.paInvite ? " (accepterar inviten)" : ""}.`);
        // Sang över 3NT är aldrig utgång (4NT är essfråga): välj lågfärgsfit eller stanna
        const alt = strain === 4 ? [1, 0].find((t) => h.len[t] + his.len[t][0] >= 8 && S.ok(bid(5, t))) : null;
        if (alt != null) return R(bid(5, alt), "MALVAL-UTGANG", `${sum} – lågfärgsutgång (3NT går inte längre att bjuda).`);
        const l = strain < 4 ? S.cheapestLevel(strain) : null;
        if (l && l <= 5) return R(bid(l, strain), "MALVAL-UTGANG-HOGRE", `${sum} – utgång.`);
        if (!must) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – utgång i sang går inte längre att nå.`);
      } else {
        // Ingen benämning ännu: kravbud i ny färg (tredje/fjärde färg), annars 3NT
        const ours = S.ourSuits();
        const nf = [0, 1, 2, 3].filter((s) => !ours.includes(s)).map((s) => ({ s, l: S.cheapestLevel(s) })).filter((x) => x.l && x.l <= 3)
          .sort((a, b) => rankOf(a.l, a.s) - rankOf(b.l, b.s));
        const pick = nf.find((x) => h.len[x.s] >= 4) || (ours.length === 3 ? nf[0] : null);
        const after1NT = S.our[1] === "1NT" && S.our.length % 2 === 1; // ny färg efter eget 1NT-svar är inte krav (NS s.4)
        const major3 = pick && S.gf && pick.l === 3 && pick.s >= 2 && rankOf(3, pick.s) < rankOf(3, 4); // fyrkortshögfärg under 3NT i utgångskrav (bokjämförelse B9-5)
        if (pick && !after1NT && (!(cur && cur.level >= 3) || major3)) return R(bid(pick.l, pick.s), ours.length === 3 ? "MALVAL-FJARDE-FARG" : "MALVAL-KRAV-NY-FARG",
          ours.length === 3 ? "fjärde färg – utgångskrav, söker håll." : `ny färg, krav – ${sum}, söker rätt utgång.`);
        const stopOK = !S.blockNT || S.blockNT(h);
        if (S.ok("3NT") && stopOK) return R("3NT", "MALVAL-3NT", `${sum} – utgång i sang.`);
        if (!stopOK) {
          // Sang utan håll i motståndarnas färg är förbjudet (expertgranskning): visa en fyrkortsfärg till, stöd partnern eller fråga efter håll
          const nf4 = nf.find((x) => h.len[x.s] >= 4 && !S.oppSuits.includes(x.s));
          if (nf4) return R(bid(nf4.l, nf4.s), "MALVAL-UTAN-HALL-FARG", `${sum}, men inget håll i ${NAME[S.oppSuits.find((t) => !h.stopper(t))]} – visar en fyrkortsfärg i stället för sang.`);
          const ps = S.hisSuits().filter((t) => t < 4 && h.len[t] >= 3 && S.cheapestLevel(t) && S.cheapestLevel(t) <= GAMELVL(t)).sort((a, b) => b - a)[0];
          if (ps != null) return R(S.cheapest(ps), "MALVAL-UTAN-HALL-STOD", `${sum}, men inget håll – stöder ${NAME[ps]} i stället för sang.`);
          const q = S.oppSuits.find((t) => !h.stopper(t));
          if (q != null && S.cheapestLevel(q) && S.cheapestLevel(q) <= 3) return R(S.cheapest(q), "MALVAL-FRAGA-HALL", `överbud – inget håll i ${NAME[q]}, frågar om partnern har håll.`);
          if (S.ok("3NT")) return R("3NT", "MALVAL-3NT", `${sum} – utgång i sang (inget bättre alternativ).`);
        }
      }
    }
    if (goal === "invite" && strain != null) {
      const il = strain < 2 && S.ok(bid(3, strain)) ? 3 : GAMELVL(strain) - 1;
      if (S.ok(bid(il, strain)) && !(cur && cur.strain === strain && cur.level === il)) return R(bid(il, strain), "MALVAL-INVIT", `${sum} – utgång möjlig men inte säker, invit.`);
    }
    return stopBid(h, S, strain, must, sum, R);
  }

  /** Partnern har just bjudit tredje färgen och en enda färg är objuden: returnerar den sista objudna färgen, annars null. */
  function lastUnbidSuit(S) {
    const bidAll = new Set(S.tl.filter((x) => isBid(x.call) && str(x.call) < 4).map((x) => str(x.call)));
    const rest = [0, 1, 2, 3].filter((t) => !bidAll.has(t));
    const pl = S.tl.filter((x) => x.we && x.seat !== S.me && x.call !== "Pass").slice(-1)[0];
    return rest.length === 1 && bidAll.size === 3 && pl && isBid(pl.call) && str(pl.call) < 4 ? rest[0] : null;
  }

  /** Sök sang innan lågfärgsutgång: bjud en objuden färg (endast fyrkortsfärg; aldrig en färg utan längd). Null när alla färger är bjudna. */
  function ntSearch(h, S, sum, R, strain) {
    const bidSuits = new Set(S.tl.filter((x) => isBid(x.call) && str(x.call) < 4).map((x) => str(x.call)));
    const unbid = [0, 1, 2, 3].filter((t) => !bidSuits.has(t) && S.cheapestLevel(t) && S.cheapestLevel(t) <= 3);
    if (!unbid.length) return null;
    const byRank = (a, b) => rankOf(S.cheapestLevel(a), a) - rankOf(S.cheapestLevel(b), b);
    const own = unbid.filter((t) => h.len[t] >= 4).sort(byRank)[0];
    if (own != null) return R(S.cheapest(own), "MALVAL-NT-SOK-FARG", `${sum} – söker sang/högfärg före lågfärgsutgång: ny färg, krav.`);
    // Saknas håll i en objuden färg får inte sang bjudas och ingen färg bjuds utan längd (s. 51): stöd eller återbud i lågfärgen, krav, så partnern kan välja
    const lack = unbid.some((t) => !h.stopper(t) && h.len[t] < 4);
    const lv = S.cheapestLevel(strain);
    if (lack && lv && lv <= 4 && S.gf) return R(S.cheapest(strain), "MALVAL-STOD-UTAN-HALL", `${sum} – inget håll i alla objudna färger, så sang bjuds inte: ${NAME[strain]} i stället, partnern avgör.`);
    return null;
  }

  /** 1x – 1y/1NT – enkelt återbud (inget hopp, ingen reverse, inte 2NT) – och nu SH:s andra bud. */
  function sh2Simple(S) {
    if (S.our.length !== 3 || S.side.gf) return false;
    const mine = S.tl.filter((x) => x.we && x.call !== "Pass");
    if (mine.length !== 3 || mine[1].seat !== S.me || mine[0].seat === S.me) return false;
    const [o, r, x] = S.our;
    if (!/^1[CDHS]$/.test(o) || !/^1([DHS]|NT)$/.test(r) || !isBid(x)) return false;
    const P = parseCall(x), Rr = parseCall(r), Oo = parseCall(o);
    if (P.level > 1 && rankOf(P.level - 1, P.strain) > rankOf(Rr.level, Rr.strain)) return false; // hopp
    if (P.strain === 4 && P.level >= 2) return false; // 2NT/3NT
    if (P.level === 2 && P.strain < 4 && P.strain !== Oo.strain && P.strain !== Rr.strain && P.strain > Oo.strain) return false; // reverse
    return true;
  }
  function stopBid(h, S, strain, must, sum, R) {
    const his = S.his;
    // Beslut 2026-12-16: svarshanden med 6–10 hp och minst sexkortsfärg bjuder hellre om den egna färgen (eller bjuder den efter 1NT) än ger preferens.
    // En objuden färg efter svar i färg är fjärde färg (krav) och räknas inte hit.
    const egenFore = () => {
      const first = S.tl.find((x) => x.we && x.call !== "Pass");
      if (!first || first.seat === S.me || h.hp < 6 || h.hp > 10) return null;
      const t = [3, 2, 1, 0].find((u) => h.len[u] >= 6 && (S.our[1] === "1NT" || S.tl.some((x) => x.seat === S.me && isBid(x.call) && str(x.call) === u)) && !(S.last && S.last.strain === u) && S.cheapestLevel(u) && S.cheapestLevel(u) <= 3);
      return t == null ? null : R(S.cheapest(t), "MALVAL-STOPP-EGEN6", `${sum} – egen sexkortsfärg går före preferens.`);
    };
    if (S.theirs && !must) {
      // I konkurrens om delkontrakt spelar vi i fitfärgen, inte sang (FunBridge K7-G8)
      if (strain === 4) { const f = [3, 2, 1, 0].filter((t) => h.len[t] + his.len[t][0] >= 8).sort((a, b) => (h.len[b] + his.len[b][0]) - (h.len[a] + his.len[a][0]) || b - a); if (f.length) strain = f[0]; }
      // Konkurrens om delkontrakt: lägsta lagliga stopp med säker fit, annars pass (Lagen om totala stick är inte aktiv)
      if (strain != null && strain < 4) {
        const fit = h.len[strain] + his.len[strain][0], l = S.cheapestLevel(strain);
        const firstBid = S.tl.filter((x) => x.seat === S.me).every((x) => x.call === "Pass") && !S.tl.some((x) => !x.we && /^(Redouble|XX)$/.test(x.call));
        // Stark tvåfärgshand (minst 6–5 eller 5–5 med 11 kort) och 15+ hp: visa andra färgen på högst trenivån (beslut 2026-12-07, giv G16-5)
        const myBids = S.tl.filter((x) => x.seat === S.me && isBid(x.call) && str(x.call) < 4).map((x) => str(x.call));
        if (myBids.length && h.hp >= 15) {
          const A = myBids[0];
          const two = [3, 2, 1, 0].find((t) => t !== A && !myBids.includes(t) && !S.oppSuits.includes(t) && h.len[t] >= 5 && h.len[A] + h.len[t] >= 11 && S.cheapestLevel(t) && S.cheapestLevel(t) <= 3);
          if (two != null) return R(S.cheapest(two), "STORD-KONKURRENS-TVAFARG", `stark tvåfärgshand (${h.len[A]}–${h.len[two]}) – visar andra färgen och konkurrerar.`);
        }
        if (l && l <= (fit >= 9 ? 3 : 2) && !(firstBid && h.hp < 6)) return R(bid(l, strain), "STORD-KONKURRENS", (his.len[strain][0] >= 2 ? `${sum} – konkurrerar med ${fit} gemensamma trumf.` : `${sum} – konkurrerar med egen ${h.len[strain]}-kortsfärg.`));
      }
      return R("Pass", "STORD-PASS", `${sum} – inget mer att bjuda.`);
    }
    const cur = S.theirs ? null : S.last;
    if (!must && cur) {
      if (strain != null && cur.strain === strain) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar i nuvarande kontrakt.`);
      // Partnern har gett preferens till min färg (minst 7 gemensamma kort): stanna där (bokjämförelse A8-3)
      if (strain == null && cur.strain < 4 && S.tl.some((x) => x.seat === S.me && isBid(x.call) && str(x.call) === cur.strain) && S.tl.filter((x) => x.we && isBid(x.call)).slice(-1)[0]?.seat !== S.me && h.len[cur.strain] + his.len[cur.strain][0] >= 7 && S.paLastNatural !== false)
        return R("Pass", "MALVAL-STOPP-PASS", `${sum} – partnerns preferens räcker, stannar.`);
      if (strain == null && cur.strain < 4 && h.len[cur.strain] >= 2 && !(S.paLastNatural === false)) {
        const pref = prefSuit(h, S);
        if (pref == null || pref === cur.strain) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar.`);
      }
      if (strain == null && cur.strain === 4 && h.len.every((l) => l >= 2)) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar i sang.`);
    }
    // Inget skäl att gå över ett kontrakt på fyrnivån eller högre när målet är att stanna (bokjämförelse: 4♠ → 5♠, 5♦ → 6♦)
    if (!must && cur && cur.level >= 4) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar, kontraktet är redan högt nog.`);
    // Stopp i sang ovanpå partnerns färgbud ger inget (G16-19: 2NT med 6 hp och singel i partnerns färg)
    if (!must && cur && strain === 4 && cur.strain < 4) {
      // Billig preferens till partnerns första färg när den ger fler gemensamma kort (OSTÖRD stoppordning; bokjämförelse D teori 5i)
      const pref = S.paLastNatural === false ? null : prefSuit(h, S);
      if (pref != null && pref !== cur.strain && S.cheapestLevel(pref) === cur.level && h.len[pref] + his.len[pref][0] > h.len[cur.strain] + his.len[cur.strain][0])
        return egenFore() || R(S.cheapest(pref), "MALVAL-PREFERENS", `${sum} – preferens till partnerns första färg, där vi har fler kort tillsammans.`);
      return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar i partnerns färg.`);
    }
    if (strain != null) {
      const l = S.cheapestLevel(strain);
      if (l && (l < GAMELVL(strain) || must)) return R(bid(l, strain), "MALVAL-STOPP-FIT", `${sum} – billigaste bud i ${strain === 4 ? "sang" : "fitfärgen"}.`);
    }
    const own6 = [3, 2, 1, 0].find((s) => h.len[s] >= 6 && S.cheapestLevel(s) && S.cheapestLevel(s) <= 3);
    if (own6 != null) return R(bid(S.cheapestLevel(own6), own6), "MALVAL-STOPP-EGEN6", `${sum} – egen sexkortsfärg.`);
    const pref = prefSuit(h, S);
    if (pref != null) {
      if (!must && cur && cur.strain === pref) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar.`);
      const l = S.cheapestLevel(pref);
      if (!must && cur && cur.strain < 4 && h.len[cur.strain] >= 2 && l > cur.level) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar hellre än att höja nivån.`);
      if (l) return egenFore() || R(bid(l, pref), "MALVAL-STOPP-PREFERENS", `${sum} – preferens till partnerns färg.`);
    }
    if (!must && cur) return R("Pass", "MALVAL-STOPP-PASS", `${sum} – stannar.`);
    const ntl = S.cheapestLevel(4);
    if (ntl && ntl <= 3) return R(bid(ntl, 4), "MALVAL-STOPP-NT", `${sum} – billigaste sang.`);
    const s = h.longest(), l = S.cheapestLevel(s);
    if (l) return R(bid(l, s), "MALVAL-RESERV", `${sum} – längsta färgen (reserv).`);
    return R("Pass", "MALVAL-RESERV-PASS", "inget lagligt beskrivande bud.");
  }

  /** Partnerns visade färger: den där handen har flest kort (lika: den som visades först). */
  function prefSuit(h, S) {
    const shown = S.hisSuits();
    if (!shown.length) return null;
    let best = null;
    const tot = (s) => h.len[s] + S.his.len[s][0];
    for (const s of shown) if (h.len[s] >= 2 && (best == null || tot(s) > tot(best))) best = s;
    return best;
  }

  /** Konkurrensbud sett utifrån: kravpass och straffdubblingar. */
  function interpComp(call, S) {
    if (!S.theirs) return null;
    const ourGame = S.side.gameReached || S.side.gf;
    if (call === "Pass" && ourGame && !S.theyOpened && !S.paForcingPass) return { id: "STORD-G-KRAVPASS", shows: { forcingPass: true } };
    if (call === "Double") return { id: "STORD-STRAFF", shows: { penalty: true } };
    if (call === "Pass") return { id: "STORD-PASS", shows: {} };
    return null;
  }

  /** Vad ett MÅLVAL-bud visar, sett utifrån (utan handen). */
  function interpMalval(call, S) {
    const r = interpMalval0(call, S);
    if (call === "2NT" && !S.theirs) {
      // 2NT efter partnerns nya (tredje/fjärde) färg: håll i den sista objudna färgen (beslut 2026-12-07)
      const lu = lastUnbidSuit(S);
      if (lu != null) return { id: "MALVAL-2NT-HALL", shows: { ...r.shows, stop: lu } };
    }
    return r;
  }
  function interpMalval0(call, S) {
    const r = interpMalval1(call, S);
    // SH:s andra bud efter öppnarens enkla återbud (OSTÖRD sida 14): samma tabell som när budet väljs –
    // stopp (t.ex. preferens) 6–10, invit 11–12, utgång 13+. Tolkningen måste vara konsekvent med valet (samma villkor: ostört).
    if (sh2Simple(S) && !(S.interf || S.theyOpened) && r.shows && r.shows.pts) {
      const P = { "MALVAL-STOPP": [6, 10], "MALVAL-INVIT": [11, 12], "MALVAL-UTGANG": [13, 37] }[r.id];
      if (P) return { id: r.id, shows: { ...r.shows, pts: P } };
    }
    return r;
  }
  function interpMalval1(call, S) {
    const his = S.his, p = parseCall(call);
    if (p.type !== "bid") return { id: "MALVAL", shows: {} };
    const s = p.strain, g = GOAL(s), gl = GAMELVL(s);
    if (call === "4NT") return { id: "SLAM-ESSFRAGA", shows: { ask: true, trump: publicTrump(S) } };
    if (p.level >= 6) return { id: "MALVAL-SLAM", shows: { pts: [Math.max(0, (p.level === 7 ? 36 : 32) - his.pts[1]), 37], signoff: true } };
    const ours = S.ourSuits();
    const hisS = S.hisSuits(), mineS = ours.filter((t) => !hisS.includes(t) || S.mine.len[t][0] >= 4);
    const extra = {};
    if (s < 4 && hisS.includes(s)) {
      // Höjning av partnerns inkliv lovar trekortsstöd (NS; bokjämförelse B7-5)
      const minR = S.theyOpened ? 3 : 2;
      extra.len = len(s, p.level >= gl - 1 ? Math.max(minR, 8 - his.len[s][0]) : minR);
      if (S.side.twoOverOne && p.level >= gl - 1) extra.gf = true;
    } else if (s < 4 && ours.includes(s) && !hisS.includes(s)) extra.len = len(s, 6);
    const w = (r) => ({ id: r.id, shows: { ...r.shows, ...extra, len: { ...(r.shows.len || {}), ...(extra.len || {}) } } });
    const myPrev = S.our.filter((c, i) => (S.our.length - i) % 2 === 0);
    if (s < 4 && !ours.includes(s) && myPrev.includes("1NT") && S.our[1] === "1NT") {
      // SH:s nya färg efter eget 1NT-svar är inte krav (NS s.4): sexkortsfärg, svagt eller invit
      return { id: "MALVAL-EFTER-1NT", shows: { len: len(s, 6), pts: [6, 10], invite: p.level >= gl - 1 } };
    }
    if (s < 4 && !ours.includes(s)) {
      const fourth = ours.length === 3;
      return { id: fourth ? "MALVAL-FJARDE-FARG" : "MALVAL-NY-FARG", shows: { force: "R", len: fourth ? {} : len(s, 4), art: fourth } };
    }
    if (p.level >= gl) return w({ id: "MALVAL-UTGANG", shows: { pts: [Math.max(0, g - his.pts[1]), 37], signoff: true } });
    if (!((S.interf || S.theyOpened) && S.theirs) && (p.level === gl - 1 || (s < 2 && p.level === 3)) && (s === 4 || hisS.includes(s) || extra.len)) return w({ id: "MALVAL-INVIT", shows: { pts: [Math.max(0, g - his.pts[1]), Math.max(0, g - his.pts[0] - 1)], invite: !extra.gf } });
    // Ett stoppbud säger att utgång inte nås: egen styrka under 25 minus partnerns minimum
    return w({ id: "MALVAL-STOPP", shows: his.pts[0] >= 6 ? { pts: [0, Math.max(0, 24 - his.pts[0])] } : {} });
  }


  Object.assign(B, { chooseStrain, interpComp, interpMalval, malval, prefSuit, publicTrump, stopBid });
})(typeof self !== "undefined" ? self : this);
