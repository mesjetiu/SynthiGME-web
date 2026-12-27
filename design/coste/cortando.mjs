#!/usr/bin/env node
// Las copias que calientan el motor (utils/calentar.js), ¿se cortan de verdad?, y ¿las suelta el navegador? En Chromium.
//   node design/coste/cortando.mjs [web=../../src]
// Cada caso, una página nueva y toques de verdad. Un worklet que siga corriendo no lo recoge la basura: los que quedan tras
// pasarla son los que no se han soltado. Con «al abrir», el sonido no arranca hasta
// el primer toque: es fingido, que para Chromium cada consulta de Playwright a la página ya es un toque.
import { abrir } from '../tutoriales/servir.mjs';

const [web = '../../src'] = process.argv.slice(2);
const ANTES = () => {
  const De = window.AudioWorkletNode, c = window.__copias = { nacen: 0, paradas: 0, vivas: [], ultima: 0 };
  window.AudioWorkletNode = class AudioWorkletNode extends De {
    constructor(...a) {
      super(...a);
      if (!/utils\/calentar\.js/.test(new Error().stack)) return;
      c.nacen++; c.vivas.push(new WeakRef(this)); c.primera ??= performance.now();
      const di = this.port.postMessage;
      this.port.postMessage = function (m, ...r) { if (m?.type === 'stop') { c.paradas++; c.ultima = performance.now(); } return di.call(this, m, ...r); };
    }
  };
  if (localStorage.getItem('synthigme-encender-al-abrir') === 'true') {
    const Ctx = window.AudioContext;
    let tocada = false;
    for (const t of ['keydown', 'pointerdown']) window.addEventListener(t, () => { tocada = true; }, true);
    Object.defineProperty(UserActivation.prototype, 'hasBeenActive', { get: () => tocada });
    window.AudioContext = class AudioContext extends Ctx {
      #suena = new Promise(r => { this.addEventListener('statechange', () => { if (this.state === 'running') r(); }); });
      constructor(...a) { super(...a); super.suspend(); }
      resume() { return tocada ? super.resume() : this.#suena; }
    };
  }
  // Lo primero que se entera de una tecla o un toque: para saber lo que tarda el corte
  for (const t of ['keydown', 'pointerdown', 'synth:patchPuesto']) window.addEventListener(t, () => { c.toque ??= c.nacen ? performance.now() : undefined; }, true);
};
const mira = (page) => page.evaluate(() => { const { vivas, ...c } = window.__copias; return { ...c, quedan: vivas.filter(v => v.deref()).length }; });
const nacidas = (page) => page.waitForFunction(() => window.__copias.nacen > 0, null, { timeout: 20000, polling: 5 });
/** Hasta que la primera copia lleve `ms` sonando. */
const alos = async (page, ms) => { await nacidas(page); await page.waitForFunction((t) => performance.now() - window.__copias.primera > t, ms, { polling: 1 }); };
const llave = (page) => page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: true } })));
const sonido = (page) => page.evaluate(async () => { const m = await import('/assets/js/sonidos/index.js'); m.abrir(window._synthApp, 'ritmo'); });

const tecla = (page) => page.keyboard.press('q');
const SOLO = process.env.SOLO;   // los casos que llevan ese texto
const CASOS = [
  ['llave, sin tocar nada', false, async (p) => { await llave(p); await nacidas(p); await p.waitForTimeout(2600); }, 14],
  ['llave, y una tecla a los 300 ms', false, async (p) => { await llave(p); await alos(p, 300); await tecla(p); }],
  ['llave, y una tecla en el paso', false, async (p) => { await llave(p); await alos(p, 1000); await tecla(p); }],
  ['llave, y se abre un sonido a los 600 ms', false, async (p) => { await llave(p); await alos(p, 600); await sonido(p); }],
  ['al abrir: un toque en la pared, y nada más', true, async (p) => { await p.mouse.click(3, 360); await nacidas(p); await p.waitForTimeout(2600); }, 14],
  ['al abrir: un toque, y una tecla a los 1500 ms', true, async (p) => { await p.mouse.click(3, 360); await alos(p, 1500); await tecla(p); }],
  ['al abrir: lo primero, una tecla', true, async (p) => { await tecla(p); await p.waitForTimeout(1500); }, 0]
];
let mal = 0;
for (const [que, alAbrir, hacer, esperadas] of CASOS.filter(([q]) => !SOLO || q.includes(SOLO))) {
  const { page, cerrar, errores: todos } = await abrir({ web, antes: ANTES, almacen: { 'synthigme-encender-al-abrir': String(alAbrir) } });
  try {
    const cdp = await page.context().newCDPSession(page), antes = await mira(page), estado = () => page.evaluate(() => window._synthApp.engine.audioCtx?.state);
    const estaba = await estado();
    await hacer(page);
    await page.waitForTimeout(400);
    for (let i = 0; i < 4; i++) { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(250); }
    const errores = todos.filter(e => /alentar/.test(e));
    const r = await mira(page), suena = await estado();
    const bien = !antes.nacen && estaba !== 'running' && suena === 'running' && r.paradas === r.nacen && r.quedan === 0 && (esperadas === undefined ? r.nacen > 0 && r.toque : r.nacen === esperadas) && !errores.length;
    if (!bien) mal++;
    console.log(`${bien ? 'bien' : 'MAL '} · ${que}: motor ${estaba} → ${suena}; nacen ${r.nacen}, se paran ${r.paradas}, quedan ${r.quedan}`
      + (r.nacen ? `; duran ${(r.ultima - r.primera).toFixed(0)} ms${r.toque ? `, última parada a ${(r.ultima - r.toque).toFixed(1)} ms del toque` : ''}` : '') + (errores.length ? `; errores: ${errores.slice(0, 2).join(' | ').slice(0, 300)}` : ''));
  } catch (e) { mal++; console.log(`MAL  · ${que}: ${e.message.slice(0, 200)}`); } finally { await cerrar(); }
}
process.exit(mal ? 1 : 0);
