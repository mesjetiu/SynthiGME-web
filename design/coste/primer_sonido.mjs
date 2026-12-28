#!/usr/bin/env node
// SIN ESTRENAR: escrito y no ejecutado nunca (F1e3g3b4). Antes de creerle nada, en Chromium, con y sin SIN_CALENTAR: ha de verse lo que ve abriendo.mjs.
// Lo que cuesta abrir un sonido por primera vez, en cualquier navegador: lo que trabaja el hilo del sonido en cada tramo del tamaño del colchón, leído del
// sistema (schedstat) y sin poner nada en la página, que en Firefox una sonda dejó mudo el Synthi.
//   NAVEGADOR=chromium|firefox|webkit (WEBKIT=<su pw_run.sh>) node design/coste/primer_sonido.mjs [sonidos=ritmo,secuencia] [tramo en ms=100] [web=../../src]
//   SIN_CALENTAR=1, gira la llave y corta el calentamiento antes de que empiece, como en abriendo.mjs · HILOS=1, los que más trabajan, uno a uno
// Firefox no arranca sin tarjeta de sonido: PULSE_SERVER con una salida nula. Sin freno: los % son de un núcleo de este PC, y no se comparan con los de abriendo.mjs.
import { spawn } from 'node:child_process';
import { openSync, readFileSync, readSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';
import { hilos } from './aplicacion.mjs';
import { VIGIA } from './calor.mjs';

const { NAVEGADOR = 'chromium', SIN_CALENTAR, HILOS } = process.env;
const [cuales = 'ritmo,secuencia', tramo = '100', web = '../../src'] = process.argv.slice(2);
const espera = (ms) => new Promise(r => setTimeout(r, ms)), GIRAR = readFileSync(new URL('./girar.js', import.meta.url), 'utf8');
const limite = (p, ms, que) => Promise.race([p, espera(ms).then(() => { throw new Error(`${que}: más de ${ms / 1000} s`); })]);
// Ocioso, el procesador baja de marcha y todo parece gastar más: un hilo dando vueltas en otro núcleo lo mantiene arriba
const marcha = spawn('taskset', ['-c', '4', process.execPath, '-e', 'for(;;);'], { stdio: 'ignore' }); process.on('exit', () => marcha.kill());

const { page, cerrar } = await abrir({ web, antes: { content: VIGIA }, almacen: { 'synthigme-latency-mode': '0.1', 'synthigme-encender-al-abrir': 'false' } });
let mal = 0;
try {
  await limite(page.evaluate(async () => { const app = window._synthApp; await app.ensureAudio(); await app.engine.ensureWorkletReady(); }), 20000, 'preparar el sonido');
  console.log(`${NAVEGADOR} · ${await limite(page.evaluate(`(async () => { const app = window._synthApp, c = app.engine.audioCtx; globalThis.SIN_CALENTAR = ${!!SIN_CALENTAR}; ${GIRAR} ; return window.__antes; })()`), 30000, 'girar la llave')}`);
  await espera(2000);
  // Todos los hilos del navegador, abiertos ya: el del sonido es el que más trabaja con el sonido puesto
  const b = Buffer.alloc(100), hs = [...hilos()].filter(([, h]) => !/^node|libuv/.test(h.nombre)).map(([k, h]) => { try { return { k, nombre: h.nombre, f: openSync(`/proc/${k.replace('/', '/task/')}/schedstat`) }; } catch { return null; } }).filter(Boolean)
    .filter(h => HILOS || /audio|webaudio|track|graph|grph|worklet|callback/i.test(h.nombre));
  const lee = () => hs.map(h => { try { return +b.toString('latin1', 0, readSync(h.f, b, 0, 100, 0)).split(' ')[0]; } catch { return 0; } });
  for (const id of cuales.split(',')) {
    await espera(1000);
    const l = [], vez = setInterval(() => l.push([Date.now(), lee()]), 5);
    const pedido = await page.evaluate((id) => { const t = Date.now(); document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })); return t; }, id);
    await espera(7000); clearInterval(vez);
    const en = (t) => l.findLast(x => x[0] <= t) ?? l[0], entre = (a, z, i) => { const [A, Z] = [en(pedido + a), en(pedido + z)]; return (Z[1][i] - A[1][i]) / 1e4 / (Z[0] - A[0]); };
    const orden = hs.map((h, i) => [i, entre(4000, 7000, i)]).sort((x, y) => y[1] - x[1]), [i, normal] = orden[0];
    if (HILOS) console.log('   ' + orden.slice(0, 6).map(([i, g]) => `${hs[i].nombre} ${g.toFixed(1)}`).join(' · '));
    if (!(normal > 1)) { mal++; console.log(`${id}: MAL, no hay ningún hilo del sonido trabajando`); continue; }
    let peor = 0, cuando = 0; for (let t = 0; t < 3000; t += 10) { const g = entre(t, t + +tramo, i); if (g > peor) { peor = g; cuando = t; } }
    let sigue = 0; for (let t = 4000; t < 6900; t += 10) sigue = Math.max(sigue, entre(t, t + +tramo, i));
    console.log(`${id.padEnd(10)} ${hs[i].nombre} · el peor tramo de ${tramo} ms: ${peor.toFixed(0)} % de un núcleo (a los ${cuando} ms) · primer segundo ${entre(0, 1000, i).toFixed(1)}, ya puesto ${normal.toFixed(1)}, su peor tramo ${sigue.toFixed(0)} · de más, en 3 s: ${(30 * (entre(0, 3000, i) - normal)).toFixed(0)} ms`);
  }
} catch (e) { mal++; console.log(`MAL · ${e.message.split('\n')[0]}`); } finally { await Promise.race([cerrar(), espera(8000)]); }
process.exit(mal ? 1 : 0);
