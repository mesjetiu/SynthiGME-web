/**
 * Dónde está cada aparato del Synthi, para señalarlo entero: su panel y su caja, la de su blueprint. Los
 * nombres son los de los mandos (sala/mandos.js), sin el mando: 'osc/1', 'lp/2', 'osciloscopio'.
 *
 * @module tutoriales/modulos
 */

import panel1 from '../panelBlueprints/panel1.blueprint.js';
import panel2 from '../panelBlueprints/panel2.blueprint.js';
import panel3 from '../panelBlueprints/panel3.blueprint.js';
import panel4 from '../panelBlueprints/panel4.blueprint.js';
import panel7 from '../panelBlueprints/panel7.blueprint.js';
import { IDS_DE_PANEL, TODOS_LOS_PANELES } from '../utils/paneles.js';
import { PIEZAS_REGLETA } from '../utils/regletaMedidas.js';

/** Los siete paneles, por el número que llevan en el Synthi, y los cuatro de la regleta. */
export const PANELES = IDS_DE_PANEL;

function* todos() {
  for (const { id, ancho, alto } of TODOS_LOS_PANELES) yield [id, id, { x: 0, y: 0, w: ancho, h: alto }];
  // Lo que se toca de la regleta: 'llave', 'palanca' (PANEL LIGHTS) y 'caja', la del teclado
  for (const [nombre, { x, y, ancho, alto }] of Object.entries(PIEZAS_REGLETA)) yield [nombre, 'panel-d', { x, y, w: ancho, h: alto }];

  const { filters, envelopeShapers, ringModulators, reverberation, echo } = panel1.layout;
  for (const [id, { box }] of Object.entries(filters.modules)) yield [id.replace(/^f(lp|hp)(\d)$/, '$1/$2'), 'panel-1', box];
  for (const [id, { box }] of Object.entries(envelopeShapers.modules)) yield [`env/${id.at(-1)}`, 'panel-1', box];
  for (const [id, { box }] of Object.entries(ringModulators.modules)) yield [`anillo/${id.at(-1)}`, 'panel-1', box];
  yield ['reverb', 'panel-1', reverberation.box];
  yield ['eco', 'panel-1', echo.box];

  const p2 = { osciloscopio: 'oscilloscope', frecuencimetro: 'frequencyMeter', octava: 'octaveFilterBank', entrada: 'inputAmplifierLevel', envio: 'extTreatmentSend', retorno: 'extTreatmentReturn' };
  for (const [nombre, id] of Object.entries(p2)) yield [nombre, 'panel-2', panel2.layout[id].box];

  for (const [i, { box }] of panel3.oscillatorSlots.entries()) yield [`osc/${i + 1}`, 'panel-3', box];
  yield ['ruido/1', 'panel-3', panel3.layout.noise1.box];
  yield ['ruido/2', 'panel-3', panel3.layout.noise2.box];
  yield ['azar', 'panel-3', panel3.layout.randomCV.box];

  const p4 = {
    pvc: 'pitchVoltageConverter', 'seguidor/1': 'envelopeFollower1', 'seguidor/2': 'envelopeFollower2', 'teclado/upper': 'upperKeyboard',
    'teclado/lower': 'lowerKeyboard', 'slew/1': 'slewLimiter1', 'slew/2': 'slewLimiter2', 'slew/3': 'slewLimiter3',
    invertor: 'invertorBuffer'
  };
  for (const [nombre, id] of Object.entries(p4)) yield [nombre, 'panel-4', panel4.layout[id].box];
  for (const [i, box] of panel4.layout.voltmeters.boxes.entries()) yield [`voltimetro/${i + 1}`, 'panel-4', box];

  yield ['secuenciador/visor', 'panel-4', panel4.layout.sequencerEventTime.box];

  yield ['joystick/left', 'panel-output', panel7.layout.joystickLeft.box];
  yield ['joystick/right', 'panel-output', panel7.layout.joystickRight.box];
  yield ['secuenciador', 'panel-output', panel7.layout.sequencer.box];
  for (const [i, box] of panel7.layout.outputChannels.boxes.entries()) yield [`salida/${i + 1}`, 'panel-output', box];
}

const MODULOS = new Map([...todos()].map(([nombre, panel, { x, y, w, h }]) => [nombre, { panel, zona: { x, y, w, h } }]));

/**
 * Un aparato, un panel o varios aparatos juntos de un mismo panel.
 * @param {string|string[]} que
 * @returns {{panel:string, zona:{x:number,y:number,w:number,h:number}}|null} null si no existe, o si no van juntos
 */
export function moduloDe(que) {
  const partes = [que].flat().map(nombre => MODULOS.get(nombre));
  if (!partes.length || partes.some(p => !p || p.panel !== partes[0].panel)) return null;
  const min = (k) => Math.min(...partes.map(p => p.zona[k]));
  const max = (k, l) => Math.max(...partes.map(p => p.zona[k] + p.zona[l]));
  const [x, y] = [min('x'), min('y')];
  return { panel: partes[0].panel, zona: { x, y, w: max('x', 'w') - x, h: max('y', 'h') - y } };
}
