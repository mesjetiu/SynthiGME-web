/**
 * Dos fallos del repaso del motor y del arranque, en un Chromium de verdad y callado: silenciar recién girada la llave, y
 * recorrer deprisa la lista de micrófonos. Con lo compilado: `node llave.mjs http://127.0.0.1:<puerto>/`
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const web = process.argv[2];
const nav = await chromium.launch({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream=device-count=4'] });
let mal = 0;
const ver = (que, bien, dato) => { if (!bien) mal++; console.log(bien ? 'bien' : 'MAL ', que, dato); };
try {
  const contexto = await nav.newContext({ permissions: ['microphone'], serviceWorkers: 'block' });
  const p = await contexto.newPage();
  const errores = [];
  p.on('pageerror', e => errores.push(e.message));
  await p.goto(web);
  await p.waitForFunction(() => window._synthApp?.engine?.workletReady, null, { timeout: 60000 });
  const llave = (encendido) => p.evaluate((si) => { document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: si } })); }, encendido);
  const nivel = () => p.evaluate(() => window._synthApp.engine.masterGains[0].gain.value);
  await llave(true);
  await p.waitForTimeout(2500);
  ver('con la llave girada, suena', await nivel() > 0.99, await nivel());
  await llave(false); await p.waitForTimeout(800); await llave(true);
  await p.waitForTimeout(100);
  await p.evaluate(() => window._synthApp.engine.setMute(true));
  await p.waitForTimeout(2500);
  ver('silenciado recién girada la llave, sigue en silencio', await nivel() < 0.01, await nivel());
  await p.evaluate(() => window._synthApp.engine.setMute(false));
  const abiertos = await p.evaluate(async () => {
    const app = window._synthApp, pistas = [], pedir = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { const s = await pedir(c); pistas.push(...s.getTracks()); return s; };
    await app.inputAmplifiers.start();
    const ids = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId !== 'default').map(d => d.deviceId);
    await Promise.all([...ids, ...ids].slice(0, 4).map(id => app._reconnectSystemAudioInput(id)));
    return { pedidos: pistas.length, vivos: pistas.filter(x => x.readyState === 'live').length };
  });
  ver('recorriendo los micrófonos, uno abierto', abiertos.vivos === 1, JSON.stringify(abiertos));
  ver('sin errores en la página', !errores.length, errores.join(' | '));
} finally { await nav.close(); }
process.exit(mal ? 1 : 0);
