#!/usr/bin/env node
// Grabar con el botón de siempre en la aplicación de escritorio de verdad, con el motor nuevo y un PipeWire de verdad. Antes: node scripts/build.mjs --outdir=dist-app
//   xvfb-run -a node motor/grabar.probar.mjs <carpeta> [sabotaje]
// Una tarjeta nula de dieciséis y un tono por salida. De cada fichero guardado, cada pista contra lo que le ha llegado a la tarjeta (pw-record, en otro programa), sumado según la
// matriz de Ajustes y pasado a 16 bits como la web. Cuándo se ha pulsado lo dicen dos escalones en los Send, que no se graban y van en la misma tanda que el «start» y el «stop».
// Con «sabotaje», un bit cambiado en una muestra de una pista: tiene que salir con error. LLENO=<programa que se llena>: solo el disco lleno.
// Hacen falta pw-cli, pw-link, pw-metadata y pw-record, y que no sea el PipeWire con el que se trabaja. SONIDOS, dónde se graba: en memoria.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { abridor } from './ventana.abrir.mjs';

const donde = path.resolve(process.argv[2]), sabotaje = process.argv[3] === 'sabotaje', { dormir, abrir } = abridor(donde), HZ = 48000, TARJETA = 'Interfaz16', VUELTA = HZ / 10;
const corre = (...a) => execFileSync(a[0], a.slice(1), { encoding: 'utf8' }), puertos = (q) => corre('pw-link', q).split('\n').map(x => x.trim()).filter(Boolean);
let mal = 0; const mira = (bien, que) => { if (!bien) mal++; console.log(`${bien ? 'bien' : 'MAL '}  ${que}`); };
const bajan = path.join(donde, 'bajan'), guardan = path.join(donde, 'guardan'); for (const d of [bajan, guardan]) { if (fs.existsSync(d)) fs.chmodSync(d, 0o755); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d); }

async function oreja() {
  const f = path.join(process.env.SONIDOS ?? '/dev/shm', `n16c-${process.pid}.wav`), antes = new Set(puertos('-i')); let suyos = [];
  const p = spawn('pw-record', ['--target', '0', '--channels', '16', '--format', 'f32', '--rate', String(HZ), f], { stdio: 'inherit' });
  for (let i = 0; i < 300 && suyos.length < 16; i++) { await dormir(10); suyos = puertos('-i').filter(x => !antes.has(x)); }
  puertos('-o').filter(x => x.startsWith(`${TARJETA}:`)).forEach((x, k) => corre('pw-link', x, suyos[k])); await dormir(700);
  return async () => {
    await new Promise(r => { p.on('close', r); p.kill('SIGINT'); }); const b = fs.readFileSync(f), i0 = b.indexOf('data') + 8, n = Math.floor((b.length - i0) / 64); fs.rmSync(f);
    const c = Array.from({ length: 16 }, () => new Float32Array(n)); for (let i = 0; i < n; i++) for (let k = 0; k < 16; k++) c[k][i] = b.readFloatLE(i0 + (i * 16 + k) * 4); return c;
  };
}
/** Graves, y con vueltas enteras en VUELTA: en calma, cada muestra es la de una vuelta antes. El de Out 8 y el de Pan 5-8 R no las dan, para que solo case en un sitio; los Send, los escalones */
const TONOS = Array.from({ length: 12 }, (_, k) => (k === 11 ? 203.37 : k === 3 ? 131.71 : 100 + 10 * k));
const suena = (page) => page.evaluate((hz) => {
  const { engine } = window._synthApp, { A, B } = engine.stereoBuses, ctx = engine.audioCtx, van = [A.outputL, A.outputR, B.outputL, B.outputR, ...engine.outputBuses.map(b => b.outputNode)];
  window.__tonos = van.map((nodo, k) => { const o = new AudioWorkletNode(ctx, 'synth-oscillator', { numberOfInputs: 1, numberOfOutputs: 2, outputChannelCount: [1, 1], channelCount: 1, channelCountMode: 'explicit', processorOptions: { mode: 'multi', frequency: hz[k] }, parameterData: { frequency: hz[k], sineLevel: 1 } });
    const g = ctx.createGain(); g.gain.value = 0.02 + 0.002 * k; o.connect(g).connect(nodo); return g; });
  window.__pulsa = (k) => { const o = ctx.createConstantSource(); o.offset.value = 0.1; o.connect(engine.treatmentSendOutputs[k].input); o.start(); (window.__escalones ??= []).push(o); };
}, TONOS);
const fuera = (page) => page.evaluate(() => { for (const o of window.__escalones ?? []) { o.stop(); o.disconnect(); } window.__escalones = []; });
const estado = (page) => page.evaluate(() => window._synthApp._recordingEngine.isRecording);
const pulsar = (page, k) => page.evaluate((k) => { if (k !== undefined) window.__pulsa(k); document.dispatchEvent(new CustomEvent('synth:toggleRecording')); }, k);
const letrero = (page) => page.evaluate(() => [...document.querySelectorAll('#motor-aviso,#motor-caido')].map(x => x.textContent).join(' | '));
const espera = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await dormir(20)) { const x = await f(); if (x) return x; } return null; };
const dialogo = (app, ruta) => app.evaluate(({ dialog, app }, [ruta, bajan]) => { app.setPath('downloads', bajan); globalThis.__pide = []; dialog.showSaveDialog = async (_, o) => { globalThis.__pide.push(o.defaultPath); return ruta ? { canceled: false, filePath: ruta } : { canceled: true, filePath: '' }; }; }, [ruta, bajan]);
const pide = (app) => app.evaluate(() => globalThis.__pide);
const leer = (f) => { const b = fs.readFileSync(f), canales = b.readUInt16LE(22); return { canales, hz: b.readUInt32LE(24), n: b.readUInt32LE(40) / 2 / canales, x: new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + b.length)), cuadra: b.readUInt32LE(40) === b.length - 44 }; };
const a16 = (v) => { v = Math.max(-1, Math.min(1, v)); return Math.round(v < 0 ? v * 32768 : v * 32767); };
const matriz = (page, pistas) => page.evaluate((n) => {
  const r = window._synthApp._recordingEngine; r.format = n === 2 ? 'webm-opus' : 'wav'; if (n > 2) { r.trackCount = n; for (let f = 0; f < 12; f++) for (let p = 0; p < n; p++) r.setRouting(f, p, p === (f + 5) % 12 || (f === 2 && p === 0)); }
  return Array.from({ length: 12 }, (_, f) => Array.from({ length: r.trackCount }, (_, p) => r.getRouting(f, p)));
}, pistas);

/** Chasquidos: lo que se aparta de una vuelta antes, desde 0,2 s antes de pulsar hasta 0,2 s después de parar, contra lo de antes */
function chasca(c) {
  const sube = (k) => c[k].findIndex(x => Math.abs(x) > 0.001), pulsado = sube(12), parado = sube(13);
  const aparta = (de, a) => { let x = 0; for (let k = 0; k < 11; k++) if (k !== 3) for (let i = de; i < a; i++) x = Math.max(x, Math.abs(c[k][i] - c[k][i - VUELTA])); return x; }, calma = aparta(pulsado - 24000, pulsado - 9600), va = aparta(pulsado - 9600, Math.min(c[0].length, parado + 9600));
  return { bien: va <= calma * 2 + 1e-6, calma, va };
}

/** El fichero, contra lo que le ha llegado a la tarjeta */
function compara(w, c, m, como) {
  const sube = (k) => c[k].findIndex(x => Math.abs(x) > 0.001), pulsado = sube(12), parado = sube(13), toca = (i, p) => { let s = 0; for (let f = 0; f < 12; f++) if (m[f][p]) s = Math.fround(s + c[f][i]); return a16(s); };
  if (sabotaje) w.x[(w.n >> 1) * w.canales + 1] ^= 1;
  // Dónde empieza: la que menos difiera, en una pista que lleve uno de esos dos
  const unica = Math.max(m[11].indexOf(1), m[3].indexOf(1)); let d0 = null, menos = Infinity;
  for (let d = pulsado - 9600; d < pulsado + 9600; d++) { let e = 0; for (let i = 0; i < w.n && e < menos; i += 37) e += Math.abs(w.x[i * w.canales + unica] - toca(d + i, unica)); if (e < menos) { menos = e; d0 = d; } }
  let distintas = 0, peor = 0; const por = new Array(w.canales).fill(0); for (let i = 0; i < w.n; i++) for (let p = 0; p < w.canales; p++) { const e = Math.abs(w.x[i * w.canales + p] - toca(d0 + i, p)); if (e) { distintas++; por[p]++; peor = Math.max(peor, e); } }
  const tarde = (d0 - pulsado) / 48, falta = (parado - d0 - w.n) / 48;
  mira(w.cuadra && w.canales === m[0].length && w.hz === HZ && !distintas && tarde <= 100 && falta <= 0, `${como}: ${w.canales} pistas, ${w.n} muestras, ${distintas} distintas${distintas ? ` (hasta ${peor}; ${por})` : ''}; empieza a los ${tarde.toFixed(1)} ms y del final ${falta > 0 ? `faltan ${falta.toFixed(1)}` : `sobran ${(-falta).toFixed(1)}`} ms`);
  return { tarde, falta };
}

if (!process.env.LLENO) { corre('pw-cli', 'create-node', 'adapter', `{ factory.name=support.null-audio-sink node.name=${TARJETA} node.description=${TARJETA} media.class=Audio/Sink object.linger=true audio.position=[ ${Array.from({ length: 16 }, (_, k) => `AUX${k}`).join(' ')} ] monitor.channel-volumes=false }`); corre('pw-metadata', '0', 'default.configured.audio.sink', JSON.stringify({ name: TARJETA }), 'Spa:String:JSON'); await dormir(1000); }
const a = await abrir(process.env.LLENO ? {} : { salida: 'jack', opciones: `--tarjeta ${TARJETA}` }), { app, page } = a; let abierta = true;
try {
  await suena(page);
  const caso = async (nombre, { ruta = path.join(guardan, `${nombre}.wav`), hacer }) => { await page.evaluate(() => document.getElementById('motor-aviso')?.remove()); await dialogo(app, ruta); await hacer(ruta); };
  const graba = async (ms = 600) => { await pulsar(page); await espera(() => estado(page)); await dormir(ms); await pulsar(page); };
  const otraVez = (como) => caso(`otra-${como}`, { hacer: async (r) => { await graba(); mira(await espera(() => fs.existsSync(r)) && leer(r).n > 20000, `  y después de «${como}» se puede volver a grabar`); } });
  if (process.env.LLENO) {
    await caso('lleno', { hacer: async (r) => { await pulsar(page); const dice = await espera(() => letrero(page), 15000), hay = await espera(() => fs.existsSync(r)); mira(/no queda sitio/.test(dice) && hay && leer(r).cuadra && !await estado(page), `disco lleno: «${dice}»; guardado, ${hay && leer(r).n} muestras`); } });
  } else {
    await page.evaluate(() => window._synthApp.audioSettingsModal.setOutputMode('multichannel')); await page.waitForFunction(() => window._synthApp._multichannelActive, null, { timeout: 10000 }); await dormir(2500);
    const saltos = async () => (await a.cuentas()).saltos, resumen = (t) => `${t.filter(x => x.bien).length} de ${t.length}; se aparta ${Math.max(...t.map(x => x.va)).toExponential(1)}, y en calma ${Math.max(...t.map(x => x.calma)).toExponential(1)}; saltos de la tarjeta en cada una: ${t.map(x => x.saltos)}`;
    /** Lo mismo con grabación y sin ella: el testigo dice qué es de la máquina */
    const una = async (ms, pulsa, guardado) => { await fuera(page); await dormir(300); const para = await oreja(), antes = await saltos(); await dormir(800); await pulsa(0); await dormir(ms); await pulsa(1); await guardado(); await dormir(500); const van = await saltos() - antes, c = await para(); return { c, saltos: van, ...chasca(c) }; };
    const tomas = [], testigo = [];
    for (const [pistas, veces] of sabotaje ? [[2, 1], [12, 1]] : [[2, 5], [12, 5]]) for (let v = 1; v <= veces; v++) {
      await caso(`${pistas}-${v}`, { hacer: async (r) => {
        const m = await matriz(page, pistas), { c, ...t } = await una(v === 1 ? 5000 : 1500, (k) => pulsar(page, k), () => espera(() => fs.existsSync(r)));
        if (v === 1) console.log(`  el diálogo ofrece ${path.basename((await pide(app))[0])}`); compara(leer(r), c, m, `${pistas} pistas, ${v}.ª`); tomas.push(t);
      } });
      const { c, ...t } = await una(v === 1 ? 5000 : 1500, (k) => page.evaluate((k) => window.__pulsa(k), k), () => dormir(200)); testigo.push(t);
    }
    mira(tomas.every(x => x.bien), `sin chasquidos al empezar ni al parar, ${resumen(tomas)}`); console.log(`  sin grabar, ${resumen(testigo)}`);
    if (sabotaje) throw new Error('hasta aquí el sabotaje');
    await fuera(page);
    await caso('cancelar', { ruta: null, hacer: async () => { await graba(); const d = await espera(() => letrero(page)), f = fs.readdirSync(bajan); mira(/no se ha borrado/.test(d) && f.length === 1 && d.includes(f[0]), `cancelar: «${d}»`); } }); await otraVez('cancelar');
    await caso('enseguida', { hacer: async (r) => { await page.evaluate(async () => { const g = window._synthApp._recordingEngine; await g.startRecording(); await g.stopRecording(); }); await dormir(1500); const hay = fs.existsSync(r), aviso = await page.evaluate(() => [...document.querySelectorAll('[class*=toast]')].map(x => x.textContent.trim()).filter(Boolean).pop()); mira(!await estado(page), `parar enseguida: ${hay ? `guardado, ${leer(r).n} muestras` : `sin fichero, «${aviso}»`}`); } }); await otraVez('enseguida');
    await caso('dos', { hacer: async (r) => { await page.evaluate(() => { for (let i = 0; i < 2; i++) document.dispatchEvent(new CustomEvent('synth:toggleRecording')); }); await dormir(600); mira(await estado(page), 'dos pulsaciones seguidas: una grabación'); await pulsar(page); mira(!!await espera(() => fs.existsSync(r)), '  y se guarda'); } });
    fs.chmodSync(bajan, 0o555); await caso('permiso', { hacer: async () => { await pulsar(page); const d = await espera(() => letrero(page)); await dormir(300); mira(/^No se puede grabar: no hay permiso/.test(d) && !await estado(page), `sin permiso: «${d}»`); } }); fs.chmodSync(bajan, 0o755); await otraVez('permiso');
    await caso('sitio', { ruta: path.join(guardan, 'no-esta', 'x.wav'), hacer: async () => { await graba(); const d = await espera(() => letrero(page)); mira(/No se ha podido guardar ahí/.test(d), `guardar donde no se puede: «${d}»`); } }); await otraVez('sitio');
    await caso('caida', { hacer: async (r) => { await pulsar(page); await espera(() => estado(page)); await dormir(1000); process.kill(a.pid(), 'SIGKILL'); const d = await espera(() => letrero(page)); const hay = await espera(() => fs.existsSync(r)); mira(/Lo que se estaba grabando está en/.test(d) && hay && leer(r).n > 24000 && !await estado(page), `el motor se cae: «${d}»; guardado, ${hay && leer(r).n} muestras de unas 48000`); } });
    await page.reload(); await page.waitForFunction(() => window._synthApp?.sesiones && !document.querySelector('#splash:not(.hidden)'), null, { timeout: 90000 }); await page.evaluate(() => window._synthApp.engine.ensureWorkletReady()); await dormir(4000); await suena(page); await otraVez('caerse, y volver a cargar');
    await dialogo(app, null); await app.evaluate(({ dialog }, f) => { const fs = process.getBuiltinModule('fs'); dialog.showMessageBox = async () => ({ response: 0 }); dialog.showMessageBoxSync = (...x) => { fs.appendFileSync(f, `${x.at(-1).message}\n`); return 0; }; }, path.join(donde, 'dicho.txt')); fs.rmSync(path.join(donde, 'dicho.txt'), { force: true });
    const antes = new Set(fs.readdirSync(bajan)); await pulsar(page); await espera(() => estado(page)); await dormir(1000); const suyo = a.pid(); app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); }).catch(() => {}); abierta = false;
    await espera(() => !fs.existsSync(`/proc/${suyo}`), 10000); await dormir(800); const nuevos = fs.readdirSync(bajan).filter(x => !antes.has(x)), dicho = fs.existsSync(path.join(donde, 'dicho.txt')) ? fs.readFileSync(path.join(donde, 'dicho.txt'), 'utf8') : '';
    mira(nuevos.length === 1 && dicho.includes(nuevos[0]) && leer(path.join(bajan, nuevos[0])).cuadra, `cerrar la ventana grabando: «${dicho.trim().replace(/\n/g, ' / ')}»`); app.process().kill('SIGKILL');
  }
} catch (e) { mal++; console.log(`MAL   ${e.message}\n  ${a.consola.slice(-6).join('\n  ')}\n  ${await letrero(page).catch(() => '')}`);
} finally { if (abierta) await a.cerrar().catch(e => console.log(e.message)); if (!process.env.LLENO) { corre('pw-metadata', '-d', '0', 'default.configured.audio.sink'); corre('pw-cli', 'destroy', TARJETA); } }
console.log(mal ? `${mal} mal` : 'todo bien'); process.exit(mal ? 1 : 0);
