#!/usr/bin/env node
// La ventana de Ajustes en un navegador de verdad: capturas de cada pestaña, lo que mide y lo que no cabe.
// Uso: node design/ajustes/ver.mjs <carpeta> [movil|pie|pc] [idioma] [web: ../../src (o ../../docs)] [pestañas, con comas]
// Una página de dentro: audio/conexiones-salida. La lista de secciones: indice.
// BARRAS=1 enseña las barras de desplazamiento, que Playwright esconde. LISTA=1 dice cada control; GIRA=1 gira el aparato con la ventana abierta; MULTI=1, con las 16 salidas y 12 entradas.
import { mkdirSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';

const [SALIDA = '/tmp/ajustes', QUE = 'movil', idioma = 'es', web = '../../src', cuales] = process.argv.slice(2);
mkdirSync(SALIDA, { recursive: true });
const TAMANO = { pc: { ancho: 1440, alto: 810 }, movil: { ancho: 852, alto: 393, tactil: true, dpr: 2 }, pie: { ancho: 393, alto: 780, tactil: true, dpr: 2 } };
const { page, errores, espera, cerrar } = await abrir({ ...TAMANO[QUE], web, almacen: { 'synthigme-language': idioma, 'synthigme-invitacion-vista': 'true' } });
const pestanas = cuales?.split(',') ?? await page.evaluate(() => [...document.querySelectorAll('.settings-modal__tab')].map(b => b.dataset.tab));
if (process.env.MULTI) {
  await page.evaluate(async () => {
    window.multicanalAPI = { posible: true, activo: true };
    const { tomas } = await import('/assets/js/multicanal.js');
    const { salidas, entradas } = tomas();
    const m = window._synthApp.audioSettingsModal;
    m.updatePhysicalChannels(salidas.length, salidas, true);
    m.inputMultichannelLabels = entradas;
    m.resetInputMultichannelRoutingToDefaults();
  });
}
for (const pedida of pestanas) {
  const [t, dentro] = pedida.split('/');
  await page.evaluate(([t, dentro]) => {
    const v = window._synthApp.settingsModal;
    if (t === 'indice') v.close();
    v.open(t);
    if (dentro) v.tabContents[t].querySelector(`[data-abre="${dentro}"]`).click();
  }, [t, dentro]);
  await espera(400);
  const nombre = `${SALIDA}/${QUE}-${idioma}-${pedida.replace('/', '-')}`;
  await page.screenshot({ path: `${nombre}.png` });
  if (process.env.GIRA) {
    await page.setViewportSize({ width: TAMANO[QUE].alto, height: TAMANO[QUE].ancho });
    await espera(600);
    await page.screenshot({ path: `${nombre}-girado.png` });
    await page.setViewportSize({ width: TAMANO[QUE].ancho, height: TAMANO[QUE].alto });
    await espera(600);
  }
  const r = await page.evaluate((t) => {
    const hoja = document.querySelector(`.settings-tab-content[data-tab="${t}"]`) ?? document.querySelector('.settings-tab-content.active, .settings-tab-content--active');
    if (!hoja) return null;
    let caja = hoja; while (caja && caja.scrollHeight <= caja.clientHeight + 1 && caja !== document.body) caja = caja.parentElement;
    const ve = [...hoja.querySelectorAll('input, select, button, a, textarea')].filter(b => b.offsetParent);
    const nombre = b => (b.id || b.name || b.className || b.tagName) + ' «' + (b.closest('label')?.textContent || b.getAttribute('aria-label') || b.title || b.textContent || '').trim().slice(0, 50) + '»';
    const alto = b => { const l = b.closest('label') ?? b; return Math.round(l.getBoundingClientRect().height); };
    return { alto: caja?.clientHeight, total: caja?.scrollHeight, controles: ve.length, bajos: ve.filter(b => alto(b) < 40).length,
      seSale: ve.filter(b => { const x = b.getBoundingClientRect(); return x.right > innerWidth + 1 || x.left < -1; }).map(nombre).slice(0, 5),
      lista: ve.map(b => `${alto(b)} ${nombre(b)}`) };
  }, t);
  if (!r) { console.log(t, 'sin contenido'); continue; }
  console.log(`\n${t}: ventana ${r.alto} px, contenido ${r.total} (${(r.total / r.alto).toFixed(1)} pantallas), ${r.controles} controles, ${r.bajos} de menos de 40 px${r.seSale.length ? '; se salen: ' + r.seSale.join(' | ') : ''}`);
  if (process.env.LISTA) console.log('  ' + r.lista.join('\n  '));
}
if (errores?.length) console.log('ERRORES', errores);
await cerrar();
