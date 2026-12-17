const {spawn}=require('child_process');const path=require('path');
let s=Number(process.argv[2]||1);const rnd=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296};
const want=Number(process.argv[3]||5000);const out=[];const d=[...Array(52).keys()];
while(out.length<want){
  for(let i=51;i>0;i--){const j=(rnd()*(i+1))|0;const x=d[i];d[i]=d[j];d[j]=x;}
  const owner=new Array(52);d.forEach((c,i)=>owner[c]=(i/13)|0); // 0=N 1=E 2=S 3=W
  let hp=0,a=0,k=0;const len=[[0,0,0,0],[],[0,0,0,0]];
  for(const p of [0,2]) for(let i=p*13;i<p*13+13;i++){const c=d[i],r=c%13,su=(c/13)|0;len[p][su]++;if(r>8)hp+=r-8;if(r===12)a++;if(r===11)k++;}
  if(a<4||hp<33||hp>37) continue;
  const bal=l=>l.every(x=>x>=2&&x<=5)&&l.filter(x=>x===2).length<=1;
  if(!bal(len[0])||!bal(len[2])) continue;
  const m=new Array(16).fill(0);for(let c=0;c<52;c++)m[owner[c]*4+((c/13)|0)]|=1<<(c%13);
  const five=[0,1,2,3].some(su=>len[0][su]>=5||len[2][su]>=5);
  out.push({hp,k,five,m});
}
const p=spawn(path.join(__dirname,'../../dds/build/cli'));let buf='';p.stdout.on('data',x=>buf+=x);
p.on('close',()=>{buf.trim().split('\n').forEach((l,i)=>{const o=out[i];console.log(o.hp,o.k,o.five?1:0,13-parseInt(l))})});
p.stdin.end(out.map(o=>'R 4 3 '+o.m.join(' ')).join('\n')+'\n');
