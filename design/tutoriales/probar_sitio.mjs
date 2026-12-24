#!/usr/bin/env node
// ¿Cae el aro donde se ve el mando? No se pregunta a la cuenta, sino a la imagen: se fotografía la
// ventana, se mueve el mando (o se pone el pin), se vuelve a fotografiar, y lo que ha cambiado dice
// dónde se pinta. Se compara con lo que dice tutoriales/sitio.js, de lejos y en perspectiva, a medio
// camino, con el mueble corrido a un lado, plano y de cerca.
// Sale con 1 si algo se va de sitio. Uso: node design/tutoriales/probar_sitio.mjs [carpeta de capturas]
import { mkdirSync, writeFileSync } from 'node:fs';
import { abrir } from './servir.mjs';

const SALIDA = process.argv[2];
if (SALIDA) mkdirSync(SALIDA, { recursive: true });
let mal = 0;

/** Lo que se señala: cómo se mide y cómo se le hace cambiar (de `a` a `b`). */
const OBJETOS = {
  'seno del 1': { mando: 'osc/1/sineLevel', panel: 'panel-3', a: 0, b: 0.7 },
  'frecuencia del 12': { mando: 'osc/12/frequency', panel: 'panel-3', a: 1, b: 8 },
  'pin 91-36': { pin: ['largeMatrixAudio', 24, 36], panel: 'panel-5' },
  'pin de abajo': { pin: ['largeMatrixControl', 57, 60], panel: 'panel-6' },
  'fader del 1': { mando: 'salida/1/level', panel: 'panel-output', a: 0, b: 10, alto: 14 },
  'encendido del 1': { mando: 'salida/1/power', panel: 'panel-output', a: false, b: true, alto: 16 },
  'palanca del secuenciador': { mando: 'secuenciador/palanca/abKey1', panel: 'panel-output', a: false, b: true, alto: 16 },
  'reloj del secuenciador': { mando: 'secuenciador/clockRate', panel: 'panel-output', a: 2, b: 7, alto: 38 },
  'joystick': { mando: 'joystick/left/y', panel: 'panel-output', a: -0.7, b: 0.7, alto: 35 }
};
const VISTAS = {
  'de lejos': () => window.__synthAnimateToPanel(null, 0),
  'corrida': () => { window.__synthAnimateToPanel(null, 0); },
  'plano, panel': (panel) => window.__synthAnimateToPanel(panel, 0)
};

for (const pantalla of [{ ancho: 1280, alto: 720, dpr: 2 }, { ancho: 764, alto: 324, tactil: true, dpr: 2 }]) {
  const { page, espera, parada, errores, cerrar } = await abrir(pantalla);
  console.log(`\n── ${pantalla.ancho}×${pantalla.alto}${pantalla.tactil ? ' táctil' : ''}`);
  await page.evaluate(async () => {
    const [{ mandosDe }, sitio, estado] = await Promise.all([
      import('./assets/js/sala/mandos.js'), import('./assets/js/tutoriales/sitio.js'), import('./assets/js/utils/muebleState.js')]);
    window.__p = { mandos: mandosDe(window._synthApp), sitio, estado };
    // Lo que da vida propia o tapa: fuera
    const st = document.createElement('style');
    st.textContent = '.mobile-quickbar, .toast, .knob-tooltip { display: none !important } * { transition: none !important; animation: none !important }';
    document.head.append(st);
  });
  for (const [vista, poner] of Object.entries(VISTAS)) {
    for (const [nombre, o] of Object.entries(OBJETOS)) {
      await page.evaluate(poner, o.panel);
      await espera(700);
      if (vista === 'corrida') {
        // Un trozo a un lado con la rueda: quien mira se mueve, y el pupitre fuga a otro sitio
        await page.mouse.move(pantalla.ancho / 2, 20);
        await page.mouse.wheel(-240, 0);
        await espera(900);
      }
      await parada();
      const mover = (v) => page.evaluate(([o, v]) => {
        const p = window.__p;
        if (o.mando) p.mandos.get(o.mando).poner(v ? o.b : o.a);
        else window._synthApp[o.pin[0]].ponerPin(o.pin[1], o.pin[2], v ? 'WHITE' : null);
      }, [o, v]);
      const foto = async () => { await espera(900); await parada(); await espera(1500); await parada(); return page.screenshot(); };
      await mover(false);
      const antes = await foto();
      const dicho = await page.evaluate((o) => {
        const { mandos, sitio, estado } = window.__p;
        const panel = document.getElementById(o.panel);
        const matriz = o.pin && window._synthApp[o.pin[0]];
        const caja = matriz ? matriz.celdaEnPanel(o.pin[1], o.pin[2]) : sitio.cajaEnPanel(panel, mandos.get(o.mando).el());
        const t = window.__synthViewTransform;
        const vista = { s: t.scale, x: t.offsetX, y: t.offsetY };
        const esq = sitio.conSuRelieve(estado.geometriaVista().g, o.panel, caja, vista, { alto: o.alto, aplanado: estado.getAplanado() });
        const r = (matriz ? null : mandos.get(o.mando).el().getBoundingClientRect());
        return { ...sitio.cajaDe(esq), aplanado: estado.getAplanado(), dom: r && { x: r.x, y: r.y, w: r.width, h: r.height } };
      }, o);
      await mover(true);
      const despues = await foto();
      await mover(false);
      const vuelta = await foto();
      // Solo cuenta lo que cambia y vuelve: a veces cambian también, una vez, las letras de alrededor
      const visto = await page.evaluate(async ([a, b, c, dpr, UMBRAL]) => {
        const leer = async (b64) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await img.decode();
          const c = document.createElement('canvas');
          [c.width, c.height] = [img.width, img.height];
          const x = c.getContext('2d');
          x.drawImage(img, 0, 0);
          return x.getImageData(0, 0, c.width, c.height);
        };
        const [p, q, v] = [await leer(a), await leer(b), await leer(c)];
        const otro = (p, q, i) => Math.abs(p.data[i] - q.data[i]) + Math.abs(p.data[i + 1] - q.data[i + 1]) + Math.abs(p.data[i + 2] - q.data[i + 2]) >= UMBRAL;
        let [x0, y0, x1, y1, n] = [1e9, 1e9, -1, -1, 0];
        for (let i = 0; i < p.data.length; i += 4) {
          if (!otro(p, q, i) || !otro(v, q, i)) continue;
          const [x, y] = [(i / 4) % p.width, Math.floor(i / 4 / p.width)];
          x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); n++;
        }
        return n ? { x: x0 / dpr, y: y0 / dpr, w: (x1 - x0) / dpr, h: (y1 - y0) / dpr, n } : null;
      }, [antes.toString('base64'), despues.toString('base64'), vuelta.toString('base64'), pantalla.dpr || 1, 14]);
      // Lo que cambia tiene que caer dentro de lo señalado, con algo de tolerancia
      // El pin asoma de su celda, y de cerca más; el asa del fader, un poco por la derecha. El aro da más aire
      const M = o.pin ? 2.8 : o.alto ? 2.5 : 1.5;
      const dentro = visto && visto.x >= dicho.x - M && visto.y >= dicho.y - M
        && visto.x + visto.w <= dicho.x + dicho.w + M && visto.y + visto.h <= dicho.y + dicho.h + M;
      // Un mando de 5 px puede moverse sin que cambie nada en la foto: ni bien ni mal
      const mudo = !visto && dicho.w < 6;
      if (!dentro && !mudo) mal++;
      const f = (c) => (c ? `${[c.x, c.y].map(v => v.toFixed(1))} · ${c.w.toFixed(1)}×${c.h.toFixed(1)}` : 'nada');
      console.log(`${dentro ? 'BIEN' : mudo ? '¿?  ' : 'MAL '} ${vista.padEnd(13)} ${nombre.padEnd(18)} dicho ${f(dicho).padEnd(26)} visto ${f(visto).padEnd(26)} caja del DOM ${f(dicho.dom)}  aplanado ${dicho.aplanado}`);
      if (SALIDA) writeFileSync(`${SALIDA}/${pantalla.ancho}-${vista}-${nombre}.png`.replace(/[ ,]+/g, '_'), despues);
    }
  }
  if (errores.length) console.log('errores:', errores.slice(0, 5));
  await cerrar();
}
console.log(mal ? `\n${mal} fuera de sitio` : '\ntodo en su sitio');
process.exit(mal ? 1 : 0);
