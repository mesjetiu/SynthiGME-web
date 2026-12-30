#!/usr/bin/env bash
# Compila el programa y sus pruebas:  nativo/compilar.sh [linux|windows|prueba|igual] <carpeta>     (por omisión, linux en nativo/salida, que git no guarda)
#   windows, desde Linux, con zig (python3 -m venv zig && zig/bin/pip install ziglang):  ZIG="zig/bin/python -m ziglang" nativo/compilar.sh windows
# miniaudio (un solo fichero, dominio público o MIT-0) se baja la primera vez, en su versión fija y comprobando que es la misma.
# OPCIONES, lo que se quiera añadir: "-g -fsanitize=thread", o -DVIGILAR, que aborta si el hilo del sonido pide memoria.
# Lo de Linux lleva dentro las bibliotecas de C++ y pide una glibc antigua (glibc.h), para que valga en otros ordenadores y no solo en este.
set -euo pipefail
que=${1:-linux}; aqui=$(cd "$(dirname "$0")" && pwd); fuera=$(realpath -m "${2:-$aqui/salida}"); mini=$aqui/terceros/miniaudio.h
VERSION=0.11.26 SUMA=6b376c7fbb1352ba1e0e432ab66069b335ea9405e45cb6c30b97ef0f3c9c3e0e
mkdir -p "$fuera"; comunes=(-std=c++17 -O2 -Wall -Wextra -ffp-contract=off -D_USE_MATH_DEFINES ${OPCIONES:-})   # sin juntar cuentas: la voz da lo mismo en todas partes
repartir=(-include "$aqui/glibc.h" -static-libstdc++ -static-libgcc -Wl,--gc-sections)   # lo que no se usa, fuera: también pide glibc nueva. «igual» también, que los tests comparen lo que se reparte
if [ "$que" = linux ] || [ "$que" = windows ]; then
  mkdir -p "$aqui/terceros"
  if [ ! -f "$mini" ]; then
    bajando=$(mktemp "$mini.XXXXXX"); trap 'rm -f "$bajando"' EXIT   # cada compilación, el suyo: dos a la vez se pisaban
    curl -sSfL -o "$bajando" "https://raw.githubusercontent.com/mackron/miniaudio/$VERSION/miniaudio.h" || { echo 'No se ha podido bajar miniaudio, que el programa necesita para compilarse' >&2; exit 1; }
    echo "$SUMA  $bajando" | sha256sum -c --quiet
    chmod 644 "$bajando"; mv "$bajando" "$mini"
  fi
  echo "$SUMA  $mini" | sha256sum -c --quiet
fi
case $que in
prueba) g++ "${comunes[@]}" -pthread "$aqui/prueba.cpp" -o "$fuera/prueba" ;;
igual) g++ "${comunes[@]}" "${repartir[@]}" "$aqui/igual.cpp" -o "$fuera/igual" ;;
linux) g++ "${comunes[@]}" "${repartir[@]}" -pthread "$aqui/principal.cpp" -o "$fuera/synthigme-sonido" -ldl -lm ;;
windows) ${ZIG:-python3 -m ziglang} c++ -target x86_64-windows-gnu "${comunes[@]}" -s "$aqui/principal.cpp" -o "$fuera/synthigme-sonido.exe" -lole32 ;;
*) echo "no entiendo «$que»" >&2; exit 2 ;;
esac
