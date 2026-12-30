#!/bin/bash
# Builds the engine natively and as WebAssembly and runs all tests, several at a time.
#
#   tools/test_all.sh [folder with the Python module of SAMoS]
#
# Needs CMake, a C++17 compiler, Node, and Emscripten (source emsdk_env.sh first). If the folder with pysamos is given,
# every example and many other models are exported, run in pysamos, and compared particle by particle.
# JOBS sets how many tests run at the same time (default 6). It takes about five minutes on a laptop.

set -euo pipefail
cd "$(dirname "$0")/.."
export JOBS="${JOBS:-6}"
logs=$(mktemp -d "${TMPDIR:-/tmp}/websamos.XXXXXX")
trap 'rm -r "$logs"' EXIT
failed=0

native() { cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build --parallel "$JOBS" && ./build/engine_tests; }
web() { tools/build_web.sh && node build-wasm/engine_tests.js; }
native > "$logs/native" 2>&1 & one=$!
web > "$logs/web" 2>&1 & two=$!
wait $one || { failed=1; cat "$logs/native"; }
wait $two || { failed=1; cat "$logs/web"; }
echo "engine, native:      $(tail -1 "$logs/native")"
echo "engine, WebAssembly: $(tail -1 "$logs/web")"
[ $failed = 0 ] || exit 1

part() {                                       # file, words
  log="$1/$(echo "$2-$3" | tr -c 'a-zA-Z0-9\n' '_')"
  if node "tests/$2.mjs" "$3" > "$log" 2>&1; then echo "ok      $2: $3"; else echo "FAILED  $2: $3"; grep -E 'FAILED' "$log"; exit 1; fi
}
export -f part
{
  for words in "free polar" "free nematic" "diffusion on" "even spread" "directors on" "temperature" "energy" "FIRE" "height" "alignment" "chains" "rods" "pair dist" "stay" "vicsek model" "triangles" "curvature"; do printf 'physics\0%s\0' "$words"; done
  for words in "buttons one" "buttons two" "buttons three" "buttons four" "buttons five" "arrows or balls" mips mixture polymers nematic rods selfalignment jamming "vicsek model" bands flock gradual bothways "both ways" curved "swinging of a" "swinging of pack" bulk sphere surfaces thomson "where charges" "where order" "sediment heavy" "sediment warm" lennardjones; do printf 'examples\0%s\0' "$words"; done
} | xargs -0 -n 2 -P "$JOBS" bash -c 'part "$0" "$1" "$2"' "$logs" || failed=1

if [ $# -gt 0 ]; then
  mkdir "$logs/cases"
  node tests/export_cases.mjs "$logs/cases" > /dev/null
  PYTHONPATH="$1" python tests/compare_with_pysamos.py "$logs/cases" "$JOBS" > "$logs/compare" || { failed=1; grep -v '^ok' "$logs/compare"; }
  echo "comparison with pysamos: $(tail -1 "$logs/compare")"
fi
[ $failed = 0 ] && echo "all tests passed" || { echo "some tests FAILED"; exit 1; }
