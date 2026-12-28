#!/bin/bash
# Páginas nuevas de abriendo.mjs, alternando condiciones, en el formato que lee peores.mjs. Una vuelta por turno: coge el cerrojo, abre una página de cada y lo suelta.
#   FRENO=3.6 CERROJO=<fichero> design/coste/alternadas.sh <salida> <vueltas> <condición>…      condición: nombre|colchón en ms|<ANTES, o nada>[|<web>]
# Con CASO en lo que lleva detrás de la web, sueltos.mjs en vez de abriendo.mjs:   nombre|ms|<ANTES>|<web>|CASO=ritmo DESPEJA=1 …      (SEGUNDOS=45)
# SONIDOS=ritmo,secuencia:60 y LIMITE=<s> por página, que con los sonidos puestos no le bastan los 150. SONIDOS vale también detrás de la web, para una sola condición.
# Cada vuelta empieza por una condición distinta. Antes de cada página espera, como mucho tres minutos, a que la carga baje de TOPE (2.5).
cd "$(dirname "$0")/../.." || exit 1
una() { # salida, condición
  IFS='|' read -r n ms antes web mas <<<"$2"
  for _ in $(seq 36); do awk -v t="${TOPE:-2.5}" '{exit !($1 < t)}' /proc/loadavg && break; sleep 5; done
  echo "== $n · colchón $ms · $(TZ=Europe/Madrid date +%H:%M:%S) · carga $(cut -d' ' -f1 /proc/loadavg)" >>"$1"
  if [[ $mas == *CASO=* ]]; then
    local caso=${mas#*CASO=}; caso=${caso%% *}
    env $mas ANTES="$antes" timeout 200 node design/coste/sueltos.mjs "$caso" "$ms" "${SEGUNDOS:-45}" "${web:-../../src}" >>"$1" 2>&1 || echo "FALLO ($?)" >>"$1"
    return
  fi
  local son=${SONIDOS:-ritmo,secuencia}; [[ $mas =~ SONIDOS=([^ ]+) ]] && son=${BASH_REMATCH[1]}
  env $mas ANTES="$antes" timeout "${LIMITE:-150}" node design/coste/abriendo.mjs "${web:-../../src}" "$son" "$ms" >>"$1" 2>&1 || echo "FALLO ($?)" >>"$1"
}
if [ "$1" = --vuelta ]; then shift; s=$1; shift; for q; do una "$s" "$q"; done; exit; fi
s=$1 v=$2; shift 2; q=("$@"); k=${#q[@]}
for ((i = 0; i < v; i++)); do
  d=$((i % k)); flock -o "${CERROJO:-/tmp/navegador.lock}" bash "design/coste/$(basename "$0")" --vuelta "$s" "${q[@]:d}" "${q[@]:0:d}"
done
