#!/usr/bin/env node
// Capturas de todo lo que se abre encima del Synthi, para mirarlo junto. No toca nada del programa.
// Uso: node design/repaso/capturas.mjs <carpeta> [pc,tumbado,pie] [nombres…]
//   MOTOR=firefox|webkit   otro navegador (y WEBKIT=<ejecutable>, si es de otra versión de Playwright)
//   IDIOMA=de             en otro idioma
//   WEB=<carpeta>         otro src/, por ejemplo el de antes de un cambio (nunca docs/: los guiones piden módulos sueltos, que allí van compilados)
// Las hojas de contactos se hacen después con hojas.mjs.
import { mkdirSync } from 'node:fs';
import { servir, abrirSynthi } from '../regleta/servir.mjs';

const [SALIDA = '/tmp/repaso', cuales = 'pc,tumbado,pie', ...solo] = process.argv.slice(2);
const motor = process.env.MOTOR || 'chromium';
mkdirSync(SALIDA, { recursive: true });
const dedo = { hasTouch: true, ...(motor === 'firefox' ? {} : { isMobile: true }) };
const TAMANOS = {
  pc: { viewport: { width: 1280, height: 720 } },
  tumbado: { viewport: { width: 764, height: 324 }, ...dedo },
  pie: { viewport: { width: 390, height: 780 }, ...dedo }
};

/** Lo que se abre: nombre y cómo. Cada una se cierra con Escape, o con lo que diga `cerrar`. */
const pulsa = (...ids) => async (p) => {
  for (const id of ids) {
    await p.evaluate((q) => document.querySelector(q).click(), id.startsWith('#') || id.startsWith('.') ? id : `#${id}`);
    await p.waitForTimeout(350);
  }
};
/** Botón derecho, o el dedo quieto encima */
const menuDe = (selector) => async (p, tactil) => {
  const c = await p.evaluate((q) => {
    for (const e of document.querySelectorAll(q)) {
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (r.width && x > 0 && y > 0 && x < innerWidth && y < innerHeight && e.contains(document.elementFromPoint(x, y))) return { x, y };
    }
    return null;
  }, selector);
  if (!c) throw new Error(`no está a la vista: ${selector}`);
  if (!tactil) return p.mouse.click(c.x, c.y, { button: 'right' });
  await p.evaluate(async ({ x, y }) => {
    const quien = document.elementFromPoint(x, y);
    const e = new Event('touchstart', { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'touches', { value: [{ clientX: x, clientY: y, identifier: 1, target: quien }] });
    quien.dispatchEvent(e);
    await new Promise(listo => setTimeout(listo, 800));
    const fin = new Event('touchend', { bubbles: true, cancelable: true });
    Object.defineProperties(fin, { touches: { value: [] }, changedTouches: { value: [{ clientX: x, clientY: y, identifier: 1, target: quien }] } });
    quien.dispatchEvent(fin);
  }, c);
};
/** El menú que con el dedo quieto manda el propio navegador (las notas no miran el toque) */
const menuQueManda = (selector) => (p) => p.evaluate((q) => {
  const e = document.querySelector(q), r = e.getBoundingClientRect();
  const dentro = (v, max) => Math.min(Math.max(v, 10), max - 10);
  e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: dentro(r.left + r.width / 2, innerWidth), clientY: dentro(r.top + r.height / 2, innerHeight) }));
}, selector);
const ajustes = (seccion, sub) => (p) => p.evaluate(([s, b]) => window._synthApp.settingsModal.open(s, b), [seccion, sub]);
const cerrarAjustes = (p) => p.evaluate(() => window._synthApp.settingsModal.close());
/** Un módulo de los del programa, y qué hacer con él */
const conModulo = (ruta, hacer, dato) => (p) => p.evaluate(async ([r, h, d]) => {
  const m = await import(new URL(`./assets/js/${r}`, location.href).href);
  // eslint-disable-next-line no-new-func
  await new Function('m', 'app', 'd', h)(m, window._synthApp, d);
}, [ruta, hacer, dato]);
const aviso = (level, texto) => conModulo('ui/toast.js', 'm.showToast(d.texto, { level: d.level, duration: 1500 })', { level, texto });
const acercar = (panel) => (p) => p.evaluate((id) => window.__synthAnimateToPanel(id, 200), panel).then(() => p.waitForTimeout(1300));

const COSAS = [
  ['menu', pulsa('.mobile-quickbar__tab')],
  ['menu-paneles', pulsa('.mobile-quickbar__tab', 'btnPip')],
  ['menu-sesion', pulsa('.mobile-quickbar__tab', 'btnSesion')],
  ['contextual-panel', menuDe('#panel-1, #panel-3')],
  ['contextual-mando', async (p, t) => { await acercar('panel-3')(p); await menuDe('#panel-3 .knob')(p, t); }],
  ['contextual-pin', async (p, t) => { await acercar('panel-5')(p); await menuDe('#panel-5 .matrix-container')(p, t); }],
  ['nota', async (p) => { await acercar('panel-3')(p); await conModulo('ui/panelNotes.js', "m.createNote('panel-3', { xPct: 30, yPct: 30, text: 'Una nota' })")(p); }],
  // Los tres menús de las notas. Se cierran con Escape, también escribiendo: si no, salen encima de lo siguiente
  ['nota-menu', menuQueManda('.panel-note__body')],
  ['nota-menu-entera', menuQueManda('.panel-note__header')],
  ['nota-menu-vista', async (p) => { await conModulo('ui/panelNotes.js', 'm.clearAllNotes()')(p); await menuQueManda('#viewportInner')(p); }],
  // Las secciones, por su orden: general, pantalla, manejo, audio, MIDI, avanzado, acerca de
  ...[0, 1, 2, 3, 4, 5, 6].map(n => [`ajustes-${n + 1}`, (p) => p.evaluate((i) => { const { settingsModal: a } = window._synthApp; a.open(Object.keys(a.tabButtons)[i]); }, n), cerrarAjustes]),
  ['ajustes-indice', ajustes(), cerrarAjustes],
  ['ajustes-conexiones', ajustes('audio', 'conexiones-salida'), cerrarAjustes],
  ['patches', pulsa('btnPatches')],
  ['sonidos', pulsa('btnSonidos')],
  // Con uno guardado y elegido, que es cuando se encienden los botones
  ['patches-elegido', async (p) => {
    await conModulo('state/storage.js', "return m.savePatch({ name: 'Campanas', modules: {} })")(p);
    await pulsa('btnPatches')(p); await p.waitForTimeout(400); await pulsa('.patch-browser__item')(p);
  }],
  ['sala', pulsa('btnSala')],
  // Dentro de la sala y con otros dos: no hace falta red, solo el diálogo
  ['sala-dentro', conModulo('ui/salaDialog.js', `new m.SalaDialog({
    estado: 'dentro', nombre: 'cuenca', aparato: 'Tablet', alCambiar() {}, tomarMaestro() {}, ponerCandado() {}, maestro: () => ({ soy: true, candado: false }),
    aparatos: () => [{ id: 'a', nombre: 'Móvil' }, { id: 'b', nombre: 'Portátil' }] }).abrir()`)],
  ['confirmar', pulsa('btnReset')],
  ['confirmar-recordar', conModulo('ui/confirmDialog.js', "m.ConfirmDialog.show({ title: 'Restaurar última sesión', message: '¿Quieres recuperar lo que tenías puesto?', rememberKey: 'repaso', rememberText: 'No volver a preguntar' })")],
  ['escribir', conModulo('ui/inputDialog.js', "m.InputDialog.show({ title: 'Guardar patch', placeholder: 'Nombre del patch', defaultValue: 'Mi sonido' })")],
  ['sesion', pulsa('btnSesion', 'btnSesionVentana'), pulsa('.ventana__cerrar')],
  ['registro-osc', conModulo('ui/oscLogWindow.js', 'm.getOSCLogWindow().show()'), conModulo('ui/oscLogWindow.js', 'm.getOSCLogWindow().hide()')],
  ['panel-suelto', async (p) => { await p.evaluate(() => window.__synthToggleRememberedPip('panel-3')); await p.waitForTimeout(900); }],
  ['panel-suelto-menu', async (p, t) => menuDe('.pip-container .pip-viewport-inner')(p, t), async (p) => { await p.keyboard.press('Escape'); await p.evaluate(() => window.__synthToggleRememberedPip('panel-3')); }],
  ['teclado', pulsa('btnKeyboard'), pulsa('btnKeyboard')],
  ['aviso-info', aviso('info', 'Vista a la carta')],
  ['aviso-bien', aviso('success', 'Patch guardado')],
  ['aviso-ojo', aviso('warning', 'La tarjeta tiene menos canales')],
  ['aviso-error', aviso('error', 'No se ha podido abrir el fichero')],
  ['tutoriales', pulsa('btnAprender'), pulsa('.es-menu .tutorial-tarjeta__cerrar')],
  ['regleta', async (p) => { await acercar('panel-a')(p); }],
  ['caja-conexiones', async (p) => { await acercar('panel-a')(p); await conModulo('regleta/enchufes.js', "app.regleta.caja.abrir(m.enchufeDe('pan-1'))")(p); }],
  ['tutorial-portada', pulsa('btnAprender', '.es-menu [data-tutorial="primer-sonido"]'), async () => {}],
  ['tutorial-paso', async (p) => { await p.locator('.tutorial-tarjeta button', { hasText: /^Empezar$/ }).click(); await p.waitForTimeout(1800); }]
];

const { url, cerrar } = await servir(process.env.WEB || 'src');
let mal = 0;
for (const cual of cuales.split(',')) {
  const contexto = TAMANOS[cual], tactil = !!contexto.hasTouch;
  const { navegador, p, errores } = await abrirSynthi({ motor, contexto, url, ...(process.env.IDIOMA && { ajustes: { 'synthigme-language': process.env.IDIOMA } }) });
  for (const [nombre, abrir, quitar] of COSAS) {
    if (solo.length && !solo.includes(nombre)) continue;
    try {
      await Promise.race([abrir(p, tactil), new Promise((_, no) => setTimeout(() => no(new Error('no acaba')), 15000)),
        // Un diálogo no devuelve nada hasta que se contesta
        p.waitForSelector('.confirm-dialog-overlay--visible, .input-dialog-overlay--visible', { timeout: 15000 }).catch(() => new Promise(() => {}))]);
      await p.waitForTimeout(600);
      await p.screenshot({ path: `${SALIDA}/${cual}-${nombre}.png` });
    } catch (e) { mal++; console.log(`SIN CAPTURA ${cual} ${nombre}: ${e.message.split('\n')[0]}`); }
    try { if (quitar) await quitar(p, tactil); else if (!/^(nota$|panel-suelto|regleta|tutorial)/.test(nombre)) { await p.keyboard.press('Escape'); if (nombre.startsWith('menu-')) await p.keyboard.press('Escape'); } } catch (e) { console.log(`no se cierra ${cual} ${nombre}: ${e.message.split('\n')[0]}`); }
    await p.waitForTimeout(400);
  }
  if (errores.length) console.log(`${cual}, errores: ${[...new Set(errores)].slice(0, 5).join(' | ')}`);
  await navegador.close();
}
cerrar();
process.exit(mal ? 1 : 0);
