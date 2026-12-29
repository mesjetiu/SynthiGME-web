#!/bin/bash
# Un PipeWire aparte, con el instalado en el ordenador pero sin tocar el de la sesión ni las tarjetas: su propia carpeta, su propio bus y una salida nula, «tarjeta».
#   banco_libre.sh <carpeta> arranca [bloque forzado]     sin número, el bloque queda libre, como en un Linux recién instalado
#   banco_libre.sh <carpeta> con <orden…>                 una orden dentro de él (pw-metadata, pactl, un navegador, vuelta_linux.py --entrada '' --monitor tarjeta --tomas monitor_FL,monitor_FR)
#   banco_libre.sh <carpeta> para
# WirePlumber va sin los vigilantes de ALSA, Bluetooth ni cámaras: así no puede abrir ninguna tarjeta, que es de la sesión.
B=$1; Q=$2; shift 2
export XDG_RUNTIME_DIR=$B/run XDG_CONFIG_HOME=$B/config XDG_STATE_HOME=$B/estado DBUS_SESSION_BUS_ADDRESS=unix:path=$B/run/bus
unset PIPEWIRE_REMOTE PULSE_SERVER PIPEWIRE_QUANTUM PIPEWIRE_RATE PIPEWIRE_LATENCY   # con PIPEWIRE_QUANTUM en la sesión, cada programa vuelve a forzar el bloque
lanza() { setsid "$@" > "$B/$1.log" 2>&1 < /dev/null & echo $! >> "$B/pids"; sleep 1; }
case $Q in
arranca)
  mkdir -p "$B"/{run,estado} "$B"/config/{pipewire/pipewire.conf.d,wireplumber/wireplumber.conf.d}; chmod 700 "$B/run"; : > "$B/pids"
  cat > "$B/config/pipewire/pipewire.conf.d/tarjeta.conf" <<'F'
context.objects = [ { factory = adapter args = { factory.name = support.null-audio-sink node.name = tarjeta media.class = Audio/Sink object.linger = true audio.position = [ FL FR ] monitor.channel-volumes = false priority.session = 1000 priority.driver = 1000 } } ]
F
  cat > "$B/config/wireplumber/wireplumber.conf.d/sin-tarjetas.conf" <<'F'
wireplumber.profiles = { main = { monitor.alsa = disabled monitor.alsa-midi = disabled monitor.bluez = disabled monitor.bluez-midi = disabled monitor.v4l2 = disabled monitor.libcamera = disabled } }
F
  lanza dbus-daemon --session --nofork "--address=$DBUS_SESSION_BUS_ADDRESS"
  lanza pipewire; lanza wireplumber; lanza pipewire-pulse
  [ -n "$1" ] && pw-metadata -n settings 0 clock.force-quantum "$1" > /dev/null
  pw-metadata -n settings | grep quantum; pactl info | grep 'Default Sink' ;;
con) exec "$@" ;;
para) tac "$B/pids" | xargs -r kill; fusermount3 -u "$B/run/doc" 2>/dev/null; true ;;   # un portal de escritorio monta ahí, y si no, la carpeta no se deja borrar
esac
