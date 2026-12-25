# Un sonido de prueba aparte del sistema. Uso: BANCO=<carpeta de trabajo>; . banco.sh; arranca | conapp [guion.mjs] | para
# $BANCO/pw lleva desempaquetados los paquetes de PipeWire, WirePlumber y pulseaudio-utils (ver LEEME.md).
AQUI=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export W=$(cd "$AQUI/../../.." && pwd)
export P=$BANCO/pw; L=$P/usr/lib/x86_64-linux-gnu; export LDP=$L:$L/pulseaudio
export XDG_RUNTIME_DIR=$BANCO/run XDG_STATE_HOME=$BANCO/estado DATOS=${DATOS:-$BANCO/datos}
mkdir -p "$XDG_RUNTIME_DIR" "$DATOS"; chmod 700 "$XDG_RUNTIME_DIR"
export PIPEWIRE_CONFIG_DIR=$P/usr/share/pipewire PIPEWIRE_MODULE_DIR=$L/pipewire-0.3 SPA_PLUGIN_DIR=$L/spa-0.2 SPA_DATA_DIR=$P/usr/share/spa-0.2
export WIREPLUMBER_MODULE_DIR=$L/wireplumber-0.4 WIREPLUMBER_CONFIG_DIR=$P/usr/share/wireplumber WIREPLUMBER_DATA_DIR=$P/usr/share/wireplumber
lanza() { LD_LIBRARY_PATH=$LDP PATH=$P/usr/bin:$PATH setsid "${@:2}" > "$BANCO/$1" 2>&1 < /dev/null & echo $! >> "$BANCO/pids"; sleep 1; }
tarjeta() { LD_LIBRARY_PATH=$LDP "$P/usr/bin/pactl" load-module module-null-sink "$@"; }
arranca() {
  : > "$BANCO/pids"
  lanza bus.log dbus-daemon --session --nofork "--address=unix:path=$XDG_RUNTIME_DIR/bus"
  export DBUS_SESSION_BUS_ADDRESS=unix:path=$XDG_RUNTIME_DIR/bus
  lanza pw.log pipewire; lanza wp.log wireplumber; lanza pulse.log pipewire-pulse
  # Las «tarjetas» del ordenador: una estéreo, que es la de por defecto, y una de ocho
  tarjeta sink_name=tarjeta channels=2 channel_map=front-left,front-right sink_properties='priority.session=1000 priority.driver=1000'
  tarjeta sink_name=interfaz channels=8 channel_map=aux0,aux1,aux2,aux3,aux4,aux5,aux6,aux7 sink_properties='priority.session=500 priority.driver=900'
}
conapp() {
  node -e 'const f=process.argv[1],fs=require("fs");let a={};try{a=JSON.parse(fs.readFileSync(f))}catch{}fs.writeFileSync(f,JSON.stringify({...a,activo:true}))' "$DATOS/multicanal.json"
  export DBUS_SESSION_BUS_ADDRESS=unix:path=$XDG_RUNTIME_DIR/bus
  MAS=${1:+$(realpath "$1")} PATH=$AQUI/env:$P/usr/bin:$PATH LD_LIBRARY_PATH=$LDP xvfb-run -a "$(command -v node)" "$AQUI/abre.mjs"
}
para() { kill $(cat "$BANCO/pids"); }
