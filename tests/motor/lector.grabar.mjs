#!/usr/bin/env node
// Graba, con motor/apunta/grabar.mjs, el caso corto del lector: dos voces y dos ruidos, solo con módulos que ya están en C++, con notas y mandos girando.
//   node tests/motor/lector.grabar.mjs <carpeta>      deja ruidos.txt y los .f32, y hace las comparaciones de grabar.mjs
// Su guion se le añade al cargarlo, para no tocar lo que hay en apunta/.
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const RUIDOS = `ruidos: { segundos: 4.5, gestos: [
  [300, 'sonido', 'dos-voces'], ...pin(1000, 'audio', 'ruido/1', 'env/1'), ...pin(1050, 'audio', 'ruido/2', 'env/2'), ...giro(1100, 'ruido/1/level', 8, 150), ...giro(1150, 'ruido/2/level', 7, 150),
  ...nota(1500, 'lower', 48, 1300, 90), ...nota(1800, 'upper', 64, 1200, 110), ...giro(1900, 'ruido/1/colour', 9), ...giro(2100, 'osc/1/frequency', 5.5), ...giro(2350, 'ruido/2/colour', 2), ...giro(2500, 'salida/1/pan', -0.6, 300),
  ...pin(2900, 'audio', 'ruido/1', 'env/1'), ...giro(3100, 'salida/2/level', 5, 300), ...nota(3300, 'upper', 71, 700, 60), ...nota(3450, 'lower', 43, 700, 127), ...pin(3700, 'audio', 'ruido/1', 'env/1')
] },`;
const GRABAR = new URL('../../motor/apunta/grabar.mjs', import.meta.url).href, ANTES = 'export const GUIONES = {';
registerHooks({
  load(url, contexto, sigue) {
    const r = sigue(url, contexto);
    if (url !== GRABAR) return r;
    const texto = String(r.source instanceof Uint8Array ? Buffer.from(r.source) : r.source);
    if (!texto.includes(ANTES)) throw new Error('grabar.mjs ha cambiado: no se encuentra GUIONES');
    return { ...r, source: texto.replace(ANTES, () => `${ANTES} ${RUIDOS}`) };
  }
});
process.argv = [process.argv[0], fileURLToPath(GRABAR), 'ruidos', process.argv[2]];
await import(GRABAR);
