// Lo que cuesta la luz: la misma pieza sonando, alternando lo de ahora (ANTES) y lo nuevo (WEB), con el Synthi entero.
// Procesador de la página y de la tarjeta (aquí, por programa) por segundo y por fotograma, y los fotogramas en reposo.
// Uso: ANTES=http://127.0.0.1:9752/src/ WEB=http://127.0.0.1:9753/src/ node design/publico/gasto.mjs [vueltas] [brillo]
import { abrir, dormir } from './abrir.mjs';
import { pieza } from './pieza.mjs';

const [vueltas = 3, brillo = 'standard'] = process.argv.slice(2);
const s = pieza();
const filas = [];
const mediana = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
for (let i = 0; i < vueltas; i++) for (const [que, web] of i % 2 ? [['ahora', process.env.WEB], ['antes', process.env.ANTES]] : [['antes', process.env.ANTES], ['ahora', process.env.WEB]]) {
  const { navegador, p } = await abrir({ web, encendido: true, ...(que === 'ahora' ? { brillo } : {}) });
  const cdp = await navegador.newBrowserCDPSession();
  const hoja = await p.context().newCDPSession(p);
  await hoja.send('Performance.enable');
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
  // En reposo: lo que el navegador pinta sin que nadie pida fotogramas
  const r0 = await leer();
  await dormir(5000);
  const r1 = await leer();
  await p.evaluate((d) => { window._synthApp.sesiones.ponerDemo(d); }, s);
  await dormir(5500);
  const m = await medir(15000);
  await dormir(12000);
  const quedan = await p.evaluate(() => document.querySelectorAll('.luz-escenario, .luces-escenario').length);
  const f = { que, ...m, reposo: (r1.pagina - r0.pagina + r1.tarjeta - r0.tarjeta) / (r1.t - r0.t), estilosEnReposo: r1.estilos - r0.estilos, quedan };
  filas.push(f);
  console.log(JSON.stringify(f, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
  await navegador.close();
}
for (const c of ['fps', 'pagina', 'tarjeta', 'hiloPorFotograma', 'todoPorFotograma', 'reposo']) {
  const [a, b] = ['antes', 'ahora'].map(q => mediana(filas.filter(f => f.que === q).map(f => f[c])));
  console.log(c.padEnd(18), a.toFixed(3), b.toFixed(3), `${((b / a - 1) * 100).toFixed(1)} %`);
}
