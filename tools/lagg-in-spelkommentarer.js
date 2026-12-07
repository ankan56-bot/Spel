/* Lägger in spelkommentarerna från tools/kommentarer/spel.json i data/G*.json (meta.playComment).
   Varje kommentar sparar budgivningen och den ärliga spelföljden den skrevs för (forAuction, forPlay),
   så att tools/bjud-om.js kan märka kommentaren när buden eller spelet ändras. DDS krävs. */
const fs = require("fs"), path = require("path");
const { honestPlay } = require("./spelplan.js");
const { createNativeSolver } = require("./native-dds.js");
const k = JSON.parse(fs.readFileSync(path.join(__dirname, "kommentarer/spel.json"), "utf8"));
const ddir = path.join(__dirname, "../data"), solver = createNativeSolver();
let n = 0;
for (const f of fs.readdirSync(ddir).filter((x) => /^G\d+\.json$/.test(x))) {
  const file = JSON.parse(fs.readFileSync(path.join(ddir, f), "utf8"));
  let touched = false;
  for (const d of file.deals) {
    const c = k[d.id]; if (!c) continue;
    const auc = d.auction.map((x) => x.call).join(" ");
    const old = d.meta.playComment;
    let play = old && old.forAuction === auc && old.forPlay ? old.forPlay : null;
    if (!play || d.meta.playCommentNeedsReview) play = honestPlay(solver, d).play;
    d.meta.playComment = { title: c.title, text: c.text, tip: c.tip || "", forAuction: auc, forPlay: play };
    delete d.meta.playCommentNeedsReview;
    touched = true; n++;
  }
  if (touched) fs.writeFileSync(path.join(ddir, f), JSON.stringify(file, null, 1) + "\n");
}
solver.close();
console.log(`${n} spelkommentarer inlagda.`);
