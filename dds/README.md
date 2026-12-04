# DDS-modulen

Dubbeldummylösaren DDS 3.1 (C++), kompilerad till WebAssembly och körd i en Web Worker.
Ersätter den långsamma JS-lösaren i `js/dds.js`, som finns kvar som reserv.

## Innehåll

| Fil | Vad |
| --- | --- |
| `library/` | DDS 3.1.0 (`library/src` ur Jonas zip, oförändrad, utan Bazel- och testfiler) |
| `spel_dds.cpp` | Spels C-gränssnitt: `spel_dds_solve`, `spel_dds_tricks`, `spel_dds_table` |
| `build-wasm.sh` | Bygger `dist/spel_dds.js` + `dist/spel_dds.wasm` med Emscripten |
| `build-native.sh` | Bygger testprogrammet `build/cli` med vanlig g++ |
| `test/compare.js` | Jämför `build/cli` med JS-lösaren på slumpade ställningar |
| `LICENSE` | DDS licens (Apache 2.0) |

JS-sidan: `js/dds-wasm.js` (tunt lager över WebAssembly-modulen) och `js/dds-worker.js` (workern som spelvyn pratar med).
Workern faller tillbaka på `js/dds.js` om WebAssembly inte går att ladda; då visas ingen dubbeldummytabell.

## Bygge

`dist/` checkas inte in. GitHub Actions bygger den:

- `.github/workflows/pages.yml` bygger WebAssembly före publiceringen till GitHub Pages.
- `.github/workflows/dds.yml` bygger och kör alla tester (även `tests/dds-wasm.test.js`) på varje gren.

Lokalt: installera [emsdk](https://emscripten.org/docs/getting_started/downloads.html) (version 5.0.7) och kör `dds/build-wasm.sh`.

## Val som gjorts

- **En tråd, inga pthreads.** Flertrådad WebAssembly kräver särskilda HTTP-huvuden som GitHub Pages inte skickar. Tabellen räknas därför med 20 vanliga `solve_board`-anrop i stället för DDS egen trådade `CalcDDtable`.
- **Liten transpositionstabell** (TTKind::Small, 20–30 MB), samma som DDS egen webbversion – lagom för iPad.
- **En SolverContext för hela livstiden.** DDS känner själv igen när given eller trumfen byts och nollställer då tabellen; mellan dragen i samma giv återanvänds den.
- **Alla likvärdiga kort räknas upp** (DDS `equals`), så datorn kan välja fritt bland dem – grund för kommande utspelsregler och markeringar.

## Kontroll

Mot en uttömmande sökning stämmer DDS exakt. Mot den gamla JS-lösaren skiljer ungefär 1 ställning på 1 000; i de fall som kontrollerats var det JS-lösaren som räknade fel.
Hastighet (vanlig dator, inbyggt program): hel tabell 0,1–0,3 s, första utspelet 10–50 ms. WebAssembly är ungefär 1,5–2 gånger långsammare.
