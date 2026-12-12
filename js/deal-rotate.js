/* Försvarsläge: vrider en giv ett steg medsols (Nord → Öst → Syd → Väst → Nord).
   Alla bokgivar har Nord/Syd som spelförarsida. Efter vridningen spelar datorn (Öst/Väst) kontraktet och
   du (Nord/Syd) försvarar. Händer, giv, zon, budgivning, facit och bokens texter följer med.
   Ren logik utan DOM – fungerar i webbläsare och Node. */
(function (root) {
  const NEXT = { N: "E", E: "S", S: "W", W: "N" };
  const WORD = { nord: "öst", "öst": "syd", syd: "väst", "väst": "nord" };
  const ZONE = { NS: "ÖV", "ÖV": "NS" };
  const LETTER = "A-Za-zÅÄÖåäöÉéÜü";
  // Ingen lookbehind (äldre iPad-Safari saknar det): tecknet före fångas och läggs tillbaka
  const RE = new RegExp("(^|[^" + LETTER + "])(nord|syd|öst|väst|NS|ÖV)(s?)(?=$|[^" + LETTER + "])", "gi");

  /** Byter platsnamn i en text: Nord → Öst, Öst → Syd, Syd → Väst, Väst → Nord, NS ↔ ÖV (även med genitiv-s). */
  function rotateText(text) {
    if (typeof text !== "string") return text;
    return text.replace(RE, (m, pre, word, gen) => {
      if (word === "NS" || word === "ÖV") return pre + ZONE[word] + gen;
      if (word.toUpperCase() === word && word.length === 2) return m; // "ns", "Öv" o.d. – rör inte
      const out = WORD[word.toLowerCase()];
      if (!out) return m;
      const cap = word[0] !== word[0].toLowerCase();
      return pre + (cap ? out[0].toUpperCase() + out.slice(1) : out) + gen;
    });
  }

  /** Ny giv där alla platser flyttats ett steg medsols. Originalet ändras inte. */
  function rotateOnce(d) {
    const r = JSON.parse(JSON.stringify(d));
    r.hands = {};
    for (const p of "NESW") r.hands[NEXT[p]] = d.hands[p];
    if (d.dealer) r.dealer = NEXT[d.dealer];
    if (d.vulnerability) r.vulnerability = ZONE[d.vulnerability] || d.vulnerability;
    r.auction = (d.auction || []).map((b) => {
      const x = Object.assign({}, b, { seat: NEXT[b.seat] || b.seat });
      if (x.alert) x.alert = rotateText(x.alert);
      if (x.annotation) x.annotation = rotateText(x.annotation);
      return x;
    });
    if (d.answer) {
      r.answer = Object.assign({}, d.answer, { declarer: NEXT[d.answer.declarer] || d.answer.declarer });
      if (r.answer.explanation) r.answer.explanation = rotateText(r.answer.explanation);
      if (r.answer.play) r.answer.play = rotateText(r.answer.play);
    }
    if (d.notes) r.notes = Array.isArray(d.notes) ? d.notes.map(rotateText) : rotateText(d.notes);
    r.defense = true;
    return r;
  }

  /** Vrider en giv `steps` steg medsols (standard 1). 0 steg ger en kopia. */
  function rotateDeal(d, steps) {
    const n = steps === undefined ? 1 : ((steps % 4) + 4) % 4;
    let r = n === 0 ? JSON.parse(JSON.stringify(d)) : d;
    for (let i = 0; i < n; i++) r = rotateOnce(r);
    return r;
  }

  const api = { rotateDeal, rotateText };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DealRotate = api;
})(typeof self !== "undefined" ? self : this);
