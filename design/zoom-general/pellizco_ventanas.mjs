// Con una ventana o una tarjeta delante, dos dedos no agrandan la página ni mueven lo de debajo:
//   [NAVEGADOR=webkit WEBKIT=…] node design/zoom-general/pellizco_ventanas.mjs [src] [carpeta de capturas]
// En Chromium, con dedos de verdad sobre cada una (Input.dispatchTouchEvent). WebKit no los tiene aquí: solo
// se le pregunta qué gestos deja en cada una.
import { mkdirSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';

const [WEB, FOTOS] = process.argv.slice(2);
const { page, ctx, espera, parada, errores, cerrar } = await abrir({ ...(WEB && { web: WEB }), ancho: 390, alto: 780, tactil: true, dpr: 1 });
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const DEDOS = (process.env.NAVEGADOR ?? 'chromium') === 'chromium';
const cdp = DEDOS && await ctx.newCDPSession(page);
let mal = 0;
const bien = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };

const mandar = (type, ...dedos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: dedos.map(([x, y], id) => ({ id, x, y })) });
/** Dos dedos que se separan (o se juntan) en vertical alrededor de un punto. */
async function pellizco([x, y], de, a) {
  await mandar('touchStart', [x, y - de]);
  await mandar('touchStart', [x, y - de], [x, y + de]);
  for (let i = 1; i <= 12; i++) { const d = de + (a - de) * i / 12; await mandar('touchMove', [x, y - d], [x, y + d]); await espera(16); }
  await mandar('touchEnd'); await espera(350);
}
async function arrastre([x, y], dy) {
  await mandar('touchStart', [x, y]);
  for (let i = 1; i <= 12; i++) { await mandar('touchMove', [x, y + dy * i / 12]); await espera(16); }
  await mandar('touchEnd'); await espera(500);
}
const escala = () => page.evaluate(() => visualViewport.scale);
const vista = () => page.evaluate(() => { const r = document.getElementById('viewportInner').getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round).join(); });
const normal = async () => { await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }); await espera(200); };
const centro = (sel) => page.evaluate((sel) => {
  const el = [...document.querySelectorAll(sel)].findLast(e => e.getBoundingClientRect().height);
  const r = el?.getBoundingClientRect();
  return r && [r.x + r.width / 2, r.y + r.height / 2, r.height];
}, sel);
/** Los gestos que quedan tras cruzar los de un elemento con los de todos los que lo llevan dentro. */
const deja = (sel) => page.evaluate((sel) => {
  let e = [...document.querySelectorAll(sel)].findLast(e => e.getBoundingClientRect().height), dos = true;
  for (; e; e = e.parentElement) dos &&= /auto|manipulation|pinch-zoom/.test(getComputedStyle(e).touchAction);
  return dos;
}, sel);

async function con(que, sel, poner, quitar) {
  await poner();
  await page.waitForFunction((sel) => [...document.querySelectorAll(sel)].some(e => e.getBoundingClientRect().height), sel, { timeout: 8000 }).catch(() => {});
  await espera(700);
  const c = await centro(sel);
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/${que.replace(/\W+/g, '-')}.png` });
  if (!c) bien(`${que}: se abre`, false);
  else if (!DEDOS) bien(`${que}: no deja el pellizco`, !await deja(sel));
  else {
    const antes = await vista();
    const d = Math.min(c[2] / 2 - 6, 150);
    await pellizco(c, Math.min(d / 3, 25), d);
    const e = await escala();
    bien(`${que}: la página, en su tamaño`, e === 1, `(${e.toFixed(2)})`);
    if (e === 1) bien(`${que}: lo de debajo no se mueve`, antes === await vista(), `${antes} -> ${await vista()}`);
    await normal();
  }
  await quitar?.();
  await espera(400);
}
const pide = (que, detail) => page.evaluate(([que, detail]) => { document.dispatchEvent(new CustomEvent(que, { detail })); }, [que, detail]);
const tocar = (sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].findLast(e => e.getBoundingClientRect().height)?.click(), sel);
const modulo = (ruta, que) => page.evaluate(async ([ruta, que]) => { const m = await import(ruta); void new Function('m', que)(m); }, [ruta, que]);

await con('¿Restaurar última sesión?', '.confirm-dialog', () => modulo('/assets/js/ui/confirmDialog.js', 'm.ConfirmDialog.show({ title: "¿Restaurar última sesión?", message: "Hay un estado guardado.", confirmText: "Restaurar", cancelText: "No" })'), () => tocar('.confirm-dialog__btn--cancel'));
await con('el velo del diálogo', '.confirm-dialog-overlay', () => modulo('/assets/js/ui/confirmDialog.js', 'm.ConfirmDialog.show({ title: "x", confirmText: "Sí", cancelText: "No" })'), () => tocar('.confirm-dialog__btn--cancel'));
await con('un diálogo que pide un nombre', '.input-dialog', () => modulo('/assets/js/ui/inputDialog.js', 'm.InputDialog.show({ title: "Nombre", confirmText: "Sí", cancelText: "No" })'), () => tocar('.input-dialog__btn--cancel'));
await con('Ajustes', '.settings-modal', () => pide('synth:toggleSettings'));
if (DEDOS) {
  await page.evaluate(() => { const v = _synthApp.settingsModal; v.open('interface'); });
  await espera(400);
  const rueda = () => page.evaluate(() => {
    const el = [...document.querySelectorAll('.settings-modal, .settings-modal *')].filter(e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight)
      .sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight))[0];
    return el.scrollTop;
  });
  const c = await centro('.settings-modal'), antes = await rueda();
  await arrastre([c[0], c[1] + 100], -200);
  bien('Ajustes: un dedo desplaza', await rueda() > antes + 50, `${antes} -> ${await rueda()}`);
}
await pide('synth:toggleSettings'); await espera(400);
await con('Patches', '.patch-browser-modal', () => pide('synth:togglePatches'), () => pide('synth:togglePatches'));
await con('la sala', '.sala-dialog', () => pide('sala:abrir'), () => page.keyboard.press('Escape'));
await con('el menú de los tutoriales', '.tutorial-tarjeta.es-menu', () => pide('synth:aprender'), () => tocar('.es-menu .tutorial-tarjeta__cerrar'));
await con('la portada de un tutorial', '.tutorial-tarjeta', async () => pide('synth:aprender', { id: await page.evaluate(async () => (await import('/assets/js/tutoriales/catalogo.js')).TUTORIALES[0].id) }));
await con('un paso de un tutorial', '.tutorial-tarjeta', () => page.evaluate(() => [...document.querySelectorAll('.tutorial-tarjeta button')].find(b => /Empezar/i.test(b.textContent))?.click()));
await page.evaluate(() => [...document.querySelectorAll('.tutorial-tarjeta button')].find(b => /salir/i.test(b.textContent + b.title + b.ariaLabel))?.click());
await espera(1500);
await con('la tarjeta que explica un sonido', '.invitacion', () => page.evaluate(async () => { (await import('/assets/js/sonidos/index.js')).ofrecer(_synthApp, 'viento'); }));

if (DEDOS) {
  // Quien ya la tenía agrandada puede volver, y vuelve a quedar sujeta
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 }); await espera(300);
  await pide('synth:toggleSettings'); await espera(500);
  bien('agrandada de antes: lo está', await escala() > 1.5, await escala());
  for (let i = 0; i < 3 && await escala() > 1; i++) await pellizco([195, 390], 170, 25);
  bien('agrandada de antes: juntando los dedos, vuelve', await escala() === 1, await escala());
  await pellizco([195, 390], 25, 150);
  bien('y ya no se deja agrandar', await escala() === 1, await escala());
  await normal(); await pide('synth:toggleSettings'); await espera(400);
  await parada();
  const antes = await vista();
  await pellizco([195, 390], 25, 120); await espera(600);
  bien('sobre los paneles, el pellizco acerca el Synthi y no la página', antes !== await vista() && await escala() === 1, `${antes} -> ${await vista()}`);
}
const propios = errores.filter(e => !/ServiceWorker|404/.test(e));
bien('sin errores', !propios.length, propios.slice(0, 3).join('\n'));
await cerrar();
process.exit(mal ? 1 : 0);
