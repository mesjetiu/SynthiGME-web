// Los nombres de las ventanas de los paneles, «3 · Osciladores»: que en ninguna salga uno cortado por la mitad. O entero, o
// solo el número. Abre cada panel en los siete idiomas y en cada tamaño, mide el título y deja capturas.
//   node design/repaso/nombres.mjs [carpeta] [pc,tumbado,pie] [es,de,…]
//   MOTOR=firefox|webkit   otro navegador (y WEBKIT=<ejecutable>)
import { mkdirSync } from 'node:fs';
import { servir, abrirSynthi } from '../regleta/servir.mjs';

const [SALIDA = '/tmp/nombres', cuales = 'pc,tumbado,pie', cualesIdiomas = 'es,en,fr,de,it,pt,cs'] = process.argv.slice(2);
const motor = process.env.MOTOR || 'chromium';
mkdirSync(SALIDA, { recursive: true });
const dedo = { hasTouch: true, ...(motor === 'firefox' ? {} : { isMobile: true }) };
const TAMANOS = {
  pc: { viewport: { width: 1280, height: 720 } },
  tumbado: { viewport: { width: 764, height: 324 }, ...dedo },
  pie: { viewport: { width: 390, height: 780 }, ...dedo }
};
const PANELES = ['1', '2', '3', '4', '5', '6', 'output', 'a', 'b', 'c', 'd'].map(n => `panel-${n}`);

/** De cada título a la vista: lo que dice, y si el nombre se ve entero, nada o a medias. */
const medir = (p, donde) => p.evaluate((q) => [...document.querySelectorAll(q)].filter(e => e.getClientRects().length).map((e) => {
  const caja = e.querySelector('.nombre-panel'), resto = e.querySelector('.nombre-panel__resto');
  const c = caja.getBoundingClientRect(), r = resto.getBoundingClientRect(), n = e.querySelector('.nombre-panel__numero').getBoundingClientRect();
  const alto = Math.min(c.bottom, r.bottom) - Math.max(c.top, r.top);
  const ancho = Math.min(c.right, r.right) - r.left;
  const seVe = alto <= 1 ? 'numero' : alto >= r.height - 2 && ancho >= r.width - 1 ? 'entero' : 'CORTADO';
  return { texto: e.textContent, seVe: n.right <= c.right + 1 ? seVe : 'CORTADO' };
}), donde);

const { url, cerrar } = await servir('src');
let mal = 0;
for (const cual of cuales.split(',')) {
  const { navegador, p, errores } = await abrirSynthi({ motor, contexto: TAMANOS[cual], url });
  for (const idioma of cualesIdiomas.split(',')) {
    await p.evaluate(async (l) => (await import(new URL('./assets/js/i18n/index.js', location.href).href)).setLocale(l), idioma);
    const cuenta = { entero: 0, numero: [], CORTADO: [] };
    for (const id of PANELES) {
      await p.evaluate((i) => window.__synthToggleRememberedPip(i), id);
      await p.waitForTimeout(700);
      const [titulo] = await medir(p, '.pip-title, .pip-marco__titulo');
      if (!titulo) { mal++; console.log(`${cual} ${idioma} ${id}: sin título a la vista`); } else if (titulo.seVe === 'entero') cuenta.entero++; else cuenta[titulo.seVe].push(titulo.texto);
      if (idioma === 'es' || idioma === 'de') await p.screenshot({ path: `${SALIDA}/${cual}-${idioma}-${id}.png` });
      await p.evaluate((i) => window.__synthToggleRememberedPip(i), id);
      await p.waitForTimeout(450);
    }
    // El menú: ninguna opción más ancha que su botón
    await p.evaluate(() => { document.querySelector('.mobile-quickbar__tab').click(); document.querySelector('#btnPip').click(); });
    await p.waitForTimeout(500);
    const salidos = await p.evaluate(() => [...document.querySelectorAll('.pip-menu__item[data-panel-id]')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map(e => e.textContent));
    await p.screenshot({ path: `${SALIDA}/${cual}-${idioma}-menu.png` });
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    mal += cuenta.CORTADO.length + salidos.length;
    console.log(`${cual} ${idioma}: ${cuenta.entero} enteros; solo el número: ${cuenta.numero.join(', ') || '-'}; cortados: ${cuenta.CORTADO.join(', ') || '-'}; se salen del menú: ${salidos.join(', ') || '-'}`);
  }
  if (errores.length) console.log(`${cual}, errores: ${[...new Set(errores)].slice(0, 5).join(' | ')}`);
  await navegador.close();
}
cerrar();
process.exit(mal ? 1 : 0);
