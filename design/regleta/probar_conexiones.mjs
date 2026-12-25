// La regleta con las manos: tocar un enchufe, unir tocando y arrastrando en los dos sentidos, quitar por el cable y sacando la
// clavija, deshacer, tocar desde la vista general, en la vista plana y en su ventana, y el menú de cada enchufe. Con ratón y con dedo.
//
//   node design/regleta/probar_conexiones.mjs [chromium|firefox|webkit] …     WEB=docs, para lo compilado; CAPTURAS=carpeta;
//   WEBKIT=…/pw_run.sh, si el de Playwright no está
import { mkdirSync } from 'node:fs';
import { abrirSynthi, acercar, servir } from './servir.mjs';

const motores = process.argv.slice(2).length ? process.argv.slice(2) : ['chromium', 'firefox', 'webkit'];
const { CAPTURAS } = process.env;
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });
let mal = 0;
const s = await servir();

for (const motor of motores) {
  for (const dedo of [false, true]) {
    // Firefox no simula un móvil en Playwright, pero sí la pantalla táctil
    const contexto = dedo ? { viewport: { width: 390, height: 780 }, hasTouch: true, ...(motor !== 'firefox' && { isMobile: true, deviceScaleFactor: 2 }) } : {};
    const { navegador, p, errores } = await abrirSynthi({ motor, contexto, url: s.url });
    const quien = `${motor}, ${dedo ? 'dedo' : 'ratón'}`;
    const ok = (bien, que) => { if (!bien) mal++; console.log(`${bien ? 'bien' : 'MAL '}  ${quien}: ${que}`); };
    const foto = async (n) => { if (CAPTURAS) await p.screenshot({ path: `${CAPTURAS}/${motor}-${dedo ? 'dedo' : 'raton'}-${n}.png` }); };

    // ── Las manos: de dedo, los sucesos que mandaría el navegador
    const tocar = (x, y) => (dedo ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
    const arrastrar = async (a, b) => {
      if (!dedo) {
        await p.mouse.move(a.x, a.y);
        await p.mouse.down();
        for (let i = 1; i <= 8; i++) await p.mouse.move(a.x + (b.x - a.x) * i / 8, a.y + (b.y - a.y) * i / 8);
        await p.mouse.up();
      } else {
        await p.evaluate(async ([a, b]) => {
          const quien = document.elementFromPoint(a.x, a.y);
          const mandar = (que, x, y) => quien.dispatchEvent(new PointerEvent(que, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: que === 'pointermove' ? -1 : 0 }));
          mandar('pointerdown', a.x, a.y);
          for (let i = 1; i <= 8; i++) { await new Promise(requestAnimationFrame); mandar('pointermove', a.x + (b.x - a.x) * i / 8, a.y + (b.y - a.y) * i / 8); }
          mandar('pointerup', b.x, b.y);
        }, [a, b]);
      }
      await p.waitForTimeout(150);
    };
    const centro = (sel) => p.evaluate((q) => {
      const r = document.querySelector(q)?.getBoundingClientRect();
      return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, sel);
    /** Un punto del cable que se pueda tocar. */
    const delCable = (sitio) => p.evaluate((id) => {
      const c = document.querySelector(`.conexiones-cable__toca[data-sitio="${id}"]`);
      if (!c) return null;
      const m = c.getScreenCTM();
      const largo = c.getTotalLength();
      for (let i = 1; i < 40; i++) {
        const q = c.getPointAtLength(largo * i / 40).matrixTransform(m);
        // Por delante puede estar la lista, que lo busca detrás; un botón, no
        const encima = document.elementsFromPoint(q.x, q.y);
        if (encima[0] === c || (encima.includes(c) && encima[0].closest('.conexiones-caja__lista') && !encima[0].closest('button, label, select'))) return { x: q.x, y: q.y };
      }
      return null;
    }, String(sitio));
    const van = (id) => p.evaluate((q) => {
      const { conexiones } = window._synthApp.regleta;
      return conexiones.unidos(window._synthApp.regleta.clavijas.enchufes.get(q).enchufe).map(x => x.id).join();
    }, id);
    const abierta = () => p.evaluate(() => document.querySelector('.conexiones-caja__titulo')?.isConnected ? document.querySelector('.conexiones-caja__titulo').textContent : null);
    const tocarEnchufe = async (id) => { const c = await centro(`[data-enchufe="${id}"]`); await tocar(c.x, c.y); await p.waitForTimeout(500); };
    const boca = (sitio) => centro(`.conexiones-caja [data-sitio="${sitio}"] .conexiones-boca`);

    // ── De cerca
    await acercar(p, 'panel-a');
    await tocarEnchufe('out-3');
    ok(await abierta() === 'Out 3', 'tocar un enchufe abre su caja');
    const dentro = await p.evaluate(() => { const r = document.querySelector('.conexiones-caja').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
    ok(dentro, 'la caja cabe entera');
    let b = await centro('.conexiones-caja [data-sitio="0"]');
    await tocar(b.x, b.y); await p.waitForTimeout(150);
    ok(await van('out-3') === '0', 'tocar un sitio une');
    await foto('caja');
    b = await delCable(0);
    ok(!!b, 'el cable se puede tocar');
    if (b) { await tocar(b.x, b.y); await p.waitForTimeout(150); }
    ok(await van('out-3') === '', 'tocar el cable quita');
    const enchufe = await centro('.conexiones-agarre');
    await arrastrar(enchufe, await boca(1));
    ok(await van('out-3') === '1', 'llevar el cable del enchufe al sitio une');
    await arrastrar(await boca(1), await boca(0));
    ok(await van('out-3') === '0', 'llevar una clavija a otro sitio la cambia');
    const r = await p.evaluate(() => { const c = document.querySelector('.conexiones-caja__titulo').getBoundingClientRect(); return { x: c.left + 12, y: c.top + 6 }; });
    await arrastrar(await boca(0), r);
    ok(await van('out-3') === '', 'sacar la clavija hacia fuera quita');
    await arrastrar(await boca(0), enchufe);
    ok(await van('out-3') === '0', 'llevar el cable del sitio al enchufe une');
    await p.evaluate(() => window._synthApp.audioSettingsModal.historial.undo());
    await p.waitForTimeout(150);
    ok(await van('out-3') === '', 'deshacer lo deja como estaba');
    ok(await p.evaluate(() => document.querySelector('[data-enchufe="out-3"] .regleta-clavija').hidden), 'sin conexión, sin clavija');
    await p.keyboard.press('Escape');
    ok(await abierta() === null, 'Escape cierra la caja');

    // ── El menú de cada enchufe
    const c = await centro('[data-enchufe="pan-1"]');
    if (!dedo) {
      await p.mouse.click(c.x, c.y, { button: 'right' });
    } else {
      await p.evaluate(async ({ x, y }) => {
        const quien = document.elementFromPoint(x, y);
        const toque = { clientX: x, clientY: y, identifier: 1, target: quien };
        const e = new Event('touchstart', { bubbles: true });
        Object.defineProperty(e, 'touches', { value: [toque] });
        quien.dispatchEvent(e);
        await new Promise(listo => setTimeout(listo, 800));
        quien.dispatchEvent(new Event('touchend', { bubbles: true, cancelable: true }));
      }, c);
    }
    await p.waitForTimeout(900);
    const opciones = await p.evaluate(() => [...document.querySelectorAll('.pip-context-menu__item')].slice(0, 3).map(x => x.textContent.trim()));
    ok(opciones[0] === 'Desconectar' && /serie/.test(opciones[1]) && /Ajustes/.test(opciones[2]), `el menú del enchufe: ${opciones.join(' · ')}`);
    await p.evaluate(() => document.querySelector('.pip-context-menu__item')?.click());
    await p.waitForTimeout(150);
    ok(await van('pan-1') === '', '«Desconectar» lo desconecta');
    ok(await abierta() === null, 'el menú no abre la caja');
    await p.evaluate(() => window._synthApp.audioSettingsModal.historial.undo());

    // ── Desde la vista general
    await p.evaluate(() => window.__synthAnimateToPanel(null, 100));
    await p.waitForTimeout(1200);
    const lejos = await p.evaluate(async () => {
      const { proyeccionDe } = await import('./assets/js/ui/proyeccionPanel.js');
      const { caja } = window._synthApp.regleta.clavijas.enchufes.get('in-2').enchufe;
      const pr = proyeccionDe('panel-c').de({ x: caja.cx - 2, y: caja.cy - 2, w: 4, h: 4 });
      return { x: (pr[0].x + pr[2].x) / 2, y: (pr[0].y + pr[2].y) / 2 };
    }).catch(() => null);
    if (lejos) {
      await foto('lejos');
      await tocar(lejos.x, lejos.y);
      await p.waitForTimeout(1600);
      ok(await abierta() === 'Input 2', 'tocarlo de lejos se acerca y abre su caja');
      const [e2, ag] = [await centro('[data-enchufe="in-2"]'), await centro('.conexiones-agarre')];
      ok(ag && Math.hypot(e2.x - ag.x, e2.y - ag.y) < 60, 'y la caja va con el enchufe');
      await foto('de-lejos');
      await p.keyboard.press('Escape');
    } else console.log(`—     ${quien}: desde lejos no se prueba en lo compilado`);

    // ── En su ventana
    await p.evaluate(() => window._synthApp.regleta.caja.cerrar());
    await p.evaluate(async () => (await import('./assets/js/ui/pipManager.js')).openPip('panel-a')).catch(() => {});
    await p.waitForTimeout(1600);
    if (await p.evaluate(() => !!document.querySelector('.pip-container #panel-a'))) {
      await tocarEnchufe('pan-2');
      ok(await abierta() === 'Pan 1-4 R', 'en su ventana también se abre');
      await foto('ventana');
      await p.keyboard.press('Escape');
    } else console.log(`—     ${quien}: la ventana no se prueba en lo compilado`);
    // En lo compilado no hay módulos sueltos que importar, y Firefox lo cuenta como error de la página
    const suyos = errores.filter(e => !/dynamically imported module/.test(e));
    ok(suyos.length === 0, `sin errores de página ${suyos.join(' | ')}`);
    await navegador.close();
  }
}
s.cerrar();
console.log(mal ? `\n${mal} mal` : '\nTodo bien');
process.exit(mal ? 1 : 0);
