// Abre una demo por su enlace y la deja sonar hasta que acaba ella sola: en cada parte, que lo diga, que la línea quepa y que suene; al
// final, parada y en silencio. Una línea por cosa; tarda lo que dura la demo.
// Uso: WEB=http://127.0.0.1:8123/ NAVEGADOR=chromium|firefox|webkit [WEBKIT=ruta] node design/demos/hasta-el-final.mjs <id> [pc|pie]
import * as playwright from 'playwright';
import { demoDe } from '../../src/assets/js/demos/catalogo.js';

const [id, forma = 'pc'] = process.argv.slice(2), { partes, segundos } = demoDe(id);
const cual = process.env.NAVEGADOR ?? 'chromium', dedo = forma === 'pie';
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
let mal = 0;
const ver = (que, bien, dato = '') => { if (!bien) mal++; console.log(bien ? 'bien' : 'MAL ', que, dato); };

const navegador = await playwright[cual].launch(process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {});
const ctx = await navegador.newContext({ viewport: dedo ? { width: 390, height: 780 } : { width: 1280, height: 720 }, hasTouch: dedo, serviceWorkers: 'block' });
await ctx.addInitScript((g) => { for (const k in g) localStorage.setItem(k, g[k]); }, { 'synthigme-invitacion-vista': 'true', 'synthigme-telemetry-enabled': 'false', 'synthigme-language': process.env.IDIOMA ?? 'es' });
const p = await ctx.newPage(), errores = [];
p.on('pageerror', e => errores.push(e.message));
await p.goto(`${process.env.WEB}?demo=${id}`, { waitUntil: 'load' });
await p.waitForSelector('.invitacion--sonido .invitacion__empezar', { timeout: 120000 });
await dormir(1500);
await p.click('.invitacion__empezar:not([hidden])');
await p.waitForFunction(() => window._synthApp.sesiones.estado.parte === 1, null, { timeout: 30000 });
const empieza = Date.now();
await p.evaluate(() => {
  const { engine } = window._synthApp, a = engine.audioCtx.createAnalyser();
  a.fftSize = 32768; (engine.merger ?? engine.masterOut ?? engine.outputBuses[0].panLeft).connect(a);
  const x = new Float32Array(a.fftSize);
  window.__pico = () => { a.getFloatTimeDomainData(x); return x.reduce((m, v) => Math.max(m, Math.abs(v)), 0); };
});
const visto = new Map();
let fin = null;
while (!fin && Date.now() - empieza < (segundos + 60) * 1000) {
  await dormir(400);
  const e = await p.evaluate(() => {
    const l = document.querySelector('.sesion-parte'), { estado, parte } = window._synthApp.sesiones.estado;
    return { estado, parte, pico: window.__pico(), dice: l?.textContent ?? '', cabe: !l || (l.scrollHeight <= l.clientHeight + 1 && l.scrollWidth <= l.clientWidth + 1), audio: window._synthApp.engine.audioCtx.state };
  });
  if (e.estado !== 'sonando' && visto.size) { fin = e; break; }
  const v = visto.get(e.parte) ?? { pico: 0, cabe: true };
  const va = (Date.now() - empieza) / 1000;
  visto.set(e.parte, { pico: Math.max(v.pico, e.pico), en: e.pico > v.pico ? va : v.en, dice: e.dice, cabe: v.cabe && e.cabe, audio: e.audio });
}
for (const [n, v] of visto) ver(`parte ${n}: suena, la dice y cabe`, v.pico > 0.01 && v.cabe && v.dice.length > 20, `pico ${v.pico.toFixed(3)} a los ${v.en?.toFixed(1)} s, ${v.audio} · ${v.dice.slice(0, 60)}`);
ver(`pasa por las ${partes}`, visto.size === partes);
ver('acaba sola', fin !== null, fin ? `${fin.estado}, a los ${((Date.now() - empieza) / 1000).toFixed(0)} s` : '');
await dormir(2500);
const queda = await p.evaluate(() => window.__pico());
ver('y no queda nada sonando', queda < 1e-4, `pico ${queda.toExponential(1)}`);
ver('sin errores', errores.length === 0, errores.join(' | '));
await navegador.close();
process.exit(mal ? 1 : 0);
