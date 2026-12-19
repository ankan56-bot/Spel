# Budmotorn

Ny budmotor för Spel, byggd från grunden i grenen `budmotor`. Påverkar inte iPad- eller iPhone-versionen.

## Filer

- `core.js` – CORE: handvärdering (hp, stödpoäng, håll A/Kx/Dxx/Knxxx, handtyper), bud, laglighet, slutkontrakt och monotona intervall.
- `ostord.js` – OSTÖRD, STÖRD, MOTHAND (första version), MÅLVAL-reserven och slammodulen (essfråga).
- `../../tools/budsim.js` – givgenerator och simulering: `node tools/budsim.js 3000 1 --exempel=10` (lägg till `--dds` för jämförelse med double dummy).
- `../../tests/bid.test.js` – regeltester.

## Princip

Varje beslutsnod är en lista kandidater i prioritetsordning. Samma kandidat används för att **välja** bud (med handen) och för att
**tolka** partnerns bud (utan handen). Därför vet motorn alltid vad varje bud visar – det behövs för att bjuda vidare när någon
frångår facit, för att datorn ska kunna dra fram dolda händer i kortspelet och för kommentarer. Varje bud returnerar regel-ID,
status (BOKREGEL, KOMPLETTERAD, MÅLVAL) och en kort förklaring på svenska.

## Systemval (Jonas, 2026-12-06)

Grund: Jonas regelbok OSTÖRD v14 / STÖRD v1. MOTHAND byggs på Nordisk Standard (2012-08-22).

| Punkt | Val |
|---|---|
| Reverse | 16+ hp |
| Svarshandens höjningar | 6–9 / 10–12 stp (NS), Stenberg 13+ |
| Öppnarens stöd efter en-över-en | 12–15 / 16–18 / 19–21 stp |
| Svagt hopp i svar | Finns inte (NS) |
| Svag tvåa | Höjning till tre = invit 14–16 stp; 2NT används inte (inte heller efter inkliv) |
| Svar på 2♣ | 2♦ väntbud, 2♥/2♠/3♣/3♦ positivt med bra färg; Herbertavslag 0–5 hp |
| Ess- och kungfråga | Jonas egen (EGEN) |
| 1NT med inkliv | Naturligt (NS) |
| 1NT–2♠ | Används inte |
| 1♥–(1♠)–2NT | Stenberg 13+ stp |
| Utspel och markeringar | Spels nuvarande regler |
| Försvar mot 1NT (Landy, 2026-12-19) | 2♣ båda högfärgerna (minst 5–4, 10–16 hp, alert); 2♦/2♥/2♠ naturligt med sexkortsfärg och 10–16 hp; dubbelt = straff 17+ hp; svar på 2♣: bästa högfärgen (pass eller korrigera), 3M invit 10–12 hp, 4M 13+ hp |

## Status

- Klart: CORE, OSTÖRD (öppningar, svar, återbud, 1NT/2NT-systemet, 2♣ med Herbert, svaga tvåor, spärrar), MÅLVAL, essfrågan.
- STÖRD (version 1): A naturligt inkliv (negativ dubbling, nya färger, NT med håll, höjningar, Stenberg, överbud),
  öppnarens återbud efter negativ dubbling, B upplysningsdubbling (redubbelt 10+), C 1NT-inkliv (straffdubbling),
  D störd 2♣, E störd svag tvåa/spärr, H störd 1NT/2NT (naturligt enligt NS), F öppnaren när motståndarna kliver in efter vårt svar,
  G kravpass över vår utgång, M straffdubbling efter visat straffintresse. Övrigt: MÅLVAL i konkurrens
  (inga inviter över motståndarnas bud, delkontraktskonkurrens med säker fit, Lagen om totala stick inte aktiv).
- MOTHAND (första version, Nordisk Standard): inkliv 12–17 (1 i högfärg 10+ med bra femkortsfärg), 1NT-inkliv 15–17,
  hoppinkliv 6–10, upplysningsdubbling 12+/17+, försvar mot spärr, svar på inkliv och på upplysningsdubbling.
- Förenklat: kungfrågan och färgreläer efter essfrågan, splinter (av), artificiella inkliv (behandlas som naturliga).

## Godkända kompletteringar i STÖRD (Jonas, 2026-12-06)

- Negativ dubbling: 6+ hp efter inkliv på ettnivån, 8+ på tvånivån, 11+ på trenivån.
- Femkortshögfärg för svag för naturligt bud: negativ dubbling (visar då 4+ kort).
- 13+ hp, balanserad, håll i inklivsfärgen utan fit: 3NT direkt.
- Störd 2♣: positivt från 6+ hp; dubbelt = positivt utan femkortsfärg eller håll.
- Konkurrens om delkontrakt: 8 trumf på tvånivån, 9 på trenivån; ingen invit över motståndarnas bud.
- Öppnaren får passa med minimum när motståndarna kliver in efter vårt svar.

## Expertgranskning 2026-12-06 (första svaren, 48 rätt / 5 fel)
- Öppning med flera fyrkortsfärger: ♥, sedan ♠, sedan den lågfärg som har flest hp (OSTÖRD-tabellen). 4–4–4–1: lägsta. (Motorn öppnade tidigare lägsta fyrkortsfärgen.)
- Sang utan håll i motståndarnas färg bjuds inte i MÅLVAL: visa en fyrkortsfärg till (även utan 5–4), stöd partnern eller bjud deras färg för att fråga efter håll.
- Stenbergs 2NT efter inkliv kräver inget håll (det är konventionellt).
- Ingen essfråga med 8 hp mittemot 1♣–1♠–4♠ (slamspärren hp + partnerns minimum ≥ 28 räcker).
- BESLUTAT 2026-12-07 (Jonas): essfrågans svar i trumf är 5♣ = 0/4, 5♦ = 1/5, 5♥ = 2, 5♠ = 3 nyckelkort (fyra ess och trumfkungen). Skalan visar ingen trumfdam; storslam kräver att frågaren själv har den.

## Expertgranskning 2 (2026-12-06)
- Svar på 1 i färg: med 11+ hp och en längre färg som måste bjudas på tvånivån bjuds den först (två-över-en), före en kortare fyrkortsfärg på ettnivån. Exempel 1♥–2♦ med ♠AKQ4 ♥J ♦AK8763 ♣92.
- Kompletterad logik: när partnern har bjudit naturlig sang i ostörd budgivning räknas håll i de objudna färgerna som visat (3NT före lågfärgsutgång).
- 1♠/1♥–2♣/2♦–3♣/3♦ (öppnaren höjer svararens lågfärg) visar femkortsfärg i högfärgen: med 4–4 och jämn hand bjuder öppnaren 2NT/3NT. Svararen med trekortsstöd väljer därför högfärgsutgång före 5 i lågfärg (giv 4).

## Filer (uppdelat 2026-12-07)
| Fil | Innehåll |
|---|---|
| core.js | Händer, bud, laglighet, intervall (gemensamt för allt) |
| delar.js | Det gemensamma objektet som delarna nedan registrerar sina funktioner i |
| bas.js | Kandidatlistor, val/tolkning, färgval vid öppning, små hjälpfunktioner |
| noder.js | OSTÖRD: öppningar, svar, återbud, sangsystemet, 2♣/Herbert, svaga tvåor |
| slam.js | Svar på essfrågan och fortsättningen (EGEN skala) |
| malval.js | MÅLVAL-reserven, stoppbud och tolkning av reservbud |
| stord.js | STÖRD: efter motståndarnas inkliv/dubbling |
| mothand.js | MOTHAND: när motståndarna öppnat, konkurrens om delkontrakt |
| ostord.js | Ingången: tillståndet (buildState), val av nod, decide och shownAll |

I webbläsaren och workern laddas filerna i ordningen core, delar, bas, noder, slam, malval, stord, mothand, ostord. I Node räcker `require("js/bid/ostord.js")`.

## Jämförelse med bokens facit (2026-12-07)
`node tools/bokjamforelse.js` låter motorn bjuda varje bud i bokgivarna (A, B, C) med bokens budgivning fram till dess.
Före rättningarna: 2273 av 2524 bud lika (90 %). Efter: 2305 (91 %). Rättade fall ligger i `tests/bok.test.js`.

Rättat (motorfel oberoende av system):
- Inget bud över partnerns utgång/5-läge när målet är att stanna (B11-1, B10-7, C10-5). Partnerns naturliga utgångsbud är aldrig krav.
- Spärröppnaren bjuder inte igen på eget initiativ (B10-4).
- Partnerns preferens till öppnarens färg räcker (A8-3).
- Partnerns naturliga sang (även inkliv) visar håll i objudna färger (C9-3).
- 4♥ med stöd och 17+ stödpoäng mittemot svag tvåa i konkurrens (C10-2).
- Fyrkortshögfärg före 3NT i utgångskrav; egen sjukorts högfärg före inviterad sang (B9-3, B9-5).
- MOTHAND: femkorts högfärg kliver in i stället för upplysningsdubbling med 12–16 hp; 2NT naturligt före överbud efter lågfärgsinkliv; 4♥/4♠-inkliv över spärr med sexkortsfärg och 15+.
- STÖRD 14.2: femkortsfärg ger naturligt bud, fyrkortsfärg negativ dubbling (B7-1, C6-4).
- 20+ balanserad efter 1X–1NT: 3NT. Svar på 3-spärr: 4M med 16+ (14+ med dubbelton), 3NT efter lågfärgsspärr med 15+ och håll, ny högfärg 14+ krav.
- Ingen konkurrens som första bud med under 6 hp (utom efter redubbelt); passad hand inviterar inte till sang i konkurrens; stopp i sang ovanpå partnerns färgbud ger inget.

Systemskillnader (boken ≠ Jonas system): beslut 2026-12-07 – systemet behålls, inga regler ändras efter boken. Bokjämförelsen används bara för att hitta motorfel.

## Bok D – Grundkurs B Femkorts (2026-12-07)
76 givar inlästa (data/D1–D10.json, källa tools/bok-d-givar.txt; texterna är egna sammanfattningar, tools/bok-d-texter.py).
Kontroll: alla 52 kort unika per giv, slutkontrakt och spelförare stämmer, DDS inom ±1 stick från bokens resultat i alla givar.
Ett tryckfel rättat (giv 8:5: Östs ruter AQJ83, inte AQJ82). Givar med Ö/V som spelförare är vridna till N/S som i övriga böcker.
Budmotorn mot bokens facit: 744 bud, 710 lika (95 %). Rättat i motorn: hopp i egen färg är invit, 1♥–1♠–2♣ visar femkorts hjärter,
sang före lågfärg efter lågfärgsinvit, egen sexkorts högfärg går före partnerns lågfärg, överföring efter 1NT-inkliv, femkorts högfärg före 1NT efter partnerns inkliv.
Boken är femkorts – höjningar med trekortsstöd, Blackwood, Stenberg-svar och UD-svar skiljer sig från systemet (inte ändrat).

## Grundkurs B del 2 (2026-12-07)
Kapitel 11 (Svaga öppningsbud, 8 givar) lagt till som D11, och givarna 2:1–2:2 som saknades i del 1. Alla klarar kortkontroll, kontrakt/spelförare och DDS (±1).
Övningshänderna i kapitel 1–7 och 11 (111 st) kördes mot motorn: 104 stämmer och ligger i tests/fixtures/bok-d-teori2.json.
Rättat i motorn (fel mot det egna systemet): svar på upplysningsdubbling av spärr/svag tvåa (pass bara med lång stark trumf, annars bud; 4M med 11+/12+ stp),
2NT 16–18 före UD över svag tvåa, SH:s andra bud efter enkelt återbud (6–10/11–12/13+, sida 14), preferens till partnerns längre färg,
överföring med sexkortsfärg räknar stp (8–9 invit, 10–15 utgång), OH accepterar 2NT-invit efter Stayman/överföring med 16–17 hp (inte medelvärde),
essfråga i stället för blind lillslam med få nyckelkort, trumf = känd åttakortsfit efter essfråga utan fastställd trumf, 3NT över lågfärgsspärr kräver ingång (annars 5m).
Systemskillnader som behålls: fyrkorts högfärg (1a, 2a), essfrågans skala (2h, 2j), 1♣ lovar fyra kort (Stenberg i stället för 3♣), krav på bra färg (två av A/K/D) för svag tvåa och spärr (11:2, 11:8).

## Grundkurs B del 3 (2026-12-07)
Inga nya givar (9:1 och 9:8 fanns redan och stämmer med det nya fotot). 54 övningshänder ur kapitel 8–10: 42 stämmer (tests/fixtures/bok-d-teori3.json).
Rättat enligt OSTÖRD kap 9: ingen upplysningsdubbling med sexkorts lågfärg (kliv in i stället); efter partnerns UD bjuder jämn hand med håll och 13–16 hp 3NT direkt i stället för överbud.
Öppen fråga: OSTÖRD kap 9 säger inkliv 10–16 hp och normalt sexkortsfärg på tvåläget; MOTHAND följer i dag NS (12–17, femkortsfärg).

## Bra färg (beslut 2026-12-07)
Kravet "minst två av A/K/D" för spärr, svag tvåa och hoppinkliv är borttaget. Ny regel (B.goodSuit i bas.js): minst en topphonnör plus en till,
eller knekt med tia eller nia. Tillägg 2026-12-08: spärr på 4 kräver också bra färg (B.goodSuit); ess + knekt räcker också utan tia eller nia (kung + knekt kräver fortfarande tia eller nia). I ogynnsam zon (vi i zonen, motståndarna inte) krävs två topphonnörer – motorn tar därför emot zonen som valfritt fjärde argument till decide().
Samtidigt: SH:s svar efter reverse enligt OSTÖRD sida 14 (preferens/ombud/stöd 6–8, 2NT/fjärde färg/utgång 9+), och utgångsstark öppnare spelar 5–2 i högfärg med kort sidofärg före sang.
Bokjämförelsen: 6 fler spärröppningar rätt (B10-1, B10-3, C9-3, C10-2, D11-2, D11-8); A5-7/A5-8 skiljer (bok A lär inte ut svag tvåa).

## Beslut 2026-12-07 (eftermiddag)
- Stark tvåfärgshand (minst 11 kort i två färger, 15+ hp) visar andra färgen i konkurrens på högst trenivån (STORD-KONKURRENS-TVAFARG).
- Svar på partnerns upplysningsdubbling räknas i stödpoäng (partnern lovar trekortsstöd): hopp till tvåläget 8–10 stp, till treläget 11–12 stp med femkortsfärg, utgång i högfärg 13–16 stp med femkortsfärg (MH-UD-UTG).
- Svar på partnerns inkliv med sang: motorns NS-intervall behålls (1NT 8–10, 2NT 11–13).
- 2♣: undantag för obalanserad hand med 19 hp och minst nio säkra stick (B.sureTricks).
- Öppna: spärr i fjärde hand; inkliv på tvånivån (OSTÖRD kap 9 eller NS).

## Logiska fel ur bok B och C (2026-12-07)
- Stayman: 4M med 10–15 stp och 3M med 8–9 stp (OSTÖRD sida 20; tidigare krävdes 11 stp). 1NT–2♣–2♦–2M är invit 7–9 med 5–4 i högfärgerna, och öppnaren accepterar med 16–17.
- Kravpass gäller inte när vår sida öppnade med spärr – utgången kan vara offerbud.
- Naturligt inkliv även efter att motståndarna öppnat och svarat (MH-R-INKLIV).
- Höjning av partnerns inkliv lovar trekortsstöd.
- Fritt bud efter partnerns upplysningsdubbling när motståndaren bjuder (MH-UD-FRI, 7–12 hp, femkortsfärg).

**Rättningar 2026-12-08 (bokjämförelse E8-2, E8-9, E11-11):** svar på partnerns dubbling väljer vid lika långa färger den högsta, men hjärter före spader med 4–4 i högfärgerna; hopp med 8–10 stp går därför i fyrkortshögfärg före lågfärg. Mot spärr bjuds en stark sexkortsfärg (två topphonnörer, under 17 hp) naturligt i stället för upplysningsdubbling.

## FunBridge-boken (2026-12-11)
Motorn jämförs med FunBridge-boken (data/H*.json) i `tests/funbridge.test.js`: 257 av 299 Nord/Syd-bud som boken (tidigare 236).
Kompletterad logik, byggd från bokens givar:
- Upplysningsdubblarens andra bud (MH-UDR): stöd 16–18 / 19–21 / 22+ stp efter svagt svar, egen femkortsfärg eller sang 18–20 visar styrka, annars pass.
- Fritt bud med utgång efter partnerns upplysningsdubbling av spärr när motståndarna höjer (MH-UD-FRI-UTG).
- Inklivarens andra bud efter partnerns överbud eller nya färg (MH-IR): minimum visas med billigaste bud.
- Störd 1NT: femkorts högfärg med utgångsstyrka hoppar till tre; öppnarens fortsättning efter partnerns dubbling (STORD-H-OH).
- Negativ dubbling: öppnaren konkurrerar med fyrkortsstöd; hopp i ny färg med 18+ hp; naturlig femkorts lågfärg före dubbelt när ingen högfärg är objuden.
- Öppnarens återöppningsdubbling (STORD-REO) och svaren på den.
- Delkontraktskonkurrens spelar i fitfärgen i stället för sang.

## Systemval 2026-12-11 (Jonas, efter FunBridge-förklaringarna)
- Enkel höjning efter motståndarnas inkliv med trekortsstöd (6–9 stp).
- Motbud över vår 1NT: ny färg på två- eller trenivån utan hopp är svag och att spela; dubbelt är negativ upplysning från 6 hp (4 efter 2NT);
  utgångskrav: hopp i femkorts högfärg, 3NT med håll, överbud i deras färg (frågar efter håll). Öppnaren efter dubbelt räknar med 6+ hp (10+ på trenivån).
- 1NT–3♣/3♦: invit med bra sexkortsfärg och 6–9 hp; öppnaren bjuder 3NT med 16–17, eller 15 och honnör i färgen.
- 2NT–överföring: superaccept till fyra i högfärgen med 21 hp och fyrkortsstöd.
- Efter partnerns inkliv på tvånivån: 2NT 11–12, 3NT 13+ med håll (3NT före lågfärgsutgång).
- Överbud med stöd även när öppnarens partner har bjudit en färg; inklivaren visar minimum med billigaste bud.
- Dubblarens andra bud även efter spärr och när högerhand bjuder; hopp till fem i partnerns lågfärg med stöd och fördelning;
  inkliv på trenivån över spärr med bra femkorts högfärg.
- Efter deras 1NT-inkliv är svararens färgbud naturliga och inte krav (familj C) – öppnaren använder inte ostörd två-över-ett.

## Färgbytestest
`tests/fargbyte.test.js` byter ♣↔♦, ♥↔♠ och båda i FunBridge-givarna och kontrollerar att motorn fattar samma beslut i den bytta färgen.
Kvarvarande skillnader är konventionella bud (Stayman, överföringar), nivåskillnader (en färg går att bjuda på ettnivån men inte den andra)
och avsiktliga ordningsregler (hjärter före spader vid två fyrkortsfärger, högre färg vid lika längd, svag tvåa finns inte i klöver).

## FunBridge, andra omgången (2026-12-11)
- Svar på upplysningsdubbling: hopp visar 9–11 stödpoäng (FunBridge 9–12 htp); 1NT 6–10 hp med håll. Hopp till trenivån i lågfärg kräver femkortsfärg – annars 1NT med håll. Två fyrkorts lågfärger: klöver.
- Hoppsvaret tolkas nu som hopp (tidigare som lägsta nivå), och dubblaren går till utgång när mittvärdet av partnerns spann räcker.
- Öppnaren efter 1X–(D)–RD–(flykt): sexkortsfärg ombjuds på tvånivån (12–15 hp).
- I konkurrens räcker 25 stödpoäng med högfärgsfit till utgång – inget utrymme att invitera.

## Luckor (2026-12-11)
`tools/luckor.js` slumpar givar och listar budsituationer där ingen särskild regel finns (motorn faller tillbaka på målval eller reservpass),
abstraherat så att färgerna byts mot roller (a b c = våra, x y = deras). `--starka` visar bara pass med en hand som borde bjuda.
`tools/jamfor.js <katalog>` låter två motorversioner bjuda samma givar och räknar skillnaden i IMP med double dummy.

Fyllda luckor (kompletterad logik, id med KOMPL – grundreglerna är orörda):
- Öppnaren efter 1X–(inkliv)–P–(P): 2NT/sang 18–19 med håll, hopp i bra sexkortsfärg 16–18, ombud i sexkortsfärg, ny femkortsfärg (13+ med två femkortsfärger, även på trenivån). Återöppningsdubbling tillåts också med 18+ hp och lång egen färg.
- Öppnaren efter 1X–(1NT)–P–(P): straffdubbling 16+, sexkortsfärg eller två femkortsfärger på tvånivån.
- Öppnaren efter 1X–(D)–P–(färg): samma naturliga bud.
- Efter (1X)–P–(svar): upplysningsdubbling med fyra-fyra i de objudna högfärgerna (12–17 hp); mot deras 1NT-svar dubbelt med 16+.
- Dubblaren efter (1X)–D–(2X)–P–(P): stark hand (17+) bjuder egen femkortsfärg eller dubblar igen.

Jämförelse mot föregående version: 4000 givar, 66 med olika slutkontrakt, +99 IMP (double dummy).
- (20 000 givar) Öppnaren efter 1X–P–P–(inkliv i fjärde hand): samma naturliga bud, men ingen dubbling (partnern har 0–5 hp och straffpassar i onödan). Öppnaren efter 1X–P–P–(D): ombud eller ny färg. Återöppningsdubbling med 18+ hp kräver inte trekortsstöd i alla objudna färger och tillåter dubbelton i deras färg. Jämförelse: 6000 givar, +78 IMP.

## Samstämmighetstest (2026-12-11)
`tools/samstammighet.js` kontrollerar efter varje bud att den verkliga handen ryms i partnerns bild av den (poäng, längder, jämn hand).
Rättat: 3M efter 2NT–överföring tolkades som superaccept; återöppningsdubbling med 18+ visar högst dubbelton; överbud och ombud i kompletterad logik har tolkning.
Prövat men avstängt: att partnern räknar med reservbudens bredare intervall (UNION i bas.js) – ärligare men −27 IMP på 5000 givar.
Kvarstående avvikelser (val, inte tolkning): ny färg som söker sang utan fyra kort (beslut 2026-12-07), falsk preferens med dubbelton, stark dubblare som passar partnerns svar.

## Balansering (2026-12-17, OSTÖRD v14 kap 9)
Efter deras öppning på ett i färg och pass–pass: 1NT 12–14, 2NT 19–21, inkliv 8–15 (ettnivån) / 10–15 (tvånivån),
upplysningsdubbling 10+ (jämn hand 15+ eller obalanserad 16+ utan krav på stöd). Hoppinkliv oförändrat 6–10.
Därefter gäller vanliga svar och återbud med 3 hp omräknat efter 1NT/dubbelt och 2 hp efter färginkliv (partnern drar av, balanseraren lägger till).
Jämförelse: 40 000 givar, 905 med olika slutkontrakt, netto +824 IMP (double dummy, ingen i zonen).

## 2NT–4♣/4♦ slaminvit (2026-12-17)
Sexkorts lågfärg, ingen fyrkorts högfärg och minst 29 hp tillsammans (boken sida 24–25). Svararen har minst 9 hp, som boken (ingen extra spärr på toppar). Boken anger inte öppnarens svar:
essfråga 4NT med minst tre nyckelkort, annars 5 i lågfärgen. Utan spärren kunde paret tvingas till slam med två nyckelkort borta.
