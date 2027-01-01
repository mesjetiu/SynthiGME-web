#!/bin/bash
# Prueba cables_en_movil.mjs contra el Android de mentira: la tanda entera, otro aparato, Ctrl+C y un corte a media tanda. Que no toca lo guardado por la web y que deja todo como estaba.
#   ANTES=<src de la otra versión> design/rotulos/cables_en_movil_prueba.sh <carpeta vacía> [entera | partida]       10 minutos la entera y 7 lo demás; acaba mal si algo falla
cd "$(dirname "$0")/../.." || exit 2
D=$1; QUE=${2:-entera partida}; mkdir -p "$D"; mal=0
eval "$(node design/coste/android_de_mentira.mjs --monta "$D")"; export MENTIRA ADB ALLI ANTES PUERTO=${PUERTO:-9771} DELANTE=com.ejemplo.otra MODELO='De mentira'
trap 'kill $CHROMIUM_PID' EXIT
mira() { if [ "$2" = "$3" ]; then echo "bien · $1"; else echo "MAL  · $1: «$2», y había de ser «$3»"; mal=1; fi; }
que() { node -p "JSON.stringify(JSON.parse(require('fs').readFileSync('$D/estado.json')).$1)"; }
pon() { node -e "const f='$D/estado.json',fs=require('fs');fs.writeFileSync(f,JSON.stringify({...JSON.parse(fs.readFileSync(f)),$1}))"; }
datos() { node design/coste/android_datos.mjs "$1" "$D"; }
tanda() { exec node design/rotulos/cables_en_movil.mjs mentira "$D/$1"; }
midiendo() { until grep -q '^1 .*girando' "$1" || ! kill -0 "$P" 2>/dev/null; do sleep 1; done; }
SUYO='[{"synthigme-latency-mode":"0.2"},"mi patch",1,["synthigme-patches"]]'
como_estaba() {
  mira "$1: volumen, redirecciones, pestañas y restos" "$(que volumen) $(que redir) $(datos pestañas) $(ls "$D/tmp" | wc -l)" '7 [] 0 0'
  mira "$1: lo guardado por la web" "$(datos lee)" "$SUYO"; mira "$1: el puerto, libre" "$(ss -Hltn "sport = :$PUERTO" | wc -l)" 0
}
datos planta >/dev/null; mira 'lo plantado, antes' "$(datos lee)" "$SUYO"

(MODELO=Otro tanda otro) > "$D/otro.txt" 2>&1; mira 'otro aparato: se para sin tocarlo' "$? $(grep -c 'no se toca' "$D/otro.txt") $(que delante)" '1 1 "com.android.launcher/.Inicio"'; como_estaba 'otro aparato'

if [[ $QUE = *entera* ]]; then
  pon terco:true
  (tanda entera) > "$D/entera.txt" 2>&1; mira 'entera, acaba bien, y calla la página' "$? $(grep -c '^[1-8] .*girando' "$D/entera.txt") $(grep -c 'se calla la página' "$D/entera.txt") $(grep -c 'lo guardado por la web, como estaban' "$D/entera.txt")" '0 24 1 1'
  mira 'entera, dice la regla de las dos' "$(grep -c '^\(ANTES\|AHORA\): .*LA REGLA' "$D/entera.txt")" 2
  mira 'entera, en 12 minutos' "$(node -p "JSON.parse(require('fs').readFileSync('$D/entera/cables.json')).minutos <= 12")" true
  mira 'delante, la que se ha dicho' "$(que delante)" '"com.ejemplo.otra/.Principal"'; como_estaba entera; pon terco:false
fi

if [[ $QUE = *partida* ]]; then
  (tanda ctrl) > "$D/ctrl.txt" 2>&1 & P=$!; midiendo "$D/ctrl.txt"; mira 'midiendo, callado' "$(que volumen)" 0
  kill -INT $P; wait $P; mira 'Ctrl+C, acaba, y no dice la regla' "$? $(grep -c 'LA TANDA NO VALE' "$D/ctrl.txt") $(grep -c 'LA REGLA' "$D/ctrl.txt")" '130 1 0'
  mira 'Ctrl+C: delante, la que se ha dicho' "$(que delante)" '"com.ejemplo.otra/.Principal"'; como_estaba 'Ctrl+C'

  pon 'delante:"com.android.launcher/.Inicio"'
  (tanda corte) > "$D/corte.txt" 2>&1 & P=$!; midiendo "$D/corte.txt"; touch "$D/cortado"; sleep 125
  mira 'cortado, volumen y delante ya devueltos' "$(que volumen) $(que delante)" '7 "com.ejemplo.otra/.Principal"'
  rm "$D/cortado"; wait $P; mira 'cortado, acaba mal' "$? $(grep -c 'NO VALE: se ha cortado' "$D/corte.txt")" '1 1'; como_estaba corte

  (MINUTOS=2 tanda poco) > "$D/poco.txt" 2>&1; mira 'sin tiempo, lo dice y acaba mal' "$? $(grep -c 'no caben 8 pasadas' "$D/poco.txt")" '1 1'; como_estaba 'sin tiempo'
fi
exit $mal
