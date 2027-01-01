// Toca una demo entera en el navegador y graba lo que sale por la tarjeta (con `parec`); luego la para a medias, la deshace, y abre
// un sonido de ejemplo encima. El nivel de lo grabado lo compara parecido.py con lo que da sonar-partitura.mjs.
// Hace falta un PulseAudio con una salida de prueba, en PULSE_SERVER, y PAREC con la orden que graba su monitor (s16le, 48000, 2).
// Uso: WEB=http://127.0.0.1:8123/ NAVEGADOR=chromium|firefox PAREC='parec -d nula.monitor …' node design/demos/entera.mjs <carpeta> <id> [parte en que se para] [veces]
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import * as playwright from 'playwright';

const [carpeta, id, enParte = '5', veces = '2'] = process.argv.slice(2);
const cual = process.env.NAVEGADOR ?? 'chromium';
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
let mal = 0;
const ver = (que, bien, dato = '') => { if (!bien) mal++; console.log(cual, bien ? 'bien' : 'MAL ', que, dato); };
const navegador = await playwright[cual].launch(cual === 'firefox'
  ? { firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 } }
  : { ignoreDefaultArgs: ['--mute-audio'], args: ['--headless=new', '--autoplay-policy=no-user-gesture-required', '--enable-blink-features=AudioContextPlaybackStats'], ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const p = await navegador.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
await p.addInitScript(() => { for (const [k, v] of [['invitacion-vista', 'true'], ['telemetry-enabled', 'false'], ['language', 'es'], ['encender-al-abrir', 'true']]) localStorage.setItem(`synthigme-${k}`, v); });
const quejas = [], pedidos = [];
p.on('pageerror', e => quejas.push(`error: ${e.message}`));
p.on('console', m => { if (['error', 'warning'].includes(m.type())) quejas.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
p.on('request', r => { if (/assets\/demos\//.test(r.url())) pedidos.push(r.url().split('/').pop()); });

const graba = (nombre) => {
  const [orden, ...args] = process.env.PAREC.split(' ');
  const de = spawn(orden, args, { stdio: ['ignore', 'pipe', 'inherit'] });
  de.stdout.pipe(createWriteStream(`${carpeta}/${cual}-${nombre}.raw`));
  return async () => { de.kill(); await dormir(300); };
};
const sesion = () => p.evaluate(() => { const { estado, momento } = window._synthApp.sesiones; return { ...estado, ...momento }; });
const estadoDe = () => p.evaluate(() => JSON.stringify(window._synthApp._serializeCurrentState().modules));
const hasta = (f, x, timeout = 200000) => p.waitForFunction(f, x, { timeout });
const tocar = async () => {
  await p.evaluate((id) => document.dispatchEvent(new CustomEvent('synth:demos', { detail: { id } })), id);
  await hasta(() => window._synthApp.sesiones.estado.parte === 1 && window._synthApp.sesiones.estado.estado === 'sonando');
};
const audio = () => p.evaluate(() => { const c = window._synthApp.engine.audioCtx, s = c.playbackStats; return { t: c.currentTime, estado: c.state, cortes: s?.underrunEvents ?? s?.fallbackFramesEvents ?? null, segundos: s?.underrunDuration ?? s?.fallbackFramesDuration ?? null }; });
/** El pico de lo que graba la tarjeta durante ms. */
const oir = (ms) => new Promise((listo) => {
  const [orden, ...args] = process.env.PAREC.split(' ');
  const de = spawn(orden, args, { stdio: ['ignore', 'pipe', 'inherit'] });
  let pico = 0;
  de.stdout.on('data', (b) => { for (let i = 0; i + 1 < b.length; i += 2) pico = Math.max(pico, Math.abs(b.readInt16LE(i))); });
  setTimeout(() => { de.kill(); listo(+(pico / 32768).toFixed(4)); }, ms);
});
const abrir = async () => {
  await p.goto(process.env.WEB, { waitUntil: 'load' });
  await hasta(() => window._synthApp?.sesiones);
  const otra = p.getByRole('button', { name: 'Empezar de nuevo' });
  if (await otra.isVisible().catch(() => false)) await otra.click();
  await p.mouse.click(5, 715);
  await p.evaluate(() => Promise.race([window._synthApp.ensureAudio().then(() => window._synthApp.engine.audioCtx.resume()), new Promise(r => setTimeout(r, 15000))]));
  await hasta(() => window._synthApp.engine.audioCtx?.state === 'running', undefined, 30000);
  await dormir(9000);
};

await abrir();
ver('hasta abrirla no se descarga', !pedidos.length, pedidos.join());
const deFabrica = await estadoDe();
const finales = [];
for (let k = 1; k <= +veces; k++) {
  const fin = graba(`vez${k}`);
  await dormir(500);
  const a = await audio();
  await tocar();
  await hasta(() => window._synthApp.sesiones.estado.estado === 'parado');
  const b = await audio();
  await dormir(1500);
  await fin();
  finales.push(await estadoDe());
  ver(`entera, vez ${k}`, b.estado === 'running', JSON.stringify({ reloj: +(b.t - a.t).toFixed(1), cortes: b.cortes === null ? 'no los dice' : b.cortes - a.cortes, segundos: b.segundos === null ? null : +(b.segundos - a.segundos).toFixed(3) }));
  const despues = await oir(3000);
  ver('al acabar, callada', despues < 0.003, despues);
}
ver('las veces acaban igual', finales.every(x => x === finales[0]));
const deshacer = () => p.evaluate(() => document.dispatchEvent(new CustomEvent('synth:undo')));
const enMedio = async () => { await tocar(); await hasta((n) => window._synthApp.sesiones.estado.parte === n, +enParte); await dormir(8000); };

await abrir();
await enMedio();
await p.evaluate(() => document.dispatchEvent(new CustomEvent('sesion:tocar')));
await dormir(1000);
const parada = await sesion();
ver(`parada en la parte ${enParte}, el Synthi sigue como esté`, parada.estado === 'pausa', `${(parada.va / 1000).toFixed(1)} s, pico ${await oir(3000)}`);
await deshacer();
await dormir(6000);
const callada = await oir(3000);
ver('un deshacer: lo de antes, y callada', (await estadoDe()) === deFabrica && (await sesion()).estado === 'parado' && callada < 0.003, callada);

const otro = process.env.OTRO ?? 'gongs-y-soplos';
const sonido = () => p.evaluate((id) => document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })), otro);
await abrir();
await sonido();
await dormir(6000);
const suyo = await estadoDe(), solo = await oir(6000);
await abrir();
await enMedio();
await sonido();
await dormir(6000);
const encima = await oir(6000), queda = await estadoDe();
const distintos = (a, b) => { const r = [], ir = (x, y, c) => { if (x && y && typeof x === 'object' && typeof y === 'object') for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) ir(x[k], y[k], `${c}/${k}`); else if (x !== y) r.push(`${c}: ${x} → ${y}`); }; ir(JSON.parse(a), JSON.parse(b), ''); return r; };
ver(`con «${otro}» encima, para y queda el sonido solo`, queda === suyo && (await sesion()).estado === 'parado', `pico ${encima}, y solo ${solo} ${distintos(suyo, queda).slice(0, 6).join(' | ')}`);
const quedan = await p.evaluate(() => window._synthApp._sequencerModule?.transporte ?? null);
ver('sin quejas en la consola', !quejas.length, [...new Set(quejas)].join(' || ').slice(0, 1500));
console.log(cual, 'secuenciador', JSON.stringify(quedan), 'pedidos', pedidos.length);
await navegador.close();
process.exit(mal ? 1 : 0);
