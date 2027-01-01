#!/bin/bash
# Prueba demo_en_movil.mjs contra el Android de mentira: una demo entera, una que no está, un corte a media demo y un Ctrl+C. Que no toca lo guardado por la web y que deja todo como estaba.
#   design/coste/demo_en_movil_prueba.sh <carpeta vacía>       unos 8 minutos; acaba mal si algo falla
cd "$(dirname "$0")/../.." || exit 2
D=$1; mkdir -p "$D"; mal=0; ID=del-pulso-a-la-nota
eval "$(node design/coste/android_de_mentira.mjs --monta "$D")"; export MENTIRA ADB ALLI PUERTO=${PUERTO:-8978} DELANTE=com.ejemplo.otra
trap 'kill $CHROMIUM_PID' EXIT
mira() { if [ "$2" = "$3" ]; then echo "bien · $1"; else echo "MAL  · $1: «$2», y había de ser «$3»"; mal=1; fi; }
que() { node -p "JSON.stringify(JSON.parse(require('fs').readFileSync('$D/estado.json')).$1)"; }
pon() { node -e "const f='$D/estado.json',fs=require('fs');fs.writeFileSync(f,JSON.stringify({...JSON.parse(fs.readFileSync(f)),$1}))"; }
datos() { node design/coste/android_datos.mjs "$1" "$D"; }
demo() { exec node design/coste/demo_en_movil.mjs mentira "$@"; }
sonando() { until grep -q 'parte 1 de' "$1" || ! kill -0 "$P" 2>/dev/null; do sleep 1; done; }
SUYO='[{"synthigme-latency-mode":"0.2"},"mi patch",1,["synthigme-patches"]]'
como_estaba() { mira "$1: volumen, redirecciones, pestañas y restos" "$(que volumen) $(que redir) $(datos pestañas) $(ls "$D/tmp" | wc -l)" '7 [] 0 0'; mira "$1: lo guardado por la web" "$(datos lee)" "$SUYO"; }
datos planta >/dev/null; mira 'lo plantado, antes' "$(datos lee)" "$SUYO"

(demo $ID "$D/entera") > "$D/entera.txt" 2>&1 & P=$!; sonando "$D/entera.txt"; mira 'sonando, callado' "$(que volumen)" 0
wait $P; mira 'entera, acaba bien' "$? $(grep -c '^parte' "$D/entera.txt") $(grep -c 'lo guardado por la web, como estaban' "$D/entera.txt")" '0 6 1'
mira 'delante, la que se ha dicho' "$(que delante)" '"com.ejemplo.otra/.Principal"'; como_estaba entera

(demo no-existe "$D/no") > "$D/no.txt" 2>&1; mira 'una que no está, mal' "$? $(grep -c 'no está en' "$D/no.txt")" '1 1'; como_estaba 'una que no está'

pon terco:true
(demo $ID "$D/ctrl" docs) > "$D/ctrl.txt" 2>&1 & P=$!; sonando "$D/ctrl.txt"; mira 'sin dejar bajar el volumen, calla la página' "$(grep -c 'se calla la página' "$D/ctrl.txt") $(que 'redir.length')" '1 2'
kill -INT $P; wait $P; mira 'Ctrl+C con la carpeta compilada, acaba' $? 130; como_estaba 'Ctrl+C'
pon terco:false

(demo $ID "$D/corte") > "$D/corte.txt" 2>&1 & P=$!; sonando "$D/corte.txt"; touch "$D/cortado"; sleep 125
mira 'cortado, el volumen ya devuelto' "$(que volumen)" 7
rm "$D/cortado"; wait $P; mira 'cortado, acaba mal' "$? $(grep -c 'NO VALE: se ha quedado en el segundo' "$D/corte.txt")" '1 1'; como_estaba 'corte'
exit $mal
