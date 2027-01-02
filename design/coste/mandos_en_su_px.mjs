//   [FR=1: con la fracción en la lámina, como ahora] [SALE=datos.json] node design/coste/mandos_en_su_px.mjs
// OJO: compone las piezas un 18 % más claras que la foto, y en la pantalla no lo son (LEEME.md, IMG5c); vale para saber qué casilla gana, no para la regla.
// Todos los mandos, sin tarjeta: chapa sin mandos + las piezas de la lámina en cada casilla de px entero, contra la foto con ellos, al tamaño de la foto.
import { writeFileSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';

const FR = process.env.FR ?? '0';
const { page, cerrar } = await abrir({ web: '../../src', ancho: 1480, alto: 924, dpr: 2, parches: { 'mandosQueGiran.js': (t) => t
  .replace('[caja.fx, caja.fy] = [caja.x % 1, caja.y % 1];', FR === '0' ? '[caja.fx, caja.fy] = [0, 0];' : '$&')
  .replace('  return {\n    async preparar', '  window.__mqg = { mandos, sitios, AIRE, get lamina() { return lamina; } };\n  return {\n    async preparar') } });
try {
  await page.waitForFunction(() => window.__mqg?.lamina, null, { timeout: 90000 });
  const r = await page.evaluate(async (FR) => {
    const { crearFotografo } = await import('/assets/js/utils/instantaneaPanel.js');
    const foto = crearFotografo(), { mandos, sitios, AIRE, lamina } = window.__mqg, sal = [];
    const q0 = 2;
    for (const c of mandos.values()) { c.g0 = c.gira.style.transform; c.gira.style.transform = 'rotate(0deg)'; }
    for (const id of new Set([...mandos.values()].map(c => c.id))) {
      const p = document.getElementById(id);
      const con = (await foto.fotografiar(p, q0, { paraTextura: true })).getContext('2d');
      const sin = await foto.fotografiar(p, q0, { paraTextura: true, limpiar: (cl) => { for (const el of cl.querySelectorAll('[data-gira]')) for (const q of el.querySelectorAll('.knob-inner, .vernier-rotor, .knob-center, .vernier-ring, .vernier-counter')) q.style.visibility = 'hidden'; } });
      for (const c of mandos.values()) {
        if (c.id !== id) continue;
        const rot = sitios.get(c.rotor), fijo = sitios.get(c.encima(c.cifra?.textContent ?? '')), X = Math.floor(c.caja.x) - AIRE, Y = Math.floor(c.caja.y) - AIRE, w = (rot.ancho + 2) * q0, h = (rot.alto + 2) * q0;
        const A = con.getImageData(X * q0, Y * q0, w, h).data, res = {};
        for (const capa of ['junto']) for (const dx of FR === '0' ? [0, 1] : [0]) for (const dy of FR === '0' ? [0, 1] : [0]) {
          const t = new OffscreenCanvas(w, h).getContext('2d'); t.drawImage(sin, -X * q0, -Y * q0);
          for (const s of [rot, fijo]) t.drawImage(lamina, s.x * q0, s.y * q0, s.ancho * q0, s.alto * q0, dx * q0, dy * q0, s.ancho * q0, s.alto * q0);
          const B = t.getImageData(0, 0, w, h).data; let [s, m] = [0, 0];
          for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); s += d; if (d > m) m = d; }
          res[`${dx}${dy}`] = [+(s / A.length / 0.75).toFixed(3), m];
        }
        sal.push({ id, clase: [...c.el.classList].filter(x => !/^(knob|is-|en-)$/.test(x)).join('.'), x: c.caja.x, y: c.caja.y, w: c.caja.ancho, res });
      }
    }
    return sal;
  }, FR);
  if (process.env.SALE) writeFileSync(process.env.SALE, JSON.stringify(r));
  // Por clase: de qué fracción a qué casilla, y lo que queda
  const g = new Map();
  for (const m of r) { const [d, v] = Object.entries(m.res).sort((a, b) => a[1][0] - b[1][0])[0]; const k = `${m.id} ${m.clase.slice(0, 60)} ${m.w.toFixed(2)}`; (g.get(k) || g.set(k, []).get(k)).push({ fx: m.x % 1, fy: m.y % 1, d, v, bien: d === `${Math.round(m.x % 1)}${Math.round(m.y % 1)}` }); }
  for (const [k, l] of g) console.log(`${k} n=${l.length} media<=${Math.max(...l.map(q => q.v[0]))} peor<=${Math.max(...l.map(q => q.v[1]))} redondeo=${l.filter(q => q.bien).length} mal: ${l.filter(q => !q.bien).slice(0, 6).map(q => `${q.fx.toFixed(2)},${q.fy.toFixed(2)}->${q.d}`).join(' ')} peores: ${[...l].sort((a, b) => b.v[1] - a.v[1]).slice(0, 2).map(q => `${q.fx.toFixed(2)},${q.fy.toFixed(2)}->${q.d} ${q.v}`).join(' ')}`);
} finally { await cerrar(); }
