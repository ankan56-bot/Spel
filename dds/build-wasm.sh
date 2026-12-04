#!/usr/bin/env bash
# Bygger dds/dist/spel_dds.js + spel_dds.wasm med Emscripten (emcc måste finnas).
# Körs automatiskt av GitHub Actions (.github/workflows/pages.yml och dds.yml).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist
SRC=$(find library -name '*.cpp' | sort)
emcc -std=c++20 -O3 -fexceptions -fwasm-exceptions -Ilibrary \
  spel_dds.cpp $SRC \
  -o dist/spel_dds.js \
  -sMODULARIZE=1 -sEXPORT_NAME=createSpelDds \
  -sEXPORTED_FUNCTIONS=_spel_dds_solve,_spel_dds_tricks,_spel_dds_table,_malloc,_free \
  -sEXPORTED_RUNTIME_METHODS=HEAP32 \
  -sENVIRONMENT=web,worker,node \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=67108864 -sSTACK_SIZE=8388608 \
  -sFILESYSTEM=0
ls -la dist
