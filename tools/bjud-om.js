/* Räknar om facit för de genererade givarna (data/G*.json) med budmotorns nuvarande regler.
   Kör: node tools/bjud-om.js [--prov] [--ersatt] [--spel]   (--spel = spela också om givar med spelkommentar ärligt och jämför spelföljden)     (--prov = visa ändringarna utan att spara; DDS krävs: bash dds/build-native.sh)
   Händerna ändras aldrig. Rapporten visar:
     - givar där budgivningen ändrades (före → efter)
     - givar som inte längre passar sitt tema (de bör bytas ut: kör tools/generera.js för temat)
     - givar med handskriven kommentar som behöver granskas eftersom facit ändrades */
const fs = require("fs"), path = require("path");
const C = require("../js/bid/core.js");
const { THEMES, NS } = require("./teman.js");
const G = require("./generera.js");
const { createNativeSolver } = require("./native-dds.js");

const dry = process.argv.includes("--prov"), replace = process.argv.includes("--ersatt"), spel = process.argv.includes("--spel");
const { honestPlay } = require("./spelplan.js");
const playReview = [];
const replaced = [];
const dir = path.join(__dirname, "../data");
const solver = createNativeSolver();
let total = 0, changed = 0;
const notTheme = [], review = [], diffs = [];
for (const f of fs.readdirSync(dir).filter((f) => /^G\d+\.json$/.test(f)).sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)))) {
  const file = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const ti = parseInt(f.slice(1)) - 1, theme = THEMES[ti];
  file.deals = file.deals.map((d) => {
    total++;
    const { calls, log } = G.bid(d);
    const before = d.auction.map((x) => x.call).join(" "), after = calls.join(" ");
    const first = log.find((x) => x.call !== "Pass");
    if (!theme || !first || NS(first) === !!theme.ewOpens || !theme.ok(log)) notTheme.push(`${d.id}: ${C.pretty ? after.split(" ").map(C.pretty).join(" ") : after}`);
    if (before === after && spel && d.meta && d.meta.playComment && !d.meta.playCommentNeedsReview) {
      // Samma bud: kontrollera att den ärliga spelmotorn fortfarande spelar som när kommentaren skrevs
      if (honestPlay(solver, d).play !== d.meta.playComment.forPlay) { d.meta.playCommentNeedsReview = true; playReview.push(d.id + " (spelet ändrat)"); }
    }
    if (before === after && d.meta && d.meta.engine === G.ENGINE) return d;
    const ct = C.contract(calls, d.dealer);
    if (!ct) { notTheme.push(`${d.id}: alla passar`); return d; }
    const tricks = G.ddTricks(solver, d, ct);
    if (ct.level + 6 - tricks >= 2) notTheme.push(`${d.id}: ${C.pretty(ct.call)} går ${ct.level + 6 - tricks} bet – inte en lärorik giv längre`);
    if (replace && !theme.tool && notTheme.length && notTheme[notTheme.length - 1].startsWith(d.id + ":")) {
      const seen = new Map(); for (const x of file.deals) { const k = x.auction.map((a) => a.call).filter((c) => c !== "Pass").join(" "); seen.set(k, (seen.get(k) || 0) + 1); }
      const nd = G.findReplacement(solver, ti, seen, 900000007 + ti * 104729 + d.board * 7777, { id: d.id, section: d.section, board: d.board });
      if (nd) { replaced.push(d.id); if (d.meta && d.meta.comment) review.push(d.id + " (ny giv – skriv ny kommentar)"); return nd; }
    }
    const nd = G.buildDeal({ ...d, auction: log }, log, calls, tricks, theme, { id: d.id, section: d.section, board: d.board, seed: d.meta && d.meta.seed });
    if (d.meta && d.meta.playComment && before !== after) { nd.meta.playComment = d.meta.playComment; nd.meta.playCommentNeedsReview = true; playReview.push(d.id + " (budgivningen ändrad)"); }
    else if (d.meta && d.meta.playComment) { nd.meta.playComment = d.meta.playComment; if (d.meta.playCommentNeedsReview) nd.meta.playCommentNeedsReview = true; }
    if (d.meta && d.meta.comment) { nd.meta.comment = d.meta.comment; if (before !== after || d.meta.commentNeedsReview || (d.meta.comment.forAuction && d.meta.comment.forAuction !== after)) { nd.meta.commentNeedsReview = true; review.push(d.id); } }
    if (before !== after) { changed++; diffs.push(`${d.id} (${theme.name})\n  före:  ${before.split(" ").map(C.pretty).join(" ")}\n  efter: ${after.split(" ").map(C.pretty).join(" ")}`); }
    return nd;
  });
  file.engine = G.ENGINE;
  if (!dry) fs.writeFileSync(path.join(dir, f), JSON.stringify(file, null, 1) + "\n");
}
solver.close();
console.log(`${total} givar, ${changed} med ändrad budgivning${dry ? " (provkörning – inget sparat)" : ""}.`);
if (diffs.length) console.log("\nÄndrade givar:\n" + diffs.join("\n"));
if (notTheme.length) console.log("\nPassar inte längre sitt tema (bör bytas ut):\n" + notTheme.map((x) => "  " + x).join("\n"));
if (playReview.length) console.log("\nSpelkommentarer att granska: " + playReview.join(", "));
if (replaced.length) console.log("\nErsatta med nya givar: " + replaced.join(", "));
if (review.length) console.log("\nHandskrivna kommentarer att granska: " + review.join(", "));
