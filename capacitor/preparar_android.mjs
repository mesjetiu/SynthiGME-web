/**
 * Pone lo nuestro en el proyecto android/ que acaba de generar Capacitor: las dos
 * clases, el manifiesto, el icono y la versión. android/ no se edita a mano: se
 * rehace entero en cada compilación (apk.sh). Si la plantilla de Capacitor cambia
 * y algo no encaja, falla aquí y no en el móvil.
 */
import fs from 'node:fs';

const app = 'android/app';
const principal = `${app}/src/main`;
const cambiar = (fichero, pares) => {
  let s = fs.readFileSync(fichero, 'utf8');
  for (const [de, a] of pares) {
    const n = typeof de === 'string' ? s.replace(de, () => a) : s.replace(de, a);
    if (n === s) throw new Error(`${fichero}: no encuentro ${de}`);
    s = n;
  }
  fs.writeFileSync(fichero, s);
};

const java = `${principal}/java/com/synthigme/prueba`;
for (const f of ['MainActivity.java', 'FondoService.java', 'SynthiPlugin.java']) fs.copyFileSync(`nativo/${f}`, `${java}/${f}`);
fs.copyFileSync('nativo/ic_fondo.xml', `${principal}/res/drawable/ic_fondo.xml`);

const permisos = ['POST_NOTIFICATIONS', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  // Las entradas externas del Synthi usan el micrófono; se pide al usarlas
  'RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS'];
cambiar(`${principal}/AndroidManifest.xml`, [
  ['android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"'],
  ['</application>', `    <service android:name=".FondoService" android:exported="false" android:stopWithTask="true"
            android:foregroundServiceType="mediaPlayback" />\n    </application>`],
  ['</manifest>', `${permisos.map(p => `    <uses-permission android:name="android.permission.${p}" />\n`).join('')}</manifest>`]
]);

cambiar(`${app}/build.gradle`, [
  [/versionCode \d+/, `versionCode ${process.env.VERSION_CODE}`],
  [/versionName "[^"]*"/, `versionName "${process.env.VERSION}"`]
]);

// La pantalla de arranque del sistema: el icono sobre el negro de la página, y no el dibujo de Capacitor
cambiar(`${principal}/res/values/styles.xml`, [
  ['<item name="android:background">@drawable/splash</item>', `<item name="windowSplashScreenBackground">#000000</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/ic_arranque</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>`]
]);
// El sistema lo estira a 288 dp y recorta el círculo de dentro: con este margen queda de 96, como en la página
fs.writeFileSync(`${principal}/res/drawable/ic_arranque.xml`, `<?xml version="1.0" encoding="utf-8"?>
<inset xmlns:android="http://schemas.android.com/apk/res/android" android:drawable="@mipmap/ic_launcher_foreground" android:inset="33.33%" />
`);
for (const d of fs.readdirSync(`${principal}/res`)) fs.rmSync(`${principal}/res/${d}/splash.png`, { force: true });

// El icono de la PWA, en vez del de Capacitor
fs.rmSync(`${principal}/res/mipmap-anydpi-v26`, { recursive: true, force: true });
for (const d of fs.readdirSync(`${principal}/res`).filter(d => d.startsWith('mipmap-'))) {
  for (const f of fs.readdirSync(`${principal}/res/${d}`)) fs.rmSync(`${principal}/res/${d}/${f}`);
}
fs.mkdirSync(`${principal}/res/mipmap-xxxhdpi`, { recursive: true });
for (const n of ['ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground']) {
  fs.copyFileSync('../src/assets/pwa/icons/app-icon-192.png', `${principal}/res/mipmap-xxxhdpi/${n}.png`);
}
