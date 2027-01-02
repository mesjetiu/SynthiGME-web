#!/usr/bin/env node
// Las catorce entradas y el micrófono en la aplicación de escritorio de verdad, con el motor nuevo y un PipeWire de verdad. Antes: node scripts/build.mjs --outdir=dist-app
//   xvfb-run -a node motor/entradas.probar.mjs <carpeta> [cruzadas|micros]
// Un tono distinto a cada entrada, con pw-play y por los cables de la aplicación; cada una sale por una toma, y se graba: cada tono en su canal y en ningún otro. Diez veces
// a dieciséis y a estéreo. Con «cruzadas», dos entradas cambiadas de sitio: tiene que salir con error. Con «micros», se elige en Ajustes cada uno de los que da Chromium, y
// tiene que entrar ese, y si hay dos que se llaman igual, decirse además cuál; con el de por defecto, el que tenga puesto el sistema, también al cambiarlo y al desenchufarlo: hace falta también un servidor de PulseAudio (el de PipeWire) en PULSE_SERVER, que es por donde los ve Chromium.
// Hacen falta pw-cli, pw-link, pw-metadata, pw-play y pw-record, y que no sea el PipeWire con el que se trabaja. SONIDOS, dónde se graba: mejor en memoria
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { abridor } from './ventana.abrir.mjs';
import { TOMAS } from '../src/assets/js/multicanal.js';

const [, , donde, que] = process.argv; if (!donde) { console.error('node motor/entradas.probar.mjs <carpeta> [cruzadas|micros]'); process.exit(2); }
const { dormir, abrir } = abridor(path.resolve(donde)), HZ = 48000, TARJETA = 'Interfaz16', VECES = 10, COLADO = -100, N = TOMAS.entradas.length, TONOS = TOMAS.entradas.map((_, k) => 1000 + 137 * k);
const sonidos = mkdtempSync(path.join(process.env.SONIDOS ?? tmpdir(), 'synthi-entradas-')), corre = (...a) => execFileSync(a[0], a.slice(1), { encoding: 'utf8' }), puertos = (cual) => corre('pw-link', cual).split('\n').map(x => x.trim()).filter(Boolean);
let mal = 0; const mira = (bien, dicho) => { if (!bien) mal++; console.log(`${bien ? 'bien' : 'MAL '}  ${dicho}`); }, dB = (x) => (x ? `${(20 * Math.log10(x)).toFixed(1)} dB` : '-∞ dB');
const hasta = async (f, ms = 8000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { const x = await f(); if (x) return x; await dormir(200); } return null; };
/** Quién está unido a cada entrada nuestra, según pw-link: { input_amp_1: ['tonos14:output_AUX0'] } */
const unidas = () => { const r = {}; let a = null; for (const x of corre('pw-link', '-i', '-l').split('\n')) if (/^\S/.test(x)) a = x.startsWith('SynthiGME:') ? x.trim().slice(10) : null; else if (a && x.trim()) (r[a] ??= []).push(x.replace(/^.*\|<-\s*/, '').trim()); return r; };
const nodo = (nombre, clase, canales, dicho = nombre, prioridad = 0) => corre('pw-cli', 'create-node', 'adapter', `{ factory.name=support.null-audio-sink node.name=${nombre} node.description="${dicho}" media.class=${clase} ${prioridad ? `priority.session=${prioridad} ` : ''}object.linger=true audio.position=[ ${canales.join(' ')} ] monitor.channel-volumes=false }`);
/** Un micrófono que da lo que uno de verdad: capturas. Las de un null-audio-sink, aunque sea Audio/Source/Virtual, llevan port.monitor, y la aplicación no cuenta los monitores */
const microfono = (nombre, dicho, prioridad = 0) => corre('pw-cli', 'create-node', 'adapter', `{ factory.name=audiotestsrc library.name=audiotestsrc/libspa-audiotestsrc node.name=${nombre} node.description="${dicho}" media.class=Audio/Source ${prioridad ? `priority.session=${prioridad} ` : ''}object.linger=true audio.position=[ FL FR ] }`);
/** De estos, los que no tienen dos capturas que no sean monitores */
const falsos = (ids) => { const d = JSON.parse(corre('pw-dump')), de = (id) => d.find(x => x.info?.props?.['node.name'] === id && /Node$/.test(x.type))?.id; return ids.filter(id => d.filter(x => /Port$/.test(x.type) && x.info.direction === 'output' && x.info.props['node.id'] === de(id) && String(x.info.props['port.monitor']) !== 'true').length !== 2); };
const AUX = (n) => Array.from({ length: n }, (_, k) => `AUX${k}`);

/** Un WAV con un tono por canal */
function fichero(nombre, hz, s) {
  const c = hz.length, n = HZ * s, b = Buffer.alloc(44 + n * c * 4); b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(c, 22);
  b.writeUInt32LE(HZ, 24); b.writeUInt32LE(HZ * c * 4, 28); b.writeUInt16LE(c * 4, 32); b.writeUInt16LE(32, 34); b.write('data', 36); b.writeUInt32LE(n * c * 4, 40);
  const x = hz.map(f => Float32Array.from({ length: HZ }, (_, i) => 0.25 * Math.sin(2 * Math.PI * (f * i % HZ) / HZ))); for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) b.writeFloatLE(x[k][i % HZ], 44 + (i * c + k) * 4);
  const f = path.join(sonidos, nombre); writeFileSync(f, b); return f;
}
/** Lo que llega a la tarjeta en `ms`, una lista por canal */
async function graba(ms) {
  const f = path.join(sonidos, 'sale.wav'), antes = new Set(puertos('-i')), p = spawn('pw-record', ['--target', '0', '-P', '{ node.name=pw-graba }', '--channels', '16', '--format', 'f32', '--rate', String(HZ), f], { stdio: 'inherit' });
  const suyos = await hasta(() => { const l = puertos('-i').filter(x => !antes.has(x)); return l.length === 16 && l; }), dan = puertos('-o').filter(x => x.startsWith(`${TARJETA}:`)); if (!suyos || dan.length !== 16) throw new Error('no se puede grabar');
  dan.forEach((x, k) => corre('pw-link', x, suyos[k])); await dormir(ms); await new Promise(r => { p.on('close', r); p.kill('SIGINT'); });
  const b = readFileSync(f), i0 = b.indexOf('data') + 8, n = Math.floor((b.length - i0) / 64), c = Array.from({ length: 16 }, () => new Float32Array(n)); for (let i = 0; i < n; i++) for (let k = 0; k < 16; k++) c[k][i] = b.readFloatLE(i0 + (i * 16 + k) * 4); return c;
}
/** El nivel de un tono en el último segundo entero */
const nivel = (x, f) => { const i0 = x.length - HZ - 2400, w = 2 * Math.PI * f / HZ; let s = 0, c = 0; for (let i = 0; i < HZ; i++) { s += x[i0 + i] * Math.sin(w * i); c += x[i0 + i] * Math.cos(w * i); } return 2 * Math.hypot(s, c) / HZ; };
const modo = async (page, cual) => {
  await page.evaluate((m) => window._synthApp.audioSettingsModal.setOutputMode(m), cual);
  await page.waitForFunction((si) => !!window._synthApp._multichannelActive === si, cual === 'multichannel', { timeout: 10000 }); await page.evaluate(() => window._synthApp._turnoMulticanal);
};
const letrero = (page) => page.evaluate(() => document.getElementById('motor-aviso')?.textContent ?? '');

async function catorce({ page }) {
  const p = spawn('pw-play', ['-P', '{ node.name=tonos14 }', '--target', '0', '--latency', '256', fichero('tonos.wav', TONOS, 240)], { stdio: 'inherit' });
  try {
    const dan = await hasta(() => { const l = puertos('-o').filter(x => x.startsWith('tonos14:')); return l.length === N && l; }); if (!dan) throw new Error('el fichero no suena');
    for (let i = 1; i <= VECES; i++) {
      await modo(page, 'multichannel');
      const abiertas = await page.evaluate(() => !!window._synthApp._multichannelInputActive), son = puertos('-i').filter(x => x.startsWith('SynthiGME:')).map(x => x.slice(10));
      if (i === 1) {
        mira(JSON.stringify(son) === JSON.stringify(TOMAS.entradas), `las entradas, con sus nombres y por orden: ${son.join(', ')}`);
        // Por los cables de la aplicación, como en su caja: así se recuerdan, y a partir de aquí tienen que volver solas
        const puestos = await page.evaluate(async ([tomas, cruza]) => {
          const { cables } = window.multicanalAPI; let g; for (let k = 0; k < 40 && !(g = (await cables.estado())?.entradas?.find(x => x.sitios.some(s => s.id.startsWith('tonos14:')))); k++) await new Promise(r => setTimeout(r, 200));
          if (!g) return 0; const s = g.sitios.map(x => x.id); if (cruza) [s[2], s[3]] = [s[3], s[2]]; for (let k = 0; k < tomas.length; k++) await cables.poner(tomas[k], [s[k]]); return s.length;
        }, [TOMAS.entradas, que === 'cruzadas']); mira(puestos === N, `la caja de conexiones ofrece las ${puestos} del fichero`);
      }
      const t0 = Date.now(), bien = await hasta(() => { const u = unidas(); return TOMAS.entradas.every(t => u[t]?.length === 1 && u[t][0].startsWith('tonos14:')); }), tarda = Date.now() - t0; if (!bien) console.log(`  en ${tarda} ms no se ven unidas: ${JSON.stringify(unidas())}`);
      // Cada entrada, a la toma de salida de su número, sin pasar por el resto del Synthi
      await page.evaluate(() => { const { engine, _multichannelInputSplitter: s } = window._synthApp, { A, B } = engine.stereoBuses; [A.outputL, A.outputR, B.outputL, B.outputR, ...engine.outputBuses.map(b => b.outputNode), ...engine.treatmentSendOutputs.map(x => x.input)].slice(0, 14).forEach((n, k) => s.connect(n, k)); });
      await dormir(400); const c = await graba(1600); let cuela = 0, flojo = Infinity, fuerte = 0; const fuera = [];
      for (let k = 0; k < N; k++) for (let j = 0; j < 16; j++) { const x = nivel(c[j], TONOS[k]); if (j === k) { flojo = Math.min(flojo, x); fuerte = Math.max(fuerte, x); } else cuela = Math.max(cuela, x); if ((j === k) !== x > 0.01) fuera.push(`${TOMAS.entradas[k]} ${j === k ? 'no suena en la suya' : `suena en la ${j + 1}`}`); }
      if (cuela / flojo >= 10 ** (COLADO / 20)) copyFileSync(path.join(sonidos, 'sale.wav'), path.join(donde, `colado-${i}.wav`));
      mira(abiertas && bien && tarda < 2000 && !fuera.length && cuela / flojo < 10 ** (COLADO / 20), `${i}.ª vez: ${bien ? `unidas a los ${tarda} ms` : 'sin unir'}; cada una en su canal, entre ${flojo.toFixed(4)} y ${fuerte.toFixed(4)}; lo que se cuela, ${dB(cuela / flojo)} ${fuera.slice(0, 4).join('; ')}`);
      await modo(page, 'stereo'); const quedan = await hasta(() => !puertos('-i').some(x => x.startsWith('SynthiGME:'))); if (!quedan) mira(false, `al cerrar quedan ${puertos('-i').filter(x => x.startsWith('SynthiGME:')).join(', ')}`);
    }
    mira(!await letrero(page), `ningún letrero ${await letrero(page)}`); const { faltan, caido } = await page.evaluate(() => ({ faltan: window.__motor.faltan, caido: window.__motor.caido })); mira(!faltan.length && !caido, `no falta nada ${JSON.stringify({ faltan, caido })}`);
  } finally { p.kill(); }
}

/** Lo que Chromium llama a cada micrófono y lo que entra al elegirlo. `id` es lo que no ve ni Chromium ni el programa: quién es de verdad */
async function micros({ page }) {
  // «Micro» puede estar ya, y se cambia por uno como los demás. Los de más prioridad salen antes en la lista de JACK, y no en la de Chromium; los cascos, además de micrófono, son una tarjeta con ese nombre
  const LISTA = { Micro: 'Micro', mic_b: 'Micro 2', mic_a: 'Micro', mic_p: 'Micro 2 grande', cascos_m: 'Cascos', mic_largo: 'Family 17h/19h HD Audio Controller Micrófono frontal: estéreo analógico', mic_g1: 'Micros iguales', mic_g2: 'Micros iguales' };
  const nuestros = Object.keys(LISTA), DEFECTO = 'mic_b', PRIMEROS = ['mic_p', 'mic_g2']; if (puertos('-o').some(x => x.startsWith('Micro:'))) corre('pw-cli', 'destroy', 'Micro'); nodo('cascos_s', 'Audio/Sink', ['FL', 'FR'], 'Cascos');
  for (const id of nuestros) { microfono(id, LISTA[id], PRIMEROS.includes(id) ? 3000 : 0); await dormir(200); }
  corre('pw-metadata', '0', 'default.configured.audio.source', JSON.stringify({ name: DEFECTO }), 'Spa:String:JSON'); await dormir(1000);
  const no = falsos(nuestros); if (no.length) throw new Error(`no se parecen a un micrófono de verdad: ${no.join(', ')}`); const quitados = new Set();
  // A quién está unida la primera entrada, por el identificador de PipeWire: el nombre no distingue dos iguales
  const quien = () => { const d = JSON.parse(corre('pw-dump')), es = (x, t) => x.type === `PipeWire:Interface:${t}`, p = d.find(x => es(x, 'Port') && /SynthiGME:entrada_1$/.test(x.info.props['port.alias'] ?? '') || es(x, 'Port') && x.info.props['port.name'] === 'entrada_1'); if (!p) return null;
    const l = d.filter(x => es(x, 'Link') && x.info['input-port-id'] === p.id).map(x => d.find(y => y.id === x.info['output-node-id'])?.info.props['node.name']); return l.length ? l.join(' y ') : 'nadie'; };
  try {
    await page.evaluate(() => navigator.mediaDevices.getUserMedia({ audio: true }).then(s => s.getTracks().forEach(t => t.stop())));
    const hay = (await page.evaluate(() => navigator.mediaDevices.enumerateDevices())).filter(x => x.kind === 'audioinput'); console.log(`Chromium: ${hay.map(x => `«${x.label}»${x.deviceId === 'default' ? ' (de por defecto)' : ''} grupo ${x.groupId.slice(0, 6)}`).join(', ')}\nJACK, por orden: ${[...new Set(puertos('-o').map(x => x.slice(0, x.lastIndexOf(':'))))].join(' | ')}`);
    await page.evaluate(() => { const o = window.motorAPI.mandar; window.__pide = []; window.motorAPI.mandar = (t) => { window.__pide.push(...t.split('\n').filter(x => x.startsWith('! entradas'))); return o(t); }; });
    for (const m of hay) {
      await page.evaluate(() => { document.getElementById('motor-aviso')?.remove(); window.__pide.length = 0; }); await page.evaluate((id) => window._synthApp._reconnectSystemAudioInput(id), m.deviceId); await dormir(1500);
      const entra = quien(), dicho = await letrero(page), pide = await page.evaluate(() => window.__pide.at(-1)), casan = Object.keys(LISTA).filter(k => LISTA[k] === m.label), suyo = m.deviceId === 'default' ? DEFECTO : casan[hay.filter(x => x.deviceId !== 'default' && x.label === m.label).indexOf(m)];
      const bien = entra === suyo && !!dicho === casan.length > 1;
      mira(bien, `«${m.label}»: se pide «${pide}», entra ${entra}${dicho ? `, y se dice: ${dicho}` : ', sin decir nada'}`);
    }
    // Con el de por defecto puesto, se cambia en el sistema, y se quita el que esté: entra siempre el que diga el sistema
    await page.evaluate(() => window._synthApp._reconnectSystemAudioInput('default')); await dormir(1500);
    const delSistema = () => JSON.parse(corre('pw-dump')).flatMap(x => x.metadata ?? []).find(x => x.key === 'default.audio.source')?.value?.name;
    for (const [id, quita] of [['cascos_m'], ['mic_a'], ['mic_b'], ['mic_b', true]]) {
      await page.evaluate(() => document.getElementById('motor-aviso')?.remove());
      if (quita) { corre('pw-cli', 'destroy', id); quitados.add(id); } else corre('pw-metadata', '0', 'default.configured.audio.source', JSON.stringify({ name: id }), 'Spa:String:JSON'); await dormir(2000);
      const entra = quien(), dicho = await letrero(page), suyo = delSistema(), dos = Object.values(LISTA).filter(x => x === LISTA[suyo]).length > 1;
      mira(entra === suyo && (quita ? suyo !== id : suyo === id) && !!dicho === dos, `${quita ? 'se desenchufa' : 'el sistema pasa a'} ${id}: el del sistema es ${suyo}, entra ${entra}${dicho ? `, y se dice: ${dicho}` : ', sin decir nada'}`);
    }
  } finally { corre('pw-metadata', '-d', '0', 'default.configured.audio.source'); for (const id of ['cascos_s', ...nuestros].filter(x => !quitados.has(x))) try { corre('pw-cli', 'destroy', id); } catch { /* no llegó a estar */ } }
}

async function probar() {
  const perfil = mkdtempSync(path.join(tmpdir(), 'synthi-entradas-')); nodo(TARJETA, 'Audio/Sink', AUX(16)); corre('pw-metadata', '0', 'default.configured.audio.sink', JSON.stringify({ name: TARJETA }), 'Spa:String:JSON');
  try { const a = await abrir({ salida: 'jack', opciones: `--tarjeta ${TARJETA}`, perfil }); try { await (que === 'micros' ? micros : catorce)(a); } finally { console.log(`consola: ${a.consola.join(' | ')}`); await a.cerrar(); } }
  finally { corre('pw-metadata', '-d', '0', 'default.configured.audio.sink'); corre('pw-cli', 'destroy', TARJETA); for (const d of [perfil, sonidos]) rmSync(d, { recursive: true, force: true, maxRetries: 5 }); }
}
try { await probar(); } catch (e) { console.error(e); mal++; }
console.log(mal ? `NO PASA: ${mal}` : 'PASA'); process.exit(mal ? 1 : 0);
