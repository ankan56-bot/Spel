// Körs så här: bash dds/build-native.sh; node sim.js 11 20000 > a.txt; node sim.js 22 20000 > b.txt; cat a.txt b.txt > all.txt; node analys.js
const r=require('fs').readFileSync('all.txt','utf8').trim().split('\n').map(l=>l.split(' ').map(Number));
const T=[20,50,90,130,170,220,270,320,370,430,500,600,750,900,1100,1300,1500,1750,2000,2250,2500,3000,3500,4000];
const imp=d=>Math.sign(d)*T.filter(t=>Math.abs(d)>=t).length;
const score=(lvl,t,v)=>t>=lvl+6?(lvl===7?(v?2220:1520):(v?1440:990)+(t-12)*30):-(v?100:50)*(lvl+6-t);
console.log('n',r.length);
console.log('hp kings n share13');
for(let h=33;h<=37;h++)for(const k of [4,3,2]){const x=r.filter(q=>q[0]===h&&q[1]===k);if(x.length>50)console.log(h,k,x.length,(100*x.filter(q=>q[3]===13).length/x.length).toFixed(0))}
for(const five of [0,1]){for(const k of[4,3]){const x=r.filter(q=>q[2]===five&&q[1]===k&&q[0]>=35);console.log('five',five,'k',k,'35+',x.length,(100*x.filter(q=>q[3]===13).length/x.length).toFixed(0))}}
const strat={
 base:q=>q[0]>=36?7:6,
 allK:q=>q[1]===4&&q[0]>=36?7:6,
 k35:q=>q[1]===4&&q[0]>=35?7:6,
 k35five:q=>q[1]===4&&(q[0]>=36||(q[0]===35&&q[2]))?7:6,
 kAlways:q=>q[1]===4?7:6,
 d35:q=>q[0]>=35?7:6,
 hyb35:q=>q[0]>=36||(q[0]===35&&q[1]===4)?7:6,
 hyb34:q=>q[0]>=36||(q[0]>=34&&q[1]===4)?7:6,
 hyb34five:q=>q[0]>=36||(q[1]===4&&(q[0]===35||(q[0]===34&&q[2])))?7:6,
};
for(const n in strat){ if(n==='base')continue; for(const v of[0,1]){let s=0,ch=0;for(const q of r){const a=strat.base(q),b=strat[n](q);if(a!==b){ch++;s+=imp(score(b,q[3],v)-score(a,q[3],v))}}
 console.log(n,v?'vul':'nv','changed%',(100*ch/r.length).toFixed(1),'IMP/changed',(s/(ch||1)).toFixed(1),'IMP/deal',(s/r.length).toFixed(2))}}
