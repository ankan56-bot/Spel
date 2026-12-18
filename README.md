# Spel

Fristående spelmodul för bridge, separat från budmotorn i [Bud](https://github.com/ankan56-bot/Bud).

## Mål

Bygga en robust, testbar grund för själva kortspelet: kortgivor, spelregler, stickspel och validering av drag. Budgivning och Nordisk Standard-regler ligger kvar i Bud och ska inte dupliceras här.

## Föreslagen utvecklingsordning

1. Definiera en tydlig modell för kort, händer, givor och spelfas.
2. Implementera och testa grundreglerna för stickspel.
3. Bygg en enkel spelvy som fungerar på mobil och iPad.
4. Lägg till DDS som separat analys-/kontrollkomponent när grunden fungerar.
5. Koppla vid behov ihop modulen med Bud via ett tydligt gränssnitt.

## Principer

- Små, separata moduler i stället för en monolitisk fil.
- Regler och spelmotor ska kunna testas utan gränssnitt.
- DDS ska inte vara den enda källan till spelets regler.
- Prioritera korrekthet och tydliga tester före avancerad UI.

## Struktur

- `index.html` – gränssnitt (rum, teman, bord, budgivning).
- `js/engine.js` – spelregler: färgtvång, stickvinnare, räkna stick. Ingen DOM.
- `dds/` – DDS 3.1 (C++) som byggs till WebAssembly; se `dds/README.md`.
- `js/dds-worker.js`, `js/dds-wasm.js` – workern som kör DDS i bakgrunden.
- `js/dds.js` – den gamla JS-lösaren, reserv om WebAssembly inte går att ladda.
- `js/play-ui.js` – spelvyn: utspel, klickbara kort, stickyta, datorn som spelar Öst/Väst.
- `js/deal-rotate.js` – försvarsläget: vrider en giv ett steg medsols (Nord → Öst → Syd → Väst) med händer, giv, zon, budgivning, facit och bokens texter (platsnamn byts). Alla bokgivar har Nord/Syd som spelförare; efter vridningen spelar datorn och du försvarar. Väljs med *Du spelar: Spelförare / Försvar* på temasidan. Filtret *Givar: Alla / Med motbud* ger bara givar där bokens försvarssida bjuder (43 st, främst Bok B tema 7, 8, 10, 11 och Bok C tema 10).
- `js/single-dummy.js` – ärlig dator (standard): den som spelar ser bara sin hand, träkarlen och spelade kort. De dolda korten slumpas med hänsyn till visade renonser, budgivningen, utspelet och försvararnas markeringar (lågt = positivt, högt = negativt); DDS löser varje slump och kortet som oftast når målet (hemgång/straff), därefter flest stick, väljs. Körs i lösarens worker; kräver DDS (WebAssembly), annars dubbeldummy. Knappen *Datorn: …* i verktygsfältet växlar till en dator som ser alla kort.
- `js/budruta.js` – budrutan (prototyp, testadress /budruta): sex rader under budhistoriken (Syd (Du), Nord, Öst, Väst, N/S, Ö/V) med poängspann, färglängder och Håll. Bara buden talar, ingen hand används. Det indirekta räknas ut ur 40 hp och 13 kort per färg (kursivt), ur vad buden uteslöt (slump, se nedan) och ur slutbudet (tak för paret: delkontrakt 25, utgång 32, lilla slam 36, ungefärliga). Följer budmotorns tolkning (`BidOstord.shownAll`) och kan stegas bud för bud (◀ ▶ eller tryck på ett bud). Rutan och historiken har fasta platser (fem budrader reserveras). Logiken testas i `tests/budruta.test.js`.
- `js/budsamp-core.js`, `js/budsamp.js`, `js/budsamp-worker.js` – slumpen över motorns val: 560 fördelningar, händer som motorn (`decide`) ger exakt de bud platsen gav. Två workers, cache per budföljd; `?samp=0` stänger av. `tools/budsample.js` kör samma sak i Node. Test: `tests/budsamp.test.js`.
- `js/play-rules.js` – datorns kortspelsregler ur boken *Spelföring*: utspelet väljs med bokens regler (lösaren används inte, den ser alla händer); under spelet väljer datorn bland lösarens lika bra kort det som boken föreskriver (lågt i andra hand men täck ensam honnör, högt i tredje hand men inte högre än nödvändigt, markering låg = positiv/hög = negativ, vänd med rätt kort, korta handens honnörer först, trumfa ut).
- `.github/workflows/tests.yml` – flödet *Tester*: kontrollerar alla givfiler och kör testerna vid varje ändring (grön bock / rött kryss på pull requests).
- `tests/` – `node tests/engine.test.js`, `node tests/solver.test.js` (lösaren jämförs mot enkel minimax) och `node tests/play-rules.test.js` (bokens exempel) och `node tests/single-dummy.test.js`, `node tests/deal-rotate.test.js` (den ärliga datorn påverkas inte av dolda kort).
- `tools/measure.js` – mäter den ärliga datorn mot en dator som ser alla kort, med DDS byggd för Node (`bash dds/build-native.sh`, sedan `node tools/measure.js 50 16`). 50 givar december 2026: ungefär ¼ stick per giv tappat för försvar respektive spelförare, utgången ändrad i 3–4 av 50 givar.
- `tools/bok-a/A<n>.txt` och `tools/import-book-a.js` – Bok A avskriven från bokens sidor (bokens ursprungliga platser, ett kapitel per fil) och konverteraren till `data/A<n>.json` (vänder givar där Ö/V spelar så att N/S spelar, som B-boken). Kapitel 1–4 saknar budgivning (`flags.noAuction`): appen lägger in kontraktet direkt och visar bokens uppgift.
- `tools/bok-e/` och `tools/import-book-e.js` – Bok E (Plus-boken, BridgePlus – Nya Bridgeskolan, fyrkorts högfärg; 11 kapitel, 132 givar) avskriven i `givar-del<n>.txt`/`texter-del<n>.tsv` och konverteraren till `data/E<n>.json` (givar där Ö/V spelar vänds som i Bok A). Boken följer inte vårt system (t.ex. fyrkorts högfärg), så den används för spelet och för att hitta verkliga buggar, inte för att ändra budreglerna. Texterna är bokens egna formuleringar och ska skrivas om innan appen säljs.
- `tools/check-leads.js` – jämför datorns utspel med bokens utspel i alla givfiler (just nu samma kort i 195 av 208 givar).

## Givformat

Varje fil i `data/` är `{ "section": "B4", "deals": [ ... ] }`, en per sektion i boken (`B1.json` … `B11.json` hör till Bok B, tema 1–11, och `C1.json` … `C10.json` till Bok C, kapitel 1–10; kapitel 11 har inga givar). Importera fler givar från en bokexport med `node tools/import-book.js <export.json>`. En giv:

```json
{
  "id": "B4-3", "board": 3, "dealer": "S", "vulnerability": "S/ÖV",
  "hands": { "N": {"S":"AJ85","H":"Q943","D":"7","C":"AJ73"}, "E": {...}, "S": {...}, "W": {...} },
  "auction": [ {"seat":"S","call":"1H"}, {"seat":"W","call":"Pass"}, {"seat":"N","call":"2NT","convention":"Stenberg"} ],
  "openingLead": "DA",
  "answer": { "contract": "4H", "declarer": "S", "explanation": "Budtexten …", "play": "Spelet – texten som visas efter spelat kontrakt" }
}
```

Korten skrivs i fallande ordning, tian som `T`. Utspelet skrivs färg först (`DA` = ruter ess). Kontrollera filen med `node tools/validate-deals.js data/B4.json` (lägg till `--dds` för att se om kontraktet går hem).

## Status

Budgivning och stickspel fungerar för B4-givarna (kontrakt och spelförare tas från facit). Poängräkning, försvarsträning med flera spelare och fler givar återstår.

## Lägga till en ny bok

1. `node tools/import-book.js <export.json>` skapar `data/<Bokstav><n>.json`, en fil per kapitel.
2. I `index.html`, lägg bokens rad i `books` med `prefix` (bokstaven) och kapitelrubrikerna i ordning. Givfilerna kopplas då automatiskt till kapitlen (kapitel n = `<prefix>n.json`).
