/**
 * El punto que recorre la envolvente en su rótulo (ui/rotuloDibujado.js, utils/mirilla.js), con el sonido en marcha de verdad: que se mueve,
 * que va sobre la curva, lo que cuesta por fotograma, que sin rótulo el worklet calla, y que con el sonido parado desaparece.
 *
 *   node design/rotulos/punto.mjs <url> <carpeta> [pc|movil]      NAVEGADOR=firefox | NAVEGADOR=webkit WEBKIT=<pw_run.sh>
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
  for (const [k, v] of Object.entries({ language: 'es', 'telemetry-enabled': 'false', 'invitacion-vista': 'true', 'encender-al-abrir': 'true', 'vista-general': 'plana' })) localStorage.setItem(`synthigme-${k}`, v);
  // Lo que tarda todo lo que corre en cada fotograma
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
await page.evaluate(() => window.__synthAnimateToPanel('panel-1'));
await page.waitForTimeout(4000);

const tocar = async (mando) => {
  const [x, y] = await page.evaluate((m) => { const r = window._synthApp._envelopeShaperUIs.envelopeShaper1.knobs[m].rootEl.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, mando);
  if (conDedo) await page.touchscreen.tap(x, y); else await page.mouse.move(x, y, { steps: 4 });
};
const soltar = async () => { if (!conDedo) await page.mouse.move(5, 5); await page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:dismissTooltips'))); await page.waitForTimeout(400); };

/** Con el dedo, el rótulo se va solo a los pocos segundos: se vuelve a tocar. */
const otraVez = async (mando) => { if (conDedo) { await soltar(); await tocar(mando); await page.waitForTimeout(600); } };

// El primer gesto enciende el sonido: antes de él, Firefox deja esperando a quien lo pida
if (conDedo) await page.touchscreen.tap(200, 20); else await page.mouse.click(700, 890);
await page.evaluate(async () => {
  await window._synthApp.ensureAudio?.();
  const m = window._synthApp._envelopeShaperModules[0];
  m.start();
  window.avisos = 0;
  m.workletNode?.port.addEventListener('message', ({ data }) => { if (data.type === 'aqui') window.avisos++; });
});
await page.evaluate(() => window._synthApp.engine.audioCtx.resume());
await page.waitForFunction(() => window._synthApp.engine.audioCtx.state === 'running', null, { timeout: 15000 }).catch(() => comprobar(false, 'el sonido no arranca'));

const poner = (valores) => page.evaluate((v) => { for (const [k, x] of Object.entries(v)) window._synthApp._envelopeShaperUIs.envelopeShaper1.knobs[k].setValue(x); }, valores);
const mirar = (ms) => page.evaluate(async (ms) => {
  window.fotogramas.clear();
  const [antes, sitios, hasta] = [window.avisos, [], performance.now() + ms];
  while (performance.now() < hasta) {
    await new Promise(r => setTimeout(r, 15));
    const p = document.querySelector('.knob-tooltip.is-visible .punto');
    if (p) sitios.push(p.getAttribute('visibility') === 'visible' ? `${p.getAttribute('cx')} ${p.getAttribute('cy')}` : 'no');
  }
  const t = [...window.fotogramas.values()].sort((a, b) => a - b);
  const ultimo = sitios.filter(s => s !== 'no').at(-1)?.split(' ').map(Number);
  let lejos = null;
  const trazo = document.querySelector('.knob-tooltip.is-visible .trazo:not(.trazo--tope)');
  const punto = document.querySelector('.knob-tooltip.is-visible .punto');
  if (trazo && punto && ultimo) {
    const [x, y] = ['cx', 'cy'].map(k => +punto.getAttribute(k));
    lejos = Infinity;
    for (let i = 0, l = trazo.getTotalLength(); i <= l; i += 0.5) { const q = trazo.getPointAtLength(i); lejos = Math.min(lejos, Math.hypot(q.x - x, q.y - y)); }
  }
  return { avisos: window.avisos - antes, distintos: new Set(sitios).size, sin: sitios.filter(s => s === 'no').length, de: sitios.length, lejos, fotogramas: t.length, mediana: t[t.length >> 1] ?? 0, p95: t[Math.floor(t.length * 0.95)] ?? 0 };
}, ms);
const decir = (que, r) => console.log(`${NAVEGADOR} ${pantalla} ${que}: ${r.avisos} avisos, ${r.fotogramas} fotogramas, ${r.mediana.toFixed(2)} ms de mediana, p95 ${r.p95.toFixed(2)}; ${r.distintos} sitios, a ${r.lejos?.toFixed(1)} de la curva`);

await poner({ mode: 1, delay: 0.9, attack: 5, decay: 5, sustain: 5, release: 5 });
await soltar();
let r = await mirar(2000);
decir('Free Run, sin rótulo', r);
comprobar(r.avisos === 0, 'sin rótulo, el worklet habla');

await tocar('attack');
await page.waitForTimeout(600);
r = await mirar(4000);
decir('Free Run, con rótulo', r);
comprobar(r.distintos > 20 && r.sin === 0, `el punto no se mueve (${r.sin} de ${r.de} sin él)`);
comprobar(r.lejos < 2, 'el punto no va por la curva');
comprobar(r.mediana <= 1, 'más de 1 ms por fotograma');
await page.screenshot({ path: `${carpeta}/${NAVEGADOR}-${pantalla}-punto.png` });

// Girando a la vez
await otraVez('attack');
await page.evaluate(() => { const m = window._synthApp._envelopeShaperUIs.envelopeShaper1.knobs.attack; let i = 0; window.gira = setInterval(() => m.setValue(5 + 2 * Math.sin(i++ / 20)), 16); });
r = await mirar(3000);
decir('Free Run, girando', r);
comprobar(r.mediana <= 1, 'más de 1 ms por fotograma, girando');
await page.evaluate(() => clearInterval(window.gira));

// El sonido parado: ni punto ni avisos; y al volver, otra vez. Se para después de tocar, que un toque despierta el sonido
await otraVez('attack');
await page.evaluate(() => window._synthApp.engine.audioCtx.suspend());
await page.waitForTimeout(500);
r = await mirar(800);
decir('parado', r);
comprobar(r.avisos === 0 && r.sin === r.de && r.de > 0, 'parado, el punto sigue ahí');
await page.evaluate(() => window._synthApp.engine.audioCtx.resume());
await page.waitForTimeout(500);
await otraVez('attack');
r = await mirar(1500);
decir('otra vez en marcha', r);
comprobar(r.distintos > 5 && r.sin === 0, 'no vuelve');

await soltar();
r = await mirar(1500);
decir('quitado', r);
comprobar(r.avisos === 0, 'quitado el rótulo, el worklet sigue hablando');

// Gated, con su pulsador: reposo, sube, se queda y calla, y cae
await poner({ mode: 2, delay: 0, attack: 4, decay: 3, sustain: 5, release: 4 });
await page.waitForTimeout(1500);
await tocar('release');
await page.waitForTimeout(600);
const punto = () => page.evaluate(() => { const p = document.querySelector('.knob-tooltip.is-visible .punto'); return p && p.getAttribute('visibility') === 'visible' ? [+p.getAttribute('cx'), +p.getAttribute('cy')] : null; });
const gate = (si) => page.evaluate((v) => window._synthApp._envelopeShaperModules[0].setGate(v), si);
// En reposo también sale, sin esperar a que se mueva. Lo que tarda lo dice el guion
let reposo = await punto(), espera = 600;
while (!reposo && espera < 3000) { await page.waitForTimeout(100); espera += 100; reposo = await punto(); }
await gate(true);
await page.waitForTimeout(2500);
const meseta = await punto();
await otraVez('release');
const quieta = await mirar(1000);
await page.screenshot({ path: `${carpeta}/${NAVEGADOR}-${pantalla}-meseta.png` });
await gate(false);
await page.waitForTimeout(4000);
await otraVez('release');
const final = await punto();
console.log(`${NAVEGADOR} ${pantalla} Gated: reposo ${reposo} (a los ${espera} ms), meseta ${meseta} (${quieta.avisos} avisos), final ${final}`);
comprobar(reposo?.[0] === 0 && meseta?.[0] > 100 && meseta[1] < 40 && final?.[0] === 0, 'el pulsador no lo lleva');
comprobar(quieta.avisos === 0, 'quieta, sigue contando');
await navegador.close();
console.log(mal ? `MAL: ${mal}` : 'Todo bien');
process.exit(mal ? 1 : 0);
