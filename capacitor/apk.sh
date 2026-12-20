#!/usr/bin/env bash
# Compila la web y la envuelve en un APK de prueba: apk/synthigme-<versión>.apk
# Hace falta el SDK de Android (ANDROID_HOME o ~/Android/Sdk) y Java 21. Se firma con
# la clave de depuración de la máquina (~/.android/debug.keystore), que no va al repo:
# un APK hecho en otra no se instala encima.
set -euo pipefail
cd "$(dirname "$0")"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
[ -d "$ANDROID_HOME/platforms" ] || { echo "✗ Falta el SDK de Android en $ANDROID_HOME" >&2; exit 1; }
[ -d node_modules ] || npm ci
VERSION="$(node -p "require('../package.json').version")-$(TZ=Europe/Madrid date +%Y%m%d.%H%M)"
VERSION_CODE="$(( $(date +%s) / 60 ))"
export VERSION VERSION_CODE

npm --prefix .. run --silent build:i18n
node ../scripts/build.mjs --outdir=capacitor/www
rm -rf www/pruebas android
npx cap add android
node preparar_android.mjs
(cd android && ./gradlew assembleDebug --no-daemon -q)
mkdir -p apk
cp android/app/build/outputs/apk/debug/app-debug.apk "apk/synthigme-$VERSION.apk"
ls -lh "apk/synthigme-$VERSION.apk"
