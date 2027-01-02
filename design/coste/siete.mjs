// El panel 7 inclinado: tres faders y tres perillas, movidos en su relieve, contra su foto (ui/vistaHibrida.js, `mandosAparte`).
// Las perillas, contra la foto rehecha en esa misma postura. El asa de los faders nunca vuelve a la foto mientras hay relieve:
// se compara con la de otro árbol que la lleve en la foto (el mismo guion con WEB=ese, en otra carpeta), y luego siete.py.
// Además, quién pide foto al moverlos, y fotograma a fotograma, el paso a plano y la vuelta.
// OJO: el panel 7 se llama `panel-output` en la página, no `panel-7`.
//   GUARDA=carpeta [WEB=../../src] [PUERTO=] node design/coste/siete.mjs ; python3 design/coste/siete.py <carpeta> <carpeta del otro> <sale.png>
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { abrir } from '../tutoriales/servir.mjs';

const E = process.env, C = path.resolve(E.GUARDA), POSTURAS = [0.1, 0.35, 0.5, 0.8], grados = (p) => Math.round(p * 300 - 150) + 0.5;
mkdirSync(C, { recursive: true });
const mirilla = () => {
  const M = window.__siete = { pide: [], pinturas: [], grabando: false, caja: null };
  const limpiar = WebGL2RenderingContext.prototype.clear;
  let pendiente = false;
  WebGL2RenderingContext.prototype.clear = function (...a) {
    limpiar.apply(this, a);
    if (!M.grabando || pendiente || this.canvas.width < innerWidth * 0.9 || this.getParameter(this.FRAMEBUFFER_BINDING)) return;
    pendiente = true;
    queueMicrotask(() => {
      pendiente = false;
      const r = this.canvas.getBoundingClientRect(), e = this.canvas.width / r.width, c = M.caja, [w, h] = [c.width, c.height].map(v => Math.round(v * e)), d = new Uint8Array(w * h * 4);
      this.readPixels(Math.round((c.x - r.left) * e), this.canvas.height - Math.round((c.y - r.top) * e) - h, w, h, this.RGBA, this.UNSIGNED_BYTE, d);
      // Seguidas e iguales, una sola vez
      const o = M.pinturas.at(-1);
      if (o && o.d.length === d.length && !d.some((x, i) => x !== o.d[i])) { o.veces++; return; }
      M.pinturas.push({ w, h, d, veces: 1, asas: window.__synthVistaHibrida.inst?.estado.get('panel-output').leido?.asa?.some(a => a.aparte) ?? null });
    });
  };
};
const parches = { 'instantaneasPaneles.js': (t) => t.replace('if (suyos.length) {', `if (suyos.length) { if (id === 'panel-output') window.__siete?.pide.push(...suyos.map(c => [c.type, c.attributeName, c.oldValue, c.target.nodeType === 1 ? c.target.getAttribute(c.attributeName) : c.target.data, (c.target.nodeType === 1 ? c.target : c.target.parentElement).className].map(v => String(v).slice(0, 80)).join(' | ')));`) };
const { page, cerrar, errores, parada, espera } = await abrir({ web: E.WEB ?? '../../src', ancho: 1480, alto: 924, dpr: 2, antes: mirilla, parches });
try {
  await page.addStyleTag({ content: '.luces-escenario, .knob-tooltip, .toast { visibility: hidden !important }' });
  await page.waitForFunction(() => window.synthEscenaLista, null, { timeout: 90000 });
  const sitios = await page.evaluate(async () => {
    // Inclinado, el sitio en la página no es el del lienzo
    const { objeto } = (await import('/assets/js/ui/proyeccionPanel.js')).proyeccionDe('panel-output', 40), panel = document.getElementById('panel-output');
    const tres = (q) => { const l = [...document.querySelectorAll(`#panel-output ${q}`)]; return [l[0], l[l.length >> 1], l.at(-1)]; }, lista = [];
    const pon = (el, clase, m) => { let [x, y] = [0, 0]; for (let e = el; e && e !== panel; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
      const q = objeto({ x, y, w: el.offsetWidth, h: el.offsetHeight }), [a, b] = ['x', 'y'].map(c => q.map(p => p[c])), [x0, y0] = [Math.min(...a) - m, Math.min(...b) - m];
      el.dataset.prueba = lista.length; lista.push({ clase, x: x0, y: y0, width: Math.max(...a) + m - x0, height: Math.max(...b) + m - y0 }); };
    tres('.output-channel__slider').forEach((e, i) => pon(e, `fader ${i + 1}`, 6));
    tres('.output-channel-module .knob').forEach((e, i) => pon(e, `perilla ${i + 1}`, 5));
    window.__ponA = (p, g) => {
      for (const el of document.querySelectorAll('[data-prueba]')) {
        // Sin el suceso `input`: sin la mano encima, el fader lo toma por un toque fuera del asa y vuelve a su sitio
        if (el.matches('input')) { el.value = +el.min + (el.max - el.min) * p; el.closest('.output-channel__slider-wrap').querySelector('.output-channel__value').textContent = (p * 10).toFixed(2); }
        else { el.querySelector('.knob-inner').style.transform = `rotate(${g}deg)`; el.setAttribute('aria-valuenow', String(g)); }
      }
    };
    return lista;
  });
  writeFileSync(path.join(C, 'sitios.json'), JSON.stringify(sitios));
  const estado = () => page.evaluate(() => { const e = window.__synthVistaHibrida.inst?.estado.get('panel-output'); return e ? [e.deCuando, e.parcheado, e.sucio && !e.leve] : null; });
  const vaciar = () => page.evaluate(() => window.__siete.pide.splice(0));
  // `caret`: si no, la captura le cambia el estilo a cada fader, y eso pide una foto
  const foto = async (n) => writeFileSync(path.join(C, `${n}.png`), await page.screenshot({ caret: 'initial' }));
  const quieto = async () => { await espera(1600); await parada(); await espera(400); };
  const mia = await page.evaluate(() => !!window.__synthVistaHibrida.inst);
  const rehacer = async () => { if (mia) await page.evaluate(() => window.__synthVistaHibrida.inst.rehacerEsos('panel-output')); await quieto(); };
  // Lo que ocupa el panel inclinado y plano, con sus mandos en alto
  const poner = (t) => page.evaluate(async (t) => { const m = await import('/assets/js/utils/muebleState.js'); m.setAplanado(t); window.__synthVistaHibrida.repintar(); }, t);
  const caja = () => page.evaluate(() => { const c = document.getElementById('panel-output').getBoundingClientRect(); return [c.left, c.top - 15, c.right, c.bottom]; });
  const inclinado = await caja(); await poner(1); await espera(500); const plano = await caja(); await poner(0); await quieto();
  const junto = [0, 1].map(i => Math.max(0, Math.min(inclinado[i], plano[i]))).concat([Math.min(1480, Math.max(inclinado[2], plano[2])), Math.min(924, Math.max(inclinado[3], plano[3]))]);
  await page.evaluate(([a, b, c, d]) => { window.__siete.caja = { x: a, y: b, width: c - a, height: d - b }; }, junto);
  console.log('el panel, inclinado', inclinado.map(Math.round), 'plano', plano.map(Math.round));
  await rehacer();
  for (const p of POSTURAS) {
    await vaciar();
    const antes = await estado();
    for (const d of [0.03, 0.015, 0]) { await page.evaluate(([a, g]) => window.__ponA(a, g), [p + d, grados(p + d)]); await espera(60); }
    if (mia) await espera(1500); else await quieto();
    await foto(`pieza-${p}`);
    const pide = await vaciar(), luego = await estado();
    console.log(`${p}: al moverlos, ${pide.length} cambios piden foto${mia ? `; foto entera nueva: ${antes[0] !== luego[0]}, trozos: ${antes[1] !== luego[1]}` : ''}`);
    for (const q of new Set(pide)) console.log(`   ${q}`);
    await rehacer(); await foto(`foto-${p}`);
  }
  // A plano y de vuelta: de golpe, que es cuando cambia quién pone las asas. Sin mover ningún mando
  if (mia) for (const [n, t] of [['a-plano', 1], ['de-vuelta', 0]]) {
    await page.evaluate(() => { Object.assign(window.__siete, { pinturas: [], grabando: true }); });
    await poner(t);
    // Que haya fotogramas antes, mientras se hace la foto y después
    for (let i = 0; i < 24; i++) { await page.evaluate(() => window.__synthVistaHibrida.repintar()); await espera(150); }
    await quieto(); await page.evaluate(() => window.__synthVistaHibrida.repintar()); await espera(300);
    const n0 = await page.evaluate(() => { const M = window.__siete; M.grabando = false; return M.pinturas.map(p => ({ w: p.w, h: p.h, veces: p.veces, asas: p.asas })); });
    for (let i = 0; i < n0.length; i++) {
      const b = await page.evaluate((i) => { const s = window.__siete.pinturas[i].d; let t = ''; for (let j = 0; j < s.length; j += 32768) t += String.fromCharCode(...s.subarray(j, j + 32768)); return btoa(t); }, i);
      writeFileSync(path.join(C, `${n}-${String(i).padStart(3, '0')}.rgba`), Buffer.from(b, 'base64'));
    }
    writeFileSync(path.join(C, `${n}.json`), JSON.stringify(n0));
    console.log(`${n}: ${n0.length} pinturas distintas (${n0.map(p => `${p.veces}${p.asas ? 'a' : ''}`).join(' ')}); con las asas aparte, ${n0.filter(p => p.asas).length}`);
    await foto(n);
  }
  for (const e of new Set(errores)) if (!/404|ServiceWorker/.test(e)) console.log('error:', e.slice(0, 200));
} finally { await cerrar(); }
