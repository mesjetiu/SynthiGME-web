#!/usr/bin/env bash
# Compila las pruebas del grafo:  motor/compilar.sh [nativo|modulos|modulos-asan|wasm|hilos|hilos-tsan|hilos-asan|hojas|hojas-tsan|hojas-asan|lector|lector-asan|vivo|vivo-asan|entrada|entrada-tsan|entrada-asan|android|piezas] <carpeta>
#   wasm, con zig (python3 -m venv zig && zig/bin/pip install ziglang):  ZIG="zig/bin/python -m ziglang" motor/compilar.sh wasm <carpeta>
set -euo pipefail
que=${1:?nativo o wasm}; fuera=$(realpath -m "${2:?en qué carpeta}"); pruebas=$(cd "$(dirname "$0")/.." && pwd)/tests/motor; prueba=$pruebas/grafo.prueba.cpp
mkdir -p "$fuera"
# -ffp-contract=off: que nadie junte un producto y una suma en una sola cuenta, que redondea distinto
comunes=(-std=c++17 -O2 -Wall -Wextra -ffp-contract=off -fno-exceptions -fno-rtti)
case $que in
nativo) g++ "${comunes[@]}" "$prueba" -o "$fuera/grafo" ;;
modulos) g++ "${comunes[@]}" "$pruebas/modulo.prueba.cpp" -o "$fuera/modulos" ;;
modulos-asan) g++ "${comunes[@]}" -g -DSIN_VIGILAR -fsanitize=address,undefined -fno-sanitize-recover=all "$pruebas/modulo.prueba.cpp" -o "$fuera/modulos-asan" ;;
hilos) g++ "${comunes[@]}" -pthread "$pruebas/hilos.prueba.cpp" -o "$fuera/hilos" ;;
hilos-tsan) g++ "${comunes[@]}" -g -DSIN_VIGILAR -fsanitize=thread -pthread "$pruebas/hilos.prueba.cpp" -o "$fuera/hilos-tsan" ;;
hilos-asan) g++ "${comunes[@]}" -g -DSIN_VIGILAR -fsanitize=address,undefined -fno-sanitize-recover=all -pthread "$pruebas/hilos.prueba.cpp" -o "$fuera/hilos-asan" ;;
hojas) g++ "${comunes[@]}" -pthread "$pruebas/hojas.prueba.cpp" -o "$fuera/hojas" ;;
hojas-tsan) g++ "${comunes[@]}" -g -DSIN_VIGILAR -fsanitize=thread -pthread "$pruebas/hojas.prueba.cpp" -o "$fuera/hojas-tsan" ;;
hojas-asan) g++ "${comunes[@]}" -g -DSIN_VIGILAR -fsanitize=address,undefined -fno-sanitize-recover=all -pthread "$pruebas/hojas.prueba.cpp" -o "$fuera/hojas-asan" ;;
lector) g++ "${comunes[@]}" "$pruebas/lector.prueba.cpp" -o "$fuera/lector" ;;
lector-asan) g++ "${comunes[@]}" -g -DSIN_VIGILAR -fsanitize=address,undefined -fno-sanitize-recover=all "$pruebas/lector.prueba.cpp" -o "$fuera/lector-asan" ;;
android) g++ "${comunes[@]}" -pthread "$pruebas/android.prueba.cpp" -o "$fuera/android" ;;
entrada) g++ "${comunes[@]}" -pthread "$pruebas/entrada.prueba.cpp" -o "$fuera/entrada" ;;
entrada-tsan) g++ "${comunes[@]}" -g -DSIN_VIGILAR -fsanitize=thread -pthread "$pruebas/entrada.prueba.cpp" -o "$fuera/entrada-tsan" ;;
entrada-asan) g++ "${comunes[@]}" -g -DSIN_VIGILAR -fsanitize=address,undefined -fno-sanitize-recover=all -pthread "$pruebas/entrada.prueba.cpp" -o "$fuera/entrada-asan" ;;
vivo-asan) g++ "${comunes[@]}" -g -DSIN_VIGILAR -fsanitize=address,undefined -fno-sanitize-recover=all "$pruebas/vivo.prueba.cpp" -o "$fuera/vivo-asan" ;;
piezas) g++ "${comunes[@]}" "$pruebas/piezas.prueba.cpp" -o "$fuera/piezas" ;;
vivo) g++ "${comunes[@]}" "$pruebas/vivo.prueba.cpp" -o "$fuera/vivo" ;;
wasm) ${ZIG:-python3 -m ziglang} c++ -target wasm32-wasi -mexec-model=reactor -mbulk-memory "${comunes[@]}" -nostdlib++ \
  -Wl,--export=texto,--export=muestras,--export=porque,--export=tocar -Wl,--strip-all "$prueba" -o "$fuera/grafo.wasm" ;;
*) echo "no entiendo «$que»" >&2; exit 2 ;;
esac
