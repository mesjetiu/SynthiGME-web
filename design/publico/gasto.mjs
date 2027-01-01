// Lo que cuesta la luz: el trozo más cargado de una demo sonando, con el Synthi entero, alternando el mismo programa con la luz
// y sin ella. Procesador de la página y de la tarjeta (sin tarjeta, por programa) por segundo y por fotograma; y en reposo,
// antes y después de la pieza.
// Uso: WEB=http://127.0.0.1:9753/src/ node design/publico/gasto.mjs [vueltas] [brillo] [--freno 4] [--demo <nombre>] [--desde s] [--hasta s]
import { abrir, dormir } from './abrir.mjs';
import { trozo } from './trozo.mjs';

const dato = (n, si) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? si : process.argv[i + 1]; };
const [vueltas = 3, brillo = 'audience'] = process.argv.slice(2).filter((a, i, v) => !a.startsWith('--') && !v[i - 1]?.startsWith('--'));
const freno = +dato('freno', 1);
const [DESDE, HASTA, ESPERA] = [+dato('desde', 68), +dato('hasta', 78), 4000];
const s = trozo(new URL(`../../src/assets/demos/${dato('demo', 'sobre-un-bajo-de-bach')}.sesion.json`, import.meta.url).pathname, DESDE * 1000, HASTA * 1000, ESPERA);
const filas = [];
const mediana = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
for (let i = 0; i < vueltas; i++) for (const que of i % 2 ? ['con', 'sin'] : ['sin', 'con']) {
  const { navegador, p } = await abrir({ encendido: true, brillo, sinLuz: que === 'sin' });
  const cdp = await navegador.newBrowserCDPSession();
  const hoja = await p.context().newCDPSession(p);
  await hoja.send('Performance.enable');
  if (freno > 1) await hoja.send('Emulation.setCPUThrottlingRate', { rate: freno });
  const leer = async () => {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    const de = (t) => processInfo.filter(x => x.type === t).reduce((a, x) => a + x.cpuTime, 0);
    const { metrics } = await hoja.send('Performance.getMetrics');
    const m = Object.fromEntries(metrics.map(x => [x.name, x.value]));
    return { t: performance.now() / 1000, pagina: de('renderer'), tarjeta: de('GPU'), hilo: m.TaskDuration, guion: m.ScriptDuration, estilos: m.RecalcStyleCount };
  };
  const medir = async (ms) => {
    await p.evaluate(() => { window.__n = 0; window.__sigue = true; (function f() { if (!window.__sigue) return; window.__n++; requestAnimationFrame(f); })(); });
    const a = await leer();
    await dormir(ms);
    const b = await leer();
    const n = await p.evaluate(() => { window.__sigue = false; return window.__n; });
    const dt = b.t - a.t;
    return { fps: n / dt, pagina: (b.pagina - a.pagina) / dt, tarjeta: (b.tarjeta - a.tarjeta) / dt, hiloPorFotograma: (b.hilo - a.hilo) / n * 1000, todoPorFotograma: (b.pagina - a.pagina + b.tarjeta - a.tarjeta) / n * 1000 };
  };
  // En reposo: lo que el navegador hace sin que nadie pida fotogramas
  const reposo = async () => {
    const a = await leer();
    await dormir(5000);
    const b = await leer();
    return [(b.pagina - a.pagina + b.tarjeta - a.tarjeta) / (b.t - a.t), b.estilos - a.estilos];
  };
  const [antes, estilosAntes] = await reposo();
  await p.evaluate((d) => { window._synthApp.sesiones.ponerDemo(d); }, s);
  await dormir(ESPERA + 500);
  const m = await medir((HASTA - DESDE) * 1000 - 1000);
  // Lo que queda de pieza, lo que tarda en apagarse la última, y de sobra
  await dormir(2500 * 3);
  await p.evaluate(() => window._synthApp.sesiones.parar?.());
  await dormir(1000);
  const quedan = await p.evaluate(() => document.querySelectorAll('.luz-escenario, .luces-escenario').length);
  const [despues, estilosDespues] = await reposo();
  const f = { que, ...m, reposo: antes, 'reposo después': despues, estilosAntes, estilosDespues, quedan };
  filas.push(f);
  console.log(JSON.stringify(f, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
  await navegador.close();
}
for (const c of ['fps', 'pagina', 'tarjeta', 'hiloPorFotograma', 'todoPorFotograma', 'reposo', 'reposo después']) {
  const [a, b] = ['sin', 'con'].map(q => mediana(filas.filter(f => f.que === q).map(f => f[c])));
  console.log(c.padEnd(18), a.toFixed(3), b.toFixed(3), `${((b / a - 1) * 100).toFixed(1)} %`);
}
