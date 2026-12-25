// ¿Cabe ☰ sin desplazarlo en los siete idiomas? Una línea por idioma, con lo que sobra o falta, y qué rótulos parten en dos líneas.
// Uso: node design/menu-rapido/idiomas.mjs <carpeta> [ancho] [alto] [idioma…]   (de fábrica, el móvil tumbado: 764×324). Sale con 1 si en alguno no cabe.
import { mkdirSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';

const [SALIDA = '/tmp/menu', ancho = 764, alto = 324, ...cuales] = process.argv.slice(2);
mkdirSync(SALIDA, { recursive: true });
let mal = 0;
const { page, espera, cerrar } = await abrir({ ancho: +ancho, alto: +alto, tactil: true });
for (const idioma of cuales.length ? cuales : ['es', 'en', 'fr', 'de', 'it', 'pt', 'cs']) {
  await page.evaluate(async (l) => { await (await import('./assets/js/i18n/index.js')).setLocale(l); }, idioma);
  if (!await page.locator('#quickPanel').isVisible()) await page.locator('.mobile-quickbar__tab').tap();
  await espera(500);
  const m = await page.$eval('#quickPanel', (q) => {
    const caja = q.getBoundingClientRect();
    const lineas = (e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight));
    return {
      lengua: document.documentElement.lang,
      hueco: Math.floor(innerHeight - caja.bottom), sobraAlto: q.scrollHeight - q.clientHeight, sobraAncho: q.scrollWidth - q.clientWidth,
      ancho: Math.round(caja.width), izquierda: Math.round(caja.left),
      partidos: [...q.querySelectorAll('.quick-panel__inicio :is(.quick-panel__nombre, .quick-panel__detalle, .quick-panel__titulo)')].filter(e => e.offsetParent && lineas(e) > 1).map(e => e.textContent)
    };
  });
  const cabe = m.sobraAlto <= 1 && m.sobraAncho <= 1 && m.izquierda >= 0;
  if (!cabe) mal++;
  console.log(cabe ? 'BIEN' : 'MAL ', idioma, JSON.stringify(m));
  await page.screenshot({ path: `${SALIDA}/menu-${ancho}x${alto}-${idioma}.png` });
}
await cerrar();
process.exit(mal ? 1 : 0);
