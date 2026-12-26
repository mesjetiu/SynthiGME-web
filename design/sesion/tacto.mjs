// El tacto de la vista y de los interruptores, con dedos de verdad en los tres navegadores (I1 de CADENA-2.md):
// de dos dedos a uno la vista sigue; un toque cambia el interruptor y su cartel se queda; y lo que tarda cada uno.
// Uso: WEB=http://127.0.0.1:8123/ NAVEGADOR=chromium|firefox|webkit [WEBKIT=ruta] [SOLO=vista|carteles] node design/sesion/tacto.mjs <carpeta>
import { abrirConDedo } from './conDedo.mjs';

const carpeta = process.argv[2];
const cual = process.env.NAVEGADOR ?? 'chromium';
const solo = process.env.SOLO;
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
const fallos = [];

/** Lo que se toca: nombre, selector, y cómo se lee su estado. El primer oscilador, que en ventana cae junto al borde de estirarla. */
const TOCADOS = [
  ['HI/LO de un oscilador', '[aria-label="Osc 1 range"]', 'cambia'],
  ['encendido de un canal', '[aria-label="Channel 1 power"]', 'cambia'],
  ['interruptor del voltímetro', '.voltmeter .synth-toggle', 'cambia'],
  ['esfera del voltímetro', '.voltmeter__window, .voltmeter svg', 'lee'],
  ['selector giratorio', '.rotary-switch', 'cambia'],
  ['interruptor del secuenciador', '.panel7-sequencer button[data-switch-name], button[data-switch-name="runClock"]', 'cambia'],
  ['botón del secuenciador', '.panel7-seq-button', 'pulsa'],
];

for (const [nombre, ancho, alto] of [['tumbado', 764, 324], ['pie', 390, 780]]) {
  const { js, dedo, foto, cerrar } = await abrirConDedo(cual, ancho, alto, fallos);
  const bien = (que, ok, detalle = '') => { if (!ok) fallos.push(`${nombre}: ${que} ${detalle}`); console.log(`${ok ? 'BIEN' : 'MAL '} ${cual} ${nombre}: ${que} ${detalle}`); };
  try {
    for (let i = 0; i < 90 && !await js(`!!window._synthApp?.sesiones && !document.querySelector('#splash:not(.hidden)')`); i++) await dormir(1000);
    await dormir(4000);
    await js(`document.querySelector('.confirm-dialog__btn--cancel')?.click()`);
    const vista = () => js(`window.__synthSerializeViewportState()`);
    const aPanel = async (id) => { await js(`(window.__synthAnimateToPanel('${id}', 100), true)`); await dormir(1800); };
    /** Mueve los dedos (id → [x, y]) hasta donde se diga, en pasos. */
    const donde = {};
    const pon = async (id, x, y) => { donde[id] = [x, y]; await dedo('touchStart', x, y, id); await dormir(40); };
    const quita = async (id) => { delete donde[id]; await dedo('touchEnd', 0, 0, id); await dormir(40); };
    const mueve = async (a, pasos = 8) => {
      const de = { ...donde };
      for (let i = 1; i <= pasos; i++) {
        for (const id in a) { donde[id] = de[id].map((v, k) => Math.round(v + (a[id][k] - v) * i / pasos)); await dedo('touchMove', ...donde[id], Number(id)); }
        await dormir(20);
      }
    };

    if (solo !== 'carteles') for (const seVa of [0, 1]) {
      const quedan = 1 - seVa;
      await aPanel('panel-3');
      const cx = ancho / 2, cy = alto / 2;
      const [a, b] = [[cx - 50, cy], [cx + 50, cy]];
      const v0 = await vista();
      await pon(0, ...a);
      await mueve({ 0: [a[0] - 30, a[1] - 30] });
      const v1 = await vista();
      bien('con un dedo se mueve', Math.hypot(v1.offsetX - v0.offsetX, v1.offsetY - v0.offsetY) > 25);
      await pon(1, ...b);
      await mueve({ 0: [a[0] - 60, a[1] - 40], 1: [b[0] + 20, b[1] - 20] });
      const v2 = await vista();
      bien('con dos, se amplía', v2.scale > v1.scale * 1.05, `${v1.scale.toFixed(3)} → ${v2.scale.toFixed(3)}`);
      await quita(seVa);
      const v3 = await vista();
      bien(`al levantar el ${seVa + 1}.º no salta`, Math.hypot(v3.offsetX - v2.offsetX, v3.offsetY - v2.offsetY) < 2, `${(v3.offsetX - v2.offsetX).toFixed(1)}, ${(v3.offsetY - v2.offsetY).toFixed(1)}`);
      const de = donde[quedan];
      await mueve({ [quedan]: [de[0] + 60, de[1] + 40] }, 12);
      await dormir(60);
      const v4 = await vista();
      const [dx, dy] = [v4.offsetX - v3.offsetX, v4.offsetY - v3.offsetY];
      bien(`y con el ${quedan + 1}.º sigue desplazándose`, Math.abs(dx - 60) < 14 && Math.abs(dy - 40) < 14, `${dx.toFixed(1)}, ${dy.toFixed(1)} de 60, 40`);
      bien('sin cambiar de tamaño', Math.abs(v4.scale / v3.scale - 1) < 0.001);
      // Y otra vez a dos, y a uno
      await pon(seVa, donde[quedan][0] + (seVa ? 100 : -100), donde[quedan][1]);
      const q = donde[quedan], s = donde[seVa];
      await mueve({ [quedan]: [q[0] + (seVa ? 15 : -15), q[1]], [seVa]: [s[0] - (seVa ? 15 : -15), s[1]] });
      const v5 = await vista();
      bien('vuelve a dos y se reduce', v5.scale < v4.scale * 0.95, `${v4.scale.toFixed(3)} → ${v5.scale.toFixed(3)}`);
      await quita(seVa);
      const w = donde[quedan];
      await mueve({ [quedan]: [w[0], w[1] - 40] });
      await dormir(60);
      const v6 = await vista();
      bien('y a uno otra vez', Math.abs(v6.offsetY - v5.offsetY + 40) < 16, `${(v6.offsetY - v5.offsetY).toFixed(1)} de -40`);
      await quita(quedan);
      await dormir(700);
    }

    if (solo !== 'vista') for (const donde2 of ['panel', 'ventana']) for (const [que, sel, hace] of TOCADOS) {
      const hay = await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; window.__e = e; return e.closest('.panel')?.id; })()`);
      if (!hay) { bien(`hay ${que}`, false); continue; }
      const en = donde2 === 'panel' ? '' : ' (en ventana)';
      if (donde2 === 'panel') await aPanel(hay);
      else { await js(`(window.__synthPipDebug.open('${hay}'), true)`); await dormir(2500); }
      const punto = await js(`(() => { const r = window.__e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width]; })()`);
      if (!(punto[0] > 0 && punto[0] < ancho && punto[1] > 0 && punto[1] < alto)) { console.log(`SIN PROBAR ${nombre}: ${que}${en}, fuera de la pantalla`); continue; }
      await js(`(() => { window.__t = {}; const e = window.__e; const pon = (k) => (ev) => { window.__t[k] ??= performance.now(); };
        window.__m?.disconnect(); window.__quita?.();
        const f = { pointerdown: pon('baja'), pointerup: pon('sube'), click: pon('clic') };
        for (const k in f) document.addEventListener(k, f[k], true);
        window.__quita = () => { for (const k in f) document.removeEventListener(k, f[k], true); };
        window.__m = new MutationObserver((l) => { if (!window.__t.sube) return; window.__t.cambia ??= performance.now(); requestAnimationFrame(() => setTimeout(() => { window.__t.pinta ??= performance.now(); })); });
        window.__m.observe(e, { attributes: true, subtree: true, attributeFilter: ['src', 'class', 'data-state', 'style', 'transform'] }); return true; })()`);
      const cartel = () => js(`[...document.querySelectorAll('.knob-tooltip.is-visible')].map(t => t.textContent).join(' | ')`);
      // HI/LO y los canales no dicen el valor en su rótulo: ahí, por la palanca
      const rotulo = () => js(`window.__e.getAttribute('aria-label') + (window.__e.querySelector('.is-down') ? ' ↓' : ' ↑')`);
      const antes = await rotulo();
      await dedo('touchStart', punto[0], punto[1]); await dormir(60); await dedo('touchEnd', punto[0], punto[1]);
      // El WebKit de Playwright no hace un clic de un toque: se lo da la página, que es lo que haría él
      if (cual === 'webkit' && hace !== 'lee') { await dormir(20); await js(`(window.__e.click(), true)`); }
      await dormir(300);
      const c1 = await cartel();
      const t = await js(`(() => { const t = window.__t; return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v - t.sube)])); })()`);
      const despues = await rotulo();
      await dormir(1700);
      const c2 = await cartel();
      if (que.includes('oltímetro')) await foto(`${carpeta}/${cual}-${nombre}-${donde2}-${hace}.png`);
      if (hace === 'cambia') bien(`${que}${en}: un toque lo cambia`, antes !== despues, `${antes} → ${despues}`);
      console.log(`  ms desde que se levanta el dedo: ${JSON.stringify(t)}, ${Math.round(punto[2])} px`);
      bien(`${que}${en}: su cartel, a los 0,3 s y a los 2 s`, !!c1 && !!c2 && !c2.includes('|'), `«${c1}» «${c2}»`);
      if (hace === 'cambia') bien(`${que}${en}: con el valor nuevo`, !!c2 && (/^(Range|Power)/.test(c2) ? c2 === (que.startsWith('HI') ? `Range: ${despues.endsWith('↓') ? 'LO' : 'HI'}` : `Power: ${despues.endsWith('↓') ? 'OFF' : 'ON'}`) : despues.includes(c2)), `«${c2}», ${despues}`);
      await dormir(4500);
      const c3 = await cartel();
      bien(`${que}${en}: y luego se va`, !c3, c3);
      if (donde2 === 'ventana') { await js(`(document.querySelector('.pip-container .pip-close')?.click(), true)`); await dormir(1200); }
    }
  } catch (e) { fallos.push(`${nombre}: ${e.stack}`); }
  await cerrar();
}
for (const f of fallos) console.error('✗', cual, f);
console.log(cual, fallos.length ? 'MAL' : 'bien');
process.exit(fallos.length ? 1 : 0);
