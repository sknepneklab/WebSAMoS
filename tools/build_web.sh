#!/bin/bash
# Builds the engine for the page: docs/engine/websamos.mjs and docs/engine/websamos.wasm. Needs Emscripten (emcmake).
set -euo pipefail
cd "$(dirname "$0")/.."
emcmake cmake -S . -B build-wasm -DCMAKE_BUILD_TYPE=Release > /dev/null
cmake --build build-wasm --parallel "${JOBS:-8}"
mkdir -p docs/engine
cp build-wasm/websamos.mjs build-wasm/websamos.wasm docs/engine/
ls -l docs/engine
