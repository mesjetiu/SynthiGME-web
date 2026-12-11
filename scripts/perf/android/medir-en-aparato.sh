# Se ejecuta EN el aparato (sh de Android), desde la carpeta donde están los gestos.
# uso: sh medir-en-aparato.sh <gesto|reposo> <etiqueta>   ->  out_<etiqueta>.txt
#
# Lanza el gesto con `uinput` (1 s de espera para registrar la pantalla virtual) y, ya con el dedo
# en marcha, mide 1,3 s con las estadísticas de SurfaceFlinger: cuántos fotogramas llegan de verdad
# a la pantalla, sea cual sea el navegador. Requiere `dumpsys SurfaceFlinger --timestats -enable`.
if [ "$1" != reposo ]; then uinput ./$1.jsonl >/dev/null 2>&1 & fi
sleep 1.15
dumpsys SurfaceFlinger --timestats -clear >/dev/null
sleep 1.3
dumpsys SurfaceFlinger --timestats -dump > ./out_$2.txt
wait; sleep 0.8
