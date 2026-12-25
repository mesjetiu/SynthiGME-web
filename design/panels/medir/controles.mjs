// En la página de verdad: los controles que no son mandos (de los mandos, pagina.mjs) contra el hueco, el recuadro o la
// marca que les dibuja el fondo y, si no tienen nada dibujado, contra sus hermanos. En px del panel (760×760).
//   node design/panels/medir/controles.mjs [tabla.csv] [umbral]                          (WEB=../../docs para lo compilado)
// dx, dy: lo que el control se aparta (+ a la derecha, + abajo). Escribe la tabla entera e imprime lo que pasa del umbral.
import { writeFileSync } from 'node:fs';
import { abrir } from '../../tutoriales/servir.mjs';

const [, , tabla, umbral = 0.3] = process.argv;
const { page, espera, cerrar } = await abrir({ ancho: 1440, alto: 810, dpr: 2, ...(process.env.WEB && { web: process.env.WEB }) });
await espera(2500);
const filas = await page.evaluate(() => {
  const salida = [];
  const panelDe = (id) => {
    const p = document.getElementById(id), svg = p.querySelector('.panel-inline-bg svg'), r = p.getBoundingClientRect();
    const m = svg ? svg.getScreenCTM().inverse() : new DOMMatrix([760 / r.width, 0, 0, 760 / r.width, -r.left * 760 / r.width, -r.top * 760 / r.width]);
    const caja = (e) => {
      const b = e.getBoundingClientRect(), a = new DOMPoint(b.left, b.top).matrixTransform(m), z = new DOMPoint(b.right, b.bottom).matrixTransform(m);
      return { x: (a.x + z.x) / 2, y: (a.y + z.y) / 2, w: z.x - a.x, h: z.y - a.y };
    };
    const formas = [...svg?.querySelectorAll('rect,path,use') ?? []].filter(e => !e.closest('defs')).map(e => ({ t: e.tagName, id: e.getAttribute('href') ?? '', o: Number(e.getAttribute('transform')?.match(/[ ,](-?[\d.]+)\)/)?.[1]), ...caja(e) }));
    
    return { id, formas, de: (s) => [...p.querySelectorAll(s)].filter(e => e.getBoundingClientRect().width && !e.closest('.pip-panel-preview')).map(caja) };
  };
  const pon = (P, control, c, contra, dx, dy) => salida.push({ panel: P.id, control, ...c, contra, dx, dy });
  /** Contra la forma que cumpla la condición, la más pequeña. */
  const hueco = (P, control, c, contra, vale) => {
    const f = P.formas.filter(s => Math.abs(s.x - c.x) < 8 && Math.abs(s.y - c.y) < 8 && vale(s)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
    pon(P, control, c, f ? contra : 'SIN HUECO', f && c.x - f.x, f && c.y - f.y);
  };
  /** Contra la recta de paso igual que mejor pasa por todos los de la fila (o la columna). */
  const hermanos = (P, control, cs, eje, contra) => {
    const n = cs.length, im = (n - 1) / 2, vm = cs.reduce((s, c) => s + c[eje], 0) / n;
    const paso = cs.reduce((s, c, i) => s + (i - im) * (c[eje] - vm), 0) / cs.reduce((s, c, i) => s + (i - im) ** 2, 0);
    const otro = eje === 'x' ? 'y' : 'x', om = cs.reduce((s, c) => s + c[otro], 0) / n;
    cs.forEach((c, i) => {
      const d = { [eje]: c[eje] - vm - (i - im) * paso, [otro]: c[otro] - om };
      pon(P, `${control} ${i + 1}`, c, `${contra} (paso ${paso.toFixed(2)})`, d.x, d.y);
    });
  };

  const p1 = panelDe('panel-1');
  hermanos(p1, 'piloto de envolvente', p1.de('.envelope-shaper__led'), 'y', 'sus hermanos');
  hermanos(p1, 'pulsador GATE', p1.de('.envelope-shaper__gate-btn'), 'y', 'sus hermanos');

  const p2 = panelDe('panel-2');
  const [pantalla] = p2.de('.gould-screen');
  hueco(p2, 'pantalla del osciloscopio', pantalla, 'su hueco', s => s.t === 'rect' && s.w > 170);
  hueco(p2, 'pantalla del osciloscopio', pantalla, 'la retícula', s => s.t === 'path' && s.w > 165);
  // Los pulsados, como si estuvieran sueltos: bajan 1 px
  const metidos = p2.de('.gould-button.is-in').map(c => c.x);
  const botones = p2.de('.gould-button').map(c => metidos.includes(c.x) ? { ...c, y: c.y - 1 } : c), regleta = p2.formas.find(s => s.t === 'rect' && Math.abs(s.w - 117.4) < 0.5 && s.h < 13);
  hueco(p2, 'botón Inv', botones[0], 'su hueco (suelto; pulsado baja 1 px)', s => s.t === 'rect' && s.w < 20);
  const fila = botones.slice(1);
  pon(p2, 'los siete botones de disparo', { x: (fila[0].x + fila[6].x) / 2, y: fila[0].y, w: fila[6].x - fila[0].x + fila[0].w, h: fila[0].h }, 'su regleta (sueltos; pulsados bajan 1 px)', (fila[0].x + fila[6].x) / 2 - regleta.x, fila[0].y - regleta.y);
  hermanos(p2, 'botón de disparo', fila, 'x', 'sus hermanos');
  p2.de('.gould-slider').forEach((c, i) => hueco(p2, `deslizante AC/Gnd/DC ${i + 1}`, c, 'su marco', s => s.t === 'rect' && s.w < 35));
  hueco(p2, 'frecuencímetro', p2.de('.freq-meter-display')[0], 'su ventana', s => s.t === 'rect' && s.w > 300);

  const p3 = panelDe('panel-3');
  const llaves = p3.de('.sgme-osc__switch-wrap .toggle-switch__base');
  llaves.forEach((c, i) => {
    const osc = p3.formas.filter(s => s.id === '#p3-oscilador').sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
    if (i === 0) p3.ref = [c.x - osc.x, c.y - osc.y];
    pon(p3, `llave HI/LO ${i + 1}`, c, 'el dibujo de su oscilador, como el 1', c.x - osc.x - p3.ref[0], c.y - osc.y - p3.ref[1]);
  });

  const p4 = panelDe('panel-4');
  const barras = p4.formas.filter(s => s.t === 'rect' && Math.abs(s.w - 73.5) < 0.1).map(s => s.x).sort((a, b) => a - b).filter((x, i, v) => !i || x - v[i - 1] > 5);
  const ventanas = p4.de('.voltmeter__window');
  ventanas.forEach((c, i) => {
    hueco(p4, `ventana del voltímetro ${i + 1}`, c, 'su esfera', s => (s.id === '#p4-escala' || s.t === 'rect') && s.w > 70);
    pon(p4, `ventana del voltímetro ${i + 1}`, c, 'la barra negra de debajo', c.x - barras[i]);
  });
  p4.de('.synth-toggle__track').forEach((c, i) => pon(p4, `interruptor del voltímetro ${i + 1}`, c, 'la barra negra de encima', c.x - barras[i]));
  p4.de('.rotary-switch__body').forEach((c, i) => hueco(p4, `selector RETRIGGER ${i + 1}`, c, 'su raya', s => s.t === 'path' && s.h > 30));
  const visor = p4.de('.seq-event-time-display__bezel')[0];
  pon(p4, 'visor SEQUENCER EVENT TIME', visor, 'el eje de los ocho voltímetros', visor.x - (barras[0] + barras[7]) / 2);

  const p7 = panelDe('panel-output');
  const eje = 380;
  p7.de('.panel7-joystick-pad').forEach((c, i) => {
    pon(p7, `joystick ${i + 1}`, c, 'el eje del panel, simétrico', i ? c.x - 570 : c.x - 190, 0);
    const palo = p7.de('.joystick-handle')[i];
    pon(p7, `palanca del joystick ${i + 1}`, palo, 'su joystick', palo.x - c.x, palo.y - c.y);
  });
  for (const [nombre, sel, alto] of [['llaves del secuenciador', '.panel7-seq-switch .toggle-switch__base', 19.5], ['teclas del secuenciador', '.panel7-seq-button', 27]]) {
    const cs = p7.de(sel), r = p7.formas.find(s => s.t === 'rect' && Math.abs(s.h - alto) < 0.1 && s.w > 240);
    const medio = (cs[0].x + cs[7].x) / 2;
    pon(p7, `las ocho ${nombre}`, { x: medio, y: cs[0].y, w: cs[7].x - cs[0].x + cs[0].w, h: cs[0].h }, 'su franja (solo a lo ancho)', medio - r.x);
    pon(p7, `la franja de las ${nombre}`, r, 'el eje del panel', r.x - eje);
    hermanos(p7, nombre, cs, 'x', 'sus hermanas');
  }
  hermanos(p7, 'llave OFF de canal', p7.de('.output-channel__switch-wrap .toggle-switch__base'), 'x', 'sus hermanas');
  p7.de('.output-channel__slider-shell').forEach((c, i) => {
    const r = p7.formas.filter(s => s.id === '#p7-agujeros').sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x))[0];
    pon(p7, `deslizador de canal ${i + 1}`, c, 'su ranura (solo a lo ancho)', c.x - r.x);
    const rayas = p7.formas.filter(s => s.id === '#p7-escala-izq').sort((a, b) => a.x - b.x)[i];
    pon(p7, `deslizador de canal ${i + 1}`, c, 'la raya del 10 (canto de arriba del asa)', undefined, c.y - c.h / 2 - (rayas.o + 583.7 - 640));
  });

  for (const id of ['panel-5', 'panel-6']) {
    const P = panelDe(id), [rejilla] = P.de('.matrix-rejilla'), [pines] = P.de('.matrix-pines'), [mesa] = P.de('table.matrix');
    pon(P, 'capa de los pines', pines, 'la rejilla dibujada', pines.x - rejilla.x, pines.y - rejilla.y);
    pon(P, 'tabla que se toca', mesa, 'la rejilla dibujada', mesa.x - rejilla.x, mesa.y - rejilla.y);
  }
  for (const id of ['panel-a', 'panel-b', 'panel-c']) {
    const P = panelDe(id), cs = P.de('.regleta-enchufe'), filas = [];
    for (const c of cs) { const f = filas.find(v => Math.abs(v[0].y - c.y) < 5); f ? f.push(c) : filas.push([c]); }
    // Los grupos de una fila (de serie y añadidos), cada uno con su paso
    for (const f of filas) f.sort((a, b) => a.x - b.x);
    const grupos = filas.flatMap(f => {
      const paso = Math.min(...f.slice(1).map((c, i) => c.x - f[i].x));
      return f.reduce((g, c, i) => (i && c.x - f[i - 1].x < paso * 1.1 ? g.at(-1).push(c) : g.push([c]), g), []);
    });
    grupos.forEach((f, i) => { if (f.length > 2) hermanos(P, `enchufe, grupo ${i + 1},`, f, 'x', 'sus hermanos'); });
  }
  return salida;
});
const n = (v) => v === undefined ? '' : (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
const linea = (f) => [f.panel, `"${f.control}"`, n(f.x), n(f.y), n(f.w), n(f.h), `"${f.contra}"`, n(f.dx), n(f.dy)].join(',');
if (tabla) writeFileSync(tabla, `panel,control,x,y,ancho,alto,contra,dx,dy\n${filas.map(linea).join('\n')}\n`);
const corridos = filas.filter(f => Math.max(Math.abs(f.dx ?? 0), Math.abs(f.dy ?? 0)) > umbral || f.contra === 'SIN HUECO');
console.log(`${filas.length} medidas, ${corridos.length} pasan de ${umbral} px`);
for (const f of corridos) console.log(`${f.panel} ${f.control} | ${f.contra} | ${n(f.dx)} ${n(f.dy)}`);
await cerrar();
