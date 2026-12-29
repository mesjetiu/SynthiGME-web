#!/usr/bin/env node
// Un freno para un hilo: un compañero pegado a su mismo núcleo que le quita el sitio miles de veces por segundo, para que ese
// hilo vaya como en un procesador más lento, y no a tirones. Sin root: pide `systemd-run --user` (grupos de procesos propios).
//   import { dentroDeUnGrupo, frenar } from './freno.mjs'
//   node design/coste/freno.mjs [veces=4] [lento] [tramoLento] [cadaCuanto]   lo mide, con un hilo dando vueltas en vez del de audio
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { cpus } from 'node:os';

/** Vuelve a lanzar este guion dentro de un grupo donde se pueda mandar. Devuelve la carpeta del grupo. */
export function dentroDeUnGrupo() {
  if (!process.env.DENTRO) {
    try {
      execFileSync('systemd-run', ['--user', '--scope', '-q', '-p', 'Delegate=yes', '--', process.execPath, ...process.argv.slice(1)],
        { stdio: 'inherit', env: { XDG_RUNTIME_DIR: `/run/user/${process.getuid()}`, ...process.env, DENTRO: '1' } });
      process.exit(0);
    } catch (e) { process.exit(e.status || 1); }
  }
  return `/sys/fs/cgroup${readFileSync('/proc/self/cgroup', 'utf8').trim().split('::')[1]}`;
}

/**
 * El compañero: deja pasar `HUECO` µs y ocupa lo que haga falta para que quede uno de cada `veces`. Con `lento`, cada `cada` ms de media
 * pasa `tramo` ms a esa otra marcha, como un móvil cuando cambia el hilo a un núcleo pequeño. La suerte va con semilla: siempre la misma.
 */
const COMPAÑERO = `
  const [HUECO, veces, lento, tramo, cada] = process.argv.slice(1).map(Number);
  const nada = new Int32Array(new SharedArrayBuffer(4)), ahora = () => Number(process.hrtime.bigint()) / 1e3;
  let s = 7; const azar = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  let marcha = veces, cambia = lento ? ahora() - Math.log(1 - azar()) * cada * 1000 : Infinity, a = ahora();
  for (;;) {
    Atomics.wait(nada, 0, 0, HUECO / 1000);
    const b = ahora(), hasta = b + Math.min(b - a, 4 * HUECO) * (marcha - 1);   // lo que de verdad ha dejado pasar, no lo pedido
    while (ahora() < hasta);
    a = ahora();
    if (a > cambia) { marcha = marcha === veces ? lento : veces; cambia = a + 1000 * (marcha === lento ? tramo : -Math.log(1 - azar()) * cada); }
  }`;

/** Echa del núcleo del sonido a todos los hilos de estos procesos (antes de frenar, que luego vuelve a meter el que toca). PAREJA=<cpu>: tampoco en esa, el otro hilo del mismo núcleo. */
export function apartar(pids, nucleo = 5) {
  const los = [...Array(cpus().length).keys()].filter(n => n !== nucleo && n !== +(process.env.PAREJA ?? -1)).join();
  for (const p of new Set(pids)) try { execFileSync('taskset', ['-acp', los, String(p)], { stdio: 'ignore' }); } catch { /* se ha ido */ }
}

/** Lo que se pide en FRENO: `7`, o `5,20,60,1000`, a cinco y, cada segundo de media, 60 ms a veinte. */
export const marchas = (texto) => { const [veces, lento, tramo, cada] = texto.split(',').map(Number); return { veces, lento, tramo, cada }; };

/** Mete un hilo con el compañero, en su núcleo: también uno que nace después de `frenar()`. */
export function meter(grupo, tid, nucleo = 5) {
  execFileSync('taskset', ['-cp', String(nucleo), String(tid)], { stdio: 'ignore' });
  writeFileSync(`${grupo}/audio/cgroup.threads`, String(tid));
}

/** Frena estos hilos en el núcleo `nucleo`. Devuelve cómo quitarlo. */
export function frenar(grupo, tids, { veces = 4, lento = 0, tramo = 0, cada = 0, nucleo = 5, hueco = 60 } = {}) {
  for (const n of ['audio', 'freno']) {
    mkdirSync(`${grupo}/${n}`, { recursive: true });
    writeFileSync(`${grupo}/${n}/cgroup.type`, 'threaded');
  }
  writeFileSync(`${grupo}/cgroup.subtree_control`, '+cpu');
  writeFileSync(`${grupo}/audio/cpu.weight`, '1');
  writeFileSync(`${grupo}/freno/cpu.weight`, '10000');
  const c = spawn('taskset', ['-c', nucleo, process.execPath, '-e', COMPAÑERO, hueco, veces, lento, tramo, cada].map(String), { stdio: 'ignore' });
  writeFileSync(`${grupo}/freno/cgroup.procs`, String(c.pid));
  for (const t of tids) meter(grupo, t, nucleo);
  const quitar = () => { c.kill('SIGKILL'); process.off('exit', quitar); };
  process.on('exit', quitar);
  return quitar;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const grupo = dentroDeUnGrupo();
  const [veces = 4, lento = 0, tramo = 0, cada = 0] = process.argv.slice(2).map(Number);
  // Un hilo que apunta cada parón que nota, y cuánto ha trabajado
  const t = spawn(process.execPath, ['-e', `const h = () => Number(process.hrtime.bigint()) / 1e3; let a = h(), z = a + 5e6, n = 0, max = 0, p = [];
    setTimeout(() => { a = h(); z = a + 5e6; let u = a; while (u < z) { const b = h(); if (b - u > 20) { n++; p.push(b - u); } u = b; } p.sort((x, y) => x - y);
    console.log('parones por segundo ' + Math.round(n / 5) + ' · de ' + Math.round(p[p.length >> 1]) + ' µs (99 %: ' + Math.round(p[Math.floor(p.length * .99)]) + ', máx ' + Math.round(p.at(-1)) + ')'); }, 700)`], { stdio: 'inherit' });
  const quitar = frenar(grupo, [t.pid], { veces, lento, tramo, cada });
  const gastado = () => Number(readFileSync(`/proc/${t.pid}/schedstat`, 'utf8').split(' ')[0]);
  await new Promise(r => setTimeout(r, 1500));
  const g0 = gastado(), t0 = process.hrtime.bigint();
  await new Promise(r => setTimeout(r, 3000));
  console.log(`pedido ${veces}${lento ? ` y ${lento} a ratos` : ''}; sale ${(Number(process.hrtime.bigint() - t0) / (gastado() - g0)).toFixed(2)} veces más despacio`);
  await new Promise(r => t.on('exit', r));
  quitar(); process.exit(0);
}
