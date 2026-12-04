# Att göra

## Nästa
- [ ] Handbibliotek: Jonas levererar givar som JSON (se *Givformat* i README). Kontrollera med `node tools/validate-deals.js <fil>` innan de läggs in.
- [ ] B4-4: händer och facit stämmer inte (Väst har en spader men är spelförare i 6♠). Rätta efter foto.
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
