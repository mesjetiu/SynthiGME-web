#!/usr/bin/env node
// La tarjeta que cambia de frecuencia sonando, con un PipeWire de verdad y sin Electron; y la que se va y vuelve a otra. El molde, motor/tarjetaVuelve.probar.mjs, y hace falta lo mismo.
//   node motor/otraFrecuencia.probar.mjs <synthigme-sonido> [veces]
// Una senoidal de 1.000 Hz por salida, cada una con su nivel, grabadas de la tarjeta sin parar: tras cada cambio, cuánto se para, en qué canal sale cada una, y su nota. Lo limpio que sale
// no se mira aquí (lo que se graba pasa por el remuestreo de PipeWire), sino en tests/nativo/tomas.test.js. El gasto, en estéreo y con las dieciséis, a cada frecuencia.
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CONTEXTO } from './contexto.js';

const require = createRequire(import.meta.url), { Motor } = require('../electron/motor.cjs'), { Multicanal } = require('../electron/multicanal.cjs');
const [, , programa, veces = 5] = process.argv, TARJETA = 'Interfaz16', CAMBIOS = (process.env.CAMBIOS ?? '44100,96000,48000').split(',').map(Number), dormir = (ms) => new Promise(r => setTimeout(r, ms)), corre = (...a) => execFileSync(a[0], a.slice(1), { encoding: 'utf8' });
const pon = () => corre('pw-cli', 'create-node', 'adapter', `{ factory.name=support.null-audio-sink node.name=${TARJETA} node.description=${TARJETA} media.class=Audio/Sink object.linger=true audio.position=[ ${Array.from({ length: 16 }, (_, i) => `AUX${i}`).join(' ')} ] monitor.channel-volumes=false }`);
const quita = () => corre('pw-cli', 'destroy', TARJETA), fuerza = (hz) => corre('pw-metadata', '-n', 'settings', '0', 'clock.force-rate', String(hz));
const carpeta = mkdtempSync(path.join(tmpdir(), 'synthi-hz-')); let mal = 0; const mira = (bien, que) => { if (!bien) mal++; console.log(`${bien ? 'bien' : 'MAL '}  ${que}`); };
/** Lo que llega a la tarjeta, a 48.000, hasta que se pare: los dieciséis canales */
async function graba() {
  const f = path.join(carpeta, 'x.wav'), p = spawn('pw-record', ['--target', '0', '-P', '{ node.name=Oreja }', '--channels', '16', '--format', 'f32', '--rate', '48000', f], { stdio: 'inherit' }); let suyos = [];
  for (let i = 0; i < 200 && suyos.length < 16; i++) { await dormir(10); suyos = corre('pw-link', '-i').split('\n').filter(x => x.startsWith('Oreja:')); }
  corre('pw-link', '-o').split('\n').filter(x => x.startsWith(`${TARJETA}:monitor`)).forEach((x, k) => corre('pw-link', x, suyos[k]));
  return async () => { p.kill('SIGINT'); await new Promise(r => { p.on('close', r); }); const b = readFileSync(f), de = b.indexOf('data') + 8, n = Math.floor((b.length - de) / 64), x = new Float32Array(n * 16); for (let i = 0; i < n * 16; i++) x[i] = b.readFloatLE(de + i * 4); return (k) => Float32Array.from({ length: n }, (_, i) => x[i * 16 + k]); };
}
const seno = (x, de, n, f = 1000, hz = 48000) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = 2 * Math.PI * f * i / hz; a += x[de + i] * Math.cos(w); b += x[de + i] * Math.sin(w); } return { nivel: 2 * Math.hypot(a, b) / n, fase: Math.atan2(a, b) }; };
const nivel = (k) => (k + 2) / 50;

async function una(dieciseis) {
  const n = dieciseis ? 16 : 2, como = dieciseis ? 'las dieciséis' : 'estéreo', fichero = path.join(carpeta, 'multicanal.json'), frecuencias = []; rmSync(fichero, { force: true }); let caido = null, cuentas = null; const horas = []; let cuando = 0, pausa = 0;
  const multicanal = new Multicanal({ fichero, alCambiarCables: () => {}, alFaltar: () => {}, alTarjeta: () => {}, esNuestro: () => false });
  const motor = new Motor({ env: { ...process.env, SYNTHIGME_SONIDO: path.resolve(programa), SYNTHIGME_SONIDO_OPCIONES: `--salida jack --tarjeta ${TARJETA}` }, alTomas: (si) => multicanal.tomasDelMotor(si), alCaer: (m) => { caido = m; },
    alDecir: (d) => { for (const x of d) { if (x.frecuencia) frecuencias.push(x.frecuencia.tarjeta); if (x.cuentas) ({ cuentas } = x); if (x.hora !== undefined) { const t = Date.now(); pausa = Math.max(pausa, t - cuando); cuando = t; horas.push(x.hora); } } } });
  try {
    const { error, hz } = await motor.paraLaPagina(); if (error) throw new Error(error); let l = []; const c = CONTEXTO({ frecuencia: hz, hora: () => 0, mandar: (x) => l.push(...x) }), ctx = new c.clases.AudioContext(), j = ctx.createChannelMerger(n);
    if (dieciseis) { ctx.destination.channelCount = 16; ctx.destination.channelInterpretation = 'discrete'; }
    const r = ctx.createDelay(1); r.delayTime.value = 256 / 48000; r.connect(r);   // 384 muestras dando vueltas, con las 128 del lazo
    for (let t = 0; t < 8; t++) { const o = ctx.createConstantSource(); o.offset.value = 0; o.connect(r); o.start(); for (let i = 0; i <= 48; i++) o.offset.setValueAtTime(i < 48 ? Math.sin(2 * Math.PI * i / 48) : 0, (48000 + t * 48 + i - 0.5) / 48000); }
    for (let k = 0; k < n; k++) { const g = ctx.createGain(); g.gain.value = nivel(k); r.connect(g); g.connect(j, 0, k); }
    j.connect(ctx.destination); c.vaciar(); motor.ordenes(`${[...(dieciseis ? ['! tomas si'] : []), ...l].join('\n')}\n! ya\n`); await dormir(2500);
    const saltan = [];   // en el segundo de cada medida: saltos, huecos que avisa JACK, cambios de reloj y bloques tarde
    const gasto = async () => { motor.ordenes('! cero\n'); await dormir(1000); cuentas = null; motor.ordenes('! cuentas\n'); for (let i = 0; i < 100 && !cuentas; i++) await dormir(10); saltan.push([cuentas?.saltos, cuentas?.huecos_avisados, cuentas?.otro_reloj, cuentas?.tarde]); return cuentas?.gasto_mediana; };
    const van = [`48000: ${await gasto()} %`], para = await graba(); await dormir(700);
    const pausas = []; for (const h of CAMBIOS) { cuando = Date.now(); pausa = 0; fuerza(h); await dormir(700); pausas.push(pausa); van.push(`${h}: ${await gasto()} %`); }
    const canal = await para(), x = Array.from({ length: n }, (_, k) => canal(k)), otros = Array.from({ length: 16 - n }, (_, k) => canal(k + n)), N = x[0].length, tope = (z, i) => { let m = 0; for (let q = i; q < i + 48; q++) m = Math.max(m, Math.abs(z[q])); return m; };
    // La grabadora se para con la tarjeta, y pega lo de antes con lo de después: la costura se ve en la fase, de centésima en centésima. Una por cambio, y nada más: desafinado, serían todas
    let desde = 0; while (desde + 48 < N && tope(x[0], desde) < nivel(0) / 2) desde += 48;
    const costuras = []; for (let i = desde + 24000, antes = null; i + 480 < N; i += 480) { const { fase } = seno(x[0], i, 480), d = antes === null ? 0 : fase - antes; antes = fase; if (Math.abs(d - 2 * Math.PI * Math.round(d / 2 / Math.PI)) > 0.02 && !(i - costuras.at(-1) < 4800)) costuras.push(i); }
    const peor = Math.max(...pausas);                      // lo que el motor ha estado sin calcular, por el reloj
    let cents = 0, tramos = 0, niveles = 0; for (let i = desde + 24000; i + 48000 < N; i += 12000) {
      if (costuras.some(q => q > i - 4800 && q < i + 24000 + 480)) continue; tramos++;
      for (let k = 0; k < n; k++) { const p = seno(x[k], i, 12000), q = seno(x[k], i + 12000, 12000), g = (q.fase - p.fase) / (2 * Math.PI); niveles = Math.max(niveles, Math.abs(p.nivel / nivel(k) - 1)); cents = Math.max(cents, Math.abs(1200 * Math.log2(1 + (g - Math.round(g)) * 4 / 1000))); }
    }
    const bien = !caido && tramos > 8 && peor < 1000 && costuras.length <= CAMBIOS.length && cents < 1 && niveles < 0.02 && otros.every(z => z.every(y => !y)) && `${frecuencias}` === `${CAMBIOS}` && horas.every((h, i) => !i || h > horas[i - 1]);
    mira(bien, `${como}: ${costuras.length} costuras; parado, ${pausas.join(', ')} ms; ${tramos} tramos, a ${cents.toFixed(4)} cents y ${(niveles * 100).toFixed(2)} % de su nivel; letreros ${frecuencias}; gasto ${van.join(', ')}${caido ? `; se cae: ${caido}` : ''}`);
    if (!bien) console.log(`      costuras en ${costuras.map(q => (q / 48000).toFixed(2)).join(', ')} s; los demás canales, hasta ${otros.map(z => z.reduce((m, y) => Math.max(m, Math.abs(y)), 0).toExponential(0)).join(' ')}; la hora, ${horas.filter((h, i) => i && h <= horas[i - 1]).length} veces atrás; cuentas ${JSON.stringify(saltan)}`);
    quita(); fuerza(44100); await dormir(1500); pon(); await dormir(3000); const para2 = await graba(); await dormir(1000); const c2 = await para2(), llega = caido ? [] : Array.from({ length: n }, (_, k) => { const z = c2(k); return seno(z, z.length - 14400, 12000).nivel / nivel(k); });
    mira(!caido && llega.every(y => Math.abs(y - 1) < 0.02), `${como}: se va a 48.000 y vuelve a 44.100; ${llega.filter(y => Math.abs(y - 1) < 0.02).length} de ${n} en su canal${caido ? `; se cae: ${caido}` : ''}`); fuerza(48000);
  } finally { const { ultimo } = motor; motor.parar(); multicanal.parar(); if (await Promise.race([ultimo.then(() => 0), dormir(3000).then(() => 1)])) mira(false, 'el programa no se cierra'); }
}
try {
  pon(); corre('pw-metadata', '0', 'default.configured.audio.sink', JSON.stringify({ name: TARJETA }), 'Spa:String:JSON'); fuerza(48000); await dormir(1000);
  for (let i = 1; i <= +veces; i++) { console.log(`— ${i}.ª`); await una(true); await una(false); }
} catch (e) { mal++; console.error(e); } finally { try { quita(); } catch { /* ya no estaba */ } corre('pw-metadata', '-d', '0', 'default.configured.audio.sink'); rmSync(carpeta, { recursive: true, force: true }); }
console.log(mal ? `NO PASA: ${mal}` : 'PASA'); process.exit(mal ? 1 : 0);
