#!/usr/bin/env node
// El minimapa en un navegador, en los tres tamaños: que de lejos no sale, que de cerca sale en una esquina libre, que el
// recuadro va en el mismo fotograma que la vista, que al pulsar se va allí sin tocar el Synthi de debajo, que al
// arrastrar el recuadro la vista va con él, y las tres opciones del menú: siempre (de serie, y no se va), solo al moverse (se va,
// y entonces no se lleva toques) y quitado; y que lo que tapa se destapa moviendo la vista.
// Uso:  NAVEGADOR=chromium|firefox|webkit [WEBKIT=…/pw_run.sh] [WEB=docs] node design/minimapa/probar.mjs [carpeta de capturas]
import * as pw from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const CUAL = process.env.NAVEGADOR || 'chromium';
const CAPTURAS = process.argv[2];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    const cuerpo = await readFile(path.join(WEB, url === '/' ? 'index.html' : url));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || 'text/html' }).end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const nav = await pw[CUAL].launch(CUAL === 'webkit' && process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {});
let mal = 0;
const TAMANOS = [['pc', 1280, 800], ['tumbado', 764, 324], ['pie', 390, 780]].filter(([n]) => !process.env.SOLO || process.env.SOLO === n);
for (const [nombre, width, height] of TAMANOS) {
  const movil = nombre !== 'pc';
  const contexto = await nav.newContext({ viewport: { width, height }, deviceScaleFactor: CAPTURAS ? 2 : 1, hasTouch: movil && CUAL === 'chromium', serviceWorkers: 'block' });
  const p = await contexto.newPage();
  const errores = [];
  p.on('pageerror', e => errores.push(e.message));
  // La invitación de la primera visita, ya respondida: con el móvil tumbado llega hasta el minimapa, y el dedo se lo llevaba ella
  await p.addInitScript(() => {
    localStorage.setItem('synthigme-encender-al-abrir', 'true');
    localStorage.setItem('synthigme-invitacion-vista', 'true');
  });
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.waitForFunction(() => window.__synthAnimateToPanel && document.querySelector('.minimapa'), null, { timeout: 90000 });
  // La pantalla de carga, encima, se quedaría los toques (WebKit tarda más)
  await p.waitForFunction(() => !document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('[class*="splash"]'), null, { timeout: 60000 });
  await p.waitForTimeout(2500);
  const di = (que, bien, dato = '') => { if (!bien) mal++; console.log(`${CUAL} ${nombre}: ${bien ? 'bien' : 'MAL '} ${que} ${dato}`); };
  const visible = () => p.evaluate(() => document.querySelector('.minimapa').classList.contains('es-visible'));
  const vista = () => p.evaluate(() => window.__synthViewTransform);
  di('de lejos no sale', !(await visible()));
  // Mientras viaja, en cada fotograma: ¿dice el recuadro lo que dice la vista?
  const viaje = await p.evaluate(() => new Promise((acabar) => {
    const dentro = document.querySelector('.minimapa__dentro');
    let [fotogramas, retraso, previa] = [0, 0, null];
    const pares = new Map();
    window.__synthAnimateToPanel('panel-3');
    const inicio = performance.now();
    const mirar = () => {
      const v = JSON.stringify(window.__synthViewTransform);
      const r = dentro.style.transform;
      if (v !== previa && r && document.querySelector('.minimapa.es-visible')) {
        fotogramas++;
        // Al arrancar puede no moverse: la ventana de pie es más alta que el Synthi, y el recuadro sale recortado
        if ([...pares.values()].at(-1) === r && new Set(pares.values()).size > 1) retraso++;
        pares.set(v, r);
      }
      previa = v;
      if (performance.now() - inicio < 1300) requestAnimationFrame(mirar); else acabar({ fotogramas, retraso });
    };
    requestAnimationFrame(mirar);
  }));
  di('de cerca sale, y el recuadro va con la vista', (await visible()) && viaje.retraso <= 1, JSON.stringify(viaje));
  await p.waitForTimeout(250);
  const caja = await p.evaluate(() => {
    const r = document.querySelector('.minimapa').getBoundingClientRect();
    const b = document.querySelector('.mobile-quickbar__fixed').getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, barra: b.bottom > r.y && b.right > r.x && b.x < r.right && b.y < r.bottom };
  });
  di('cabe y no tapa la barra', !caja.barra && caja.x >= 0 && caja.x + caja.w <= width && caja.y + caja.h <= height, `${Math.round(caja.w)}×${Math.round(caja.h)}`);
  // Transparentes y no quitados: con capturas y sin ellas ha de haber lo mismo debajo del dedo
  if (CAPTURAS) await p.addStyleTag({ content: '.toast { opacity: 0 !important; }' });
  if (CAPTURAS) await p.screenshot({ path: path.join(CAPTURAS, `minimapa-${CUAL}-${nombre}.png`) });
  // Al panel 5, por su sitio en el dibujo; y que el Synthi no se entere del toque
  await p.evaluate(() => {
    window.__tocado = 0;
    for (const q of ['pointerdown', 'click']) document.getElementById('viewportOuter').addEventListener(q, () => window.__tocado++, true);
    window.__deSalida = window.__synthViewTransform.offsetX;
    window.__synthAnimateToPanel('panel-2', { sinViaje: true }); // a otro: parada, en el móvil no saldría
  });
  // Con la máquina cargada, el fotograma puede tardar: se pulsa cuando la vista ya está allí
  await p.waitForFunction(() => window.__synthViewTransform.offsetX !== window.__deSalida && document.querySelector('.minimapa.es-visible'), null, { polling: 30 });
  await p.waitForTimeout(100);
  const antes = await vista();
  const [px, py] = [caja.x + caja.w * 0.15, caja.y + caja.h * 0.5];
  if (movil && CUAL === 'chromium') await p.touchscreen.tap(px, py); else await p.mouse.click(px, py);
  // WebKit, repintando lo recién ampliado, tarda en atender el toque: hasta que se mueva y se pare
  await p.waitForFunction((x) => {
    const v = window.__synthViewTransform.offsetX;
    const parada = v !== x && v === window.__anterior;
    window.__anterior = v;
    return parada;
  }, antes.offsetX, { polling: 200, timeout: 8000 }).catch(() => {});
  const despues = await vista();
  const enMedio = await p.evaluate(() => document.elementsFromPoint(innerWidth / 2, innerHeight / 2).map(e => e.closest('.panel')?.id).find(Boolean));
  di('al pulsar en el panel 5, va a él con el mismo zoom', enMedio === 'panel-5' && despues.scale === antes.scale, JSON.stringify([enMedio, antes, despues]));
  di('el Synthi no recibe el toque', (await p.evaluate(() => window.__tocado)) === 0);
  await p.waitForTimeout(1600);
  di('de serie, quieta la vista, sigue', await visible());
  // La esquina de abajo a la derecha del Synthi, llevada lo más adentro que deja el tope, queda fuera de él
  const destapa = await p.evaluate(async () => {
    window.__synthAnimateToPanel('panel-6', { sinViaje: true });
    await new Promise(r => setTimeout(r, 500));
    const fuera = document.getElementById('viewportOuter');
    for (let i = 0; i < 40; i++) fuera.dispatchEvent(new WheelEvent('wheel', { deltaX: 200, deltaY: 200, clientX: 200, clientY: 100, bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 600));
    const m = document.querySelector('.minimapa').getBoundingClientRect();
    const r = document.getElementById('panel-output').getBoundingClientRect();
    return { mapa: [Math.round(m.left), Math.round(m.top)], esquina: [Math.round(r.right), Math.round(r.bottom)] };
  });
  di('los mandos de debajo se alcanzan moviendo la vista', destapa.esquina[0] <= destapa.mapa[0] || destapa.esquina[1] <= destapa.mapa[1], JSON.stringify(destapa));
  // Arrastrar: con el ratón, o con toques de verdad en Chromium
  await p.evaluate(() => window.__synthAnimateToPanel('panel-3', { sinViaje: true }));
  await p.waitForFunction(() => document.querySelector('.minimapa.es-visible'), null, { polling: 30 });
  await p.waitForTimeout(300);
  const cdp = movil && CUAL === 'chromium' ? await contexto.newCDPSession(p) : null;
  const dedo = async (tipo, x, y) => {
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[tipo], touchPoints: tipo === 'up' ? [] : [{ x, y }] });
    else if (tipo === 'down') { await p.mouse.move(x, y); await p.mouse.down(); } else if (tipo === 'move') await p.mouse.move(x, y); else await p.mouse.up();
  };
  const medio = () => p.evaluate(() => {
    const r = document.querySelector('.minimapa__dentro').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  let aguante = 250;
  const arrastrar = async (desde, dx, dy) => {
    // Si lo tapa algo, o ya se ha ido, lo de después falla por eso: que se diga qué hay ahí
    const [suyo, que] = await p.evaluate(([x, y]) => {
      const e = document.elementFromPoint(x, y);
      return [!!e?.closest('.minimapa'), `${e?.tagName}#${e?.id}.${e?.getAttribute('class')}`];
    }, [desde.x, desde.y]);
    di('al ir a cogerlo, nada lo tapa', suyo, suyo ? '' : que);
    await dedo('down', desde.x, desde.y);
    for (let i = 1; i <= 10; i++) { await dedo('move', desde.x + (dx * i) / 10, desde.y + (dy * i) / 10); await p.waitForTimeout(25); }
    await p.waitForTimeout(aguante); // quieto y sin soltar no se va
    if (CAPTURAS) await p.screenshot({ path: path.join(CAPTURAS, `arrastre-${CUAL}-${nombre}.png`) });
    const r = { sigue: await visible(), medio: await medio(), vista: await vista() };
    await dedo('up');
    return r;
  };
  const m0 = await medio();
  const v0 = await vista();
  // De pie, la ventana es más alta que el Synthi y el recuadro sale recortado: lo de arriba abajo, en la vista
  const enY = (a, b, cuanto) => Math.abs((b.offsetY - a.offsetY) - (b.offsetX - a.offsetX) * cuanto) < 8;
  const dentro = await arrastrar(m0, -25, 12);
  di('el recuadro va con el puntero, y la vista con él, con el mismo zoom', Math.abs(dentro.medio.x - m0.x + 25) < 2 && enY(v0, dentro.vista, 12 / -25)
    && dentro.vista.scale === v0.scale && dentro.vista.offsetX > v0.offsetX, JSON.stringify([m0, dentro.medio]));
  di('quieto y sin soltar, no se va', dentro.sigue);
  await p.waitForTimeout(200);
  di('al soltar, la vista se queda', JSON.stringify(await vista()) === JSON.stringify(dentro.vista));
  // Cogido por fuera: acaba debajo del puntero
  const lejos = { x: caja.x + caja.w * 0.85, y: caja.y + caja.h * 0.3 };
  const fuera = await arrastrar(lejos, -35, 8);
  di('empezado fuera del recuadro, lo alcanza', Math.hypot(fuera.medio.x - lejos.x + 35, nombre === 'pie' ? 0 : fuera.medio.y - lejos.y - 8) < 3, JSON.stringify(fuera.medio));
  di('el Synthi no recibe el arrastre', (await p.evaluate(() => window.__tocado)) === 0);
  // Las otras dos opciones, desde el menú: cada toque pasa a la siguiente
  const boton = () => p.evaluate(() => {
    const b = document.getElementById('btnMinimapa');
    b.click();
    return `${b.getAttribute('aria-pressed')} ${localStorage.getItem('synthigme-minimapa')}`;
  });
  const alMoverse = await boton();
  di('solo al moverse: al elegirlo se ve', alMoverse === 'true movimiento' && (await visible()), alMoverse);
  await p.waitForTimeout(1700);
  const enSuSitio = await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.minimapa'), [px, py]);
  di('quieta la vista, se va y no se lleva toques', !(await visible()) && !enSuSitio);
  await p.evaluate(() => window.__synthAnimateToPanel('panel-3', { sinViaje: true }));
  di('al moverse, vuelve', await p.waitForFunction(() => document.querySelector('.minimapa.es-visible'), null, { polling: 30, timeout: 5000 }).then(() => true, () => false));
  await p.waitForTimeout(300);
  aguante = 1700;
  di('cogido y quieto, no se va', (await arrastrar(await medio(), -20, 5)).sigue);
  await p.waitForTimeout(1700);
  di('suelto, se va', !(await visible()));
  const quitado = await boton();
  await p.evaluate(() => window.__synthAnimateToPanel('panel-1', { sinViaje: true }));
  await p.waitForTimeout(300);
  di('quitado, no sale aunque se mueva la vista', quitado === 'false no' && !(await visible()), quitado);
  if (CAPTURAS) {
    await p.evaluate(() => document.querySelector('.mobile-quickbar__fixed > :last-child').click());
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(CAPTURAS, `menu-${CUAL}-${nombre}.png`) });
    await p.evaluate(() => document.querySelector('.mobile-quickbar__fixed > :last-child').click());
  }
  const otraVez = await boton();
  di('puesto otra vez, sale sin mover la vista', otraVez === 'true siempre' && (await visible()), otraVez);
  const candado = (panLocked) => p.evaluate((v) => {
    window.__synthNavLocks.panLocked = v;
    document.dispatchEvent(new CustomEvent('synth:bloqueoVistaChange'));
  }, panLocked);
  await candado(true);
  di('sin desplazar, no sale', !(await visible()));
  await candado(false);
  di('y al soltarlo, vuelve', await visible());
  await p.evaluate(() => window.__synthAnimateToPanel(null));
  await p.waitForTimeout(1500);
  di('al volver a verlo entero, se va', !(await visible()));
  di('sin errores', !errores.length, errores.join(' | '));
  await contexto.close();
}
await nav.close();
srv.close();
process.exit(mal ? 1 : 0);
