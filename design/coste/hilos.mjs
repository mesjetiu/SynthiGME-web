// Lo que hacen los hilos del sonido de NUESTRO navegador, cada 20 ms: cuánto han calculado y cuánto han esperado turno de CPU (schedstat de Linux).
// Y cada 100 ms, quién ocupa los núcleos: la página, el que dibuja (gpu), lo demás del navegador y de este guion, y el resto de la máquina.
import { readdirSync, readFileSync } from 'node:fs';
import { setPriority } from 'node:os';

const lee = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
/** El que calcula el grafo, el que lo pide, y el principal de la página. */
const HILOS = /^(Realtime AudioW|AudioOutputDev|chrome)/;

/** Los procesos que cuelgan de este. */
function nuestros() {
  const padre = new Map(readdirSync('/proc').filter(p => /^\d+$/.test(p)).map(p => [+p, +(lee(`/proc/${p}/stat`).split(') ')[1]?.split(' ')[1] ?? 0)]));
  const es = (p) => { for (; p > 1; p = padre.get(p) ?? 0) if (p === process.pid) return true; return false; };
  return [...padre.keys()].filter(es);
}

const TIC = 10;
/** Lo gastado (ms de núcleo) por la página, el que dibuja, lo demás nuestro y toda la máquina. */
function gastado(tipos) {
  const g = [0, 0, 0, 0];
  for (const [p, k] of tipos) { const v = lee(`/proc/${p}/stat`).split(') ')[1]?.split(' '); if (v) g[k] += (+v[11] + +v[12]) * TIC; }
  const v = lee('/proc/stat').split('\n')[0].trim().split(/\s+/).slice(1, 9).map(Number);
  g[3] = (v.reduce((a, b) => a + b, 0) - v[3] - v[4]) * TIC;
  return g;
}

/** @returns {() => object} al llamarla para, y da { gasto: [[hora, página, gpu, lo demás nuestro, toda la máquina]] (ms de núcleo), hilos: [nombre], muestras: [[hora, máquina ocupada %, [calcula ms, espera ms] de cada hilo]], carga } */
export function vigilarHilos(cada = 20) {
  const hilos = nuestros().flatMap(p => { try { return readdirSync(`/proc/${p}/task`).map(t => ({ f: `/proc/${p}/task/${t}/schedstat`, n: `${lee(`/proc/${p}/task/${t}/comm`).trim()}·${p}` })); } catch { return []; } }).filter((h, _, todos) => HILOS.test(h.n) && todos.some(o => o.n === `Realtime AudioW·${h.n.split('·')[1]}`));
  const cpu = () => { const v = lee('/proc/stat').split('\n')[0].trim().split(/\s+/).slice(1).map(Number); return [v[3] + v[4], v.reduce((a, b) => a + b, 0)]; };
  const mira = () => hilos.map(h => lee(h.f).split(' ').slice(0, 2).map(x => x / 1e6));
  const muestras = [], carga = [lee('/proc/loadavg').trim()];
  let antes = mira(), c = cpu();
  const reloj = setInterval(() => {
    const ya = mira(), d = cpu(), total = d[1] - c[1];
    muestras.push([Date.now(), total ? Math.round(100 * (1 - (d[0] - c[0]) / total)) : null, ...ya.map((x, i) => x.map((y, k) => +(y - antes[i][k]).toFixed(2)))]);
    antes = ya; if (total) c = d;
  }, cada);
  const tipos = nuestros().concat(process.pid).map(p => [p, hilos.some(h => h.n.endsWith(`·${p}`)) ? 0 : lee(`/proc/${p}/cmdline`).includes('type=gpu') ? 1 : 2]), gasto = [[Date.now(), ...gastado(tipos)]];
  const otro = setInterval(() => gasto.push([Date.now(), ...gastado(tipos)]), 100);
  return () => { clearInterval(reloj); clearInterval(otro); carga.push(lee('/proc/loadavg').trim()); return { hilos: hilos.map(h => h.n), muestras, carga, gasto }; };
}

/**
 * Deja pasar delante al sonido: baja la prioridad de todos los demás hilos de nuestro navegador. Sin permiso de tiempo real, el del sonido
 * compite de igual a igual con los que dibujan, y así se ve si los huecos son eso. @returns {string}
 */
export function apartarse(cuanto = 10) {
  let bajados = 0, sonido = 0;
  for (const p of nuestros().filter(x => x !== process.pid)) {
    let hilos; try { hilos = readdirSync(`/proc/${p}/task`); } catch { continue; }
    for (const t of hilos) if (/audio/i.test(lee(`/proc/${p}/task/${t}/comm`)) || lee(`/proc/${p}/cmdline`).includes('audio.mojom')) sonido++; else try { setPriority(+t, cuanto); bajados++; } catch { /* ya no está */ }
  }
  return `prioridad: ${bajados} hilos, ${cuanto} por debajo de los ${sonido} del sonido`;
}
