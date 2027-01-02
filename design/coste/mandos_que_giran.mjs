// ¿Se ve igual un mando girando que en su foto? (ui/mandosQueGiran.js). Gira de cada clase unos cuantos, los mira pintados aparte
// y, cuando han vuelto a la foto, otra vez. De vara, la foto del trozo contra la del panel entero, que ya convivían.
// Y fotograma a fotograma, del lienzo: el cambio mayor que hay al volver a la foto, con el mando quieto.
// OJO: esto último no vale: lee el lienzo vacío, que es negro opaco. Para eso, parpadeo.mjs.
//   [ANCHO=1480 ALTO=924 DPR=2] [DE=1: cuántos de cada clase] [GUARDA=carpeta] node design/coste/mandos_que_giran.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { abrir } from '../tutoriales/servir.mjs';

const E = process.env, ANGULOS = [-120, -37, 0, 64.5, 143];
const { page, cerrar, errores } = await abrir({ web: E.WEB ?? '../../src', ancho: +(E.ANCHO ?? 1480), alto: +(E.ALTO ?? 924), dpr: +(E.DPR ?? 2) });
let mal = 0;
try {
  await page.waitForFunction(() => window.__synthVistaHibrida?.girando?.cuantos().lamina, null, { timeout: 90000 });
  // Y las chapas de debajo de cada mando: con ellas es como empiezan a girar
  await page.waitForFunction(() => { const c = window.__synthVistaHibrida.girando?.cuantos(); return !c || c.chapas === undefined || c.chapas === c.mandos; }, null, { timeout: 60000 }).catch(() => console.log('OJO: faltan chapas'));
  await page.addStyleTag({ content: '.luces-escenario, .knob-tooltip, .toast { visibility: hidden !important }' });
  console.log(JSON.stringify(await page.evaluate(() => window.__synthVistaHibrida.girando.cuantos())));
  // Uno de cada clase y tamaño, que se vea
  const sitios = await page.evaluate((cuantos) => {
    const vistos = new Map(), van = {};
    for (const el of document.querySelectorAll('[data-gira]')) {
      const clase = `${el.closest('.panel').id} ${[...el.classList].filter(c => !/^(knob|is-|en-)$/.test(c)).join('.')} ${el.offsetWidth}`;
      const c = el.getBoundingClientRect();
      if ((van[clase] ?? 0) >= cuantos || c.left < 0 || c.top < 0 || c.right > innerWidth || c.bottom > innerHeight) continue;
      el.dataset.prueba = vistos.size;
      van[clase] = (van[clase] ?? 0) + 1;
      vistos.set(vistos.size, { clase, x: c.left - 3, y: c.top - 3, width: c.width + 6, height: c.height + 6 });
    }
    return [...vistos.values()];
  }, +(E.DE ?? 1));
  const girar = (a) => page.evaluate(async (g) => {
    for (const d of [-3, -1, 0]) {
      for (const el of document.querySelectorAll('[data-prueba]')) el.querySelector('.knob-inner, .vernier-rotor').style.transform = `rotate(${g + d}deg)`;
      await new Promise(r => setTimeout(r, 30));
    }
  }, a);
  const sueltos = (n) => page.waitForFunction((k) => (k ? window.__synthVistaHibrida.girando.cuantos().sueltos >= k : !window.__synthVistaHibrida.girando.cuantos().sueltos), n, { timeout: 60000 });
  const mirar = async () => { await page.waitForTimeout(250); return page.screenshot(); };
  const frente = (a, b) => page.evaluate(async ([p, q, cajas, k]) => {
    const [A, B] = await Promise.all([p, q].map(async (u) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${u}`)).blob()); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return c; }));
    return cajas.map(({ x, y, width, height }) => {
      const r = [x, y, width, height].map(v => Math.round(v * k)), [m, n] = [A, B].map(c => c.getImageData(...r).data);
      let [suma, peor] = [0, 0];
      for (let i = 0; i < m.length; i++) { const d = Math.abs(m[i] - n[i]); suma += d; peor = Math.max(peor, d); }
      return { media: suma / (m.length * 0.75), peor };
    });
  }, [a.toString('base64'), b.toString('base64'), sitios, +(E.DPR ?? 2)]);
  // Cada fotograma del lienzo, desde que el mando está quieto: el que más cambia respecto al de antes
  const seguir = () => page.evaluate(([cajas, k]) => {
    const gl = window.__synthVistaHibrida.girando && [...document.querySelectorAll('canvas')].filter(c => c.width >= innerWidth * k * 0.9).find(c => !c.getContext('2d'));
    const s = window.__sigue = { n: 0, lienzo: !!gl, v: cajas.map(() => [0, 0]), sigue: true };
    if (!gl) return;
    const de = gl.getBoundingClientRect(), e = gl.width / de.width, antes = [];
    const paso = () => {
      if (!s.sigue) return;
      cajas.forEach(({ x, y, width, height }, i) => {
        const [w, h] = [width, height].map(v => Math.round(v * e)), c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
        c.drawImage(gl, -Math.round((x - de.left) * e), -Math.round((y - de.top) * e));
        const m = c.getImageData(0, 0, w, h).data, o = antes[i];
        antes[i] = m;
        // Un fotograma en que no se pinta deja el lienzo vacío: no es un cambio
        if (!m.some(Boolean)) { antes[i] = o; return; }
        if (!o) return;
        let [suma, peor] = [0, 0];
        for (let j = 0; j < m.length; j++) { const d = Math.abs(m[j] - o[j]); suma += d; peor = Math.max(peor, d); }
        s.v[i] = [Math.max(s.v[i][0], suma / (m.length * 0.75)), Math.max(s.v[i][1], peor)];
      });
      s.n++;
      requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }, [sitios, +(E.DPR ?? 2)]);
  const seguido = () => page.evaluate(() => { window.__sigue.sigue = false; return window.__sigue; });
  const peores = sitios.map(() => ({ aparte: [0, 0], vara: [0, 0], salto: [0, 0], giro: [0, 0] }));
  const apunta = (que, lista) => lista.forEach((d, i) => { const p = peores[i][que]; p[0] = Math.max(p[0], d.media); p[1] = Math.max(p[1], d.peor); });
  let antes = null;
  for (const a of ANGULOS) {
    await girar(a); await sueltos(sitios.length);
    const girando = await mirar();
    await seguir();
    await sueltos(0);
    const parado = await mirar();
    const s = await seguido();
    console.log(`${a}°: ${s.n} fotogramas seguidos${s.lienzo ? '' : ', SIN LIENZO'}`);
    apunta('salto', s.v.map(([media, peor]) => ({ media, peor })));
    apunta('aparte', await frente(girando, parado));
    if (antes) apunta('giro', await frente(antes, parado));
    antes = parado;
    if (E.GUARDA) { mkdirSync(E.GUARDA, { recursive: true }); writeFileSync(path.join(E.GUARDA, `girando-${a}.png`), girando); writeFileSync(path.join(E.GUARDA, `parado-${a}.png`), parado); }
  }
  // La vara: la misma postura, en la foto de su trozo y en la del panel entero
  await page.evaluate(() => window.__synthVistaHibrida.inst.rehacerTodas());
  await page.waitForTimeout(1000);
  await page.waitForFunction(() => [...window.__synthVistaHibrida.inst.estado.values()].every(e => !e.sucio && !e.haciendose), null, { timeout: 90000 });
  apunta('vara', await frente(antes, await mirar()));
  const n = ([m, p]) => `${m.toFixed(2)} / ${p}`;
  console.log('diferencia, de 0 a 255, media / la mayor: aparte contra su foto · dos fotos suyas · de un fotograma al siguiente, al volver · (un giro de verdad)');
  sitios.forEach((s, i) => console.log(`${s.clase}: ${n(peores[i].aparte)} · ${n(peores[i].vara)} · ${n(peores[i].salto)} · (${n(peores[i].giro)})`));
  if (E.GUARDA) writeFileSync(path.join(E.GUARDA, 'sitios.json'), JSON.stringify(sitios.map((s, i) => ({ ...s, ...peores[i] }))));
  if (errores.length) { mal = 1; console.log(`errores: ${errores[0].slice(0, 300)}`); }
} finally { await cerrar(); }
process.exit(mal);
