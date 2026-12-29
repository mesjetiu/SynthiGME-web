#!/usr/bin/env node
// La prueba de la latencia (utils/pruebaLatencia.js) en un navegador de verdad, varias veces seguidas: ha de dar siempre lo mismo.
//   node design/coste/latencia.mjs [veces=3]                NAVEGADOR=firefox | webkit (con WEBKIT=<su pw_run.sh>)
//   FRENO=7 DESPEJA=1   el hilo del sonido de cada contexto que abre la prueba, frenado como en abriendo.mjs (freno.mjs), y los demás hilos fuera de su
//                    núcleo. De cada colchón dice cuántas veces más despacio ha ido, por lo que ha esperado en la cola del núcleo
//   ENTERA=1         como en Ajustes (`buscarLatencia`): con la segunda vuelta y, si no vale ninguno, la de cinco voces. Sin él, una sola pasada
//   ESTORBOS=2       el freno de antes: Chromium entero en un núcleo, con dos procesos más dando vueltas en él
//   WEB=<src>        otra versión de la aplicación, por ejemplo una copia con otra carga en la prueba
//   SONANDO=ritmo    con el Synthi abierto y ese sonido en marcha: cuenta además los huecos que le hace la prueba a él
//   CHROMIUM=<ruta>  del 148 en adelante; si no, el último que haya. Sin tarjeta de sonido, Firefox no arranca: PULSE_SERVER con una salida nula
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir, loadavg } from 'node:os';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { hilos, montar } from './aplicacion.mjs';
import { VIGIA, calentado } from './calor.mjs';
import { apartar, dentroDeUnGrupo, frenar, marchas, meter } from './freno.mjs';

const { FRENO, ESTORBOS, DESPEJA, SONANDO, NUCLEO = '5' } = process.env, veces = +(process.argv[2] ?? 3), grupo = FRENO && dentroDeUnGrupo();
const cache = `${homedir()}/.cache/ms-playwright`;
const ejecutable = process.env.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1])
  .map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
const lanzar = chromium.launch.bind(chromium);
chromium.launch = (o = {}) => lanzar({ ...o, executablePath: ejecutable, ignoreDefaultArgs: ['--mute-audio'], args: [...(o.args ?? []), '--headless=new'] });

// Lo que se lanza después de esto hereda el núcleo
const estorbos = [];
if (ESTORBOS) {
  execFileSync('taskset', ['-acp', NUCLEO, String(process.pid)], { stdio: 'ignore' });
  for (let i = 0; i < +ESTORBOS; i++) estorbos.push(spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' }));
}
process.on('exit', () => estorbos.forEach(e => e.kill('SIGKILL')));

const { page, cerrar } = await abrir({ web: process.env.WEB, antes: { content: VIGIA }, almacen: SONANDO ? {} : { 'synthigme-encender-al-abrir': 'false' } });
console.log(SONANDO ? await calentado(page) : 'calor: abierto apagado, no calienta');
if (SONANDO) await montar(page, { sonido: SONANDO });
// La prueba abre un contexto por colchón, cada uno con su hilo: se va metiendo en el freno según nace, que hasta los dos segundos no se cuenta nada
const frenados = new Map();
if (DESPEJA) apartar([...hilos()].filter(([, h]) => h.nombre !== 'node').map(([k]) => k.split('/')[0]), +NUCLEO);
if (grupo) {
  frenar(grupo, [], { ...marchas(FRENO), nucleo: +NUCLEO });
  setInterval(() => {
    for (const [k, h] of hilos()) if (/Realtime Audio/.test(h.nombre)) {
      if (!frenados.has(k)) try { meter(grupo, k.split('/')[1], +NUCLEO); frenados.set(k, { de: h }); } catch { continue; /* se ha ido */ }
      frenados.get(k).a = h;
    }
  }, 400);
}
/** Cuántas veces más despacio ha ido cada hilo que ha trabajado, en orden. */
const despacio = () => { const r = [...frenados.values()].filter(({ de, a }) => a.ns - de.ns > 2e8).map(({ de, a }) => (1 + (a.cola - de.cola) / (a.ns - de.ns)).toFixed(1)); frenados.clear(); return r.join(' · '); };
const suyos = () => page.evaluate(() => window._synthApp?.engine?.audioCtx?.playbackStats?.underrunEvents ?? null);
for (let i = 0; i < veces; i++) {
  const antes = await suyos(), t = Date.now();
  // Lo que gastan los hilos del sonido mientras se mide: el de la prueba y, con SONANDO, el del Synthi
  let gasto = '';
  const ver = () => new Map([...hilos()].filter(([, h]) => /Realtime Audio|AudioWorklet/.test(h.nombre)).map(([k, h]) => [k, h.ns]));
  const reloj = setTimeout(() => { const a = ver(), t0 = Date.now(); setTimeout(() => { const z = ver(), ms = Date.now() - t0;
    gasto = [...z].map(([k, ns]) => (ns - (a.get(k) ?? ns)) / 1e4 / ms).filter(x => x > 1).map(x => x.toFixed(1)).join(' y '); }, 8000); }, 8000);
  const r = await page.evaluate(async (cual) => {
    const prueba = await import('/assets/js/utils/pruebaLatencia.js');
    const principal = window._synthApp?.engine?.audioCtx, estado = principal?.state;
    const r = await prueba[cual]({ sampleRate: principal?.sampleRate });
    return { ...r, igual: principal?.state === estado };
  }, process.env.ENTERA ? 'buscarLatencia' : 'probarLatencia');
  await new Promise(r => setTimeout(r, 1200));
  clearTimeout(reloj);
  const z = await suyos();
  console.log(`${process.env.NAVEGADOR ?? 'chromium'}${FRENO ? ` freno ${FRENO}` : ''}${ESTORBOS ? ` estorbos ${ESTORBOS}` : ''}${SONANDO ? ` con ${SONANDO}` : ''} · ${r.estado}${r.motivo ? ` (${r.motivo})` : ''}${r.valor ? ` · ${r.valor}, ${r.ms.toFixed(0)} ms` : ''} · ${((Date.now() - t) / 1000).toFixed(0)} s · carga ${loadavg()[0].toFixed(1)}`
    + `${SONANDO ? ` · huecos del Synthi: ${z - antes}` : ''}${gasto ? ` · % de un núcleo, por hilo: ${gasto}` : ''}${r.igual ? '' : ' · EL SYNTHI HA CAMBIADO DE ESTADO'}\n   ${r.medidas.map(m => `${m.ms.toFixed(0)} ms${m.voces ? ` (${m.voces} voces)` : ''}: ${m.huecos} en ${m.segundos} s, salida ${m.salida.toFixed(0)}`).join(' · ')}${grupo ? `\n   veces más despacio: ${despacio()}` : ''}`);
}
await cerrar();
process.exit(0);
