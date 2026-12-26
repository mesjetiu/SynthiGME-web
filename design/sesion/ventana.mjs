// La ventana flotante de un panel con el dedo, en los tres navegadores (I1b de CADENA-2.md): de dos dedos a uno sigue
// moviéndose; ningún mando queda debajo de los bordes de estirarla, y aun así se estira por todos.
// Uso: WEB=http://127.0.0.1:8123/ NAVEGADOR=chromium|firefox|webkit [WEBKIT=ruta] [SOLO=dedos|bordes] node design/sesion/ventana.mjs <carpeta>
import { abrirConDedo } from './conDedo.mjs';

const carpeta = process.argv[2];
const cual = process.env.NAVEGADOR ?? 'chromium';
const solo = process.env.SOLO;
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
const fallos = [];

/** Lo que se toca y no es de estirar: de cada mando, en cuántos de sus puntos manda otro (se mira en una rejilla de 7 × 7). */
const TAPADOS = (id) => `(() => {
  const v = document.querySelector('.pip-container[data-panel-id="${id}"]') ?? document.querySelector('#${id}').closest('.pip-container');
  const caja = v.getBoundingClientRect(), sale = [];
  for (const m of v.querySelectorAll('.pip-viewport-inner > .panel :is(.knob, .knob-inner, .synth-toggle, .rotary-switch, .output-fader, .output-channel__slider-wrap, .output-channel__switch-wrap, .pin-btn, .joystick-pad, .panel7-joystick-pad, button, input, select)')) {
    if (m.closest('.pip-panel-preview')) continue;
    const r = m.getBoundingClientRect();
    if (!r.width || !r.height || (r.x > caja.x + 34 && r.y > caja.y + 34 && r.right < caja.right - 34 && r.bottom < caja.bottom - 34)) continue;
    let hay = 0, tapa = 0; const por = {};
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
      const x = r.x + r.width * (i + 0.5) / 7, y = r.y + r.height * (j + 0.5) / 7;
      const e = document.elementFromPoint(x, y);
      if (!e || !v.contains(e)) continue;
      hay++;
      const quien = e.closest('.pip-resize-edge, .pip-resize-handle, .pip-marco__cerrar');
      if (quien) { tapa++; por[quien.dataset.edge ?? 'cerrar'] = (por[quien.dataset.edge ?? 'cerrar'] ?? 0) + 1; }
    }
    if (tapa) sale.push({ que: m.getAttribute('aria-label') || m.id || m.className.toString().slice(0, 40), ancho: Math.round(r.width), alto: Math.round(r.height), tapa: Math.round(100 * tapa / hay), por });
  }
  return { ventana: [caja.x, caja.y, caja.width, caja.height].map(Math.round), sale };
})()`;

for (const [nombre, ancho, alto] of [['tumbado', 764, 324], ['pie', 390, 780]]) {
  const { js, dedo, foto, cerrar } = await abrirConDedo(cual, ancho, alto, fallos);
  const bien = (que, ok, detalle = '') => { if (!ok) fallos.push(`${nombre}: ${que} ${detalle}`); console.log(`${ok ? 'BIEN' : 'MAL '} ${cual} ${nombre}: ${que} ${detalle}`); };
  try {
    for (let i = 0; i < 90 && !await js(`!!window._synthApp?.sesiones && !document.querySelector('#splash:not(.hidden)')`); i++) await dormir(1000);
    await dormir(4000);
    await js(`document.querySelector('.confirm-dialog__btn--cancel')?.click()`);
    // Siempre en el mismo sitio: si no, se abre donde la dejó la prueba de antes
    // En qué ha caído el dedo: Chromium, si hay un mando cerca, se lo da a él, y entonces no se prueba la ventana
    await js(`(document.addEventListener('pointerdown', (e) => { window.__cae = !!e.target.closest('.knob, .knob-inner, .knob-wrapper, button'); }, true), true)`);
    const enMando = () => js('window.__cae');
    const abre = async (id, donde = '') => { await js(`(window.__synthPipDebug.closeAll(), true)`); await dormir(700); await js(`(window.__synthPipDebug.open('${id}'${donde}), true)`); await dormir(1800); };
    const LADO = 190, EN_MEDIO = `, { x: ${(ancho - LADO) / 2}, y: ${nombre === 'pie' ? 250 : 66}, width: ${LADO}, height: ${LADO}, scale: ${LADO / 760} }`;
    const ventana = () => js(`window.__synthPipDebug.list()[0] ?? null`);

    const donde = {};
    const pon = async (id, x, y) => { donde[id] = [x, y]; await dedo('touchStart', x, y, id); await dormir(40); };
    const quita = async (id) => { delete donde[id]; await dedo('touchEnd', 0, 0, id); await dormir(40); };
    const mueve = async (a, pasos = 10) => {
      const de = { ...donde };
      for (let i = 1; i <= pasos; i++) {
        for (const id in a) { donde[id] = de[id].map((v, k) => Math.round(v + (a[id][k] - v) * i / pasos)); await dedo('touchMove', ...donde[id], Number(id)); }
        await dormir(20);
      }
    };
    /** La caja que se ve, con lo que lleve a medias. */
    const caja = () => js(`(() => { const r = document.querySelector('.pip-container').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    const dif = (a, b) => [b.x - a.x, b.y - a.y];
    const cerca = ([x, y], [u, v], e) => Math.abs(x - u) <= e && Math.abs(y - v) <= e;
    const mandos = () => js(`[...document.querySelectorAll('.pip-viewport-inner > .panel [role=slider]')].map(k => k.getAttribute('aria-valuenow') ?? k.getAttribute('aria-valuetext')).join()`);

    // Con los dos dedos en la chapa, con el que queda sobre un mando, y con el segundo en el marco
    if (solo !== 'bordes') for (const caso of ['chapa', 'mando', 'marco']) for (const seVa of [0, 1]) {
      const di = `${caso}, se levanta el ${seVa + 1}.º:`, quedan = 1 - seVa;
      await abre('panel-1', EN_MEDIO);
      // Un sitio de chapa, un mando y un sitio del marco, buscados en lo que hay debajo
      const sitios = await js(`(() => {
        const v = document.querySelector('.pip-container'), r = v.getBoundingClientRect(), chapa = [];
        for (let y = r.y + 30; y < r.bottom - 30; y += 4) for (let x = r.x + 30; x < r.right - 30; x += 4) { // Lejos de los mandos: Chromium le da el toque al más cercano
          if ([[0, 0], [-9, 0], [9, 0], [0, -9], [0, 9]].every(([i, j]) => { const e = document.elementFromPoint(x + i, y + j); return e && v.contains(e) && !e.closest('.knob, .knob-inner, .knob-wrapper, button'); })) chapa.push([Math.round(x), Math.round(y)]); }
        const cerca = (x, y) => chapa.toSorted((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0];
        const m = [...v.querySelectorAll('.pip-viewport-inner > .panel .knob')].map(k => k.getBoundingClientRect()).map(k => [Math.round(k.x + k.width / 2), Math.round(k.y + k.height / 2)]);
        const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
        const mc = (x, y) => m.toSorted((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0];
        return { a: cerca(cx - 40, cy), b: cerca(cx + 40, cy), mandoA: mc(cx - 40, cy), mandoB: mc(cx + 40, cy), marco: [Math.round(r.right - 60), Math.round(r.y - 24)] };
      })()`);
      const a = caso === 'mando' && quedan === 0 ? sitios.mandoA : sitios.a;
      const b = caso === 'marco' ? sitios.marco : caso === 'mando' && quedan === 1 ? sitios.mandoB : sitios.b;
      const valores = await mandos();
      const v0 = await caja();
      await pon(0, ...a);
      if (caso !== 'mando' || quedan !== 0) {
        await mueve({ 0: [a[0] - 20, a[1] + 12] });
        await dormir(60);
        const d = dif(v0, await caja());
        if (await enMando()) console.log(`SIN PROBAR ${cual} ${nombre}: ${di} con uno, que el navegador se lo ha dado a un mando`);
        else bien(`${di} con uno se mueve`, cerca(d, [-20, 12], 3), d.map(Math.round).join());
      }
      const v1 = await caja();
      await pon(1, ...b);
      const v1b = await caja();
      bien(`${di} al poner el otro no salta`, cerca(dif(v1, v1b), [0, 0], 1.5), dif(v1, v1b).map(Math.round).join());
      const p = donde[0], q = donde[1];
      await mueve({ 0: [p[0] - 15, p[1]], 1: [q[0] + 15, q[1]] });
      const v2 = await caja();
      bien(`${di} con dos crece`, v2.w > v1.w * 1.05, `${Math.round(v1.w)} → ${Math.round(v2.w)}`);
      await quita(seVa);
      await dormir(60);
      const v3 = await caja();
      bien(`${di} al levantarlo no salta`, cerca([v3.x - v2.x, v3.w - v2.w], [0, 0], 2) && Math.abs(v3.y - v2.y) < 2, [v3.x - v2.x, v3.y - v2.y, v3.w - v2.w].map(v => v.toFixed(1)).join());
      const de = donde[quedan];
      await mueve({ [quedan]: [de[0] + 50, de[1] + 30] }, 20);
      await dormir(60);
      const v4 = await caja();
      const d4 = dif(v3, v4);
      bien(`${di} el que queda la sigue moviendo`, d4[0] > 34 && d4[0] < 52 && d4[1] > 18 && d4[1] < 32 && Math.abs(v4.w - v3.w) < 1, `${d4.map(Math.round)} de 50,30`);
      // Otra vez a dos y a uno, deprisa y cayendo donde se levantó: no es un doble toque, que la cerraría
      const w = donde[quedan];
      await pon(seVa, w[0] + (seVa ? 45 : -45), w[1]);
      await mueve({ [seVa]: [w[0] + (seVa ? 30 : -30), w[1]] }, 3);
      await quita(seVa);
      const v5 = await caja();
      bien(`${di} a dos otra vez, y encoge`, v5.w < v4.w - 5, `${Math.round(v4.w)} → ${Math.round(v5.w)}`);
      await dormir(60);
      const w2 = donde[quedan];
      await mueve({ [quedan]: [w2[0] - 40, w2[1]] }, 20);
      await dormir(700);
      const v6 = await caja();
      await mueve({ [quedan]: [w2[0] - 60, w2[1]] });
      bien(`${di} y a uno, también`, dif(v5, v6)[0] < -24 && Math.abs(v6.w - v5.w) < 1, dif(v5, v6).map(Math.round).join());
      await quita(quedan);
      await dormir(700);
      bien(`${di} la ventana sigue abierta y ningún mando ha girado`, !!await ventana() && await mandos() === valores);
      bien(`${di} al acabar no queda el gesto puesto`, !await js('!!window.__synthPipGestureActive'));
    }

    // Estirarla: por fuera, en el marco, y por la chapa de dentro donde la hay
    if (solo !== 'dedos') {
      for (const dentro of [false, true]) for (const borde of ['right', 'bottom', 'left', 'top', 'corner']) {
        await abre(dentro ? 'panel-4' : 'panel-1', EN_MEDIO);
        const de = await js(`(() => {
          const v = document.querySelector('.pip-container'), r = v.getBoundingClientRect(), f = ${dentro} ? -6 : 12;
          const en = (k) => ({ right: [r.right + f, r.y + k * r.height], left: [r.x - f, r.y + k * r.height], bottom: [r.x + k * r.width, r.bottom + f], top: [r.x + k * r.width, r.y - f], corner: [r.right + f, r.bottom + f] })['${borde}'].map(Math.round);
          for (let k = 0.15; k < 0.85; k += 0.02) { const e = document.elementFromPoint(...en(k)); if (${dentro} ? e?.closest('.pip-content') && !e.closest('.knob, .knob-inner, .knob-wrapper') : e?.dataset?.edge === '${borde}') return en(k); }
          return null;
        })()`);
        if (!de && dentro) { console.log(`SIN CHAPA junto al borde: ${borde}`); continue; }
        if (!de) { bien(`hay por dónde estirarla: ${borde}${dentro ? ' por dentro' : ''}`, false); continue; }
        const v0 = await caja();
        const s = { right: [25, 0], left: [-25, 0], bottom: [0, 25], top: [0, -25], corner: [25, 25] }[borde];
        await pon(0, ...de);
        if (dentro && await enMando()) { console.log(`SIN PROBAR ${cual} ${nombre}: ${borde} por dentro, que el navegador se lo ha dado a un mando`); await quita(0); continue; }
        await mueve({ 0: [de[0] + s[0], de[1] + s[1]] }); await dormir(100); await quita(0); await dormir(200);
        const v1 = await caja();
        bien(`se estira: ${borde}${dentro ? ' por dentro' : ''}`, Math.abs(v1.w - v0.w - 25) < 4, `${Math.round(v1.w - v0.w)} px`);
      }
    }

    if (solo !== 'dedos') {
      const paneles = await js(`[...document.querySelectorAll('.panel[id]')].map(p => p.id)`);
      for (const id of paneles) {
        await abre(id);
        if (!await ventana()) { console.log(`sin ventana: ${id}`); continue; }
        const { ventana: v, sale } = await js(TAPADOS(id));
        bien(`${id}: ningún mando debajo de un borde`, !sale.length, `ventana ${v}${sale.map(s => `\n      ${s.que} (${s.ancho}×${s.alto}): ${s.tapa} % ${JSON.stringify(s.por)}`).slice(0, 12).join('')}${sale.length > 12 ? `\n      y ${sale.length - 12} más` : ''}`);
      }
      await foto(`${carpeta}/${cual}-${nombre}-bordes.png`);
    }
  } catch (e) { fallos.push(`${nombre}: ${e.stack}`); }
  await cerrar();
}
for (const f of fallos) console.error('✗', cual, f.split('\n')[0]);
console.log(cual, fallos.length ? 'MAL' : 'bien');
process.exit(fallos.length ? 1 : 0);
