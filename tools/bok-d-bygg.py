import json
exec(open('/home/claude/bokD/texter.py').read())
G=json.load(open('/home/claude/bokD/givar.json'))
seats='NESW'
def nxt(s): return seats[(seats.index(s)+1)%4]
SYM={'C':'♣','D':'♦','H':'♥','S':'♠','NT':'NT'}
def alert(calls,i):
    c=calls[i]; prev=[x for x in calls[:i]]
    bids=[(k,x) for k,x in enumerate(prev) if x not in('Pass','Double','Redouble')]
    last=bids[-1][1] if bids else None
    if c=='4NT': return True
    if last=='4NT' and c.startswith('5'): return True
    if c=='2C' and not bids: return True
    if last=='2C' and len(bids)==1 and c=='2D': return True
    if last in('1NT',) and c in('2C','2D','2H') and (i-bids[-1][0])%2==0: return True
    if last=='2NT' and c in('3C','3D','3H') and (i-bids[-1][0])%2==0: return True
    if c=='2NT' and last in('1H','1S') and len(bids)==1: return True
    if len(bids)>=2 and bids[-2][1]=='1NT' and last in('2D','2H') and c in('2H','2S') and (i-bids[-2][0])%2==0: return True
    if len(bids)>=2 and bids[-2][1]=='2NT' and last in('3D','3H') and c in('3H','3S') and (i-bids[-2][0])%2==0: return True
    if len(bids)>=2 and bids[-2][1]=='1NT' and last=='2C' and c=='2D' and (i-bids[-2][0])%2==0: return True
    return False
chap={}
for d in G:
    c,b=d['id'].split(':'); c=int(c); b=int(b)
    s=d['dealer']; auc=[]
    for i,call in enumerate(d['calls']):
        e={'seat':s,'call':call}
        if alert(d['calls'],i): e['alert']=True
        auc.append(e); s=nxt(s)
    lead=d['lead'] if d['lead']!='-' else 'S3'
    bud,spel=T[d['id']]
    res=d['res']
    deal={'id':f'D{c}-{b}','section':f'D:{c}','board':b,'dealer':d['dealer'],'vulnerability':d['vul'],'hands':d['hands'],'auction':auc,
          'openingLead':lead,'answer':{'contract':d['con'],'declarer':d['decl'],'explanation':bud,'play':spel+f"\nBokens resultat: {d['con'][0]}{SYM[d['con'][1:]]} {('NS' if d['decl'] in 'NS' else 'ÖV')} {res}."},
          'flags':{'rotatedToNS':False,'disturbedBidding':any(a['call']!='Pass' for a in auc if (a['seat'] in 'NS')!=(d['decl'] in 'NS')),'misprintCorrected':d['id']=='8:5','textQuality':'egen sammanfattning'},
          'source':{'file':'Grundkurs B Femkorts – Nya Bridgeskolan','chapterDeal':d['id']}}
    chap.setdefault(c,[]).append(deal)
topics=["Introduktion","Trumfstöd","Fortsatt budgivning I","Fortsatt budgivning II","Fortsatt budgivning III","Högfärgsfrågan 2♣","Överföringsbuden 2♦ och 2♥","Inkliv","Upplysningsdubbling","Starka öppningsbud","Svaga öppningsbud"]
for c,deals in chap.items():
    json.dump({'section':f'D{c}','source':'Grundkurs B Femkorts – Nya Bridgeskolan (givar; texterna är egna sammanfattningar)','topic':topics[c-1],'deals':deals},open(f'/home/claude/spel/data/D{c}.json','w'),ensure_ascii=False,indent=1)
print({c:len(v) for c,v in chap.items()})
