# Kontroll av budrutan mot verkliga händer

Skapad 2026-12-18 med `node tests/budruta-audit.js 6000 20261218`. Motorn bjöd 5 927 slumpade givar (21 464 bud utom pass).
För varje bud jämfördes det rutan visar om budgivaren direkt efter budet med budgivarens verkliga hand.
Varje tumregel i rutan jämfördes för sig mot motorns eget bud. Håll, B, essfråga och parens summor kontrollerades i slutläget.

Vad siffrorna betyder:

- **bud** = det motorn själv säger. **regler** = med rutans tumregler. **visas** = det rutan ritar (utan slumpen).
- **hp(f) utanför** = varken vanliga hp eller handens stödpoäng (hp + fördelning + längd mot någon färg) ligger i spannet.
- **≥3 ifrån** = felet är minst tre poäng. Fel på ett eller två poäng är i praktiken avrundning mellan hp och stödpoäng.
- Felen i tabellen per bud-id är för det mesta motorns egna: budet har en betydelse (text och spann) som motorns beslut inte följer.
  De hör inte till rutan. De bör rättas i motorn eller i betydelsen, och det är ditt val vilket.

## Resultat

== Budgivarens rad direkt efter budet (alla bud) ==
              hp(f) utanför   varav ≥3 ifrån   längd fel   nya hp-fel  nya längdfel
  bud                 1.0 %            0.2 %       1.2 %        1.0 %         1.1 %
  regler              1.0 %            0.2 %       2.1 %        1.0 %         1.8 %
  visas               1.1 %            0.2 %       2.1 %        1.0 %         1.8 %

  rutor med lägsta > högsta: undefined (0.0 %)

== Per bud-id (rutan med regler), sorterat efter antal fel; bara id med minst 30 bud ==
  bud-id                    antal  hp(f) fel   ≥3 ifrån   längd fel   (motorns bud ensamt: hp / längd)
  MALVAL-UTGANG              1984      1.9 %      0.0 %       3.1 %      (1.9 % / 2.5 %)
  MH-UD                       354      0.0 %      0.0 %      22.6 %      (0.0 % / 0.6 %)
  MALVAL-INVIT                690      4.8 %      0.7 %       4.9 %      (4.8 % / 4.5 %)
  OH4-OMBUD                   171      9.4 %      1.2 %      20.5 %      (9.4 % / 20.5 %)
  OH3-OMBUD                   300      7.7 %      0.3 %       8.7 %      (7.7 % / 8.7 %)
  MH-SP-UD                     99      0.0 %      0.0 %      38.4 %      (0.0 % / 1.0 %)
  STORD-REO-HOPP               34      2.9 %      0.0 %      70.6 %      (2.9 % / 70.6 %)
  STORD-NEG-OMBUD6             77      0.0 %      0.0 %      28.6 %      (0.0 % / 28.6 %)
  MH-UDR-HOJ                   61      8.2 %      3.3 %      24.6 %      (8.2 % / 14.8 %)
  MH-BAL-UD                    67      0.0 %      0.0 %      29.9 %      (0.0 % / 1.5 %)
  OH3-HOJ4                     41     39.0 %      0.0 %       7.3 %      (39.0 % / 7.3 %)
  STORD-REO-UD                 62      0.0 %      0.0 %      27.4 %      (0.0 % / 0.0 %)
  MH-IR-MIN                    65     24.6 %      1.5 %       0.0 %      (24.6 % / 0.0 %)
  2C-HERBERT                   68     22.1 %     13.2 %       0.0 %      (22.1 % / 0.0 %)
  MALVAL-2NT-HALL             135      8.9 %      8.9 %       1.5 %      (8.9 % / 0.7 %)
  MH-SPUD-FARG                 92     14.1 %      1.1 %       0.0 %      (14.1 % / 0.0 %)
  MALVAL-NY-FARG              217      0.0 %      0.0 %       4.6 %      (0.0 % / 3.2 %)
  MH-UDR-FARG                  44      2.3 %      0.0 %      20.5 %      (2.3 % / 6.8 %)
  R1-2OVER1                   428      0.0 %      0.0 %       2.1 %      (0.0 % / 2.1 %)
  2C-FARG                     131      0.0 %      0.0 %       6.9 %      (0.0 % / 6.9 %)
  MH-UD-HOPP3                  34      2.9 %      0.0 %      20.6 %      (2.9 % / 20.6 %)
  MALVAL-STOPP                403      1.5 %      0.0 %       0.2 %      (1.5 % / 0.2 %)
  SLAM-SVAR                    63      4.8 %      0.0 %       1.6 %      (4.8 % / 1.6 %)
  OH3-HOJ2                    110      0.0 %      0.0 %       3.6 %      (0.0 % / 3.6 %)
  STORD-REO-KOMPL-OMBUD       107      2.8 %      0.0 %       0.0 %      (2.8 % / 0.0 %)
  OH4-2O1-NYFARG              184      0.0 %      0.0 %       1.6 %      (0.0 % / 1.6 %)
  OH4-2O1-OMBUD                74      0.0 %      0.0 %       2.7 %      (0.0 % / 2.7 %)
  R1-DUBBELHOJ                135      1.5 %      0.0 %       0.0 %      (1.5 % / 0.0 %)
  STORD-A-DUBBELHOJ            81      2.5 %      0.0 %       0.0 %      (2.5 % / 0.0 %)
  STORD-NEG-NT                 36      2.8 %      0.0 %       2.8 %      (2.8 % / 2.8 %)
  NT-3NT                      105      1.0 %      1.0 %       0.0 %      (1.0 % / 0.0 %)
  TRF-R-3NT                    40      2.5 %      0.0 %       0.0 %      (2.5 % / 0.0 %)
  MH-A-HOJ1                   158      0.6 %      0.0 %       0.0 %      (0.6 % / 0.0 %)

== Varje tumregel för sig (alla platser och lägen, jämfört med bara motorns bud) ==
  regel takeout ändrar   3796 | rätt  2764 | NYTT FEL   923 (24.3 %) | rättat 0 | fel kvar 109
  regel third   ändrar     44 | rätt    36 | NYTT FEL     0 (0.0 %) | rättat 4 | fel kvar 4
  regel gf      ändrar    272 | rätt   272 | NYTT FEL     0 (0.0 %) | rättat 0 | fel kvar 0

== Håll och B (slutläget) ==
  3NT: objuden färg (H)                   n=  2512  stämmer 72.0 %
  färg bjuden (minst 4 kort)              n= 11644  stämmer 94.4 %
  upplysningsdubbling / tredje färg       n=  1336  stämmer 87.8 %
  B: balanserad (4333/4432/5332)          n=   456  stämmer 100.0 %
  motorns eget stopp                      n=   470  stämmer 98.7 %

== Par, ess, regler ==
  par N/S: hp inom raden                                        n= 5927  stämmer 85.7 %
  par N/S: hp inom raden ±3                                     n= 5927  stämmer 97.4 %
  par Ö/V: hp inom raden                                        n= 5927  stämmer 85.7 %
  par Ö/V: hp inom raden ±3                                     n= 5927  stämmer 97.5 %
  slutbud: parets hp ≤ taket 32 (±1)                            n= 2853  stämmer 99.8 %
  slutbud: parets hp ≤ taket 25 (±1)                            n= 2900  stämmer 99.2 %
  slutbud: parets hp ≤ taket 36 (±1)                            n=   97  stämmer 100.0 %
  ess: svararens antal stämmer med svaret                       n=  162  stämmer 100.0 %
  ess: parets antal inom visat spann (trumf, slam)              n=  152  stämmer 97.4 %
  regel tredje färg: minst 3 kort                               n=    8  stämmer 87.5 %
  regel tredje färg: håll                                       n=    8  stämmer 87.5 %
  ess: parets antal inom visat spann (trumf, stop)              n=   10  stämmer 100.0 %


## Slump (stickprovet i webbläsaren)

120 givar, de fyra senaste buden som i rutan: verklig längd inom visat spann 96,3 % med slump och 97,1 % utan.
Slumpen lägger alltså till knappt en procent fel. Den ger nytta för nekanden som "inte 4 hjärter" som buden ensamma inte visar.
