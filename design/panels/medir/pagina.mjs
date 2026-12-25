// Lo que se ve en la página: el centro de cada mando contra la punta de su ▼ y el centro del rótulo que tiene encima, en
// px del panel (760×760). Todos los paneles con fondo vectorial.
//   node design/panels/medir/pagina.mjs [tabla.csv] [carpeta de capturas] [umbral]      (WEB=../../docs para lo compilado)
// Escribe la tabla entera e imprime solo lo que se aparta más del umbral (0,3 px).
import { mkdirSync, writeFileSync } from 'node:fs';
import { abrir } from '../../tutoriales/servir.mjs';

const [, , tabla, fotos, umbral = 0.3] = process.argv;
const { page, espera, cerrar } = await abrir({ ancho: 1440, alto: 810, dpr: 2, ...(process.env.WEB && { web: process.env.WEB }) });
await espera(2500);

const filas = await page.evaluate(() => {
  const salida = [];
  for (const panel of document.querySelectorAll('.panel')) {
    const svg = panel.querySelector('.panel-inline-bg svg');
    if (!svg) continue;
    const m = svg.getScreenCTM().inverse();
    const aPanel = (x, y) => { const p = new DOMPoint(x, y).matrixTransform(m); return [p.x, p.y]; };
    const caja = (e) => {
      const r = e.getBoundingClientRect();
      const [[x0, y0], [x1, y1]] = [aPanel(r.left, r.top), aPanel(r.right, r.bottom)];
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, x0, x1, y0, y1 };
    };
    // Los ▼: trazados de tres puntos, con la base horizontal arriba; sueltos o en el dibujo que pone un <use>
    const puntas = [];
    const mirar = (path, ctm) => {
      const d = path.getAttribute('d') ?? '';
      if (!/^M[^A-Za-z]*L[^A-Za-z]*L?[^A-Za-z]*[Zz]/.test(d)) return;
      const n = d.split(/[Zz]/)[0].match(/-?\d*\.?\d+/g)?.map(Number);
      if (n?.length !== 6 || Math.abs(n[1] - n[3]) > 0.05 || n[5] - n[1] < 4) return;
      const p = new DOMPoint(n[4], n[5]).matrixTransform(ctm);
      puntas.push(aPanel(p.x, p.y));
    };
    for (const p of svg.querySelectorAll('path')) if (!p.closest('defs')) mirar(p, p.getScreenCTM());
    for (const u of svg.querySelectorAll('use')) {
      const dibujo = svg.querySelector(u.getAttribute('href'));
      for (const p of dibujo?.querySelectorAll('path') ?? []) mirar(p, u.getScreenCTM());
    }
    const textos = [...svg.querySelectorAll('text')].filter(t => !t.closest('defs')).map(caja);
    for (const k of panel.querySelectorAll('.knob')) {
      const c = caja(k);
      // Lo dibujado dentro (el dial), por si estuviera corrido en su propia caja
      const dentro = caja(k.querySelector('.knob-raster-graphic, .vernier-ring, .knob-inner svg, .slow-motion-dial__escala') ?? k);
      const p = puntas.filter(([x, y]) => Math.abs(x - c.x) < 6 && c.y - y > 15 && c.y - y < 45).sort((a, b) => b[1] - a[1])[0];
      const encima = textos.filter(t => Math.abs(t.x - c.x) < 32 && t.x1 - t.x0 < 65 && c.y - t.y > 34 && c.y - t.y < 48);
      const cerca = encima.length && Math.max(...encima.map(t => t.y));
      const renglon = encima.filter(t => Math.abs(t.y - cerca) < 2);
      salida.push({
        panel: panel.id, mando: k.getAttribute('aria-label') ?? k.closest('[id]').id, x: c.x, y: c.y,
        dial: Math.hypot(dentro.x - c.x, dentro.y - c.y), punta: p && p[0] - c.x, hueco: p && c.y - p[1],
        rotulo: renglon.length ? (Math.min(...renglon.map(t => t.x0)) + Math.max(...renglon.map(t => t.x1))) / 2 - c.x : undefined
      });
    }
  }
  return salida;
});
const n = (v, d = 2) => v === undefined ? '' : v.toFixed(d);
const csv = filas.map(f => [f.panel, `"${f.mando}"`, n(f.x), n(f.y), n(f.dial), n(f.punta), n(f.hueco), n(f.rotulo)].join(','));
if (tabla) writeFileSync(tabla, `panel,mando,x,y,dial_en_su_caja,punta_dx,punta_a_centro,rotulo_dx\n${csv.join('\n')}\n`);
for (const id of new Set(filas.map(f => f.panel))) {
  const de = filas.filter(f => f.panel === id);
  const con = de.filter(f => f.punta !== undefined);
  const peor = (c) => Math.max(0, ...de.map(f => Math.abs(f[c] ?? 0))).toFixed(2);
  console.log(`${id}: ${de.length} mandos, ${con.length} con ▼; ${con.filter(f => Math.abs(f.punta) > umbral).length} corridos, peor ${peor('punta')}; rótulo, peor ${peor('rotulo')}; dial, peor ${peor('dial')}`);
}
if (fotos) {
  mkdirSync(fotos, { recursive: true });
  for (const [nombre, id, x, y] of [['p4-seguidor2', 'panel-4', 95.5, 690], ['p7-pan6', 'panel-output', 0, 0], ['p1-fil3', 'panel-1', 0, 0]]) {
    const de = filas.filter(f => f.panel === id);
    const f = x ? { x, y } : id === 'panel-output' ? de.filter(d => d.punta !== undefined).sort((a, b) => a.y - b.y || a.x - b.x).at(-3) : de[2];
    // Una página aparte con el fondo solo y un círculo en el centro del mando: el dibujo, sin la vista en medio
    const svg = await page.evaluate((i) => document.querySelector(`#${i} .panel-inline-bg svg`).outerHTML, id);
    await page.evaluate(([s, p]) => {
      document.querySelector('#medida')?.remove();
      const d = document.createElement('div');
      d.id = 'medida'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#e8e4e0;overflow:hidden';
      d.innerHTML = s; document.body.append(d);
      const v = d.querySelector('svg');
      v.setAttribute('viewBox', `${p.x - 48} ${p.y - 52} 96 96`);
      v.style.cssText = 'position:absolute;left:0;top:0;width:480px;height:480px';
      v.insertAdjacentHTML('beforeend', `<path d="M${p.x} ${p.y - 48}V${p.y + 30}" stroke="#d02020" stroke-width=".3"/><circle cx="${p.x}" cy="${p.y}" r="30" fill="none" stroke="#d02020" stroke-width=".4"/>`);
    }, [svg, f]);
    await page.screenshot({ path: `${fotos}/${nombre}.png`, clip: { x: 0, y: 0, width: 480, height: 480 } });
  }
}
await cerrar();
