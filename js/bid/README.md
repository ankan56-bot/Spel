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
- ÖPPEN FRÅGA: experten svarade 5♦ med tre nyckelkort (1430-skala). Systemdokumentet säger 5♣ = 0/3, 5♦ = 1/4. Motorn följer dokumentet tills Jonas bestämt.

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
