// La pantalla de carga en la aplicación de escritorio, y si con un pin de un oscilador a una salida llega señal.
//   node scripts/build.mjs --outdir=dist-app && cp -r src/assets/js dist-app/assets/fuente   (los mandos, por su nombre: lo compilado no los deja ver)
//   xvfb-run -a node design/primera-visita/carga_escritorio.mjs <salida>       (con WEB=1, lo mismo en Chromium, para comparar)
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { servir } from './servidor.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';
const { _electron, chromium } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const salida = process.argv[2]; mkdirSync(salida, { recursive: true });
const datos = mkdtempSync(path.join(tmpdir(), 'synthi-'));
const s = process.env.WEB ? await servir(process.env.CARPETA || 'dist-app') : null;
const app = s ? await chromium.launchPersistentContext(datos, { args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] }) : await _electron.launch({ args: ['.', '--no-sandbox', '--enable-unsafe-swiftshader', '--mute-audio', `--user-data-dir=${datos}`] });
const errores = []; const obreros = [];
try {
  const p = s ? app.pages()[0] : await app.firstWindow(); if (s) await p.goto(s.url);
  p.on('console', m => { if (m.type() === 'error') errores.push(m.text()); }); p.on('pageerror', e => errores.push(`página: ${e.message}`));
  p.on('worker', w => obreros.push(w.url())); const vistos = new Set();
  for (let i = 0; !(await p.evaluate(() => window.synthEscenaLista)); i++) {
    if (i > 600) throw new Error('la escena no llega');
    const n = await p.evaluate(() => document.querySelectorAll('.splash [data-pieza^=panel].lista').length);
    if (!vistos.has(n)) { vistos.add(n); await p.screenshot({ path: `${salida}/${String(n).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 80 }).catch(() => {}); }
    await p.waitForTimeout(50);
  }
  console.log('worker de la carga:', p.workers().length || obreros.length ? 'sí' : 'no'); console.log('escena:', await p.evaluate(() => `${window.synthEscenaLista} a los ${Math.round(performance.now())} ms`), '· paneles vistos encendidos:', [...vistos].join(', '));
  // Encendido y sin sesión que restaurar
  await p.addInitScript(() => { localStorage.clear(); localStorage.setItem('synthigme-encender-al-abrir', 'true'); });
  await p.reload(); await p.waitForFunction(() => window.synthEscenaLista, null, { timeout: 60000 });
  const celda = celdaDe(['audio', 'osc/1/sineSaw', 'salida/1']);
  const medir = (poner) => p.evaluate(async ({ poner, c }) => {
    const a = window._synthApp; await a.ensureAudio(); await a.engine.audioCtx.resume(); await a.engine.ensureWorkletReady();
    if (poner !== null) {
      const m = (await import('./assets/fuente/sala/mandos.js').catch(() => import('./assets/js/sala/mandos.js'))).mandosDe(a);
      for (const [k, v] of Object.entries({ 'salida/1/power': true, 'osc/1/frequency': 5, 'osc/1/sineLevel': 1, 'salida/1/level': 8 })) m.get(k).poner(v);
      await a.largeMatrixAudio.ponerPin(c.r, c.c, poner ? 'GREY' : null);
    }
    const oido = window.__oido ??= (() => { const x = a.engine.audioCtx.createAnalyser(); x.fftSize = 16384; (a.engine.merger ?? a.engine.masterOut ?? a.engine.outputBuses[0].panLeft).connect(x); return x; })();
    await new Promise(r => setTimeout(r, 1500)); const d = new Float32Array(oido.fftSize); oido.getFloatTimeDomainData(d);
    return `${a.engine.audioCtx.state}, pico ${Math.max(...d.map(Math.abs)).toFixed(4)}`;
  }, { poner, c: celda });
  console.log('sin pin:', await medir(null)); console.log('con el pin:', await medir(true)); console.log('quitado:', await medir(false)); console.log('puesto otra vez:', await medir(true));
} finally { console.log('errores en la consola:', errores.length, errores.slice(0, 5).map(e => e.slice(0, 160)).join(' | ')); await Promise.race([app.close(), new Promise(r => setTimeout(r, 5000))]); app.process?.().kill('SIGKILL'); rmSync(datos, { recursive: true, force: true }); }
process.exit(0);
