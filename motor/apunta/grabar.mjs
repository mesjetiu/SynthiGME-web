#!/usr/bin/env node
// Graba las órdenes de un sonido tocado en la web y comprueba que repetirlas da el mismo sonido.
//   node motor/apunta/grabar.mjs <organo|dos-voces|viento|batalla|secuencia|demo:<id>> <carpeta> [--guardar|--solo]
// Compara la web sin apuntador (dos veces), con él, la grabación repetida y el motor; y luego estropea la grabación, que se ha de ver. Con --guardar, y si no suspende, la deja en grabaciones/. Con --solo, graba y nada más.
// `demo:sobre-un-bajo-de-bach`, una demo entera, con su cola: WEB=<src de una web que la tenga>, si la de aquí no la tiene. Deja además en qué bloque empieza cada parte.
import { chromium } from 'playwright';
import { gzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrir } from '../../design/tutoriales/servir.mjs';
import { APUNTAR } from './apuntar.js';
import { AZAR } from './azar.js';
import { LLEVAR } from './llevar.js';
import { leer } from './formato.js';
import { comparar, estropear } from './grabacion.js';
import { deBase64, repetir } from './repetir.mjs';

/** Lo más que se pueden separar, en dB del pico, si la web se repite a sí misma. Si no se repite (un filtro casi oscilando agranda el último bit), la comparación no aprueba ni suspende: es un aviso, con las dos cifras. Lo que aprueba es el plan de pruebas (tests/motor/sonidos.test.js). */
export const REGLA = -100;

/** Con el secuenciador la onda no se puede comparar: su reloj nace con otra fase en cada pasada, y los pasos caen hasta 19 ms antes o después, también entre dos de la web. `suReloj`: se compara lo que suena cada segundo, en dB. Medido el 1-ene-2027: 0,6 entre dos de la web. */
const NIVEL = 1;
const niveles = (canales) => canales.map(c => Array.from({ length: Math.floor(c.length / 48000) }, (_, s) => 10 * Math.log10(c.subarray(s * 48000, (s + 1) * 48000).reduce((n, v) => n + v * v, 0) / 48000 + 1e-20)));
const porNivel = (a, b) => { const [x, y] = [a, b].map(niveles); return Math.max(...x.flatMap((c, k) => c.map((v, s) => (v < -80 && y[k][s] < -80 ? 0 : Math.abs(v - y[k][s]))))); };

const nota = (t, teclado, n, dura, fuerza = 100) => [[t, 'tecla', teclado, n, fuerza], [t + dura, 'tecla', teclado, n, 0]];
/** Un mando girado: de donde está a `hasta`, en `dura` ms. */
const giro = (t, clave, hasta, dura = 400) => [[t, 'gira', clave, hasta, dura]];
const pin = (t, ...cual) => [[t, 'pin', ...cual]], boton = (t, cual) => [[t, 'boton', cual]];
/** Mandos puestos de una vez, y varios pines seguidos */
const pon = (t, mandos) => Object.entries(mandos).flatMap(([clave, v]) => giro(t, clave, v, 1)), pines = (t, ...cuales) => cuales.flatMap(c => pin(t, ...c));

/** [ms desde que empieza el sonido, qué, …]. Las notas, con otras encima; un mando de cada módulo; un pin de cada matriz, quitado y puesto. */
export const GUIONES = {
  organo: { segundos: 16, gestos: [
    [300, 'sonido', 'organo'], ...nota(1500, 'upper', 48, 900), ...nota(2000, 'upper', 60, 900), ...nota(3100, 'upper', 72, 5200),
    ...giro(3600, 'osc/3/sineLevel', 0.95), ...giro(4200, 'osc/1/pulseLevel', 0.5), ...giro(4800, 'reverb/mix', 8), ...giro(5400, 'osc/2/frequency', 5.2, 600), ...giro(6200, 'salida/1/level', 7),
    ...giro(6700, 'salida/1/filter', 2), ...pin(7100, 'audio', 'osc/1/triPulse', 'osc/2/sync'), ...pin(7600, 'audio', 'osc/1/triPulse', 'osc/2/sync'), ...pin(7900, 'audio', 'osc/4/sineSaw', 'env/1'),
    ...nota(8900, 'upper', 55, 1500), ...giro(9200, 'env/1/release', 2), ...giro(9700, 'salida/1/pan', -0.6), ...pin(10000, 'control', 'teclado/upper/pitch', 'osc/6/frequency'), ...pin(10700, 'audio', 'osc/4/sineSaw', 'env/1'),
    ...nota(11000, 'upper', 52, 1200), ...pin(11600, 'audio', 'env/1', 'reverb'), ...pin(12300, 'audio', 'env/1', 'reverb'), ...nota(12600, 'upper', 64, 800)
  ] },
  'dos-voces': { segundos: 14, gestos: [
    [300, 'sonido', 'dos-voces'], ...nota(1500, 'lower', 48, 1800, 90), ...nota(1900, 'upper', 64, 600), ...nota(2300, 'upper', 67, 1200, 127), ...nota(3700, 'lower', 43, 3600, 40), ...nota(4000, 'upper', 71, 3000, 60),
    ...giro(4400, 'osc/7/triangleLevel', 0.5), ...giro(4900, 'osc/1/sineSymmetry', 0.8), ...giro(5400, 'salida/2/pan', 0.5), ...giro(5900, 'osc/1/frequency', 5.5, 600),
    ...pin(7600, 'control', 'teclado/upper/velocity', 'salida/1/level'), ...nota(7800, 'upper', 60, 900, 30), ...pin(8900, 'control', 'teclado/upper/velocity', 'salida/1/level'), ...giro(9000, 'env/2/attack', 5), ...nota(9400, 'lower', 50, 1400, 110),
    ...pin(9900, 'audio', 'osc/7/triPulse', 'env/2'), ...pin(10300, 'audio', 'osc/7/triPulse', 'env/2'), ...giro(10900, 'teclado/upper/velocityLevel', 3), ...nota(11300, 'upper', 76, 700, 120), ...nota(11600, 'lower', 45, 900, 70)
  ] },
  // Suenan solos: las notas, por un pin del teclado que se pone sonando, mueven el corte del viento, y disparan la envolvente de la batalla, que deja un rato de repetirse sola
  viento: { segundos: 18, gestos: [
    [300, 'sonido', 'viento'], ...pin(1400, 'control', 'teclado/upper/pitch', 'lp/1/frequency'), ...nota(2000, 'upper', 60, 900), ...nota(3200, 'upper', 72, 700), ...nota(4200, 'upper', 55, 1400), ...nota(5000, 'upper', 79, 1200),
    ...giro(2600, 'ruido/1/colour', 8), ...giro(3600, 'lp/1/response', 7.5, 600), ...giro(4600, 'osc/10/frequency', 5.5, 600), ...giro(5600, 'lp/2/frequency', 6, 800), ...giro(6600, 'salida/1/pan', 0.3),
    ...pin(7200, 'audio', 'lp/1', 'salida/1'), ...pin(8200, 'audio', 'lp/1', 'salida/1'), ...giro(8600, 'lp/1/response', 4, 500), ...nota(9000, 'upper', 48, 1500), ...giro(9400, 'ruido/2/level', 5), ...giro(10000, 'lp/2/response', 7, 600),
    ...pin(10800, 'control', 'osc/12/sineSaw', 'lp/2/frequency'), ...giro(11200, 'salida/2/level', 7.5), ...nota(11600, 'upper', 67, 1000), ...pin(12200, 'control', 'osc/12/sineSaw', 'lp/2/frequency'), ...giro(12600, 'osc/11/triangleLevel', 0.3),
    ...pin(13200, 'audio', 'ruido/2', 'lp/1'), ...nota(13600, 'upper', 84, 1200), ...giro(14000, 'lp/1/level', 6), ...pin(14800, 'audio', 'ruido/2', 'lp/1'), ...pin(15400, 'control', 'teclado/upper/pitch', 'lp/1/frequency'), ...giro(15800, 'salida/1/filter', 2)
  ] },
  batalla: { segundos: 18, gestos: [
    [300, 'sonido', 'batalla'], ...giro(1700, 'joystick/left/y', 0.7, 600), ...giro(2500, 'joystick/left/x', -0.6, 600), ...giro(3300, 'env/1/decay', 3, 500), ...giro(4000, 'osc/10/frequency', 6.5, 500), ...giro(4700, 'lp/1/response', 6.5, 500),
    ...pin(5400, 'control', 'teclado/upper/gate', 'env/1/key'), ...giro(5450, 'teclado/upper/gateLevel', 5, 1), ...giro(5500, 'env/1/mode', 2, 1), ...nota(5800, 'upper', 60, 500), ...nota(6500, 'upper', 64, 300), ...nota(7000, 'upper', 55, 400), ...nota(7600, 'upper', 67, 800),
    ...giro(7800, 'reverb/mix', 4), ...pin(8600, 'audio', 'env/1', 'reverb'), ...giro(9000, 'joystick/left/y', -0.8, 700), ...pin(9700, 'audio', 'env/1', 'reverb'), ...giro(10100, 'ruido/1/colour', 1.5), ...nota(10600, 'upper', 48, 400), ...nota(11200, 'upper', 72, 300),
    ...giro(11600, 'env/1/mode', 1, 1), ...pin(11600, 'audio', 'ruido/1', 'lp/1'), ...pin(12100, 'audio', 'ruido/1', 'lp/1'), ...giro(12500, 'env/1/signalLevel', 7), ...pin(13000, 'control', 'osc/10/sineSaw', 'env/1/decay'), ...nota(13300, 'upper', 60, 700), ...giro(13700, 'salida/2/pan', -0.4),
    ...pin(14300, 'control', 'osc/10/sineSaw', 'env/1/decay'), ...giro(14700, 'lp/1/frequency', 5.5, 600), ...giro(15300, 'reverb/level', 8.5), ...pin(15900, 'control', 'teclado/upper/gate', 'env/1/key'), ...giro(16300, 'salida/1/level', 7)
  ] },
  // El secuenciador lo toca todo: el reloj, los niveles y las teclas, parar, hacia atrás, sin su vuelta al principio, con el reloj cortado, Test O/P y a pasos
  secuencia: { segundos: 18, suReloj: true, gestos: [
    [300, 'sonido', 'secuencia'], ...giro(2600, 'secuenciador/clockRate', 8.4, 700), ...giro(3600, 'secuenciador/voltageB', 4, 500), ...giro(4300, 'secuenciador/key1', 3, 400), ...boton(5000, 'stop'), ...boton(5500, 'runReverse'), ...boton(6600, 'runForward'),
    ...pin(7400, 'audio', 'secuenciador/key4', 'secuenciador/reset'), ...giro(7500, 'secuenciador/voltageA', 8, 500), ...pin(8900, 'audio', 'secuenciador/key4', 'secuenciador/reset'), ...boton(9000, 'resetSequence'), ...giro(9600, 'secuenciador/voltageA', 9, 300),
    [10200, 'palanca', 'secuenciador/palanca/runClock', false], [10700, 'palanca', 'secuenciador/palanca/runClock', true], ...boton(11400, 'testOP'), ...giro(11500, 'secuenciador/key2', 4, 300), ...boton(12000, 'masterReset'), ...boton(12300, 'stepForward'), ...boton(12600, 'stepForward'), ...boton(12800, 'stepReverse'), ...boton(13000, 'runForward'),
    ...giro(13600, 'eco/mix', 6.5), ...pin(14200, 'control', 'secuenciador/voltageB', 'lp/1/frequency'), ...giro(14300, 'lp/1/response', 6, 500), ...pin(15000, 'control', 'secuenciador/voltageB', 'lp/1/frequency'), ...giro(15300, 'env/1/decay', 4, 400), ...giro(16000, 'salida/1/pan', -0.4)
  ] },
  // Los lazos que hace el Synthi, montados desde cero: un pin que devuelve la salida de un módulo a su propia entrada, directo o dando la vuelta
  'lazo-solo': { segundos: 4, gestos: [   // un oscilador que se modula a sí mismo
    ...pon(300, { 'osc/10/frequency': 5, 'osc/10/sineLevel': 0.9, 'salida/1/power': true, 'salida/1/level': 7 }), ...pines(400, ['control', 'osc/10/sineSaw', 'salida/1'], ['control', 'osc/10/sineSaw', 'osc/10/frequency']),
    ...giro(1200, 'osc/10/sineLevel', 0.4, 600), ...giro(2200, 'osc/10/frequency', 6, 800), ...giro(3200, 'osc/10/sawtoothLevel', 0.5, 300)
  ] },
  'lazo-dos': { segundos: 4, gestos: [   // dos que se modulan el uno al otro
    ...pon(300, { 'osc/10/frequency': 5, 'osc/10/sineLevel': 0.7, 'osc/11/frequency': 4.2, 'osc/11/triangleLevel': 0.6, 'salida/1/power': true, 'salida/1/level': 7, 'salida/2/power': true, 'salida/2/level': 6, 'salida/2/pan': 0.5 }),
    ...pines(400, ['control', 'osc/10/sineSaw', 'salida/1'], ['control', 'osc/11/triPulse', 'salida/2'], ['control', 'osc/10/sineSaw', 'osc/11/frequency'], ['control', 'osc/11/triPulse', 'osc/10/frequency']),
    ...giro(1500, 'osc/11/triangleLevel', 0.2, 500), ...giro(2500, 'osc/10/frequency', 5.8, 700)
  ] },
  'lazo-envolvente': { segundos: 5, gestos: [   // la envolvente que se dispara sola: su señal, a su disparo; una nota la arranca
    ...pon(300, { 'osc/1/frequency': 4.5, 'osc/1/sineLevel': 1, 'osc/1/pulseLevel': 1, 'env/1/mode': 0, 'env/1/attack': 1, 'env/1/decay': 3, 'env/1/sustain': 2, 'env/1/release': 3, 'env/1/signalLevel': 10, 'teclado/upper/gateLevel': 5, 'salida/1/power': true, 'salida/1/level': 6 }),
    ...pines(400, ['audio', 'osc/1/sineSaw', 'env/1'], ['audio', 'osc/1/triPulse', 'env/1'], ['audio', 'env/1', 'salida/1'], ['audio', 'env/1', 'env/1/disparo'], ['control', 'teclado/upper/gate', 'env/1/key']),
    ...nota(900, 'upper', 60, 100), ...giro(2200, 'osc/1/frequency', 3.5, 500), ...giro(3000, 'env/1/decay', 5, 300), ...giro(4000, 'osc/1/pulseLevel', 0, 400)
  ] },
  'lazo-muelle': { segundos: 5, gestos: [   // la reverberación que vuelve a su entrada, con golpes de ruido
    ...pon(300, { 'ruido/1/colour': 5, 'ruido/1/level': 8, 'env/1/mode': 2, 'env/1/attack': 0, 'env/1/decay': 3, 'env/1/sustain': 0, 'env/1/release': 2, 'env/1/signalLevel': 8, 'teclado/upper/gateLevel': 5, 'reverb/mix': 6, 'reverb/level': 6, 'salida/1/power': true, 'salida/1/level': 7 }),
    ...pines(400, ['audio', 'ruido/1', 'env/1'], ['audio', 'env/1', 'reverb'], ['audio', 'reverb', 'salida/1'], ['audio', 'reverb', 'reverb'], ['control', 'teclado/upper/gate', 'env/1/key']),
    ...nota(900, 'upper', 60, 200), ...nota(2000, 'upper', 60, 200), ...giro(2600, 'reverb/level', 8.5, 600), ...nota(3300, 'upper', 60, 200), ...giro(4000, 'reverb/mix', 9, 500)
  ] },
  'lazo-tres': { segundos: 4, gestos: [   // oscilador, envolvente y canal de salida, que vuelve a la frecuencia del oscilador
    ...pon(300, { 'osc/1/frequency': 5, 'osc/1/sineLevel': 0.8, 'env/1/mode': 2, 'env/1/attack': 3, 'env/1/decay': 5, 'env/1/sustain': 5, 'env/1/release': 5, 'env/1/signalLevel': 8, 'teclado/upper/gateLevel': 5, 'salida/3/power': true, 'salida/3/level': 7 }),
    ...pines(400, ['control', 'salida/3', 'osc/1/frequency'], ['audio', 'osc/1/sineSaw', 'env/1'], ['audio', 'env/1', 'salida/3'], ['control', 'teclado/upper/gate', 'env/1/key']),
    ...nota(900, 'upper', 60, 1200), ...giro(1500, 'osc/1/frequency', 4, 600), ...nota(2600, 'upper', 60, 900), ...giro(2900, 'salida/3/level', 5, 500)
  ] },
  'lazo-pone-y-quita': { segundos: 5, gestos: [   // dos osciladores en lazo, y el pin que lo cierra se quita y se pone; luego, el otro
    ...pon(300, { 'osc/10/frequency': 4.5, 'osc/10/sineLevel': 0.6, 'osc/12/frequency': 5.2, 'osc/12/sineLevel': 0.5, 'salida/1/power': true, 'salida/1/level': 7, 'salida/2/power': true, 'salida/2/level': 7 }),
    ...pines(400, ['control', 'osc/10/sineSaw', 'salida/1'], ['control', 'osc/12/sineSaw', 'salida/2'], ['control', 'osc/10/sineSaw', 'osc/12/frequency']),
    ...pin(1200, 'control', 'osc/12/sineSaw', 'osc/10/frequency'), ...pin(1900, 'control', 'osc/12/sineSaw', 'osc/10/frequency'), ...pin(2400, 'control', 'osc/12/sineSaw', 'osc/10/frequency'),
    ...pin(3000, 'control', 'osc/10/sineSaw', 'osc/12/frequency'), ...pin(3500, 'control', 'osc/10/sineSaw', 'osc/12/frequency'), ...pin(4200, 'control', 'osc/12/sineSaw', 'osc/10/frequency')
  ] }
};

/** Una demo, de punta a cabo: la toca el reproductor de sesiones. Lo que dura lo dice ella, y cuatro segundos para abrirse y para la cola. */
function demo(id) {
  const web = process.env.WEB ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../../src'), { duracion } = JSON.parse(readFileSync(path.join(web, `assets/demos/${id}.sesion.json`), 'utf8'));
  return { segundos: Math.ceil(duracion / 1000) + 4, suReloj: true, gestos: [[300, 'demo', id]] };
}

/** Dentro de la página: toca el guion, con el sonido a compás. */
export async function TOCAR({ gestos, bloques, cada }) {
  const L = window.__lleva, app = window._synthApp, espera = (ms) => L.calma(ms), avisa = (t, detail) => document.dispatchEvent(new CustomEvent(t, { detail }));
  const { mandosDe } = await import('/assets/js/sala/mandos.js'), { celdaDe } = await import('/assets/js/tutoriales/filas.js'), { pulsados } = await import('/assets/js/core/pulsados.js');
  await app.engine.ensureWorkletReady();
  L.parar();
  for (let i = 0; i < 150; i++) await L.paso({ sonido: false });   // tres segundos de página, que acabe lo de abrir
  const mandos = mandosDe(app), girando = [], partes = [], ms = () => L.b * 128000 / L.ctx.sampleRate, hechos = [];
  let empieza = false;   // una demo que se está abriendo
  const HACE = {
    async sonido(id) { avisa('synth:sonidos', { id }); await espera(500); },
    async demo(id) { avisa('synth:demos', { id }); await espera(3000); empieza = true; },
    tecla(cual, note, velocity) { avisa('synth:keyboardMIDI', { keyboardId: `keyboard-${cual}`, type: velocity ? 'noteon' : 'noteoff', note, velocity }); },
    gira(clave, hasta, dura) { const m = mandos.get(clave); if (!m) throw new Error(`no hay mando ${clave}`); girando.push({ m, clave, de: m.leer(), hasta, t0: ms(), dura }); },
    boton(cual) { pulsados.toque(`boton/${cual}`); hechos.push(`${cual}: por el paso ${app._sequencerModule.marcha.paso}`); },
    palanca(clave, v) { mandos.get(clave).poner(v); hechos.push(`${clave}: ${v}`); },
    pin(...cual) { const p = celdaDe(cual), m = cual[0] === 'audio' ? app.largeMatrixAudio : app.largeMatrixControl, b = p && m.getPinElement(p.r, p.c); if (!b) throw new Error(`no hay pin ${cual}`); const antes = b.classList.contains('active'); b.click(); hechos.push(`${cual.join(' ')}: ${antes ? 'quitado' : 'puesto'}`); }
  };
  const quedan = [...gestos].sort((a, b) => a[0] - b[0]);
  while (L.b < bloques) {
    while (quedan.length && quedan[0][0] <= ms()) { const [, que, ...a] = quedan.shift(); await HACE[que](...a); }
    for (const g of [...girando]) { const x = Math.min(1, (ms() - g.t0) / g.dura); g.m.poner(typeof g.hasta === 'number' ? g.de + (g.hasta - g.de) * x : g.hasta); avisa('synth:userInteraction'); if (x === 1) { girando.splice(girando.indexOf(g), 1); hechos.push(`${g.clave}: ${g.de} → ${g.m.leer()}`); } }
    // Al abrir un sonido la página lee de su base de datos, que no va con los relojes: se le deja sitio
    await L.paso({ ms: ms() < 2000 || empieza ? 15 : 4 });
    const parte = app.sesiones?.estado.parte ?? 0; if (parte !== (partes.at(-1)?.[0] ?? 0)) { partes.push([parte, L.b]); empieza = false; }
  }
  return { hechos, partes, errores: L.errores, canales: [L.canal(0), L.canal(1)], ordenes: window.__ordenes ?? window.__apunta?.ordenes, otros: window.__apunta?.otros };
}

/** Con `antes` y `conPagina`, lo que se mete antes de la web y lo que se hace al abrirla lo pone otro: motor/contexto.probar.mjs. */
export async function tocar(cual, conApuntador) {
  const { segundos, gestos } = GUIONES[cual], cada = 8, bloques = Math.ceil(segundos * 48000 / 128 / cada) * cada;
  const otro = conApuntador?.antes;
  const antes = { content: otro ? otro({ bloques, cada }) : `(${LLEVAR})(${JSON.stringify({ bloques, cada, azar: AZAR })});${conApuntador ? `(${APUNTAR})();` : ''}` };
  const { page, errores, cerrar } = await abrir({ antes, ...process.env.WEB && { web: path.resolve(process.env.WEB) }, ancho: 1000, alto: 600, almacen: { 'synthigme-efectos-forzados': 'performance', 'synthigme-ask-before-restore': 'false' } });
  try {
    await conApuntador?.conPagina?.(page, { bloques });
    // Si se queda parada, que lo diga, en vez de esperar para siempre
    let va = -1, quieta = 0, vigila;
    const parada = new Promise((_, mal) => { vigila = setInterval(async () => {
      const b = await Promise.race([page.evaluate(() => window.__lleva?.b ?? 0), new Promise(r => setTimeout(r, 15000, 'la página no contesta'))]).catch(e => e.message);
      if (process.env.CUENTA) console.error(`${new Date().toISOString().slice(11, 19)} bloque ${b} de ${bloques}`);
      quieta = b === va || typeof b === 'string' ? quieta + 1 : 0; va = b;
      if (quieta >= 6) mal(new Error(`la grabación lleva dos minutos parada: ${b} de ${bloques}`));
    }, 20000); });
    const r = await Promise.race([page.evaluate(TOCAR, { gestos, bloques, cada }), parada]).finally(() => clearInterval(vigila));
    // Del montaje, no del Synthi: src/ no trae el service worker, y aquí además va bloqueado
    const suyos = [...r.errores, ...errores.filter(e => !/status of 404|\[ServiceWorker\]/.test(e))];
    if (suyos.length) throw new Error(`la web falla: ${suyos.slice(0, 5).join('\n')}`);
    return { ...r, canales: r.canales.map(deBase64), texto: r.ordenes && [`motor 1 48000 ${bloques}`, ...r.ordenes].join('\n') };
  } finally { await cerrar(); }
}

/** Los dos canales que da el motor en C++ con esas órdenes. */
function elMotor(ordenes, sale) {
  const aqui = path.dirname(fileURLToPath(import.meta.url)), donde = path.dirname(sale), corre = (...a) => { const r = spawnSync(...a, { encoding: 'utf8' }); if (r.status !== 0 || r.stderr) throw new Error(`el motor: ${r.stderr || r.error || r.signal}`); };
  corre('bash', [path.join(aqui, '../compilar.sh'), 'lector', donde]); corre(path.join(donde, 'lector'), [ordenes, sale]);
  const b = readFileSync(sale), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), n = x.length / 2;
  return [x.subarray(0, n), x.subarray(n)];
}

/** Lo mismo, con el reloj del secuenciador de por medio */
async function porNiveles(cual, carpeta, con, deja) {
  const bien = [], dice = (que, dB, vale) => { console.log(`${que}: a ${dB.toFixed(2)} dB por segundo como mucho`); bien.push(vale); }, sin = (await tocar(cual, false)).canales; deja('sin', sin);
  let dB = porNivel(con.canales, sin); dice('la web sin apuntador, contra con él', dB, dB < NIVEL);
  const navegador = await chromium.launch();
  try {
    const otra = await repetir(con.texto, { navegador }); deja('repetida', otra);
    dB = porNivel(con.canales, otra); dice('repetida, contra la web', dB, dB < NIVEL);
    dB = porNivel(con.canales, await repetir(estropear(con.texto, 'quitar'), { navegador })); dice('estropeada (quitar una orden)', dB, dB > NIVEL);
  } finally { await navegador.close(); }
  dB = porNivel(con.canales, elMotor(path.join(carpeta, `${cual}.txt`), path.join(carpeta, `${cual}-motor.f32`))); dice('el motor, contra la web', dB, dB < NIVEL);
  console.log(`lo que da la web: ${JSON.stringify(niveles(con.canales).map(c => c.slice(1).map(v => +v.toFixed(1))))}`);
  return bien.every(Boolean);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , pide, carpeta, guardar] = process.argv, cual = pide?.replace(/^demo:/, '');
  if (cual !== pide) GUIONES[cual] = demo(cual);
  if (!GUIONES[cual] || !carpeta) { console.error(`node motor/apunta/grabar.mjs <${Object.keys(GUIONES).join('|')}> <carpeta> [--guardar]`); process.exit(2); }
  mkdirSync(carpeta, { recursive: true });
  const deja = (n, canales) => writeFileSync(path.join(carpeta, `${cual}-${n}.f32`), Buffer.concat(canales.map(c => Buffer.from(c.buffer))));
  const dice = (que, r) => { console.log(`${que}: ${r.dB.toFixed(1)} dB (pico ${r.pico.toFixed(4)}, ${r.distintas} muestras distintas${r.distintas ? `, desde el bloque ${r.desde}; la peor, en el ${r.bloque}` : ''})`); return r.dB; };
  const con = await tocar(cual, true); deja('con', con.canales); writeFileSync(path.join(carpeta, `${cual}.txt`), con.texto);
  console.log(con.hechos.join('\n')); console.log(`otros: ${JSON.stringify(con.otros)}`);
  if (con.partes.length) { console.log(`partes: ${JSON.stringify(con.partes)}`); writeFileSync(path.join(carpeta, `${cual}-partes.json`), JSON.stringify(con.partes)); }
  const g = leer(con.texto), gz = gzipSync(con.texto, { level: 9 });
  console.log(`${g.tandas.reduce((n, t) => n + t.ordenes.length, 0)} órdenes en ${g.tandas.length} tandas, ${con.texto.length} bytes (${gz.length} comprimidos)`);
  if (guardar === '--solo') process.exit();
  const guarda = () => { if (guardar === '--guardar') writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'grabaciones', `${cual}.txt.gz`), gz); };
  if (GUIONES[cual].suReloj) { if (await porNiveles(cual, carpeta, con, deja)) guarda(); else { console.error('NO PASA'); process.exitCode = 1; } process.exit(); }
  const sin = await tocar(cual, false); deja('sin', sin.canales);
  const suya = dice('la web sin apuntador, dos veces', comparar(sin.canales, (await tocar(cual, false)).canales)), seRepite = suya <= REGLA, bien = [];
  bien.push(dice('la web sin apuntador, contra con él', comparar(sin.canales, con.canales)) <= REGLA);
  const navegador = await chromium.launch();
  try {
    const otra = await repetir(con.texto, { navegador }); deja('repetida', otra);
    bien.push(dice('repetida, contra la web', comparar(con.canales, otra)) <= REGLA);
    for (const como of ['quitar', 'mover']) bien.push(dice(`estropeada (${como} una orden)`, comparar(con.canales, await repetir(estropear(con.texto, como), { navegador }))) > Math.max(REGLA, suya) + 10);
  } finally { await navegador.close(); }
  const motor = dice('el motor, contra la web', comparar(con.canales, elMotor(path.join(carpeta, `${cual}.txt`), path.join(carpeta, `${cual}-motor.f32`))));
  if (!seRepite) console.log(`AVISO, ni aprobado ni suspenso: la web no se repite a sí misma. El motor contra la web, ${motor.toFixed(1)} dB; la web contra la web, ${suya.toFixed(1)} dB. Lo que aprueba es el plan de pruebas: node --test tests/motor/sonidos.test.js`);
  else if (motor > -60) console.log(`AVISO: el motor se aparta de la web ${motor.toFixed(1)} dB, más de −60: mirar por qué`);
  if (seRepite && !bien.every(Boolean)) { console.error('NO PASA'); process.exit(1); }
  guarda();
}
