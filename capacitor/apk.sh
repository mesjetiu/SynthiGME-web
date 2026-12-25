#!/usr/bin/env bash
# Envuelve la web en un APK de prueba: apk/synthigme-<versión>.apk
# La web es docs/, la misma que se publica, y la versión, la suya. Para probar algo sin publicar:
#   npm run build:i18n && node scripts/build.mjs --outdir=dist-app && WEB=../dist-app capacitor/apk.sh
# Hace falta el SDK de Android (ANDROID_HOME o ~/Android/Sdk) y Java 21. Se firma con
# la clave de depuración de la máquina (~/.android/debug.keystore), que no va al repo:
# un APK hecho en otra no se instala encima.
set -euo pipefail
cd "$(dirname "$0")"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
[ -d "$ANDROID_HOME/platforms" ] || { echo "✗ Falta el SDK de Android en $ANDROID_HOME" >&2; exit 1; }
[ -d node_modules ] || npm ci
WEB="${WEB:-../docs}"
VERSION="$(sed -n "s/^const CACHE_VERSION = '\(.*\)';/\1/p" "$WEB/sw.js")"
[ -n "$VERSION" ] || { echo "✗ No encuentro la versión en $WEB/sw.js" >&2; exit 1; }
VERSION_CODE="$(( $(date +%s) / 60 ))"
export VERSION VERSION_CODE

rm -rf www android
cp -r "$WEB" www
# Ni las páginas de pruebas ni el service worker: los ficheros ya vienen dentro
rm -rf www/pruebas www/sw.js
# Que la página pinte también junto a la cámara: sin esto, Capacitor la aparta y queda una franja vacía. Solo aquí: en
# la web cambiaría lo que se ve en un iPhone
sed -i 's/\(<meta name="viewport" content="[^"]*\)"/\1, viewport-fit=cover"/' www/index.html
grep -q 'viewport-fit=cover' www/index.html || { echo "✗ No encuentro el viewport en $WEB/index.html" >&2; exit 1; }
npx cap add android
node preparar_android.mjs
(cd android && ./gradlew assembleDebug --no-daemon -q)
mkdir -p apk
cp android/app/build/outputs/apk/debug/app-debug.apk "apk/synthigme-$VERSION.apk"
ls -lh "apk/synthigme-$VERSION.apk"
