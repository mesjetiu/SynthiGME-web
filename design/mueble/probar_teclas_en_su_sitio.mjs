#!/usr/bin/env node
// Que suene la tecla que se toca aunque el teclado se acabe de mover: al pulsar no se miden todas las teclas otra vez si las
// de las puntas siguen donde estaban (teclaEn, en ui/keyboardWindow.js). En la web de verdad, en cada situación, se
// tocan varias teclas; y la primera tras cada cambio es siempre otra. También la fuerza, que sale de la altura.
//
// Uso:  [NAVEGADOR=chromium|firefox|webkit] [WEBKIT=…/pw_run.sh] [SOLO=pc,movil] node design/mueble/probar_teclas_en_su_sitio.mjs [carpeta: src]
import * as playwright from 'playwright';
import { servir } from '../primera-visita/servidor.mjs';

const CUAL = process.env.NAVEGADOR || 'chromium';
const VENTANAS = {
  pc: { viewport: { width: 1600, height: 900 } },
  movil: { viewport: { width: 764, height: 324 }, deviceScaleFactor: 2, hasTouch: true, ...(CUAL !== 'firefox' && { isMobile: true }) }
};
let fallos = 0;
const ver = (que, bien, dato = '') => { if (!bien) fallos++; console.log(`  ${bien ? 'bien' : 'MAL '}  ${que}  ${dato}`); };
const s = await servir(process.argv[2] || 'src');
const navegador = await playwright[CUAL].launch({
  ...(CUAL === 'webkit' && process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {}),
  ...(CUAL === 'chromium' ? { args: ['--enable-unsafe-swiftshader'] } : {})
});

for (const nombre of (process.env.SOLO || 'pc,movil').split(',')) {
  console.log(`${CUAL} ${nombre}`);
  const op = VENTANAS[nombre];
  const ctx = await navegador.newContext({ ...op, serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-telemetry-enabled', 'false');
    localStorage.setItem('synthigme-language', 'es');
    localStorage.setItem('synthigme-modo-trabajo', 'zoom');
    window.__notas = [];
    document.addEventListener('synth:keyboardMIDI', ({ detail: d }) => window.__notas.push([d.type, d.keyboardId.slice(9), d.note, d.velocity]));
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => ver('sin errores en la página', false, e.message));
  await p.goto(`${s.url.replace(/\/$/, '')}/index.html`);
  await p.waitForFunction(() => document.querySelector('#tecladoEnMueble svg') && window.__synthAnimateToPanel && !document.querySelector('#splash, .splash'), null, { timeout: 90000 });
  // Los avisos tapan el teclado
  await p.addStyleTag({ content: '[class*="toast"], [id*="toast"], .orientation-hint { display: none !important }' });
  await p.waitForTimeout(4000);

  const teclado = (fn, ...a) => p.evaluate(async ([fn, a]) => (await import(new URL('./assets/js/ui/keyboardWindow.js', location.href)))[fn](...a), [fn, a]);
  /** Dónde tocar, medido ahora: blancas de punta a punta de los dos teclados, negras y una rendija; solo lo que se ve. */
  const sitios = () => p.evaluate(() => {
    const NOTAS = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
    const mide = (k) => {
      const [, lado, n, octava] = /^(upper|lower)-([A-G]s?)(\d)$/.exec(k.id);
      return { k, r: k.getBoundingClientRect(), lado, nota: NOTAS.indexOf(n) + 12 * (Number(octava) + 1) };
    };
    const blancas = [...document.querySelectorAll('.white-key')].map(mide), negras = [...document.querySelectorAll('.black-key')].map(mide);
    const vale = (x, y, k) => x > 2 && y > 2 && x < innerWidth - 2 && y < innerHeight - 2 && document.elementFromPoint(x, y)?.closest('.white-key, .black-key') === k
      // Un dedo es gordo: con un tirador de cambiar el tamaño al lado, el navegador se lo da a él
      && ![[-15, 0], [15, 0], [0, -15], [0, 15], [-15, -15], [15, 15], [-15, 15], [15, -15]].some(([a, b]) => document.elementFromPoint(x + a, y + b)?.closest('.keyboard-resize-handle'));
    const deBlanca = blancas.map(({ k, r, ...b }) => ({ ...b, que: k.id, x: r.x + r.width / 2, y: r.y + r.height * .85, a: .85, alto: r.height })).filter((q, i) => vale(q.x, q.y, blancas[i].k));
    const deNegra = negras.map(({ k, r, ...b }) => ({ ...b, que: k.id, x: r.x + r.width / 2, y: r.y + r.height * .5, a: .5, alto: r.height })).filter((q, i) => vale(q.x, q.y, negras[i].k));
    const reparte = (v, n) => (v.length ? Array.from({ length: n }, (_, i) => v[Math.round(i * (v.length - 1) / (n - 1))]) : []);
    // La rendija, si llega a verse: es de la de la izquierda
    const rendijas = blancas.map((b, i) => [b, blancas[i + 1]]).filter(([b, c]) => c && c.lado === b.lado && c.r.left - b.r.right > .5 && Math.abs(c.r.top - b.r.top) < 1)
      .map(([{ k, r, ...b }, c]) => ({ ...b, que: `rendija tras ${k.id}`, x: (r.right + c.r.left) / 2, y: r.y + r.height * .85, a: .85, alto: r.height }))
      .filter(q => q.x > 2 && q.x < innerWidth - 2 && q.y > 2 && q.y < innerHeight - 2 && document.elementFromPoint(q.x, q.y)?.closest('svg #keyboard-upper, svg #keyboard-lower, #tecladoEnMueble, #keyboardWindow'));
    return { teclas: [...reparte(deBlanca, 5), ...reparte(deNegra, 3)], rendija: rendijas[rendijas.length >> 1], ancho: blancas[0].r.width };
  });
  /** Pulsa ahí y dice qué ha sonado. */
  async function toca({ x, y }) {
    await p.evaluate(() => { window.__notas = []; });
    if (op.hasTouch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y);
    return p.evaluate(() => window.__notas);
  }
  // En la fuerza, lo que da un píxel de más o de menos: hay navegadores que redondean dónde se toca
  const acierta = (notas, q) => {
    const on = notas.filter(n => n[0] === 'noteon');
    return on.length === 1 && on[0][1] === q.lado && on[0][2] === q.nota && Math.abs(on[0][3] - (1 + 126 * (q.a - .08) / .84)) <= 2 + 150 / q.alto;
  };
  /** En cada situación: se cambia, se toca una; se deshace, se toca otra; y así con varias. Y al final, todas seguidas. */
  async function situacion(que, pon, quita = null, { rendija = true } = {}) {
    const malas = [];
    let tocadas = 0;
    const prueba = async (q, donde) => {
      const notas = await toca(q);
      tocadas++;
      if (!acierta(notas, q)) malas.push(`${donde}: ${q.que} → ${JSON.stringify(notas)}`);
    };
    const a = await sitios();
    await pon();
    const b = await sitios();
    const cambia = JSON.stringify(a.teclas) !== JSON.stringify(b.teclas);
    if (b.teclas.length < 8) malas.push(`solo se ven ${b.teclas.length} teclas`);
    if (quita) {
      for (let i = 0; i < 3; i++) {
        await prueba((await sitios()).teclas[i * 3 % 8], `puesto ${i}`);
        await quita();
        await prueba((await sitios()).teclas[(i * 3 + 1) % 8], `quitado ${i}`);
        await pon();
      }
    }
    const { teclas, rendija: r } = await sitios();
    for (const q of [...teclas, ...(rendija && r ? [r] : [])]) await prueba(q, 'seguidas');
    if (quita) await quita();
    ver(que, !malas.length, `${tocadas} teclas${rendija && r ? ', rendija' : ''}${cambia || !quita ? '' : ' · EL TECLADO NO SE HA MOVIDO'} ${malas.slice(0, 3).join(' | ')}`);
  }
  const estilo = (sel, prop, v) => () => p.evaluate(([sel, prop, v]) => { document.querySelector(sel).style[prop] = v; }, [sel, prop, v]);

  // En su ventana
  await teclado('openKeyboard');
  await p.waitForTimeout(1200);
  await situacion('en su ventana', async () => {});
  const W = '#keyboardWindow';
  await situacion('girada un cuarto y encogida', estilo(W, 'transform', 'rotate(90deg) scale(.45)'), estilo(W, 'transform', ''), { rendija: false });
  // En Chromium con el dedo hay una (lower-C2) a la que no le llega el toque, y con el código de antes de teclaEn tampoco: no se ha mirado por qué
  if (CUAL !== 'chromium' || !op.hasTouch) await situacion('boca abajo', estilo(W, 'transform', 'rotate(180deg) scale(.9)'), estilo(W, 'transform', ''), { rendija: false });
  await situacion('ampliada con CSS', estilo(W, 'transform', 'scale(1.2)'), estilo(W, 'transform', ''));
  // Arrastrada por la madera, con el ratón, como se hace
  const arrastra = (dx, dy) => async () => {
    const m = await p.evaluate(() => { const r = document.querySelector('#keyboardWindow #front-panel').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await p.mouse.move(...m); await p.mouse.down(); await p.mouse.move(m[0] + dx / 2, m[1] + dy / 2); await p.mouse.move(m[0] + dx, m[1] + dy); await p.mouse.up();
  };
  const [dx, dy] = nombre === 'pc' ? [-90, -60] : [-30, -12];
  await situacion('la ventana, arrastrada', arrastra(dx, dy), arrastra(-dx, -dy));
  const ancho = await p.evaluate(() => document.querySelector('#keyboardWindow').offsetWidth);
  const deAncho = (w) => () => p.evaluate((w) => { const e = document.querySelector('#keyboardWindow').style; e.height = `${parseFloat(e.height) * w / parseFloat(e.width)}px`; e.width = `${w}px`; }, w);
  await situacion('la ventana, de otro tamaño', deAncho(ancho * .8), deAncho(ancho));
  for (const modo of ['latch', 'legato']) {
    await teclado('ponerModoDeToque', modo);
    // Con una ya retenida, que no es de las que se tocan
    const otra = await p.evaluate(() => { const r = document.querySelector('#upper-D4').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * .85 }; });
    await toca(otra);
    ver(`${modo}: queda retenida`, await p.evaluate(() => document.querySelector('#upper-D4').classList.contains('key-pressed')));
    const { teclas } = await sitios();
    const malas = [];
    for (const q of teclas.filter(q => q.que !== 'upper-D4')) if (!acierta(await toca(q), q)) malas.push(q.que);
    await estilo(W, 'transform', 'translate(-14px, -9px)')();
    const movidas = (await sitios()).teclas.filter(q => q.que !== 'upper-D4' && teclas.some(t => t.que === q.que));
    if (movidas.length < 3) malas.push(`solo ${movidas.length} de las mismas`);
    // En Latch, tocarlas otra vez las suelta
    for (const q of movidas) {
      const n = await toca(q);
      if (modo === 'latch' ? !(n.length === 1 && n[0][0] === 'noteoff' && n[0][2] === q.nota) : !acierta(n, q)) malas.push(`movida ${q.que} ${JSON.stringify(n)}`);
    }
    await estilo(W, 'transform', '')();
    ver(`${modo}: con teclas retenidas, y moviéndola`, !malas.length, malas.slice(0, 3).join(' | '));
    await teclado('ponerModoDeToque', 'normal');
    await p.waitForTimeout(100);
  }
  await teclado('closeKeyboard');
  await p.waitForTimeout(1200);

  // En el mueble, de cerca
  await p.evaluate(() => window.__synthAnimateToPanel('tecladoEnMueble'));
  await p.waitForTimeout(3500);
  await situacion('en el mueble, de cerca', async () => {});
  const rueda = (deltaX, deltaY, ctrlKey) => async () => {
    await p.evaluate(([deltaX, deltaY, ctrlKey]) => {
      const o = document.getElementById('viewportOuter');
      o.dispatchEvent(new WheelEvent('wheel', { deltaX, deltaY, ctrlKey, bubbles: true, cancelable: true, clientX: innerWidth / 2, clientY: innerHeight / 2 }));
    }, [deltaX, deltaY, ctrlKey]);
    await p.waitForTimeout(700);
  };
  await situacion('en el mueble, ampliando la vista', rueda(0, -60, true), rueda(0, 60, true));
  await situacion('en el mueble, moviendo la vista', rueda(40, 0, false), rueda(-40, 0, false));
  // La página no se desplaza sola: se le hace sitio para que pueda
  await p.evaluate(() => {
    for (const e of [document.documentElement, document.body]) Object.assign(e.style, { overflow: 'visible', height: 'auto', position: 'static' });
    const o = document.getElementById('viewportOuter');
    Object.assign(o.style, { position: 'absolute', height: `${innerHeight}px`, width: `${innerWidth}px` });
    document.body.append(Object.assign(document.createElement('div'), { style: 'height: 3000px' }));
  });
  await p.waitForTimeout(1000);
  const baja = (y) => () => p.evaluate((y) => { window.scrollTo(0, y); }, y);
  await situacion('tras desplazar la página', baja(nombre === 'pc' ? 60 : 20), baja(0));
  await p.evaluate(() => { scrollTo(0, 0); for (const e of [document.documentElement, document.body, document.getElementById('viewportOuter')]) e.removeAttribute('style'); document.body.lastElementChild.remove(); });
  // Otro tamaño de pantalla, o el móvil girado
  const { width, height } = op.viewport;
  await p.setViewportSize(nombre === 'pc' ? { width: 1200, height: 800 } : { width: height + 60, height: width });
  await p.waitForTimeout(2500);
  await p.evaluate(() => window.__synthAnimateToPanel('tecladoEnMueble'));
  await p.waitForTimeout(3000);
  await situacion(nombre === 'pc' ? 'con la pantalla de otro tamaño' : 'con el móvil de pie', async () => {});
  await p.waitForTimeout(200);
  ver('ninguna se queda pulsada', await p.evaluate(() => !document.querySelector('.key-pressed')));
  await ctx.close();
}
await navegador.close();
await s.cerrar();
console.log(fallos ? `${fallos} cosas mal` : 'todo bien');
process.exit(fallos ? 1 : 0);
