#!/usr/bin/env node
// Los de manejar el Synthi, hechos con las manos y no con «Hazlo por mí»: acercarse, pasear, girar deprisa y fino, los
// menús del mando y del pin, señalar un aparato, y guardar, cargar y grabar desde el menú. Sale con 1 si algo no va.
// Uso: node design/tutoriales/tocar_curso1.mjs <carpeta> [pc|movil|pie] [web compilada]   (SOLO=moverte,los-mandos… para no hacerlos todos)
import { conManos } from './manos.mjs';

const [SALIDA = '/tmp/tocar', QUE = 'pc', web] = process.argv.slice(2);
const { page, espera, movil, comprobar, foto, dedo, llegar, aro, tocar, doble, hecho, titulo, acercarse: alAcercarse, empezar, siguiente, acabar } = await conManos(QUE, SALIDA, web);

const SOLO = process.env.SOLO?.split(',');
const toca = (id) => !SOLO || SOLO.includes(id);
const texto = () => page.locator('.tutorial-tarjeta').innerText();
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
/** Acercarse y, si al separar los dedos se ha ido del todo a un borde, traerlo arrastrando. */
const acercarse = async () => {
  await alAcercarse();
  for (let n = 0; n < 4; n++) {
    const [l, a] = [await libre(), await aro()];
    const [w, h] = [Math.min(90, l.w / 4), Math.min(70, l.h / 4)];
    const falta = (v, de, a) => Math.max(de - v, 0) + Math.min(a - v, 0);
    const [dx, dy] = [falta(a.cx, l.x + w, l.x + l.w - w), falta(a.cy, l.y + h, l.y + l.h - h)];
    if (Math.hypot(dx, dy) < 12) return;
    const de = await vacio(l.x + l.w / 2 - dx / 2, l.y + l.h / 2 - dy / 2);
    await arrastra(de, [de[0] + dx, de[1] + dy]);
    await llegar();
  }
};
/** El menú de un mando o de un pin: clic derecho, o el dedo quieto. */
const menu = async () => {
  const a = await aro();
  if (movil) { await dedo('touchStart', [a.cx, a.cy]); await espera(1500); await dedo('touchEnd'); } else await page.mouse.click(a.cx, a.cy, { button: 'right' });
  await espera(500);
};
const elige = async (loc) => { if (movil) await loc.tap({ timeout: 5000 }); else await loc.click({ timeout: 5000 }); await espera(500); };
const frecuencia = () => page.evaluate(async () => (await import('./assets/js/sala/mandos.js')).mandosDe(window._synthApp).get('osc/1/frequency').leer());
/** Gira el mando que brilla: `mover` da el siguiente punto del ratón o del dedo hasta que devuelve null. */
const gira = async (mover) => {
  await acercarse();
  const a = await aro();
  if (movil) await tocar(a.cx, a.cy, 60);
  let p = [a.cx, a.cy];
  if (movil) await dedo('touchStart', p); else { await page.mouse.move(...p); await page.mouse.down(); }
  for (let i = 0; i < 400; i++) {
    const sigue = mover(await frecuencia(), p, i);
    if (!sigue) break;
    p = sigue;
    if (movil) await dedo('touchMove', p); else await page.mouse.move(...p);
    await espera(16);
  }
  await foto(`${(await titulo()).replace(/\W+/g, '-')}-girando`);
  if (movil) await dedo('touchEnd'); else await page.mouse.up();
  await espera(400);
};

if (toca('moverte')) {
  await empezar('moverte');
  let a = await aro();
  await doble(a.cx, a.cy); await llegar();
  comprobar('un doble toque acerca el panel', await hecho());
  await siguiente();
  comprobar('lo de acercarse más no viene hecho', !await hecho());
  await foto('mover-2');
  let n = 0;
  for (; n < 12 && !await hecho(); n++) {
    a = await aro();
    if (movil) {
      // Que los dos dedos caigan en lo que se ve del aparato
      const l = await libre();
      const cx = Math.max(l.x + 70, Math.min(a.cx, l.x + l.w - 70));
      const cy = Math.max(l.y + 20, Math.min(a.cy, l.y + l.h - 20));
      await dedo('touchStart', [cx - 25, cy], [cx + 25, cy]);
      for (let i = 1; i <= 12; i++) { await dedo('touchMove', [cx - 25 - i * 3, cy], [cx + 25 + i * 3, cy]); await espera(30); }
      await dedo('touchEnd');
    } else { await page.mouse.move(a.cx, a.cy); await page.keyboard.down('Control'); await page.mouse.wheel(0, -120); await page.keyboard.up('Control'); }
    await espera(1500);
  }
  await llegar();
  await foto('mover-2-hecho');
  comprobar('acercarse más, con dos dedos o la rueda', await hecho(), `${n} gestos`);
  await siguiente();
  comprobar('pasear no viene hecho', !await hecho());
  for (n = 0; n < 15 && !await hecho(); n++) {
    const l = await libre();
    a = await aro();
    // Hacia donde diga la vista: si ya se ha pasado, se vuelve
    const [dx, dy] = [l.x + l.w / 2 - a.cx, l.y + l.h / 2 - a.cy].map((v, i) => Math.max(-0.6 * (i ? l.h : l.w), Math.min(0.6 * (i ? l.h : l.w), v)));
    const de = await vacio(l.x + l.w / 2 - dx / 2, l.y + l.h / 2 - dy / 2);
    await arrastra(de, [de[0] + dx, de[1] + dy]);
    await espera(1200);
  }
  await foto('mover-3-hecho');
  comprobar('pasear hasta el oscilador 12, arrastrando', await hecho(), `${n} gestos`);
  await siguiente();
  const l = await libre();
  const donde = await vacio(l.x + l.w / 2, l.y + l.h / 2);
  const que = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return `${e.className || e.id || e.tagName} de ${e.parentElement?.className || e.parentElement?.id}`; }, donde);
  await doble(...donde);
  await llegar();
  comprobar('y otro doble toque vuelve', await hecho(), `${donde.map(Math.round)}, ${que}`);
}

if (toca('los-mandos')) {
  await empezar('los-mandos');
  await gira((v, [x, y], i) => (i < 40 ? [x, y - 2] : null));
  comprobar('girar arrastrando hacia arriba', await hecho(), String(await frecuencia()));
  await siguiente();
  // Hacia la derecha para correr, y abajo, hasta 5
  let desde = 0;
  await gira((v, [x, y], i) => { desde = i; return v > 5.05 && y < ALTO - 5 ? [Math.min(ANCHO - 5, x + (i < 40 ? 8 : 0)), y + 1] : null; });
  comprobar('deprisa: hacia la derecha, de una vez', await hecho(), `${await frecuencia()} en ${desde} tirones`);
  await siguiente();
  for (let i = 0; i < 6 && !await hecho(); i++) {
    const { cx } = await aro();
    await gira((v, [, y]) => {
      const falta = Math.abs(v - 5.5);
      if (falta < 0.012 || y < 4 || y > ALTO - 4) return null;
      // Lejos, a la derecha, y según se acerca, hacia la izquierda: a unos veinte píxeles de llegar, siempre
      const corre = Math.max(-1, Math.min(1, Math.log10(falta * 50)));
      return [Math.max(5, Math.min(ANCHO - 5, cx + 200 * corre)), y + (v > 5.5 ? 1 : -1)];
    });
  }
  comprobar('fino: hacia la izquierda, hasta 5,5', await hecho(), String(await frecuencia()));
  await siguiente();
  await acercarse();
  await menu();
  await foto('mando-menu');
  const reiniciar = page.locator('.pip-context-menu__item', { hasText: 'Reiniciar Frequency' });
  await elige(reiniciar.first());
  comprobar('Reiniciar, en el menú del mando, lo deja en 6', await hecho(), String(await frecuencia()));
  await siguiente();
  await gira((v, [x, y], i) => (i < 40 ? [x, y - 2] : null));
  await espera(800);
  await foto('deshacer-flecha');
  comprobar('movido, brilla la flecha de deshacer', /2 de 2/.test(await titulo()), await titulo());
  const a = await aro();
  const movido = await frecuencia();
  await tocar(a.cx, a.cy, 60);
  await espera(600);
  comprobar('la flecha que brilla deshace, y el mando vuelve', await hecho() && await frecuencia() === 6, `${movido} → ${await frecuencia()}`);
}

if (toca('pines-y-colores')) {
  await empezar('pines-y-colores');
  // Con el dedo, un toque lo señala y otro lo pone
  const pon = async () => { await acercarse(); const a = await aro(); for (let i = 0; i < (movil ? 2 : 1) && !await hecho(); i++) await tocar(a.cx, a.cy, 60); await espera(400); };
  const colorea = async (nombre) => {
    await acercarse();
    await menu();
    await foto(`pin-menu-${nombre}`);
    await elige(page.locator('.pin-color-menu__option', { hasText: nombre }).first());
  };
  await pon();
  comprobar('el pin blanco', await hecho());
  await siguiente();
  await colorea('Verde');
  comprobar('verde, desde el menú del pin', await hecho());
  await siguiente();
  await colorea('Morado');
  comprobar('morado, desde el menú del pin', await hecho());
  await siguiente();
  await pon();
  comprobar('el de la orden sale gris', await hecho() && await page.evaluate(() => window._synthApp.largeMatrixControl.pinesPuestos()[0][2]) === 'GREY');
  await siguiente();
  await colorea('Morado');
  comprobar('y en la de control, morado', await hecho());
  await siguiente();
  await pon();
  comprobar('el del osciloscopio sale rojo', await hecho() && await page.evaluate(() => window._synthApp.largeMatrixAudio.pinesPuestos().at(-1)[2]) === 'RED', await page.evaluate(() => JSON.stringify(window._synthApp.largeMatrixAudio.pinesPuestos())));
}

if (toca('seguir-la-senal')) {
  await empezar('seguir-la-senal');
  const encendidos = () => page.evaluate(() => [...document.querySelectorAll('[class*="flow-highlight"], [class*="signal-flow"]')].map(e => `${e.id} ${[...e.classList].filter(c => /flow/.test(c))}`));
  const senala = async () => {
    const a = await aro();
    // Entre sus mandos no queda tanto aire
    const [x, y] = await vacio(a.cx, a.cy, 0);
    if (movil) await tocar(x, y, 60); else { await page.mouse.move(5, 5); await page.mouse.move(x, y, { steps: 6 }); }
    await espera(700);
  };
  await acercarse();
  if (!await hecho()) await senala();
  comprobar('señalar el oscilador', await hecho(), JSON.stringify(await encendidos()));
  await espera(1500); await llegar();
  await foto('flujo-lejos');
  comprobar('y se ve entero, con los dos encendidos', (await encendidos()).length >= 2 && await page.evaluate(() => window.__synthNavState.scale / window.__synthNavState.escalaDeEncaje() < 1.2));
  await siguiente();
  await acercarse();
  if (!await hecho()) await senala();
  comprobar('señalar el filtro', await hecho(), JSON.stringify(await encendidos()));
  await foto('flujo-cerca');
}

if (toca('guardar-y-grabar')) {
  await empezar('guardar-y-grabar');
  const abreMenu = async () => { const a = await aro(); await tocar(a.cx, a.cy, 60); await espera(500); };
  const enMenu = (sel) => page.locator(sel);
  const cierra = () => elige(page.locator('.patch-browser__close'));
  await abreMenu();
  await foto('menu-abierto');
  await elige(enMenu('#btnPatches'));
  await espera(600);
  await foto('patches');
  await page.locator('.patch-browser__name-input').fill('Probando');
  await elige(page.locator('.patch-browser__btn--primary', { hasText: 'Guardar nuevo' }));
  await foto('patches-guardado');
  await cierra();
  comprobar('guardar, desde el menú', await hecho());
  await siguiente();
  const era = await frecuencia();
  await gira((v, [x, y], i) => (i < 60 ? [x + 2, y - 2] : null));
  comprobar('cambiarlo', await hecho());
  await siguiente();
  await abreMenu();
  await elige(enMenu('#btnPatches'));
  await espera(600);
  if (movil) { await elige(page.locator('.patch-browser__item').first()); await foto('patches-elegido'); await elige(page.locator('.patch-browser__action-btn', { hasText: /^Cargar$/ })); await elige(page.locator('.confirm-dialog__btn--confirm')); }
  else await page.locator('.patch-browser__item').first().dblclick();
  await espera(1500);
  await foto('patches-cargado');
  await cierra();
  comprobar('cargarlo, sin salir del tutorial', await hecho() && await frecuencia() === era, `${era} ${await frecuencia()}`);
  await siguiente();
  await abreMenu();
  await foto('menu-grabar');
  await elige(enMenu('#btnRecord'));
  await espera(600);
  comprobar('graba, y la luz pasa al mando', /2 de 3/.test(await titulo()), await titulo());
  await gira((v, [x, y], i) => (i < 60 ? [x + 2, y - 2] : null));
  await espera(600);
  const baja = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
  await foto('menu-parar');
  await abreMenu();
  await foto('menu-parar-abierto');
  if (await enMenu('#btnRecord').isVisible() && !await hecho()) await elige(enMenu('#btnRecord'));
  const fichero = await baja;
  await espera(500);
  comprobar('para, y el fichero baja', !!fichero && await hecho(), fichero?.suggestedFilename() ?? await texto());
  await foto('grabado');
}

await acabar();
