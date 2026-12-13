// Mide el parpadeo del panel al primer toque de un pin en la tablet real.
//
// Graba la pantalla (adb screenrecord) mientras toca un pin libre (adb input
// tap) y cuenta los fotogramas en que la pantalla se oscurece de golpe. Antes
// del toque puede aplicar una variante por el depurador remoto de Chrome, para
// quitar una a una las cosas que distinguen el primer toque del segundo.
//
// Requisitos: la tablet en adb, el Chrome con la web abierta y la PiP del
// panel 5 ampliada, y el depurador remoto en el puerto 9333:
//   adb -s <tablet> forward tcp:9333 localabstract:chrome_devtools_remote
//
// Uso: node design/tablet/medir_parpadeo.mjs <variante> x,y [x,y ...]
//   variantes: normal | sin-animacion | sin-tooltip | sin-prevent | sin-escala
//              | sin-sombra | sin-todo | separadas | destello | destello-sin-escala
//              | arreglo | destello-arreglo (el CSS de los pines de src/, inyectado)
// Con destello*, en vez de x,y se da fila,columna del pin (no se toca la pantalla).
// Las coordenadas son de la pantalla física de la tablet (px).
import { chromium } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TABLET = process.env.TABLET || '100.72.65.103:5555';
const adb = (...a) => execFileSync('adb', ['-s', TABLET, ...a], { encoding: 'utf8' });
const espera = (ms) => new Promise(r => setTimeout(r, ms));

const [variante = 'normal', ...toques] = process.argv.slice(2);

const VARIANTES = {
  normal: '',
  'sin-animacion': '.matrix.matrix-large .pin-btn.is-tooltip-target{animation:none!important}',
  'sin-escala': '@keyframes pin-tooltip-pulse{0%,100%{box-shadow:0 0 0 0 rgba(255,182,59,.5)}50%{box-shadow:0 0 8px 3px rgba(255,182,59,.5)}}',
  'sin-sombra': '@keyframes pin-tooltip-pulse{0%,100%{scale:1}50%{scale:1.3}}',
  'sin-tooltip': '.matrix-tooltip{display:none!important}',
  // La escala y la sombra en dos animaciones separadas, en vez de una con las dos.
  separadas: '.matrix.matrix-large .pin-btn.is-tooltip-target{animation:pp-escala .8s ease-in-out infinite,pp-sombra .8s ease-in-out infinite!important}@keyframes pp-escala{0%,100%{scale:1}50%{scale:1.3}}@keyframes pp-sombra{0%,100%{box-shadow:0 0 0 0 rgba(255,182,59,.5)}50%{box-shadow:0 0 8px 3px rgba(255,182,59,.5)}}',
  destello: '',
  'destello-sin-sombra': '@keyframes pin-glow-flash{0%{scale:1.2}100%{scale:1}}',
  'destello-sin-escala': '@keyframes pin-glow-flash{0%{box-shadow:0 0 12px 6px rgba(255,182,59,.9)}100%{box-shadow:0 0 0 0 rgba(255,182,59,0)}}',
  'sin-todo': '.matrix.matrix-large .pin-btn.is-tooltip-target{animation:none!important}.matrix-tooltip{display:none!important}'
};

// arreglo / destello-arreglo: las reglas de los pines tal como están ahora en src/assets/css/main.css.
const css = readFileSync(new URL('../../src/assets/css/main.css', import.meta.url), 'utf8');
VARIANTES.arreglo = VARIANTES['destello-arreglo'] =
  css.slice(css.indexOf('/* Pin pulse effect'), css.indexOf('/* ── Glow desactivado (pines)'));

const navegador = await chromium.connectOverCDP('http://127.0.0.1:9333');
const pagina = navegador.contexts().flatMap(c => c.pages()).find(p => /SynthiGME/.test(p.url()));
if (!pagina) throw new Error('No encuentro la pestaña de SynthiGME en la tablet');

await pagina.evaluate(({ css, sinPrevent }) => {
  let st = document.getElementById('__variante');
  if (!st) { st = document.createElement('style'); st.id = '__variante'; document.head.appendChild(st); }
  st.textContent = css;
  // sin-prevent: el preventDefault del touchend del tooltip no hace nada.
  if (!window.__pdOriginal) window.__pdOriginal = Event.prototype.preventDefault;
  const original = window.__pdOriginal;
  Event.prototype.preventDefault = sinPrevent
    ? function () { if (this.type === 'touchend') return; return original.call(this); }
    : original;
}, { css: VARIANTES[variante] ?? '', sinPrevent: variante === 'sin-prevent' || variante === 'sin-todo' });

const dir = mkdtempSync(join(tmpdir(), 'parpadeo-'));
let oscuros = 0;
for (const t of toques) {
  const [x, y] = t.split(',');
  adb('shell', 'rm', '-f', '/sdcard/parpadeo.mp4');
  const rec = spawn('adb', ['-s', TABLET, 'shell', 'screenrecord', '--time-limit', '3', '--size', '740x462', '/sdcard/parpadeo.mp4']);
  await espera(1000);
  if (variante.startsWith('destello')) {
    // En vez de tocar, el destello de conexión (glowManager.flashPinGlow) en el pin (fila x, columna y).
    await pagina.evaluate(([r, c]) => {
      const pin = window._synthApp.largeMatrixAudio.getPinElement(r, c);
      pin.classList.remove('glow-flash-pin'); void pin.offsetWidth; pin.classList.add('glow-flash-pin');
      setTimeout(() => pin.classList.remove('glow-flash-pin'), 600);
    }, [Number(x), Number(y)]);
  } else {
    adb('shell', 'input', 'tap', x, y);
  }
  await new Promise(r => rec.on('exit', r));
  await espera(500);
  const mp4 = join(dir, 'p.mp4');
  adb('pull', '/sdcard/parpadeo.mp4', mp4);
  const fr = join(dir, 'f');
  rmSync(fr, { recursive: true, force: true });
  execFileSync('mkdir', ['-p', fr]);
  execFileSync('ffmpeg', ['-v', 'error', '-i', mp4, '-vf', 'scale=185:115,format=gray', '-vsync', '0', '-frame_pts', '1', join(fr, '%05d.pgm')], { stdio: 'ignore' });
  // Brillo medio de cada fotograma; oscuro = cae a menos de la mitad del primero.
  const nombres = readdirSync(fr).sort();
  const medias = nombres.map(f => {
    const buf = execFileSync('cat', [join(fr, f)]);
    const datos = buf.subarray(buf.length - 185 * 115);
    let s = 0; for (const v of datos) s += v;
    return s / datos.length;
  });
  const ref = medias[0];
  // Cuándo: el nombre del fotograma es su pts (unos 1/60 s); el toque, hacia el segundo 1.
  const cuando = nombres.filter((f, i) => medias[i] < ref / 2).map(f => (parseInt(f, 10) / 60).toFixed(2) + ' s');
  const n = cuando.length;
  if (n) oscuros++;
  console.log(`${variante} toque ${t}: ${medias.length} fotogramas, ${n} oscuros${n ? ' en ' + cuando.join(', ') : ''} (brillo ${ref.toFixed(0)} → mín ${Math.min(...medias).toFixed(0)})`);
  await espera(5600); // que el tooltip se oculte solo (autoHideDelay 5 s)
}
console.log(`${variante}: ${oscuros} de ${toques.length} toques con parpadeo`);
rmSync(dir, { recursive: true, force: true });
await navegador.close().catch(() => {});
