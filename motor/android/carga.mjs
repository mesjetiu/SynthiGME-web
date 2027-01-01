#!/usr/bin/env node
// La prueba de carga (LEEME.md): cuánto aguanta un aparato el motor en C++. Un trozo de una grabación tocado en directo, entera, y con osciladores y
// filtros de más hasta que corta. Lo hecho queda apuntado: la misma orden sigue por donde iba. Al acabar, o si algo falla, desinstala el APK y deja Claude delante.
//   node motor/android/carga.mjs <serie de adb> <carpeta de apk.sh> <salida.jsonl>
//   node motor/android/carga.mjs --tabla <salida.jsonl>
//   GRABACION=<fichero.txt> DESDE=<bloque> QUIETA=<bloque>    de serie, `viento` desde el principio, quieta en el 1500. De DESDE a QUIETA es el trozo; en QUIETA se queda sonando
//   TURNOS=…   separados por comas: `fichero`, o `<qué>-<ráfagas>`, y detrás, si se quiere, `-vista` (moviéndola) `-pista60` (la del reloj, LEEME.md) y `-grandes` (el sonido, solo en los núcleos rápidos). Qué:
//              trozo, el trozo y quieta, SEGUNDOS (60); entera, de principio a fin; carga, quieta y sumando de uno en uno; vacio, sumando sobre nada
//   PASO=1 cuántos se suman cada vez (sobre nada, el doble)     ESCALON=20 segundos de cada uno     ADB=<ruta>     DEJAR=1 al acabar no desinstala
//   CIEGA=1   el ensayo con el aparato bloqueado: todo menos la página. Dice si arranca y no se cae; sus cifras no valen
import { execFile } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { moverLaVista } from '../../design/coste/vista.mjs';
import { ALLI, APP, aparato, espera, margen } from './aparato.mjs';

const { ADB, GRABACION, DESDE = '0', QUIETA = '1500', TURNOS = 'fichero,trozo-2,trozo-2-vista,trozo-4-vista,carga-4-vista,vacio-4-vista', SEGUNDOS = '60', PASO = '1', ESCALON = '20', DEJAR, CIEGA } = process.env;
const N = 128, leido = (f) => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
const redondo = (x) => Math.round(x);

function tabla(l) {
  const fila = (...c) => console.log(`| ${c.join(' | ')} |`);
  for (const r of l.filter(r => r.fichero)) { const f = r.fichero; console.log(`a fichero, µs por bloque: mediana ${f.mediana}, p99 ${f.p99}, peor ${f.peor} (caben ${f.caben}); ${f.noCaben} de ${f.bloques} no caben\npor piezas: ${Object.entries(f.piezas.us).map(([k, [us, n]]) => `${k} ×${redondo(n)} ${redondo(us)}`).join(', ')}`); }
  fila('Turno', 'huecos', 'bloque, µs (mediana, p99, peor)', 'no caben', 'de la orden a la salida, ms (mediana, peor)', 'reloj, MHz', '°C'); fila(...Array(7).fill('---'));
  for (const { turno, r } of l.filter(r => r.r)) {
    const a = r.aparato ?? {};
    fila(turno, r.huecos, [r.bloqueUs[0], r.p99Us, r.bloqueUs[1]].join(', '), `${r.noCaben} de ${r.bloqueUs[2]}`, turno.startsWith('vacio') ? '' : r.ordenMs.slice(0, 2).join(', '), (a.mhz ?? []).join(' y '), (a.grados ?? []).join('–'));
    if (r.donde?.length) console.log(`  dónde: ${r.donde.slice(0, 40).map(h => `${h.bloque}${h.cuantos > 1 ? `×${h.cuantos}` : ''}`).join(' ')}${r.donde.length > 40 ? ` y ${r.donde.length - 40} más` : ''}`);
    if (r.escalones) { for (const e of r.escalones) fila(`+${e.carga}`, e.huecos, [e.bloqueUs, e.p99Us, e.peor].join(', '), e.noCaben, '', '', ''); const m = margen(r.escalones); console.log(`  aguanta ${m.aguanta ?? 'ni la base'}${m.mas === null ? '' : ` (${m.mas} % más de cálculo)`}; corta con ${m.corta ?? 'más'}`); }
  }
}
if (process.argv[2] === '--tabla') { tabla(leido(process.argv[3])); process.exit(0); }

const [SERIE, CARPETA, SALIDA] = process.argv.slice(2);
if (!SALIDA) { console.error('faltan la serie, la carpeta o la salida'); process.exit(2); }
const { adb, alli, pagina, lista, hora, cuentas, manda, empezar, acabar } = aparato(SERIE, { ADB });
const texto = GRABACION ? readFileSync(GRABACION, 'utf8') : gunzipSync(readFileSync(fileURLToPath(new URL('../apunta/grabaciones/viento.txt.gz', import.meta.url)))).toString();
const [, , fs, bloques] = texto.slice(0, texto.indexOf('\n')).split(' ').map(Number), caben = redondo(1e6 * N / fs);

/** Cada 5 s, el reloj de cada grupo de núcleos y la temperatura de la batería */
function mirarElAparato(p) {
  const mhz = [], grados = []; let tapada; const tapan = new Promise((_, mal) => { tapada = mal; }); tapan.catch(() => {});
  const ya = () => { if (!CIEGA) p.evaluar(() => document.hidden).then(si => si && tapada(Object.assign(new Error('han tapado la página, o han cogido el aparato: este turno no vale'), { loUsan: true })), () => {}); aparatoYa(); };
  const aparatoYa = () => execFile(ADB ?? 'adb', ['-s', SERIE, 'shell', 'cat /sys/devices/system/cpu/cpufreq/policy*/scaling_cur_freq; dumpsys battery | grep temperature'], { timeout: 4000 }, (e, s) => {
    const n = String(s).match(/\d+/g)?.map(Number); if (e || !n || n.length < 2) return;
    grados.push(n.pop() / 10); n.forEach((x, i) => (mhz[i] ??= []).push(x / 1000));
  });
  ya(); const reloj = setInterval(ya, 5000);
  return { tapan, dejar: () => clearInterval(reloj), cuentas: () => ({ mhz: mhz.map(v => redondo(v.sort((a, b) => a - b)[v.length >> 1])), mhzMenos: mhz.map(v => redondo(v[0])), grados: [grados[0], grados.at(-1)] }) };
}

/** El lector del motor, solo, en un núcleo de los grandes: lo que tarda cada bloque y lo que gasta cada pieza */
function aFichero() {
  const aqui = `${CARPETA}/carga.txt`, f64 = `${CARPETA}/carga.f64`, hasta = Math.min(+QUIETA, bloques); writeFileSync(aqui, texto.replace(/^(motor \S+ \S+) \d+/, `$1 ${hasta}`));
  const abi = alli('getprop ro.product.cpu.abi'), ultimo = +alli('ls -d /sys/devices/system/cpu/cpu[0-9]* | wc -l') - 1, mascara = (2 ** ultimo).toString(16);
  alli(`mkdir -p ${ALLI}`); adb('push', `${CARPETA}/${abi}/lector`, `${CARPETA}/${abi}/piezas`, aqui, `${ALLI}/`);
  const en = `cd ${ALLI} && chmod +x lector piezas && taskset ${mascara}`;
  const piezas = JSON.parse(alli(`${en} ./piezas carga.txt ${DESDE} ${hasta}`));
  alli(`${en} ./lector carga.txt perfil 1 carga.f64 2>/dev/null >/dev/null`); adb('pull', `${ALLI}/carga.f64`, f64);
  const x = readFileSync(f64), todos = new Float64Array(x.buffer.slice(x.byteOffset, x.byteOffset + x.length)), v = [...todos.slice(+DESDE, hasta)].sort((a, b) => a - b), por = (p) => redondo(v[Math.min(v.length - 1, Math.floor(v.length * p))]);
  return { abi, nucleo: ultimo, bloques: v.length, caben, mediana: por(0.5), p99: por(0.99), peor: por(1), noCaben: v.filter(t => t > caben).length, piezas };
}

/** Con cualquier cosa encima, también un diálogo, Android le da menos procesador: no vale */
const delante = () => { const d = /mCurrentFocus=.*/.exec(alli('dumpsys window'))?.[0] ?? ''; if (!d.includes(`${APP}/`)) throw new Error(`la prueba no está delante: ${d}`); };
const abierta = async () => {
  const p = alli(`pidof ${APP} || true`) ? await pagina() : (alli(`am start -n ${APP}/com.synthigme.prueba.MainActivity`), await espera(8000), await pagina());
  if (!CIEGA) { await lista(p); delante(); }
  return p;
};

/** Un turno en directo */
async function directo(turno) {
  const [que, rafagas, ...mas] = turno.split('-'), vista = mas.includes('vista'), pista = +(mas.find(m => m.startsWith('pista'))?.slice(5) ?? 0);
  const vacio = que === 'vacio', sube = vacio || que === 'carga', entera = que === 'entera', paso = PASO * (vacio ? 2 : 1);
  const desde = vacio || entera ? 0 : sube ? +QUIETA : +DESDE;
  const p = await abierta(); let mirado;
  try {
    writeFileSync(`${CARPETA}/suena.gz`, gzipSync(vacio ? 'motor 1 48000 100000000\n@ 0\nn 1 GainNode\n@ 1\n' : texto));
    adb('push', `${CARPETA}/suena.gz`, `${ALLI}-suena`); alli(`run-as ${APP} sh -c 'mkdir -p files; cat > files/suena' < ${ALLI}-suena; rm ${ALLI}-suena`);
    const t0 = hora(), desdeQue = (q) => cuentas(t0).filter(c => c.que === q);
    alli(`am broadcast -n ${APP}/com.synthigme.prueba.MotorOrden --es graba suena --ei veces 1 --ei desde ${desde} ${entera ? '--ei una 1' : `--ei quieta ${vacio ? 1 : QUIETA}`} --ei rafagas ${rafagas} --ei pista ${pista} --ei grandes ${mas.includes('grandes') ? 1 : 0}`);
    for (const fin = Date.now() + 400000; !desdeQue('suena').length;) { const mal = cuentas(t0).find(c => c.error); if (mal || Date.now() > fin) throw new Error(`el motor no suena: ${mal?.error ?? 'no acaba de calcular lo de antes'}`); await espera(1000); }
    mirado = mirarElAparato(p); const dura = entera ? (bloques - desde) * N / fs : +SEGUNDOS; let gestos;
    const mover = (s) => Promise.race([mirado.tapan, vista && !CIEGA ? moverLaVista(p, s).then(({ gestos: g, anchos }) => { gestos = { gestos: g, anchos }; }) : espera(1000 * s)]);
    let escalones;
    if (sube) {
      escalones = []; let malos = 0;
      for (let k = 0; malos < 2 && k < 200; k += paso) {
        if (k) alli(`am broadcast -n ${APP}/com.synthigme.prueba.MotorOrden --ez sigue true --ei carga ${k}`);
        await mover(+ESCALON);
        const c = cuentas(t0), z = c.filter(x => x.que === 'tramo' && x.carga === k).at(-1), huecos = c.filter(x => x.que === 'hueco' && x.carga === k).reduce((s, x) => s + x.cuantos, 0);
        if (!z) throw new Error(`con ${k} de más, el motor no cuenta nada`);
        escalones.push({ carga: k, huecos, bloqueUs: z.bloqueUs[0], p99Us: z.p99Us, peor: z.bloqueUs[1], noCaben: z.noCaben }); if (huecos) malos++;
        console.log(`  +${k}: ${huecos} huecos, ${z.bloqueUs[0]} µs`);
      }
    } else await mover(dura);
    if (!CIEGA) delante();
    const aparato = mirado.cuentas(); manda(0); await espera(1000);
    const c = cuentas(t0), fin = c.find(x => x.que === 'fin'), mal = c.find(x => x.error); if (!fin || mal) throw new Error(`el motor: ${mal?.error ?? 'no ha dicho el final'}`);
    return { ...fin, huecos: fin.huecos - c.find(x => x.que === 'suena').huecos, donde: c.filter(x => x.que === 'hueco'), tramos: c.filter(x => x.que === 'tramo').map(x => [x.bloque, x.bloqueUs[0], x.p99Us, x.huecos]), pista: c.find(x => 'pista' in x), grandes: c.find(x => 'grandes' in x), ...gestos, escalones, aparato };
  } finally { mirado?.dejar(); p.cerrar(); }
}

let mal = 0, loUsan = false;
try {
  const hechos = leido(SALIDA), turnos = TURNOS.split(',').filter(t => !hechos.some(h => h.turno === t));
  if (turnos.some(t => t !== 'fichero')) { empezar(!!CIEGA); if (!alli(`pm list packages ${APP}`)) adb('install', '-r', `${CARPETA}/synthigme-motor.apk`); }
  for (const turno of turnos) {
    console.log(`${new Date().toLocaleTimeString('es', { timeZone: 'Europe/Madrid' })} ${turno}`);
    const linea = { turno, cuando: new Date().toISOString(), ...(turno === 'fichero' ? { fichero: aFichero() } : { r: await directo(turno) }) };
    appendFileSync(SALIDA, `${JSON.stringify(linea)}\n`); tabla([linea]);
  }
} catch (e) { console.error(`SE PARA: ${e.stderr?.toString().trim().split('\n').at(-1) || e.message}. Lo medido está en ${SALIDA}; la misma orden sigue por donde iba.`); mal = 1; loUsan = !!e.loUsan; }
if (DEJAR || TURNOS === 'fichero') { if (TURNOS === 'fichero') alli(`rm -rf ${ALLI}`); process.exit(mal); } else await acabar(mal, loUsan);
