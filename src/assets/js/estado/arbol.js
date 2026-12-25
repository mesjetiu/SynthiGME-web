/**
 * Cómo está cada módulo del Synthi, contado desde las clavijas puestas. No mide sonido (haría falta un analizador en cada
 * módulo): dice lo que se sabe de cierto, y nada más. Un oscilador conectado con su nivel a cero figura en marcha.
 *
 * @module estado/arbol
 */

const varios = (n, cual) => Array.from({ length: n }, (_, i) => cual(i + 1));

/**
 * Los módulos de cada panel. `id`, el nombre de tutoriales/modulos.js, que es el que sabe dónde están; `nombre` y `datos`, su
 * rótulo; `duerme`, los suyos en core/dormancyManager.js (ninguno, si no los lleva)
 */
export const PANELES = [
  {
    panel: 1,
    modulos: [
      ...varios(4, n => ({ id: `lp/${n}`, nombre: 'matrix.source.filterLP', datos: { index: n }, duerme: [`filter-lp-${n}`] })),
      ...varios(4, n => ({ id: `hp/${n}`, nombre: 'matrix.source.filterHP', datos: { index: n }, duerme: [`filter-hp-${n}`] })),
      ...varios(3, n => ({ id: `env/${n}`, nombre: 'matrix.source.envelopeShaper', datos: { index: n }, duerme: [`envelope-shaper-${n}`] })),
      ...varios(3, n => ({ id: `anillo/${n}`, nombre: 'matrix.source.ringModulator', datos: { index: n }, duerme: [`ring-mod-${n}`] })),
      { id: 'reverb', nombre: 'matrix.source.reverberation', duerme: ['spring-reverb'] },
      { id: 'eco', nombre: 'matrix.source.echo', duerme: ['echo-adl'] }
    ]
  },
  {
    panel: 2,
    modulos: [
      { id: 'osciloscopio', nombre: 'estado.mod.scope', duerme: ['oscilloscope'] },
      { id: 'frecuencimetro', nombre: 'estado.mod.freqMeter', duerme: ['frequency-meter'] },
      { id: 'octava', nombre: 'matrix.source.octaveFilterBank', duerme: ['panel2-octave-filter-bank'] },
      { id: 'entrada', nombre: 'estado.mod.inputs', duerme: ['input-amplifiers'] },
      { id: 'envio', nombre: 'estado.mod.sends', duerme: varios(4, n => `treatment-send-${n}`) },
      { id: 'retorno', nombre: 'estado.mod.returns', duerme: varios(4, n => `treatment-return-${n}`) }
    ]
  },
  {
    panel: 3,
    modulos: [
      ...varios(12, n => ({ id: `osc/${n}`, nombre: 'estado.mod.osc', datos: { n }, duerme: [`osc-${n - 1}`] })),
      ...varios(2, n => ({ id: `ruido/${n}`, nombre: 'matrix.source.noiseGen', datos: { index: n }, duerme: [`noise-${n}`] })),
      { id: 'azar', nombre: 'estado.mod.random', duerme: ['random-cv'] }
    ]
  },
  {
    panel: 4,
    modulos: [
      { id: 'teclado/upper', nombre: 'estado.mod.kbUpper', duerme: ['keyboard-upper'] },
      { id: 'teclado/lower', nombre: 'estado.mod.kbLower', duerme: ['keyboard-lower'] },
      { id: 'pvc', nombre: 'estado.mod.pvc', duerme: ['pitch-to-voltage-converter'] },
      ...varios(2, n => ({ id: `seguidor/${n}`, nombre: 'matrix.source.envelopeFollower', datos: { index: n }, duerme: [`envelope-follower-${n}`] })),
      ...varios(3, n => ({ id: `slew/${n}`, nombre: 'matrix.source.slewLimiter', datos: { index: n }, duerme: [`slew-limiter-${n}`] })),
      { id: 'invertor', nombre: 'matrix.source.invertorBuffer', duerme: ['invertor-buffer'] }
    ]
  },
  {
    panel: 7,
    modulos: [
      { id: 'joystick/left', nombre: 'estado.mod.joyLeft', duerme: ['joystick-left'] },
      { id: 'joystick/right', nombre: 'estado.mod.joyRight', duerme: ['joystick-right'] },
      { id: 'secuenciador', nombre: 'estado.mod.sequencer', duerme: ['sequencer'] },
      ...varios(8, n => ({ id: `salida/${n}`, nombre: 'matrix.source.outputBus', datos: { bus: n }, duerme: [`output-channel-${n}`] }))
    ]
  }
];

/** Los nombres que lleva cada módulo en las filas y en las columnas de la matriz; con número, los que son varios. */
const FAMILIAS = [
  [/^filterLP/, 'lp', true], [/^filterHP/, 'hp', true], [/^envelopeShaper/, 'env', true], [/^ringMod/, 'anillo', true],
  [/^reverb/, 'reverb'], [/^echo/, 'eco'], [/^oscilloscope$/, 'osciloscopio'], [/^frequencyMeter/, 'frecuencimetro'],
  [/^octaveFilterBank/, 'octava'], [/^inputAmp$/, 'entrada'], [/^treatmentSend/, 'envio'], [/^treatmentReturn$/, 'retorno'],
  [/^(panel3Osc|oscFreqCV|oscPWM|oscSync)$/, 'osc', true], [/^noiseGen$/, 'ruido', true], [/^randomCV$/, 'azar'],
  [/^keyboardUpper$/, 'teclado/upper'], [/^keyboardLower$/, 'teclado/lower'], [/^pitchToVoltageConverter/, 'pvc'],
  [/^envelopeFollower/, 'seguidor', true], [/^slewLimiter/, 'slew', true], [/^invertorBuffer/, 'invertor'],
  [/^sequencer/, 'secuenciador'], [/^output(Bus|LevelCV)$/, 'salida', true]
];

/** De qué módulo es una fila o una columna de la matriz. @returns {string|null} */
export function moduloDeClavija(d) {
  if (!d?.kind) return null;
  if (d.kind === 'joystick') return `joystick/${d.side === 'right' ? 'right' : 'left'}`;
  const [, id, numerado] = FAMILIAS.find(([kind]) => kind.test(d.kind)) ?? [];
  if (!id) return null;
  return numerado ? `${id}/${d.bus ?? (d.oscIndex ?? d.busIndex ?? d.index ?? 0) + 1}` : id;
}

/** Por donde entra lo que el módulo trata, y no lo que lo gobierna. */
const SENAL = /^(filter[LH]PInput|reverbInput|echoInput|ringModInput[AB]|octaveFilterBankInput|envelopeShaperSignalInput|slewLimiterInput|envelopeFollowerInput|invertorBufferInput|pitchToVoltageConverterInput|treatmentSendInput|frequencyMeterInput|oscilloscope|outputBus)$/;
/** Los que sin señal a la entrada no dan nada; los demás la hacen ellos o viene de fuera. */
const TRATA = /^(lp|hp|anillo|seguidor|slew|salida)\/|^(reverb|eco|octava|pvc|invertor|envio|frecuencimetro|osciloscopio)$/;

/** Las clavijas puestas en una matriz. @returns {{ source: object, dest: object }[]} */
export function clavijasDe({ connections, sourceMap, destMap } = {}, audio = false) {
  return Object.keys(connections ?? {}).flatMap((clave) => {
    const [fila, columna] = clave.split(':').map(Number);
    const [source, dest] = [sourceMap?.get(fila), destMap?.get(columna)];
    return source && dest ? [{ source, dest, audio }] : [];
  });
}

/**
 * @typedef {'duerme'|'suelto'|'sinSenal'|'cerrado'|'marcha'} Estado
 *   duerme: no gasta, que nadie lo usa · suelto: sin clavijas · sinSenal: conectado, y no le llega nada que tratar ·
 *   cerrado: un canal de salida al que le llega algo, apagado o a cero · marcha: conectado y con de dónde sacar
 */

/**
 * @param {object} synthi
 * @param {{ source: object, dest: object, audio?: boolean }[]} synthi.clavijas - `audio`, las del panel 5
 * @param {(id: string) => boolean} synthi.duerme - por el nombre de core/dormancyManager.js
 * @param {{ encendido: boolean, nivel: number }[]} synthi.canales - los ocho de salida
 * @returns {{ paneles: { panel: number, enMarcha: number, modulos: object[] }[], salen: number[], cerrados: number[] }}
 *   de cada módulo, `estado`, `entra` y `sale` (`{ clavija, modulo }`: lo del otro lado) y `llega`, los canales a los que llega su señal
 */
export function arbolDe({ clavijas, duerme, canales }) {
  const cables = clavijas.map(c => ({ ...c, de: moduloDeClavija(c.source), a: moduloDeClavija(c.dest), senal: SENAL.test(c.dest.kind) }))
    .filter(c => c.de && c.a);

  // Qué clavijas llevan algo: las de quien lo hace, y desde ahí, las de quien lo recibe
  const conSenal = new Set();
  const da = ({ de, audio }) => (!TRATA.test(de) && !(audio && de.startsWith('env/'))) || conSenal.has(de);
  for (let antes = -1; antes !== conSenal.size;) {
    antes = conSenal.size;
    for (const c of cables) {
      if (!c.senal || !da(c)) continue;
      // El modulador en anillo multiplica: con una sola entrada no da nada
      const otra = { ringModInputA: 'ringModInputB', ringModInputB: 'ringModInputA' }[c.dest.kind];
      if (!otra || cables.some(d => d.a === c.a && d.dest.kind === otra && da(d))) conSenal.add(c.a);
    }
  }

  const cerrado = (n) => {
    const { encendido, nivel } = canales[n - 1];
    return !encendido || (!nivel && !cables.some(c => c.dest.kind === 'outputLevelCV' && c.a === `salida/${n}`));
  };

  const canalesDe = (id) => {
    const vistos = new Set([id]);
    for (const m of vistos) for (const c of cables) if (c.de === m && c.senal && da(c)) vistos.add(c.a);
    vistos.delete(id);
    return [...vistos].filter(m => m.startsWith('salida/')).map(m => Number(m.slice(7))).sort((a, b) => a - b);
  };

  const estadoDe = ({ id, duerme: suyos }, entra, sale) => {
    if (suyos.length && suyos.every(duerme)) return 'duerme';
    if (!entra.length && !sale.length) return 'suelto';
    const soloTrata = TRATA.test(id) || (id.startsWith('env/') && sale.length > 0 && sale.every(c => c.audio));
    if (soloTrata && !conSenal.has(id)) return 'sinSenal';
    if (id.startsWith('salida/') && cerrado(Number(id.slice(7)))) return 'cerrado';
    return 'marcha';
  };

  const paneles = PANELES.map(({ panel, modulos }) => {
    const suyos = modulos.map((m) => {
      const [entra, sale] = [cables.filter(c => c.a === m.id), cables.filter(c => c.de === m.id)];
      return {
        ...m,
        estado: estadoDe(m, entra, sale),
        entra: entra.map(c => ({ clavija: c.source, por: c.dest, modulo: c.de })),
        sale: sale.map(c => ({ clavija: c.dest, modulo: c.a })),
        llega: canalesDe(m.id)
      };
    });
    return { panel, modulos: suyos, enMarcha: suyos.filter(m => m.estado !== 'duerme' && m.estado !== 'suelto').length };
  });
  const oidos = varios(8, n => n).filter(n => conSenal.has(`salida/${n}`));
  return { paneles, salen: oidos.filter(n => !cerrado(n)), cerrados: oidos.filter(cerrado) };
}

/** Lo que queda libre al lado de la ventana, para llevar allí la vista: el mayor de los cuatro lados. */
export function libreAlLado({ x, y, w, h }, v) {
  const lados = [
    { x, y, w: v.x - x, h }, { x: v.x + v.w, y, w: x + w - v.x - v.w, h },
    { x, y, w, h: v.y - y }, { x, y: v.y + v.h, w, h: y + h - v.y - v.h }
  ];
  const cabe = (l) => Math.min(l.w, l.h);
  return lados.reduce((a, b) => (cabe(b) > cabe(a) ? b : a));
}
