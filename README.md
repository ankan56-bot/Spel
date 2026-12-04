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

## Status

Projektet är initierat. Nästa steg är att specificera datamodellen och första testfallen för stickspel.
