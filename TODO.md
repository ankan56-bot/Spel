# Att göra

## Nästa
- [ ] Handbibliotek: fler böcker/teman. Bok B (B-boken, 88 givar, B1–B11) är inne. Kontrollera nya filer med `node tools/validate-deals.js <fil>`.
- [ ] Rätta OCR-fel i givtexterna (se `flags.textQuality` i datafilerna; sämst: B8-4, B9-2, B9-5, B9-6, B11-7, B11-8).
- [ ] Störd budgivning: modulen ska spela som Ö/V (originalorienteringen finns i exportfilen men är inte importerad än).
- [ ] Synk mellan två iPads: testa den riktiga anslutningen (PeerJS) på GitHub Pages.
- [ ] Spara framsteg per spelare (vilka givar som varit rätt/fel).

## Senare
- [ ] **Snabbare dubbeldummy**: tabellen med alla spelförare och trumffärger tar flera minuter att räkna med nuvarande lösare. Byt till Jonas egen DDS-modul (eller WebAssembly) bakom `createSolver`-gränssnittet.
- [ ] Riktigt par-resultat (med poäng och zon) i stället för "högsta kontrakt som går hem".
- [ ] **Generera givar själva** med facit (slumpa händer per tema, låt lösaren och budreglerna kontrollera).
- [ ] Datorns utspelsregler och markeringar (högt–lågt m.m.) som val bland de kort lösaren anser lika bra – `js/defense.js`.
- [ ] Poängräkning (kontrakt, överstick/straff, zon).
- [ ] Mer struktur: flytta CSS till en egen fil och budmotorn till en egen modul.
- [ ] Träna försvarsspel med en spelare (datorn spelar partnern).
- [ ] Snabbare lösare (kvickare första draget) eller riktiga DDS som WebAssembly.
- [ ] Utspelsövning: be spelaren välja utspel och jämför med facit.
