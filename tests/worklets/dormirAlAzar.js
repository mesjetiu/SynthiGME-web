/**
 * Pines y mandos al azar, con semilla, sobre el Synthi entero de motorDeAudio.js: lo que hace falta para comprobar que dormir los módulos no se nota.
 * Lo usan dormirAlAzar.test.js (pocas semillas) y design/coste/dormir_al_azar.mjs (las que se quieran).
 */
import { synthiQueSuena } from '../mocks/motorDeAudio.js';
import { handlePanel5AudioToggle, handlePanel6ControlToggle } from '../../src/assets/js/panelRouting.js';
import { compilePanelBlueprintMappings } from '../../src/assets/js/core/blueprintMapper.js';
import panel5 from '../../src/assets/js/panelBlueprints/panel5.audio.blueprint.js';
import panel6 from '../../src/assets/js/panelBlueprints/panel6.control.blueprint.js';

export const MATRICES = [panel5, panel6].map(p => compilePanelBlueprintMappings(p));
const N = (n) => Array.from({ length: n }, (_, i) => i + 1);

export function dado(semilla) {
  let s = semilla >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { r, de: (l) => l[Math.floor(r() * l.length)], hasta: (n) => Math.floor(r() * n) };
}

/** El módulo, con el nombre que le da el gestor. Escrito aparte a propósito: si el gestor se olvida de uno, aquí no. */
export function duerme({ kind, oscIndex, index = 0, bus, busIndex, side }) {
  const i = index + 1;
  const [, nombre] = [
    [/^(panel3Osc|osc[A-Z])/, `osc-${oscIndex}`], [/^noiseGen/, `noise-${i}`], [/^randomCV/, 'random-cv'], [/^keyboardUpper/, 'keyboard-upper'], [/^keyboardLower/, 'keyboard-lower'],
    [/^filterLP/, `filter-lp-${i}`], [/^filterHP/, `filter-hp-${i}`], [/^reverb/, 'spring-reverb'], [/^echo/, 'echo-adl'], [/^octaveFilterBank/, 'panel2-octave-filter-bank'], [/^ringMod/, `ring-mod-${i}`],
    [/^inputAmp/, 'input-amplifiers'], [/^oscilloscope/, 'oscilloscope'], [/^outputBus/, `output-channel-${bus}`], [/^outputLevelCV/, `output-channel-${busIndex + 1}`], [/^joystick/, `joystick-${side}`],
    [/^sequencer/, 'sequencer'], [/^pitchToVoltageConverter/, 'pitch-to-voltage-converter'], [/^treatmentSend/, `treatment-send-${i}`], [/^treatmentReturn/, `treatment-return-${i}`],
    [/^frequencyMeter/, 'frequency-meter'], [/^slewLimiter/, `slew-limiter-${i}`], [/^envelopeFollower/, `envelope-follower-${i}`], [/^envelopeShaper/, `envelope-shaper-${i}`], [/^invertorBuffer/, 'invertor-buffer']
  ].find(([re]) => re.test(kind)) ?? [null, null];
  return nombre;
}

/** Unos pines al azar que hacen cadenas: lo que acaba de entrar en un módulo suele salir de él. Sin repetir. [matriz 0|1, fila, columna] */
export function pinesAlAzar(d, cuantos) {
  const puestos = new Map();
  let sigue = null;
  while (puestos.size < cuantos) {
    let m = d.r() < 0.62 ? 0 : 1, filas = [...MATRICES[m].sourceMap];
    if (sigue && d.r() < 0.7) {
      const suyas = MATRICES.flatMap(({ sourceMap }, k) => [...sourceMap].filter(([, f]) => duerme(f) === sigue).map(([r]) => [k, r]));
      if (suyas.length) { const [k, r] = d.de(suyas); m = k; filas = [[r]]; }
    }
    const [r] = d.de(filas), columnas = [...MATRICES[m].destMap];
    const salidas = columnas.filter(([, c]) => c.kind === 'outputBus');
    const [c, destino] = d.r() < 0.25 ? d.de(salidas) : d.de(columnas);
    puestos.set(`${m}:${r}:${c}`, [m, r, c]);
    sigue = duerme(destino);
  }
  return [...puestos.values()];
}

const MANDOS = [
  ...N(12).flatMap(n => ['frequency', 'sineLevel', 'sawtoothLevel', 'triangleLevel', 'pulseLevel', 'pulseWidth', 'sineSymmetry'].map(k => [`osc/${n}/${k}`, k === 'frequency' ? 10 : 1])),
  ...N(4).flatMap(n => ['lp', 'hp'].flatMap(f => ['frequency', 'response', 'level'].map(k => [`${f}/${n}/${k}`, 10]))),
  ...N(3).flatMap(n => [...['attack', 'decay', 'sustain', 'release', 'signalLevel'].map(k => [`env/${n}/${k}`, 10]), [`anillo/${n}/level`, 10], [`slew/${n}/rate`, 10]]),
  ...N(8).flatMap(n => [[`salida/${n}/level`, 10], [`octava/${n}`, 10]]),
  ...N(2).flatMap(n => [[`ruido/${n}/level`, 10], [`ruido/${n}/colour`, 10], [`seguidor/${n}/level`, 10]]),
  ...['reverb/mix', 'reverb/level', 'eco/mix', 'eco/delay', 'eco/feedback', 'eco/level', 'azar/mean', 'azar/variance', 'azar/voltage1', 'azar/voltage2', 'azar/key', 'invertor/gain', 'invertor/offset', 'pvc/range',
    'teclado/upper/pitchSpread', 'teclado/lower/velocityLevel', 'joystick/left/rangeX', 'joystick/right/rangeY', 'secuenciador/clockRate'].map(k => [k, 10]),
  ...['left', 'right'].flatMap(l => ['x', 'y'].map(e => [`joystick/${l}/${e}`, 1]))
];
/** Los niveles, altos: van en decibelios, y con cualquiera de la mitad de abajo no sonaría casi ninguna semilla. */
export const mandoAlAzar = (d) => { const [k, tope] = d.de(MANDOS), v = d.r(); return [k, Math.round((/level$/i.test(k) ? 0.6 + 0.4 * v : v) * tope * 100) / 100]; };

const callada = async (f) => { const c = console.log; console.log = () => {}; try { return await f(); } finally { console.log = c; } };

/** Un Synthi con sus pines por casilla y no por nombre. `duerme: false`, con el sistema apagado. */
export async function synthi({ duerme: si = true, ...opciones } = {}) {
  const s = await synthiQueSuena({ azarPropio: true, ...opciones });
  s.reposo._enabled = si;
  await callada(() => s.reposo.flushPendingUpdate());
  s.app._sequencerModule.setSwitch?.('runClock', true);
  s.entra = N(8).map(() => { const k = s.ctx.createConstantSource(); k.offset.value = 0.05; k.start(); return k; });
  s.app._ensureSystemAudioInput = async () => { s.entra.forEach((k, i) => k.connect(s.app.inputAmplifiers.getInputNode(i))); };
  s.casilla = (m, r, c, poner = true) => callada(async () => {
    const bien = await [handlePanel5AudioToggle, handlePanel6ControlToggle][m](r, c, poner, null, s.app);
    s.reposo.flushPendingUpdate();
    return bien;
  });
  s.mando = (k, v) => callada(() => s.poner(k, v));
  return s;
}

/** Lo que queda puesto en cada módulo —dormido o no, y adónde va cada parámetro—, para comparar dos Synthis. */
export function huella(s) {
  const dice = {}, vistos = new Set([s.ctx, s.engine]);
  const final = (p) => +(p.eventos.at(-1)?.v ?? p.meta?.v ?? p.actual).toPrecision(6);
  const mirar = (x, ruta, hondo) => {
    if (!x || typeof x !== 'object' || vistos.has(x) || hondo > 6 || ArrayBuffer.isView(x)) return;
    vistos.add(x);
    if (typeof x._isDormant === 'boolean') dice[`${ruta} dormido`] = x._isDormant;
    // Un oscilador dormido guarda el último nivel que le hayan mandado, y no suena: al despertar se le ponen todos
    if (x.multiOsc && x._isDormant) { dice[`${ruta} worklet`] = x.multiOsc.procesador.dormant; return; }
    if (x.eventos && 'automationRate' in x) { dice[ruta] = final(x); return; }
    if (x.context === s.ctx) {
      if (x.procesador) dice[`${ruta} worklet`] = !!(x.procesador.dormant || x.procesador._dormant || x.procesador.dormido);
      for (const [k, p] of x.parameters ?? []) dice[`${ruta}.${k}`] = final(p);
      for (const k of ['gain', 'offset', 'frequency', 'Q']) if (x[k]?.eventos) dice[`${ruta}.${k}`] = final(x[k]);
      return;
    }
    if (typeof x.late === 'boolean') dice[`${ruta} late`] = x.late;
    for (const [k, v] of x instanceof Map ? x : Object.entries(x)) if (!/^(engine|dormancyManager|context|config|panel|nodo|destino|origen|fuente)$/.test(String(k))) mirar(v, `${ruta}/${String(k)}`, hondo + 1);
  };
  const pines = /^_panel[36]Routing$/;
  mirar(s.engine.outputBuses, 'salidas', 0);
  for (const [k, v] of Object.entries(s.app)) if (k !== 'engine' && k !== 'dormancyManager' && !pines.test(k)) mirar(v, k, 0);
  // Los pines, al final: sus dos puntas ya están dichas, y queda la ganancia
  for (const [k, v] of Object.entries(s.app)) if (pines.test(k)) mirar(v.connections, k, 0);
  return dice;
}

/** Lo que se oye y lo que se ve: altavoces, osciloscopio, frecuencímetro y envíos. */
export function oir(s, segundos) {
  const { app } = s, puntos = { };
  const pon = (k, m) => { const n = m?.getInputNode?.(); if (n?._al_dia) puntos[k] = n; };
  pon('frecuencímetro', app._frequencyMeterModule);
  if (app.oscilloscope?.inputX) puntos.visorX = app.oscilloscope.inputX;
  if (app.oscilloscope?.inputY) puntos.visorY = app.oscilloscope.inputY;
  app._treatmentSendModules.forEach((m, i) => pon(`envío ${i + 1}`, m));
  return s.ctx.pasar(segundos, puntos);
}
