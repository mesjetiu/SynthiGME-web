#!/bin/sh
# Lo mismo que hilos.ps1, en Linux: lo que gasta cada hilo de los procesos con un texto en su línea de órdenes, en tanto por ciento de un núcleo.
# Uso: hilos.sh <trozo> [segundos]
mira() { for p in $(pgrep -f -- "$1"); do for t in /proc/$p/task/*; do echo "${t##*/} $(cat $t/comm | tr ' ' '_') $(sed 's/.*) //' $t/stat | cut -d' ' -f12,13)"; done; done 2>/dev/null; }
S=${2:-8}; A=$(mktemp); mira "$1" > $A; sleep $S
mira "$1" | awk -v s=$S -v hz=$(getconf CLK_TCK) 'NR==FNR { a[$1]=$3+$4; next } $1 in a { printf "HILO %.1f %s\n", 100*($3+$4-a[$1])/hz/s, $2 }' $A - | sort -k2 -rn | head -10; rm $A
