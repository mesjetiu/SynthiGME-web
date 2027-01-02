#!/usr/bin/env node
// La tarjeta que se va sonando y vuelve, con un PipeWire de verdad y sin Electron: el programa, y los cables como los lleva la aplicación (electron/multicanal.cjs y patchbay.cjs).
//   node motor/tarjetaVuelve.probar.mjs <synthigme-sonido> [veces]
// Una tarjeta nula de dieciséis, y una continua distinta por salida. Cada vez se quita, y a los 3 s de volver tiene que sonar cada una en su canal, con los mismos cables que al irse:
// con las dieciséis y en estéreo; como los pone la aplicación y cambiados a mano; y con algo elegido en la caja mientras falta. Y siempre con su letrero.
// Hacen falta pw-cli, pw-dump, pw-link, pw-metadata y pw-record, otra tarjeta que haga de suplente, y que no sea el PipeWire con el que se trabaja.
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CONTEXTO } from './contexto.js';

const require = createRequire(import.meta.url), { Motor } = require('../electron/motor.cjs'), { Multicanal } = require('../electron/multicanal.cjs');
const [, , programa, veces = 5] = process.argv, TARJETA = 'Interfaz16', dormir = (ms) => new Promise(r => setTimeout(r, ms)), corre = (...a) => execFileSync(a[0], a.slice(1), { encoding: 'utf8' });
const pon = () => corre('pw-cli', 'create-node', 'adapter', `{ factory.name=support.null-audio-sink node.name=${TARJETA} node.description=${TARJETA} media.class=Audio/Sink object.linger=true audio.position=[ ${Array.from({ length: 16 }, (_, i) => `AUX${i}`).join(' ')} ] monitor.channel-volumes=false }`);
const quita = () => corre('pw-cli', 'destroy', TARJETA);
/** Los cables del programa: «Out 3 > Interfaz16:playback_AUX6» */
const hay = () => { const l = []; let de = ''; for (const x of corre('pw-link', '-o', '-l').split('\n')) if (/^\S/.test(x)) de = x.trim(); else if (/\|->/.test(x) && de.startsWith('SynthiGME:')) l.push(`${de.slice(10)} > ${x.split('|->')[1].trim()}`); return l.sort(); };
const carpeta = mkdtempSync(path.join(tmpdir(), 'synthi-vuelve-')); let mal = 0; const mira = (bien, que) => { if (!bien) mal++; console.log(`${bien ? 'bien' : 'MAL '}  ${que}`); };
/** Lo que le llega a cada canal de la tarjeta: la última muestra de medio segundo */
async function suena() {
  const f = path.join(carpeta, 'x.wav'), p = spawn('pw-record', ['--target', '0', '-P', '{ node.name=Oreja }', '--channels', '16', '--format', 'f32', '--rate', '48000', f], { stdio: 'inherit' }); let suyos = [];
  for (let i = 0; i < 200 && suyos.length < 16; i++) { await dormir(10); suyos = corre('pw-link', '-i').split('\n').filter(x => x.startsWith('Oreja:')); }
  corre('pw-link', '-o').split('\n').filter(x => x.startsWith(`${TARJETA}:monitor`)).forEach((x, k) => corre('pw-link', x, suyos[k]));
  await dormir(500); p.kill('SIGINT'); await new Promise(r => { p.on('close', r); }); const b = readFileSync(f), n = b.length - 64; return Array.from({ length: 16 }, (_, k) => Math.round(b.readFloatLE(n + k * 4) * 1000) / 1000);
}
/** Lo que tendría que llegar, por los cables */
const tocaria = (cables, sale) => { const r = new Array(16).fill(0); for (const c of cables) { const [de, a] = c.split(' > '), k = /^Interfaz16:playback_AUX(\d+)$/.exec(a)?.[1]; if (k !== undefined) r[k] += sale[de] ?? 0; } return r.map(x => Math.round(x * 1000) / 1000); };
const TOMAS = ['Pan 1-4 L', 'Pan 1-4 R', 'Pan 5-8 L', 'Pan 5-8 R', ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => `Out ${n}`), ...[1, 2, 3, 4].map(n => `Send ${n}`)];

async function una(como, dieciseis, antes = async () => {}, mientras = null) {
  const letreros = [], fichero = path.join(carpeta, 'multicanal.json'); rmSync(fichero, { force: true }); let caido = null;
  const dice = (d) => { for (const x of d) if (x.tarjeta || x.letrero || x.aviso) letreros.push(x.letrero ?? x.aviso ?? x.tarjeta); };
  const multicanal = new Multicanal({ fichero, alCambiarCables: () => {}, alFaltar: (m) => letreros.push(m), alTarjeta: (t) => letreros.push(t), esNuestro: () => false });
  const motor = new Motor({ env: { ...process.env, SYNTHIGME_SONIDO: path.resolve(programa), SYNTHIGME_SONIDO_OPCIONES: `--salida jack --tarjeta ${TARJETA}` }, alTomas: (si) => multicanal.tomasDelMotor(si), alDecir: dice, alCaer: (m) => { caido = m; } });
  const mano = { une: (a, b) => corre('pw-link', `SynthiGME:${a}`, `${TARJETA}:playback_AUX${b}`), suelta: (a, b) => corre('pw-link', '-d', `SynthiGME:${a}`, `${TARJETA}:playback_AUX${b}`), caja: (t, l) => multicanal.cables.poner(t, l) };
  try {
    const { error, hz } = await motor.paraLaPagina(); if (error) throw new Error(error); let l = []; const c = CONTEXTO({ frecuencia: hz, hora: () => 0, mandar: (x) => l.push(...x) }), ctx = new c.clases.AudioContext(), n = dieciseis ? 16 : 2, j = ctx.createChannelMerger(n);
    if (dieciseis) { ctx.destination.channelCount = 16; ctx.destination.channelInterpretation = 'discrete'; }
    const sale = {}; for (let k = 0; k < n; k++) { const o = ctx.createConstantSource(); o.offset.value = (k + 1) / 50; o.connect(j, 0, k); o.start(); sale[dieciseis ? TOMAS[k] : `salida_${k + 1}`] = (k + 1) / 50; }
    j.connect(ctx.destination); c.vaciar(); motor.ordenes(`${[...(dieciseis ? ['! tomas si'] : []), ...l].join('\n')}\n! ya\n`); await dormir(1500); await antes(mano); await dormir(900);
    const van = hay(); quita(); await dormir(1500); const sin = hay(), dicho = letreros.splice(0); if (mientras) await mientras(mano); await dormir(2500); pon(); await dormir(3000);
    const estan = hay(), espero = mientras ? mientras.espero(van) : van, oye = caido ? [] : await suena(), toca = tocaria(espero, sale), vuelve = letreros.splice(0);
    const bien = !caido && `${estan}` === `${espero}` && `${oye}` === `${toca}` && oye.some(x => x) && dicho.length === 1 && vuelve.length === 1;
    mira(bien, `${como}: ${van.length} cables, ${sin.length} sin ella, ${estan.length} al volver; letreros: ${JSON.stringify(dicho)} y ${JSON.stringify(vuelve)}${caido ? `; se cae: ${caido}` : ''}`);
    if (!bien) console.log(`      sin ella ${sin.join(', ')}\n      de más   ${estan.filter(x => !espero.includes(x)).join(', ')}\n      de menos ${espero.filter(x => !estan.includes(x)).join(', ')}\n      suena ${oye}\n      toca  ${toca}`);
  } finally { const { ultimo } = motor; motor.parar(); multicanal.parar(); if (await Promise.race([ultimo.then(() => 0), dormir(3000).then(() => 1)])) mira(false, 'el programa no se cierra'); }
}
const cambia = (hacer, espero) => Object.assign(hacer, { espero });
try {
  pon(); corre('pw-metadata', '0', 'default.configured.audio.sink', JSON.stringify({ name: TARJETA }), 'Spa:String:JSON'); await dormir(1000);
  for (let i = 1; i <= +veces; i++) {
    console.log(`— ${i}.ª`);
    await una('las dieciséis', true);
    await una('las dieciséis, cambiadas a mano', true, async (m) => { m.suelta('Out 1', 4); m.une('Out 2', 0); });
    await una('las dieciséis, y en la caja se elige otra cosa mientras falta', true, undefined, cambia((m) => m.caja('Out_3', [`${TARJETA}:playback_AUX15`]), (van) => [...van.filter(x => !x.startsWith('Out 3 ')), `Out 3 > ${TARJETA}:playback_AUX15`].sort()));
    await una('estéreo', false);
    await una('estéreo, cambiado a mano', false, async (m) => { m.suelta('salida_2', 1); m.une('salida_2', 7); m.une('salida_1', 3); });
  }
  const quedan = (() => { try { return corre('pgrep', '-P', String(process.pid)).trim().split('\n').filter(Boolean).length - 1; } catch { return 0; } })(); mira(quedan <= 0, `procesos que quedan: ${quedan}`);
} catch (e) { mal++; console.error(e); } finally { try { quita(); } catch { /* ya no estaba */ } corre('pw-metadata', '-d', '0', 'default.configured.audio.sink'); rmSync(carpeta, { recursive: true, force: true }); }
console.log(mal ? `NO PASA: ${mal}` : 'PASA'); process.exit(mal ? 1 : 0);
