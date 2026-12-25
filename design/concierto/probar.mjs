// El modo concierto (src/assets/js/utils/modoConcierto.js), con dedos de verdad y varios a la vez:
//   node design/concierto/probar.mjs movil|pie|pc [carpeta de capturas]
// En la vista general y en ventanas de panel, con el desplazamiento bloqueado y sin bloquear.
import { mkdirSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';

const [QUE = 'movil', SALIDA] = process.argv.slice(2);
const [ancho, alto] = { movil: [764, 324], pie: [390, 780], pc: [1440, 810] }[QUE];
const { page, ctx, espera, parada, errores, cerrar } = await abrir({ ancho, alto, tactil: true, dpr: QUE === 'pc' ? 1 : 2 });
if (SALIDA) mkdirSync(SALIDA, { recursive: true });
const cdp = await ctx.newCDPSession(page);
let mal = 0;
const bien = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${ok ? '' : detalle}`); };

const puestos = new Map();
const mandar = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...puestos].map(([id, [x, y]]) => ({ id, x, y })) });
const poner = async (id, p) => { puestos.set(id, p); await mandar('touchStart'); await espera(40); };
const mover = async (id, dx, dy, pasos = 6) => {
  const [x, y] = puestos.get(id);
  for (let i = 1; i <= pasos; i++) { puestos.set(id, [x + dx * i / pasos, y + dy * i / pasos]); await mandar('touchMove'); await espera(20); }
};
const quitar = async (id) => { puestos.delete(id); await mandar('touchEnd'); await espera(60); };
const toque = async (id, p, ms = 60) => { await poner(id, p); await espera(ms); await quitar(id); };

/** El centro de los que se ven y se pueden tocar. */
const sitios = (sel, n = 1) => page.evaluate(([sel, n]) => {
  const ya = [];
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (!r.width || !el.contains(document.elementFromPoint(x, y))) continue;
    el.dataset.prueba = `p${window.__n = (window.__n || 0) + 1}`;
    ya.push([x, y, el.dataset.prueba]);
    if (ya.length === n) break;
  }
  return ya;
}, [sel, n]);
const foto = (s) => page.evaluate((q) => { const c = document.querySelector(`[data-prueba="${q}"]`)?.cloneNode(true); return c?.outerHTML.replace(/is-[a-z-]*(tooltip|hover|glow|brillo|lit)[a-z-]*/g, ''); }, s[2]);
const escala = () => page.evaluate(() => document.getElementById('viewportInner').getBoundingClientRect().width);
const pines = () => page.evaluate(() => JSON.stringify([_synthApp.largeMatrixAudio, _synthApp.largeMatrixControl].map(m => m.serialize())));
const menus = () => page.evaluate(() => [...document.querySelectorAll('.pip-context-menu, .pin-color-menu, [class*="context-menu"]')].filter(m => m.getBoundingClientRect().width).length);
const bloquear = (panLocked, zoomLocked) => page.evaluate(async (c) => (await import('/assets/js/navigation/bloqueoVista.js')).bloquearVista(c), { panLocked, zoomLocked });
/** Un pin que se vea, en el centro de su celda. */
const pin = (panel, r, c) => page.evaluate(([panel, r, c]) => {
  const t = document.querySelector(`#${panel} table`), b = t.getBoundingClientRect();
  const m = Object.values(_synthApp).find(o => o?.table === t);
  return [b.x + b.width * (c + .5) / m.cols, b.y + b.height * (r + .5) / m.rows];
}, [panel, r, c]);

/** De cerca, que es como se toca: con el panel entero en la pantalla. */
const irA = async (id) => { await page.evaluate((id) => window.__synthAnimateToPanel(id, 300), id); await espera(1200); await parada(); await espera(300); };

async function concierto(donde, raiz, { matriz }) {
  const cambia = async (que, s, hacer) => { const a = await foto(s); await hacer(); await espera(250); bien(`${donde}: ${que}`, a !== await foto(s)); };
  const [k1, k2] = await sitios(`${raiz} .knob`, 2);
  if (k1 && k2) {
    const e = await escala();
    await cambia('un mando, al primer toque', k1, async () => { await poner(1, k1); await mover(1, 0, -50); await quitar(1); });
    const antes = [await foto(k1), await foto(k2)];
    await poner(1, k1); await poner(2, k2); await mover(1, 0, 40); await mover(2, 0, -40); await quitar(2); await quitar(1); await espera(200);
    bien(`${donde}: dos mandos a la vez`, antes[0] !== await foto(k1) && antes[1] !== await foto(k2));
    bien(`${donde}: y no es un pellizco`, Math.abs(e - await escala()) < 1);
    await toque(1, k1, 1200); bien(`${donde}: el dedo quieto en un mando no abre menú`, !await menus());
  }
  else if (!matriz) bien(`${donde}: hay mandos a la vista`, false);
  for (const [que, sel] of [['conmutador', '.synth-toggle, .output-channel__switch'], ['Retrigger', '.rotary-switch']]) {
    const [t] = await sitios(sel.split(', ').map(s => `${raiz} ${s}`).join(', '));
    if (!t) continue;
    await cambia(`${que}, un toque solo`, t, () => toque(1, t));
    await cambia(`${que}, un toque de un segundo`, t, () => toque(1, t, 1000));
    if (k1) await cambia(`${que}, con otro dedo en un mando`, t, async () => { await poner(1, k1); await toque(2, t); await quitar(1); });
  }
  for (const [que, sel, dx, dy] of [['deslizador', '.output-channel__slider', 0, -30], ['joystick', '.joystick-pad, .panel7-joystick-pad', ...(raiz === '.pip-container' ? [-14, 14] : [14, -14])]]) {
    const [s] = await sitios(sel.split(', ').map(q => `${raiz} ${q}`).join(', '));
    if (!s) continue;
    const valor = () => page.evaluate((q) => { const e = document.querySelector(`[data-prueba="${q}"]`); return e.value ?? e.innerHTML; }, s[2]);
    const a = await valor();
    if (k1) await poner(1, k1);
    await poner(2, s); await mover(2, dx, dy); await espera(100);
    bien(`${donde}: ${que}, con otro dedo en un mando`, a !== await valor());
    await quitar(2); if (k1) await quitar(1);
  }
  if (matriz) {
    const [p1, p2, p3] = [await pin(matriz, 20, 20), await pin(matriz, 40, 50), await pin(matriz, 30, 60)];
    let a = await pines(); await toque(1, p1); await espera(300); let b = await pines();
    bien(`${donde}: un pin, con un toque`, a !== b);
    await toque(1, p1, 1000); await espera(300); bien(`${donde}: y con un toque largo se quita, sin menú`, await pines() === a && !await menus(), `menús ${await menus()}`);
    a = await pines(); await poner(1, p2); await poner(2, p3); await quitar(2); await quitar(1); await espera(300); b = await pines();
    bien(`${donde}: dos pines a la vez`, a !== b && b.length > a.length + 10, `${a.length} ${b.length}`);
    await toque(1, p2); await toque(1, p3); await espera(300); bien(`${donde}: y se quitan`, await pines() === a);
  }
  if (SALIDA) await page.screenshot({ path: `${SALIDA}/${QUE}-${donde.replace(/\W+/g, '-')}.png` });
}

// ── Bloqueado solo el desplazamiento, y luego también el zoom ──
await bloquear(true, false);
for (const id of ['panel-2', 'panel-5', 'panel-output']) { await bloquear(false, false); await irA(id); await bloquear(true, false); await concierto(`vista, ${id}`, `#${id}`, { matriz: id === 'panel-5' && id }); }
{
  await bloquear(false, false); await irA('panel-2'); await bloquear(true, false);
  const e = await escala();
  // La chapa: dos puntos sin nada que tocar
  const chapa = await page.evaluate(async () => {
    const mandos = [...document.querySelectorAll('.knob, .synth-toggle, .rotary-switch, .matrix, button, input')].map(m => m.getBoundingClientRect());
    const libre = (x, y) => !mandos.some(r => r.width && x > r.x - 4 && x < r.right + 4 && y > r.y - 4 && y < r.bottom + 4);
    const ya = [];
    for (let y = 40; y < innerHeight - 40 && ya.length < 2; y += 12) for (let x = 60; x < innerWidth - 60; x += 12) {
      const el = document.elementFromPoint(x, y);
      if (el?.closest('#panel-2') && libre(x, y) && (!ya.length || Math.abs(ya[0][0] - x) > 60)) { ya.push([x, y]); break; }
    }
    return ya;
  });
  if (chapa.length === 2) {
    const s = Math.sign(chapa[1][0] - chapa[0][0]);
    await poner(1, chapa[0]); await poner(2, chapa[1]); await mover(1, -30 * s, 0); await mover(2, 30 * s, 0); await quitar(2); await quitar(1); await espera(1500);
    bien('vista: con los dos dedos en la chapa, pellizco', Math.abs(e - await escala()) > 5);
  } else console.log('---- sin dos sitios de chapa a la vista');
}
// El teclado: con una tecla sujeta, el Retrigger
await bloquear(false, false); await irA('tecladoEnMueble'); await bloquear(true, false);
{
  const T = '#tecladoEnMueble';
  const [r] = await sitios(`${T} .rotary-switch`), [k] = await sitios(`${T} #keyboard-upper [data-note], ${T} #keyboard-upper rect, ${T} #keyboard-upper path`);
  bien('teclado: a la vista', !!(r && k));
  if (r && k) {
    const estado = () => page.evaluate((q) => document.querySelector(`[data-prueba="${q}"] img`).src, r[2]);
    const bajadas = () => page.evaluate(async () => { const { teclasBajadas } = await import('/assets/js/core/teclasDeAqui.js'); return JSON.stringify(teclasBajadas('upper'), (c, v) => v instanceof Set || v instanceof Map ? [...v] : v); });
    const a = await estado(), n = await bajadas();
    await poner(1, k); const n2 = await bajadas(); await toque(2, r); await espera(250);
    bien('teclado: Retrigger, con una tecla sujeta', a !== await estado());
    bien('teclado: y la tecla sigue bajada', n2 !== n && n2 === await bajadas(), `${n} ${n2}`);
    await quitar(1);
  }
}
await bloquear(false, false); await irA('panel-5');
await bloquear(true, true);
await concierto('los dos candados', '#panel-5', { matriz: 'panel-5' });
await bloquear(false, false);

// ── En la ventana de un panel, con su candado ──
for (const [id, matriz] of [['panel-2'], ['panel-5', 'panel-5'], ['panel-output']]) {
  await page.evaluate(async (id) => (await import('/assets/js/ui/pipManager.js')).openPip(id), id); await espera(1500);
  await page.evaluate(async () => (await import('/assets/js/ui/pipManager.js')).setFocusedPipPanLocked(true));
  bien(`${id}: la ventana, bloqueada`, await page.locator('.pip-container--sin-desplazar').count() === 1);
  await concierto(`ventana ${id}`, '.pip-container', { matriz });
  await page.evaluate(async (id) => (await import('/assets/js/ui/pipManager.js')).closePip(id), id); await espera(900);
}
// ── Sin bloquear, como siempre ──
{
  await irA('panel-5');
  const p = await pin('panel-5', 20, 20);
  const a = await pines();
  await toque(1, p); await espera(700); bien('sin bloquear: el primer toque no pone el pin', a === await pines());
  await toque(1, p); await espera(700); bien('sin bloquear: el segundo, sí', a !== await pines());
  await espera(400); await toque(1, p); await espera(700); if (await pines() !== a) { await toque(1, p); await espera(700); }
  await irA('panel-2');
  const [k1, k2] = await sitios('#panel-2 .knob', 40).then(l => [l[0], l.at(-1)]);
  const e = await escala(); const f = await foto(k1);
  await poner(1, k1); await poner(2, k2); await mover(1, -40, 0); await mover(2, 40, 0); await quitar(2); await quitar(1); await espera(1500);
  bien('sin bloquear: dos dedos en dos mandos, un pellizco', Math.abs(e - await escala()) > 5 && f === await foto(k1), `${e} ${await escala()}`);
  await irA('panel-5');
  await toque(1, await pin('panel-5', 20, 20), 1200); await espera(300); bien('sin bloquear: el dedo quieto abre el menú', await menus() > 0);
}


const suyos = errores.filter(e => !/404|ServiceWorker/.test(e));   // el service worker, bloqueado aquí
bien('sin errores', !suyos.length, suyos.slice(0, 3).join('\n').slice(0, 500));
console.log(mal ? `${mal} MAL` : 'TODO BIEN');
await cerrar();
process.exit(mal ? 1 : 0);
