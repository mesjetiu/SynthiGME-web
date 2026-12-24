/**
 * Las filas y las columnas de las dos matrices, por su nombre: el mismo idioma que los mandos
 * (sala/mandos.js), para que un tutorial diga ['control', 'osc/10/sineSaw', 'osc/1/frequency'].
 *
 *   Lo que sale (filas)
 *     las dos      entrada/<1-8>   salida/<1-8>   osc/<n>/<sineSaw|triPulse>   env/<1-3>
 *     audio (5)    retorno/<1-4>   ruido/<1-2>   octava   lp|hp/<1-4>   anillo/<1-3>   reverb   eco
 *                  secuenciador/<key4|clock>
 *     control (6)  azar/<key|voltage1|voltage2>   seguidor/<1-2>   slew/<1-3>   pvc   invertor
 *                  teclado/<upper|lower>/<pitch|velocity|gate>   joystick/<left|right>/<x|y>
 *                  secuenciador/<voltageA-F|key1-4|clockRate>
 *   Adonde entra (columnas)
 *     las dos      salida/<1-8>   osciloscopio/<Y|X>
 *     audio (5)    reverb   eco   anillo/<1-3>/<a|b>   env/<1-3>   env/<1-3>/disparo   lp|hp/<1-4>   octava
 *                  osc/<n>/<sync|pulseWidth>   envio/<1-4>   frecuencimetro   pvc   seguidor/<1-2>
 *                  secuenciador/<clock|reset|forward|reverse|stop>
 *     control (6)  reverb/mix   eco/<mix|delay>   env/<n>/<key|delay|attack|decay|sustain|release>
 *                  lp|hp/<n>/frequency   osc/<n>/frequency   salida/<n>/level   slew/<n>   slew/<n>/rate
 *                  secuenciador/<voltageACE|voltageBDF|key>
 *
 * Los números de la serigrafía los pone el blueprint, nunca el tutorial.
 *
 * @module tutoriales/filas
 */

import { compilePanelBlueprintMappings } from '../core/blueprintMapper.js';
import panel5 from '../panelBlueprints/panel5.audio.blueprint.js';
import panel6 from '../panelBlueprints/panel6.control.blueprint.js';

const n = (x) => x.index + 1;
const deTeclado = (lado) => (x) => `teclado/${lado}/${x.output}`;

/** De cada clase de fila del blueprint, su nombre. */
const FILAS = {
  inputAmp: x => `entrada/${x.channel + 1}`,
  outputBus: x => `salida/${x.bus}`,
  treatmentReturn: x => `retorno/${n(x)}`,
  sequencer: x => `secuenciador/${x.output}`,
  noiseGen: x => `ruido/${n(x)}`,
  panel3Osc: x => `osc/${x.oscIndex + 1}/${x.channelId}`,
  octaveFilterBank: () => 'octava',
  filterLP: x => `lp/${n(x)}`,
  filterHP: x => `hp/${n(x)}`,
  envelopeShaper: x => `env/${n(x)}`,
  ringModulator: x => `anillo/${n(x)}`,
  reverberation: () => 'reverb',
  echo: () => 'eco',
  randomCV: x => `azar/${x.output}`,
  envelopeFollower: x => `seguidor/${n(x)}`,
  slewLimiter: x => `slew/${n(x)}`,
  invertorBuffer: () => 'invertor',
  keyboardUpper: deTeclado('upper'),
  keyboardLower: deTeclado('lower'),
  joystick: x => `joystick/${x.side}/${x.axis}`,
  pitchToVoltageConverter: () => 'pvc'
};

const deEnvolvente = (que) => (x) => `env/${n(x)}/${que}`;

/** Y de cada clase de columna. */
const COLUMNAS = {
  outputBus: x => `salida/${x.bus}`,
  oscilloscope: x => `osciloscopio/${x.channel}`,
  reverbInput: () => 'reverb',
  echoInput: () => 'eco',
  ringModInputA: x => `anillo/${n(x)}/a`,
  ringModInputB: x => `anillo/${n(x)}/b`,
  envelopeShaperSignalInput: x => `env/${n(x)}`,
  envelopeShaperTriggerInput: deEnvolvente('disparo'),
  filterLPInput: x => `lp/${n(x)}`,
  filterHPInput: x => `hp/${n(x)}`,
  octaveFilterBankInput: () => 'octava',
  oscSync: x => `osc/${x.oscIndex + 1}/sync`,
  oscPWM: x => `osc/${x.oscIndex + 1}/pulseWidth`,
  treatmentSendInput: x => `envio/${n(x)}`,
  frequencyMeterInput: () => 'frecuencimetro',
  pitchToVoltageConverterInput: () => 'pvc',
  envelopeFollowerInput: x => `seguidor/${n(x)}`,
  sequencerControl: x => `secuenciador/${x.controlType}`,
  reverbMixCV: () => 'reverb/mix',
  echoMixCV: () => 'eco/mix',
  echoDelayCV: () => 'eco/delay',
  envelopeShaperKeyCV: deEnvolvente('key'),
  envelopeShaperDelayCV: deEnvolvente('delay'),
  envelopeShaperAttackCV: deEnvolvente('attack'),
  envelopeShaperDecayCV: deEnvolvente('decay'),
  envelopeShaperSustainCV: deEnvolvente('sustain'),
  envelopeShaperReleaseCV: deEnvolvente('release'),
  filterLPCutoffCV: x => `lp/${n(x)}/frequency`,
  filterHPCutoffCV: x => `hp/${n(x)}/frequency`,
  oscFreqCV: x => `osc/${x.oscIndex + 1}/frequency`,
  outputLevelCV: x => `salida/${x.busIndex + 1}/level`,
  slewLimiterInput: x => `slew/${n(x)}`,
  slewLimiterControl: x => `slew/${n(x)}/rate`,
  invertorBufferInput: () => 'invertor',
  sequencerInput: x => `secuenciador/${x.inputType}`
};

/** nombre → { i: índice de la matriz, numero: el de la serigrafía } */
function indice(mapa, lista, campo, numero, nombres) {
  return new Map([...mapa].map(([i, x]) => [
    nombres[x.kind](x), { i, numero: lista.find(e => e[campo] === x)[numero] }
  ]));
}

function matriz(panel, blueprint) {
  const { sourceMap, destMap } = compilePanelBlueprintMappings(blueprint);
  return {
    panel,
    filas: indice(sourceMap, blueprint.sources, 'source', 'rowSynth', FILAS),
    columnas: indice(destMap, blueprint.destinations, 'dest', 'colSynth', COLUMNAS)
  };
}

export const MATRICES = Object.freeze({
  audio: matriz('panel-5', panel5),
  control: matriz('panel-6', panel6)
});

/**
 * El pin de una meta: su celda (índices de la matriz) y sus números, los de la serigrafía.
 * @returns {{matriz:string, panel:string, r:number, c:number, fila:number, columna:number}|null} null si no existe
 */
export function celdaDe([matriz, origen, destino]) {
  const m = MATRICES[matriz];
  const [f, c] = [m?.filas.get(origen), m?.columnas.get(destino)];
  return f && c ? { matriz, panel: m.panel, r: f.i, c: c.i, fila: f.numero, columna: c.numero } : null;
}

/** Los números de la serigrafía de una celda, o null si ahí no hay nada escrito. */
export function numerosDe(matriz, r, c) {
  const de = (mapa, i) => [...mapa.values()].find(x => x.i === i)?.numero;
  const { filas, columnas } = MATRICES[matriz];
  const [fila, columna] = [de(filas, r), de(columnas, c)];
  return fila === undefined || columna === undefined ? null : { fila, columna };
}
