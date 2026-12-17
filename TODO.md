# Att göra

## Nästa
- [ ] Handbibliotek: fler böcker/teman. Bok A (88 givar, A1–A11), Bok B (88 givar, B1–B11) och Bok C (120 givar, C1–C10) är inne. Kontrollera nya filer med `node tools/validate-deals.js <fil>`.
- [ ] Rätta OCR-fel i givtexterna (se `flags.textQuality` i datafilerna; sämst: B8-4, B9-2, B9-5, B9-6, B11-7, B11-8).
- [ ] Störd budgivning: modulen ska spela som Ö/V (originalorienteringen finns i exportfilen men är inte importerad än).
- [ ] Synk mellan två iPads: testa den riktiga anslutningen (PeerJS) på GitHub Pages.
- [ ] Spara framsteg per spelare (vilka givar som varit rätt/fel).

## Önskemål 2026-12-10 (nästa omgång)
- [x] Ny startsida: behåll logon, tre knappar – Träna själv, Spela med andra (dagens rumskod), Utmana.
- [x] Utmana på samma iPad (js/challenge.js): 6 slumpade G-givar, spelare 1 och sedan 2 som Syd, IMP per giv, statistik per par (senaste 5), historik, ”Spela om samma givar” och ”Utmana på nytt”. Sparas lokalt (localStorage ”spel-utmaningar”) i en form som passar Firebase.
- [ ] Utmana mellan iPads via servern (js/online.js, firestore.rules): vänkod, vänlista, 24 h, ställning per vän – byggt 2026-12-12, testas på riktiga iPads. Konto med e-post finns (anonymt konto kopplas, uid behålls). Kvar: pushnotiser, Apple-inloggning (kräver Apple Developer); tiden kontrolleras bara i appen.
- [ ] Stopp- och alertkort, automatiskt: konstgjorda bud (t.ex. överföring) alertas, hoppbud får stoppkort; tryck på budet för förklaring.
- [ ] Skrivna förklaringar till bud och spel för de genererade givarna (G).
- [ ] Välj alla teman med ett tryck (sparat till senare).
- [ ] Funbridge mobilversion som förebild – Jonas skickar skärmdumpar.
- [ ] Server: rapportera giv och spara giv (Firebase-uppgifter kommer från Jonas).

## Senare
- [x] **Snabbare dubbeldummy**: DDS 3.1 som WebAssembly (`dds/`). Kontrollera på iPad att tabellen kommer fram på någon sekund.
- [ ] Riktigt par-resultat (med poäng och zon) i stället för "högsta kontrakt som går hem".
- [ ] **Generera givar själva** med facit (slumpa händer per tema, låt lösaren och budreglerna kontrollera).
- [x] Datorns utspelsregler och markeringar ur boken *Spelföring* – `js/play-rules.js` (utspel: samma kort som boken i 195 av 208 givar, se `node tools/check-leads.js`).
- [x] Ärlig dator: slumpar de dolda händerna i stället för att se dem (`js/single-dummy.js`).
- [x] Ärlig dator: läser utspel och markeringar (lågt = positivt) när händerna slumpas.
- [ ] Ärlig dator: hämta budens betydelser från budmotorn (Nordisk standard) i stället för egna tumregler.
- [ ] Poängräkning (kontrakt, överstick/straff, zon).
- [ ] Mer struktur: flytta CSS till en egen fil och budmotorn till en egen modul.
- [ ] Träna försvarsspel med en spelare (datorn spelar partnern).
- [ ] Utspelsövning: be spelaren välja utspel och jämför med facit.
- [x] Boken **Försvar** (2026-12-08): 19 försvarsfällor i 3 kapitel (`data/F1–F3.json`), alltid i försvarsläge. Datorns vanliga utspel låter kontraktet gå hem på pricken, ett annat utspel slår det (double dummy). Skapas med `node tools/forsvar-gen.js` och läggs in med `node tools/forsvar-bygg.js`; test: `tests/forsvar.test.js`. Texten till spelet är skriven ur facit – handskrivna kommentarer och fler givar (t.ex. byte i andra sticket, ta ess eller vänta) återstår.
- [ ] **Tävling mot andra personer, upp till 4 (idé 2026-12-08):** alla får samma 6 givar, var och en bjuder och spelar mot datorn inom 24 timmar (inte samtidigt). Resultat per giv jämförs som duplikat, omräknat till IMP (mot givens snitt eller alla mot alla), och ger en placeringstabell med vinnare; efteråt kan man se den andres budgivning och utspel. Vinster och förluster räknas över tid. Beslut 2026-12-08: utmaningen startar med en push-notis som frågar om man vill anta utmaningen (Ja/Nej); status visas i appen och push ger "pling" när det är din tur och när resultatet är klart. Kompisar måste först kopplas ihop en gång (vänkod eller länk) och ha godkänt notiser (kräver appen på hemskärmen och iPadOS 16.4 eller senare); direktsynken mellan iPadarna ändras inte. Kräver en liten databas (Firebase Spark, gratis, tänkt) för utmaningar, resultat och historik. Att bestämma: namn eller inloggning, lås så att en påbörjad giv inte kan göras om, fast slumpfrö för datorn så att båda möter samma motståndare, vad som gäller om bara en hinner spela.
- [ ] **Konto, vänlista och "Spela ihop" (idé 2026-12-08):** man loggar in en gång (e-post eller Apple-konto, helst inte bara ett namn) och förblir inloggad; uppdateringar av appen kräver ingen ny inloggning. Vänkod eller länk kopplar ihop två personer på servern. Tryck på en väns namn och "Spela ihop": vännen får en push (Ja/Nej) och vid Ja skapar appen rumskoden åt båda, så att livespelet startar utan att man skriver in något. Själva kortspelssynken går som i dag direkt mellan iPadarna; servern hjälper bara till att hitta varandra. Byggs ihop med tävlingen ovan (samma konto, vänlista och push).
- [ ] **Fler möjligheter med servern (idéer 2026-12-08, bygger på kontot ovan):**
  - Mest värde: framsteg som följer med kontot (givar och böcker rätt/fel, på iPad och iPhone); repetition av missade givar efter några dagar; statistik över tid per bok och tema (hur ofta man bjuder rätt mot facit); veckans giv där alla spelar samma giv och jämför.
  - Spela mot andra: parspel (Nord/Syd mot datorn, jämför med andra par), ranking eller liga bland vännerna per månad, titta på hur en vän bjöd och spelade en giv efter att man spelat den själv.
  - Praktiskt: backup och byte av iPad utan att förlora något; nya givar och böcker via servern utan app-uppdatering; felrapport med ett tryck som skickar givnummer och ställning.
  - Senare och större: lärare/elev (läraren tilldelar givar och ser resultat); tung dubbeldummy-analys på en separat server ("du missade i stick 4").
  - Föreslagen start: framsteg och statistik på kontot.

- [x] Spela försvar: givarna vrids så att datorn spelar kontraktet (`js/deal-rotate.js`).

- [x] B-boken granskad klart (2026-12-05): tryckfel, budtabeller och texter kontrollerade och godkända. Varje rättad giv har en anteckning i `notes`. Ska inte tas upp igen.
- [x] Bok A inläst (88 givar, 11 kapitel) från bokens sidor, 2026-12-05. Tryckfel i A5-8, A8-3, A11-5 och vridet diagram i A11-8 rättade och godkända (se `notes`). Språkliga småfel i texterna rättade.

## Budmotorn – beslut 2026-12-06
- Vänta tills expertgranskningen är klar: inga fler genererade givar (behåll G1–G16, 320 st; ändrat 2026-12-08 på Jonas begäran: G17–G41, 1000 nya givar med dubbeldummy-kontroll, lagda till), inga fler spelkommentarer (5 exempel finns), inga speltips om spelarens egna kort (krav om det byggs: klart inom 5 s, bara med WebAssembly-DDS).
- Ordning: testadress för budmotor-grenen → dela upp js/bid/ostord.js → expertgranskningar och MOTHAND → slå ihop budmotor med iPad/iPhone.
- Beslutat 2026-12-07: essfrågans skala i trumf är 5♣ = 0/4, 5♦ = 1/5, 5♥ = 2, 5♠ = 3 (fem nyckelkort: fyra ess och trumfkungen). Visar ingen trumfdam.

## Budmotorn – luckor i motståndarbudgivning (2026-12-07)
Fylls efter expertgranskningen av MOTHAND. Inget av detta är byggt. Sparat till senare (beslut 2026-12-08), Landy inkluderat.
Mätning (3000 slumpgivar, 2026-12-08): ca 2,4 % av givarna har en tvåfärgshand över motståndarnas 1NT (motorn passar alltid), ca 0,5 % över starkt 2♣ och ca 3,7 % direkta tvåfärgshänder (5-5, 8+ hp) över andra öppningar (motorn passar i drygt hälften). Totalt ca 5 % av givarna. Nordisk Standard (nordisk_standard.pdf) har inget om Landy, tvåfärgsbud, utspelsdubbling, svarsdubbling eller Lightner – reglerna får bestämmas själva.
- [ ] **Försvar mot motståndarnas 1NT och starka 2♣:** i dag passar motorn (`MH-PASS-STARK`). Behövs: Landy eller motsvarande, dubbling av 1NT och inkliv i färg.
- [ ] **Tvåfärgsbud direkt över ett 1-bud:** överbud som visar 5-5 i två färger och 2NT för de två lägsta färgerna.
- [ ] **Utspelsdubbling, svarsdubbling och Lightner.**

## Givar att titta på senare (sparade 2026-12-13)
- [ ] **G3-11, G3-13, G3-14, G3-15 – 1NT–3♣/3♦–3NT:** öppnaren accepterar inviten och alla fyra går en bet med bästa försvar. Accepterar motorn för lätt? (regeln NT-3LAG-3NT i js/bid/noder.js)
- [ ] **G7-18 – 1♥–1♠–2♥–3♥, pass:** Nord passar inviten med 12 hp, sex hjärter och singel, fast 4♥ går hem (11 stick).

## Spelanalys, kolumn 3 (sparat 2026-12-16)
- [ ] **"Så gick spelet":** kort berättelse om hur sticken kom till och vilket stick som avgjorde, för givar där analysen annars bara ger en mening. Väntar.

## Egna givar för Tävling och Utmana (idé 2026-12-18)
Idé: givar som bara används i tävling och utmaning och som inte går att träna på i förväg. I dag drar båda ur bok G (1 340 givar, G1–G42): Utmana 5 slumpade givar (helst osedda), veckotävlingen 10 givar valda efter veckonumret, samma för alla. Den som tränat mycket kan alltså ha sett givarna.
- [ ] Bestäm antal: veckotävlingen behöver ca 520 givar på ett år; Utmana klarar sig med färre, men samma givar återkommer då oftare. Förslag: några hundra till att börja med, fyll på efter hand.
- [ ] Skapa dem med samma motor som G-givarna (budgivning kvalitetskontrollerad, dubbeldummy), men utan facit och texter i förväg; de visas först efteråt. Måste hållas utanför träningslistorna.
- [ ] Var de ligger: i repot (GitHub Pages) kan alla läsa filerna, så det är bara en artighetsspärr bland vänner. Riktigt skydd kräver att givarna ligger i Firebase och hämtas när tävlingen startar. Att bestämma.
- [ ] Veckotävlingen drar i dag utan hänsyn till vad man spelat förut; ev. undvika givar som någon redan spelat.
