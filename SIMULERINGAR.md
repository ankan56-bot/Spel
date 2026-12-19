# Simuleringar och mätningar

Sammanställt 2026-12-17 ur commits, pull requests och tidigare chattar. Listan kan sakna små provkörningar, och rådata är oftast inte sparade.
"DD" = dubbeldummy (alla kort synliga), som gynnar spelföraren något.

## Slam och kungfråga

### Kungfråga 5NT i sang (2026-12-17)
40 000 givar: balanserade händer, alla fyra ess, 33–37 hp. Skript: `tools/sim-kungfraga-sang/`.

Andel givar med 13 stick:

| hp | alla 4 kungar | en kung saknas |
|---|---|---|
| 33 | 41 % | 34 % |
| 34 | 59 % | 45 % |
| 35 | 77 % | 57 % |
| 36 | 89 % | 69 % |
| 37 | 96 % | 78 % |

Alla kungar, med femkortsfärg / utan: 34 hp 70 / 47 %, 35 hp 85 / 68 %.

IMP per giv i urvalet mot "7 från 36 hp utan att fråga" (ozon / zon):

| Regel för att bjuda 7 | IMP |
|---|---|
| Alla kungar och 36+ | −0,06 / −0,07 |
| 35+ direkt | +0,47 / +0,53 |
| 36+ direkt, 35 med alla kungar | +0,45 / +0,52 |
| 36+ direkt, 34–35 med alla kungar | +0,57 / +0,65 |
| 36+ direkt, 35 med alla kungar, 34 med alla kungar och femkortsfärg | +0,67 / +0,78 |

Inget är ändrat i motorn.

### Datorn frågar själv om kungar (2026-12-17)
12,7 miljoner slumpgivar, 1,6 miljoner bjudna (N/S minst 26 hp), 2 467 olika slutkontrakt.
2 077 storslammar som gick hem missades och 387 som gick bet undveks: netto −19 231 IMP (−7,8 per ändrad giv).
Beslut: datorn svarar på kungfrågan men ställer den inte.
På 28 genererade givar (G19, G35) kostade frågan 210 IMP; alla 28 ger 13 stick.

### 2NT–4♣/4♦ och 1NT–3♥/3♠ som slaminvit (2026-12-17)
Givar där budet går att använda, DD, ingen i zonen. Jämfört med motorn utan budet.

| | 2NT–4♣/4♦ | 1NT–3♥/3♠ |
|---|---|---|
| IMP per giv | +4,3 | −0,01 |
| Antal givar | 1 200 | 2 000 |
| Lillslammar med nytt bud | 1 157, 82 % hem | 1 285, 71 % hem |
| Lillslammar utan | 191, 96 % hem | 1 225, 73 % hem |

Tre varianter av öppnarens svar på 4♣/4♦ testades. Bäst: öppnaren ställer alltid essfrågan.
Koden för 1NT–3♥/3♠ ligger på grenen `slamtest`, inte på main. Simuleringsskriptet är inte sparat.

Uppföljning samma kväll (800 givar, 2NT–4♣/4♦, "alltid essfråga"): +4,5 IMP per giv, 772 lillslammar, 643 hem.
I 13 givar (1,6 %) tvingas paret till slam med två nyckelkort borta, eftersom svaret redan ligger över 5 i lågfärgen; 0 av 13 går hem.

Samma 1 200 givar (seed 11), olika regler för svaren efter 4♣/4♦:

| Regel | IMP per giv | Lillslammar, hem | Tvingade |
|---|---|---|---|
| Öppnaren frågar alltid | +4,3 | 1 157, 82 % | ca 1,6 % |
| Öppnaren frågar med 3+ nyckelkort, annars 5 (infört på main) | +3,35 | 946, 85 % | 0 |
| Som ovan, och svararen höjer 5 till 6 med 2+ nyckelkort | +4,42 | 1 140, 84 % | 0 |
| Som ovan, men höjer med 3+ | +3,65 | 982, 85 % | 0 |

Sista variant: öppnaren frågar alltid, 1 200 givar seed 11 (+4,31 IMP per giv; en tredje variant med fråga vid 3+ nyckelkort eller 7 kontrollpoäng gav +3,99).

Krav på svararens styrka för 4♣/4♦ (samma 1 200 givar, jämfört med motorn utan budet; urvalet har minst 9 hp):

| Krav | IMP per giv | Lillslammar, hem |
|---|---|---|
| 9 hp eller mer | +3,35 | 946, 85 % |
| 10 hp, eller 9 hp med två toppar i färgen (infört) | +2,66 | 744, 88 % |
| Bara 10 hp | +2,20 | 632, 90 % |

Skärpt krav ger lägre IMP i DD men fler slammar som går hem. G4-8 (9 hp, en topp) bjuder därför 3NT igen.
DD ser alla kort och gynnar slam; urvalet är givar där budet går att använda, så vinsten per giv gäller inte alla givar.

## Budsystem och gränser

### Öppningsfärg (12 000 givar, 2026-12-12)
| Variant mot nuvarande | Ändrade givar | IMP |
|---|---|---|
| 4–4 i lågfärg öppnar alltid 1♣ | 46 | −11 |
| Alla lika långa färger öppnar den lägsta | 772 | +48 |
| 5–5 öppnar den lägsta (två körningar) | 388 och 375 | +131 och +320 |

Andra färgen som invit under 16 hp gav minus, plus först från 17 hp.
Beslut: högsta färgen vid lika längd behålls.

### Lågfärgsutgång
400 givar (2026-12-07):

| Mål | Kontrakt som går hem | Utgångar | Utgångar som går hem | Delkontrakt som går bet |
|---|---|---|---|---|
| 27 stp | 274 | 177 | 133 | 73 |
| 28 stp | 275 | 175 | 132 | 73 |
| 29 stp | 275 | 173 | 131 | 74 |

Alla 1 320 genererade givar (2026-12-16), IMP mot 28 stp: gräns 29 +21, 30 +49, 32 −50, utan korthetspoäng −135.
806 utgångar bjöds, 147 gick bet; 70 utgångar som gick hem missades (39 högfärg, 24 3NT, 7 lågfärg).
3NT i stället för lågfärgsutgång med håll i alla färger (61 givar): hem i 46, +71 IMP (bästa fall, båda händerna kända).
Beslut: 28 stp behålls.

### 3NT minst 24 hp (400 givar, 2026-12-07)
Kontrakt som går hem 273 → 275 av 396. Utgångar 179 → 177, betar 47 → 45. Infört.

### Svagt hoppinkliv (400 givar, 2026-12-07)
Tolkningsfelet rättat: hem oförändrat 273/396, utgångar 182 → 179.
Utan krav på bra färg: hem 275 före och efter, en utgång mindre i bet. Infört.

### Prövat och förkastat (inga siffror sparade)
Ping-pong-spärr, lågfärgsinvit mot 3NT-mål, mittpunktsregel för slam, svag tvåa med en honnör.
Unionstolkning av reservbud: −27 IMP på 5 000 givar, avstängd.

## Luckor och konkurrensbudgivning
| Mätning | Resultat |
|---|---|
| Balansering efter 1 i färg–pass–pass, 40 000 givar mot motorn utan (2026-12-17) | 905 olika kontrakt, +824 IMP (DD, ingen i zonen). Infört |
| PR #75: 4 000 givar mot main (2026-12-11) | 66 olika kontrakt, +99 IMP |
| PR #76: 6 000 givar mot main (2026-12-11) | 41 olika kontrakt, +78 IMP |
| Hur ofta luckor uppstår, 3 000 givar (2026-12-08) | tvåfärgshand över 1NT ca 2,4 %, över starkt 2♣ 0,5 %, direkt 3,7 % |

## Jämförelse med böcker
| Mätning | Resultat |
|---|---|
| 77 FunBridge-givar, kontrakt mot boken (2026-12-12) | 42 lika, 35 olika, motorn −197 IMP |
| Bud lika med FunBridge-boken | 236 → 257 av 299, senare 347 av 374 |
| Bok E (132 givar) | utspel 131 lika, bud ca 89 % |

## Kortspelet (ärlig dator)
| Mätning | Resultat |
|---|---|
| 50 bokgivar mot dator som ser allt (2026-12-04) | ca ¼ stick per giv tappat för försvar och spelförare; utgången ändrad i 3–4 givar |
| 264 bokgivar utan / med budmotorn (2026-12-06) | försvaret tappar 64 / 52 stick, spelföraren 64 / 67 |
| Håll upp-exempel, 20 frön (2026-12-07) | rätt 20 av 20 med 32, 64 och 100 slumpar (44, 90, 128 ms på servern) |
| Spelteknikprov (PR #78, 2026-12-11) | 32 slumpar rätt i alla lägen, 8 ibland fel; minimum höjt till 16 |

Sedan 2026-12-16 slumpar datorn upp till 64 fördelningar per kort.

## Spelanalysen
120 simulerade givar: "du spelade perfekt" visas i 48.

## Budrutan: sammanslagning av visat spann (2026-12-19)
Fråga: 17 av 23 fel i `MALVAL-INVIT` är att budets eget spann (stödpoäng) skärs mot det budgivaren visade tidigare (vanliga hp), t.ex. 1♦ visar 6–11 och invit 3♠ visar 11–12 stp, och sammanslagningen blir 11–11 trots att handen har 10 hp och 12 stp. Test: gör `narrow` mindre strikt för MÅLVAL-bud genom att höja den tidigare övre gränsen med W stp innan skärningen (A = nuvarande regel, B = ny regel).

| Mätning | Resultat |
|---|---|
| 100 000 slumpgivar, W=+2 | 502 givar (0,5 %) får annan budgivning, snitt −0,16 IMP per ändrad giv (±0,38), −0,8 IMP per 1000 givar |
| 100 000 slumpgivar, W=+3 | 577 givar (0,6 %) ändras, snitt −0,14 IMP per ändrad giv (±0,38), −0,8 IMP per 1000 givar |
| Slutsats | Ingen skillnad i resultat (inom felmarginalen). Beslutet i motorn är inte felet. |
| Konfliktprov W=+3 | `budruta.test.js` fallerar ("poängspannet vidgades", `narrow` är avsiktligt monoton), 7 genererade givar ändras (G15-17, G18-1, G18-2, G18-8, G39-5, G39-18, G39-28), felen i `MALVAL-INVIT` går från 63 till 46 av ca 710 bud, valda av `MALVAL-INVIT` 23 → 7 |

Metod: samma givar bjuds två gånger (A och B), DDS körs bara på givar där slutkontraktet skiljer sig, poäng utan zon och utan dubblade kontrakt, IMP-tabellen. Provet gjordes med en tillfällig global flagga i `js/bid/ostord.js` som inte checkades in.

## Budrutan: stoppbud som tolkas som invit (2026-12-19)
Fråga: 15 av de 63 felen i `MALVAL-INVIT` är stoppbud (preferens, billigaste bud i fitfärgen) som tolkningen läser som invit eftersom budet ligger på nivån före utgång eller är en lågfärg på 3-nivån. Test i en kopia av repot: ett billigaste bud i färgen tolkas som "stopp eller invit" (poängspann från 0 resp. min(nedre gräns, 6)) i stället för enbart invit.

| Mätning | Resultat |
|---|---|
| Fel i budrutan (6000 givar) | 63 → 45 i `MALVAL-INVIT`, 82 → 72 i `MALVAL-UTGANG`, 14 preferensfel kvar |
| 50 000 slumpgivar mot DDS | 1633 givar (3,3 %) får annan budgivning, snitt −0,07 IMP per ändrad giv (±0,25), −2,2 IMP per 1000 givar |
| Vanligaste ändringen | `MALVAL-UTGANG` → `MALVAL-STOPP-PASS` i 1263 givar, −0,14 IMP per giv |
| Konfliktprov | `bid.test.js` och `budruta.test.js` går igenom, men 44 av 1340 biblioteksgivar skulle få ny budgivning |

Slutsats: tolkningen är ett luckfyllnadsval (NS är tyst), men ändringen ger ingen vinst och påverkar för många givar. Inget infört i motorn.

## Verktyg i repot
`tools/budsim.js` (självspel, `--dds`), `tools/jamfor.js` (två motorversioner i IMP), `tools/luckor.js`, `tools/measure.js`, `tools/measure-bud.js`, `tools/spelteknik.js`.

Beslut 2026-12-18: 4♣/4♦ efter 2NT följer boken (9 hp räcker, +3,35 IMP per giv i tabellen ovan). Öppnarens svar behålls: fråga med 3+ nyckelkort, annars 5 i lågfärgen. G4-8 bjuder 6♣ igen.
