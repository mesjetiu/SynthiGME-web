#!/usr/bin/env node
// Abre cada ventana, mide su «×» (44 px, a 2 px de la esquina), la cierra con el ratón o con el dedo y mira que se ha ido;
// luego, con Escape. Deja una captura de cada una.
// Uso: node design/repaso/cierres.mjs <carpeta> [pc,tumbado,pie] [nombres…]   MOTOR y WEBKIT, como en capturas.mjs
import { mkdirSync } from 'node:fs';
import { servir, abrirSynthi } from '../regleta/servir.mjs';

const [SALIDA = '/tmp/cierres', cuales = 'pc,tumbado,pie', ...solo] = process.argv.slice(2);
const motor = process.env.MOTOR || 'chromium';
mkdirSync(SALIDA, { recursive: true });
const dedo = { hasTouch: true, ...(motor === 'firefox' ? {} : { isMobile: true }) };
const TAMANOS = {
  pc: { viewport: { width: 1280, height: 720 } },
  tumbado: { viewport: { width: 764, height: 324 }, ...dedo },
  pie: { viewport: { width: 390, height: 780 }, ...dedo }
};
const boton = (id) => (p) => p.evaluate((q) => document.getElementById(q).click(), id);
const modulo = (ruta, hacer) => (p) => p.evaluate(async ([r, h]) => {
  const m = await import(new URL(`./assets/js/${r}`, location.href).href);
  // eslint-disable-next-line no-new-func
  await new (async () => {}).constructor('m', h)(m);
}, [ruta, hacer]);

/** Nombre, cómo se abre, la ventana, su cierre y si Escape la cerraba ya */
const VENTANAS = [
  ['ajustes', (p) => p.evaluate(() => { window._synthApp.settingsModal.open(); }), '.settings-modal', '.settings-modal__close', true],
  ['patches', boton('btnPatches'), '.patch-browser-modal', '.patch-browser__close', true],
  ['sesion', boton('btnSesionVentana'), '.ventana--sesion', '.ventana__cerrar', false],
  ['estado', boton('btnEstado'), '.ventana--estado', '.ventana__cerrar', false],
  ['registro-osc', modulo('ui/oscLogWindow.js', 'm.getOSCLogWindow().show()'), '.osc-log-window', '.osc-log-window__close', false],
  ['conexiones', async (p) => { await p.evaluate(() => window.__synthAnimateToPanel('panel-a', 200)); await p.waitForTimeout(1300); await modulo('regleta/enchufes.js', "window._synthApp.regleta.caja.abrir(m.enchufeDe('pan-1'))")(p); },
    '.conexiones-caja', '.conexiones-caja__cerrar', true],
  ['panel-suelto', (p) => p.evaluate(() => { window.__synthToggleRememberedPip('panel-3'); }), '.pip-marco', '.pip-marco__cerrar', false],
  ['midi', modulo('midi/midiLearnOverlay.js', "m.initMIDILearnOverlay(); m.showMIDILearnOverlay('Oscilador 1 · Frecuencia', 1)"), '.midi-learn-overlay__indicator', '.midi-learn-overlay__cancel', false],
  ['tutoriales', boton('btnAprender'), '.es-menu', '.tutorial-tarjeta__cerrar', true],
  ['invitacion', async (p) => { await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (/invitacion|tutorial/.test(k)) localStorage.removeItem(k); }); await modulo('tutoriales/invitacion.js', 'm.invitar()')(p); }, '.invitacion', '.invitacion__cerrar', false],
  ['tarjeta-sonido', modulo('sonidos/tarjeta.js', "const c = await import(new URL('./assets/js/sonidos/catalogo.js', location.href).href); m.ponerTarjeta((c.SONIDOS ?? c.default)[0], { escuchar() {} })"), '.invitacion--sonido', '.invitacion__cerrar', false]
];
const seVe = (p, q) => p.evaluate((s) => [...document.querySelectorAll(s)].some(e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return r.width > 0 && c.visibility !== 'hidden' && Number(c.opacity) > 0.05; }), q);

const { url, cerrar } = await servir(process.env.WEB || 'src');
let mal = 0;
const queja = (texto) => { mal++; console.log(`MAL ${texto}`); };
for (const cual of cuales.split(',')) {
  const contexto = TAMANOS[cual];
  const { navegador, p, errores } = await abrirSynthi({ motor, contexto, url });
  const medidas = [];
  // Alguno pregunta algo al arrancar, y taparía la primera
  if (await seVe(p, '.confirm-dialog-overlay--visible')) { console.log(`${motor} ${cual}, pregunta al abrir: ${await p.evaluate(() => document.querySelector('.confirm-dialog-overlay--visible').textContent.trim().slice(0, 120))}`); await p.keyboard.press('Escape'); await p.waitForTimeout(500); }
  for (const [nombre, abrir, ventana, cierre, conEscape] of VENTANAS) {
    if (solo.length && !solo.includes(nombre)) continue;
    const quien = `${motor} ${cual} ${nombre}`;
    try {
      await abrir(p);
      await p.waitForTimeout(1100);
      await p.screenshot({ path: `${SALIDA}/${cual}-${nombre}.png` });
      const m = await p.evaluate(([v, c]) => {
        const e = [...document.querySelectorAll(v)].find(x => x.getBoundingClientRect().width && getComputedStyle(x).visibility !== 'hidden');
        const b = e.querySelector(c), r = b.getBoundingClientRect(), w = e.getBoundingClientRect(), s = b.querySelector('svg').getBoundingClientRect();
        const borde = parseFloat(getComputedStyle(e).borderTopWidth) || 0;
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        // Las esquinas son redondas: a 17 px del centro todavía es suyo
        const tapa = [[0, 0], [-17, -17], [17, 17], [-17, 17], [17, -17]].map(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)).filter(q => !b.contains(q)).map(q => q ? q.className.baseVal ?? q.className ?? q.id : 'fuera de la pantalla');
        return { x, y, ancho: r.width, alto: r.height, dibujo: s.width, arriba: r.top - w.top - borde, derecha: w.right - r.right - borde, tapa, nombre: b.getAttribute('aria-label') };
      }, [ventana, cierre]);
      medidas.push(`${nombre} ${[m.ancho, m.alto].map(Math.round).join('×')} a ${Math.round(m.arriba)},${Math.round(m.derecha)} «${m.nombre}»`);
      if (Math.abs(m.ancho - 44) > 0.6 || Math.abs(m.alto - 44) > 0.6 || Math.abs(m.dibujo - 14) > 0.6) queja(`${quien}: mide ${m.ancho}×${m.alto}, dibujo ${m.dibujo}`);
      if (m.tapa.length) queja(`${quien}: tapan la zona ${m.tapa.join(', ')}`);
      // A 12 px del centro: con un mando justo detrás del borde, Chromium se lo da a él. En WebKit el toque de Playwright no llega a clic en ningún botón: allí, el ratón
      if (contexto.hasTouch && motor !== 'webkit') await p.touchscreen.tap(m.x + 12, m.y - 12); else await p.mouse.click(m.x, m.y);
      await p.waitForTimeout(700);
      if (await seVe(p, ventana)) queja(`${quien}: no se cierra con su ×`);
      if (conEscape) {
        await abrir(p);
        await p.waitForTimeout(700);
        if (!await seVe(p, ventana)) queja(`${quien}: no se vuelve a abrir`);
        await p.keyboard.press('Escape');
        await p.waitForTimeout(700);
        if (await seVe(p, ventana)) queja(`${quien}: no se cierra con Escape`);
      }
      if (nombre === 'midi') await modulo('midi/midiLearnOverlay.js', 'm.hideMIDILearnOverlay()')(p);
    } catch (e) { queja(`${quien}: ${e.message.split('\n')[0]}`); }
  }
  console.log(`${motor} ${cual}: ${medidas.join('; ')}`);
  if (errores.length) queja(`${motor} ${cual}, errores: ${[...new Set(errores)].slice(0, 5).join(' | ')}`);
  await navegador.close();
}
cerrar();
console.log(mal ? `${mal} mal` : 'todo bien');
process.exit(mal ? 1 : 0);
