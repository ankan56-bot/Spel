# Motorfel som budrutan hittade (underlag för motortråden)

Källa: `tests/budruta-audit.js 6000 20261218` på branchen `budrutan-prototyp` (2026-12-18). Motorn bjöd 5 927 slumpade givar. Efter varje bud jämfördes det som
budet SÄGER (`BidOstord.shownAll`, alltså betydelsens spann) med budgivarens VERKLIGA hand.
Rutan visar betydelsen, så när motorns beslut inte följer den blir rutan fel. Det kan inte rättas i rutan.

Så läses tabellerna:

- **hp(f) fel** = varken vanliga hp eller handens stödpoäng (`h.stp(färg, partnerns minimum 3–8)`) ligger i budets spann.
- **längd fel** = någon färglängd ligger utanför budets spann.
- Procenten räknas bara på de gånger budet bjöds (kolumnen "antal"). Exempel visar givare, bud och den verkliga handen.
- Auktioner skrivs som givare följt av buden i ordning.

## A. Bud där beslutet inte följer betydelsen (motorns eget fel)

Sorterat efter hur illa det är. Det här är motorns bud ensamt, utan rutans tumregler.

| bud-id | antal | hp(f) fel | längd fel |
|---|---:|---:|---:|
| STORD-REO-HOPP | 34 | 2.9 % | 70.6 % |
| OH3-HOJ4 | 41 | 39.0 % | 7.3 % |
| OH4-OMBUD | 171 | 9.4 % | 20.5 % |
| STORD-NEG-OMBUD6 | 77 | 0.0 % | 28.6 % |
| MH-IR-MIN | 65 | 24.6 % | 0.0 % |
| 2C-HERBERT | 68 | 22.1 % | 0.0 % |
| OH3-OMBUD | 300 | 7.7 % | 8.7 % |
| MH-SPUD-FARG | 92 | 14.1 % | 0.0 % |
| MALVAL-2NT-HALL | 135 | 8.9 % | 0.7 % |
| MALVAL-INVIT | 690 | 4.8 % | 4.5 % |
| 2C-FARG | 131 | 0.0 % | 6.9 % |
| SLAM-SVAR | 63 | 4.8 % | 1.6 % |
| OH3-HOJ2 | 110 | 0.0 % | 3.6 % |
| MALVAL-NY-FARG | 217 | 0.0 % | 3.2 % |

### STORD-REO-HOPP  (34 bud; hp(f) fel 2.9 %, längd fel 70.6 %)
Exempel hp(f):
- `(8) E Pass 1S 2H Pass Pass Double Pass 2S Pass 4S Pass Pass Pass | N 2hp 4333 [♣3 ♦3 ♥4 ♠3] visat 7-11 (avstånd 2)`
Exempel längd:
- `(8) E Pass 1S 2H Pass Pass Double Pass 2S Pass 4S Pass Pass Pass | N 2hp 4333 [♣3 ♦3 ♥4 ♠3] visat 7-11 ♠3∉5-13`
- `(8) S Pass 1S 3D Pass Pass Double Pass 3S Pass 4S Pass Pass Pass | E 8hp 4333 [♣3 ♦3 ♥3 ♠4] visat 7-11 ♠4∉5-13`
- `(10) W Pass Pass Pass 1C 1S Pass Pass Double Pass 2H Pass 4H Pass Pass Pass | N 5hp 6322 [♣2 ♦2 ♥3 ♠6] visat 7-11 ♥3∉5-13`

### OH3-HOJ4  (41 bud; hp(f) fel 39.0 %, längd fel 7.3 %)
Exempel hp(f):
- `(6) E Pass 1C Pass 1D Pass 3NT Pass Pass Pass | S 18hp 7321 [♣7 ♦1 ♥2 ♠3] visat 19-19 (avstånd 1)`
- `(5) S 1H Pass 1S Pass 4S Pass Pass Pass | S 17hp 6421 [♣1 ♦2 ♥6 ♠4] visat 19-19 (avstånd 1)`
- `(5) S 1H Pass 1S Pass 4S Pass Pass Pass | S 17hp 6421 [♣1 ♦2 ♥6 ♠4] visat 19-19 (avstånd 1)`
Exempel längd:
- `(6) E Pass 1C Pass 1D Pass 3NT Pass Pass Pass | S 18hp 7321 [♣7 ♦1 ♥2 ♠3] visat 19-19 ♦1∉4-13`
- `(7) N Pass Pass 1C Pass 1D Pass 3NT Pass Pass Pass | S 18hp 7222 [♣7 ♦2 ♥2 ♠2] visat 19-19 ♦2∉4-13`
- `(5) N 1C Pass 1D Pass 3NT Pass 7NT Pass Pass Pass | N 18hp 6322 [♣6 ♦2 ♥3 ♠2] visat 19-19 ♦2∉4-13`

### OH4-OMBUD  (171 bud; hp(f) fel 9.4 %, längd fel 20.5 %)
Exempel hp(f):
- `(7) W Pass Pass 1S Double 1NT 2H 2S 3H 3S 4H Pass Pass Pass | E 11hp 6511 [♣1 ♦5 ♥1 ♠6] visat 12-14 (avstånd 1)`
- `(5) S 1C 1D 1NT Pass 2C Pass Pass Pass | S 17hp 4441 [♣4 ♦1 ♥4 ♠4] visat 12-14 (avstånd 3)`
- `(6) S Pass 1S Pass 1NT Pass 2S Pass Pass Pass | W 11hp 6511 [♣5 ♦1 ♥1 ♠6] visat 12-14 (avstånd 1)`
Exempel längd:
- `(8) E Pass Pass Pass 1H Pass 1NT Pass 2H Pass Pass Pass | N 13hp 5431 [♣1 ♦3 ♥5 ♠4] visat 12-14 ♥5∉6-13`
- `(7) N Pass Pass 1H Pass 1NT Pass 2H Pass 3H Pass Pass Pass | S 12hp 5431 [♣1 ♦3 ♥5 ♠4] visat 12-14 ♥5∉6-13`
- `(6) S Pass 1H Pass 1NT Pass 2H Pass Pass Pass | W 14hp 5422 [♣2 ♦2 ♥5 ♠4] visat 12-14 ♥5∉6-13`

### STORD-NEG-OMBUD6  (77 bud; hp(f) fel 0.0 %, längd fel 28.6 %)
Exempel längd:
- `(6) E Pass 1D 1H Double Pass 2D Pass 3D Pass Pass Pass | S 12hp 5332 [♣3 ♦5 ♥3 ♠2] visat 11-19 ♦5∉6-13`
- `(5) N 1H 1S Double Pass 2H Pass 3H Pass Pass Pass | N 13hp 5431 [♣1 ♦3 ♥5 ♠4] visat 11-19 ♥5∉6-13`
- `(6) S Pass 1C 2S Double Pass 3C Pass 4C Pass Pass Pass | W 15hp 5422 [♣5 ♦2 ♥2 ♠4] visat 11-19 ♣5∉6-13`

### MH-IR-MIN  (65 bud; hp(f) fel 24.6 %, längd fel 0.0 %)
Exempel hp(f):
- `(6) N 1H 2C Pass 2D Pass 3C Pass Pass Pass | E 14hp 7321 [♣7 ♦2 ♥1 ♠3] visat 12-13 (avstånd 1)`
- `(8) N 1H Pass Pass 3D Pass 3H Pass 4D Pass Pass Pass | W 8hp 7321 [♣3 ♦7 ♥1 ♠2] visat 10-10 (avstånd 1)`
- `(6) N 1H 3C Pass 3S Pass 4C 4H Pass Pass Pass | E 8hp 6421 [♣6 ♦4 ♥1 ♠2] visat 10-10 (avstånd 1)`

### 2C-HERBERT  (68 bud; hp(f) fel 22.1 %, längd fel 0.0 %)
Exempel hp(f):
- `(8) N Pass 2C Pass 2D Pass 3D Pass 3H Pass 3NT Pass Pass Pass | W 14hp 5422 [♣4 ♦2 ♥5 ♠2] visat 0-5 (avstånd 9)`
- `(8) W Pass 2C Pass 2D Pass 2H Pass 2S Pass 3D Pass 3NT Pass Pass Pass | S 7hp 5521 [♣5 ♦2 ♥1 ♠5] visat 0-5 (avstånd 2)`
- `(9) N Pass Pass 2C Pass 2D Pass 3D Pass 3H Pass 5D Pass Pass Pass | N 7hp 5431 [♣4 ♦1 ♥5 ♠3] visat 0-5 (avstånd 2)`

### OH3-OMBUD  (300 bud; hp(f) fel 7.7 %, längd fel 8.7 %)
Exempel hp(f):
- `(7) W Pass Pass 1C Double 1S Pass 2C Pass 2S Pass Pass Pass | E 15hp 5422 [♣5 ♦2 ♥4 ♠2] visat 12-14 (avstånd 1)`
- `(6) W Pass 1C Pass 1S Pass 2C Pass Pass Pass | N 15hp 5440 [♣5 ♦4 ♥4 ♠0] visat 12-14 (avstånd 1)`
- `(5) E 1D Pass 1S Pass 2D Pass 2S Pass 2NT Pass 4S Pass Pass Pass | E 15hp 5431 [♣3 ♦5 ♥4 ♠1] visat 12-14 (avstånd 1)`
Exempel längd:
- `(7) W Pass Pass 1C Double 1S Pass 2C Pass 2S Pass Pass Pass | E 15hp 5422 [♣5 ♦2 ♥4 ♠2] visat 12-14 ♣5∉6-13`
- `(5) W 1D Double 1H 2C 2D Pass Pass Pass | W 12hp 5431 [♣4 ♦5 ♥1 ♠3] visat 12-14 ♦5∉6-13`
- `(6) W Pass 1C Pass 1S Pass 2C Pass Pass Pass | N 15hp 5440 [♣5 ♦4 ♥4 ♠0] visat 12-14 ♣5∉6-13`

### MH-SPUD-FARG  (92 bud; hp(f) fel 14.1 %, längd fel 0.0 %)
Exempel hp(f):
- `(4) S 2H Double Pass 4S Pass Pass Pass | E 12hp 5332 [♣3 ♦3 ♥2 ♠5] visat 0-10 (avstånd 2)`
- `(4) N 4D Double Pass 4S Pass Pass Pass | W 11hp 4441 [♣1 ♦4 ♥4 ♠4] visat 0-10 (avstånd 1)`
- `(6) W 4C Pass Pass Double Pass 4S Pass Pass Pass | N 12hp 4432 [♣2 ♦4 ♥3 ♠4] visat 0-10 (avstånd 2)`

### MALVAL-2NT-HALL  (135 bud; hp(f) fel 8.9 %, längd fel 0.7 %)
Exempel hp(f):
- `(8) S Pass 1S Pass 2C Pass 2D Pass 2NT Pass Pass Pass | E 17hp 4432 [♣4 ♦3 ♥4 ♠2] visat 10-12 (avstånd 5)`
- `(7) W 1S Pass 2C Pass 2D Pass 2NT Pass 3NT Pass Pass Pass | E 17hp 5422 [♣5 ♦2 ♥4 ♠2] visat 10-12 (avstånd 5)`
- `(7) W 1D Pass 1H Pass 2C Pass 2NT Pass Pass Pass | E 17hp 4432 [♣4 ♦2 ♥4 ♠3] visat 11-12 (avstånd 5)`
Exempel längd:
- `(10) W Pass 1C 1S Double Pass 2C Pass 2D Pass 2NT Pass Pass Pass | N 15hp 5431 [♣5 ♦1 ♥3 ♠4] visat 11-18 ♣5∉6-13`
- `(9) E 1D 1H Pass Pass Double Pass 1S Pass 2NT Pass Pass Pass | E 19hp 5422 [♣4 ♦5 ♥2 ♠2] visat 16-19 ♠2∉3-13`

### MALVAL-INVIT  (690 bud; hp(f) fel 4.8 %, längd fel 4.5 %)
Exempel hp(f):
- `(9) N Pass Pass 1C Pass 1D Pass 1S Pass 3S Pass 4S Pass Pass Pass | N 10hp 5422 [♣2 ♦5 ♥2 ♠4] visat 11-11 (avstånd 1)`
- `(8) N Pass 1H Double Pass 2C 2NT Pass 3H Pass 4H Pass Pass Pass | W 1hp 4333 [♣3 ♦3 ♥4 ♠3] visat 7-7 (avstånd 3)`
- `(13) W Pass Pass 1C Pass 1H Pass 1NT Pass 2C Pass 2H Pass 3C Pass 3NT Pass Pass Pass | W 8hp 5431 [♣4 ♦3 ♥5 ♠1] visat 14-15 (avstånd 1)`
Exempel längd:
- `(10) W 1H 2C Pass 2S Pass 3C Pass 3D Pass 3S Pass 4S Pass Pass Pass | N 12hp 6322 [♣6 ♦3 ♥2 ♠2] visat 12-13 ♠2∉3-13`
- `(10) N 1D Double Pass 1S 2D Pass Pass 2S Pass 3S Pass 4S Pass Pass Pass | E 18hp 5431 [♣1 ♦5 ♥4 ♠3] visat 17-25 ♦5∉0-4`
- `(9) E 1D Pass 1S Pass 2D Pass 2S Pass 2NT Pass 4S Pass Pass Pass | E 15hp 5431 [♣3 ♦5 ♥4 ♠1] visat 15-18 ♦5∉6-13`

### 2C-FARG  (131 bud; hp(f) fel 0.0 %, längd fel 6.9 %)
Exempel längd:
- `(7) W Pass Pass 2C Pass 2D Pass 3C Pass 3D Pass 3H Pass 4H Pass Pass Pass | E 20hp 4441 [♣4 ♦4 ♥4 ♠1] visat 19-37 ♣4∉5-13`
- `(5) N 2C Pass 2D Pass 3D Pass 4C Pass 5C Pass Pass Pass | N 21hp 4441 [♣1 ♦4 ♥4 ♠4] visat 19-37 ♦4∉5-13`
- `(6) W Pass 2C Pass 2D Pass 3C Pass 3D Pass 3H Pass 3NT Pass Pass Pass | N 20hp 4441 [♣4 ♦1 ♥4 ♠4] visat 19-37 ♣4∉5-13`

### SLAM-SVAR  (63 bud; hp(f) fel 4.8 %, längd fel 1.6 %)

### OH3-HOJ2  (110 bud; hp(f) fel 0.0 %, längd fel 3.6 %)

### MALVAL-NY-FARG  (217 bud; hp(f) fel 0.0 %, längd fel 3.2 %)

## B. 3NT utan håll i objudna färger

Du har bestämt att 3NT lovar håll i de objudna färgerna när paret har bjudit naturligt (till exempel 1♠ 2♣ 2NT 3NT). Efter en NT-öppning och efter alertade bud (Stayman, överföring, Stenberg, 2♣) lovar 3NT inget, så där sätter rutan inget H.
I motorns egna naturliga auktioner stämmer löftet i 75,5 % av fallen (1 046 färger i slutläget, motorns definition av håll: ess, Kx, Dxx eller Knxx). Motorn bjuder 3NT utan att kontrollera håll. Det är bud där motorn saknar håll i en objuden färg:

| bud-id | 3NT bjudna | saknar håll i minst en objuden färg | exempel |
|---|---:|---:|---|
| MALVAL-UTGANG | 547 | 204 (37 %) | `W 1D Pass 1S Pass 2NT Pass 3NT | E 5431 saknar håll i ♥` |
| W2-ACC | 6 | 6 (100 %) | `E 2D Pass 3D Pass 3NT | E 6322 saknar håll i ♣` |
| OH4-2O1-3NT | 18 | 4 (22 %) | `S Pass 1S Pass 2C Pass 3NT | W 4432 saknar håll i ♥` |
| STORD-A-3NT-KOMPL | 6 | 4 (67 %) | `W 1S 3H 3NT | E 4432 saknar håll i ♦` |
| STORD-REO-KOMPL-NT | 9 | 2 (22 %) | `S 1D 3C Pass Pass 3NT | S 4333 saknar håll i ♠` |

Den stora posten är MALVAL-UTGANG, utgång i sang när ingen färg är fastställd. När motorn kontrollerar håll före 3NT stämmer H i rutan.

## C. Det här är inte motorns fel (för tydlighetens skull)

- **Upplysningsdubbling** (MH-UD, MH-SP-UD, MH-BAL-UD, STORD-REO-UD och liknande): rutans regel "minst 3 i varje objuden färg" ger fel i 24 % av fallen. Alla felen är starka händer (17+ hp) som dubblar med vilken fördelning som helst. Det är rutans tumregel, inte motorn. Motorns egna spann för dessa bud har 0–1,5 % fel på längderna och 0 % på hp (efter budet).
- **Reverse efter höjning** (1♦ 2♦ 2♠): motorn har det som MALVAL-NY-FARG utan poängkrav. Rutan visar 16+ efter din regel. I slumpgivarna kommer budet nästan aldrig, så regeln är inte mätt. Om motorn ska följa den bör den bara bjuda 2♠ där med 16+.
