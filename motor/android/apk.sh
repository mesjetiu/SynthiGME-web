#!/usr/bin/env bash
# La prueba N22a (LEEME.md), con el NDK: en <carpeta>, para arm64-v8a y x86_64, libmotor.so y el lector de tests/motor (para comparar a fichero), y
# synthigme-motor.apk: la aplicación de capacitor/ con otro identificador, la web de docs/ sin su motor, y el de C++ tocando `organo` por AAudio.
#   motor/android/apk.sh <carpeta> [solo-bibliotecas]
set -euo pipefail
aqui=$(cd "$(dirname "$0")" && pwd); raiz=$(cd "$aqui/../.." && pwd); fuera=$(realpath -m "${1:?en qué carpeta}")
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
ndk=$(ls -d "$ANDROID_HOME"/ndk/* 2>/dev/null | sort -V | tail -1); bin=$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin
[ -x "$bin/clang++" ] || { echo "✗ Falta el NDK en $ANDROID_HOME/ndk" >&2; exit 1; }
# Lo mismo que motor/compilar.sh: sin juntar cuentas
comunes=(-std=c++17 -O2 -Wall -Wextra -ffp-contract=off -fno-exceptions -fno-rtti -static-libstdc++)
for abi in arm64-v8a x86_64; do
  [ $abi = x86_64 ] && cc=$bin/x86_64-linux-android30-clang++ || cc=$bin/aarch64-linux-android30-clang++
  mkdir -p "$fuera/$abi"
  "$cc" "${comunes[@]}" -shared -fPIC "$aqui/jni.cpp" -laaudio -llog -o "$fuera/$abi/libmotor.so"
  "$cc" "${comunes[@]}" -DSIN_VIGILAR -fPIE -pie "$raiz/tests/motor/lector.prueba.cpp" -o "$fuera/$abi/lector"
  "$cc" "${comunes[@]}" -fPIE -pie "$raiz/tests/motor/piezas.prueba.cpp" -o "$fuera/$abi/piezas"
done
[ "${2:-}" = solo-bibliotecas ] && exit 0

# La aplicación: la de capacitor/, en una copia, y lo nuestro encima
obra=$fuera/obra; rm -rf "$obra"; mkdir -p "$obra"
(cd "$raiz/capacitor" && cp -r capacitor.config.json package.json package-lock.json preparar_android.mjs nativo "$obra/")
cd "$obra"; ln -sfn "$raiz/src" "$fuera/src"   # preparar_android.mjs coge el icono de ../src
npm ci --no-audit --no-fund -q
rm -rf www android; cp -r "$raiz/docs" www; rm -rf www/pruebas www/sw.js
sed -i 's/\(<meta name="viewport" content="[^"]*\)"/\1, viewport-fit=cover"/' www/index.html
# La web, sin su motor: el contexto de mentira de motor/contexto.js en el sitio del AudioContext, sin nadie que lo oiga, antes que nada de la página
{ echo '<script>'; sed 's/^export function CONTEXTO/function CONTEXTO/' "$raiz/motor/contexto.js"; echo 'CONTEXTO({ mandar() {}, hora: () => performance.now() / 1000 }).poner(window);'; echo '</script>'; } > contexto.html
grep -q '^function CONTEXTO' contexto.html || { echo "✗ contexto.js ha cambiado" >&2; exit 1; }
node -e "const fs=require('fs');const h=fs.readFileSync('www/index.html','utf8'),i=h.indexOf('<head>')+6;if(i<6)throw new Error('sin <head>');fs.writeFileSync('www/index.html',h.slice(0,i)+fs.readFileSync('contexto.html','utf8')+h.slice(i))"
# El 1 es el que trae la plantilla: preparar_android.mjs lo tomaría por no encontrado
export VERSION=prueba-n22a VERSION_CODE=2
npx cap add android
node preparar_android.mjs
app=android/app; principal=$app/src/main
cambiar() { grep -q "$2" "$1" || { echo "✗ $1: no encuentro $2" >&2; exit 1; }; sed -i "s|$2|$3|" "$1"; }
cambiar $app/build.gradle 'applicationId "com.synthigme.prueba"' 'applicationId "com.synthigme.motor"'
cambiar $principal/res/values/strings.xml '<string name="app_name">SynthiGME</string>' '<string name="app_name">Motor C++</string>'
cambiar $principal/AndroidManifest.xml '</application>' '<receiver android:name=".MotorOrden" android:exported="true" />\n    </application>'
# Que la pantalla no se apague en los cinco minutos quieto
cambiar $principal/java/com/synthigme/prueba/MainActivity.java 'super.onCreate(savedInstanceState);' 'super.onCreate(savedInstanceState); getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);'
# Sin pedir permisos: el diálogo quita a la aplicación del primer plano, y Android le da menos procesador
for p in POST_NOTIFICATIONS RECORD_AUDIO; do cambiar $principal/AndroidManifest.xml "<uses-permission android:name=\"android.permission.$p\" />" ''; done
cambiar $principal/java/com/synthigme/prueba/MainActivity.java 'requestPermissions(new String\[\] { Manifest.permission.POST_NOTIFICATIONS }, 71);' ';'
cp "$aqui/MotorOrden.java" $principal/java/com/synthigme/prueba/
mkdir -p $principal/assets; cp "$raiz/motor/apunta/grabaciones/organo.txt.gz" $principal/assets/organo.grabacion   # con .gz, Android lo descomprime y le quita el nombre
for abi in arm64-v8a x86_64; do mkdir -p $principal/jniLibs/$abi; cp "$fuera/$abi/libmotor.so" $principal/jniLibs/$abi/; done
(cd android && ./gradlew assembleDebug --no-daemon -q)
cp $app/build/outputs/apk/debug/app-debug.apk "$fuera/synthigme-motor.apk"
ls -lh "$fuera/synthigme-motor.apk"
