#!/usr/bin/env node
// Los huecos del sonido con cada colchón en un Android de verdad, en su Chrome y con la web publicada. Cómo se usa: LEEME.md, «En una tableta o un móvil».
//   node design/coste/android.mjs <serie de adb> <salida.jsonl> [colchones=100,70,55,44,minimo] [vueltas=1]
//        Cada colchón, en cuanto sale, se apunta en la salida; la misma orden otra vez sigue por donde iba.
//   node design/coste/android.mjs <serie> --mirar       solo qué aparato es y si se puede medir: no abre ni cambia nada
//   node design/coste/android.mjs <serie> --devolver    tras un corte: el volumen, las pestañas de la medida y la aplicación de Claude delante
//   node design/coste/android.mjs <serie> --tabla <salida.jsonl>
//   PRUEBA=1 además, al final, la prueba de Ajustes y lo que propone     SONIDOS=ritmo,secuencia,viento     PUESTO=8 DEDO=6 segundos con cada uno
//   ZOOM=40 segundos moviendo la vista con dos dedos     CALLA=pagina si el aparato no deja bajar el volumen     TRAZA=<principio de fichero> lo que hace cada núcleo (nucleos.py)
//   NOTAS=1 las teclas de la grabación `organo` del motor en C++, en bucle, mientras dura cada sonido
//   VOLUMEN=0 el de la multimedia mientras se mide                       WEB=<dirección>                    ADB=<ruta>
// No escribe en los datos de la web: la página ve un localStorage de mentira, su base de datos es otra (se borra) y no toca el service worker.
// Si se corta la conexión, el aparato se devuelve solo a los 90 s (un guardián en su /data/local/tmp) y la página se calla y se vacía antes, a los 60.
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { aparato, BAJITO, corto, LLAVE, LO_NUESTRO } from './aparato_android.mjs';
import { VIGIA } from './calor.mjs';
import { moverLaVista } from './vista.mjs';

const { ADB = `${homedir()}/.local/share/platform-tools/adb`, WEB = 'https://mesjetiu.github.io/SynthiGME-web/', ALLI = '/data/local/tmp',
  SONIDOS = 'ritmo,secuencia,viento', PUESTO = '8', DEDO = '6', VOLUMEN = '0', PRUEBA, ZOOM = '0', NOTAS, CALLA = 'aparato', HILOS, TRAZA } = process.env;
const [SERIE, SALIDA, cuales = '100,70,55,44,minimo', vueltas = '1'] = process.argv.slice(2);
if (!SERIE || !SALIDA) { console.error('Falta la serie de adb o la salida: las primeras líneas de este guion dicen cómo'); process.exit(2); }
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const { alli, volumen, comoEsta, alimento, bloqueado, cual: aparatoCual, guardar, pendiente, latir, conectar, abrirSynthi: abrir, limpiar, devolver, soltar } = aparato({ SERIE, WEB, ADB, ALLI, DELANTE: 'com.anthropic.claude' });
/** El Synthi abierto con ese colchón, apagado. */
const abrirSynthi = (cdp, colchon) => abrir(cdp, { ...LO_NUESTRO, 'synthigme-latency-mode': colchon === 'minimo' ? 'interactive' : String(colchon / 1000) }, `${CALLA === 'pagina' ? `(${BAJITO})();` : ''} ${VIGIA}`);

// ── La página ───────────────────────────────────────────────────────────────

/** Cuenta los huecos esos segundos; con `id`, abre antes ese sonido. */
const MIDE = async (segundos, id) => {
  const c = window._synthApp.engine.audioCtx, s = c.playbackStats, quieto = (ms) => new Promise(r => setTimeout(r, ms));
  const lee = () => ({ h: s.underrunEvents, p: 1000 * s.underrunDuration, r: c.currentTime, t: performance.now() });
  window.__tapada = document.hidden; window.__tecla = 0;
  const a = lee(), salidas = [], pasos = [], sep = () => performance.now() - 1000 * c.currentTime, volumen = window._synthApp.engine.masterGains?.[0]?.gain;
  // Al abrir, cada 10 ms: cuánto se ha separado el reloj del sonido del de la página, y a cuánto está el volumen general
  const mirando = id && setInterval(() => pasos.push([performance.now() - a.t, sep(), volumen?.value]), 10);
  if (id) document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } }));
  while (performance.now() - a.t < 1000 * segundos) { await quieto(500); salidas.push(1000 * c.outputLatency); }
  const z = lee(); salidas.sort((x, y) => x - y); clearInterval(mirando);
  // El suelo de la separación sube lo que se pierde: de cada cuarto de segundo, [ms, búferes de atraso sobre el principio, el volumen]
  const suelo = Object.values(Object.groupBy(pasos, ([t]) => Math.floor(t / 250))).map((v, i) => [250 * i, Math.min(...v.map(x => x[1])), +(v.at(-1)[2] ?? -1).toFixed(2)]);
  const atraso = suelo.map(([t, s, v]) => [t, +((s - suelo[0][1]) / (1000 * c.baseLatency)).toFixed(1), v]);
  return { huecos: z.h - a.h, perdido: Math.round(z.p - a.p), segundos: +((z.t - a.t) / 1000).toFixed(1), reloj: +(100 * 1000 * (z.r - a.r) / (z.t - a.t)).toFixed(1), base: +(1000 * c.baseLatency).toFixed(1),
    salida: +salidas[salidas.length >> 1].toFixed(1), salidaMax: +salidas.at(-1).toFixed(1), kHz: c.sampleRate / 1000, estado: c.state, tapada: window.__tapada, teclas: window.__tecla, ...(id && { atraso }) };
};
/** Acerca el teclado y dice dónde tocar, en píxeles de la página. */
const TECLAS = async () => {
  window.__synthAnimateToPanel('tecladoEnMueble');
  // Hasta que la vista se pare con el teclado delante
  const sitio = () => JSON.stringify(document.querySelector('#tecladoEnMueble .white-key')?.getBoundingClientRect());
  for (let i = 0, de; i < 12; i++) { de = sitio(); await new Promise(r => setTimeout(r, 600)); if (i > 1 && de === sitio()) break; }
  window.__oyeTeclas ??= (addEventListener('pointerdown', (e) => { if (e.defaultPrevented && e.target.closest?.('#keyboard-upper, #keyboard-lower')) window.__tecla++; }), true);
  const v = [...document.querySelectorAll('#tecladoEnMueble .white-key')].map(k => k.getBoundingClientRect()).map(r => [r.left + r.width / 2, r.top + 0.85 * r.height])
    .filter(([x, y]) => x > 0 && y > 0 && x < innerWidth && y < innerHeight && document.elementFromPoint(x, y)?.closest('#keyboard-upper, #keyboard-lower'));
  return Array.from({ length: Math.min(8, v.length) }, (_, i) => v[Math.floor((i * 0.381966 % 1) * v.length)]);
};
/** Dónde cae en la página un toque del sistema: se da uno, que la web no llega a ver. */
async function calibrar(p) {
  const [w, h] = /(\d+)x(\d+)/.exec(alli('wm size').split('\n').at(-1)).slice(1).map(Number), tumbado = await p.evaluar(() => innerWidth > innerHeight);
  const [ancho, alto] = tumbado === w > h ? [w, h] : [h, w], [x, y] = [Math.round(ancho / 2), Math.round(alto / 2)];
  await p.evaluar(() => {
    window.__toque = null;
    const v = ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click'];
    const oye = (e) => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); if (e.type === 'pointerdown') window.__toque = [e.clientX, e.clientY]; };
    v.forEach(t => window.addEventListener(t, oye, { capture: true, passive: false }));
    setTimeout(() => v.forEach(t => window.removeEventListener(t, oye, { capture: true })), 2500);
  });
  alli(`input tap ${x} ${y}`);
  await espera(3000);
  const [t, dpr] = await p.evaluar(() => [window.__toque, devicePixelRatio]);
  if (!t) throw new Error('los toques de adb no llegan a la página');
  return ([a, b]) => [Math.round(x + (a - t[0]) * dpr), Math.round(y + (b - t[1]) * dpr)];
}

/** Con TRAZA=<principio de fichero>, lo que hace cada hilo en cada núcleo (atrace, comprimido): lo lee nucleos.py. */
function planificador(nombre, segundos) {
  if (!TRAZA) return null;
  const f = openSync(`${TRAZA}-${nombre}.atrace`, 'w'), t = spawn(ADB, ['-s', SERIE, 'exec-out', `atrace -z -b 65536 -t ${segundos} sched freq`], { stdio: ['ignore', f, 'ignore'] });
  return new Promise(ok => t.on('exit', () => { closeSync(f); ok(); }));
}
/** Los hilos que más gastan, cada segundo, y en qué núcleo va cada uno (los últimos números, los grandes). */
function hilos(segundos) {
  const t = spawn(ADB, ['-s', SERIE, 'shell', `top -H -b -q -d 1 -n ${segundos} -m 16 -s 3 -o TID,PSR,%CPU,CMD`], { stdio: ['ignore', 'pipe', 'ignore'] });
  let texto = ''; t.stdout.on('data', (d) => { texto += d; });
  return new Promise(ok => t.on('exit', () => {
    const v = {};
    for (const l of texto.split('\n')) { const m = /^\s*(\d+)\s+(\d+)\s+([\d.]+)\s+(.+?)\s*$/.exec(l); if (m) { const q = v[`${m[4]} ${m[1]}`] ??= { cpu: 0, veces: 0, nucleos: {} }; q.cpu += +m[3]; q.veces++; q.nucleos[m[2]] = (q.nucleos[m[2]] ?? 0) + 1; } }
    ok(Object.entries(v).map(([hilo, q]) => ({ hilo, media: +(q.cpu / segundos).toFixed(1), nucleos: q.nucleos })).sort((a, b) => b.media - a.media).slice(0, 9));
  }));
}

/** Las teclas de `organo` en motor/apunta/grabar.mjs, cada 16 s: lo mismo que toca el motor en C++ en motor/android */
const TOCA = () => {
  const tecla = (note, velocity) => document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: 'keyboard-upper', type: velocity ? 'noteon' : 'noteoff', note, velocity } }));
  const vuelta = () => { for (const [t, n, dura] of [[1500, 48, 900], [2000, 60, 900], [3100, 72, 5200], [8900, 55, 1500], [11000, 52, 1200], [12600, 64, 800]]) { setTimeout(tecla, t, n, 100); setTimeout(tecla, t + dura, n, 0); } };
  clearInterval(window.__toca); vuelta(); window.__toca = setInterval(vuelta, 16000);
};

async function unColchon(cdp, colchon) {
  const p = await abrirSynthi(cdp, colchon);
  try {
    const llave = await p.evaluar(LLAVE, [], { gesto: true });
    if (!llave.cuenta) throw Object.assign(new Error('este Chrome no cuenta los huecos: hace falta el 148 o uno más nuevo'), { fin: true });
    if (CALLA === 'pagina' && !await p.evaluar(() => window.__bajito)) throw new Error('no se ha podido bajar el sonido en la página: no se mide');
    const r = { colchon, ...llave, sonidos: {} }; let aPantalla;
    for (const id of SONIDOS.split(',')) {
      let traza = planificador(`${colchon}-abrir`, 7); if (traza) await espera(1200);
      const s = r.sonidos[id] = { abrir: await p.evaluar(MIDE, [6, id]) }; await traza;
      if (NOTAS) await p.evaluar(TOCA);
      Object.assign(s, { puesto: await p.evaluar(MIDE, [+PUESTO], { tope: 1000 * PUESTO + 30000 }) });
      if (+ZOOM) {
        await p.evaluar(async () => { window.__synthAnimateToPanel('panel-5'); await new Promise(r => setTimeout(r, 2500)); });
        let h = HILOS && hilos(6); s.quieto = await p.evaluar(MIDE, [7]); s.quieto.hilos = await h;
        const midiendo = p.evaluar(MIDE, [+ZOOM], { tope: 1000 * ZOOM + 30000 }); h = HILOS && hilos(+ZOOM - 2);
        traza = planificador(`${colchon}-zoom`, Math.min(20, +ZOOM - 2)); const vista = await moverLaVista(p, +ZOOM); await traza; s.zoom = { ...await midiendo, ...vista, hilos: await h };
      }
      if (!+DEDO) continue;
      aPantalla ??= await calibrar(p);
      const donde = (await p.evaluar(TECLAS)).map(aPantalla);
      if (!donde.length) throw new Error('no se ven las teclas');
      const midiendo = p.evaluar(MIDE, [+DEDO], { tope: 1000 * DEDO + 30000 });
      // Un solo encargo para todos los toques: que la conexión no marque el compás
      const dedo = spawn(ADB, ['-s', SERIE, 'shell', `fin=$(( $(date +%s) + ${DEDO} )); while [ $(date +%s) -lt $fin ]; do ${donde.map(([x, y]) => `input swipe ${x} ${y} ${x} ${y} 120`).join('; ')}; done`], { stdio: 'ignore' });
      const acaba = new Promise(r => dedo.on('exit', r));
      s.dedo = await midiendo; await acaba;
      await p.evaluar(async () => { window.__synthAnimateToPanel(null); await new Promise(r => setTimeout(r, 1500)); });
    }
    const partes = Object.values(r.sonidos).flatMap(Object.values);
    if (partes.some(x => x.tapada)) throw new Error('han tapado la página a mitad: no vale');
    if (partes.some(x => x.estado !== 'running' || x.reloj < 90)) r.ojo = 'el sonido se ha parado o su reloj va atrás: cero huecos no quiere decir nada';
    if (partes.some(x => x.teclas === 0) && +DEDO && Object.values(r.sonidos).some(s => !s.dedo.teclas)) r.ojo = `${r.ojo ? `${r.ojo}; ` : ''}el dedo no ha tocado ninguna tecla`;
    return { ...r, datos: await limpiar(cdp, p) };
  } finally { await p.cerrar().catch(() => {}); }
}
async function laPrueba(cdp) {
  const p = await abrirSynthi(cdp, 100);
  try {
    await p.evaluar(() => { document.dispatchEvent(new CustomEvent('synth:toggleSettings', { detail: { tabId: 'audio', control: 'latencyTestButton' } })); });
    await espera(1500);
    const t = Date.now();
    await p.evaluar(() => { window.__tapada = document.hidden; document.querySelector('#latencyTestButton').click(); }, [], { gesto: true });
    do await espera(5000); while (await p.evaluar(() => !!window._synthApp.audioSettingsModal._prueba) && Date.now() - t < 900000);
    const [r, tapada] = await p.evaluar(() => [window._synthApp.audioSettingsModal._resultado, window.__tapada]);
    if (!r || tapada) throw new Error(tapada ? 'han tapado la página a mitad: no vale' : 'la prueba no acaba');
    return { prueba: r, tarda: Math.round((Date.now() - t) / 1000), datos: await limpiar(cdp, p) };
  } finally { await p.cerrar().catch(() => {}); }
}

// ── Lo medido ───────────────────────────────────────────────────────────────

const leido = (f) => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
function tabla(l) {
  const de = (x) => x ? `${x.huecos}${x.huecos ? ` (${x.perdido} ms)` : ''}` : '-';
  for (const r of l) {
    const pie = `batería ${r.bateria} %${r.cargando ? ', cargando' : ''}${r.ahorro ? ', AHORRO PUESTO' : ''}, calor ${r.calor}, sale por ${r.sale} · datos ${r.datos}`;
    if (r.prueba) { console.log(`${r.vuelta}ª · LA PRUEBA DE AJUSTES: ${r.prueba.estado} ${r.prueba.valor ?? r.prueba.motivo ?? ''}${r.prueba.ms ? ` (${r.prueba.ms.toFixed(0)} ms)` : ''}, en ${r.tarda} s · ${r.prueba.medidas.map(m => `${m.ms.toFixed(0)}: ${m.huecos} en ${m.segundos} s`).join(' · ')} · ${pie}`); continue; }
    const v = Object.entries(r.sonidos), { base, salida, salidaMax } = v.at(-1)[1].puesto;
    console.log(`${r.vuelta}ª · pedido ${String(r.colchon).padEnd(6)} · colchón ${base} ms, declara ${salida} (hasta ${salidaMax}) · ${v.map(([id, s]) => `${id}: ${de(s.abrir)} al abrir, ${de(s.puesto)} puesto, ${de(s.dedo)} con el dedo${s.dedo ? ` (${s.dedo.teclas} teclas)` : ''}`).join(' · ')} · calentó ${r.calento} · ${pie}${r.ojo ? ` · OJO: ${r.ojo}` : ''}`);
  }
}

if (SALIDA === '--tabla') { tabla(leido(process.argv[4])); process.exit(0); }
if (SALIDA === '--devolver') { await devolver(); console.log(`Devuelto: ${JSON.stringify(comoEsta())}`); process.exit(0); }

const cual = aparatoCual();
console.log(`${cual.modelo} · Android ${cual.android} · Chrome ${cual.chrome}${parseInt(cual.chrome) >= 148 ? '' : ' · NO CUENTA LOS HUECOS (hace falta el 148)'} · ${JSON.stringify(alimento())} · ${bloqueado() ? 'PANTALLA BLOQUEADA' : 'desbloqueado'}`);
if (SALIDA === '--mirar') { console.log(JSON.stringify(comoEsta())); process.exit(0); }
if (bloqueado()) { console.error('Hay que desbloquear la pantalla.'); process.exit(1); }
// Si la vez anterior se cortó, primero lo de entonces: si no, se daría por bueno el volumen a cero
if (pendiente()) await devolver();
const antes = comoEsta(); console.log(`Antes: ${JSON.stringify(antes)}`);
let latido, saliendo = false, mal = 0;
async function acabar(codigo) {
  if (saliendo) return; saliendo = true; clearInterval(latido);
  try {
    await devolver(); await espera(2000);
    const z = comoEsta(), delante = /mCurrentFocus=.*?([\w.]+)\/|mCurrentFocus=(.*)/.exec(alli('dumpsys window'))?.slice(1).find(Boolean);
    const igual = JSON.stringify(z) === JSON.stringify(antes);
    console.log(`Como estaba: ${igual ? 'sí' : `NO, ${JSON.stringify(z)}`} · delante, ${delante}`);
    if (!igual) codigo ||= 1;
  } catch (e) { console.error(`NO SE HA PODIDO DEVOLVER (${corto(e)}): lo hace el aparato solo a los 90 s; con conexión, --devolver cierra las pestañas`); codigo ||= 1; }
  process.exit(codigo);
}
process.on('SIGINT', () => acabar(130)); process.on('SIGTERM', () => acabar(143));

try {
  latido = latir();
  const callar = () => {
    if (!pendiente()) guardar(antes);
    if (CALLA === 'pagina') return;
    alli(`cmd media_session volume --stream 3 --set ${VOLUMEN}`);
    if (volumen() !== +VOLUMEN) throw new Error('el volumen no baja');
  };
  const lista = cuales.split(','), faltan = [];
  for (let v = 1; v <= +vueltas; v++) for (const colchon of [...(v % 2 ? lista : [...lista].reverse()), ...(PRUEBA ? ['prueba'] : [])])
    if (!leido(SALIDA).some(r => r.vuelta === v && String(r.colchon) === colchon)) faltan.push([v, colchon]);
  for (const [vuelta, colchon] of faltan) {
    for (let intento = 1; ; intento++) {
      let cdp;
      try {
        if (intento > 1 && SERIE.includes(':')) execFileSync(ADB, ['connect', SERIE], { timeout: 20000, stdio: 'ignore' });
        // Tras un corte largo el guardián ya ha devuelto el volumen: hay que volver a bajarlo antes de que nada suene
        callar();
        cdp = await conectar();
        const r = colchon === 'prueba' ? await laPrueba(cdp) : await unColchon(cdp, colchon);
        const linea = { cuando: new Date().toISOString(), vuelta, ...cual, ...alimento(), ...r, colchon };
        appendFileSync(SALIDA, `${JSON.stringify(linea)}\n`); tabla([linea]);
        if (r.datos !== 'como estaban') throw Object.assign(new Error('los datos de la web han cambiado: se para'), { fin: true });
        break;
      } catch (e) {
        if (saliendo) await new Promise(() => {});
        console.error(`pedido ${colchon}, ${intento}ª vez: ${corto(e)}`);
        if (e.fin || intento === 2) throw e;
        await espera(8000);
        soltar();     // tras un corte, el reenvío de antes ya no vale
      } finally { cdp?.cerrar(); }
    }
  }
} catch (e) { console.error(`SE PARA: ${corto(e)}. Lo medido está en ${SALIDA}; la misma orden sigue por donde iba.`); mal = 1; }
await acabar(mal);
