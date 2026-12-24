#!/usr/bin/env node
// El mando que se agarra se pinta el último de su panel (utils/capaDeMando.js). Con cada uno levantado,
// ¿siguen oyendo todos los demás? Mira cinco puntos de cada mando. Sale con 1 si alguno queda tapado.
// Uso:  node design/zoom-general/probar_capa_mando.mjs [panel-1,panel-3]
import { abrir } from '../tutoriales/servir.mjs';

const PANELES = (process.argv[2] || 'panel-1,panel-2,panel-3,panel-4,panel-output').split(',');
const { page, espera, cerrar } = await abrir({ tactil: false, ancho: 1600, alto: 1000, almacen: { 'synthigme-vista-general': 'plana' } });
let fallos = 0;
for (const id of PANELES) {
  await page.evaluate((p) => window.__synthAnimateToPanel(p, 100), id);
  await espera(3500);
  const r = await page.evaluate(async (id) => {
    const { aSuCapa, deSuCapa } = await import('/assets/js/utils/capaDeMando.js');
    const p = document.getElementById(id);
    p.classList.remove('en-lienzo', 'en-pausa');
    const SE_AGARRAN = '.knob, .output-channel__slider, .panel7-joystick-pad';
    const MANDOS = `${SE_AGARRAN}, button, .synth-toggle, .rotary-switch, .output-channel__switch, .panel7-seq-button, input, [role=slider], [role=button], [role=switch]`;
    const mandos = [...p.querySelectorAll(MANDOS)].filter(e => { const c = e.getBoundingClientRect(); return c.width && c.top > 0 && c.bottom < innerHeight; });
    const puntos = mandos.flatMap(e => {
      const c = e.getBoundingClientRect();
      return [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.15], [0.5, 0.85]].map(([a, b]) => [c.left + a * c.width, c.top + b * c.height]);
    });
    const loQueOye = () => puntos.map(([x, y]) => document.elementFromPoint(x, y)?.closest(MANDOS));
    const antes = loQueOye();
    const tapados = new Set();
    const seAgarran = mandos.filter(e => e.matches(SE_AGARRAN));
    for (const m of seAgarran) {
      aSuCapa(m);
      loQueOye().forEach((e, i) => { if (e !== antes[i]) tapados.add(`${m.className} tapa ${antes[i]?.className}`); });
      deSuCapa(m);
    }
    return { mandos: mandos.length, levantados: seAgarran.length, tapados: [...tapados] };
  }, id);
  const bien = r.levantados > 0 && !r.tapados.length;
  if (!bien) fallos++;
  console.log(`${bien ? '✔' : '✘'} ${id}: ${r.levantados} levantados, ${r.mandos} mandos mirados`, r.tapados.slice(0, 8).join('; '));
}
await cerrar();
process.exit(fallos ? 1 : 0);
