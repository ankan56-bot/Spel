// Kör: node tests/fargbyte.test.js – reglerna ska vara generella. Byter färger i FunBridge-givarna (ruter<->klöver, hjärter<->spader, båda) och jämför motorns bud.
const fs=require("fs"),O=require("../js/bid/ostord.js"),C=require("../js/bid/core.js");
const assert=require("assert"),D=require("path").join(__dirname,"..","data");
// Lägsta antal bud med samma beslut efter bytet (resten: konventionella bud, nivåskillnader och avsiktliga ordningsregler)
const MIN={"♣↔♦":318,"♥↔♠":254,"båda":218};
const P={"♣↔♦":{C:"D",D:"C",H:"H",S:"S"},"♥↔♠":{C:"C",D:"D",H:"S",S:"H"},"båda":{C:"D",D:"C",H:"S",S:"H"}};
const tc=(c,m)=>{const x=c.match(/^([1-7])([CDHS])$/);return x?x[1]+m[x[2]]:c};
const th=(h,m)=>{const o={};for(const s of "SHDC")o[m[s]]=h[s];return o};
const deals=[];for(const f of fs.readdirSync(D).filter(f=>/^H\d+\.json$/.test(f)))deals.push(...JSON.parse(fs.readFileSync(D+"/"+f)).deals);
const verbose=process.argv[2]==="-v";
for(const [name,m] of Object.entries(P)){
  let same=0,tot=0,skip=0,bok=0,bokTot=0;const diffs=[];
  for(const d of deals){
    const A=d.auction.map(a=>a.call),At=A.map(c=>tc(c,m));
    let ok=true;for(let i=0;i<At.length;i++)if(!C.legal(At.slice(0,i),d.dealer,At[i])){ok=false;break}
    if(!ok){skip++;continue}
    const Ht={};for(const s of "NESW")Ht[s]=th(d.hands[s],m);
    d.auction.forEach((a,i)=>{if(a.seat!=="N"&&a.seat!=="S")return;
      const r0=O.decide(d.hands[a.seat],A.slice(0,i),d.dealer).call,r1=O.decide(Ht[a.seat],At.slice(0,i),d.dealer);
      tot++;if(r1.call===tc(r0,m))same++;else diffs.push(`${d.source.id} ${a.seat} [${At.slice(0,i).join(" ")}] original ${r0}→väntat ${tc(r0,m)}, bytt ${r1.call} (${r1.id})`);
      bokTot++;if(r1.call===At[i])bok++;});
  }
  console.log(`${name}: ${deals.length-skip} givar med laglig budgivning efter bytet (${skip} hoppade). Samma beslut: ${same}/${tot}. Som boken: ${bok}/${bokTot}`);
  if(verbose)diffs.forEach(x=>console.log("   "+x));
  assert.ok(same>=MIN[name],`${name}: ${same} bud med samma beslut, minst ${MIN[name]} väntat`);
}
console.log("fargbyte.test.js: ok");
