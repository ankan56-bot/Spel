# Att göra

## Nästa
- [ ] Handbibliotek: fler böcker/teman. Bok A (88 givar, B1–B11) är inne. Kontrollera nya filer med `node tools/validate-deals.js <fil>`.
- [ ] Rätta OCR-fel i givtexterna (se `flags.textQuality` i datafilerna; sämst: B8-4, B9-2, B9-5, B9-6, B11-7, B11-8).
- [ ] Störd budgivning: modulen ska spela som Ö/V (originalorienteringen finns i exportfilen men är inte importerad än).
- [ ] Synk mellan två iPads: testa den riktiga anslutningen (PeerJS) på GitHub Pages.
- [ ] Spara framsteg per spelare (vilka givar som varit rätt/fel).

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

- [x] Spela försvar: givarna vrids så att datorn spelar kontraktet (`js/deal-rotate.js`).

- [x] B-boken granskad klart (2026-12-05): tryckfel, budtabeller och texter kontrollerade och godkända. Varje rättad giv har en anteckning i `notes`. Ska inte tas upp igen.
