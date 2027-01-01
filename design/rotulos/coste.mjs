/**
 * Lo que cuesta girar un mando con su dibujo a la vista, y lo que cuesta sin rótulo. Alterna, en el mismo Chromium, la web de antes
 * (sin dibujos), la de ahora con ellos apagados y con ellos puestos.
 *
 *   node design/rotulos/coste.mjs <url de antes> <url de ahora> [vueltas]
 *
 * `rótulo`, la mediana y el percentil 95 de lo que tarda en ponerse al día, sin colocar la página (ms); `guion`, con ella; `hilo`, todo lo que trabaja el hilo
 * principal por fotograma, con el pintado (ms de media); `quieto`, lo mismo sin rótulo, en ms por segundo.
 */
import { chromium } from 'playwright';

const [antes, ahora, vueltas = 3] = process.argv.slice(2);
const navegador = await chromium.launch({ args: ['--mute-audio'] });
const CASOS = [['antes', antes, null], ['apagado', ahora, 'false'], ['puesto', ahora, 'true']];
const sale = {};

for (let n = 0; n < vueltas; n++) for (const [nombre, url, quiere] of CASOS) {
  const ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript((q) => {
    for (const [k, v] of Object.entries({ language: 'es', 'telemetry-enabled': 'false', 'invitacion-vista': 'true', 'vista-general': 'plana', ...(q && { 'tooltip-drawings': q }) })) localStorage.setItem(`synthigme-${k}`, v);
  }, quiere);
  await page.goto(url);
  await page.waitForFunction(() => window._synthApp?._panel1FilterUIs && document.querySelectorAll('.panel').length >= 7, null, { timeout: 60000 });
  await page.waitForTimeout(6000);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  const trabajado = async () => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === 'TaskDuration').value * 1000;

  for (const [cual, panel] of [['seno', 'panel-3'], ['paso bajo', 'panel-1'], ['octavas', 'panel-2']]) {
    await page.evaluate(p => window.__synthAnimateToPanel(p), panel);
    await page.waitForTimeout(2500);
    let a = await trabajado();
    await page.waitForTimeout(3000);
    const quieto = (await trabajado() - a) / 3;
    a = await trabajado();
    const [tiempos, rotulo] = await page.evaluate(async (cual) => {
      const app = window._synthApp;
      const mando = {
        seno: () => app._oscillatorUIs['panel3-osc-1'].knobs[3],
        'paso bajo': () => app._panel1FilterUIs['flp1-module'].knobs.frequency,
        octavas: () => app._octaveFilterBankUI.knobs[3]
      }[cual]();
      mando._showTooltip();
      const [t, rotulo] = [[], []];
      for (let i = 0; i < 300; i++) {
        await new Promise(requestAnimationFrame);
        const de = performance.now();
        // Lo mismo que hace el arrastre en cada fotograma, sin el sonido
        mando.value = mando.min + (mando.max - mando.min) * (0.5 + 0.4 * Math.sin(i / 20));
        mando._updateVisualFast();
        mando._updateTooltip();
        rotulo.push(performance.now() - de);
        mando.tooltip.offsetHeight;
        t.push(performance.now() - de);
      }
      mando._hideTooltip();
      return [t, rotulo].map(v => v.sort((x, y) => x - y));
    }, cual);
    const hilo = (await trabajado() - a) / 300;
    ((sale[cual] ??= {})[nombre] ??= []).push({ rotulo: rotulo[150], rotulo95: rotulo[285], guion: tiempos[150], p95: tiempos[285], hilo, quieto });
  }
  await ctx.close();
}
await navegador.close();
for (const [cual, porCaso] of Object.entries(sale)) for (const [nombre, v] of Object.entries(porCaso)) {
  const de = (k) => v.map(x => x[k].toFixed(2)).join(' / ');
  console.log(`${cual.padEnd(9)} ${nombre.padEnd(8)} rótulo ${de('rotulo')}  p95 ${de('rotulo95')}  guion ${de('guion')}  p95 ${de('p95')}  hilo ${de('hilo')}  quieto ${de('quieto')}`);
}
