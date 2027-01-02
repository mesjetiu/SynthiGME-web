/**
 * Lo que hacen los cables, en el rótulo de un filtro (ui/rotuloConCables.js), con «Viento» sonando: la curva de verdad se mueve, se vuelve
 * franja si va deprisa, las cifras la siguen, sin cable no sale nada, con el sonido parado tampoco, y lo que cuesta por fotograma.
 *
 *   node design/rotulos/cables.mjs <url> <carpeta> [pc|movil]      NAVEGADOR=firefox | NAVEGADOR=webkit WEBKIT=<pw_run.sh>
 */
import { chromium, firefox, webkit } from 'playwright';
import { mkdirSync } from 'node:fs';

const [url, carpeta, pantalla = 'pc'] = process.argv.slice(2);
const { NAVEGADOR = 'chromium', WEBKIT } = process.env;
const navegador = await { chromium, firefox, webkit }[NAVEGADOR].launch({
  executablePath: WEBKIT, args: NAVEGADOR === 'chromium' ? ['--mute-audio'] : [], firefoxUserPrefs: NAVEGADOR === 'firefox' ? { 'media.volume_scale': '0.0' } : undefined
});
mkdirSync(carpeta, { recursive: true });
const conDedo = pantalla === 'movil';
const page = await (await navegador.newContext(conDedo ? { viewport: { width: 390, height: 780 }, deviceScaleFactor: 3, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
let mal = 0;
const comprobar = (si, que) => { if (!si) { mal++; console.log('  ✗', que); } };
page.on('pageerror', e => { if (/setPointerCapture|object can not be found/i.test(e.message)) return; mal++; console.log('  ✗ error en la página:', e.message); });
await page.addInitScript(() => {
  for (const [k, v] of Object.entries({ language: 'es', 'telemetry-enabled': 'false', 'invitacion-vista': 'true', 'encender-al-abrir': 'true', 'vista-general': 'plana', 'tooltip-cables': 'true' })) localStorage.setItem(`synthigme-${k}`, v);
  const pedir = window.requestAnimationFrame.bind(window);
  window.fotogramas = new Map();
  window.requestAnimationFrame = (f) => pedir((t) => {
    const de = performance.now();
    f(t);
    window.fotogramas.set(t, (window.fotogramas.get(t) ?? 0) + performance.now() - de);
  });
});
await page.goto(url);
await page.waitForFunction(() => window._synthApp?._panel1FilterUIs && document.querySelectorAll('.panel').length >= 7, null, { timeout: 60000 });
await page.waitForTimeout(4000);
if (conDedo) await page.touchscreen.tap(200, 20); else await page.mouse.click(700, 890);
await page.evaluate(async () => {
  await window._synthApp.ensureAudio?.();
  const { abrir } = await import(new URL('assets/js/sonidos/index.js', location.href).href);
  await abrir(window._synthApp, 'viento');
  await window._synthApp.engine.audioCtx.resume();
  document.querySelector('.invitacion__cerrar')?.click();   // la tarjeta tapa los filtros en el móvil
});
await page.waitForFunction(() => window._synthApp.engine.audioCtx.state === 'running', null, { timeout: 15000 }).catch(() => comprobar(false, 'el sonido no arranca'));
await page.evaluate(() => window.__synthAnimateToPanel('panel-1'));
await page.waitForTimeout(5000);

const mando = (flp, cual) => `window._synthApp._panel1FilterUIs['${flp}-module'].knobs.${cual}`;
const soltar = async () => { if (!conDedo) await page.mouse.move(5, 5); await page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:dismissTooltips'))); await page.waitForTimeout(500); };
const tocar = async (flp, cual) => {
  await soltar();
  const [x, y] = await page.evaluate(`(() => { const r = ${mando(flp, cual)}.rootEl.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  if (conDedo) await page.touchscreen.tap(x, y); else await page.mouse.move(x, y, { steps: 4 });
  await page.waitForTimeout(500);
};
/** Lo celeste durante un rato, y lo que tarda cada fotograma. */
const mirar = (ms) => page.evaluate(async (ms) => {
  window.fotogramas.clear();
  const [dibujos, cifras, anchos, hasta] = [new Set(), new Set(), new Set(), performance.now() + ms];
  let [rotulo, vistos] = [null, 0];
  const contarlos = () => { vistos++; if (performance.now() < hasta) requestAnimationFrame(contarlos); };
  requestAnimationFrame(contarlos);
  while (performance.now() < hasta) {
    await new Promise(r => setTimeout(r, 30));
    rotulo = document.querySelector('.knob-tooltip.is-visible');
    const g = rotulo?.querySelector('.de-verdad');
    if (g) dibujos.add([...g.children].map(p => p.getAttribute('d')).join());
    const l = rotulo?.querySelector('.knob-tooltip__cables');
    if (l) { cifras.add(l.innerText); anchos.add(Math.round(rotulo.getBoundingClientRect().width)); }
  }
  const t = [...window.fotogramas.values()].sort((a, b) => a - b), c = rotulo?.getBoundingClientRect();
  return {
    hay: !!rotulo, vistos, dibujos: dibujos.size, cifras: cifras.size, ejemplo: [...cifras].at(-1)?.replace(/\n/g, ' | '), anchos: [...anchos], clases: [...(rotulo?.querySelectorAll('.de-verdad > *') ?? [])].map(e => e.getAttribute('class')).join(),
    fuera: !!c && (c.left < 0 || c.top < 0 || c.right > innerWidth || c.bottom > innerHeight), lee: rotulo?.querySelector('svg')?.getAttribute('aria-label'),
    mediana: t[t.length >> 1] ?? 0, p95: t[Math.floor(t.length * 0.95)] ?? 0
  };
}, ms);
const foto = async (caso) => {
  const c = await page.evaluate(() => { const r = document.querySelector('.knob-tooltip.is-visible')?.getBoundingClientRect(); return r && { x: Math.max(0, r.x - 30), y: Math.max(0, r.y - 20), width: r.width + 60, height: r.height + 90 }; });
  if (c) await page.screenshot({ path: `${carpeta}/${NAVEGADOR}-${pantalla}-cables-${caso}.png`, clip: c });
};
const contar = (caso, v) => console.log(`${NAVEGADOR} ${pantalla} ${caso}: ${v.dibujos} dibujos en ${v.vistos} fotogramas, ${v.cifras} cifras «${v.ejemplo ?? ''}», anchos ${v.anchos}, [${v.clases}], ${v.mediana.toFixed(2)} ms de mediana, ${v.p95.toFixed(2)} de p95; lee «${v.lee}»`);

await tocar('flp1', 'frequency');
const RATO = NAVEGADOR === 'webkit' ? 6000 : 2500;   // sin tarjeta gráfica, WebKit da unos pocos fotogramas por segundo
let v = await mirar(RATO); await foto('lento'); contar('lento', v);
comprobar(v.dibujos > Math.min(10, v.vistos / 3) && v.cifras > 3, 'lo de verdad no se mueve');
comprobar(v.anchos.length <= 1, 'el rótulo baila'); comprobar(!v.fuera, 'se sale');

await tocar('flp1', 'response');
v = await mirar(RATO); await foto('response'); contar('response', v); comprobar(v.dibujos > Math.min(5, v.vistos / 3), 'en Response no se mueve');

// Girando a la vez que lo mueve el cable: lo que más cuesta
await tocar('flp1', 'frequency');
v = await page.evaluate(`(async () => {
  const m = ${mando('flp1', 'frequency')}, t = [], de0 = m.getValue();
  m._showTooltip();
  window.fotogramas.clear();
  for (let i = 0; i < 200; i++) {
    await new Promise(requestAnimationFrame);
    const de = performance.now();
    m.value = m.min + (m.max - m.min) * (0.5 + 0.2 * Math.sin(i / 20)); m._updateVisualFast(); m._updateTooltip();
    t.push(performance.now() - de);
  }
  const f = [...window.fotogramas.values()].sort((a, b) => a - b); t.sort((a, b) => a - b);
  m._hideTooltip(); m.setValue(de0);
  return { giro: t[100], fotograma: f[f.length >> 1], p95: f[Math.floor(f.length * 0.95)] };
})()`);
console.log(`${NAVEGADOR} ${pantalla} girando: ${v.giro.toFixed(2)} ms el giro, ${v.fotograma.toFixed(2)} los fotogramas, ${v.p95.toFixed(2)} de p95`);

// Los osciladores, deprisa: franja
await page.evaluate(() => { for (const n of [10, 11]) window._synthApp._oscillatorUIs[`panel3-osc-${n}`].knobs[6].setValue(8.5); });
await tocar('flp1', 'frequency'); await page.waitForTimeout(1000);
v = await mirar(1500); await foto('deprisa'); contar('deprisa', v); comprobar(v.dibujos > 0, 'deprisa, no sale'); comprobar(v.anchos.length <= 1, 'deprisa, baila');

await tocar('flp3', 'frequency');
v = await mirar(800); contar('sin cable', v); comprobar(v.hay && !v.dibujos && !v.cifras, 'sin cable sale algo');

await tocar('flp1', 'frequency');
await page.evaluate(() => window._synthApp.engine.audioCtx.suspend()); await page.waitForTimeout(800);
v = await mirar(600); contar('sonido parado', v); comprobar(!v.dibujos && !v.cifras, 'con el sonido parado sale algo');
await navegador.close();
console.log(mal ? `MAL: ${mal}` : 'Todo bien');
process.exit(mal ? 1 : 0);
