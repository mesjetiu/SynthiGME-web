// La ventana «Cómo está el Synthi» en un navegador de verdad: por el menú, con una cadena puesta, yendo a un módulo, las últimas órdenes, los avisos con su informe, y lo que gasta.
// Uso: WEB=http://127.0.0.1:8123/ NAVEGADOR=chromium|firefox|webkit [WEBKIT=ruta] node design/estado/probar.mjs <carpeta>
import * as playwright from 'playwright';

const [carpeta] = process.argv.slice(2);
const cual = process.env.NAVEGADOR ?? 'chromium';
const navegador = await playwright[cual].launch(cual === 'chromium'
  ? { args: ['--autoplay-policy=no-user-gesture-required'] } : { executablePath: process.env.WEBKIT });
let mal = 0;
for (const [nombre, width, height] of [['pc', 1280, 800], ['tumbado', 764, 324], ['pie', 390, 780]]) {
  const contexto = await navegador.newContext({ viewport: { width, height }, locale: 'es-ES', serviceWorkers: 'block', hasTouch: nombre !== 'pc',
    permissions: cual === 'chromium' ? ['clipboard-read', 'clipboard-write'] : [] });
  await contexto.addInitScript(() => { try { localStorage.setItem('synthigme-encender-al-abrir', 'true'); } catch { /* sin almacén */ } });
  const p = await contexto.newPage();
  const comprobar = (que, bien) => { if (!bien) { mal++; console.log(`  MAL: ${que}`); } };
  p.on('pageerror', e => comprobar(e.message, false));
  await p.goto(process.env.WEB, { waitUntil: 'load' });
  await p.waitForFunction(() => window._synthApp?.sesiones && !document.querySelector('#splash:not(.hidden)'), null, { timeout: 90000 }).catch(() => {});
  await p.waitForTimeout(3000);
  comprobar('sin pedirla, no está ni creada', await p.evaluate(() => !document.querySelector('.ventana--estado')));
  await p.click('.mobile-quickbar__tab');
  await p.click('#btnEstado');
  await p.waitForSelector('.ventana--estado:not([hidden])');
  const resumen = () => p.textContent('.estado-resumen');
  comprobar('sin clavijas, nada llega', (await resumen()).startsWith('No llega señal'));
  // El oscilador 1 al canal 1, por sus sitios en la matriz
  await p.evaluate(() => {
    const { sourceMap, destMap } = window._synthApp._panel3Routing;
    const de = (mapa, vale) => [...mapa].find(([, d]) => vale(d))[0];
    const f = de(sourceMap, d => d.kind === 'panel3Osc' && d.oscIndex === 0), c = de(destMap, d => d.kind === 'outputBus' && d.bus === 1);
    document.querySelector('#panel-5').querySelector(`button.pin-btn[data-row="${f}"][data-col="${c}"]`)?.click();
    if (!Object.keys(window._synthApp._panel3Routing.connections).length) window._synthApp.largeMatrixAudio.ponerPin(f, c, 'WHITE');
  });
  await p.waitForTimeout(1800);
  const cerrado = await resumen();
  comprobar(`canal a cero: ${cerrado}`, cerrado.includes('a cero: 1'));
  await p.evaluate(() => { const c = window._synthApp._outputFadersModule.channels[0]; c.ponerEncendido(true); c.ponerNivel(7); });
  await p.waitForTimeout(1800);
  comprobar(`canal abierto: ${await resumen()}`, (await resumen()).includes('abiertos y con conexión: 1'));
  await p.click('[data-foco="osc/1"]');
  await p.waitForTimeout(2500);
  const v = await p.evaluate(() => {
    const [m, w] = ['#panel3-osc-1', '.ventana--estado'].map(q => document.querySelector(q).getBoundingClientRect());
    return { m: [m.x, m.y, m.width, m.height].map(Math.round), w: [w.x, w.y, w.width, w.height].map(Math.round), cables: document.querySelector('.estado-detalle')?.innerText,
      escala: window.__synthNavState.scale / window.__synthNavState.escalaDeEncaje(), foco: document.activeElement.dataset.foco };
  });
  comprobar(`se acerca: ${v.escala}`, v.escala > 1.2);
  comprobar('el foco, en el módulo', v.foco === 'osc/1');
  comprobar('la ventana cabe', v.w[0] >= 0 && v.w[1] >= 0 && v.w[0] + v.w[2] <= width && v.w[1] + v.w[3] <= height);
  if (cual === 'chromium') await p.screenshot({ path: `${carpeta}/${nombre}.png` });
  // Con el teclado: al otro lado del cable, y cerrar
  await p.keyboard.press('Tab');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1200);
  const otro = await p.evaluate(() => document.activeElement.dataset.foco);
  comprobar(`con el teclado, al canal: ${otro}`, otro === 'salida/1');
  // La rueda desplaza la lista y no el Synthi
  const antes = await p.evaluate(() => window.__synthNavState.scale);
  await p.hover('.estado-lista');
  if (cual !== 'webkit') await p.mouse.wheel(0, 200);
  await p.waitForTimeout(500);
  comprobar('la rueda no mueve el Synthi', Math.abs(await p.evaluate(() => window.__synthNavState.scale) - antes) < 1e-6);
  // Lo que cuesta mirar: se cuentan las vueltas del reloj, y cerrada no hay ninguna
  const vueltas = (ms) => p.evaluate(async (ms) => {
    const app = window._synthApp, d = app.dormancyManager, suyo = d.isDormant.bind(d);
    const j = JSON.stringify; let t = 0, n = 0, t0 = 0, ultima = 0;
    d.isDormant = (id) => { const a = performance.now(); if (a - ultima > 200) { n++; t0 = a; } ultima = a; return suyo(id); };
    JSON.stringify = (...a) => { const r = j(...a); if (t0) { t += performance.now() - t0; t0 = 0; } return r; };
    await new Promise(r => setTimeout(r, ms));
    delete d.isDormant; JSON.stringify = j;
    return { n, ms: n ? +(t / n).toFixed(3) : 0 };
  }, ms);
  const abierta = await vueltas(5200);
  // Las órdenes: lo hecho antes de abrir la pestaña ya está, y lo de ahora sale enseguida, con su nombre y de dónde viene
  await p.click('[data-pestana="orders"]');
  const ordenes = () => p.evaluate(() => [...document.querySelectorAll('.estado-orden')].map(f => [...f.children].map(x => x.textContent).slice(1).join(' | ')));
  const antesDeAbrir = await ordenes();
  comprobar(`la clavija y el canal, de antes:\n${antesDeAbrir.join('\n')}`, antesDeAbrir.some(o => /^Panel 5 · .+ → .+ \| clavija: \S+ \| a mano$/.test(o)) && antesDeAbrir.some(o => o.includes('Level | 7.0')));
  await p.evaluate(async () => {
    const k = window._synthApp._oscillatorUIs['panel3-osc-2'].knobs[6];
    for (let i = 1; i <= 8; i++) { k.setValue(i); await new Promise(r => setTimeout(r, 60)); }
  });
  await p.waitForTimeout(700);
  const trasGirar = await ordenes();
  comprobar(`el dial, en una línea:\n${trasGirar.join('\n')}`, /Frequency \| [\d.]+ \| a mano$/.test(trasGirar[0]) && trasGirar.length === antesDeAbrir.length + 1);
  const [cabe, alto] = await p.evaluate(() => { const b = document.querySelector('.ventana--estado').getBoundingClientRect(), l = document.querySelector('.estado-ordenes .estado-lista');
    return [b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && l.scrollWidth <= l.clientWidth, l.clientHeight]; });
  comprobar(`con las órdenes también cabe (${alto})`, cabe && alto > 60);
  await p.screenshot({ path: `${carpeta}/${cual}-${nombre}-ordenes.png` });
  if (nombre === 'pc') console.log(trasGirar.join('\n'));
  // Los avisos: el mudo general se dice, el informe se copia, y con ellos delante los módulos no se miran
  await p.click('[data-pestana="alerts"]');
  const avisos = () => p.textContent('.estado-avisos__lista');
  const alPrincipio = await avisos();
  await p.evaluate(() => window._synthApp.engine.setMute(true));
  await p.waitForTimeout(1300);
  comprobar(`mudo: ${await avisos()}`, (await avisos()).includes('en silencio'));
  comprobar('con los avisos, los módulos no se miran', (await vueltas(2500)).n === 0);
  await p.evaluate(() => { window.onerror?.('fallo en /home/ana/x/boda.json', `${location.origin}/a/app.js`, 3, 1, null); });
  await p.click('.estado-avisos__copiar');
  await p.waitForTimeout(400);
  const informe = await p.textContent('.estado-avisos__informe');
  comprobar(`el informe:\n${informe}`, /^SynthiGME \d/.test(informe) && informe.includes('Avisos:') && informe.includes('muted') && informe.includes('osc/1')
    && informe.includes('[app.js:3]') && !/\bana\b|boda|127\.0/.test(informe));
  if (cual === 'chromium') comprobar('copiado de verdad', await p.evaluate(() => navigator.clipboard.readText()) === informe);
  if (nombre === 'pc') console.log(informe);
  const caja = await p.evaluate(() => { const b = document.querySelector('.ventana--estado').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; });
  comprobar(`con los avisos también cabe: ${caja}`, caja[0] >= 0 && caja[1] >= 0 && caja[2] <= width && caja[3] <= height);
  await p.screenshot({ path: `${carpeta}/${cual}-${nombre}-avisos.png` });
  await p.focus('[data-pestana="alerts"]');
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('ArrowLeft');
  comprobar(`en los módulos también se dice: ${await resumen()}`, (await resumen()).includes('en silencio'));
  await p.click('.ventana--estado .ventana__cerrar');
  const cerrada = await vueltas(2500);
  comprobar('cerrada no mira', cerrada.n === 0);
  console.log(`${cual} ${nombre}`, JSON.stringify({ w: v.w, abierta, cerrada, alPrincipio }));
  await contexto.close();
}
await navegador.close();
console.log(mal ? `${mal} mal` : 'todo bien');
process.exit(mal ? 1 : 0);
