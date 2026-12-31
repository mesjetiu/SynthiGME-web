#!/bin/bash
# La toma entera con una orden: la filma, la ajusta y deja en <carpeta> imagen.mp4, sonido.wav y toma.json, lo que pide montar.py.
#   design/felicitacion/toma.sh <carpeta> [--version 3|2|1] [--rotulos mezcla|dibujo|valor] [--en <destino de ssh> [--usuario <el de la sesión gráfica>]] [--hasta <negra>]
# Filma de la pantalla, así que hace falta una de 1920×1080 a 60 Hz con su sesión X abierta, y ffmpeg con h264_vaapi. Con --en, en otro ordenador:
# se le deja todo en /tmp (no le hace falta ni node ni navegador). Con --usuario, si la sesión gráfica es de otro que el de ssh (pide sudo sin clave).
# PANTALLA y TARJETA, como en filmar.mjs; PYTHON, uno con numpy; BRUTO=1 guarda el bruto (650 MB).
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); W=$(cd "$AQUI/../.." && pwd)
CARPETA= ; VERSION=3 ; ROTULOS=mezcla ; EN= ; USUARIO= ; HASTA=
while [ $# -gt 0 ]; do case $1 in
  --version) VERSION=$2; shift 2;; --rotulos) ROTULOS=$2; shift 2;; --en) EN=$2; shift 2;; --usuario) USUARIO=$2; shift 2;; --hasta) HASTA=$2; shift 2;;
  -*) echo "no conozco $1" >&2; exit 2;; *) CARPETA=$1; shift;; esac; done
[ -n "$CARPETA" ] || { sed -n 2,7p "$0"; exit 2; }
mkdir -p "$CARPETA"; CARPETA=$(cd "$CARPETA" && pwd)

if [ -z "$EN" ]; then
  node "$AQUI/filmar.mjs" toma "$CARPETA" $HASTA --rotulos "$ROTULOS" --version "$VERSION"
else
  ALLI=/tmp/felicitacion
  M=$(cd "$W" && node -p "require('path').dirname(require.resolve('playwright-core/package.json'))"); M=$(dirname "$M")
  NAV=chromium-$(node -p "require('$M/playwright-core/browsers.json').browsers.find(b => b.name === 'chromium').revision")
  echo "· subo a $EN"
  ssh "$EN" "mkdir -p $ALLI/bin $ALLI/node_modules $ALLI/pw $ALLI/toma && chmod 777 $ALLI $ALLI/toma"
  rsync -a --delete "$W/src" "$W/design" "$EN:$ALLI/"
  rsync -a "$W/package.json" "$EN:$ALLI/"
  rsync -aL "$M/playwright" "$M/playwright-core" "$EN:$ALLI/node_modules/"
  rsync -aL "$(command -v node)" "$EN:$ALLI/bin/node"
  rsync -a "${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}/$NAV" "$EN:$ALLI/pw/"
  ssh "$EN" "cat > $ALLI/filma.sh; chmod -R a+rX $ALLI" <<FIN
#!/bin/sh
export DISPLAY=\${DISPLAY:-:0} PATH=$ALLI/bin:\$PATH PLAYWRIGHT_BROWSERS_PATH=$ALLI/pw PANTALLA='${PANTALLA:-:0.0+0,0}' TARJETA='${TARJETA:-/dev/dri/renderD128}'
[ -n "\$XAUTHORITY" ] || XAUTHORITY=\$(ls /run/user/\$(id -u)/xauth_* \$HOME/.Xauthority 2>/dev/null | head -1); export XAUTHORITY
cd $ALLI && rm -f toma/bruto.*
timeout 300 node design/felicitacion/filmar.mjs toma $ALLI/toma $HASTA --rotulos $ROTULOS --version $VERSION; r=\$?
chmod a+r toma/*; exit \$r
FIN
  echo "· filmo"
  if [ -n "$USUARIO" ]; then ssh "$EN" "sudo systemd-run --user --machine=$USUARIO@ --wait --pipe --quiet sh $ALLI/filma.sh"; else ssh "$EN" "sh $ALLI/filma.sh"; fi | cut -c1-600
  echo "· traigo"
  rsync -a "$EN:$ALLI/toma/bruto.*" "$CARPETA/"
fi
echo "· ajusto"
"${PYTHON:-python3}" "$AQUI/ajustar.py" "$CARPETA"
[ -n "${BRUTO:-}" ] || rm -f "$CARPETA"/bruto.mkv "$CARPETA"/bruto.f32 "$CARPETA"/bruto.json
ls -lh "$CARPETA"
