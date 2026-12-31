#!/usr/bin/env node
// Los huecos del sonido con cada colchón en un Android de verdad, en su Chrome y con la web publicada. Cómo se usa: LEEME.md, «En una tableta o un móvil».
//   node design/coste/android.mjs <serie de adb> <salida.jsonl> [colchones=100,70,55,44,minimo] [vueltas=1]
//        Cada colchón, en cuanto sale, se apunta en la salida; la misma orden otra vez sigue por donde iba.
//   node design/coste/android.mjs <serie> --mirar       solo qué aparato es y si se puede medir: no abre ni cambia nada
//   node design/coste/android.mjs <serie> --devolver    tras un corte: el volumen, las pestañas de la medida y la aplicación de Claude delante
//   node design/coste/android.mjs <serie> --tabla <salida.jsonl>
//   PRUEBA=1 además, al final, la prueba de Ajustes y lo que propone     SONIDOS=ritmo,secuencia,viento     PUESTO=8 DEDO=6 segundos con cada uno
//   ZOOM=40 segundos moviendo la vista con dos dedos     CALLA=pagina si el aparato no deja bajar el volumen     TRAZA=<principio de fichero> lo que hace cada núcleo (nucleos.py)
//   VOLUMEN=0 el de la multimedia mientras se mide                       WEB=<dirección>                    ADB=<ruta>
// No escribe en los datos de la web: la página ve un localStorage de mentira, su base de datos es otra (se borra) y no toca el service worker.
// Si se corta la conexión, el aparato se devuelve solo a los 90 s (un guardián en su /data/local/tmp) y la página se calla y se vacía antes, a los 60.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { appendFileSync, closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { VIGIA } from './calor.mjs';

const { ADB = `${homedir()}/.local/share/platform-tools/adb`, WEB = 'https://mesjetiu.github.io/SynthiGME-web/', ALLI = '/data/local/tmp',
  SONIDOS = 'ritmo,secuencia,viento', PUESTO = '8', DEDO = '6', VOLUMEN = '0', PRUEBA, ZOOM = '0', CALLA = 'aparato', HILOS, TRAZA } = process.env;
const [SERIE, SALIDA, cuales = '100,70,55,44,minimo', vueltas = '1'] = process.argv.slice(2);
if (!SERIE || !SALIDA) { console.error('Falta la serie de adb o la salida: las primeras líneas de este guion dicen cómo'); process.exit(2); }
const MARCA = 'medida-android', LATIDO = `${ALLI}/${MARCA}.latido`, VUELVE = `${ALLI}/${MARCA}.sh`, GUARDIAN = `${ALLI}/${MARCA}-guardian.sh`;
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const adb = (...a) => execFileSync(ADB, ['-s', SERIE, ...a], { encoding: 'utf8', timeout: 25000, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
/** De un fallo, la línea que lo dice: en los de adb, lo que contesta él. */
const corto = (e) => (e.stderr?.trim().split('\n').at(-1) || e.message.split('\n')[0]);
const alli = (orden) => adb('shell', orden);

// ── El aparato ──────────────────────────────────────────────────────────────

const volumen = () => { const v = /volume is (\d+)/.exec(alli('cmd media_session volume --stream 3 --get')); if (!v) throw new Error('no sé leer el volumen: no se toca nada'); return +v[1]; };
const comoEsta = () => ({ volumen: volumen(), giro: alli('settings get system accelerometer_rotation; settings get system user_rotation').replace(/\s+/g, '/'),
  brillo: alli('settings get system screen_brightness; settings get system screen_brightness_mode').replace(/\s+/g, '/') });
/** Lo que cambia de una tanda a otra y puede cambiar la medida. */
const alimento = () => {
  const b = alli('dumpsys battery'), t = /Thermal Status: (\d)/.exec(alli('dumpsys thermalservice'))?.[1];
  return { bateria: +/level: (\d+)/.exec(b)?.[1], cargando: /powered: true/.test(b), ahorro: alli('settings get global low_power') === '1', calor: t === undefined ? null : +t,
    sale: /STREAM_MUSIC[\s\S]*?Devices: *([^\n]*)/.exec(alli('dumpsys audio'))?.[1]?.trim() ?? '?' };
};
const bloqueado = () => /isKeyguardShowing=true|mDreamingLockscreen=true|mWakefulness=Asleep/.test(alli('dumpsys window') + alli('dumpsys power'));
const aparato = () => ({ modelo: alli('getprop ro.product.model'), android: alli('getprop ro.build.version.release'), chrome: /versionName=(\S+)/.exec(alli('dumpsys package com.android.chrome'))?.[1] ?? 'no está' });

/** Deja en el aparato cómo volver a lo de antes, y quien lo haga si dejamos de dar señales. */
function guardar(antes) {
  const aqui = mkdtempSync(`${tmpdir()}/${MARCA}-`);
  writeFileSync(`${aqui}/v`, `cmd media_session volume --stream 3 --set ${antes.volumen}
am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p com.anthropic.claude
rm -f ${LATIDO} ${VUELVE} ${GUARDIAN}
`);
  writeFileSync(`${aqui}/g`, `while [ -f ${LATIDO} ]; do
  sleep 10
  [ -f ${LATIDO} ] && [ $(( $(date +%s) - $(stat -c %Y ${LATIDO}) )) -gt 90 ] && sh ${VUELVE}
done
`);
  try { adb('push', `${aqui}/v`, VUELVE); adb('push', `${aqui}/g`, GUARDIAN); } finally { rmSync(aqui, { recursive: true }); }
  alli(`touch ${LATIDO}; nohup sh ${GUARDIAN} >/dev/null 2>&1 &`);
}
const pendiente = () => alli(`[ -f ${VUELVE} ] && echo si || echo no`) === 'si';

// ── El depurador de su Chrome ───────────────────────────────────────────────

let puerto;
async function conectar() {
  puerto ??= adb('forward', 'tcp:0', 'localabstract:chrome_devtools_remote');
  const version = await (await fetch(`http://127.0.0.1:${puerto}/json/version`, { signal: AbortSignal.timeout(15000) })).json();
  const ws = new WebSocket(version.webSocketDebuggerUrl), pend = new Map(); let n = 0;
  await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('el depurador de Chrome no abre')); });
  ws.onmessage = ({ data }) => { const d = JSON.parse(data), p = pend.get(d.id); pend.delete(d.id); d.error ? p?.mal(new Error(d.error.message)) : p?.ok(d.result); };
  ws.onclose = () => { for (const p of pend.values()) p.mal(new Error('se ha cortado con Chrome')); pend.clear(); };
  const mandar = (method, params = {}, sessionId, tope = 20000) => new Promise((ok, mal) => {
    if (ws.readyState !== 1) return mal(new Error('se ha cortado con Chrome'));
    const id = ++n, reloj = setTimeout(() => { pend.delete(id); mal(new Error(`${method} no contesta`)); }, tope);
    pend.set(id, { ok: (x) => { clearTimeout(reloj); ok(x); }, mal: (e) => { clearTimeout(reloj); mal(e); } });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  return { version, mandar, cerrar: () => ws.close() };
}
const nuestras = async (cdp) => (await cdp.mandar('Target.getTargets')).targetInfos.filter(t => t.type === 'page' && t.url.includes(MARCA));

async function devolver() {
  try { const cdp = await conectar(); for (const t of await nuestras(cdp)) await cdp.mandar('Target.closeTarget', { targetId: t.targetId }); cdp.cerrar(); }
  catch (e) { console.error(`Puede quedar abierta una pestaña de la medida, vacía y callada: ${corto(e)}`); }
  if (pendiente()) alli(`sh ${VUELVE}`);
  if (puerto) { adb('forward', '--remove', `tcp:${puerto}`); puerto = undefined; }
}

// ── La página ───────────────────────────────────────────────────────────────

/** Antes que nada de la web: que no lea ni escriba lo de quien usa el aparato, y que se calle sola si nos vamos. */
const APARTE = (mio, marca) => {
  if (window.top !== window) return;
  const m = new Map(Object.entries(mio));
  const de = { getItem: (k) => m.get(String(k)) ?? null, setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: (k) => { m.delete(String(k)); }, clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null };
  const falso = new Proxy({}, { get: (_, k) => k === 'length' ? m.size : de[k] ?? m.get(k), set: (_, k, v) => { m.set(k, String(v)); return true; }, has: (_, k) => m.has(k), ownKeys: () => [...m.keys()],
    deleteProperty: (_, k) => { m.delete(k); return true; }, getOwnPropertyDescriptor: (_, k) => m.has(k) ? { value: m.get(k), writable: true, enumerable: true, configurable: true } : undefined });
  Object.defineProperty(window, 'localStorage', { value: falso });
  const abre = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (_, v) { return abre.call(this, marca, v); };
  if (window.ServiceWorkerContainer) {
    ServiceWorkerContainer.prototype.register = () => new Promise(() => {});
    Object.defineProperty(ServiceWorkerContainer.prototype, 'controller', { get: () => null });
  }
  window.__latido = Date.now(); window.__marcaPropia = marca;
  document.addEventListener('visibilitychange', () => { window.__tapada ||= document.hidden; });
  setInterval(() => { if (Date.now() - window.__latido > 60000) { window._synthApp?.engine?.audioCtx?.close(); indexedDB.deleteDatabase(marca); location.replace('about:blank'); } }, 5000);
};
const LO_NUESTRO = { 'synthigme-telemetry-enabled': 'false', 'synthigme-encender-al-abrir': 'false', 'synthigme-invitacion-vista': 'true', 'synthigme-language': 'es', 'synthigme-modo-trabajo': 'zoom' };
/** Una huella de lo guardado por la web, sin sacarlo de allí: para comprobar que no lo hemos tocado. */
const HUELLA = async () => {
  const t = JSON.stringify(Object.entries(localStorage).sort()), h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return { claves: localStorage.length, huella: [...new Uint8Array(h)].slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join(''),
    bases: (await indexedDB.databases()).map(b => b.name).filter(b => b !== 'medida-android').sort().join(), sw: (await navigator.serviceWorker?.getRegistrations())?.length };
};

/** Una pestaña nueva, que la abre el sistema: la que abre el depurador no recibe fotogramas. Nace en una dirección de la web que no existe. */
async function pestaña(cdp) {
  const vacia = new URL(`vacia.html?${MARCA}-${Date.now()}`, WEB).href;
  alli('input keyevent KEYCODE_WAKEUP');
  alli(`am start -a android.intent.action.VIEW -d '${vacia}' --ez create_new_tab true -n com.android.chrome/com.google.android.apps.chrome.Main`);
  let esa;
  for (let i = 0; i < 60 && !esa; i++) { await espera(300); esa = (await nuestras(cdp)).find(t => t.url === vacia); }
  if (!esa) throw new Error('la pestaña no se abre');
  await espera(1500);
  const { targetId } = esa, { sessionId } = await cdp.mandar('Target.attachToTarget', { targetId, flatten: true });
  const pag = (m, p, tope) => cdp.mandar(m, p, sessionId, tope);
  const evaluar = async (fn, args = [], { tope = 30000, gesto = false } = {}) => {
    const r = await pag('Runtime.evaluate', { expression: `window.__latido = Date.now(); (${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true, userGesture: gesto }, tope);
    if (r.exceptionDetails) throw new Error(`en la página: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  };
  // Midiendo no se le pregunta nada en un rato, y sin señales se vacía
  const sigo = setInterval(() => pag('Runtime.evaluate', { expression: 'window.__latido = Date.now(); 0' }).catch(() => {}), 15000);
  return { pag, evaluar, cerrar: () => { clearInterval(sigo); return cdp.mandar('Target.closeTarget', { targetId }); } };
}

/** El Synthi abierto con ese colchón, apagado. */
async function abrirSynthi(cdp, colchon) {
  const p = await pestaña(cdp);
  p.antes = await p.evaluar(HUELLA);
  await p.pag('Page.enable'); await p.pag('Network.enable');
  await p.pag('Network.setBypassServiceWorker', { bypass: true });
  const mio = { ...LO_NUESTRO, 'synthigme-latency-mode': colchon === 'minimo' ? 'interactive' : String(colchon / 1000) };
  await p.pag('Page.addScriptToEvaluateOnNewDocument', { source: `(${APARTE})(${JSON.stringify(mio)}, '${MARCA}'); ${CALLA === 'pagina' ? `(${BAJITO})();` : ''} ${VIGIA}` });
  await p.pag('Page.navigate', { url: `${WEB}?${MARCA}` });
  const lista = () => window._synthApp?.audioSettingsModal && !document.querySelector('.splash, #splash') && (!window.__synthVistaHibrida?.estado().activa || !!window.synthEscenaLista);
  for (const fin = Date.now() + 120000; !await p.evaluar(lista).catch(e => { if (/cortado/.test(e.message)) throw e; });) {
    if (Date.now() > fin) throw new Error('el Synthi no acaba de abrirse');
    await espera(700);
  }
  await espera(2000);
  if (!await p.evaluar((m) => window.__marcaPropia === m, [MARCA])) throw new Error('la página ve los datos de verdad: se para');
  return p;
}

const LLAVE = async () => {
  const quieto = (ms) => new Promise(r => setTimeout(r, ms)), app = window._synthApp, t = performance.now(), en = () => app.engine.audioCtx?.state === 'running';
  document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: true } }));
  while (!en() && performance.now() - t < 10000) await quieto(5);
  if (!en()) throw new Error(`el sonido no arranca (${app.engine.audioCtx?.state})`);
  const suena = Math.round(performance.now() - t), c = window.__calor;
  for (const fin = performance.now() + 8000; !c.acaba && performance.now() < fin && (c.empieza || performance.now() - t < 3500 + suena);) await quieto(50);
  await quieto(1000);
  return { arranca: suena, calento: c.acaba ? Math.round(c.acaba - c.empieza) : c.empieza ? 'sigue' : 'no', cuenta: !!app.engine.audioCtx.playbackStats, version: window.__synthBuildVersion, forma: `${innerWidth}x${innerHeight}@${devicePixelRatio}` };
};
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

/**
 * Pellizcos y arrastres seguidos durante esos segundos, con dos dedos puestos por el depurador (los de `synthesizePinchGesture` no siempre acercan).
 * `anchos`, lo que mide el panel 5 al acabar cada gesto: si no cambia, no se ha acercado nada.
 */
async function moverLaVista(p, segundos) {
  const [w, h] = await p.evaluar(() => [innerWidth, innerHeight]), x = Math.round(w / 2), y = Math.round(h / 2), fin = Date.now() + 1000 * segundos;
  const toque = (type, ...puntos) => p.pag('Input.dispatchTouchEvent', { type, touchPoints: puntos.map(([a, b], id) => ({ x: a, y: b, id, radiusX: 8, radiusY: 8, force: 1 })) });
  // Sin esperar a que conteste cada uno: que la conexión no marque el compás
  const gesto = async (puntos, ms = 500) => {
    const van = [toque('touchStart', ...puntos(0))], n = Math.round(ms / 16);
    for (let i = 1; i <= n; i++) { await espera(16); van.push(toque('touchMove', ...puntos(i / n))); }
    van.push(toque('touchEnd')); await Promise.all(van);
  };
  const pellizco = (de, a) => gesto((k) => { const d = de * (a / de) ** k; return [[x - d * 0.6, y - d * 0.8], [x + d * 0.6, y + d * 0.8]]; });
  const arrastre = (d) => gesto((k) => [[x + d * k, y + d * k / 2]], 350);
  await p.evaluar(() => {
    window.__cuando = []; const s = window._synthApp.engine.audioCtx.playbackStats, t0 = performance.now(); let h = s.underrunEvents, d = s.underrunDuration;
    clearInterval(window.__mirando); window.__mirando = setInterval(() => { if (s.underrunEvents !== h) window.__cuando.push([Math.round(performance.now() - t0), Math.round(1000 * (s.underrunDuration - d)), window.__gesto]); h = s.underrunEvents; d = s.underrunDuration; }, 50);
  });
  let gestos = 0; const escalas = [];
  const mira = async () => escalas.push(await p.evaluar(() => +document.getElementById('panel-5').getBoundingClientRect().width.toFixed(0)));
  const VUELTA = { 'acercar ×3': () => pellizco(40, 120), 'arrastre a': () => arrastre(-110), 'acercar ×2': () => pellizco(50, 100), 'arrastre b': () => arrastre(110), 'alejar ×3': () => pellizco(120, 40), 'arrastre c': () => arrastre(-110), 'alejar ×2': () => pellizco(100, 50), 'arrastre d': () => arrastre(110) };
  while (Date.now() < fin) for (const [cual, g] of Object.entries(VUELTA)) { if (Date.now() > fin) break; await p.evaluar((q) => { window.__gesto = q; }, [cual]); await g(); await espera(150); gestos++; await mira(); }
  return { gestos, cuando: await p.evaluar(() => { clearInterval(window.__mirando); return window.__cuando; }), anchos: [Math.min(...escalas), Math.max(...escalas)] };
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

/** Para los aparatos que no dejan bajar el volumen por adb: lo que va a la salida, 80 dB más bajo. Mudo del todo no, que Chrome apaga la salida. */
const BAJITO = () => {
  const conecta = AudioNode.prototype.connect, puertas = new WeakMap();
  AudioNode.prototype.connect = function (a, ...mas) {
    if (!(a instanceof AudioDestinationNode)) return conecta.call(this, a, ...mas);
    let g = puertas.get(a);
    if (!g) { g = new GainNode(a.context, { gain: 1e-4, channelCount: a.channelCount, channelCountMode: 'explicit', channelInterpretation: a.channelInterpretation }); conecta.call(g, a); puertas.set(a, g); window.__bajito = (window.__bajito ?? 0) + 1; }
    conecta.call(this, g, ...mas.slice(0, 1)); return a;
  };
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
/** Cierra la base de datos de la medida y comprueba que lo guardado sigue igual. */
async function limpiar(cdp, p) {
  await p.pag('Page.navigate', { url: new URL(`vacia.html?${MARCA}-fin`, WEB).href });
  await espera(1200);
  // En esta también se pone APARTE: se mira lo de verdad desde un marco suyo
  const ahora = await p.evaluar(`async () => { indexedDB.deleteDatabase('${MARCA}'); const f = document.body.appendChild(document.createElement('iframe')), localStorage = f.contentWindow.localStorage; return (${HUELLA})(); }`);
  return JSON.stringify(ahora) === JSON.stringify(p.antes) ? 'como estaban' : `CAMBIADOS: ${JSON.stringify(p.antes)} → ${JSON.stringify(ahora)}`;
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

const cual = aparato();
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
  latido = setInterval(() => execFile(ADB, ['-s', SERIE, 'shell', `[ -f ${LATIDO} ] && touch ${LATIDO}`], { timeout: 15000 }, () => {}), 20000);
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
        puerto = undefined;     // tras un corte, el reenvío de antes ya no vale
      } finally { cdp?.cerrar(); }
    }
  }
} catch (e) { console.error(`SE PARA: ${corto(e)}. Lo medido está en ${SALIDA}; la misma orden sigue por donde iba.`); mal = 1; }
await acabar(mal);
