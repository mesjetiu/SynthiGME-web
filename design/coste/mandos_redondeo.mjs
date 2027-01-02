// ¿Redondea el navegador a px entero el sitio de un mando, en la foto? Un mando corrido de octavo en octavo de px, capa a capa.
//   node design/coste/mandos_redondeo.mjs
import { abrir } from '../tutoriales/servir.mjs';

const { page, cerrar } = await abrir({ web: '../../src', ancho: 1480, alto: 924, dpr: 2 });
try {
  const r = await page.evaluate(async () => {
    const { crearFotografo } = await import('/assets/js/utils/instantaneaPanel.js');
    const foto = crearFotografo();
    const sal = [];
    const casos = [['panel-3', '.knob--vernier'], ['panel-4', '.knob--vernier'], ['panel-3', '.sgme-osc__knob:not(.knob--vernier)'], ['panel-2', '.knob']];
    for (const [id, sel] of casos) {
      const p = document.getElementById(id), el = p?.querySelector(sel);
      if (!el) { sal.push([id, sel, 'no está']); continue; }
      const de = p.getBoundingClientRect(), c = el.getBoundingClientRect(), k = p.offsetWidth / de.width;
      const x = (c.left - de.left) * k, y = (c.top - de.top) * k, w = c.width * k;
      sal.push([id, el.className, 'sitio', x.toFixed(3), y.toFixed(3), w.toFixed(3), 'position', getComputedStyle(el).position, 'transform', getComputedStyle(el).transform]);
      const gira = el.querySelector('.knob-inner, .vernier-rotor');
      const capas = { gira: '.knob-center, .vernier-ring, .vernier-counter', fijo: '.knob-inner, .vernier-rotor', };
      for (const [capa, fuera] of Object.entries(capas)) for (const g of capa === 'gira' ? [0, 37] : [0]) {
        let base = null; const fila = [];
        for (let d = 0; d <= 8; d++) {
          const l = await foto.fotografiarTrozo(p, 2, { x: Math.floor(x) - 6, y: Math.floor(y) - 6, ancho: Math.ceil(w) + 14, alto: Math.ceil(w) + 14 }, { limpiar: (clon) => {
            const m = clon.querySelectorAll(sel); const q = [...m].find(n => n.className === el.className) || m[0];
            q.style.position = 'relative'; q.style.left = `${d / 8}px`;
            for (const f of q.querySelectorAll(fuera)) f.style.visibility = 'hidden';
            q.querySelector('.knob-inner, .vernier-rotor').style.transform = `rotate(${g}deg)`;
          } });
          const a = l.lienzo.getContext('2d').getImageData(0, 0, l.lienzo.width, l.lienzo.height).data;
          if (!base) { base = a; fila.push(0); continue; }
          // contra la primera, tal cual y corrida 2 píxeles (1 px)
          const n = l.lienzo.width; let [s, s2] = [0, 0];
          for (let i = 8; i < a.length; i++) { if ((i >> 2) % n < 2) continue; s += Math.abs(a[i] - base[i]); s2 += Math.abs(a[i] - base[i - 8]); }
          fila.push(`${(s / a.length).toFixed(2)}|${(s2 / a.length).toFixed(2)}`);
        }
        sal.push([id, capa, g, fila.join('  ')]);
      }
    }
    return sal;
  });
  for (const l of r) console.log(l.join(' '));
} finally { await cerrar(); }
