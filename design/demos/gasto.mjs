// Lo que gasta una demo en Chromium: segundos de procesador por segundo en el proceso de la página (audio y pantalla), en
// reposo con el Synthi encendido y en tres momentos de la demo. Uso: WEB=http://127.0.0.1:8123/ node design/demos/gasto.mjs [id]
import { chromium } from 'playwright';

const id = process.argv[2] ?? 'del-pulso-a-la-nota';
const navegador = await chromium.launch();
const cdp = await navegador.newBrowserCDPSession();
const p = await navegador.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
await p.addInitScript(() => { for (const [k, v] of [['invitacion-vista', 'true'], ['telemetry-enabled', 'false'], ['language', 'es'], ['encender-al-abrir', 'true']]) localStorage.setItem(`synthigme-${k}`, v); });
const cpu = async () => (await cdp.send('SystemInfo.getProcessInfo')).processInfo.filter(x => x.type === 'renderer').reduce((a, x) => a + x.cpuTime, 0);
const medir = async (que, s = 12) => {
  const [a, t] = [await cpu(), performance.now()];
  await p.waitForTimeout(s * 1000);
  console.log(que, ((await cpu() - a) / (performance.now() - t) * 1000).toFixed(2));
};
await p.goto(process.env.WEB, { waitUntil: 'load' });
await p.waitForFunction(() => window._synthApp?.sesiones, null, { timeout: 120000 });
await p.mouse.click(5, 715);
await p.waitForTimeout(10000);
await medir('en reposo');
await p.evaluate((id) => document.dispatchEvent(new CustomEvent('synth:demos', { detail: { id } })), id);
await p.waitForFunction(() => window._synthApp.sesiones.estado.parte === 1, null, { timeout: 40000 });
for (const n of [1, 2, 3]) { await medir(`demo, parte ${await p.evaluate(() => window._synthApp.sesiones.estado.parte)}`); if (n < 3) await p.waitForTimeout(20000); }
console.log('audio', await p.evaluate(() => window._synthApp.engine.audioCtx.state));
await navegador.close();
