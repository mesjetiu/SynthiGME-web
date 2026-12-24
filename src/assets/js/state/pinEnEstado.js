/** Dónde guardan los patches cada matriz. */
const MATRICES = { audio: 'matrixAudio', control: 'matrixControl' };

/**
 * Pone, cambia o quita (null) un pin en un patch, sin tocar la matriz de la pantalla.
 * @param {object} estado
 * @param {{ matriz: 'audio'|'control', r: number, c: number }} pin
 * @param {string|null} valor - color
 */
export function ponerPinEnEstado(estado, { matriz: nombre, r, c }, valor) {
  const matriz = estado.modules?.[MATRICES[nombre]];
  if (!matriz) return;
  matriz.connections = matriz.connections.filter(p => p[0] !== r || p[1] !== c);
  if (valor !== null) matriz.connections.push([r, c, valor]);
  matriz.connections.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
