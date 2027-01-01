/**
 * Los dibujos del rótulo de un mando (ui/dibujosDeMandos.js), en un navegador de verdad: salen, se mueven con el ratón, con el dedo y
 * con MIDI, y ni se salen de la pantalla ni tapan el mando. Deja capturas.
 *
 *   node design/rotulos/dibujos.mjs <url> <carpeta> [pc|movil|tumbado …]      NAVEGADOR=firefox | NAVEGADOR=webkit WEBKIT=<pw_run.sh>   SOLO=envolvente
 */
import { chromium, firefox, webkit } from 'playwright';
import { mkdirSync } from 'node:fs';

const [url, carpeta, ...cuales] = process.argv.slice(2);
const { NAVEGADOR = 'chromium', WEBKIT, IDIOMA = 'es', SOLO = '' } = process.env;
const navegador = await { chromium, firefox, webkit }[NAVEGADOR].launch({
  executablePath: WEBKIT, args: NAVEGADOR === 'chromium' ? ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] : []
});
mkdirSync(carpeta, { recursive: true });

const PANTALLAS = {
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  movil: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 3, hasTouch: true },
  tumbado: { viewport: { width: 800, height: 360 }, deviceScaleFactor: 3, hasTouch: true }
};
/** [nombre, panel, el mando, los demás mandos del módulo (índice o nombre → valor)] */
const OSC = 'panel3-osc-1';
const ENV = { mode: 2, delay: 0, attack: 4, decay: 5, sustain: 5, release: 4.5, envelopeLevel: 5, signalLevel: 8 };
const TODAS = (v) => ({ ...Array(8).fill(v) });
const CASOS = [
  ['oscilador-seno', 'panel-3', [OSC, 2], { 2: 0.85, 3: 0.5 }],
  ['oscilador-seno-torcido', 'panel-3', [OSC, 3], { 2: 0.93, 3: 0.64 }],
  ['oscilador-pulso', 'panel-3', [OSC, 1], { 0: 0.9, 1: 0.45 }],
  ['oscilador-sierra', 'panel-3', [OSC, 5], { 5: 0.8 }],
  ['oscilador-triangulo', 'panel-3', [OSC, 4], { 4: 0.6 }],
  ['paso-bajo-realce', 'panel-1', ['flp1', 'response'], { frequency: 5.1, response: 2.1 }],
  ['paso-bajo-suave', 'panel-1', ['flp1', 'frequency'], { frequency: 4.2, response: 0 }],
  ['paso-bajo-oscila', 'panel-1', ['flp1', 'response'], { frequency: 5.2, response: 9 }],
  ['paso-bajo-fuera', 'panel-1', ['flp4', 'frequency'], { frequency: 2.2, response: 2 }],
  ['envolvente-gated-attack', 'panel-1', ['envelopeShaper1', 'attack'], ENV],
  ['envolvente-gated-sustain', 'panel-1', ['envelopeShaper2', 'sustain'], ENV],
  ['envolvente-vueltas-release', 'panel-1', ['envelopeShaper3', 'release'], { ...ENV, mode: 1 }],
  ['envolvente-puerta-vueltas-sustain', 'panel-1', ['envelopeShaper1', 'sustain'], { ...ENV, mode: 0 }],
  ['envolvente-disparo-decay', 'panel-1', ['envelopeShaper2', 'decay'], { ...ENV, mode: 3, delay: 0.4 }],
  ['envolvente-queda-delay', 'panel-1', ['envelopeShaper3', 'delay'], { ...ENV, mode: 4, delay: 3 }],
  ['envolvente-larga', 'panel-1', ['envelopeShaper1', 'attack'], { ...ENV, mode: 2, delay: 9.9, attack: 9, decay: 9.5, release: 9 }],
  ['envolvente-del-reves', 'panel-1', ['envelopeShaper2', 'envelopeLevel'], { ...ENV, mode: 2, delay: 0, envelopeLevel: -3 }],
  ['envolvente-senal', 'panel-1', ['envelopeShaper3', 'signalLevel'], { ...ENV, mode: 2, delay: 0, signalLevel: 6 }],
  ['octavas-a-tope', 'panel-2', ['octavas', 3], TODAS(10)],
  ['octavas-en-cuesta', 'panel-2', ['octavas', 7], { ...[10, 9, 8, 7, 6, 5, 4, 3] }],
  ['octavas-salteadas', 'panel-2', ['octavas', 0], { ...[9, 0, 10, 0, 8, 0, 10, 0] }],
  ['octavas-una', 'panel-2', ['octavas', 4], { ...TODAS(0), 4: 9 }],
  ['octavas-a-cero', 'panel-2', ['octavas', 5], TODAS(0)]
].filter(([caso]) => caso.includes(SOLO));
let mal = 0;
const comprobar = (si, que) => { if (!si) { mal++; console.log('  ✗', que); } };

for (const nombre of cuales.length ? cuales : Object.keys(PANTALLAS)) {
  const conDedo = !!PANTALLAS[nombre].hasTouch;
  const ctx = await navegador.newContext(PANTALLAS[nombre]);
  const page = await ctx.newPage();
  // El dedo de mentira de Firefox y WebKit no se puede capturar: no es de la aplicación
  page.on('pageerror', e => { if (/setPointerCapture|object can not be found/i.test(e.message)) return; mal++; console.log('  ✗ error en la página:', e.message); });
  await page.addInitScript((idioma) => {
    for (const [k, v] of Object.entries({ language: idioma, 'telemetry-enabled': 'false', 'invitacion-vista': 'true', 'encender-al-abrir': 'true', 'vista-general': 'plana' })) localStorage.setItem(`synthigme-${k}`, v);
  }, IDIOMA);
  await page.goto(url);
  await page.waitForFunction(() => window._synthApp?._panel1FilterUIs && document.querySelectorAll('.panel').length >= 7, null, { timeout: 60000 });
  await page.waitForTimeout(5000);

  await page.evaluate(() => {
    window.elMando = ([id, cual]) => {
      const app = window._synthApp;
      const ui = app._oscillatorUIs[id] ?? app._envelopeShaperUIs[id] ?? (id === 'octavas' ? app._octaveFilterBankUI : app._panel1FilterUIs[`${id}-module`]);
      return ui.knobs[cual];
    };
    window.queSeVe = (cual) => {
      const m = window.elMando(cual).rootEl.getBoundingClientRect();
      const r = document.querySelector('.knob-tooltip.is-visible');
      const svg = r?.querySelector('svg');
      if (!svg) return { hay: false };
      const c = r.getBoundingClientRect();
      return {
        hay: true, trazo: [...svg.children].map(p => (p.getAttribute('d') ?? p.textContent)).join(), texto: svg.getAttribute('aria-label'),
        fuera: c.left < 0 || c.top < 0 || c.right > innerWidth || c.bottom > innerHeight,
        tapa: c.left < m.right && c.right > m.left && c.top < m.bottom && c.bottom > m.top,
        sitio: { x: Math.min(c.left, m.left) - 30, y: Math.min(c.top, m.top) - 20, width: Math.max(c.right, m.right) - Math.min(c.left, m.left) + 60, height: Math.max(c.bottom, m.bottom) - Math.min(c.top, m.top) + 40 },
        mide: `${Math.round(c.width)}×${Math.round(c.height)}`, mando: Math.round(m.width)
      };
    };
  });
  let enPanel = '';
  for (const [caso, panel, cual, valores] of CASOS) {
    if (panel !== enPanel) {
      await page.evaluate(p => window.__synthAnimateToPanel(p), enPanel = panel);
      // Sin tarjeta gráfica, el viaje puede tardar: hasta que el mando se esté quieto
      await page.evaluate(async (c) => {
        let [antes, quieto] = ['', 0];
        for (let i = 0; i < 60 && quieto < 5; i++) {
          await new Promise(r => setTimeout(r, 250));
          const { x, y, width } = window.elMando(c).rootEl.getBoundingClientRect();
          const ahora = `${x} ${y} ${width}`;
          quieto = i > 6 && ahora === antes ? quieto + 1 : 0;
          antes = ahora;
        }
      }, cual);
    }
    const centro = await page.evaluate(([cual, valores]) => {
      for (const [k, v] of Object.entries(valores)) window.elMando([cual[0], k]).setValue(v);
      const r = window.elMando(cual).rootEl.getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    }, [cual, valores]);
    const ver = () => page.evaluate(c => window.queSeVe(c), cual);
    /** Lo que se ve en cuanto cumple `si`, o a los tres segundos. */
    const verHasta = async (si) => {
      let v;
      for (let i = 0; i < 30; i++) { v = await ver(); if (si(v)) break; await page.waitForTimeout(100); }
      return v;
    };
    if (conDedo) await page.touchscreen.tap(...centro); else await page.mouse.move(...centro, { steps: 4 });
    await page.waitForTimeout(400);
    const quieto = await verHasta(v => v.hay);
    console.log(`${NAVEGADOR} ${nombre} ${caso}: ${quieto.mide} (mando ${quieto.mando}) «${quieto.texto}»`);
    comprobar(quieto.hay, 'no sale el dibujo');
    comprobar(!quieto.fuera, 'se sale de la pantalla');
    comprobar(!quieto.tapa, 'tapa el mando');
    await page.screenshot({ path: `${carpeta}/${NAVEGADOR}-${nombre}-${caso}.png` });

    if (!conDedo && quieto.hay) await page.screenshot({ path: `${carpeta}/${NAVEGADOR}-${nombre}-${caso}-cerca.png`, clip: quieto.sitio });

    // Por MIDI, con el rótulo a la vista
    const mueve = (k) => page.evaluate(([c, k]) => { const m = window.elMando(c); m.setValue(m.getValue() + k * (m.max - m.min)); }, [cual, k]);
    const baja = caso === 'octavas-a-cero' ? -1 : 1;   // en cero no hay adónde bajar
    await mueve(-0.1 * baja);
    comprobar((await verHasta(v => v.trazo !== quieto.trazo)).trazo !== quieto.trazo || caso === 'paso-bajo-oscila', 'no se mueve con MIDI');
    await mueve(0.1 * baja);
    await verHasta(v => v.trazo === quieto.trazo);

    // Arrastrando
    const [x, y] = centro;
    let girado;
    if (!conDedo) {
      await page.mouse.down();
      await page.mouse.move(x, y + 60 * baja, { steps: 6 });
      girado = await verHasta(v => v.trazo !== quieto.trazo);
      await page.mouse.up();
      await page.mouse.move(5, 5);
    } else if (NAVEGADOR === 'chromium') {
      const cdp = await ctx.newCDPSession(page);
      const dedo = (type, dy) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy * baja }] });
      await dedo('touchStart', 0);
      for (let dy = 10; dy <= 60; dy += 10) { await dedo('touchMove', dy); await page.waitForTimeout(20); }
      girado = await verHasta(v => v.trazo !== quieto.trazo);
      await dedo('touchEnd');
      await page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:dismissTooltips')));
    } else {
      girado = await page.evaluate(async ([c, x, y, baja]) => {
        const el = window.elMando(c).rootEl;
        const ev = (tipo, dy) => el.dispatchEvent(new PointerEvent(tipo, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x, clientY: y + dy * baja }));
        ev('pointerdown', 0);
        for (let dy = 10; dy <= 60; dy += 10) { ev('pointermove', dy); await new Promise(requestAnimationFrame); }
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
        const v = window.queSeVe(c);
        ev('pointerup', 60);
        document.dispatchEvent(new CustomEvent('synth:dismissTooltips'));
        return v;
      }, [cual, x, y, baja]);
    }
    comprobar(girado.hay && (girado.trazo !== quieto.trazo || caso === 'paso-bajo-oscila'), 'no se mueve al girarlo');
    comprobar(!girado.fuera && !girado.tapa, 'girando, se sale o tapa');
    comprobar(!(await verHasta(v => !v.hay)).hay, 'no se quita');
  }
  // Lo que dice la cuenta del banco, contra los filtros de este navegador: el módulo, en un contexto aparte
  if ('octavas'.includes(SOLO) || SOLO.startsWith('octavas')) {
    const peor = await page.evaluate(async () => {
      const [{ OctaveFilterBankModule }, { bancoDeOctavas }] = await Promise.all(['modules/octaveFilterBank.js', 'utils/bancoD100.js'].map(f => import(new URL(`assets/js/${f}`, location.href).href)));
      let peor = 0;
      for (const fs of [44100, 48000]) for (const diales of [Array(8).fill(10), [10, 0, 10, 0, 10, 0, 10, 0], [3.2, 8.8, 0.7, 6.1, 9.4, 0, 7.7, 5.3]]) {
        const ctx = new OfflineAudioContext(1, fs, fs);
        const modulo = new OctaveFilterBankModule({ audioCtx: ctx }, 'prueba');
        diales.forEach((v, i) => { modulo.values.bands[i] = v; });
        modulo.start();
        // Relleno antes de dárselo: Firefox se queda con lo que lleve en ese momento
        const buffer = new AudioBuffer({ length: 1, sampleRate: fs });
        buffer.getChannelData(0)[0] = 0.01;
        const golpe = new AudioBufferSourceNode(ctx, { buffer });
        golpe.connect(modulo.getInputNode());
        modulo.getOutputNode().connect(ctx.destination);
        golpe.start();
        const sale = (await ctx.startRendering()).getChannelData(0);
        for (let n = 0; n <= 54; n++) {
          const hz = 30 * (16000 / 30) ** (n / 54), w = 2 * Math.PI * hz / fs;
          let [c, s] = [0, 0];
          sale.forEach((y, k) => { c += y * Math.cos(w * k); s += y * Math.sin(w * k); });
          peor = Math.max(peor, Math.abs(20 * Math.log10(Math.hypot(c, s) / 0.01) - bancoDeOctavas(diales, fs).suma(hz)));
        }
      }
      return peor;
    });
    console.log(`${NAVEGADOR} ${nombre}: la cuenta del banco, a ${peor.toFixed(3)} dB de sus filtros como mucho`);
    comprobar(peor < 0.5, 'la cuenta no es la de los filtros');
  }
  await ctx.close();
}
await navegador.close();
console.log(mal ? `MAL: ${mal}` : 'Todo bien');
process.exit(mal ? 1 : 0);
