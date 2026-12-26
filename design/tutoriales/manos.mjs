// Las manos de quien aprende, para probar los tutoriales tocando de verdad, con el ratón o el dedo: abrir la página,
// acercarse a lo que brilla, tocarlo y pasar de paso. Lo usan los tocar_*.mjs.
import { mkdirSync } from 'node:fs';
import { abrir } from './servir.mjs';

/** @param {'pc'|'movil'|'pie'|'ventanas'} QUE */
export async function conManos(QUE, SALIDA, web) {
  mkdirSync(SALIDA, { recursive: true });
  const pie = QUE === 'pie';
  const movil = pie || QUE === 'movil';
  const ventanas = QUE === 'ventanas';
  const { page, ctx, espera, parada, errores, cerrar } = await abrir({
    microfono: process.env.MICROFONO ?? 'voz', ...(web && { web }), ...(movil ? { ancho: pie ? 390 : 764, alto: pie ? 780 : 324, tactil: true, dpr: 2 } : { ancho: 1440, alto: 810 }),
    ...(ventanas && { almacen: { 'synthigme-modo-trabajo': 'pip' } })
  });
  let mal = 0;
  const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };
  const foto = (nombre) => page.screenshot({ path: `${SALIDA}/${QUE}-${nombre}.png` });
  const cdp = await ctx.newCDPSession(page);
  const dedo = (type, ...puntos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: puntos.map(([x, y], id) => ({ x, y, id })) });
  const llegar = async () => { await espera(1300); await parada(); await espera(400); };
  const pulsar = async (texto) => {
    const b = page.locator('.tutorial-tarjeta button', { hasText: new RegExp(`^${texto}$`) });
    if (movil) await b.tap({ timeout: 8000 }); else await b.click({ timeout: 8000 });
  };
  const aro = async () => {
    const r = await page.locator('.tutorial-luz__aro').boundingBox();
    return { ...r, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
  };
  /** Un toque de `ms` en un punto. */
  const tocar = async (x, y, ms = 200) => {
    if (movil) { await dedo('touchStart', [x, y]); await espera(ms); await dedo('touchEnd'); }
    else { await page.mouse.move(x, y); await page.mouse.down(); await espera(ms); await page.mouse.up(); }
    await espera(350);
  };
  const doble = async (x, y) => {
    if (!movil) { await page.mouse.dblclick(x, y); return; }
    for (let i = 0; i < 2; i++) { await dedo('touchStart', [x, y]); await espera(40); await dedo('touchEnd'); await espera(90); }
  };
  const pide = () => page.evaluate(() => !!document.querySelector('.tutorial-tarjeta__texto--acercate'));
  const hecho = () => page.evaluate(() => !!document.querySelector('.tutorial-tarjeta.esta-hecho'));
  const titulo = () => page.evaluate(() => document.querySelector('.tutorial-tarjeta__cuerpo h2')?.innerText.trim());
  const escala = () => page.evaluate(() => window.__synthNavState?.scale ?? 1);
  /** Como quien aprende: doble clic y, si aún es pequeño, separar los dedos o Ctrl y la rueda. */
  const acercarse = async () => {
    // Si el primer doble toque no ha hecho nada (la máquina iba lenta y no lo ha visto doble), se repite
    for (let vez = 0; vez < 2 && await pide(); vez++) {
      const [a, antes] = [await aro(), await escala()];
      await doble(a.cx, a.cy); await llegar();
      if (await escala() !== antes) break;
    }
    for (let n = 0; n < 6 && await pide(); n++) {
      await traer();
      const a = await aro();
      if (movil) {
        // Con los dedos fuera de lo que brilla: encima, un pulsador se dispara al posarlos
        const lejos = Math.min(a.height / 2 + 12, 60);
        // Y sin posarse en la tarjeta, que puede estar pegada: ahí separar los dedos no acerca nada
        const l = await libre();
        const de = Math.max(4, Math.min(30, a.cx - l.x - 5));
        const desde = pie && a.cy > 200 ? -lejos : lejos;
        await dedo('touchStart', [a.cx - de, a.cy + desde], [a.cx + 30, a.cy + desde]);
        for (let i = 1; i <= 12; i++) { await dedo('touchMove', [a.cx - de - i * 2.5, a.cy + desde], [a.cx + 30 + i * 2.5, a.cy + desde]); await espera(30); }
        await dedo('touchEnd');
      } else {
        await page.mouse.move(a.cx, a.cy); await page.keyboard.down('Control'); await page.mouse.wheel(0, -240); await page.keyboard.up('Control');
      }
      await llegar();
    }
    if (await pide()) await foto(`mal-cerca-${(await titulo()).replace(/\W+/g, '-')}`);
    comprobar(`   cerca: ${await titulo()}`, !await pide());
  };
  const { width: ANCHO, height: ALTO } = page.viewportSize();
  /** Lo que queda libre al lado de la tarjeta. */
  const libre = () => page.evaluate(() => {
    const r = document.querySelector('.tutorial-tarjeta').getBoundingClientRect();
    const lados = [{ x: 0, y: 0, w: innerWidth, h: r.top }, { x: 0, y: r.bottom, w: innerWidth, h: innerHeight - r.bottom },
      { x: r.right, y: 0, w: innerWidth - r.right, h: innerHeight }, { x: 0, y: 0, w: r.left, h: innerHeight }];
    return lados.sort((a, b) => b.w * b.h - a.w * a.h)[0];
  });
  /** Un sitio libre sin nada que se toque, cerca de (x, y). */
  const vacio = (x, y, aire = 16) => page.evaluate(([x, y, aire]) => {
    const malo = (e) => !e || e.closest('.knob, .knob-wrapper, button, input, [data-pulsa], .tutorial-tarjeta, [class*="knob"], [class*="switch"], [class*="toggle"]');
    for (let r = 0; r < 400; r += 6) for (let a = 0; a < 24; a++) {
      const [px, py] = [x + r * Math.cos(a * Math.PI / 12), y + r * Math.sin(a * Math.PI / 12)];
      if (px > 4 && py > 4 && px < innerWidth - 4 && py < innerHeight - 4 && 
        // Con aire alrededor: el navegador lleva el dedo al mando que tenga más cerca
        [[0, 0], [-aire, 0], [aire, 0], [0, -aire], [0, aire]].every(([dx, dy]) => !malo(document.elementFromPoint(px + dx, py + dy)))) return [px, py];
    }
    return [x, y];
  }, [x, y, aire]);
  const arrastra = async (de, a, { pasos = 12, ms = 25 } = {}) => {
    const p = (i) => [de[0] + (a[0] - de[0]) * i / pasos, de[1] + (a[1] - de[1]) * i / pasos];
    if (movil) {
      await dedo('touchStart', de);
      for (let i = 1; i <= pasos; i++) { await dedo('touchMove', p(i)); await espera(ms); }
      await dedo('touchEnd');
    } else {
      await page.mouse.move(...de); await page.mouse.down();
      for (let i = 1; i <= pasos; i++) { await page.mouse.move(...p(i)); await espera(ms); }
      await page.mouse.up();
    }
  };
  /** Traer lo que brilla a lo libre, arrastrando: con los dedos sobre la tarjeta, el Synthi no se mueve. */
  const traer = async () => {
    for (let n = 0; n < 4; n++) {
      const [l, a] = [await libre(), await aro()];
      const [w, h] = [Math.min(90, l.w / 4), Math.min(70, l.h / 4)];
      const falta = (v, de, a) => Math.max(de - v, 0) + Math.min(a - v, 0);
      const [dx, dy] = [falta(a.cx, l.x + w, l.x + l.w - w), falta(a.cy, l.y + h, l.y + l.h - h)];
      // Menos de 15 px, para el móvil, es dejar el dedo quieto: saldría un menú
      if (Math.hypot(dx, dy) < 20) return;
      const de = await vacio(l.x + l.w / 2 - dx / 2, l.y + l.h / 2 - dy / 2);
      // El primer paso, de más de 15 px: a 4 fotogramas por segundo, en doce pasitos tardaba más de medio segundo en contar como movido, y salía el menú
      await arrastra(de, [de[0] + dx, de[1] + dy], { pasos: Math.min(12, Math.floor(Math.hypot(dx, dy) / 18)) });
      await llegar();
    }
  };
  /** Acercarse y, si al separar los dedos se ha ido del todo a un borde, traerlo arrastrando. */
  const aLaVista = async () => {
    // Lo que brilla se ha quedado fuera de lo que se ve
    const donde = page.locator('.tutorial-tarjeta button', { hasText: /^¿Dónde está\?$/ });
    if (await donde.isVisible()) { await pulsar('¿Dónde está\\?'); await llegar(); }
    await acercarse();
    await traer();
  };
  /** El valor de un mando, por su clave. */
  const valor = (clave) => page.evaluate(async (c) => (await import('./assets/js/sala/mandos.js')).mandosDe(window._synthApp).get(c).leer(), clave);
  /** Gira el mando que brilla hasta `a`, y se queda a menos de `cerca`: lejos, a la derecha, que corre más; y al llegar, a la izquierda. */
  const girarHasta = async (clave, a, cerca = 0.06, entre = null) => {
    for (let vez = 0; vez < 5 && Math.abs(await valor(clave) - a) > cerca; vez++) {
      // Si el dedo llegó al borde de la pantalla con el mando ya donde se pide, lo que brilla es lo siguiente: no hay que volver a cogerlo
      const va = await valor(clave);
      if (vez && entre && va >= entre[0] && va <= entre[1]) break;
      await aLaVista();
      const { cx, cy: centro, y: arriba, height: alto } = await aro();
      // Un deslizador, con el ratón, solo se deja coger por el asa: abajo del todo en 0 y arriba en 10
      const cy = !movil && /^salida\/\d+\/level$/.test(clave) ? arriba + alto * (0.86 - 0.072 * await valor(clave)) : centro;
      // El primer toque lo coge, y el segundo ya lo mueve
      if (movil) await tocar(cx, cy, 60);
      let y = cy;
      const mueve = (x) => (movil ? dedo('touchMove', [x, y]) : page.mouse.move(x, y));
      if (movil) await dedo('touchStart', [cx, y]); else { await page.mouse.move(cx, y); await page.mouse.down(); }
      // Los hay de 0 a 1 y de 0 a 10, y más lentos que otros: se sabe por lo que corre en los primeros píxeles. Tomando uno de
      // 0 a 1 por uno de 10, el guion se iba a la izquierda, a lo fino, y no llegaba. En los que van a saltos no hace falta
      let porPx = 0;
      if (cerca) {
        const antes = await valor(clave);
        y -= 6 * Math.sign(a - antes); await mueve(cx); await espera(120);
        porPx = Math.abs(await valor(clave) - antes) / 6;
      }
      /** Cuánto a la derecha: 200 px son diez veces más deprisa (ui/knob.js); en cada paso de 2 px, una sexta parte de lo que falta. */
      const aUnLado = (falta) => (porPx ? Math.max(-100, Math.min(200, 200 * Math.log10(falta / (12 * porPx)))) : 90 * Math.max(-1, Math.min(1, Math.log10(falta * 2))));
      for (let i = 0; i < 400; i++) {
        const falta = a - await valor(clave);
        if (Math.abs(falta) <= cerca || y < 5 || y > ALTO - 5) break;
        y -= 2 * Math.sign(falta);
        const x = Math.max(5, Math.min(ANCHO - 5, cx + aUnLado(Math.abs(falta))));
        await mueve(x);
        await espera(16);
      }
      if (movil) await dedo('touchEnd'); else await page.mouse.up();
      await espera(400);
    }
    return valor(clave);
  };
  /** El color del pin que pide una meta, o null si no está puesto. */
  const colorDe = (pin) => page.evaluate(async (pin) => new (await import('./assets/js/tutoriales/metas.js')).Metas(window._synthApp)._color({ pin }), pin);
  /** Hace lo que pide una meta del catálogo, tocando lo que brilla. */
  const haz = async (meta) => {
    if (meta.mira) return;
    const mando = meta.mando ?? meta.mover;
    if (/^joystick\/\w+\/[xy]$/.test(mando)) {
      await aLaVista();
      const a = await aro();
      // Como en los demás mandos, el primer toque lo coge; y moviéndolo menos de 15 px sería una pulsación larga
      if (movil) await tocar(a.cx, a.cy, 60);
      const lejos = Math.max(a.height * 0.35, movil ? 30 : 0);
      // El ratón ha de coger la bola, que se queda donde se dejó; el dedo vale en cualquier sitio, y mueve desde ahí
      const bola = movil ? { x: a.cx, y: a.cy } : await page.evaluate((lado) => {
        const r = window._synthApp._joystickUIs[`joystick-${lado}`].padEl.querySelector('.joystick-handle, [class*="handle"]').getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, mando.split('/')[1]);
      await arrastra([bola.x, bola.y], mando.endsWith('x') ? [bola.x + lejos, bola.y] : [bola.x, bola.y + lejos]);
      return;
    }
    // Un selector de envolvente salta a la posición por donde se toca, de las 10 a las 2, con Gated arriba
    if (mando?.endsWith('/mode')) {
      let va = (meta.es - 2) * 30;
      for (let vez = 0; vez < 5 && await valor(mando) !== meta.es; vez++) {
        await aLaVista();
        const a = await aro();
        const [angulo, r] = [va * Math.PI / 180, a.width * 0.32];
        await tocar(a.cx + r * Math.sin(angulo), a.cy - r * Math.cos(angulo), 60);
        // En el móvil las posiciones están a unos píxeles: si ha caído en la de al lado, se corrige
        const sobra = await valor(mando) - meta.es;
        if (sobra) { console.log(`     a la ${vez + 1}ª, ${sobra} de más`); va -= 12 * sobra; }
      }
      return;
    }
    if (mando) { await girarHasta(mando, meta.mover ? meta.a : meta.poner ?? meta.es, 'es' in meta ? 0 : 0.06, meta.entre); return; }
    await aLaVista();
    const a = await aro();
    // Con el dedo, un toque señala el pin y el otro lo pone o lo quita
    if (meta.color && await colorDe(meta.pin)) {
      // Ya está puesto: el color se elige en su menú, con el dedo quieto o el botón derecho
      if (movil) await tocar(a.cx, a.cy, 1500); else await page.mouse.click(a.cx, a.cy, { button: 'right' });
      await espera(500);
      const opcion = page.locator(`.pin-color-menu__option[data-color="${meta.color}"]`).first();
      if (movil) await opcion.tap({ timeout: 5000 }); else await opcion.click({ timeout: 5000 });
      return;
    }
    if (meta.pin || meta.sinPin) { for (let i = 0; i < (movil ? 2 : 1); i++) await tocar(a.cx, a.cy, 60); return; }
    // De una tecla, por abajo, que ahí no hay negras
    const abajo = meta.pulsa.startsWith('tecla/') ? a.y + a.height * 0.8 : a.cy;
    for (let i = 0; i < (meta.veces ?? 1); i++) await tocar(a.cx, abajo, (meta.dura ?? 0.2) * 1000 + 100);
  };
  /** Lo último que ha sonado del teclado de arriba: «nota/fuerza». */
  const retenida = () => page.evaluate(() => window._synthApp._keyboardModules.upper.retenida);
  /** El centro de una tecla blanca de lo que brilla, contadas desde su izquierda; `alto`, de 0 a 1 dentro del aro. */
  const enTecla = (a, n, de, alto = 0.5) => [a.x + a.width * (n + 0.5) / de, a.y + a.height * alto];
  const empezar = async (id) => {
    if (await page.locator('.tutorial-tarjeta').count()) { await pulsar('Salir'); await espera(1200); }
    await page.evaluate(async (id) => { (await import('./assets/js/tutoriales/index.js')).abrir(window._synthApp, id); }, id);
    await espera(500);
    await pulsar(await page.locator('.tutorial-tarjeta button', { hasText: /^Continuar$/ }).count() ? 'Empezar de nuevo' : 'Empezar');
    await llegar();
    console.log(`\n— ${id}`);
  };
  const siguiente = async () => { await pulsar('Siguiente'); await llegar(); };
  const hazlo = async () => {
    await pulsar('Hazlo por mí');
    await page.waitForFunction(() => [...document.querySelectorAll('.tutorial-tarjeta button')].some(b => b.textContent === 'Siguiente' && !b.disabled), null, { timeout: 40000 });
  };
  /** Lo que queda por mirar, y se acaba: sale con 1 si algo no ha ido. */
  const acabar = async () => {
    const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
    comprobar('sin errores en la consola', !suyos.length, suyos.slice(0, 4).join(' | '));
    await cerrar();
    console.log(mal ? `\n${mal} mal` : '\ntodo bien');
    process.exit(mal ? 1 : 0);
  };
  await espera(500);
  return { page, espera, pie, movil, ventanas, comprobar, foto, dedo, llegar, pulsar, aro, tocar, doble, pide, hecho, titulo, acercarse, retenida, enTecla, ANCHO, ALTO, libre, vacio, arrastra, aLaVista, valor, girarHasta, haz, empezar, siguiente, hazlo, acabar };
}
