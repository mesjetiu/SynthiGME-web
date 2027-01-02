#!/usr/bin/env node
// Lo que entra, cuando la tarjeta cambia de frecuencia sonando, y cuando se va y vuelve a otra, con un PipeWire de verdad y sin Electron. Lo que sale, en motor/otraFrecuencia.probar.mjs.
//   node motor/entraOtraFrecuencia.probar.mjs <synthigme-sonido> [veces | largo [segundos]]
// Un tono distinto por entrada, cada una a su salida, con las catorce y en estéreo. Los da y los graba un programa de JACK (el .cpp de al lado), a la frecuencia que lleve la tarjeta: así
// nadie remuestrea más que el motor, y un testigo que no pasa por él dice lo que pone PipeWire. Con «largo», los segundos que se digan a 44.100 sin parar, mirando uno de cada veinte.
// CONTROL=1, sin motor, los tonos derechos a la tarjeta: lo que salga mal así no es suyo. CRUZA=1, dos entradas cambiadas de sitio: tiene que salir con error.
// Hacen falta g++, pw-cli, pw-metadata, pw-link y pw-dump, y que no sea el PipeWire con el que se trabaja: pone tarjetas y le cambia la frecuencia; antes, las tres en
// clock.allowed-rates. SONIDOS, dónde se graba: mejor en memoria.
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTEXTO } from './contexto.js';
import { TOMAS } from '../src/assets/js/multicanal.js';

const require = createRequire(import.meta.url), { Motor } = require('../electron/motor.cjs'), { Multicanal } = require('../electron/multicanal.cjs');
const [, , programa, que = '5', largos = '530'] = process.argv; if (!programa) { console.error('node motor/entraOtraFrecuencia.probar.mjs <synthigme-sonido> [veces | largo [segundos]]'); process.exit(2); }
const TARJETA = 'Interfaz17', CANALES = 17, NIVEL = 0.4, CAMBIOS = (process.env.CAMBIOS ?? '44100,96000,48000,44100,96000,48000').split(',').map(Number);
const TONOS = [40, 1000, 1135, 1270, 2500, 3510, 440, 525, 5000, 6005, 7010, 8005, 10005, 14005];   // el de 40, para el retraso: hasta 25 ms sin confundirse
const dormir = (ms) => new Promise(r => setTimeout(r, ms)), corre = (...a) => execFileSync(a[0], a.slice(1), { encoding: 'utf8' }), ahora = () => Number(process.hrtime.bigint()) / 1e6;   // el mismo reloj que el del banco
const pon = () => corre('pw-cli', 'create-node', 'adapter', `{ factory.name=support.null-audio-sink node.name=${TARJETA} node.description=${TARJETA} media.class=Audio/Sink object.linger=true audio.position=[ ${Array.from({ length: CANALES }, (_, i) => `AUX${i}`).join(' ')} ] monitor.channel-volumes=false }`);
const quita = () => corre('pw-cli', 'destroy', TARJETA), fuerza = (hz) => corre('pw-metadata', '-n', 'settings', '0', 'clock.force-rate', String(hz));
const carpeta = mkdtempSync(path.join(process.env.SONIDOS ?? tmpdir(), 'synthi-entra-hz-')); let mal = 0; const mira = (bien, dicho) => { if (!bien) mal++; console.log(`${bien ? 'bien' : 'MAL '}  ${dicho}`); return bien; };
const hasta = async (f, ms = 8000) => { for (const t0 = ahora(); ahora() - t0 < ms;) { const x = await f(); if (x) return x; await dormir(20); } return null; };
const rango = (l, d = 2) => { const a = Math.min(...l).toFixed(d), b = Math.max(...l).toFixed(d); return a === b ? a : `${a} a ${b}`; };

/** El programa de los tonos y la grabadora */
async function banco() {
  const p = spawn(path.join(carpeta, 'banco'), [TARJETA, String(NIVEL), ...TONOS.map(String)], { stdio: ['pipe', 'pipe', 'inherit'] }), dicho = []; p.stdout.on('data', x => dicho.push(...String(x).split('\n').filter(Boolean)));
  const di = async (orden, espera) => { const n = dicho.length; p.stdin.write(`${orden}\n`); if (espera && !await hasta(() => dicho.slice(n).includes(espera))) throw new Error(`el banco no dice «${espera}»`); };
  if (!await hasta(() => dicho.includes('listo'))) throw new Error('el banco no arranca');
  return { une: () => di('une', 'unido'), graba: (f) => di(`graba ${f}`), para: () => di('para', 'parado'), cuenta: async () => { const n = dicho.length; p.stdin.write('cuenta\n'); return +(await hasta(() => dicho.slice(n).find(x => x.startsWith('saltos '))) ?? '').split(' ')[1]; }, cierra: async () => { const fin = new Promise(r => { p.on('close', r); }); p.stdin.end('fin\n'); await fin; } };
}
/** Lo grabado, por tramos a la misma frecuencia: { hz, t0 (ms), bloques: [[muestra, ms, trama]], n, c: los canales } */
function lee(f) {
  const b = readFileSync(f), tramos = []; let perdidos = 0;
  for (let i = 0; i + 24 <= b.length;) {
    const n = b.readInt32LE(i), hz = b.readInt32LE(i + 4), trama = b.readUInt32LE(i + 8), ms = Number(b.readBigInt64LE(i + 16)) / 1e6; perdidos = b.readUInt32LE(i + 12);
    let t = tramos.at(-1); if (t?.hz !== hz) tramos.push(t = { hz, n: 0, bloques: [] }); t.bloques.push([t.n, ms, trama, i + 24, n]); t.n += n; i += 24 + n * CANALES * 4;
  }
  for (const t of tramos) { t.c = Array.from({ length: CANALES }, () => new Float32Array(t.n)); for (const [de, , , i, n] of t.bloques) for (let k = 0; k < CANALES; k++) for (let j = 0; j < n; j++) t.c[k][de + j] = b.readFloatLE(i + (k * n + j) * 4); }
  return { tramos, perdidos };
}
/** La senoidal de `f` que mejor le va a `x`, y lo que sobra, en dB por debajo */
function seno(x, de, n, f, hz) {
  const w = 2 * Math.PI * f / hz; let cc = 0, ss = 0, cs = 0, xc = 0, xs = 0; for (let i = 0; i < n; i++) { const c = Math.cos(w * i), s = Math.sin(w * i), y = x[de + i]; cc += c * c; ss += s * s; cs += c * s; xc += y * c; xs += y * s; }
  const d = cc * ss - cs * cs, a = (xc * ss - xs * cs) / d, b = (xs * cc - xc * cs) / d; let e = 0; for (let i = 0; i < n; i++) e += (x[de + i] - a * Math.cos(w * i) - b * Math.sin(w * i)) ** 2;
  return { nivel: Math.hypot(a, b), fase: Math.atan2(a, b), sobra: 20 * Math.log10(Math.sqrt(2 * e / n) / Math.hypot(a, b) || 1e-12) };
}
const vuelta = (x) => x - Math.round(x);
/** Un tramo, desde la muestra `de`: lo peor de cada cosa, de medio en medio segundo */
function examina(t, de, n) {
  const N = t.hz / 2, r = { ventanas: 0, cents: 0, nivel: 0, sobra: -Infinity, testigo: -Infinity, otros: 0, retraso: [], malos: new Set() };
  for (let i = de; i + N <= t.n; i += N) {
    r.ventanas++; const w = seno(t.c[CANALES - 1], i, N, TONOS[0], t.hz); r.testigo = Math.max(r.testigo, w.sobra);
    for (let k = 0; k < n; k++) {
      const s = seno(t.c[k], i, N, TONOS[k], t.hz), p = seno(t.c[k], i, N / 2, TONOS[k], t.hz), q = seno(t.c[k], i + N / 2, N / 2, TONOS[k], t.hz), cents = Math.abs(1200 * Math.log2(1 + vuelta((q.fase - p.fase) / (2 * Math.PI) - TONOS[k] / 4) * 4 / TONOS[k]));
      const nivel = Math.abs(s.nivel / NIVEL - 1); r.cents = Math.max(r.cents, cents); r.nivel = Math.max(r.nivel, nivel); r.sobra = Math.max(r.sobra, s.sobra); if (!(cents < 1 && nivel < 0.02)) r.malos.add(k + 1);
      if (!k) r.retraso.push(((vuelta((w.fase - s.fase) / (2 * Math.PI)) + 1) % 1) / TONOS[0] * 1000);
    }
    for (let k = n; k < CANALES - 1; k++) for (let j = i; j < i + N; j++) r.otros = Math.max(r.otros, Math.abs(t.c[k][j]));
  }
  return r;
}
/** Desde `cuando` (ms) hasta que el último canal se queda sonando: el último hueco del segundo y medio que sigue */
function vuelve(tramos, hz, cuando, n) {
  const t = tramos.find(x => x.hz === hz && x.bloques.at(-1)[1] > cuando + 1000); if (!t) return { ms: Infinity };
  let ultimo = 0; for (let k = 0; k < n; k++) { const w = Math.ceil(t.hz / TONOS[k]) + 2; for (let i = 0; i + w < Math.min(t.n, t.hz * 1.5); i += 16) { let m = 0; for (let j = i; j < i + w; j++) m = Math.max(m, Math.abs(t.c[k][j])); if (m < NIVEL * 0.6) ultimo = Math.max(ultimo, i + w); } }
  const b = t.bloques.findLast(x => x[0] <= ultimo); return { t, ms: b[1] + (ultimo - b[0]) / t.hz * 1000 - cuando, desde: ultimo };
}

async function una(catorce, largo, otra) {
  const n = catorce ? 14 : 2, como = catorce ? 'las catorce' : 'estéreo', fichero = path.join(carpeta, 'multicanal.json'), frecuencias = [], avisos = []; rmSync(fichero, { force: true }); let caido = null, cuentas = null, cables = null, entradas = null; const control = !!process.env.CONTROL;
  const multicanal = new Multicanal({ fichero, alCambiarCables: (e) => { cables = e; }, alFaltar: () => {}, alTarjeta: () => {}, esNuestro: () => false }), b = await banco();
  const motor = new Motor({ env: { ...process.env, SYNTHIGME_SONIDO: path.resolve(programa), SYNTHIGME_SONIDO_OPCIONES: `--salida jack --tarjeta ${TARJETA}` }, alTomas: (si) => multicanal.tomasDelMotor(si), alCaer: (m) => { caido = m; },
    alDecir: (d) => { for (const x of d) { if (x.frecuencia) frecuencias.push(x.frecuencia.tarjeta); if (x.cuentas) ({ cuentas } = x); if (x.entradas !== undefined) ({ entradas } = x); if (x.aviso) avisos.push(x.aviso); } } });
  const cuenta = async () => { if (control) return { cortes: 0, saltos: 0, perdidas: 0, salen: [0, 0, 0, 0] }; cuentas = null; motor.ordenes('! cuentas\n'); await hasta(() => cuentas, 1000); return { cortes: cuentas?.entradas?.cortes, saltos: cuentas?.entradas?.saltos, perdidas: cuentas?.entradas?.perdidas, salen: [cuentas?.saltos, cuentas?.huecos_avisados, cuentas?.otro_reloj, cuentas?.tarde], gasto: [cuentas?.gasto_mediana, cuentas?.gasto_999, cuentas?.gasto_peor] }; }, limpias = (x) => x.cortes === 0 && x.saltos === 0 && x.perdidas === 0;
  try {
    const { error, hz } = control ? { hz: 48000 } : await motor.paraLaPagina(); if (error) throw new Error(error); let l = []; const c = CONTEXTO({ frecuencia: hz, hora: () => 0, mandar: (x) => l.push(...x) }), ctx = new c.clases.AudioContext(), fuente = ctx.createMediaStreamSource({ getAudioTracks: () => [{ getSettings: () => ({ channelCount: n }) }] });
    if (catorce) { ctx.destination.channelCount = 16; ctx.destination.channelInterpretation = 'discrete'; const s = ctx.createChannelSplitter(14), j = ctx.createChannelMerger(16); fuente.connect(s); for (let k = 0; k < 14; k++) s.connect(j, k, k); j.connect(ctx.destination); } else fuente.connect(ctx.destination);
    if (control) { frecuencias.push(...CAMBIOS); for (let k = 0; k < n; k++) corre('pw-link', `Tonos:tono_${k + 1}`, `${TARJETA}:playback_AUX${k}`); }
    else { c.vaciar(); motor.ordenes(`${[...(catorce ? ['! tomas si', '! entradas 14'] : ['! entradas 2 Tonos']), ...l].join('\n')}\n! ya\n`); if (!await hasta(() => entradas === n)) throw new Error(`no se abren las entradas: ${avisos}`); }
    if (catorce && !control) {
      if (!await hasta(() => cables?.entradas?.some(g => g.sitios.some(s => s.id === 'Tonos:tono_14')))) throw new Error('la caja de conexiones no ofrece los tonos');
      const van = TONOS.map((_, k) => `Tonos:tono_${k + 1}`); if (process.env.CRUZA) [van[2], van[3]] = [van[3], van[2]]; for (let k = 0; k < 14; k++) await multicanal.cables.poner(TOMAS.entradas[k], [van[k]]);
    }
    await b.une(); await dormir(1500); const f = path.join(carpeta, 'sale.f32');

    if (largo) {
      const r = []; fuerza(44100); await dormir(1500); motor.ordenes('! cero\n'); await b.cuenta(); const t0 = ahora(); let peor = null;
      while (ahora() - t0 < largo * 1000) { await b.graba(f); await dormir(1100); await b.para(); const { tramos } = lee(f), x = examina(tramos[0], 0, n); r.push(x); if (tramos.length > 1 || tramos[0].hz !== 44100 || x.malos.size || !(x.sobra < -90)) peor = `a los ${((ahora() - t0) / 1000).toFixed(0)} s, ${tramos.map(t => t.hz)}, ${[...x.malos]}, ${x.sobra.toFixed(1)} dB`; await dormir(Math.max(0, Math.min(18900, largo * 1000 - (ahora() - t0)))); }
      const q = await cuenta(), dePipe = await b.cuenta(), todo = r.flatMap(x => x.retraso); mira(!caido && limpias(q) && !q.salen[0] && !q.salen[3] && !peor, `${como}, ${((ahora() - t0) / 1000).toFixed(0)} s a 44.100: ${control ? 'sin motor, que no cuenta nada' : JSON.stringify(q)}; el banco ve saltar el reloj ${dePipe} veces; mirado ${r.length} veces, a ${Math.max(...r.map(x => x.cents)).toFixed(4)} cents, ${(Math.max(...r.map(x => x.nivel)) * 100).toFixed(2)} %, sobra ${Math.max(...r.map(x => x.sobra)).toFixed(1)} dB (testigo ${Math.max(...r.map(x => x.testigo)).toFixed(1)}), retraso ${rango(todo, 3)} ms${peor ? `; MAL ${peor}` : ''}${caido ? `; se cae: ${caido}` : ''}`); return;
    }
    await b.graba(f); await dormir(1200); await b.cuenta(); const cuando = [], q = [await cuenta()]; for (const h of CAMBIOS) { cuando.push([h, ahora()]); fuerza(h); await dormir(2300); q.push(await cuenta()); } await b.para(); const dePipe = await b.cuenta();
    const { tramos, perdidos } = lee(f), antes = examina(tramos[0], 0, n), sale = [{ h: tramos[0].hz, ms: 0, x: antes, t: tramos[0] }]; rmSync(f);
    cuando.forEach(([h, t], i) => { const v = vuelve(tramos.slice(i), h, t, n); sale.push({ h, ms: v.ms, t: v.t, desde: v.desde, x: v.t ? examina(v.t, Math.max(v.desde, 0) + h / 10, n) : null }); });
    for (const [i, { h, ms, x, t, desde = 0 }] of sale.entries()) {
      const real = t && (t.bloques.at(-1)[0] - t.bloques[0][0]) / (t.bloques.at(-1)[1] - t.bloques[0][1]) * 1000, seguido = t?.bloques.every((y, k, z) => !k || y[0] < desde || (y[2] - z[k - 1][2]) >>> 0 === z[k - 1][4]);
      mira(!!x && ms < 1000 && x.ventanas > 1 && !x.malos.size && x.otros === 0 && limpias(q[i]) && Math.abs(real / h - 1) < 0.01, `${como}, ${i ? `a ${h}: vuelven en ${ms.toFixed(0)} ms` : `de entrada, a ${h}`}; ${x ? `${x.cents.toFixed(4)} cents, ${(x.nivel * 100).toFixed(2)} %, sobra ${x.sobra.toFixed(1)} dB (testigo ${x.testigo.toFixed(1)}), retraso ${rango(x.retraso, 3)} ms, los demás canales ${x.otros}${x.malos.size ? `, MAL los canales ${[...x.malos]}` : ''}` : 'no hay nada'}; ${real?.toFixed(0)} Hz por el reloj${seguido ? '' : ', con huecos en la tarjeta'}; ${JSON.stringify(q[i])}`);
    }
    // El retraso depende de la frecuencia: a otra que la del motor, lo que tarda el filtro. Dentro de una vuelta, de un cambio al siguiente; y de una vuelta a otra, a la misma, con una décima
    // de margen. A la del motor queda el resto que llevara calculado, distinto cada vez: no se junta con el de antes si no pasa nunca de un bloque suyo, 128 muestras
    const d = sale.slice(1).map(s => Math.max(...s.x?.retraso ?? [Infinity])), crece = d.filter((y, i) => (i % 3 && y > d[i - 1] + 0.1) || (CAMBIOS[i] === hz ? y > 128000 / hz + 0.01 : i >= 3 && y > d[i - 3] + 0.1)); mira(!crece.length, `${como}: el retraso tras cada cambio, ${d.map(y => y.toFixed(2)).join(', ')} ms`);
    mira(!perdidos && `${frecuencias}` === `${CAMBIOS}` && !avisos.length && !caido, `${como}: letreros ${frecuencias}; el banco ve saltar el reloj ${dePipe} veces${avisos.length ? `; avisos: ${avisos.join('; ')}` : ''}${caido ? `; se cae: ${caido}` : ''}${perdidos ? `; la grabadora pierde ${perdidos} bloques` : ''}`);

    if (control) return;
    quita(); fuerza(otra); await dormir(1500); await b.graba(f); const t0 = ahora(); pon(); await b.une(); await dormir(3000); await b.para(); const w = lee(f), v = vuelve(w.tramos, otra, t0, n), x = v.t && examina(v.t, v.desde + otra / 10, n), z = await cuenta(); rmSync(f);
    mira(!caido && !!x && v.ms < 1000 && x.ventanas > 1 && !x.malos.size && x.otros === 0, `${como}: se va a ${CAMBIOS.at(-1)} y vuelve a ${otra}: ${x ? `en ${v.ms.toFixed(0)} ms, ${x.cents.toFixed(4)} cents, ${(x.nivel * 100).toFixed(2)} %, sobra ${x.sobra.toFixed(1)} dB (testigo ${x.testigo.toFixed(1)}), retraso ${rango(x.retraso, 3)} ms, los demás ${x.otros}${x.malos.size ? `, MAL los canales ${[...x.malos]}` : ''}` : 'no vuelve'}; ${JSON.stringify(z)}${caido ? `; se cae: ${caido}` : ''}`);
  } finally { const ultimo = motor.ultimo ?? Promise.resolve(); motor.parar(); multicanal.parar(); if (await Promise.race([ultimo.then(() => 0), dormir(3000).then(() => 1)])) mira(false, 'el programa no se cierra'); await b.cierra(); fuerza(48000); await dormir(500); }
}
try {
  execFileSync('g++', ['-std=c++17', '-O2', fileURLToPath(new URL('./entraOtraFrecuencia.probar.cpp', import.meta.url)), '-o', path.join(carpeta, 'banco'), '-ldl'], { env: { ...process.env, LD_LIBRARY_PATH: '' } });
  pon(); corre('pw-metadata', '0', 'default.configured.audio.sink', JSON.stringify({ name: TARJETA }), 'Spa:String:JSON'); fuerza(48000); await dormir(1000);
  if (que === 'largo') await una(true, +largos); else for (let i = 1; i <= +que; i++) { console.log(`— ${i}.ª`); for (const catorce of [true, false]) await una(catorce, 0, i % 2 ? 44100 : 96000); }
} catch (e) { mal++; console.error(e); } finally { try { quita(); } catch { /* ya no estaba */ } corre('pw-metadata', '-d', '0', 'default.configured.audio.sink'); rmSync(carpeta, { recursive: true, force: true }); }
console.log(mal ? `NO PASA: ${mal}` : 'PASA'); process.exit(mal ? 1 : 0);
