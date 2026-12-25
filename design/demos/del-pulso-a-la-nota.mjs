/**
 * Del pulso a la nota. La primera envolvente se repite sola y no abre nada: es ella la que suena. Despacio son golpes, que
 * hacen sonar un filtro a punto de oscilar; deprisa se funden en un tono. Va a la matriz de audio por el canal 3, que no
 * sale a los altavoces, como en «motor» y «pizzicato» (sonidos/catalogo.js). Nada de azar: suena siempre igual.
 */
import { Partitura, canal, de, hz, lento, recto } from './partitura.mjs';

const p = new Partitura('del-pulso-a-la-nota');

// ─── Montaje ───
p.poner(0, {
  ...de('env/1', { mode: 1, delay: 0, attack: 0.3, decay: 6.2, sustain: 0, release: 5.4, envelopeLevel: 4 }),
  'salida/3/level': 9, 'salida/3/power': false,
  ...de('lp/1', { frequency: 2.6, response: 5, level: 7 }), ...de('hp/1', { frequency: 6, response: 4.6, level: 0 }),
  ...de('osc/1', { frequency: hz(180), sineLevel: 1 }), 'anillo/1/level': 0,
  ...de('osc/10', { range: 'lo', frequency: lento(0.11), triangleLevel: 0 }),
  ...de('eco', { delay: 5.5, mix: 5, feedback: 4, level: 0 }), ...de('reverb', { mix: 5, level: 3 }),
  ...canal(1, 7, -0.25), ...canal(2, 7, 0.35)
});
for (const pin of [
  ['control', 'env/1', 'salida/3'], ['audio', 'salida/3', 'lp/1'], ['audio', 'salida/3', 'hp/1'],
  ['audio', 'salida/3', 'anillo/1/a'], ['audio', 'osc/1/sineSaw', 'anillo/1/b'], ['control', 'osc/10/triPulse', 'lp/1/frequency'],
  ['audio', 'lp/1', 'salida/1'], ['audio', 'lp/1', 'reverb'], ['audio', 'reverb', 'salida/2'],
  ['audio', 'hp/1', 'eco'], ['audio', 'anillo/1', 'eco'], ['audio', 'anillo/1', 'salida/2'], ['audio', 'eco', 'salida/1'], ['audio', 'eco', 'salida/2']
]) p.pin(0, ...pin);

// ─── 1. El latido ───
p.parte(0).gesto(5, 11, 'lp/1/frequency', 3.4).gesto(11, 15, 'lp/1/frequency', 2.8);

// ─── 2. Se acelera hasta que los golpes no se pueden contar ───
p.parte(15).gesto(15, 34, 'env/1/decay', 1.6, recto).gesto(15, 34, 'env/1/release', 1.2, recto)
  .gesto(22, 34, 'lp/1/frequency', 5).gesto(26, 34, 'lp/1/response', 3.5);

// ─── 3. La nota: cada mando de la envolvente la afina ───
p.parte(34).gesto(37, 39, 'env/1/decay', 0.8).gesto(42, 43.5, 'env/1/decay', 1.3).gesto(45, 47, 'env/1/decay', 0.4)
  .gesto(36, 46, 'lp/1/frequency', 6.6).gesto(40, 48, 'osc/10/triangleLevel', 0.6);

// ─── 4. El anillo la vuelve metal, con el eco detrás ───
p.parte(50).gesto(50, 55, 'anillo/1/level', 7).gesto(50, 56, 'eco/level', 6).gesto(51, 57, 'lp/1/level', 5)
  .gesto(56, 64, 'osc/1/frequency', hz(620)).gesto(65, 71, 'osc/1/frequency', hz(95)).gesto(60, 66, 'hp/1/level', 6)
  .gesto(66, 72, 'env/1/decay', 1.5);

// ─── 5. Se deshace: la nota vuelve a ser golpes ───
p.parte(73).gesto(73, 90, 'env/1/decay', 6.4, recto).gesto(73, 90, 'env/1/release', 5.6, recto)
  .gesto(75, 84, 'lp/1/frequency', 3.2).gesto(75, 84, 'osc/10/triangleLevel', 0).gesto(78, 86, 'lp/1/response', 5).gesto(78, 88, 'lp/1/level', 7)
  .gesto(82, 91, 'hp/1/level', 0).gesto(84, 94, 'anillo/1/level', 0);

// ─── 6. El latido del principio, que se va ───
p.parte(92).gesto(92, 98, 'lp/1/frequency', 2.6).gesto(94, 100, 'eco/level', 0).gesto(99, 107.5, 'salida/1/level', 0).gesto(99, 107.5, 'salida/2/level', 0);

export default p.sesion({ nombre: 'Del pulso a la nota', fecha: '2026-12-25T12:00:00.000Z', duracion: 108 });
