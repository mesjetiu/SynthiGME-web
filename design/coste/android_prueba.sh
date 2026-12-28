#!/bin/bash
# Prueba android.mjs contra el Android de mentira: que no toca lo guardado por la web, que un corte o un Ctrl+C lo devuelven todo y que sigue por donde iba.
#   design/coste/android_prueba.sh <carpeta vacía>       unos 8 minutos; acaba mal si algo falla
cd "$(dirname "$0")/../.." || exit 2
D=$1; mkdir -p "$D"; mal=0; S=$D/salida.jsonl
eval "$(node design/coste/android_de_mentira.mjs --monta "$D")"; export MENTIRA ADB ALLI PUESTO=2 DEDO=2 SONIDOS=viento
trap 'kill $CHROMIUM_PID' EXIT
mira() { if [ "$2" = "$3" ]; then echo "bien · $1"; else echo "MAL  · $1: «$2», y había de ser «$3»"; mal=1; fi; }
que() { node -p "JSON.parse(require('fs').readFileSync('$D/estado.json')).$1"; }
android() { node design/coste/android.mjs mentira "$@"; }
# En la web de verdad de ese navegador: <planta|lee|pestañas>
datos() { node --input-type=module - "$1" "$(head -1 "$D/perfil/DevToolsActivePort")" <<'JS'
const [que, puerto] = process.argv.slice(2), de = `http://127.0.0.1:${puerto}/json`, lista = async () => (await (await fetch(`${de}/list`)).json()).filter(t => t.type === 'page');
if (que === 'pestañas') { console.log((await lista()).filter(t => /medida/.test(t.url)).length); process.exit(0); }
const p = await (await fetch(`${de}/new?${encodeURIComponent('https://mesjetiu.github.io/SynthiGME-web/otra.html')}`, { method: 'PUT' })).json(); await new Promise(r => setTimeout(r, 3000));
const ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
const hacer = { planta: `localStorage.setItem('synthigme-latency-mode', '0.2'); new Promise(r => { const q = indexedDB.open('synthigme-patches', 1); q.onupgradeneeded = () => q.result.createObjectStore('suyo').put('mi patch', 1); q.onsuccess = () => r('puesto'); })`,
  lee: `new Promise(r => { const q = indexedDB.open('synthigme-patches'); q.onsuccess = () => { q.result.transaction('suyo').objectStore('suyo').get(1).onsuccess = async (e) => r(JSON.stringify([{ ...localStorage }, e.target.result, q.result.version, (await indexedDB.databases()).map(b => b.name)])); }; })` };
ws.onmessage = async ({ data }) => { console.log(JSON.parse(data).result.result.value); await fetch(`${de}/close/${p.id}`); process.exit(0); };
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: hacer[que], awaitPromise: true } }));
JS
}
datos planta >/dev/null
SUYO='[{"synthigme-latency-mode":"0.2"},"mi patch",1,["synthigme-patches"]]'
mira 'lo plantado, antes' "$(datos lee)" "$SUYO"

node -e "const f='$D/estado.json',fs=require('fs');fs.writeFileSync(f,JSON.stringify({...JSON.parse(fs.readFileSync(f)),bloqueado:true}))"
android "$S" 100 >/dev/null 2>&1; mira 'bloqueado, no empieza' "$? $(que volumen)" '1 7'
node -e "const f='$D/estado.json',fs=require('fs');fs.writeFileSync(f,JSON.stringify({...JSON.parse(fs.readFileSync(f)),bloqueado:false}))"

android "$S" 100,70 > "$D/uno.txt" 2>&1 & P=$!
until [ -s "$S" ] || ! kill -0 $P 2>/dev/null; do sleep 1; done; sleep 4
mira 'mientras mide, callado' "$(que volumen)" 0
touch "$D/cortado"; wait $P; mira 'cortado, acaba mal' $? 1
sleep 135; mira 'el volumen, devuelto por el guardián' "$(que volumen)" 7
mira 'delante, Claude' "$(que delante)" 'com.anthropic.claude/.Principal'
mira 'y sin dejar nada allí' "$(ls "$D/tmp" | wc -l)" 0
mira 'la página, vacía' "$(datos pestañas)" 0
rm "$D/cortado"

android "$S" 100,70 > "$D/dos.txt" 2>&1; mira 'sigue por donde iba' "$? $(wc -l < "$S")" '0 2'
mira 'los datos, en cada línea' "$(grep -c '"datos":"como estaban"' "$S")" 2
mira 'con el dedo, teclas' "$(grep -c '"dedo":{.*"teclas":[1-9]' "$S")" 2

# El guardián actúa a mitad (un corte largo que vuelve): lo siguiente ha de medirse otra vez callado, y al final devolverse
android "$S" 55,44 > "$D/tres.txt" 2>&1 & P=$!; sleep 12; "$ADB" -s x shell "sh $ALLI/medida-android.sh"; mira 'devuelto a mitad' "$(que volumen)" 7
until [ "$(wc -l < "$S")" = 3 ] || ! kill -0 $P 2>/dev/null; do sleep 1; done; sleep 5; mira 'y callado otra vez para el siguiente' "$(que volumen)" 0
wait $P; mira 'acaba bien, y como estaba' "$? $(que volumen) $(wc -l < "$S")" '0 7 4'

android "$S" minimo > "$D/cuatro.txt" 2>&1 & P=$!; sleep 15; mira 'otra vez callado' "$(que volumen)" 0
kill -INT "$(pgrep -P $P -f android.mjs || echo $P)"; wait $P; mira 'interrumpido, acaba' $? 130
mira 'interrumpido, volumen, pestañas y restos' "$(que volumen) $(datos pestañas) $(ls "$D/tmp" | wc -l)" '7 0 0'
mira 'lo guardado por la web, igual' "$(datos lee)" "$SUYO"
exit $mal
