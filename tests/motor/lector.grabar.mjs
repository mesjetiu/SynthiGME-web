#!/usr/bin/env node
// Graba, con motor/apunta/grabar.mjs, los casos cortos del lector, solo con módulos que ya están en C++:
//   ruidos     dos voces y dos ruidos, con notas y mandos girando
//   filtros    el paso bajo, el paso alto y el banco de octavas, con los mandos y el corte moviéndose, notas, y pines quitados (se duermen) y puestos
//   node tests/motor/lector.grabar.mjs <carpeta> [ruidos|filtros]      deja su .txt y los .f32, y hace las comparaciones de grabar.mjs
// Su guion se le añade al cargarlo, para no tocar lo que hay en apunta/.
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const MIOS = `ruidos: { segundos: 4.5, gestos: [
  [300, 'sonido', 'dos-voces'], ...pin(1000, 'audio', 'ruido/1', 'env/1'), ...pin(1050, 'audio', 'ruido/2', 'env/2'), ...giro(1100, 'ruido/1/level', 8, 150), ...giro(1150, 'ruido/2/level', 7, 150),
  ...nota(1500, 'lower', 48, 1300, 90), ...nota(1800, 'upper', 64, 1200, 110), ...giro(1900, 'ruido/1/colour', 9), ...giro(2100, 'osc/1/frequency', 5.5), ...giro(2350, 'ruido/2/colour', 2), ...giro(2500, 'salida/1/pan', -0.6, 300),
  ...pin(2900, 'audio', 'ruido/1', 'env/1'), ...giro(3100, 'salida/2/level', 5, 300), ...nota(3300, 'upper', 71, 700, 60), ...nota(3450, 'lower', 43, 700, 127), ...pin(3700, 'audio', 'ruido/1', 'env/1')
] },
filtros: { segundos: 5, gestos: [
  ...pon(300, { 'osc/1/frequency': 4.6, 'osc/1/sawtoothLevel': 0.8, 'osc/10/frequency': 2, 'osc/10/sineLevel': 0.3, 'ruido/1/colour': 5, 'ruido/1/level': 8,
    'lp/1/frequency': 4.5, 'lp/1/response': 2, 'lp/1/level': 8, 'hp/1/frequency': 5.5, 'hp/1/response': 3, 'hp/1/level': 7, 'lp/2/frequency': 4, 'lp/2/response': 9, 'lp/2/level': 6,
    'env/1/mode': 2, 'env/1/attack': 0, 'env/1/decay': 3, 'env/1/sustain': 5, 'env/1/release': 2, 'env/1/signalLevel': 8, 'teclado/upper/gateLevel': 5,
    'salida/1/power': true, 'salida/1/level': 7, 'salida/2/power': true, 'salida/2/level': 7, 'salida/2/pan': 0.5, 'salida/3/power': true, 'salida/3/level': 7, 'salida/3/pan': -0.5 }),
  ...pines(400, ['audio', 'osc/1/sineSaw', 'lp/1'], ['audio', 'lp/1', 'salida/1'], ['audio', 'ruido/1', 'hp/1'], ['audio', 'hp/1', 'salida/2'], ['audio', 'osc/1/sineSaw', 'octava'], ['audio', 'ruido/1', 'octava'], ['audio', 'octava', 'salida/3'], ['control', 'osc/10/sineSaw', 'lp/1/frequency'],
    ['audio', 'osc/1/sineSaw', 'env/1'], ['audio', 'env/1', 'lp/2'], ['control', 'teclado/upper/gate', 'env/1/key']),   // las notas, al segundo paso bajo, que además oscila
  ...nota(1400, 'upper', 60, 200), ...nota(2500, 'upper', 60, 300), ...nota(4300, 'upper', 60, 200),
  ...giro(1000, 'lp/1/frequency', 6.5, 500), ...giro(1200, 'octava/1', 2, 300), ...giro(1300, 'octava/5', 4, 300), ...giro(1500, 'hp/1/frequency', 3.5, 500), ...giro(1700, 'lp/1/response', 8, 300), ...giro(1900, 'octava/8', 0, 200),
  ...pines(2100, ['audio', 'lp/2', 'salida/1']), ...giro(2300, 'lp/2/frequency', 5.5, 400), ...giro(2400, 'hp/1/response', 9, 300), ...giro(2600, 'octava/5', 10, 300),
  ...pines(2900, ['audio', 'octava', 'salida/3'], ['audio', 'lp/1', 'salida/1']), ...giro(3000, 'octava/3', 5, 200), ...giro(3100, 'lp/1/frequency', 4, 200), ...pines(3500, ['audio', 'octava', 'salida/3'], ['audio', 'lp/1', 'salida/1']),
  ...giro(3800, 'octava/1', 9, 200), ...giro(4000, 'lp/2/level', 2, 300), ...giro(4200, 'hp/1/level', 9, 300)
] },`;
const GRABAR = new URL('../../motor/apunta/grabar.mjs', import.meta.url).href, ANTES = 'export const GUIONES = {';
registerHooks({
  load(url, contexto, sigue) {
    const r = sigue(url, contexto);
    if (url !== GRABAR) return r;
    const texto = String(r.source instanceof Uint8Array ? Buffer.from(r.source) : r.source);
    if (!texto.includes(ANTES)) throw new Error('grabar.mjs ha cambiado: no se encuentra GUIONES');
    return { ...r, source: texto.replace(ANTES, () => `${ANTES} ${MIOS}`) };
  }
});
process.argv = [process.argv[0], fileURLToPath(GRABAR), process.argv[3] ?? 'ruidos', process.argv[2]];
await import(GRABAR);
