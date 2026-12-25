// Escribe en src/index.html el Synthi a línea de la pantalla de carga (utils/dibujoCarga.js). Hay que pasarlo
// si cambian las proporciones del mueble; lo vigila tests/ui/pantallaCarga.test.js.
import fs from 'node:fs';
import { calcularMueble } from '../../src/assets/js/utils/muebleGeometry.js';
import { dibujoDeCarga, estiloDeCarga } from '../../src/assets/js/utils/dibujoCarga.js';
const ruta = new URL('../../src/index.html', import.meta.url);
const g = calcularMueble();
const html = fs.readFileSync(ruta, 'utf8')
  .replace(/(<div class="splash__escena" style=")[^"]*/, (_, a) => a + estiloDeCarga(g))
  .replace(/(<svg class="splash__dibujo"[^>]*viewBox=")[^"]*/, (_, a) => `${a}0 0 ${Math.round(g.anchoTotal)} ${Math.round(g.altoConPie)}`)
  .replace(/(<svg class="splash__dibujo"[^>]*>)[\s\S]*?(<\/svg>)/, (_, a, b) => `${a}${dibujoDeCarga(g)}${b}`);
fs.writeFileSync(ruta, html);
