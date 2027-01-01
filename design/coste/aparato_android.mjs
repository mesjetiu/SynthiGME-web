// Lo que comparten los guiones que miden en el Chrome de un Android por adb (android.mjs, demo_en_movil.mjs): hablar con él, dejarlo como estaba aunque se corte
// la conexión, y una página que no ve ni toca lo guardado por la web.
import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';

export const MARCA = 'medida-android';
const espera = (ms) => new Promise(r => setTimeout(r, ms));
/** De un fallo, la línea que lo dice: en los de adb, lo que contesta él. */
export const corto = (e) => (e.stderr?.trim().split('\n').at(-1) || e.message.split('\n')[0]);

// ── La página ───────────────────────────────────────────────────────────────

/** Antes que nada de la web: que no lea ni escriba lo de quien usa el aparato, y que se calle sola si nos vamos. */
export const APARTE = (mio, marca, alIrnos = 'about:blank') => {
  if (window.top !== window) return;
  const m = new Map(Object.entries(mio));
  const de = { getItem: (k) => m.get(String(k)) ?? null, setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: (k) => { m.delete(String(k)); }, clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null };
  const falso = new Proxy({}, { get: (_, k) => k === 'length' ? m.size : de[k] ?? m.get(k), set: (_, k, v) => { m.set(k, String(v)); return true; }, has: (_, k) => m.has(k), ownKeys: () => [...m.keys()],
    deleteProperty: (_, k) => { m.delete(k); return true; }, getOwnPropertyDescriptor: (_, k) => m.has(k) ? { value: m.get(k), writable: true, enumerable: true, configurable: true } : undefined });
  Object.defineProperty(window, 'localStorage', { value: falso });
  const abre = IDBFactory.prototype.open, abiertas = new Set();
  IDBFactory.prototype.open = function (_, v) { const q = abre.call(this, marca, v); q.addEventListener('success', () => abiertas.add(q.result)); return q; };
  if (window.ServiceWorkerContainer) {
    ServiceWorkerContainer.prototype.register = () => new Promise(() => {});
    Object.defineProperty(ServiceWorkerContainer.prototype, 'controller', { get: () => null });
  }
  window.__latido = Date.now(); window.__marcaPropia = marca;
  document.addEventListener('visibilitychange', () => { window.__tapada ||= document.hidden; });
  setInterval(() => { if (Date.now() - window.__latido > 60000) { window._synthApp?.engine?.audioCtx?.close(); for (const b of abiertas) b.close(); indexedDB.deleteDatabase(marca); location.replace(alIrnos); } }, 5000);
};
export const LO_NUESTRO = { 'synthigme-telemetry-enabled': 'false', 'synthigme-encender-al-abrir': 'false', 'synthigme-invitacion-vista': 'true', 'synthigme-language': 'es', 'synthigme-modo-trabajo': 'zoom' };
/** Una huella de lo guardado por la web, sin sacarlo de allí: para comprobar que no lo hemos tocado. */
export const HUELLA = async () => {
  const t = JSON.stringify(Object.entries(localStorage).sort()), h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return { claves: localStorage.length, huella: [...new Uint8Array(h)].slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join(''),
    bases: (await indexedDB.databases()).map(b => b.name).filter(b => b !== 'medida-android').sort().join(), sw: (await navigator.serviceWorker?.getRegistrations())?.length };
};

/** Para los aparatos que no dejan bajar el volumen por adb: lo que va a la salida, 80 dB más bajo. Mudo del todo no, que Chrome apaga la salida. */
export const BAJITO = () => {
  const conecta = AudioNode.prototype.connect, puertas = new WeakMap();
  AudioNode.prototype.connect = function (a, ...mas) {
    if (!(a instanceof AudioDestinationNode)) return conecta.call(this, a, ...mas);
    let g = puertas.get(a);
    if (!g) { g = new GainNode(a.context, { gain: 1e-4, channelCount: a.channelCount, channelCountMode: 'explicit', channelInterpretation: a.channelInterpretation }); conecta.call(g, a); puertas.set(a, g); window.__bajito = (window.__bajito ?? 0) + 1; }
    conecta.call(this, g, ...mas.slice(0, 1)); return a;
  };
};

export const LLAVE = async () => {
  const quieto = (ms) => new Promise(r => setTimeout(r, ms)), app = window._synthApp, t = performance.now(), en = () => app.engine.audioCtx?.state === 'running';
  document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: true } }));
  while (!en() && performance.now() - t < 10000) await quieto(5);
  if (!en()) throw new Error(`el sonido no arranca (${app.engine.audioCtx?.state})`);
  const suena = Math.round(performance.now() - t), c = window.__calor;
  for (const fin = performance.now() + 8000; !c.acaba && performance.now() < fin && (c.empieza || performance.now() - t < 3500 + suena);) await quieto(50);
  await quieto(1000);
  return { arranca: suena, calento: c.acaba ? Math.round(c.acaba - c.empieza) : c.empieza ? 'sigue' : 'no', cuenta: !!app.engine.audioCtx.playbackStats, version: window.__synthBuildVersion, forma: `${innerWidth}x${innerHeight}@${devicePixelRatio}` };
};

// ── El aparato ──────────────────────────────────────────────────────────────

/** DELANTE: la aplicación que se deja en pantalla al devolverlo; vacío, ninguna. */
export function aparato({ SERIE, WEB, ADB = `${homedir()}/.local/share/platform-tools/adb`, ALLI = '/data/local/tmp', DELANTE = '', PUERTO_CDP = 0 }) {
  const LATIDO = `${ALLI}/${MARCA}.latido`, VUELVE = `${ALLI}/${MARCA}.sh`, GUARDIAN = `${ALLI}/${MARCA}-guardian.sh`, FIN = new URL(`vacia.html?${MARCA}-fin`, WEB).href;
  const adb = (...a) => execFileSync(ADB, ['-s', SERIE, ...a], { encoding: 'utf8', timeout: 25000, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const alli = (orden) => adb('shell', orden);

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
  const cual = () => ({ modelo: alli('getprop ro.product.model'), android: alli('getprop ro.build.version.release'), chrome: /versionName=(\S+)/.exec(alli('dumpsys package com.android.chrome'))?.[1] ?? 'no está' });

  /** Deja en el aparato cómo volver a lo de antes, y quien lo haga si dejamos de dar señales. */
  function guardar(antes) {
    const aqui = mkdtempSync(`${tmpdir()}/${MARCA}-`);
    writeFileSync(`${aqui}/v`, `cmd media_session volume --stream 3 --set ${antes.volumen}
${DELANTE ? `am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p ${DELANTE}\n` : ''}rm -f ${LATIDO} ${VUELVE} ${GUARDIAN}
`);
    writeFileSync(`${aqui}/g`, `while [ -f ${LATIDO} ]; do
  sleep 10
  [ -f ${LATIDO} ] && [ $(( $(date +%s) - $(stat -c %Y ${LATIDO}) )) -gt 90 ] && sh ${VUELVE}
done
`);
    try { adb('push', `${aqui}/v`, VUELVE); adb('push', `${aqui}/g`, GUARDIAN); } finally { rmSync(aqui, { recursive: true }); }
    alli(`touch ${LATIDO}; nohup sh ${GUARDIAN} >/dev/null 2>&1 &`);
  }
  /** Señales de vida, para que el guardián no actúe. */
  const latir = () => setInterval(() => execFile(ADB, ['-s', SERIE, 'shell', `[ -f ${LATIDO} ] && touch ${LATIDO}`], { timeout: 15000 }, () => {}), 20000);
  const pendiente = () => alli(`[ -f ${VUELVE} ] && echo si || echo no`) === 'si';

  // ── El depurador de su Chrome ───────────────────────────────────────────────

  let puerto, ultima;
  /** `alOir`: lo que diga Chrome sin que se le pregunte. */
  async function conectar(alOir) {
    puerto ??= +PUERTO_CDP ? adb('forward', '--no-rebind', `tcp:${PUERTO_CDP}`, 'localabstract:chrome_devtools_remote') || PUERTO_CDP : adb('forward', 'tcp:0', 'localabstract:chrome_devtools_remote');
    const version = await (await fetch(`http://127.0.0.1:${puerto}/json/version`, { signal: AbortSignal.timeout(15000) })).json();
    const ws = new WebSocket(version.webSocketDebuggerUrl), pend = new Map(); let n = 0;
    await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('el depurador de Chrome no abre')); });
    ws.onmessage = ({ data }) => { const d = JSON.parse(data), p = pend.get(d.id); if (!d.id) return alOir?.(d); pend.delete(d.id); d.error ? p?.mal(new Error(d.error.message)) : p?.ok(d.result); };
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

  /** Una pestaña nueva, que la abre el sistema: la que abre el depurador no recibe fotogramas. Nace en una dirección de la web que no existe. */
  async function pestaña(cdp) {
    const vacia = new URL(`vacia.html?${MARCA}-${Date.now()}`, WEB).href;
    alli('input keyevent KEYCODE_WAKEUP');
    alli(`am start -a android.intent.action.VIEW -d '${vacia}' --ez create_new_tab true -n com.android.chrome/com.google.android.apps.chrome.Main`);
    let esa;
    for (let i = 0; i < 60 && !esa; i++) { await espera(300); esa = (await nuestras(cdp)).find(t => t.url === vacia); }
    if (!esa) throw new Error('la pestaña no se abre');
    await espera(1500);
    return unirse(cdp, esa.targetId);
  }
  /** Lo que hace falta para hablar con esa pestaña. */
  async function unirse(cdp, targetId) {
    const { sessionId } = await cdp.mandar('Target.attachToTarget', { targetId, flatten: true });
    const pag = (m, p, tope) => cdp.mandar(m, p, sessionId, tope);
    const evaluar = async (fn, args = [], { tope = 30000, gesto = false } = {}) => {
      const r = await pag('Runtime.evaluate', { expression: `window.__latido = Date.now(); (${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true, userGesture: gesto }, tope);
      if (r.exceptionDetails) throw new Error(`en la página: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
      return r.result.value;
    };
    // Midiendo no se le pregunta nada en un rato, y sin señales se vacía
    const sigo = setInterval(() => pag('Runtime.evaluate', { expression: 'window.__latido = Date.now(); 0' }).catch(() => {}), 15000);
    return { targetId, pag, evaluar, cerrar: () => { clearInterval(sigo); return cdp.mandar('Target.closeTarget', { targetId }); } };
  }

  /** El Synthi abierto y apagado, con `mio` por ajustes; `guion` corre antes que nada de la web. Con `vuelta`, al quedarse sin señales la pestaña acaba en una dirección nuestra. */
  async function abrirSynthi(cdp, mio, guion = '', vuelta = false) {
    const p = await pestaña(cdp);
    p.antes = await p.evaluar(HUELLA); ultima = p;
    await p.pag('Page.enable'); await p.pag('Network.enable');
    await p.pag('Network.setBypassServiceWorker', { bypass: true });
    await p.pag('Page.addScriptToEvaluateOnNewDocument', { source: `(${APARTE})(${JSON.stringify(mio)}, '${MARCA}'${vuelta ? `, '${FIN}'` : ''}); ${guion}` });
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

  /** Cierra la base de datos de la medida y comprueba que lo guardado sigue igual. */
  async function limpiar(cdp, p) {
    await p.pag('Page.navigate', { url: FIN });
    await espera(1200);
    // En esta también se pone APARTE: se mira lo de verdad desde un marco suyo
    const ahora = await p.evaluar(`async () => { indexedDB.deleteDatabase('${MARCA}'); const f = document.body.appendChild(document.createElement('iframe')), localStorage = f.contentWindow.localStorage; return (${HUELLA})(); }`);
    return JSON.stringify(ahora) === JSON.stringify(p.antes) ? 'como estaban' : `CAMBIADOS: ${JSON.stringify(p.antes)} → ${JSON.stringify(ahora)}`;
  }

  async function devolver() {
    try { const cdp = await conectar(); for (const t of await nuestras(cdp)) await cdp.mandar('Target.closeTarget', { targetId: t.targetId }); cdp.cerrar(); }
    catch (e) { console.error(`Puede quedar abierta una pestaña de la medida, vacía y callada: ${corto(e)}`); }
    try { if (pendiente()) alli(`sh ${VUELVE}`); } finally { soltar(); }
  }
  /** El reenvío del depurador, fuera; tras un corte puede no quedar. */
  function soltar() {
    if (!puerto) return;
    try { adb('forward', '--remove', `tcp:${puerto}`); } catch (e) { if (!/not found/.test(corto(e))) console.error(`El reenvío del puerto ${puerto} puede seguir puesto: ${corto(e)}`); }
    puerto = undefined;
  }
  return { ADB, get ultima() { return ultima; }, adb, alli, volumen, comoEsta, alimento, bloqueado, cual, guardar, pendiente, latir, conectar, nuestras, unirse, abrirSynthi, limpiar, devolver, soltar };
}
