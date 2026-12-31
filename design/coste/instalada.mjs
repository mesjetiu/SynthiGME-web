#!/usr/bin/env node
// Los huecos del sonido en la web INSTALADA de un Android, tal como la tiene quien la usa: con sus ajustes y sus datos, abierta desde su icono.
//   APK=<paquete org.chromium.webapk…> node design/coste/instalada.mjs <serie de adb> <salida.jsonl> [ratos=300] [zoom=180]
//   PESTANA=1 en una pestaña de su Chrome   TUMBADO=1 lo tumba la página, a pantalla completa (si no, Chrome no deja), sin tocar el giro del sistema   SONIDO=secuencia
//   DESDE=panel-5,todo,tarjeta de dónde parten los gestos, cada uno esos segundos de zoom
//   FOTOS=<principio de fichero> la pantalla antes y después del zoom
//   TRAZA=<principio de fichero> 20 s de cada núcleo a mitad del zoom (nucleos.py)
// Lo que guarda la web se apunta al abrir y se deja igual al cerrar. No recarga, no cambia ningún ajuste. El sonido, 80 dB más bajo, en la página.
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, closeSync, openSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { moverLaVista } from './vista.mjs';

const { ADB = `${homedir()}/.local/share/platform-tools/adb`, WEB = 'https://mesjetiu.github.io/SynthiGME-web/', APK, PESTANA, TUMBADO, SONIDO = 'secuencia', TRAZA, FOTOS, DESDE = 'panel-5,todo' } = process.env;
const [SERIE, SALIDA, ratos = '300', zoom = '180'] = process.argv.slice(2);
if (!SERIE || !SALIDA || (!APK && !PESTANA)) { console.error('Falta la serie, la salida o APK'); process.exit(2); }
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const adb = (...a) => execFileSync(ADB, ['-s', SERIE, ...a], { encoding: 'utf8', timeout: 25000, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const alli = (o) => adb('shell', o);
const CLAUDE = 'am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p com.anthropic.claude';
const LATIDO = '/data/local/tmp/instalada.latido';
const estado = () => { const b = alli('dumpsys battery'), t = alli('dumpsys thermalservice'); return { bateria: +/level: (\d+)/.exec(b)?.[1], cargando: /powered: true/.test(b), grados: +/temperature: (\d+)/.exec(b)?.[1] / 10, calor: +/Thermal Status: (\d)/.exec(t)?.[1] }; };

const BAJITO = () => {
  const conecta = AudioNode.prototype.connect, puertas = new WeakMap();
  AudioNode.prototype.connect = function (a, ...mas) {
    if (!(a instanceof AudioDestinationNode)) return conecta.call(this, a, ...mas);
    let g = puertas.get(a);
    if (!g) { g = new GainNode(a.context, { gain: 1e-4, channelCount: a.channelCount, channelCountMode: 'explicit', channelInterpretation: a.channelInterpretation }); conecta.call(g, a); puertas.set(a, g); window.__bajito = (window.__bajito ?? 0) + 1; }
    conecta.call(this, g, ...mas.slice(0, 1)); return a;
  };
};
/** Los huecos de esos segundos, con el momento de cada uno; con `id`, abre antes ese sonido. */
const MIDE = async (segundos, id) => {
  const c = window._synthApp.engine.audioCtx, s = c.playbackStats, a = { h: s.underrunEvents, d: s.underrunDuration, r: c.currentTime, t: performance.now() }, cuando = [], salidas = [], tapada0 = document.hidden;
  let h = a.h, d = a.d, tapada = tapada0;
  if (id) document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } }));
  while (performance.now() - a.t < 1000 * segundos) {
    await new Promise(r => setTimeout(r, 50)); tapada ||= document.hidden; salidas.push(1000 * c.outputLatency);
    if (s.underrunEvents !== h) cuando.push([+((performance.now() - a.t) / 1000).toFixed(1), s.underrunEvents - h, Math.round(1000 * (s.underrunDuration - d))]);
    h = s.underrunEvents; d = s.underrunDuration;
  }
  const t = performance.now(); salidas.sort((x, y) => x - y);
  return { huecos: h - a.h, perdido: Math.round(1000 * (d - a.d)), segundos: +((t - a.t) / 1000).toFixed(1), reloj: +(1e5 * (c.currentTime - a.r) / (t - a.t)).toFixed(1), base: +(1000 * c.baseLatency).toFixed(1), salida: +salidas[salidas.length >> 1].toFixed(1), estado: c.state, tapada, cuando };
};

const foto = (q) => { if (FOTOS) writeFileSync(`${FOTOS}-${q}.png`, execFileSync(ADB, ['-s', SERIE, 'exec-out', 'screencap -p'], { maxBuffer: 1 << 26 })); };
const puerto = adb('forward', 'tcp:0', 'localabstract:chrome_devtools_remote');
const version = await (await fetch(`http://127.0.0.1:${puerto}/json/version`)).json(), ws = new WebSocket(version.webSocketDebuggerUrl), pend = new Map(); let n = 0;
await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('el depurador no abre')); });
ws.onmessage = ({ data }) => { const m = JSON.parse(data), p = pend.get(m.id); pend.delete(m.id); m.error ? p?.mal(new Error(m.error.message)) : p?.ok(m.result); };
ws.onclose = () => { for (const p of pend.values()) p.mal(new Error('se ha cortado con Chrome')); };
const mandar = (method, params = {}, sessionId) => new Promise((ok, mal) => { const id = ++n; pend.set(id, { ok, mal }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const paginas = async () => (await mandar('Target.getTargets')).targetInfos.filter(t => t.type === 'page');

let p, suyo, latido, saliendo, codigo = 0;
async function acabar() {
  if (saliendo) return; saliendo = true; clearInterval(latido);
  try {
    if (p && suyo) {
      const igual = await p.evaluar((v) => {
        const nuestras = () => Object.keys(localStorage).filter(k => k.startsWith('synthigme-')), cambiadas = [...new Set([...Object.keys(v), ...nuestras()])].filter(k => localStorage.getItem(k) !== (v[k] ?? null));
        for (const k of cambiadas) k in v ? localStorage.setItem(k, v[k]) : localStorage.removeItem(k);
        // Lo que guarde al cerrarse ya no cuenta
        Storage.prototype.setItem = Storage.prototype.removeItem = () => {};
        window._synthApp?.engine?.audioCtx?.close();
        return { cambiadas, igual: Object.keys(v).length === nuestras().length && Object.keys(v).every(k => localStorage.getItem(k) === v[k]) };
      }, [suyo]);
      console.log(`Sus datos, como estaban: ${igual.igual ? 'sí' : 'NO'} (devueltas: ${igual.cambiadas.join(', ') || 'ninguna'})`); if (!igual.igual) codigo = 1;
    }
    if (p) await mandar('Target.closeTarget', { targetId: p.id });
  } catch (e) { console.error(`Al cerrar: ${e.message}`); codigo = 1; }
  try { alli(`${CLAUDE}; rm -f ${LATIDO}`); await espera(2500); console.log(`Delante: ${/mCurrentFocus=.*?([\w.]+)\//.exec(alli('dumpsys window'))?.[1]}`); adb('forward', '--remove', `tcp:${puerto}`); }
  catch (e) { console.error(`NO SE HA PODIDO DEVOLVER: ${e.message}`); codigo = 1; }
  process.exit(codigo);
}
process.on('SIGINT', acabar); process.on('SIGTERM', acabar);

try {
  if (/isKeyguardShowing=true|mWakefulness=Asleep/.test(alli('dumpsys window; dumpsys power'))) throw new Error('pantalla bloqueada');
  if ((await paginas()).some(t => t.url.startsWith(WEB))) throw new Error('ya hay un Synthi abierto: puede ser suyo');
  // Si se corta, el aparato vuelve solo a la aplicación de Claude a los 90 s
  alli(`touch ${LATIDO}; nohup sh -c 'while [ -f ${LATIDO} ]; do sleep 10; [ -f ${LATIDO} ] && [ $(( $(date +%s) - $(stat -c %Y ${LATIDO}) )) -gt 90 ] && { ${CLAUDE}; rm -f ${LATIDO}; }; done' >/dev/null 2>&1 &`);
  latido = setInterval(() => { try { alli(`touch ${LATIDO}; input keyevent KEYCODE_WAKEUP`); } catch { /* otra vez será */ } }, 25000);
  alli(PESTANA ? `am start -a android.intent.action.VIEW -d '${WEB}' --ez create_new_tab true -n com.android.chrome/com.google.android.apps.chrome.Main` : `monkey -p ${APK} -c android.intent.category.LAUNCHER 1`);
  let t; for (let i = 0; i < 200 && !t; i++) { await espera(100); t = (await paginas()).find(x => x.url.startsWith(WEB)); }
  if (!t) throw new Error('no se abre');
  const { sessionId } = await mandar('Target.attachToTarget', { targetId: t.targetId, flatten: true });
  p = { id: t.targetId, pag: (m, q) => mandar(m, q, sessionId), evaluar: async (fn, args = [], gesto = false) => {
    const r = await mandar('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true, userGesture: gesto }, sessionId);
    if (r.exceptionDetails) throw new Error(`en la página: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`); return r.result.value; } };
  suyo = await p.evaluar(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('synthigme-')))); writeFileSync(`${SALIDA}.suyo-${Date.now()}`, JSON.stringify(suyo), { mode: 0o600 });
  await p.evaluar(BAJITO);
  for (let i = 0; !await p.evaluar(() => !!window._synthApp?.audioSettingsModal && !document.querySelector('.splash, #splash') && (!window.__synthVistaHibrida?.estado().activa || !!window.synthEscenaLista)); i++) { if (i > 120) throw new Error('no acaba de abrirse'); await espera(700); }
  await espera(4000);
  // «¿Restaurar última sesión?», si sale: que sí, como haría su dueño; con ella delante, el pellizco agranda la página y no el Synthi
  const pregunta = () => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Restaurar' && x.checkVisibility({ visibilityProperty: true, opacityProperty: true })); b?.click(); return !!b; };
  const restaura = await p.evaluar(pregunta); await espera(restaura ? 3000 : 0);
  if (await p.evaluar(pregunta)) throw new Error('la pregunta de restaurar no se va');
  const giro = TUMBADO ? await p.evaluar(() => document.documentElement.requestFullscreen().then(() => screen.orientation.lock('landscape')).then(() => 'tumbado', e => `no se deja: ${e.message}`), [], true) : 'como está'; await espera(1500);
  if (/no se deja/.test(giro)) throw new Error(giro);
  const llave = await p.evaluar(async () => {
    const app = window._synthApp, yaIba = app.engine.audioCtx?.state;
    if (yaIba !== 'running') document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: true } }));
    for (let i = 0; i < 200 && app.engine.audioCtx?.state !== 'running'; i++) await new Promise(r => setTimeout(r, 50));
    await new Promise(r => setTimeout(r, 4000));
    return { yaIba, estado: app.engine.audioCtx?.state, bajito: window.__bajito ?? 0, version: window.__synthBuildVersion, forma: `${innerWidth}x${innerHeight}@${devicePixelRatio}`,
      ventana: ['standalone', 'fullscreen', 'minimal-ui', 'browser'].find(m => matchMedia(`(display-mode: ${m})`).matches) };
  }, [], true);
  if (llave.estado !== 'running' || !llave.bajito) throw new Error(`no arranca o no se ha podido bajar: ${JSON.stringify(llave)}`);
  const r = { cuando: new Date().toISOString(), sonido: SONIDO, giro, restaura, ...llave, chrome: version.Browser, antes: estado() };
  const di = (q, v) => { r[q] = v; console.log(q, JSON.stringify(v)); };
  console.log(JSON.stringify(r));
  di('abrir', await p.evaluar(MIDE, [10, SONIDO]));
  di('rato', await p.evaluar(MIDE, [+ratos])); di('trasRato', estado());
  for (const desde of DESDE.split(',')) {
    // La vista de donde se parte; «tarjeta», con los dedos encima de la que explica el sonido
    const sitio = await p.evaluar(async (d) => {
      window.__synthAnimateToPanel?.(d === 'panel-5' ? d : null); await new Promise(z => setTimeout(z, 2500));
      const t = d === 'tarjeta' && [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Otros sonidos')?.parentElement.parentElement.getBoundingClientRect();
      return t ? [Math.round(t.x + t.width / 2), Math.round(t.y + t.height / 2)] : null;
    }, [desde]);
    if (desde === 'tarjeta' && !sitio) throw new Error('la tarjeta no está');
    foto(`${desde}-antes`);
    const midiendo = p.evaluar(MIDE, [+zoom]); let traza;
    if (TRAZA) { await espera(4000); const f = openSync(`${TRAZA}-${desde}.atrace`, 'w'), q = spawn(ADB, ['-s', SERIE, 'exec-out', 'atrace -z -b 65536 -t 20 sched freq'], { stdio: ['ignore', f, 'ignore'] }); traza = new Promise(ok => q.on('exit', () => { closeSync(f); ok(); })); }
    const vista = await moverLaVista(p, +zoom - (TRAZA ? 4 : 0), sitio ?? undefined); await traza;
    di(`zoom ${desde}`, { ...await midiendo, ...vista, pagina: await p.evaluar(() => +visualViewport.scale.toFixed(2)) }); foto(`${desde}-despues`);
  }
  di('alFinal', estado());
  appendFileSync(SALIDA, `${JSON.stringify(r)}\n`);
} catch (e) { console.error(`SE PARA: ${e.message}`); codigo = 1; }
await acabar();
