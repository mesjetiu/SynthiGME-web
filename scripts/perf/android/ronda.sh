#!/bin/bash
# Mide en el aparato N rondas de pellizcar (abrir/cerrar) y arrastrar (mover/volver) una ventana
# PiP ya abierta, y trae los resultados.
#   uso: ronda.sh <prefijo> <rondas>
# Antes: los gestos p_abrir, p_cerrar, p_mover y p_volver generados con gestos.py y subidos a
# $DIR junto con medir-en-aparato.sh (ver README.md). ADB y ANDROID_SERIAL eligen el aparato.
set -euo pipefail
ADB=${ADB:-adb}; DIR=${DIR:-/data/local/tmp/fluidez}; P=$1
cd "$(dirname "$0")"; mkdir -p salida
$ADB shell "dumpsys SurfaceFlinger --timestats -enable >/dev/null"
for r in $(seq 1 "$2"); do
  $ADB shell "cd $DIR && for g in reposo p_abrir p_cerrar p_mover p_volver; do sh medir-en-aparato.sh \$g ${P}_${r}_\$g; done"
done
for f in $($ADB shell ls "$DIR" | grep "^out_${P}_"); do $ADB pull "$DIR/$f" salida/ >/dev/null; done
python3 leer-timestats.py salida/out_${P}_*_*.txt
