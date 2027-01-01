#!/usr/bin/env node
// Las dieciséis salidas en la aplicación de escritorio de verdad, con el motor nuevo y un PipeWire de verdad. Antes: node scripts/build.mjs --outdir=dist-app
//   xvfb-run -a node motor/dieciseis.probar.mjs <carpeta> [cruzadas]
// Pone una tarjeta nula de dieciséis canales y graba lo que le llega. Un tono por salida: cada uno en su toma y en ninguna otra. Después, diez veces a
// dieciséis y a estéreo desde Ajustes, sonando: ni un chasquido, y ni un hueco que no sea la rampa y la espera. Y cerrar y volver a abrir, con ellas guardadas.
// Con «cruzadas», dos salidas cambiadas de sitio: tiene que salir con error. Hacen falta pw-cli, pw-link y pw-record, y que no sea el PipeWire con el que se trabaja.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { abridor } from './ventana.abrir.mjs';
import { TOMAS } from '../src/assets/js/multicanal.js';

const [, , donde, sabotaje] = process.argv; if (!donde) { console.error('node motor/dieciseis.probar.mjs <carpeta> [cruzadas]'); process.exit(2); }
const { en, dormir, abrir } = abridor(path.resolve(donde)), HZ = 48000, TARJETA = 'Interfaz16', VECES = 10, COLADO = -100;
// Lo que puede pasar del silencio a la espera de la página: el programa mira cada 5 ms si ya está callado, y todo entra por bloques de 256
const DE_MAS = 40;
const corre = (...a) => execFileSync(a[0], a.slice(1), { encoding: 'utf8' }), puertos = (que) => corre('pw-link', que).split('\n').map(x => x.trim()).filter(Boolean);
let mal = 0; const mira = (bien, que) => { if (!bien) mal++; console.log(`${bien ? 'bien' : 'MAL '}  ${que}`); }, dB = (x) => (x ? `${(20 * Math.log10(x)).toFixed(1)} dB` : '-∞ dB');

/** Graba los dieciséis canales de la tarjeta hasta que se llame a lo que devuelve, que da una lista por canal */
async function grabar(nombre) {
  const f = en(nombre), antes = new Set(puertos('-i')); let suyos = [];
  const p = spawn('pw-record', ['--target', '0', '--channels', '16', '--format', 'f32', '--rate', String(HZ), f], { stdio: 'inherit' });
  for (let i = 0; i < 300 && suyos.length < 16; i++) { await dormir(10); suyos = puertos('-i').filter(x => !antes.has(x)); }
  const dan = puertos('-o').filter(x => x.startsWith(`${TARJETA}:`)); if (suyos.length !== 16 || dan.length !== 16) throw new Error(`para grabar hay ${dan.length} y ${suyos.length} puertos`);
  dan.forEach((x, k) => corre('pw-link', x, suyos[k])); await dormir(700);
  return async () => {
    p.kill('SIGINT'); await new Promise(r => { p.on('close', r); });
    const b = readFileSync(f), i0 = b.indexOf('data') + 8, n = Math.floor((b.length - i0) / 64), c = Array.from({ length: 16 }, () => new Float32Array(n));
    for (let i = 0; i < n; i++) for (let k = 0; k < 16; k++) c[k][i] = b.readFloatLE(i0 + (i * 16 + k) * 4);
    return c;
  };
}

/** Para ver lo que se cuela: el seno del Synthi lleva armónicos, y los que pasan de 24 kHz se doblan. Aquí ninguno cae en el tono de otro */
const SUELTOS = []; { const cae = (a, b) => { for (let n = 2; n <= 1000; n++) { const x = n * a % HZ; if (x === b || HZ - x === b) return true; } return false; }; for (let f = 1000; SUELTOS.length < 16; f++) if (!SUELTOS.some(g => cae(f, g) || cae(g, f))) SUELTOS.push(f); }
/** Para ver los chasquidos: graves. A MEDIAS: el seno del Synthi tiene un pico arriba y abajo que pasa del tope de `chasquidos`; falta alisarlo o tomar el tope de un rato en calma */
const GRAVES = Array.from({ length: 16 }, (_, k) => 100 + 10 * k);
/** Un tono por cada salida del Synthi, de su oscilador (el motor no tiene el del navegador), a la entrada de lo que la web reparte entre los canales: no dependen de cuántos haya. */
const tonos = (page, hz) => page.evaluate((hz) => {
  const { engine } = window._synthApp, { A, B } = engine.stereoBuses, ctx = engine.audioCtx;
  const van = [A.outputL, A.outputR, B.outputL, B.outputR, ...engine.outputBuses.map(b => b.outputNode), ...engine.treatmentSendOutputs.map(s => s.input)];
  window.__tonos?.forEach(o => o.disconnect());
  const seno = (frequency) => new AudioWorkletNode(ctx, 'synth-oscillator', { numberOfInputs: 1, numberOfOutputs: 2, outputChannelCount: [1, 1], channelCount: 1, channelCountMode: 'explicit', processorOptions: { mode: 'multi', frequency }, parameterData: { frequency, sineLevel: 1 } });
  window.__tonos = van.map((nodo, k) => { const g = ctx.createGain(); g.gain.value = 0.25; seno(hz[k]).connect(g).connect(nodo); return g; });
  return van.length;
}, hz);
const modo = async (page, cual) => {
  await page.evaluate((m) => window._synthApp.audioSettingsModal.setOutputMode(m), cual);
  await page.waitForFunction((si) => !!window._synthApp._multichannelActive === si, cual === 'multichannel', { timeout: 10000 }); await page.evaluate(() => window._synthApp._turnoMulticanal);
};
const nuestros = () => puertos('-o').filter(x => x.startsWith('SynthiGME:')).map(x => x.slice(10));

/** Cada tono en su canal y en ningún otro. Un segundo justo: los demás tonos dan cero. */
function cadaUna(c, hz, como) {
  const i0 = c[0].length - HZ - 4800; let cuela = 0, flojo = Infinity, fuerte = 0; const fuera = [];
  for (let k = 0; k < 16; k++) for (let j = 0; j < 16; j++) {
    let s = 0, q = 0; const w = 2 * Math.PI * hz[k] / HZ; for (let i = 0; i < HZ; i++) { const x = c[j][i0 + i]; s += x * Math.sin(w * i); q += x * Math.cos(w * i); }
    const nivel = 2 * Math.hypot(s, q) / HZ;
    if (j === k) { flojo = Math.min(flojo, nivel); fuerte = Math.max(fuerte, nivel); if (nivel < 0.01) fuera.push(`${TOMAS.salidas[k]} no suena en la suya`); }
    else { cuela = Math.max(cuela, nivel); if (nivel > 0.01) fuera.push(`${TOMAS.salidas[k]} suena en ${TOMAS.salidas[j]}`); }
  }
  mira(!fuera.length && flojo > 0.01 && cuela / flojo < 10 ** (COLADO / 20), `${como}: cada salida en su toma, entre ${flojo.toFixed(4)} y ${fuerte.toFixed(4)}; lo que se cuela, ${dB(cuela / flojo)} ${fuera.slice(0, 4).join('; ')}`);
}

/** Lo más que puede doblarse un tono con la rampa del programa, que es medio coseno de 5 ms: si se dobla más, es un chasquido. Una milésima de escalón se ve */
function chasquidos(x, hz) {
  const w = 2 * Math.PI * hz / HZ, r = Math.PI / (0.005 * HZ); let pico = 0, peor = 0; const donde = [];
  for (let i = HZ / 2; i < x.length - HZ / 4; i++) pico = Math.max(pico, Math.abs(x[i]));
  const tope = 1.05 * pico * (w * w + w * r + r * r / 2) + 1e-6;
  for (let i = HZ / 2; i < x.length - HZ / 4; i++) { const d = Math.abs(x[i] - 2 * x[i - 1] + x[i - 2]); peor = Math.max(peor, d); if (d > tope && !(i - donde.at(-1) < 240)) donde.push(i); }
  return { pico, veces: donde.map(i => +(i / HZ).toFixed(3)), peor: peor / tope };
}
/** Los silencios, en ms: más de 1 ms seguido a cero */
function huecos(x) {
  const r = []; let de = -1;
  for (let i = HZ / 2; i < x.length - HZ / 4; i++) { if (Math.abs(x[i]) < 1e-7) { if (de < 0) de = i; } else { if (de >= 0 && i - de > 48) r.push((i - de) * 1000 / HZ); de = -1; } }
  return r;
}

async function probar() {
  const perfil = mkdtempSync(path.join(tmpdir(), 'synthi-dieciseis-')), como = { salida: 'jack', opciones: `--tarjeta ${TARJETA}`, perfil };
  corre('pw-cli', 'create-node', 'adapter', `{ factory.name=support.null-audio-sink node.name=${TARJETA} node.description=${TARJETA} media.class=Audio/Sink object.linger=true audio.position=[ ${Array.from({ length: 16 }, (_, k) => `AUX${k}`).join(' ')} ] monitor.channel-volumes=false }`);
  try {
    let a = await abrir(como), c;
    try {
      const { page } = a; console.log(JSON.stringify(await page.evaluate(() => { const { mandar, alDecir, alCaer, ...m } = window.motorAPI; return { ...m, caido: window.__motor.caido, estado: window._synthApp.engine.audioCtx.state }; })));
      mira(nuestros().length === 2, `al abrir, en estéreo: ${nuestros().join(', ')}`);
      if (sabotaje === 'cruzadas') await page.evaluate(() => { const o = window.motorAPI.mandar; window.__cruzadas = 0; window.motorAPI.mandar = (t) => o(t.replace(/^(\+ \d+ 0 (\d+)) ([45])$/gm, (l, x, id, k) => (+id === window._synthApp.engine.merger.id ? (window.__cruzadas++, `${x} ${9 - k}`) : l))); });
      await tonos(page, SUELTOS); await modo(page, 'multichannel'); let para = await grabar('tonos.wav'); await dormir(2000); c = await para();
      mira(JSON.stringify(nuestros()) === JSON.stringify(['salida_1', 'salida_2', ...TOMAS.salidas]), `con las dieciséis: ${nuestros().length} puertos, con sus nombres y por orden`);
      cadaUna(c, SUELTOS, 'desde Ajustes'); if (sabotaje) { console.log(`uniones cruzadas: ${await page.evaluate(() => window.__cruzadas)}`); return; }

      await modo(page, 'stereo'); await tonos(page, GRAVES); await dormir(500);
      await page.evaluate(() => { const o = window.motorAPI.mandar, l = window.__va = []; window.motorAPI.mandar = (t) => { l.push([performance.now(), /^! tomas \w+/m.exec(t)?.[0] ?? '', t.endsWith('! ya\n')]); return o(t); }; window.motorAPI.mandar.suyo = o; });
      await a.page.evaluate(() => window.__motor.cuentas()); const antes = await a.cuentas(); para = await grabar('diez.wav');
      for (let i = 0; i < VECES; i++) { await modo(page, 'multichannel'); await dormir(700 + 37 * i); await modo(page, 'stereo'); await dormir(700 + 23 * i); }
      await dormir(500); c = await para(); const despues = await a.cuentas(), va = await page.evaluate(() => window.__va);
      const esperas = va.flatMap(([t, que], i) => (que === '! tomas si' ? [va.slice(i + 1).find(x => x[2])[0] - t] : que ? [0] : [])), h = huecos(c[0]);
      console.log(`lo que espera la página, en ms: ${esperas.map(x => x.toFixed(0)).join(' ')}\nlos huecos de la grabación: ${h.map(x => x.toFixed(1)).join(' ')}`);
      mira(h.length === 2 * VECES, `${h.length} huecos en ${VECES} idas y ${VECES} vueltas`);
      const sobra = h.map((x, i) => x - (esperas[i] ?? 0)); mira(sobra.length && Math.max(...sobra) < DE_MAS, `quitando la espera de la página, el hueco es de ${Math.min(...sobra).toFixed(1)} a ${Math.max(...sobra).toFixed(1)} ms`);
      const r = c.map((x, k) => chasquidos(x, k < 2 ? GRAVES.at(-1) : GRAVES[k])); r.forEach((x, k) => { if (x.veces.length || x.pico < .01) console.log(`  ${TOMAS.salidas[k]}: pico ${x.pico}, ${x.veces.length} chasquidos: ${x.veces.slice(0, 12).join(' ')}`); });
      mira(r.every(x => !x.veces.length && x.pico > .01), `chasquidos en ${(c[0].length / HZ).toFixed(1)} s, los dieciséis canales: ${r.reduce((s, x) => s + x.veces.length, 0)}; lo más que se dobla, ${Math.max(...r.map(x => x.peor)).toFixed(2)} de lo que puede`);
      console.log(JSON.stringify({ antes, despues }));
      await modo(page, 'multichannel'); mira(nuestros().length === 18, 'y se quedan puestas al cerrar');
    } finally { console.log(`consola: ${a.consola.join(' | ')}`); await a.cerrar(); }
    a = await abrir(como);
    try {
      await a.page.waitForFunction(() => window._synthApp._multichannelActive, null, { timeout: 10000 }).catch(() => {}); mira(nuestros().length === 18, `al volver a abrir, guardado el multicanal: ${nuestros().length} puertos, y Ajustes dice ${await a.page.evaluate(() => window._synthApp.audioSettingsModal.outputMode)}`);
      await tonos(a.page, SUELTOS); const para = await grabar('reabierta.wav'); await dormir(2000); cadaUna(await para(), SUELTOS, 'al volver a abrir');
    } finally { console.log(`consola: ${a.consola.join(' | ')}`); await a.cerrar(); }
  } finally { corre('pw-cli', 'destroy', TARJETA); rmSync(perfil, { recursive: true, force: true, maxRetries: 5 }); }
}

try { await probar(); } catch (e) { console.error(e); mal++; }
console.log(mal ? `NO PASA: ${mal}` : 'PASA'); process.exit(mal ? 1 : 0);
