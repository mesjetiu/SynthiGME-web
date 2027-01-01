// ¿Se ve igual un mando girando que en su foto? (ui/mandosQueGiran.js). Gira de cada clase unos cuantos, los mira pintados aparte
// y, cuando han vuelto a la foto, otra vez. De vara, la foto del trozo contra la del panel entero, que ya convivían.
//   [ANCHO=1480 ALTO=924 DPR=2] [ZOOM=1] [GUARDA=carpeta] node design/coste/mandos_que_giran.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { abrir } from '../tutoriales/servir.mjs';

const E = process.env, ANGULOS = [-120, -37, 0, 64.5, 143];
const { page, cerrar, errores } = await abrir({ web: E.WEB ?? '../../src', ancho: +(E.ANCHO ?? 1480), alto: +(E.ALTO ?? 924), dpr: +(E.DPR ?? 2) });
let mal = 0;
try {
  await page.waitForFunction(() => window.__synthVistaHibrida?.girando?.cuantos().lamina, null, { timeout: 90000 });
  await page.addStyleTag({ content: '.luces-escenario, .knob-tooltip, .toast { visibility: hidden !important }' });
  console.log(JSON.stringify(await page.evaluate(() => window.__synthVistaHibrida.girando.cuantos())));
  // Uno de cada clase y tamaño, que se vea
  const sitios = await page.evaluate(() => {
    const vistos = new Map();
    for (const el of document.querySelectorAll('[data-gira]')) {
      const clase = `${el.closest('.panel').id} ${[...el.classList].filter(c => !/^(knob|is-|en-)$/.test(c)).join('.')} ${el.offsetWidth}`;
      const c = el.getBoundingClientRect();
      if (vistos.has(clase) || c.left < 0 || c.top < 0 || c.right > innerWidth || c.bottom > innerHeight) continue;
      el.dataset.prueba = vistos.size;
      vistos.set(clase, { clase, x: c.left - 3, y: c.top - 3, width: c.width + 6, height: c.height + 6 });
    }
    return [...vistos.values()];
  });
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
  const peores = sitios.map(() => ({ aparte: [0, 0], vara: [0, 0], giro: [0, 0] }));
  const apunta = (que, lista) => lista.forEach((d, i) => { const p = peores[i][que]; p[0] = Math.max(p[0], d.media); p[1] = Math.max(p[1], d.peor); });
  let antes = null;
  for (const a of ANGULOS) {
    await girar(a); await sueltos(sitios.length);
    const girando = await mirar();
    await sueltos(0);
    const parado = await mirar();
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
  console.log('diferencia, de 0 a 255, media / la mayor: aparte contra su foto · dos fotos suyas · (un giro de verdad)');
  sitios.forEach((s, i) => console.log(`${s.clase}: ${n(peores[i].aparte)} · ${n(peores[i].vara)} · (${n(peores[i].giro)})`));
  if (errores.length) { mal = 1; console.log(`errores: ${errores[0].slice(0, 300)}`); }
} finally { await cerrar(); }
process.exit(mal);
