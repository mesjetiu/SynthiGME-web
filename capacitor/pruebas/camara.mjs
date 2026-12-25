/**
 * La aplicación con la cámara dentro de la pantalla, sin móvil: Chromium con el margen de la cámara imitado y la
 * página pintando debajo (`viewport-fit=cover`, que en la aplicación pone `apk.sh`). Abre cada cosa y mira que
 * nada de lo que se toca quede en la franja. Lo que se arrastra se lleva antes contra la cámara.
 *
 *   node capacitor/pruebas/camara.mjs <carpeta de capturas> [izquierda|derecha|pie …]
 */
import { mkdirSync } from 'node:fs';
import { abrir } from '../../design/tutoriales/servir.mjs';

const [carpeta, ...pedidas] = process.argv.slice(2);
mkdirSync(carpeta, { recursive: true });
const FRANJA = 40;
const FORMAS = {
  izquierda: { ancho: 804, alto: 360, margen: { left: FRANJA } },
  derecha: { ancho: 804, alto: 360, margen: { right: FRANJA } },
  pie: { ancho: 390, alto: 820, margen: { top: FRANJA } },
  'pie-sin-camara': { ancho: 390, alto: 780, margen: {} },
  'tumbado-sin-camara': { ancho: 764, alto: 324, margen: {} }
};
const SE_TOCA = 'button, a, select, input, textarea, [role="button"], [role="menuitem"], [role="slider"], .pip-context-menu__item, .ventana__cabecera, .pip-header';

let mal = 0;
for (const forma of pedidas.length ? pedidas : Object.keys(FORMAS)) {
  const { ancho, alto, margen } = FORMAS[forma];
  // La llave se ve apagado: por eso no se enciende al abrir
  const { page, ctx, errores, espera, parada, cerrar } = await abrir({
    ancho, alto, tactil: true, almacen: { 'synthigme-encender-al-abrir': 'false' },
    antes: () => document.addEventListener('DOMContentLoaded', () => { document.querySelector('meta[name="viewport"]').content += ', viewport-fit=cover'; })
  });
  const cdp = await ctx.newCDPSession(page);
  const insets = { top: 0, topMax: 0, left: 0, leftMax: 0, bottom: 0, bottomMax: 0, right: 0, rightMax: 0 };
  for (const [lado, px] of Object.entries(margen)) insets[lado] = insets[`${lado}Max`] = px;
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await espera(500);

  /** Lo que se toca, está a la vista y pisa la franja. Los paneles del Synthi pasan por debajo a propósito. */
  const mirar = async (nombre) => {
    await espera(450);
    const pisa = await page.evaluate(({ SE_TOCA, m }) => {
      const [w, h] = [innerWidth, innerHeight];
      const zona = { x0: m.left ?? 0, y0: m.top ?? 0, x1: w - (m.right ?? 0), y1: h - (m.bottom ?? 0) };
      return [...document.querySelectorAll(SE_TOCA)].filter((el) => {
        if (el.closest('#viewportOuter, .pip-viewport, .panel') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.right <= 0 || r.bottom <= 0 || r.left >= w || r.top >= h) return false;
        // Solo por donde hay cámara: por los otros lados, una lista larga se corta y se desplaza
        const pasa = (m.left && r.left < zona.x0 - 0.5) || (m.right && r.right > zona.x1 + 0.5) || (m.top && r.top < zona.y0 - 0.5) || (m.bottom && r.bottom > zona.y1 + 0.5);
        if (!pasa) return false;
        // Lo que un contenedor recorta no se ve, así que tampoco estorba
        const [cx, cy] = [Math.max(r.left, Math.min(r.right, r.left < zona.x0 ? zona.x0 / 2 : r.right > zona.x1 ? (zona.x1 + w) / 2 : (r.left + r.right) / 2)), r.top < zona.y0 ? Math.max(r.top + 1, zona.y0 / 2) : (r.top + r.bottom) / 2];
        const alli = document.elementFromPoint(cx, cy);
        return !!alli && (el.contains(alli) || alli.contains(el));
      }).map((el) => { const r = el.getBoundingClientRect(); return `${(el.id || el.className?.baseVal || el.className || el.tagName).toString().slice(0, 60)} [${[r.left, r.top, r.right, r.bottom].map(Math.round)}]`; });
    }, { SE_TOCA, m: margen });
    // Y nada de una tarjeta de los tutoriales queda debajo de los botones de siempre
    pisa.push(...await page.evaluate(() => [...document.querySelectorAll('.tutorial-tarjeta button, .tutorial-tarjeta a')].filter((el) => {
      const r = el.getBoundingClientRect();
      return [r.left + 3, (r.left + r.right) / 2, r.right - 3].some((x) => document.elementFromPoint(x, (r.top + r.bottom) / 2)?.closest('.mobile-quickbar'));
    }).map((el) => `tapado por la barra: ${el.className} «${el.textContent.trim()}»`)));
    await page.screenshot({ path: `${carpeta}/${forma}-${nombre}.png` });
    mal += pisa.length;
    console.log(`${pisa.length ? '✗' : '✓'} ${forma} · ${nombre}${pisa.length ? `\n    ${pisa.slice(0, 6).join('\n    ')}${pisa.length > 6 ? `\n    … y ${pisa.length - 6} más` : ''}` : ''}`);
  };
  const evento = (n, detail) => page.evaluate(([n, detail]) => document.dispatchEvent(new CustomEvent(n, { detail })), [n, detail]);
  const atras = () => page.evaluate(() => window.synthCerrarElDeEncima());
  /** Llevar algo, cogido por `sel`, contra la esquina de la cámara */
  const arrimar = async (sel) => {
    const r = await page.locator(sel).first().boundingBox();
    if (!r) return console.log(`  (no está ${sel})`);
    const [x, y] = [r.x + Math.min(60, r.width / 2), r.y + Math.min(12, r.height / 2)];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(margen.right ? ancho - 4 : 4, margen.top ? 4 : y, { steps: 12 });
    await page.mouse.up();
  };

  await mirar('llave');
  await page.evaluate(async () => { const s = window._synthApp; await s.ensureAudio?.(); });
  await page.locator('.mobile-quickbar__tab').click();
  await mirar('menu');
  await atras();
  await evento('synth:toggleSettings');
  await mirar('ajustes');
  await atras();
  await evento('synth:togglePatches');
  await mirar('patches');
  await atras();
  await page.evaluate(async () => { (await import('/assets/js/tutoriales/index.js')).abrirMenu(window._synthApp); });
  await mirar('aprender');
  await atras();
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('sesion:ventana')));
  if (await page.locator('.ventana--sesion').count()) {
    await mirar('sesion');
    if (await page.locator('.ventana--sesion').isVisible()) { await arrimar('.ventana--sesion .ventana__cabecera'); await mirar('sesion-arrimada'); }
    await atras();
  } else console.log('  (la ventana de las sesiones no se ha abierto)');
  await page.evaluate(async () => (await import('/assets/js/ui/oscLogWindow.js')).getOSCLogWindow().show());
  await mirar('osc');
  await arrimar('.osc-log-window__header');
  await mirar('osc-arrimada');
  await page.evaluate(async () => (await import('/assets/js/ui/oscLogWindow.js')).getOSCLogWindow().hide());
  await page.evaluate(async () => (await import('/assets/js/ui/pipManager.js')).openPip('panel-1'));
  await espera(800);
  await mirar('panel-suelto');
  await page.evaluate(async () => (await import('/assets/js/ui/pipManager.js')).closeAllPips());
  await espera(500);
  await page.evaluate(async () => (await import('/assets/js/ui/keyboardWindow.js')).openKeyboard());
  await mirar('teclado');
  await page.evaluate(async () => (await import('/assets/js/ui/keyboardWindow.js')).closeKeyboard());
  // La caja de un enchufe de la regleta, por su botón
  if (await page.locator('.regleta-enchufe').count()) {
    await page.evaluate(() => document.querySelector('.regleta-enchufe').click());
    await espera(1800);
    await mirar('conexiones');
    await atras();
  } else console.log('  (no hay enchufes de la regleta)');
  // El menú de un mando, pedido en las dos esquinas del lado de la cámara
  for (const [donde, x, y] of [['arriba', margen.right ? ancho - 5 : 5, 5], ['abajo', margen.right ? ancho - 5 : 5, alto - 5]]) {
    await page.evaluate(async ([x, y]) => (await import('/assets/js/ui/contextMenuManager.js')).showContextMenu({ x, y, panelId: 'panel-1', isPipped: false, target: document.querySelector('#panel-1') }), [x, y]);
    await mirar(`menu-de-un-mando-${donde}`);
    await atras();
  }
  await page.evaluate(async () => { (await import('/assets/js/tutoriales/index.js')).abrir(window._synthApp, 'una-vuelta'); });
  await espera(2500);
  await mirar('tutorial');
  await parada().catch(() => {});
  if (errores.length) console.log('  errores:', [...new Set(errores)].slice(0, 4).join(' | ').slice(0, 600));
  await cerrar();
}
console.log(mal ? `✗ ${mal} cosas debajo de la cámara` : '✓ Nada debajo de la cámara');
process.exit(mal ? 1 : 0);
