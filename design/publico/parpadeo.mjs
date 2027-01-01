// Si parpadea: con un trozo de una demo, cuándo se enciende y se apaga la luz de cada mando y cuándo se mueve. Un parpadeo es
// una luz que se apaga y vuelve en menos de un segundo. Cuenta también los mandos que se mueven y no llegan a encenderse.
// Uso: WEB=http://127.0.0.1:9753/src/ node design/publico/parpadeo.mjs [brillo] [--demo <nombre>] [--desde s] [--hasta s] [--navegador firefox|webkit]
import { abrir, dormir } from './abrir.mjs';
import { trozo } from './trozo.mjs';

const dato = (n, si) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? si : process.argv[i + 1]; };
const brillo = process.argv[2]?.startsWith('--') ? 'audience' : process.argv[2] ?? 'audience';
const fichero = new URL(`../../src/assets/demos/${dato('demo', 'sobre-un-bajo-de-bach')}.sesion.json`, import.meta.url).pathname;
const s = trozo(fichero, dato('desde', 52) * 1000, dato('hasta', 78) * 1000, 4000);
const { navegador, p } = await abrir({ brillo, navegador: dato('navegador', 'chromium') });
await p.evaluate(async (d) => {
  const raiz = new URL('./assets/js/', location.href).href;
  const { alBrillar } = await import(`${raiz}ui/glowManager.js`);
  const r = window.__r = { t0: performance.now(), mandos: new Map(), tope: 0, fotogramas: 0 };
  const suyo = (el) => r.mandos.get(el) ?? r.mandos.set(el, { mueve: [], luz: [] }).get(el);
  alBrillar((el, que) => { if (que === 'mueve') suyo(el).mueve.push(performance.now()); });
  // La luz no dice de quién es: por su sitio, que es el del mando y no cambia
  const sitios = new Map();
  new MutationObserver((cambios) => {
    const t = performance.now();
    for (const c of cambios) {
      for (const n of c.addedNodes) if (n.classList?.contains('luz-escenario--mueve')) { const k = n.style.transform; n.__k = k; (sitios.get(k) ?? sitios.set(k, []).get(k)).push([t, null]); }
      for (const n of c.removedNodes) {
        const suyas = n.classList?.contains('luces-escenario') ? n.querySelectorAll('.luz-escenario--mueve') : [n];
        for (const x of suyas) if (x.__k) { const u = sitios.get(x.__k).at(-1); u[1] ??= t; }
      }
    }
    r.tope = Math.max(r.tope, document.querySelectorAll('.luz-escenario').length);
  }).observe(document.body, { childList: true, subtree: true });
  r.sitios = sitios;
  (function f() { r.fotogramas++; requestAnimationFrame(f); })();
  window._synthApp.sesiones.ponerDemo(d);
}, s);
await dormir(s.duracion + 500);
console.log(JSON.stringify(await p.evaluate(() => {
  const { sitios, mandos, tope, fotogramas, t0 } = window.__r;
  let parpadeos = 0, encendidas = 0;
  const peores = [];
  for (const [k, v] of sitios) {
    encendidas += v.length;
    const n = v.filter(([t], i) => i && t - v[i - 1][1] < 1000).length;
    parpadeos += n;
    if (n) peores.push([k, n]);
  }
  return { mandosQueSeMueven: mandos.size, zonas: sitios.size, encendidas, parpadeos, 'zonas que parpadean': peores.length, 'más luces a la vez': tope, 'al final': document.querySelectorAll('.luces-escenario').length, 'fotogramas por segundo': +(fotogramas / (performance.now() - t0) * 1000).toFixed(1) };
}), null, 1));
await navegador.close();
