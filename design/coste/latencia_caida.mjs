#!/usr/bin/env node
// ¿Qué hace la prueba de la latencia (utils/pruebaLatencia.js) si el sonido se cae mientras mide? En Chromium de verdad.
//   node design/coste/latencia_caida.mjs proceso|parar|orden|nada [segundos=5]   cuándo se cae, contado desde que empieza a medir el primer colchón
//   proceso        mata el proceso de sonido del navegador · parar, `suspend()` del contexto · nada, para ver un reloj sano
//   orden          lanza CAIDA=<orden>, por ejemplo la que para el servidor de sonido (PULSE_SERVER, con una salida nula, si no hay tarjeta)
//   VECES=2        en cuántos colchones seguidos; `todos`, en todos · CHROMIUM=<ruta>, del 148 en adelante
// Dice, segundo a segundo, el estado, el reloj del contexto y los huecos; y al final, lo que propone la prueba.
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';

const [como = 'proceso', cuando = 5] = process.argv.slice(2), { CAIDA, VECES = 1 } = process.env;
const cache = `${homedir()}/.cache/ms-playwright`;
const ejecutable = process.env.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1])
  .map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
const lanzar = chromium.launch.bind(chromium);
chromium.launch = (o = {}) => lanzar({ ...o, executablePath: ejecutable, ignoreDefaultArgs: ['--mute-audio'], args: [...(o.args ?? []), '--headless=new'] });

/** El proceso de sonido del navegador que ha abierto este guion, y de ningún otro. */
function procesoDeSonido() {
  const todos = readdirSync('/proc').filter(p => /^\d+$/.test(p)).flatMap(p => {
    try { return [{ pid: +p, padre: +readFileSync(`/proc/${p}/stat`, 'utf8').split(') ').pop().split(' ')[1], orden: readFileSync(`/proc/${p}/cmdline`, 'utf8') }]; } catch { return []; }
  });
  const mio = (p) => { for (let x = p; x; x = todos.find(y => y.pid === x.padre)) if (x.pid === process.pid) return true; return false; };
  return todos.find(p => p.orden.includes('audio.mojom.AudioService') && mio(p))?.pid;
}

const { page, cerrar } = await abrir({ almacen: { 'synthigme-encender-al-abrir': 'false' } });
page.on('console', m => { if (/audio device|WebAudio renderer/.test(m.text())) console.log(`  consola: ${m.text()}`); });
await page.exposeFunction('tirar', () => {
  if (como === 'proceso') { const pid = procesoDeSonido(); console.log(`  se mata el ${pid}`); process.kill(pid, 'SIGKILL'); }
  if (como === 'orden') console.log(`  ${execSync(CAIDA, { encoding: 'utf8' }).trim() || 'orden dada'}`);
});
await page.exposeFunction('decir', (l) => console.log(l));
const r = await page.evaluate(async ({ como, cuando, veces }) => {
  const { probarLatencia } = await import('/assets/js/utils/pruebaLatencia.js');
  const Nativo = window.AudioContext;
  let ctx, caidas = 0, peor = 0;
  window.AudioContext = class extends Nativo {
    constructor(o) { super(o); ctx = this; for (const e of ['error', 'statechange']) this.addEventListener(e, () => window.decir(`  suceso: ${e} (${this.state})`)); }
  };
  let desde = null;
  const alAvanzar = (p) => {
    if (desde?.ctx !== ctx) desde = null;
    const reloj = ctx.currentTime, real = performance.now() / 1000;
    desde ??= { ctx, reloj, real };
    const van = real - desde.real, atraso = van - (reloj - desde.reloj);
    peor = Math.max(peor, Math.abs(atraso));
    window.decir(`${p.valor} · ${van.toFixed(2)} s · ${ctx.state} · reloj ${reloj.toFixed(3)}, atraso ${(1000 * atraso).toFixed(0)} ms · ${ctx.playbackStats.underrunEvents} huecos`);
    if (van >= cuando && caidas < veces && !desde.tirado) { desde.tirado = true; caidas++; if (como === 'parar') ctx.suspend(); else window.tirar(); }
  };
  return { ...await probarLatencia({ alAvanzar }), peor };
}, { como, cuando: como === 'nada' ? Infinity : +cuando, veces: VECES === 'todos' ? 99 : +VECES });
for (const m of r.medidas) console.log(`     ${m.valor} · ${m.ms.toFixed(1)} ms, sale a los ${m.salida.toFixed(1)}: ${m.huecos} huecos en ${m.segundos} s${m.caido ? ', CAÍDO' : ''}${m.aguanta ? ', aguanta' : ''}`);
console.log(`${como}: ${r.estado}${r.motivo ? ` (${r.motivo})` : ''} · propone ${r.valor} · el reloj se ha apartado como mucho ${(1000 * r.peor).toFixed(0)} ms`);
await cerrar();
process.exit(0);
