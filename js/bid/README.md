# Budmotorn

Ny budmotor för Spel, byggd från grunden i grenen `budmotor`. Påverkar inte iPad- eller iPhone-versionen.

## Filer

- `core.js` – CORE: handvärdering (hp, stödpoäng, håll A/Kx/Dxx/Knxxx, handtyper), bud, laglighet, slutkontrakt och monotona intervall.
- `ostord.js` – OSTÖRD: budgivning när motståndarna bara passar, MÅLVAL-reserven och slammodulen (essfråga).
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
- Förenklat i version 1: kungfrågan och färgreläer efter essfrågan, splinter (av), öppnarens tredje bud utöver MÅLVAL.
- Inte byggt: STÖRD (motståndarna kliver in efter vår öppning) och MOTHAND (motståndarna öppnar) – motorn passar där tills vidare.
