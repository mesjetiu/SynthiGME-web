#!/usr/bin/env node
// Lo que cuesta calentar el motor (utils/calentar.js) y abrir un sonido por primera vez, en cualquier navegador: lo que trabaja el hilo del sonido en cada
// tramo del tamaño del colchón, leído del sistema (schedstat) y sin poner nada en el sonido, que en Firefox una sonda dejó mudo el Synthi.
//   NAVEGADOR=chromium|firefox|webkit (WEBKIT=<su pw_run.sh>) xvfb-run -a node design/coste/primer_sonido.mjs [sonidos=ritmo,secuencia] [tramo en ms=100] [web=../../src]
//   SIN_CALENTAR=1, gira la llave y corta el calentamiento antes de que empiece, como en abriendo.mjs · HILOS=1, los que más trabajan, uno a uno · DETALLE=1, cada 100 ms, los hilos del sonido y lo que avanza su reloj
// Firefox no arranca sin tarjeta de sonido, se queda colgado: PULSE_SERVER con una salida nula. Sin freno: los % son de un núcleo de este PC, y no se comparan ni con los
// de abriendo.mjs ni entre navegadores. «Esperó»: lo que el hilo del sonido pasó en cola por un núcleo; «compañía»: lo que gastó el resto del ordenador. Si son altas, la página no vale.
import { spawn } from 'node:child_process';
import { openSync, readdirSync, readFileSync, readSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';
import { hilos } from './aplicacion.mjs';
import { VIGIA } from './calor.mjs';

const { NAVEGADOR = 'chromium', SIN_CALENTAR, HILOS, DETALLE } = process.env;
const [cuales = 'ritmo,secuencia', tramo = '100', web = '../../src'] = process.argv.slice(2);
const espera = (ms) => new Promise(r => setTimeout(r, ms)), GIRAR = readFileSync(new URL('./girar.js', import.meta.url), 'utf8');
const limite = (p, ms, que) => Promise.race([p, espera(ms).then(() => { throw new Error(`${que}: más de ${ms / 1000} s`); })]);
// Ocioso, el procesador baja de marcha y todo parece gastar más: un hilo dando vueltas en otro núcleo lo mantiene arriba
const marcha = spawn('taskset', ['-c', '4', process.execPath, '-e', 'for(;;);'], { stdio: 'ignore' }); process.on('exit', () => marcha.kill());

// Los hilos se buscan todo el rato, que al encender nacen otros. Cada uno, con lo que lleva trabajado y esperado (ns) cada 5 ms
const DEL_SONIDO = /audio|webaudio|track|graph|grph|worklet|callback/i, b = Buffer.alloc(100), vistos = new Map(), l = [];
let pids = [];
const busca = () => {
  for (const p of pids) try {
    for (const t of readdirSync(`/proc/${p}/task`)) if (!vistos.has(`${p}/${t}`)) {
      const nombre = readFileSync(`/proc/${p}/task/${t}/comm`, 'utf8').trim();
      vistos.set(`${p}/${t}`, HILOS || DEL_SONIDO.test(nombre) ? { nombre, f: openSync(`/proc/${p}/task/${t}/schedstat`) } : null);
    }
  } catch { /* se ha ido */ }
};
const apunta = () => { const m = new Map(); for (const [k, h] of vistos) if (h) try { m.set(k, b.toString('latin1', 0, readSync(h.f, b, 0, 100, 0)).split(' ').map(Number)); } catch { /* se ha ido */ } l.push([Date.now(), m]); };
/** De un hilo, entre dos horas: % de un núcleo que trabaja (0) o que espera uno (1). */
const entre = (k, a, z, que = 0) => { const en = (t) => l.findLast(x => x[0] <= t) ?? l[0], [A, Z] = [en(a), en(z)]; return ((Z[1].get(k)?.[que] ?? 0) - (A[1].get(k)?.[que] ?? 0)) / 1e4 / (Z[0] - A[0]); };
const masAlto = (k, a, z) => { let v = 0, cuando = 0; for (let t = a; t + +tramo <= z; t += 10) { const g = entre(k, t, t + +tramo); if (g > v) { v = g; cuando = t - a; } } return { v, cuando }; };
// En Chromium el sonido se calcula a golpes, un colchón (102 ms) cada vez: el que más cuesta, en % de lo que dura. Un tramo de reloj coge a veces dos, si el segundo se adelanta
const golpe = (k, a, z) => { let v = 0, suma = 0, ultimo = 0, antes = null; for (const [t, m] of l) { if (t < a || t > z) continue; const x = m.get(k); if (!x) continue; if (antes && (x[0] > antes[0] || x[1] > antes[1])) { if (t - ultimo - (x[1] - antes[1]) / 1e6 > 12) suma = 0; suma += (x[0] - antes[0]) / 1e6; ultimo = t; v = Math.max(v, suma); } antes = x; } return v / 1.024; };
const colchon = (k, a, z) => NAVEGADOR === 'chromium' ? ` · su peor colchón ${golpe(k, a, z).toFixed(0)}` : '';
const elQueMas = (a, z) => { const o = [...vistos].filter(([, h]) => h).map(([k, h]) => [k, entre(k, a, z), h.nombre]).sort((x, y) => y[1] - x[1]); if (HILOS) console.log('   ' + o.slice(0, 8).map(([, g, n]) => `${n} ${g.toFixed(1)}`).join(' · ')); return o.find(([, , n]) => DEL_SONIDO.test(n)) ?? [null, 0, '']; };
const detalle = async (que, a, ms) => { if (!DETALLE) return; const r = await page.evaluate(() => window.__reloj); console.log(`   ${que}, cada 100 ms (el reloj del sonido, lo que avanza en ms): ${Array.from({ length: ms / 100 }, (_, i) => { const en = (t) => r.findLast(x => x[0] <= t) ?? r[0], t = a + 100 * i; return Math.round(1000 * (en(t + 100)[1] - en(t)[1])); }).join(' ')}`);
  for (const [k, h] of vistos) if (h && DEL_SONIDO.test(h.nombre) && entre(k, a, a + ms) > 0.05) console.log(`     ${k} ${h.nombre}: ${Array.from({ length: ms / 100 }, (_, i) => entre(k, a + 100 * i, a + 100 * i + 100).toFixed(0)).join(' ')}`); };
const mios = () => [...hilos().values()].reduce((s, h) => s + h.ns / 1e6, 0), todos = () => { const c = readFileSync('/proc/stat', 'utf8').split('\n')[0].trim().split(/\s+/).slice(1).map(Number); return 10 * (c[0] + c[1] + c[2] + c[5] + c[6] + c[7]); };

// Lo que ha sonado cada copia del calentamiento, por el reloj del sonido y por el de la página: la segunda empieza cuando nace el eco, que solo está en ella
const COPIAS = `(${() => {
  const De = window.AudioWorkletNode, De2 = window.GainNode, l = window.__copias = [], mira = (ctx) => l.push([performance.now(), ctx.currentTime * 1000]);
  window.GainNode = class GainNode extends De2 { constructor(ctx, o) { super(ctx, o); if (o?.gain === 0 && !l.length && window.__copiando) { mira(ctx); this.disconnect = (...r) => { mira(ctx); delete this.disconnect; return this.disconnect(...r); }; } } };
  window.AudioWorkletNode = class AudioWorkletNode extends De { constructor(ctx, n, o) { super(ctx, n, o); if (n === 'echo-adl' && l.length === 1) mira(ctx); } };
}})();`;
const { page, cerrar } = await abrir({ web, antes: { content: VIGIA + COPIAS }, almacen: { 'synthigme-latency-mode': '0.1', 'synthigme-encender-al-abrir': 'false' } });
let mal = 0;
try {
  await limite(page.evaluate(async () => { const app = window._synthApp; await app.ensureAudio(); await app.engine.ensureWorkletReady(); }), 20000, 'preparar el sonido');
  pids = [...new Set([...hilos()].filter(([, h]) => !/^node|libuv/.test(h.nombre)).map(([k]) => +k.split('/')[0]))];
  busca(); setInterval(busca, 50); setInterval(apunta, 5);
  const g = await limite(page.evaluate(`(async () => { const app = window._synthApp, c = app.engine.audioCtx; let marcha; if (${!!DETALLE}) { window.__reloj = []; setInterval(() => __reloj.push([Date.now(), c.currentTime]), 50); } c.addEventListener('statechange', () => { if (c.state === 'running') marcha = Date.now(); });
    globalThis.SIN_CALENTAR = ${!!SIN_CALENTAR}; window.__copiando = true; ${GIRAR} ; const k = window.__calor, ya = Date.now() - performance.now(); return { dice: window.__antes, marcha, empieza: k?.empieza && ya + k.empieza, acaba: k?.acaba && ya + k.acaba, copias: window.__copias }; })()`), 30000, 'girar la llave');
  console.log(`${NAVEGADOR} · ${g.dice}`);
  if (g.copias?.length === 3) { const [x, y, z] = g.copias, d = (a, b) => `${(b[1] - a[1]).toFixed(0)} ms en ${(b[0] - a[0]).toFixed(0)} de reloj`; console.log(`lo que ha sonado cada copia: la primera, ${d(x, y)}; la segunda, ${d(y, z)}; en total ${(z[0] - x[0]).toFixed(0)}`); }
  await espera(2000);
  // Lo que cuesta calentar: sus dos segundos, o los mismos sin calentar; y luego, encendido y callado
  const a = g.empieza ?? g.marcha, [k0, , n0] = elQueMas(a, a + 2000);
  await detalle('desde que está en marcha', a, 2500);
  if (k0) { const p = masAlto(k0, a, a + 2000); console.log(`${(g.empieza ? 'calentando' : 'encendido').padEnd(10)} ${n0} · el peor tramo de ${tramo} ms: ${p.v.toFixed(0)} % (a los ${p.cuando} ms)${colchon(k0, a, a + 2000)} · primer segundo ${entre(k0, a, a + 1000).toFixed(1)}, el otro ${entre(k0, a + 1000, a + 2000).toFixed(1)} · callado, después ${entre(k0, a + 3000, a + 4000).toFixed(1)}`); }
  for (const id of cuales.split(',')) {
    await espera(1000);
    const [t0, m0, h0] = [Date.now(), mios(), todos()];
    const pedido = await page.evaluate((id) => { const t = Date.now(); document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })); return t; }, id);
    await espera(7000);
    const compania = (todos() - h0 - (mios() - m0)) / (Date.now() - t0) * 100;
    const [k, normal, nombre] = elQueMas(pedido + 4000, pedido + 7000);
    if (!(normal > 1)) { mal++; console.log(`${id}: MAL, no hay ningún hilo del sonido trabajando`); continue; }
    await detalle('desde que se pide', pedido, 2500);
    const p = masAlto(k, pedido, pedido + 3000), s = masAlto(k, pedido + 4000, pedido + 6950);
    console.log(`${id.padEnd(10)} ${nombre} · el peor tramo de ${tramo} ms: ${p.v.toFixed(0)} % (a los ${p.cuando} ms)${colchon(k, pedido, pedido + 3000)} · primer segundo ${entre(k, pedido, pedido + 1000).toFixed(1)}, ya puesto ${normal.toFixed(1)}, su peor tramo ${s.v.toFixed(0)}${colchon(k, pedido + 4000, pedido + 6950)} · de más, en 3 s: ${(30 * (entre(k, pedido, pedido + 3000) - normal)).toFixed(0)} ms · esperó ${(30 * entre(k, pedido, pedido + 3000, 1)).toFixed(0)} ms · compañía ${compania.toFixed(0)} %`);
  }
} catch (e) { mal++; console.log(`MAL · ${e.message.split('\n')[0]}`); } finally { await Promise.race([cerrar(), espera(8000)]); }
process.exit(mal ? 1 : 0);
