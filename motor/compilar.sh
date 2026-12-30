#!/usr/bin/env bash
# Compila la prueba del grafo:  motor/compilar.sh [nativo|wasm] <carpeta>
#   wasm, con zig (python3 -m venv zig && zig/bin/pip install ziglang):  ZIG="zig/bin/python -m ziglang" motor/compilar.sh wasm <carpeta>
set -euo pipefail
que=${1:?nativo o wasm}; fuera=$(realpath -m "${2:?en qué carpeta}"); prueba=$(cd "$(dirname "$0")/.." && pwd)/tests/motor/grafo.prueba.cpp
mkdir -p "$fuera"
# -ffp-contract=off: que nadie junte un producto y una suma en una sola cuenta, que redondea distinto
comunes=(-std=c++17 -O2 -Wall -Wextra -ffp-contract=off -fno-exceptions -fno-rtti)
case $que in
nativo) g++ "${comunes[@]}" "$prueba" -o "$fuera/grafo" ;;
wasm) ${ZIG:-python3 -m ziglang} c++ -target wasm32-wasi -mexec-model=reactor -mbulk-memory "${comunes[@]}" -nostdlib++ \
  -Wl,--export=texto,--export=muestras,--export=porque,--export=tocar -Wl,--strip-all "$prueba" -o "$fuera/grafo.wasm" ;;
*) echo "no entiendo «$que»" >&2; exit 2 ;;
esac
