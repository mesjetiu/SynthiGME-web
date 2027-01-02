#!/usr/bin/env node
// Las dieciséis salidas en la aplicación de escritorio de verdad, con el motor nuevo y un PipeWire de verdad. Antes: node scripts/build.mjs --outdir=dist-app
//   xvfb-run -a node motor/dieciseis.probar.mjs <carpeta> [cruzadas|quieta|ajeno]
// Pone una tarjeta nula de dieciséis canales y graba lo que le llega. Un tono por salida: cada uno en su toma y en ninguna otra. Después, diez veces a
// dieciséis y a estéreo desde Ajustes, sonando: ni un chasquido, y ni un hueco que no sea la rampa y la espera. Y cerrar y volver a abrir, con ellas guardadas.
// SONIDOS, dónde se graba: en memoria (/dev/shm). En el disco, pw-record pierde bloques mientras se asienta lo escrito, y dos a la vez pierden el mismo: parece nuestro y no lo es.
// Con TESTIGO=<carpeta>, otras dos grabaciones allí, que aquí no se miran: para ver qué se pierde en el disco y no en memoria.
// Con «cruzadas», dos salidas cambiadas de sitio: tiene que salir con error. Con «quieta», lo mismo de largo sin cambiar nada; con «ajeno», sin la aplicación, los
// mismos tonos de un fichero, con pw-play: si también ahí hay saltos, no son nuestros. Hacen falta pw-cli, pw-link, pw-metadata y pw-record, y que no sea el PipeWire con el que se trabaja.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { loadavg, tmpdir } from 'node:os';
import path from 'node:path';
import { abridor } from './ventana.abrir.mjs';
import { TOMAS } from '../src/assets/js/multicanal.js';

const [, , donde, sabotaje] = process.argv; if (!donde) { console.error('node motor/dieciseis.probar.mjs <carpeta> [cruzadas]'); process.exit(2); }
const { dormir, abrir } = abridor(path.resolve(donde)), en = (f) => path.join(process.env.SONIDOS ?? path.resolve(donde), f), HZ = 48000, TARJETA = 'Interfaz16', VECES = 10, COLADO = -100;
// Lo que puede pasar del silencio a la espera de la página: el programa mira cada 5 ms si ya está callado, y todo entra por bloques de 256
const DE_MAS = 40;
const corre = (...a) => execFileSync(a[0], a.slice(1), { encoding: 'utf8' }), puertos = (que) => corre('pw-link', que).split('\n').map(x => x.trim()).filter(Boolean);
let mal = 0; const mira = (bien, que) => { if (!bien) mal++; console.log(`${bien ? 'bien' : 'MAL '}  ${que}`); }, dB = (x) => (x ? `${(20 * Math.log10(x)).toFixed(1)} dB` : '-∞ dB');

/** Graba los dieciséis canales de la tarjeta hasta que se llame a lo que devuelve, que da una lista por canal. Con dos grabadoras a la vez, que son dos programas: lo que
 *  falte solo en una lo ha perdido ella. En `otra`, lo de la segunda; en `va`, cuántas muestras después empieza */
async function grabar(nombre) {
  const fs = [en(nombre), en(`otra-${nombre}`), ...(process.env.TESTIGO ? [nombre, `otra-${nombre}`].map(f => path.join(process.env.TESTIGO, f)) : [])], ps = [], entran = [];
  for (const f of fs) {
    const antes = new Set(puertos('-i')); let suyos = [];
    ps.push(spawn('pw-record', ['--target', '0', '-P', `{ node.name=pw-graba${ps.length} }`, '--channels', '16', '--format', 'f32', '--rate', String(HZ), f], { stdio: 'inherit' }));
    for (let i = 0; i < 300 && suyos.length < 16; i++) { await dormir(10); suyos = puertos('-i').filter(x => !antes.has(x)); }
    entran.push(suyos);
  }
  const dan = puertos('-o').filter(x => x.startsWith(`${TARJETA}:`)); if (entran.some(x => x.length !== 16) || dan.length !== 16) throw new Error(`para grabar hay ${dan.length} y ${entran.map(x => x.length)} puertos`);
  // El primer canal, el último y seguidos: por dónde empieza cada grabación, a menos de una vuelta de los tonos
  for (let k = 15; k >= 0; k--) for (const suyos of entran) corre('pw-link', dan[k], suyos[k]);
  await dormir(700);
  return async () => {
    await Promise.all(ps.map(p => new Promise(r => { p.on('close', r); p.kill('SIGINT'); })));
    const [c, otra] = fs.slice(0, 2).map(f => {
      const b = readFileSync(f), i0 = b.indexOf('data') + 8, n = Math.floor((b.length - i0) / 64), c = Array.from({ length: 16 }, () => new Float32Array(n));
      for (let i = 0; i < n; i++) for (let k = 0; k < 16; k++) c[k][i] = b.readFloatLE(i0 + (i * 16 + k) * 4);
      return c;
    });
    const a = c[0].findIndex(x => x), b = otra[0].findIndex(x => x); let menos = Infinity;
    for (let d = -2400; d < 2400; d++) { let e = 0; for (let i = 4800; i < 9600 && e < menos; i += 7) e += (c[0][a + i] - otra[0][b + d + i]) ** 2; if (e < menos) { menos = e; c.va = b + d - a; } }
    // Se mira desde el medio segundo, y con la máquina llena el primer canal, que es el último en unirse, llega después: lo de antes, fuera, o sale un chasquido que es de la grabadora
    const sobra = Math.max(0, Math.max(a, b) + 480 - HZ / 2), { va } = c; if (sobra) { console.log(`  la grabadora acabó de unirse a los ${(Math.max(a, b) / HZ).toFixed(3)} s: se quita lo de antes`); for (const x of [c, otra]) x.forEach((y, k) => { x[k] = y.subarray(sobra); }); }
    c.va = va; c.otra = otra; return c;
  };
}

/** Para ver lo que se cuela: el seno del Synthi lleva armónicos, y los que pasan de 24 kHz se doblan. Aquí ninguno cae en el tono de otro */
const SUELTOS = []; { const cae = (a, b) => { for (let n = 2; n <= 1000; n++) { const x = n * a % HZ; if (x === b || HZ - x === b) return true; } return false; }; for (let f = 1000; SUELTOS.length < 16; f++) if (!SUELTOS.some(g => cae(f, g) || cae(g, f))) SUELTOS.push(f); }
/** Para ver los chasquidos: graves, y todos dan vueltas enteras en `VUELTA` muestras: en calma, cada una es igual a la de una vuelta antes, también en la mezcla de estéreo */
// A MEDIAS: tras cada cambio el nivel vuelve con una constante de unos 30 ms, con un filtro u otro en el tono, y `saltos` lo cuenta; y lo que cae a menos de 110 ms de un cambio no lo mira
const VUELTA = HZ / 10, GRAVES = Array.from({ length: 16 }, (_, k) => 100 + 10 * k);
/** Un tono por cada salida del Synthi, de su oscilador (el motor no tiene el del navegador) y con dos filtros que le quitan los armónicos, a la entrada de lo que la web reparte entre los canales: no dependen de cuántos haya. */
const tonos = (page, hz) => page.evaluate(([hz, q]) => {
  const { engine } = window._synthApp, { A, B } = engine.stereoBuses, ctx = engine.audioCtx;
  const van = [A.outputL, A.outputR, B.outputL, B.outputR, ...engine.outputBuses.map(b => b.outputNode), ...engine.treatmentSendOutputs.map(s => s.input)];
  window.__tonos?.forEach(o => o.disconnect());
  const seno = (frequency) => new AudioWorkletNode(ctx, 'synth-oscillator', { numberOfInputs: 1, numberOfOutputs: 2, outputChannelCount: [1, 1], channelCount: 1, channelCountMode: 'explicit', processorOptions: { mode: 'multi', frequency }, parameterData: { frequency, sineLevel: 1 } });
  window.__tonos = van.map((nodo, k) => { const g = ctx.createGain(); g.gain.value = 0.25; const filtro = () => { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz[k]; f.Q.value = q; return f; };
    seno(hz[k]).connect(filtro()).connect(filtro()).connect(g).connect(nodo); return g; });
  return van.length;
}, [hz, +process.env.Q || 10]);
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
/** Los silencios, en muestras, [de, a]: más de 1 ms seguido a cero */
function huecos(x) {
  const r = []; let de = -1;
  for (let i = HZ / 2; i < x.length - HZ / 4; i++) { if (Math.abs(x[i]) < 1e-7) { if (de < 0) de = i; } else { if (de >= 0 && i - de > 48) r.push([de, i]); de = -1; } }
  return r;
}
/** Dónde se rompe el tono, fuera de los cambios: comparando con una vuelta antes. De cada sitio, en cuántos canales, los ceros que hay, y cuántas muestras se ha adelantado
 *  (se ha perdido eso) o atrasado (se ha repetido, o se ha parado) lo que viene detrás. `cambios`, en muestras: [de, a] */
function saltos(c, cambios, desde = HZ / 2) {
  const fin = c[0].length - HZ / 4, r = [], lejos = (i) => !cambios.some(([a, b]) => i > a - 480 && i < b + 480);
  for (let i = Math.max(desde, VUELTA + 2); i < fin; i++) {
    let canales = 0; for (const x of c) if (Math.abs(x[i] - x[i - VUELTA]) > 1e-4) canales++;
    if (!canales) continue;
    // De un cambio a una vuelta después no hay con qué comparar
    const cambio = cambios.find(([a, b]) => i > a - 480 && i < b + 480 + VUELTA); if (cambio) { i = cambio[1] + 480 + VUELTA; continue; }
    for (let j = i; j < i + 48; j++) canales = Math.max(canales, c.filter(x => Math.abs(x[j] - x[j - VUELTA]) > 1e-4).length);
    let ceros = 0; for (let j = i - 2; j < i + 2048; j++) if (c.every(x => Math.abs(x[j]) < 1e-7)) ceros++;
    const de = i - VUELTA - 480, va = i + ceros + 480; let corre = null, menos = Infinity;
    if (lejos(va) && va + 480 < fin) for (let s = 0; s < VUELTA; s++) { let e = 0; for (const x of c) for (let j = 0; j < 480 && e < menos; j += 7) e += (x[va + j] - x[de + (va + j + s - de) % VUELTA]) ** 2; if (e < menos) { menos = e; corre = s > VUELTA / 2 ? s - VUELTA : s; } }
    r.push({ s: +(i / HZ).toFixed(4), canales, ceros, corre, queda: +Math.sqrt(menos).toFixed(4) }); i += ceros + VUELTA + 480;
  }
  return r;
}
/** Lo que ha trabajado cada núcleo desde que se llama, y la carga */
function carga() {
  const lee = () => readFileSync('/proc/stat', 'utf8').split('\n').filter(x => /^cpu\d/.test(x)).map(x => { const n = x.split(/\s+/).slice(1).map(Number), t = n.slice(0, 8).reduce((a, b) => a + b); return [t - n[3] - n[4], t]; }), a = lee();
  return () => `carga ${loadavg().map(x => x.toFixed(1)).join(' ')}; núcleos, al ${lee().map(([u, t], i) => Math.round(100 * (u - a[i][0]) / (t - a[i][1]))).join(' ')} %`;
}
/** Las veces que PipeWire dice que cada uno no ha llegado a tiempo */
const tardes = () => corre('pw-top', '-b', '-n', '2').split('\n').filter(x => /SynthiGME|Interfaz16|pw-|Altavoz/.test(x)).slice(-5).map(x => x.trim().replace(/\s+/g, ' ')).join('\n  ');
/** Los que están en las dos grabaciones son de antes de ellas; los demás, de la grabadora */
function ensenna(c, cambios, como) {
  const suyos = saltos(c, cambios), otros = saltos(c.otra, cambios.map(([a, b]) => [a + c.va, b + c.va])), cerca = (x, lista, d) => lista.some(y => Math.abs(y.s - x.s - d / HZ) < .05);
  for (const [lista, otra, d, de] of [[suyos, otros, c.va, 'primera'], [otros, suyos, -c.va, 'segunda']]) for (const x of lista) console.log(`  salto en ${cerca(x, otra, d) ? 'las dos, mirado en la ' : 'solo la '}${de}: ${JSON.stringify(x)}`);
  const n = suyos.filter(x => cerca(x, otros, c.va)).length; mira(!n, `${como}: ${n} saltos en las dos grabaciones, de ${(c[0].length / HZ).toFixed(1)} s; de las grabadoras, ${suyos.length - n} y ${otros.length - n}`);
}
/** Con CARGA=n, n programas dando vueltas mientras se graba: para comparar lo nuestro y lo ajeno con la máquina igual de llena */
function llenar() { const p = Array.from({ length: +process.env.CARGA || 0 }, () => spawn('sh', ['-c', 'while :; do :; done'])); return () => p.forEach(x => x.kill('SIGKILL')); }

/** Sin la aplicación: los dieciséis tonos, de un fichero */
async function ajeno() {
  const n = HZ * 40, b = Buffer.alloc(44 + n * 64); b.write('RIFF'); b.writeUInt32LE(36 + n * 64, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(16, 22);
  b.writeUInt32LE(HZ, 24); b.writeUInt32LE(HZ * 64, 28); b.writeUInt16LE(64, 32); b.writeUInt16LE(32, 34); b.write('data', 36); b.writeUInt32LE(n * 64, 40);
  for (let i = 0; i < n; i++) for (let k = 0; k < 16; k++) b.writeFloatLE(0.2 * Math.sin(2 * Math.PI * GRAVES[k] * (i % VUELTA) / HZ), 44 + (i * 16 + k) * 4);
  writeFileSync(en('ajeno.wav'), b); const antes = new Set(puertos('-o')), p = spawn('pw-play', ['--target', '0', '--latency', '256', en('ajeno.wav')], { stdio: 'inherit' });
  try {
    await dormir(2000); const dan = puertos('-o').filter(x => !antes.has(x)), van = puertos('-i').filter(x => x.startsWith(`${TARJETA}:`)); if (dan.length !== 16 || van.length !== 16) throw new Error(`para el fichero hay ${dan.length} y ${van.length} puertos`);
    dan.forEach((x, k) => corre('pw-link', x, van[k])); await dormir(500); const para = await grabar('quieta.wav'), va = carga(), vacia = llenar(); await dormir(18000); vacia(); console.log(`${va()}\n  ${tardes()}`); const c = await para();
    mira(c.every(x => x.subarray(HZ).some(y => Math.abs(y) > .1)), 'suenan los dieciséis canales'); ensenna(c, [], 'un tono que no es nuestro');
  } finally { p.kill(); rmSync(en('ajeno.wav')); }
}

async function probar() {
  const perfil = mkdtempSync(path.join(tmpdir(), 'synthi-dieciseis-')), como = { salida: 'jack', opciones: `--tarjeta ${TARJETA}`, perfil };
  corre('pw-cli', 'create-node', 'adapter', `{ factory.name=support.null-audio-sink node.name=${TARJETA} node.description=${TARJETA} media.class=Audio/Sink object.linger=true audio.position=[ ${Array.from({ length: 16 }, (_, k) => `AUX${k}`).join(' ')} ] monitor.channel-volumes=false }`);
  // La de por defecto: a ella lleva la aplicación las que nadie ha elegido (electron/patchbay.cjs), aunque el programa haya abierto otra
  corre('pw-metadata', '0', 'default.configured.audio.sink', JSON.stringify({ name: TARJETA }), 'Spa:String:JSON');
  try {
    if (sabotaje === 'ajeno') { await dormir(700); return await ajeno(); }
    let a = await abrir(como), c;
    try {
      const { page } = a; console.log(JSON.stringify(await page.evaluate(() => { const { mandar, alDecir, alCaer, ...m } = window.motorAPI; return { ...m, caido: window.__motor.caido, estado: window._synthApp.engine.audioCtx.state }; })));
      mira(nuestros().length === 2, `al abrir, en estéreo: ${nuestros().join(', ')}`);
      if (sabotaje === 'cruzadas') await page.evaluate(() => { const o = window.motorAPI.mandar; window.__cruzadas = 0; window.motorAPI.mandar = (t) => o(t.replace(/^(\+ \d+ 0 (\d+)) ([45])$/gm, (l, x, id, k) => (+id === window._synthApp.engine.merger.id ? (window.__cruzadas++, `${x} ${9 - k}`) : l))); });
      await tonos(page, SUELTOS); await modo(page, 'multichannel'); let para = await grabar('tonos.wav'); await dormir(2000); c = await para();
      mira(JSON.stringify(nuestros()) === JSON.stringify(['salida_1', 'salida_2', ...TOMAS.salidas]), `con las dieciséis: ${nuestros().length} puertos, con sus nombres y por orden`);
      cadaUna(c, SUELTOS, 'desde Ajustes'); if (sabotaje === 'cruzadas') { console.log(`uniones cruzadas: ${await page.evaluate(() => window.__cruzadas)}`); return; }

      if (sabotaje === 'quieta') {
        await tonos(page, GRAVES); await dormir(1000); const antes = await a.cuentas(); para = await grabar('quieta.wav'); const va = carga(), vacia = llenar(); await dormir(18000); vacia(); console.log(`${va()}\n  ${tardes()}`); c = await para();
        ensenna(c, [], 'sin cambiar nada'); console.log(JSON.stringify({ antes, despues: await a.cuentas() })); return;
      }

      await modo(page, 'stereo'); await tonos(page, GRAVES); await dormir(500);
      await page.evaluate(() => { const o = window.motorAPI.mandar, l = window.__va = []; window.motorAPI.mandar = (t) => { l.push([performance.now(), /^! tomas \w+/m.exec(t)?.[0] ?? '', t.endsWith('! ya\n')]); return o(t); }; window.motorAPI.mandar.suyo = o; });
      await a.page.evaluate(() => window.__motor.cuentas()); const antes = await a.cuentas(); para = await grabar('diez.wav'); const carga0 = carga(), vacia = llenar();
      for (let i = 0; i < VECES; i++) { await modo(page, 'multichannel'); await dormir(700 + 37 * i); await modo(page, 'stereo'); await dormir(700 + 23 * i); }
      await dormir(500); vacia(); console.log(`${carga0()}\n  ${tardes()}`); c = await para(); const despues = await a.cuentas(), va = await page.evaluate(() => window.__va);
      const esperas = va.flatMap(([t, que], i) => (que === '! tomas si' ? [va.slice(i + 1).find(x => x[2])[0] - t] : que ? [0] : [])), donde = huecos(c[0]), h = donde.map(([a, b]) => (b - a) * 1000 / HZ);
      console.log(`lo que espera la página, en ms: ${esperas.map(x => x.toFixed(0)).join(' ')}\nlos huecos de la grabación: ${h.map(x => x.toFixed(1)).join(' ')}`);
      mira(h.length === 2 * VECES, `${h.length} huecos en ${VECES} idas y ${VECES} vueltas`);
      const sobra = h.map((x, i) => x - (esperas[i] ?? 0)); mira(sobra.length && Math.max(...sobra) < DE_MAS, `quitando la espera de la página, el hueco es de ${Math.min(...sobra).toFixed(1)} a ${Math.max(...sobra).toFixed(1)} ms`);
      const r = c.map((x, k) => chasquidos(x, k < 2 ? GRAVES.at(-1) : GRAVES[k])); r.forEach((x, k) => { if (x.veces.length || x.pico < .01) console.log(`  ${TOMAS.salidas[k]}: pico ${x.pico}, ${x.veces.length} chasquidos: ${x.veces.slice(0, 12).join(' ')}`); });
      mira(r.every(x => !x.veces.length && x.pico > .01), `chasquidos en ${(c[0].length / HZ).toFixed(1)} s, los dieciséis canales: ${r.reduce((s, x) => s + x.veces.length, 0)}; lo más que se dobla, ${Math.max(...r.map(x => x.peor)).toFixed(2)} de lo que puede`);
      ensenna(c, donde.filter(([x, y]) => y - x > 300), 'lejos de los cambios'); console.log(JSON.stringify({ antes, despues }));
      await modo(page, 'multichannel'); mira(nuestros().length === 18, 'y se quedan puestas al cerrar');
    } finally { console.log(`consola: ${a.consola.join(' | ')}`); await a.cerrar(); }
    a = await abrir(como);
    try {
      await a.page.waitForFunction(() => window._synthApp._multichannelActive, null, { timeout: 10000 }).catch(() => {}); mira(nuestros().length === 18, `al volver a abrir, guardado el multicanal: ${nuestros().length} puertos, y Ajustes dice ${await a.page.evaluate(() => window._synthApp.audioSettingsModal.outputMode)}`);
      await tonos(a.page, SUELTOS); const para = await grabar('reabierta.wav'); await dormir(2000); cadaUna(await para(), SUELTOS, 'al volver a abrir');
    } finally { console.log(`consola: ${a.consola.join(' | ')}`); await a.cerrar(); }
  } finally { corre('pw-metadata', '-d', '0', 'default.configured.audio.sink'); corre('pw-cli', 'destroy', TARJETA); rmSync(perfil, { recursive: true, force: true, maxRetries: 5 }); }
}

try { await probar(); } catch (e) { console.error(e); mal++; }
console.log(mal ? `NO PASA: ${mal}` : 'PASA'); process.exit(mal ? 1 : 0);
