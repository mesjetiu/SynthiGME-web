#!/usr/bin/env node
// La prueba de la latencia (utils/pruebaLatencia.js) en un navegador de verdad, varias veces seguidas: ha de dar siempre lo mismo.
//   node design/coste/latencia.mjs [veces=3]                NAVEGADOR=firefox | webkit (con WEBKIT=<su pw_run.sh>)
//   FRENO=2          Chromium entero en un núcleo, con dos procesos más dando vueltas en él: ha de proponer más colchón
//   SONANDO=ritmo    con el Synthi abierto y ese sonido en marcha: cuenta además los huecos que le hace la prueba a él
//   CHROMIUM=<ruta>  del 148 en adelante; si no, el último que haya. Sin tarjeta de sonido, Firefox no arranca: PULSE_SERVER con una salida nula
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir, loadavg } from 'node:os';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { hilos, montar } from './aplicacion.mjs';
import { VIGIA, calentado } from './calor.mjs';

const { FRENO, SONANDO } = process.env, veces = +(process.argv[2] ?? 3), NUCLEO = '5';
const cache = `${homedir()}/.cache/ms-playwright`;
const ejecutable = process.env.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1])
  .map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
const lanzar = chromium.launch.bind(chromium);
chromium.launch = (o = {}) => lanzar({ ...o, executablePath: ejecutable, ignoreDefaultArgs: ['--mute-audio'], args: [...(o.args ?? []), '--headless=new'] });

// Lo que se lanza después de esto hereda el núcleo
const estorbos = [];
if (FRENO) {
  execFileSync('taskset', ['-acp', NUCLEO, String(process.pid)], { stdio: 'ignore' });
  for (let i = 0; i < +FRENO; i++) estorbos.push(spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' }));
}
process.on('exit', () => estorbos.forEach(e => e.kill('SIGKILL')));

const { page, cerrar } = await abrir({ antes: { content: VIGIA }, almacen: SONANDO ? {} : { 'synthigme-encender-al-abrir': 'false' } });
console.log(SONANDO ? await calentado(page) : 'calor: abierto apagado, no calienta');
if (SONANDO) await montar(page, { sonido: SONANDO });
const suyos = () => page.evaluate(() => window._synthApp?.engine?.audioCtx?.playbackStats?.underrunEvents ?? null);
for (let i = 0; i < veces; i++) {
  const antes = await suyos(), t = Date.now();
  // Lo que gastan los hilos del sonido mientras se mide: el de la prueba y, con SONANDO, el del Synthi
  let gasto = '';
  const ver = () => new Map([...hilos()].filter(([, h]) => /Realtime Audio|AudioWorklet/.test(h.nombre)).map(([k, h]) => [k, h.ns]));
  const reloj = setTimeout(() => { const a = ver(), t0 = Date.now(); setTimeout(() => { const z = ver(), ms = Date.now() - t0;
    gasto = [...z].map(([k, ns]) => (ns - (a.get(k) ?? ns)) / 1e4 / ms).filter(x => x > 1).map(x => x.toFixed(1)).join(' y '); }, 8000); }, 8000);
  const r = await page.evaluate(async () => {
    const { probarLatencia } = await import('/assets/js/utils/pruebaLatencia.js');
    const principal = window._synthApp?.engine?.audioCtx, estado = principal?.state;
    const r = await probarLatencia({ sampleRate: principal?.sampleRate });
    return { ...r, igual: principal?.state === estado };
  });
  await new Promise(r => setTimeout(r, 1200));
  clearTimeout(reloj);
  const z = await suyos();
  console.log(`${process.env.NAVEGADOR ?? 'chromium'}${FRENO ? ` freno ${FRENO}` : ''}${SONANDO ? ` con ${SONANDO}` : ''} · ${r.estado}${r.motivo ? ` (${r.motivo})` : ''}${r.valor ? ` · ${r.valor}, ${r.ms.toFixed(0)} ms` : ''} · ${((Date.now() - t) / 1000).toFixed(0)} s · carga ${loadavg()[0].toFixed(1)}`
    + `${SONANDO ? ` · huecos del Synthi: ${z - antes}` : ''}${gasto ? ` · % de un núcleo, por hilo: ${gasto}` : ''}${r.igual ? '' : ' · EL SYNTHI HA CAMBIADO DE ESTADO'}\n   ${r.medidas.map(m => `${m.ms.toFixed(0)} ms: ${m.huecos} en ${m.segundos} s, salida ${m.salida.toFixed(0)}`).join(' · ')}`);
}
await cerrar();
process.exit(0);
