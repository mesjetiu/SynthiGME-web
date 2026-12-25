// Cómo se llega a las demos desde el programa: ☰ → Demos, la pestaña, tocar una y que suene, y ?demo a secas. Una línea por caso.
// Uso: WEB=http://127.0.0.1:8123/ NAVEGADOR=chromium|firefox|webkit [WEBKIT=ruta] node design/demos/lista.mjs <carpeta> pc|tumbado|pie
import * as playwright from 'playwright';

const [carpeta, forma = 'pc'] = process.argv.slice(2);
const cual = process.env.NAVEGADOR ?? 'chromium';
const [width, height] = { pc: [1280, 720], tumbado: [764, 324], pie: [390, 780] }[forma];
const dedo = forma !== 'pc';
let mal = 0;
const ver = (que, bien, dato = '') => { if (!bien) mal++; console.log(cual, forma, bien ? 'bien' : 'MAL ', que, dato); };
const navegador = await playwright[cual].launch(cual === 'webkit' && process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {});
const ctx = await navegador.newContext({ viewport: { width, height }, hasTouch: dedo, ...(cual === 'firefox' ? {} : { isMobile: dedo }), serviceWorkers: 'block' });
await ctx.addInitScript((g) => { for (const k in g) localStorage.setItem(k, g[k]); }, { 'synthigme-invitacion-vista': 'true', 'synthigme-telemetry-enabled': 'false', 'synthigme-language': process.env.IDIOMA ?? 'es' });
const p = await ctx.newPage();
const errores = [];
p.on('pageerror', e => errores.push(e.message));
const foto = (n) => p.screenshot({ path: `${carpeta}/${cual}-${forma}-${n}.png` });
const demos = '.patch-browser__ejemplos:not([hidden]) [data-sonido="del-pulso-a-la-nota"]';

await p.goto(`${process.env.WEB}?demo`, { waitUntil: 'load' });
ver('?demo a secas abre la lista', await p.waitForSelector(demos, { timeout: 120000 }).then(() => true, () => false));
const pestanas = await p.$$eval('.patch-browser__pestana', ps => ps.map(x => [x.scrollWidth <= x.clientWidth, x.getAttribute('aria-selected')]));
ver('tres pestañas, caben, y la de demos puesta', pestanas.length === 3 && pestanas.every(x => x[0]) && pestanas[2][1] === 'true');
await p.waitForTimeout(1500);
await foto('pestana');
await p.click('.patch-browser__close');
await p.click('.mobile-quickbar__tab');
await p.waitForTimeout(400);
const menu = await p.$eval('#quickPanel', q => ({ alto: q.clientHeight, dentro: q.scrollHeight, ancho: q.clientWidth, anchoDentro: q.scrollWidth, abajo: Math.round(q.getBoundingClientRect().bottom), cabe: q.scrollHeight <= q.clientHeight + 1 && q.scrollWidth <= q.clientWidth + 1 }));
ver('☰ cabe sin desplazarlo', menu.cabe, JSON.stringify(menu));
await foto('menu');
await p.click('#btnDemos');
await p.click(demos);
ver('tocar una la pone y suena', await p.waitForFunction(() => window._synthApp.sesiones.estado.parte === 1, null, { timeout: 40000 }).then(() => true, () => false));
ver('sin la ventana de Patches delante', !(await p.$('.patch-browser-modal--visible')));
ver('ni un error en la página', !errores.length, errores.join(' | ').slice(0, 200));
await navegador.close();
process.exit(mal ? 1 : 0);
