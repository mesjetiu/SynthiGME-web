// La pieza de prueba: un trozo de «Del pulso a la nota» (del segundo 50 al 66), con pines que se ponen y se quitan, un
// interruptor y dos deslizadores, que la demo, tal cual, lo trae todo puesto desde el principio. 27 s.
import { readFileSync } from 'fs';

export function pieza() {
  const s = JSON.parse(readFileSync(new URL('../../src/assets/demos/del-pulso-a-la-nota.sesion.json', import.meta.url), 'utf8'));
  const k = (clave) => s.claves.indexOf(clave);
  const [DESDE, HASTA, EMPIEZA, DURA] = [50000, 66000, 5000, 27000];
  const aparte = new Set(['parte', 'salida/1/level', 'salida/2/level'].map(k));
  const estado = new Map();
  const eventos = [];
  for (const [ms, c, v] of s.eventos) {
    if (ms < DESDE) { if (s.claves[c] !== 'parte') estado.set(c, v); } else if (ms < HASTA && !aparte.has(c)) eventos.push([ms - DESDE + EMPIEZA, c, v]);
  }
  for (const c of ['audio/24/3', 'audio/50/1', 'audio/57/37']) estado.delete(k(c));
  const en = (ms, clave, v) => eventos.push([ms, k(clave), v]);
  en(2000, 'audio/24/3', 'WHITE'); en(3500, 'audio/50/1', 'WHITE'); en(9000, 'audio/57/37', 'WHITE');
  en(12500, 'audio/10/2', null); en(15500, 'salida/3/power', true); en(18000, 'audio/46/0', null); en(22000, 'audio/50/1', null);
  for (let i = 0; i <= 60; i++) for (const c of ['salida/1/level', 'salida/2/level']) en(20000 + i * 66, c, +(estado.get(k(c)) * (1 - i / 60)).toFixed(3));
  const { demo, ...resto } = s;
  return { ...resto, nombre: 'prueba de la luz', duracion: DURA, eventos: [...[...estado].map(([c, v]) => [0, c, v]), ...eventos].sort((a, b) => a[0] - b[0]) };
}
