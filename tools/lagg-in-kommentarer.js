/* Lägger in lärarkommentarerna från tools/kommentarer/G*.json i data/G*.json (meta.comment).
   Kommentaren sparar också facitbudgivningen den skrevs för, så att en senare ändring syns. */
const fs = require("fs"), path = require("path");
const kdir = path.join(__dirname, "kommentarer"), ddir = path.join(__dirname, "../data");
let n = 0, miss = 0;
for (const f of fs.readdirSync(kdir).filter((x) => /^G\d+\.json$/.test(x))) {
  const k = JSON.parse(fs.readFileSync(path.join(kdir, f), "utf8"));
  const file = JSON.parse(fs.readFileSync(path.join(ddir, f), "utf8"));
  for (const d of file.deals) {
    const c = k[d.id];
    if (!c) { miss++; continue; }
    d.meta.comment = { title: c.title, text: c.text, tip: c.tip || "", forAuction: d.auction.map((x) => x.call).join(" ") };
    delete d.meta.commentNeedsReview;
    n++;
  }
  fs.writeFileSync(path.join(ddir, f), JSON.stringify(file, null, 1) + "\n");
}
console.log(`${n} kommentarer inlagda, ${miss} givar utan kommentar.`);
