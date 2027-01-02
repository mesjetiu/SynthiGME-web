// Para saber de quién es cada cosa que falla al grabar: lo que ha dado el motor, vuelta a vuelta (testigo.cpp), y lo que llega de la tarjeta a otro programa de JACK y a dos
// pw-record a la vez. Todo se dice en vueltas de lo que ha dado el motor: cuáles llegan, cuáles faltan y cuáles no son suyas.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { loadavg } from 'node:os';
import path from 'node:path';

const P = 18, N = 256, VUELTAS = 8192, SLOT = 64 + P * N * 4;
const dormir = (ms) => new Promise(r => setTimeout(r, ms)), corre = (...a) => execFileSync(a[0], a.slice(1), { encoding: 'utf8' });
export const puertos = (q) => corre('pw-link', q).split('\n').map(x => x.trim()).filter(Boolean);

/** Compila y deja la capa delante de la biblioteca de JACK que haya en LD_LIBRARY_PATH. Antes de abrir nada */
export function testigo(carpeta, raiz) {
  const en = (f) => path.join(carpeta, 'testigo', f), suya = process.env.LD_LIBRARY_PATH.split(':').map(d => path.join(d, 'libjack.so.0')).find(f => fs.existsSync(f)), sitio = path.join('/dev/shm', `testigo-${process.pid}`);
  fs.mkdirSync(en(''), { recursive: true }); const b = fs.readFileSync(suya, 'latin1').replaceAll('libjack.so.0', 'libjack.so.9'); fs.writeFileSync(en('libjack.so.9'), b, 'latin1');
  corre('g++', '-std=c++17', '-O2', '-DCAPA', '-shared', '-fPIC', path.join(raiz, 'motor/testigo.cpp'), '-o', en('libjack.so.0'), '-Wl,--no-as-needed,--allow-shlib-undefined', en('libjack.so.9')); corre('g++', '-std=c++17', '-O2', path.join(raiz, 'motor/testigo.cpp'), '-o', en('otro'));
  process.env.LD_LIBRARY_PATH = `${en('')}:${process.env.LD_LIBRARY_PATH}`; process.env.TESTIGO = sitio;
  const limpia = (menos = []) => { for (const f of fs.readdirSync('/dev/shm')) if (f.startsWith(path.basename(sitio)) && !menos.some(p => f.endsWith(`.${p}`))) fs.rmSync(path.join('/dev/shm', f)); };

  /** Lo apuntado por ese programa desde la vuelta `desde`; sin ella, solo cuántas van */
  const lee = (pid, desde) => {
    const d = fs.openSync(`${sitio}.${pid}`), c = Buffer.alloc(8); let van = 0; for (let k = 0; k < VUELTAS; k++) { fs.readSync(d, c, 0, 8, k * SLOT); van = Math.max(van, Number(c.readBigInt64LE())); }
    if (desde === undefined) { fs.closeSync(d); return van; }
    if (van - desde >= VUELTAS) throw new Error('el testigo ya ha dado la vuelta'); const r = [];
    for (let k = desde; k < van; k++) { const b = Buffer.alloc(SLOT); fs.readSync(d, b, 0, SLOT, (k % VUELTAS) * SLOT); const e = (i) => Number(b.readBigInt64LE(i * 8)); if (e(0) !== k + 1) throw new Error(`falta la vuelta ${k}`); const f = new Float32Array(b.buffer, b.byteOffset + 64, P * N); r.push({ sitio: e(1), n: e(2), hora: e(3), empieza: e(4), acaba: e(5), cpu: e(6), x: Array.from({ length: P }, (_, p) => f.subarray(p * N, p * N + N)) }); }
    fs.closeSync(d); return r;
  };
  const otro = (que) => { const p = spawn(en('otro'), [que], { stdio: ['pipe', 'inherit', 'inherit'] }); const fin = new Promise(r => p.on('close', (c, s) => { if (c || s) console.log(`«${que}» ha acabado mal: ${c ?? s}`); r(); })); p.stdin.on('error', () => {}); return { pid: p.pid, cierra: () => { p.stdin.end(); return fin; } }; };

  /** Escucha la tarjeta de tres maneras a la vez. `da`: el pid de quien da; `primera`: cuál de sus puertos es el primero de la tarjeta */
  async function escucha(tarjeta, da, primera) {
    const antes0 = puertos('-i'), oye = otro('oye'), fich = [1, 2].map(k => `${sitio}-r${k}.wav`), rs = []; let suyos = [];
    const llegan = async (antes) => { for (let i = 0; i < 300; i++) { suyos = puertos('-i').filter(x => !antes.includes(x)); if (suyos.length === 16) return suyos; await dormir(10); } throw new Error(`para oír hay ${suyos.length} puertos`); };
    const todos = [await llegan(antes0)];
    for (const [k, f] of fich.entries()) { const a = puertos('-i'); rs.push(spawn('pw-record', ['--target', '0', '-P', `{ node.name=pw-graba${k} }`, '--channels', '16', '--format', 'f32', '--rate', '48000', f], { stdio: 'inherit' })); todos.push(await llegan(a)); }
    const dan = puertos('-o').filter(x => x.startsWith(`${tarjeta}:`)); for (const t of todos) dan.forEach((x, k) => corre('pw-link', x, t[k]));
    await dormir(700); const desde = lee(da), desdeOye = lee(oye.pid), carga0 = loadavg()[0];
    return async () => {
      const E = lee(da, desde), J = lee(oye.pid, desdeOye), carga = Math.max(carga0, loadavg()[0]); await Promise.all(rs.map(p => new Promise(r => { p.on('close', r); p.kill('SIGINT'); }))); await oye.cierra(); fs.rmSync(`${sitio}.${oye.pid}`);
      // Cada bloque, por lo que lleva en los dos tonos que no se repiten: cuál es de los que ha dado el motor
      const clave = (x, k) => `${x(11, k)},${x(3, k)}`, cual = new Map(E.map((e, i) => [clave((p, k) => e.x[primera + p][k], 7) + clave((p, k) => e.x[primera + p][k], 200), i]));
      const jota = J.map(v => cual.get(clave((p, k) => v.x[p][k], 7) + clave((p, k) => v.x[p][k], 200)) ?? -1);
      const erre = fich.map(f => { const b = fs.readFileSync(f); fs.rmSync(f); const i0 = b.indexOf('data') + 8, n = Math.floor((b.length - i0) / 64 / N), y = (q) => (p, k) => b.readFloatLE(i0 + ((q * N + k) * 16 + p) * 4); return Array.from({ length: n }, (_, q) => cual.get(clave(y(q), 7) + clave(y(q), 200)) ?? -1); });
      return { E, carga, J, jota, erre };
    };
  }
  /** De una lista de vueltas: de la primera a la última conocidas, qué falta, qué se repite y qué no es de nadie */
  function mira(l, hasta = Infinity) {
    const a = l.findIndex(x => x >= 0); let b = l.length; while (b && !(l[b - 1] >= 0)) b--; const faltan = [], ajenas = [], repes = []; let va = l[a] - 1;
    for (let i = a; i < b; i++) { if (l[i] < 0) { ajenas.push(va + 1); continue; } if (l[i] <= va) { repes.push(l[i]); continue; } for (let k = va + 1; k < l[i]; k++) faltan.push(k); va = l[i]; }
    return { de: l[a], a: va, faltan: faltan.filter(x => x < hasta), ajenas, repes };
  }
  return { lee, otro, escucha, mira, limpia };
}

const VUELTA = 4800, corto = (l) => (l.length > 8 ? `${l.length} (${l.slice(0, 6)}…)` : l.length ? `${l.length} (${l})` : '0');
/** Lo que se aparta cada muestra de una vuelta de los tonos antes, en lo que ha dado el motor puesto en fila: si chasquea aquí, es del motor */
export function aparta(E, primera) {
  const x = [0, 1, 2, 4, 5, 6, 7, 8, 9, 10].map(k => { const f = new Float32Array(E.length * N); E.forEach((e, i) => f.set(e.x[primera + k], i * N)); return f; }); let va = 0, donde = -1;
  for (const f of x) for (let i = VUELTA; i < f.length; i++) { const d = Math.abs(f[i] - f[i - VUELTA]); if (d > va) { va = d; donde = i / N | 0; } }
  return { va, donde };
}
/** En una línea: el motor, el reloj de la tarjeta y los tres que oyen */
export function resumen(t, { E, carga, J, jota, erre }, primera) {
  const saltan = [], tarde = []; let peor = 0, cpu = 0; E.forEach((e, i) => { if (i && e.sitio !== E[i - 1].sitio + E[i - 1].n) saltan.push(`${i}:${(e.sitio - E[i - 1].sitio) / N - 1}`); const d = (e.acaba - e.hora) / 1e6; if (d > N / 48) tarde.push(i); peor = Math.max(peor, d); cpu = Math.max(cpu, e.cpu / 1e6); });
  const [j, a, b] = [jota, ...erre].map(l => t.mira(l)), m = aparta(E, primera), di = (x) => `faltan ${corto(x.faltan)}, ajenas ${corto(x.ajenas)}, repetidas ${corto(x.repes)}`;
  const solo = (x, y) => x.faltan.filter(k => k >= y.de && k <= y.a && !y.faltan.includes(k)).length;
  return { saltan, tarde, m, j, a, b, dice: `carga ${carga.toFixed(1)}; da ${E.length} vueltas, se aparta ${m.va.toExponential(1)}; el reloj salta ${corto(saltan)}; acaban tarde ${corto(tarde)}, la peor ${peor.toFixed(1)} ms (de cálculo, ${cpu.toFixed(1)})\n    JACK: ${di(j)}\n    pw-record 1: ${di(a)}\n    pw-record 2: ${di(b)}\n    faltan solo en la 1, ${solo(a, b)}; solo en la 2, ${solo(b, a)}; en las dos, ${a.faltan.filter(k => b.faltan.includes(k)).length}; y en JACK y en alguna, ${j.faltan.filter(k => a.faltan.includes(k) || b.faltan.includes(k)).length}` };
}
