#!/usr/bin/env node
// La aplicación de escritorio de verdad con el motor nuevo (SYNTHIGME_MOTOR=1), sin tarjeta. Antes: node scripts/build.mjs --outdir=dist-app
//   xvfb-run -a node motor/ventana.probar.mjs <organo|dos-voces> <carpeta>    toca los gestos de apunta/grabar.mjs, y compara lo que ha sonado con lo
//        apuntado tocado por el lector, y con la grabación de la web; y estropea lo apuntado, que se ha de ver
//   … tecla <carpeta> [cuántas]           de la tecla al bloque en que entra su nota, con un JACK de mentira que pide a compás, de 256 en 256
//   … seguido <carpeta> <segundos>        tocando sin parar: los bloques tarde, y la memoria del programa y de la ventana
//   … callar <carpeta>                    silenciar, la llave, quitar el motor en Ajustes, otros contextos, y el programa muerto
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright';
import { cotejar, tandas } from '../nativo/vivo.mjs';
import { GUIONES, TOCAR } from './apunta/grabar.mjs';
import { grabacion } from './apunta/grabacion.js';

const [, , que, donde, ...mas] = process.argv, raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!donde || !(GUIONES[que] || ['tecla', 'seguido', 'callar'].includes(que))) { console.error('node motor/ventana.probar.mjs <organo|dos-voces|tecla|seguido|callar> <carpeta>'); process.exit(2); }
const carpeta = path.resolve(donde), en = (f) => path.join(carpeta, f), dormir = (ms) => new Promise(r => setTimeout(r, ms)); mkdirSync(carpeta, { recursive: true });
const haz = (...a) => { const r = spawnSync(a[0], a.slice(1), { cwd: raiz, encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };
if (!existsSync(en('synthigme-sonido'))) haz('bash', 'nativo/compilar.sh', 'linux', carpeta);
if (!existsSync(en('lector'))) haz('bash', 'motor/compilar.sh', 'lector', carpeta);
const kb = (pid) => +/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))[1];
const parte = (l, p) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))];

/** Abre la aplicación, encendida, y la deja lista. `compas`, por el JACK de mentira; si no, por la salida nula. */
async function abrir({ compas = false, opciones = '', env = {} } = {}) {
  const datos = mkdtempSync(path.join(tmpdir(), 'synthi-ventana-')); let programa = en('synthigme-sonido');
  if (compas) {
    mkdirSync(en('jack'), { recursive: true }); haz('g++', '-std=c++17', '-shared', '-fPIC', '-pthread', 'tests/nativo/jackDeMentira.cpp', '-o', en('jack/libjack.so.0'));
    writeFileSync(en('acompasado.sh'), `#!/bin/sh\nLD_LIBRARY_PATH='${en('jack')}' JACK_BLOQUE=256 exec '${programa}' "$@"\n`); chmodSync(programa = en('acompasado.sh'), 0o755);
  }
  const app = await _electron.launch({ cwd: raiz, args: ['.', '--no-sandbox', `--user-data-dir=${datos}`, '--enable-unsafe-swiftshader', '--mute-audio'],
    env: { ...process.env, SYNTHIGME_MOTOR: '1', SYNTHIGME_SONIDO: programa, SYNTHIGME_SONIDO_OPCIONES: `--salida ${compas ? 'jack' : 'nada'} --bloque 256 ${opciones}`, ...env } });
  let dicho = ''; for (const s of ['stdout', 'stderr']) app.process()[s].on('data', (d) => { dicho += d; });
  const page = await app.firstWindow(), consola = []; page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) consola.push(m.text()); }); page.on('pageerror', (e) => consola.push(String(e.stack)));
  // La aplicación lleva la web en un solo fichero: los módulos que piden los gestos, de src/
  await page.route('**/assets/js/**', (r) => { const f = path.join(raiz, 'src', new URL(r.request().url()).pathname); return existsSync(path.join(raiz, 'dist-app', new URL(r.request().url()).pathname)) || !existsSync(f) ? r.continue() : r.fulfill({ path: f, contentType: 'text/javascript' }); });
  const lista = () => page.waitForFunction(() => window._synthApp?.sesiones && !document.querySelector('#splash:not(.hidden)'), null, { timeout: 90000 });
  await lista();
  await page.evaluate(() => { for (const [k, v] of [['encender-al-abrir', 'true'], ['efectos-forzados', 'performance'], ['ask-before-restore', 'false']]) localStorage.setItem(`synthigme-${k}`, v); });
  consola.length = 0; await page.reload(); await lista(); await page.evaluate(() => window._synthApp.engine.ensureWorkletReady()); await dormir(4000);   // la segunda página, con su programa nuevo
  const pid = () => +spawnSync('pgrep', ['-n', '-f', `^${en('synthigme-sonido')} --grafo`], { encoding: 'utf8' }).stdout;
  const cerrar = async () => {
    await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); dialog.showMessageBoxSync = () => 0; }).catch(() => {});
    // Mientras el inspector siga unido, el proceso no acaba de irse: basta con que haya soltado el programa por las buenas
    const suyo = pid(); await app.evaluate(({ app }) => { app.quit(); }).catch(() => {});
    for (let i = 0; suyo && existsSync(`/proc/${suyo}`); i++) { if (i > 100) throw new Error('al cerrar la aplicación, el programa sigue'); await dormir(100); }
    app.process().kill('SIGKILL'); await dormir(500); rmSync(datos, { recursive: true, force: true, maxRetries: 5 });
  };
  return { app, page, consola, cerrar, pid, dicho: () => dicho, cuentas: () => page.evaluate(() => window.__motor.cuentas()) };
}

/** Lo que TOCAR espera de apunta/llevar.js, con el reloj de verdad. */
function AL_AIRE() {
  const ctx = window._synthApp.engine.audioCtx, ahora = () => Math.round(ctx.currentTime * ctx.sampleRate / 128), espera = (ms) => new Promise(r => setTimeout(r, ms)); let de = ahora();
  window.__lleva = { ctx, errores: [], get b() { return ahora() - de; }, get de() { return de; }, canal: () => '', calma: espera,
    async paso({ sonido = true } = {}) { if (!sonido) { await espera(20); de = ahora(); return; } const b = ahora() + 8; while (ahora() < b) await espera(4); }, parar() {} };
}

/** Nivel (dB) y brillo (la frecuencia media, en Hz) de cada medio segundo: para dos veces que no empiezan en la misma muestra */
function retrato(x, de, cuantos, tramo = 24000) {
  const r = [];
  for (let k = 0; k < cuantos; k++) {
    const y = x.subarray(de + k * tramo, de + (k + 1) * tramo); let e = 0, d = 0;
    for (let i = 1; i < y.length; i++) { e += y[i] * y[i]; d += (y[i] - y[i - 1]) ** 2; }
    r.push({ dB: 10 * Math.log10(e / tramo + 1e-12), hz: e > 1e-9 ? Math.asin(Math.min(1, Math.sqrt(d / e) / 2)) * 48000 / Math.PI : 0 });
  }
  return r;
}

async function sonido() {
  const { segundos, gestos } = GUIONES[que], bloques = segundos * 375, a = await abrir({ opciones: `--apunta ${en('apuntado.txt')} --guarda ${en('sonado.f32')}` });
  let r, faltan;
  try {
    await a.page.evaluate(AL_AIRE);
    r = await a.page.evaluate(TOCAR, { gestos, bloques, cada: 8 });
    r.de = await a.page.evaluate(() => window.__lleva.de); faltan = await a.page.evaluate(() => window.__motor.faltan); r.cuentas = await a.cuentas();
  } finally { await a.cerrar(); }
  console.log(r.hechos.join('\n')); console.log(JSON.stringify({ faltan, consola: a.consola, cuentas: r.cuentas, empieza: r.de }));
  const c = cotejar(en('lector'), carpeta), mal = cotejar(en('lector'), carpeta, 'quitar').dif, dice = (d) => `${d.dB.toFixed(1)} dB, ${d.distintas} muestras distintas, pico ${d.pico.toFixed(4)}`;
  console.log(`lo que ha sonado (${c.segundos.toFixed(1)} s, ${c.entro.length} tandas), contra lo apuntado: ${dice(c.dif)}\n  quitándole una orden a lo apuntado: ${dice(mal)}`);

  // La grabación de la web, que tocada por el lector es lo que da Chromium. No caen en la misma muestra: las órdenes, y cómo suena cada medio segundo
  writeFileSync(en('web.txt'), grabacion(que)); haz(en('lector'), en('web.txt'), en('web.f32'));
  const w = readFileSync(en('web.f32')), web = new Float32Array(w.buffer.slice(w.byteOffset, w.byteOffset + w.length)), notas = (l) => l.filter(t => /^m \d+ type="noteOn"/m.test(t.texto)).map(t => t.bloque);
  const suyas = notas(tandas(grabacion(que))), mias = notas(c.entro).filter(b => b >= r.de), corre = parte(mias.slice(0, suyas.length).map((b, i) => b - suyas[i]), .5);
  console.log(`notas: ${mias.length}, y ${suyas.length} en la web; separadas entre sí, contra la web, ${Math.max(...mias.map((b, i) => Math.abs(b - suyas[i] - corre))) * 128 / 48} ms como mucho`);
  const orden = (l) => l.flatMap(t => t.texto.split('\n').slice(1).filter(Boolean)).filter(x => !/^x /.test(x)).map(x => x.split(' ')[0]).reduce((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {});
  console.log(`órdenes, por clase: ${JSON.stringify(orden(c.entro))}\n        en la web: ${JSON.stringify(orden(tandas(grabacion(que))))}`);
  // Los gestos no caen a la misma distancia unos de otros (el reloj es el de verdad, y la página se atasca): cada nota se mira desde que entra
  const canal = web.subarray(0, web.length / 2), cada = suyas.map((b, i) => [retrato(c.canales[0], mias[i] * 128 + 2400, 1, 14400)[0], retrato(canal, b * 128 + 2400, 1, 14400)[0]]);
  cada.forEach(([x, y], i) => console.log(`nota ${i + 1}, de los 50 a los 350 ms: ${x.dB.toFixed(1)} dB y ${x.hz.toFixed(0)} Hz; la web, ${y.dB.toFixed(1)} y ${y.hz.toFixed(0)}`));
  const suenan = cada.filter(([, y]) => y.dB > -60);
  if (c.dif.distintas || !mal.distintas || !suenan.length || a.consola.some(x => !/Sin hacer todavía|MIDIAccess/.test(x))) { console.error('NO PASA'); process.exitCode = 1; }
}

async function tecla() {
  const cuantas = +(mas[0] ?? 300), a = await abrir({ compas: true, opciones: `--apunta ${en('tecla.txt')}` });
  let r, cuentas;
  try {
    await a.page.evaluate(() => { document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id: 'organo' } })); }); await dormir(4000);
    // Cuándo pasa cada hora por el proceso principal: para saber en qué tramo se retrasa
    await a.app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0].webContents, send = w.send.bind(w), l = globalThis.__pasan = []; w.send = (c, d) => { if (c === 'motor:dice') for (const x of d) if (x.hora !== undefined) l.push([performance.timeOrigin + performance.now(), x.hora]); return send(c, d); }; });
    r = await a.page.evaluate(async (cuantas) => {
      const horas = [], pedidas = [], espera = (ms) => new Promise(s => setTimeout(s, ms)), toca = (note, velocity) => document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: 'keyboard-upper', type: velocity ? 'noteon' : 'noteoff', note, velocity } }));
      window.motorAPI.alDecir((l) => { const t = performance.now(); for (const d of l) if (d.hora !== undefined) horas.push([t, d.hora]); });
      await espera(500);
      for (let i = 0; i < cuantas; i++) {
        const n = 48 + i % 25, a = performance.now() + 150 + Math.random() * 20;
        while (performance.now() < a) await espera(0);
        const t = performance.now(); toca(n, 100); pedidas.push([t, performance.now(), a]); await espera(60 + Math.random() * 20); toca(n, 0);
      }
      await espera(300); return { horas, pedidas, origen: performance.timeOrigin };
    }, cuantas); r.pasan = await a.app.evaluate(() => globalThis.__pasan); cuentas = await a.cuentas();
  } finally { await a.cerrar(); }
  // El de mentira pide a compás desde que nace: su primera petición, por la hora que antes ha llegado. Lo que tarda en llegar cuenta en contra
  const T = 256 / 48, nace = Math.min(...r.horas.map(([t, h]) => t - (h / 2 - 1) * T)), notas = tandas(readFileSync(en('tecla.txt'), 'utf8')).filter(t => /^m \d+ type="noteOn"/m.test(t.texto)).map(t => t.bloque);
  if (notas.length !== r.pedidas.length) throw new Error(`${r.pedidas.length} teclas y ${notas.length} notas`);
  const ms = r.pedidas.map(([t], i) => nace + Math.floor(notas[i] / 2) * T - t), pagina = r.pedidas.map(([x, y]) => y - x), vieja = r.horas.map(([t, h]) => t - nace - (h / 2 - 1) * T);
  const principal = r.pasan.map(([t, h]) => t - r.origen - nace - (h / 2 - 1) * T);
  const tres = (l) => `mediana ${parte(l, .5).toFixed(2)}, 99 % ${parte(l, .99).toFixed(2)}, peor ${Math.max(...l).toFixed(2)}`;
  console.log(`${ms.length} teclas, bloque de 256. Desde que la página la atiende hasta el bloque, en ms: ${tres(ms)}\n  con lo que ha esperado a que la página estuviera libre: ${tres(ms.map((x, i) => x + r.pedidas[i][0] - r.pedidas[i][2]))}\n  de eso, lo que trabaja la página: ${tres(pagina)}\nlo que tarda la hora en llegar al proceso principal: ${tres(principal)}; a la ventana: ${tres(vieja)}\n${JSON.stringify(cuentas)}\nconsola: ${a.consola.join(' | ')}`);
}

async function seguido() {
  const segundos = +(mas[0] ?? 300), a = await abrir({ compas: true });
  try {
    await a.page.evaluate(() => { document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id: 'organo' } })); }); await dormir(4000);
    await a.page.evaluate(() => { window.motorAPI.mandar('! cero\n'); let i = 0; const toca = (note, velocity) => document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: 'keyboard-upper', type: velocity ? 'noteon' : 'noteoff', note, velocity } }));
      window.__toca = setInterval(() => { const n = 40 + (i++ * 7) % 40; toca(n, 100); setTimeout(() => toca(n, 0), 400); }, 250); });
    const pagina = await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getOSProcessId());
    for (let s = 0; s <= segundos; s += 30) {
      const c = await a.cuentas(), carga = readFileSync('/proc/loadavg', 'utf8').split(' ')[0];
      console.log(`${s} s: programa ${kb(a.pid())} kB, ventana ${kb(pagina)} kB; ${c.piezas} piezas, ${c.memoria} del grafo; gasto ${c.gasto_mediana} ${c.gasto_999} ${c.gasto_peor}; tarde ${c.tarde} de ${c.bloques}; espera peor ${c.espera_peor_ms}; carga ${carga}`);
      if (s + 30 <= segundos) await dormir(30000);
    }
    console.log(`consola: ${a.consola.join(' | ')}`);
  } finally { await a.cerrar(); }
}

async function callar() {
  const a = await abrir({ opciones: `--guarda ${en('callar.f32')}` }), hitos = [];
  // Lo que suena en este momento, y desde aquí medio segundo
  const oye = async (como) => { const de = await a.page.evaluate(() => Math.round(window._synthApp.engine.audioCtx.currentTime * 375)); await dormir(700); hitos.push([como, de]); };
  try {
    await a.page.evaluate(() => { document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id: 'organo' } })); }); await dormir(4000);
    await a.page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: 'keyboard-upper', type: 'noteon', note: 60, velocity: 100 } }))); await dormir(800); await oye('sí: sonando');
    const E = (f) => a.page.evaluate(f);
    await E(() => window._synthApp.engine.setMute(true)); await dormir(800); await oye('no: silenciado'); await E(() => window._synthApp.engine.setMute(false)); await dormir(800); await oye('sí: otra vez');
    await E(() => window._synthApp.engine.suspendDSP()); await dormir(300); await oye('no: motor quitado en Ajustes'); await E(() => window._synthApp.engine.resumeDSP()); await dormir(500); await oye('sí: puesto');
    await E(() => document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: false } }))); await dormir(2500); await oye('no: la llave quitada'); console.log('estado con la llave quitada:', await E(() => window._synthApp.engine.audioCtx.state));
    await E(() => document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: true } }))); await dormir(3000); await oye('sí: la llave puesta');
    console.log('otros contextos:', await E(async () => {
      const nuestro = window._synthApp.engine.audioCtx, otro = new AudioContext(), g = otro.createGain(), k = new GainNode(otro, { gain: 0.5 }); k.connect(g).connect(otro.destination); otro.createDynamicsCompressor(); await otro.close();
      const { triggerEasterEgg } = await import('/assets/js/ui/easterEgg.js').catch(() => ({}));
      const banco = await import('/assets/js/utils/pruebaLatencia.js').then(m => m.abrirBanco('interactive', { conCarga: true })).then(async (b) => { const r = `colchón ${b.base.toFixed(1)} ms`; await b.cerrar(); return r; }, e => `prueba de latencia: ${e.message}`);
      return JSON.stringify({ distinto: !(otro instanceof AudioContext) && otro !== nuestro, suyo: g instanceof GainNode, banco, huevo: typeof triggerEasterEgg });
    }));
    console.log('a la vista:', await E(() => JSON.stringify({ vozSuelta: window.sonidoNativoAPI.posible, multicanal: window.multicanalAPI.posible, casilla: !!document.getElementById('sonidoNativoCheckbox') })));
    const pid = a.pid(); process.kill(pid, 'SIGKILL'); await dormir(800);
    console.log('el programa, matado:', await E(() => document.getElementById('motor-caido')?.textContent)); await a.page.screenshot({ path: en('caido.png') });
  } finally { await a.cerrar(); }
  const b = readFileSync(en('callar.f32')), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length - b.length % 8));
  for (const [como, de] of hitos) { let p = 0; for (const v of x.subarray(de * 256, de * 256 + 48000)) p = Math.max(p, Math.abs(v)); const bien = como.startsWith('sí') ? p > .001 : p < 1e-5; console.log(`${bien ? 'bien' : 'MAL'}: ${como}: pico ${p}`); if (!bien) process.exitCode = 1; }
  console.log(`consola: ${a.consola.join(' | ')}`);
  // Y si no llega a arrancar
  const mala = await abrir({ env: { SYNTHIGME_SONIDO_OPCIONES: '--salida ninguna' } });
  try { console.log('sin arrancar:', await mala.page.evaluate(() => `${document.getElementById('motor-caido')?.textContent} / la web: ${!!window._synthApp.engine.workletReady}`)); } finally { await mala.cerrar(); }
}

try { await ({ tecla, seguido, callar }[que] ?? sonido)(); } catch (e) { console.error(e); process.exitCode = 1; }
process.exit();
