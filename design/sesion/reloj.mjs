// ¿Cuánto se atrasa el reloj del sonido (currentTime) del de la página, y cómo: poco a poco o a saltos?
// Tandas cortas de tres páginas, con la máquina como esté y con carga añadida, alternadas para que lo que hagan los demás
// caiga en todas: «nada», un AudioContext con un oscilador; «quieto», el Synthi encendido sin tocar; «sesion», el Synthi
// reproduciendo una sesión de teclas y mandos.
// Uso: WEB=http://127.0.0.1:8123/ node design/sesion/reloj.mjs <salida.json> [segundos: 60] [qué vuelta: 0; las impares, primero con carga] [carga añadida, en procesos: 8]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const [salida, segundos = 60, vuelta = 0, procesos = 8] = process.argv.slice(2);
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
/** Lo que ha esperado alguien por un procesador, desde el arranque (ms) */
const presion = () => Number(readFileSync('/proc/pressure/cpu', 'utf8').match(/some.*total=(\d+)/)[1]) / 1000;
const carga = () => Number(readFileSync('/proc/loadavg', 'utf8').split(' ')[0]);
const tandas = [];

async function tanda(pagina, conCarga) {
  const quemando = conCarga ? Array.from({ length: +procesos }, () => spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' })) : [];
  const navegador = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  try {
    const ctx = await navegador.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true'); } catch { /* sin almacén */ } });
    const p = await ctx.newPage();
    if (pagina === 'nada') {
      await p.goto(`${process.env.WEB}nada.html`);
      await p.evaluate(() => { const c = new AudioContext(); const o = c.createOscillator(); o.connect(c.destination); o.start(); window.__ctx = c; });
    } else {
      await p.goto(process.env.WEB, { waitUntil: 'load' });
      await p.waitForFunction(() => window._synthApp?.sesiones && window._synthApp.engine.audioCtx?.state === 'running' && !document.querySelector('#splash:not(.hidden)'), null, { timeout: 120000 });
      await dormir(5000);
      await p.evaluate(() => { window.__ctx = window._synthApp.engine.audioCtx; });
    }
    if (pagina === 'sesion') await p.evaluate((ms) => {
      const app = window._synthApp;
      const claves = ['tecla/upper/60', ...[...app.sesiones.reproductor.leer().keys()].filter(k => /osc/i.test(k)).slice(0, 4)];
      const valor = claves.slice(1).map(k => app.sesiones.reproductor.leer().get(k));
      const eventos = [];
      for (let t = 0; t < ms; t += 33) {
        claves.slice(1).forEach((k, i) => { if (typeof valor[i] === 'number') eventos.push([t, i + 1, valor[i] * (0.9 + 0.1 * Math.sin(t / 700))]); });
        if (Math.floor(t / 2000) !== Math.floor((t - 33) / 2000)) eventos.push([t, 0, 90]);
        if (Math.floor((t - 300) / 2000) !== Math.floor((t - 333) / 2000)) eventos.push([t, 0, null]);
      }
      app.sesiones.reproductor.cargar({ nombre: 'x', duracion: ms, inicio: null, claves, eventos });
      app.sesiones.reproductor.tocar();
    }, segundos * 1000 + 5000);
    await dormir(1000);
    const [p0, c0] = [presion(), carga()];
    const r = await p.evaluate((ms) => new Promise((ok) => {
      const c = window.__ctx;
      const cero = performance.now();
      const suelo = []; // de cada segundo, lo que menos se atrasa: currentTime avanza a trozos y eso lo quita
      const antes = c.playbackStats?.underrunDuration;
      const id = setInterval(() => {
        const t = performance.now();
        const s = Math.floor((t - cero) / 1000);
        if (t - cero >= ms) { clearInterval(id); ok({ suelo, cortes: antes === undefined ? null : (c.playbackStats.underrunDuration - antes) * 1000, base: c.baseLatency, estado: c.state }); return; }
        suelo[s] = Math.min(suelo[s] ?? Infinity, t - c.currentTime * 1000);
      }, 5);
    }), segundos * 1000);
    const s = r.suelo.filter(Number.isFinite);
    const pasos = s.slice(1).map((v, i) => v - s[i]);
    const saltos = pasos.filter(x => x > 5);
    tandas.push({ pagina, conCarga, carga: [c0, carga()], espera: +((presion() - p0) / segundos / 10).toFixed(1), atraso: +(s.at(-1) - s[0]).toFixed(1),
      segundosConSalto: saltos.length, enSaltos: +saltos.reduce((a, b) => a + b, 0).toFixed(1), mayor: +Math.max(...pasos).toFixed(1),
      // Lo que se separa en los segundos sin salto: si los dos relojes fueran a distinto paso, saldría aquí
      sinSalto: +pasos.filter(x => x <= 5).reduce((a, b) => a + b, 0).toFixed(2), cortes: r.cortes, estado: r.estado, base: r.base, pasos: pasos.map(x => +x.toFixed(1)) });
    const { pasos: _, ...corto } = tandas.at(-1);
    console.log(JSON.stringify(corto));
  } catch (e) { console.log(pagina, conCarga, 'FALLA', e.message.split('\n')[0]); process.exitCode = 1; }
  await navegador.close();
  for (const q of quemando) q.kill();
}
for (const pagina of ['nada', 'quieto', 'sesion']) for (const c of vuelta % 2 ? [true, false] : [false, true]) await tanda(pagina, c);
writeFileSync(salida, JSON.stringify(tandas));
