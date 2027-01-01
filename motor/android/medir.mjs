#!/usr/bin/env node
// La medida de la prueba de Android entera, de una orden (LEEME.md): el motor en C++ con una, dos y tres copias de `organo`, y la web a 100 ms, alternos;
// cada uno, quieto y moviendo la vista. Lo hecho queda apuntado: la misma orden sigue por donde iba. Al acabar, o si algo falla, desinstala el APK y deja Claude delante.
//   node motor/android/medir.mjs <serie de adb> <carpeta de apk.sh> <salida.jsonl>
//   node motor/android/medir.mjs --tabla <salida.jsonl>
//   MINUTOS=5 de cada parte     TURNOS=fichero,motor1,web,motor3,motor2,web     ADB=<ruta>
//   PAGINA=http://127.0.0.1:<puerto> el ensayo: la página de la prueba en un Chromium de aquí con ese depurador, para probar los gestos sin aparato
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { moverLaVista } from '../../design/coste/vista.mjs';
import { ALLI, APP, aparato, espera } from './aparato.mjs';

const { ADB, MINUTOS = '5', TURNOS = 'fichero,motor1,web,motor3,motor2,web', PAGINA } = process.env;
const raiz = fileURLToPath(new URL('../../', import.meta.url)), S = 60 * MINUTOS;
const leido = (f) => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];

function tabla(l) {
  const fila = (...c) => console.log(`| ${c.join(' | ')} |`);
  fila('Turno', 'parte', 'huecos', 'de la orden a la salida, ms (mediana, peor)', 'latencia de la salida, ms (mediana, peor)', 'bloque, µs (mediana, peor)', 'panel, px'); fila(...Array(7).fill('---'));
  for (const r of l) {
    if (r.turno === 'fichero') console.log(`a fichero: ${r.igual ? 'idéntico' : `NO coincide: ${r.difieren} muestras, la peor ${r.peor}`}`);
    for (const [q, x] of Object.entries(r.partes ?? {})) fila(r.turno, q, x.huecos, x.ordenMs?.slice(0, 2).join(', ') ?? '—', x.latenciaMs?.join(', ') ?? `${x.salida}, ${x.salidaMax}`, x.bloqueUs?.slice(0, 2).join(', ') ?? '—', x.anchos?.join('–') ?? '—');
  }
}
if (process.argv[2] === '--tabla') { tabla(leido(process.argv[3])); process.exit(0); }

const [SERIE, CARPETA, SALIDA] = process.argv.slice(2);
if (!SALIDA) { console.error('faltan la serie, la carpeta o la salida'); process.exit(2); }
const { adb, alli, pagina, lista, cuentas, manda, empezar, acabar, latir } = aparato(SERIE, { ADB, PAGINA });

/** De los tramos de 10 s: los huecos de la parte, la mediana de las medianas y el peor */
function junta(tramos, huecosAntes) {
  const z = tramos.at(-1), med = (v) => v.filter(x => x >= 0).sort((a, b) => a - b)[v.length >> 1] ?? -1, de = (k) => [med(tramos.map(t => t[k][0])), Math.max(...tramos.map(t => t[k][1]))];
  return { tramos: tramos.length, huecos: z.huecos - huecosAntes, bloqueUs: de('bloqueUs'), latenciaMs: de('latenciaMs'), ordenMs: de('ordenMs'), tardeBloques: de('tardeBloques'),
    ...Object.fromEntries(['fs', 'rafaga', 'bufer', 'exclusivo', 'bajaLatencia', 'desconectada', 'perdidas', 'pide'].map(k => [k, z[k]])) };
}

async function elMotor(veces) {
  if (!PAGINA) { alli(`am force-stop ${APP}; logcat -c; am start -n ${APP}/com.synthigme.prueba.MainActivity`); await espera(8000); }
  const p = await pagina(); let zoom;
  try {
    await lista(p);
    if (PAGINA) return { zoom: await moverLaVista(p, S) };
    manda(veces); await espera(3000);
    if (!cuentas().some(c => c.que === 'empieza')) throw new Error(`el motor no empieza: ${JSON.stringify(cuentas())}`);
    await espera(1000 * S);
    const antes = cuentas().filter(c => c.que === 'tramo'); if (!antes.length) throw new Error('el motor no cuenta nada');
    zoom = await moverLaVista(p, S);
    if (await p.evaluar(() => document.hidden)) throw new Error('han tapado la página: no vale');
    const todas = cuentas().filter(c => c.que === 'tramo'); manda(0); await espera(1000);
    const despues = todas.slice(antes.length); if (!despues.length) throw new Error('el motor ha dejado de contar');
    if (todas.length * 10 < 2 * S - 25) throw new Error(`faltan tramos en el registro: ${todas.length}`);
    const { cuando, ...vista } = zoom;
    return { quieto: junta(antes, 0), zoom: { ...junta(despues, antes.at(-1).huecos), ...vista } };
  } finally { p.cerrar(); }
}

function laWeb(n) {
  const f = `${SALIDA}.web${n}`; rmSync(f, { force: true });
  const r = spawnSync('node', [`${raiz}design/coste/android.mjs`, SERIE, f, '100', '1'], { stdio: 'inherit', timeout: 1000 * (2 * S + 400), env: { ...process.env, ...(ADB && { ADB }), SONIDOS: 'organo', NOTAS: '1', PUESTO: `${S}`, ZOOM: `${S}`, DEDO: '0', CALLA: 'pagina' } });
  const o = leido(f).at(-1)?.sonidos?.organo; if (!o) throw new Error(`la web no ha medido (${r.status})`);
  return { abrir: o.abrir, quieto: o.puesto, zoom: o.zoom };
}

function aFichero() {
  const organo = `${CARPETA}/organo.txt`, f32 = `${CARPETA}/aparato.f32`, aqui = `${CARPETA}/pc.f32`;
  writeFileSync(organo, gunzipSync(readFileSync(`${raiz}motor/apunta/grabaciones/organo.txt.gz`)));
  const abi = alli('getprop ro.product.cpu.abi'); alli(`mkdir -p ${ALLI}`);
  adb('push', `${CARPETA}/${abi}/lector`, organo, `${ALLI}/`); alli(`cd ${ALLI} && chmod +x lector && ./lector organo.txt sale.f32`); adb('pull', `${ALLI}/sale.f32`, f32); alli(`rm -rf ${ALLI}`);
  if (!existsSync(aqui)) throw new Error(`falta ${aqui}: lo que sale del lector en el ordenador`);
  const [a, b] = [f32, aqui].map(f => { const x = readFileSync(f); return new Float32Array(x.buffer, x.byteOffset, x.length >> 2); }), huella = createHash('sha256').update(readFileSync(f32)).digest('hex');
  let difieren = Math.abs(a.length - b.length), peor = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) { difieren++; peor = Math.max(peor, Math.abs(a[i] - b[i])); }
  rmSync(f32); return { abi, igual: !difieren, muestras: b.length, difieren, peor, huella };
}

let mal = 0;
try {
  if (PAGINA) { console.log(JSON.stringify(await elMotor(1))); await acabar(0); }
  empezar();
  adb('install', '-r', `${CARPETA}/synthigme-motor.apk`);
  const vistos = {}, hechos = leido(SALIDA);
  for (const turno of TURNOS.split(',')) {
    const n = vistos[turno] = (vistos[turno] ?? 0) + 1;
    if (hechos.some(r => r.turno === turno && r.n === n)) continue;
    console.log(`${new Date().toLocaleTimeString('es', { timeZone: 'Europe/Madrid' })} ${turno}`);
    let r;
    if (turno === 'fichero') r = aFichero();
    else {
      // La web es síncrona y para el latido: mientras, el que vigila es el suyo
      const hijo = turno === 'web' && spawn('sh', ['-c', latir()], { stdio: 'ignore' });
      if (hijo) alli(`am force-stop ${APP}`);
      try { r = { partes: turno === 'web' ? laWeb(n) : await elMotor(+turno.slice(-1)) }; } finally { if (hijo) hijo.kill(); }
    }
    const linea = { turno, n, cuando: new Date().toISOString(), minutos: +MINUTOS, ...r }; appendFileSync(SALIDA, `${JSON.stringify(linea)}\n`); tabla([linea]);
  }
} catch (e) { console.error(`SE PARA: ${e.stderr?.toString().trim().split('\n').at(-1) || e.message}. Lo medido está en ${SALIDA}; la misma orden sigue por donde iba.`); mal = 1; }
await acabar(mal);
