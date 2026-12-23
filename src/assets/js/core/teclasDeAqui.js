/**
 * Quién tiene cada tecla en este aparato: un dedo, el ratón, un teclado MIDI o
 * la retención de los modos Latch y Legato. La tecla baja con la primera mano y
 * sube con la última, como una de verdad con dos dedos encima. Y cuando una mano
 * desaparece sin soltar (se desenchufa el MIDI), se sueltan las suyas y solo esas.
 *
 * Las teclas llegan por el evento `synth:keyboardMIDI`:
 *   { keyboardId, type: 'noteon' | 'noteoff', note, velocity, mano }
 *   { type: 'soltartodo', mano }   todo lo de esa mano: 'midi/<aparato>/<canal>', 'midi/<aparato>' o 'midi'
 *
 * De la sala y del OSC se ocupa core/pulsados.js, con quien esto habla como una sola mano.
 *
 * @module core/teclasDeAqui
 */

/** clave ('tecla/<upper|lower>/<nota>') → manos que la tienen */
const manos = new Map();
const oyentes = new Set();
let escuchando = false;

const contar = (clave, velocidad) => { for (const fn of oyentes) fn(clave, velocidad); };

export function pulsarTecla(clave, velocidad, mano) {
  const suyas = manos.get(clave);
  if (suyas) { suyas.add(mano); return; }
  manos.set(clave, new Set([mano]));
  contar(clave, velocidad);
}

export function soltarTecla(clave, mano) {
  const suyas = manos.get(clave);
  if (!suyas?.delete(mano) || suyas.size) return;
  manos.delete(clave);
  contar(clave, 0);
}

/** @param {string} mano - ella y las que cuelguen de ella ('midi' suelta también 'midi/x/0') */
export function soltarMano(mano) {
  for (const [clave, suyas] of [...manos]) {
    for (const m of [...suyas]) if (m === mano || m.startsWith(`${mano}/`)) soltarTecla(clave, m);
  }
}

/** Las que están bajadas ahora. @returns {string[]} */
export const teclasBajadas = () => [...manos.keys()];

/**
 * @param {(clave: string, velocidad: number) => void} fn - con la velocidad al bajar, y con 0 al subir
 * @returns {() => void} para dejar de oír
 */
export function alCambiarTecla(fn) {
  oyentes.add(fn);
  escuchar();
  return () => oyentes.delete(fn);
}

function escuchar() {
  if (escuchando) return;
  escuchando = true;
  document.addEventListener('synth:keyboardMIDI', ({ detail }) => {
    const { keyboardId, type, note, velocity, mano = 'midi' } = detail;
    if (type === 'soltartodo') { soltarMano(mano); return; }
    // El pitch bend y los CC del mismo canal también pasan por aquí
    if (type !== 'noteon' && type !== 'noteoff') return;
    const clave = `tecla/${keyboardId === 'keyboard-upper' ? 'upper' : 'lower'}/${note}`;
    if (type === 'noteon' && velocity > 0) pulsarTecla(clave, velocity, mano);
    else soltarTecla(clave, mano);
  });
  document.addEventListener('midi:desconectado', ({ detail }) => soltarMano(`midi/${detail.deviceId}`));
}
