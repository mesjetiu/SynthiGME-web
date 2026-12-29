#!/usr/bin/env bash
# Compila motor.wasm y, con g++, el banco nativo. ZIG: cómo llamar a zig (por omisión, «python3 -m ziglang»).
#   python3 -m venv zig && zig/bin/pip install ziglang     # 430 MB; trae clang y la biblioteca de C para WebAssembly
#   ZIG="$PWD/zig/bin/python -m ziglang" ./compilar.sh [dónde dejar el nativo]
set -euo pipefail
nativo=$(realpath -m "${1:-./nativo}")
cd "$(dirname "$0")"
# -ffp-contract=off: que nadie junte un producto y una suma en una sola cuenta, que redondea distinto
comunes=(-std=c++17 -O3 -ffp-contract=off -fno-exceptions -fno-rtti)
${ZIG:-python3 -m ziglang} c++ -target wasm32-wasi -mexec-model=reactor -msimd128 -mbulk-memory "${comunes[@]}" -nostdlib++ \
  -fvisibility=hidden -Wl,--export-dynamic -Wl,--strip-all -Wl,-z,stack-size=65536 motor.cpp -o motor.wasm
# La cadena entera (cadena.cpp lleva dentro motor.cpp)
${ZIG:-python3 -m ziglang} c++ -target wasm32-wasi -mexec-model=reactor -msimd128 -mbulk-memory "${comunes[@]}" -nostdlib++ \
  -fvisibility=hidden -Wl,--export-dynamic -Wl,--strip-all -Wl,-z,stack-size=65536 cadena.cpp -o cadena.wasm
[ -f nativo.cpp ] && g++ "${comunes[@]}" -Wno-pragmas nativo.cpp -o "$nativo"
ls -l motor.wasm cadena.wasm
