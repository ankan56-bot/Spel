#!/usr/bin/env bash
# Bygger testprogrammet dds/build/cli med vanlig g++/clang (för dds/test/compare.js).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build
CXX=${CXX:-g++}
$CXX -std=c++20 -O3 -Ilibrary spel_dds.cpp test/cli.cpp $(find library -name '*.cpp' | sort) -o build/cli -lpthread
echo "build/cli klar"
