// Lo que comparten medir.mjs y carga.mjs: el aparato por adb, la página de la prueba por su depurador, y devolverlo como estaba pase lo que pase.
import { execFile, execFileSync } from 'node:child_process';
import { homedir } from 'node:os';

export const APP = 'com.synthigme.motor', ALLI = '/data/local/tmp/n22';
export const espera = (ms) => new Promise(r => setTimeout(r, ms));

/** De los escalones, hasta dónde no corta, y cuánto más cálculo es eso que la base */
export function margen(escalones) {
  const corta = escalones.findIndex(e => e.huecos > 0), bien = corta < 0 ? escalones : escalones.slice(0, corta), ultimo = bien.at(-1), base = escalones[0];
  return { corta: corta < 0 ? null : escalones[corta].carga, aguanta: ultimo?.carga ?? null, mas: ultimo && base.bloqueUs > 0 ? Math.round(100 * (ultimo.bloqueUs / base.bloqueUs - 1)) : null };
}

/** `PAGINA`, el ensayo sin aparato: la dirección del depurador de un Chromium de aquí con la página de la prueba */
export function aparato(SERIE, { ADB = `${homedir()}/.local/share/platform-tools/adb`, PAGINA } = {}) {
  const adb = (...a) => execFileSync(ADB, ['-s', SERIE, ...a], { encoding: 'utf8', timeout: 600000, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const alli = (o) => adb('shell', o);

  /** La página del APK, por el depurador de su WebView (o la del ensayo) */
  async function pagina() {
    let base = PAGINA, puerto;
    if (!base) {
      const pid = alli(`pidof ${APP}`); if (!pid) throw new Error('la aplicación se ha cerrado');
      puerto = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`); base = `http://127.0.0.1:${puerto}`;
    }
    let esa; for (let i = 0; i < 40 && !esa; i++) { esa = (await (await fetch(`${base}/json`)).json().catch(() => [])).find(t => t.type === 'page' && !t.url.startsWith('about:')); if (!esa) await espera(500); }
    if (!esa) throw new Error('no se encuentra la página');
    const ws = new WebSocket(esa.webSocketDebuggerUrl), pend = new Map(); let n = 0;
    await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('el depurador no abre')); });
    ws.onmessage = ({ data }) => { const d = JSON.parse(data), p = pend.get(d.id); if (!p) return; pend.delete(d.id); clearTimeout(p.reloj); d.error ? p.mal(new Error(d.error.message)) : p.ok(d.result); };
    const pag = (method, params = {}) => new Promise((ok, mal) => {
      if (ws.readyState !== 1) return mal(new Error('se ha cortado con la página'));
      const id = ++n; pend.set(id, { ok, mal, reloj: setTimeout(() => { pend.delete(id); mal(new Error(`${method} no contesta`)); }, 30000) }); ws.send(JSON.stringify({ id, method, params }));
    });
    const evaluar = async (fn, args = []) => {
      const r = await pag('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(`en la página: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
      return r.result.value;
    };
    return { pag, evaluar, cerrar: () => { ws.close(); if (puerto) try { adb('forward', '--remove', `tcp:${puerto}`); } catch { /* ya no estaba */ } } };
  }

  /** Las cuentas que ha dejado el motor en el registro; `desde`, una hora del aparato (`hora`) */
  const hora = () => alli("date '+%m-%d %H:%M:%S.000'");
  const cuentas = (desde) => alli(`logcat -d -s N22a:*${desde ? ` -T '${desde}'` : ''}`).split('\n').flatMap(l => { const i = l.indexOf('{'); try { return i < 0 ? [] : [JSON.parse(l.slice(i))]; } catch { return []; } });
  const manda = (veces) => alli(`am broadcast -n ${APP}/com.synthigme.prueba.MotorOrden --ei veces ${veces}`);

  /** Espera a que la página esté abierta del todo, y la pone delante del panel 5 */
  async function lista(p) {
    const ya = () => !!window._synthApp && !document.querySelector('.splash, #splash') && (!window.__synthVistaHibrida?.estado().activa || !!window.synthEscenaLista);
    for (const fin = Date.now() + 120000; !await p.evaluar(ya);) { if (Date.now() > fin) throw new Error('la página no acaba de abrirse'); await espera(700); }
    // La invitación de la primera visita se quedaría el dedo
    if (!await p.evaluar(() => localStorage.getItem('synthigme-invitacion-vista') === 'true')) { await p.evaluar(() => { localStorage.setItem('synthigme-invitacion-vista', 'true'); setTimeout(() => location.reload(), 50); }); await espera(6000); }
    for (const fin = Date.now() + 120000; !await p.evaluar(ya).catch(() => false);) { if (Date.now() > fin) throw new Error('la página no acaba de abrirse'); await espera(700); }
    await p.evaluar(async () => { window.__synthAnimateToPanel('panel-5'); await new Promise(r => setTimeout(r, 2500)); });
  }

  const GUARDIAN = '/data/local/tmp/n22-guardian', VIVO = '/data/local/tmp/n22-vivo', CLAUDE = 'am start -n com.anthropic.claude/.mainactivity.MainActivity';
  let latido, saliendo = false, tocado = false; const ajustes = () => alli('settings get system screen_brightness; settings get system screen_off_timeout; settings get system user_rotation; cmd media_session volume --stream 3 --get | tail -1'); let eran;
  /** `loUsan`, han puesto otra cosa delante: se quita lo nuestro, y no se les tapa con Claude */
  async function acabar(codigo, loUsan = false) {
    if (saliendo) return; saliendo = true; clearInterval(latido);
    if (!tocado && !PAGINA) { console.log('El aparato no se ha tocado'); process.exit(codigo); }
    if (!PAGINA) for (let i = 0; i < 3; i++) try {
      if (alli(`pm list packages ${APP}`)) { alli(`am force-stop ${APP}`); adb('uninstall', APP); }
      alli(`rm -rf ${VIVO} ${ALLI} ${GUARDIAN}${loUsan ? '' : `; ${CLAUDE}`}`); await espera(3000);
      const delante = /mCurrentFocus=.*/.exec(alli('dumpsys window'))?.[0] ?? '', queda = alli(`pm list packages ${APP}`);
      if (queda || !(loUsan || ciega || delante.includes('com.anthropic.claude'))) throw new Error(`sin devolver: ${queda} ${delante}`);
      const son = ajustes(); console.log(`El aparato, devuelto: sin el APK y ${loUsan ? 'con lo que han puesto delante' : ciega ? 'bloqueado' : 'con Claude delante'}; ${!eran || son === eran ? 'los ajustes, como estaban' : `LOS AJUSTES HAN CAMBIADO: ${eran} → ${son}`}`.replace(/\n/g, ' ')); break;
    } catch (e) { console.error(`no se puede devolver (${e.message.split('\n')[0]})`); codigo ||= 1; await espera(5000); }
    process.exit(codigo);
  }
  process.on('SIGINT', () => acabar(130)); process.on('SIGTERM', () => acabar(143));

  /** Antes de nada: que se pueda, apuntar cómo está, y el guardián. `sinPantalla`, el ensayo con el aparato bloqueado */
  let ciega = false;
  function empezar(sinPantalla = false) {
    ciega = sinPantalla;
    if (!ciega && /isKeyguardShowing=true|mWakefulness=Asleep/.test(alli('dumpsys window') + alli('dumpsys power'))) throw new Error('la pantalla está apagada o bloqueada: hay que desbloquear el aparato y repetir la orden');
    const b = alli('dumpsys battery'), carga = +/level: (\d+)/.exec(b)[1]; if (carga < 20 && !/powered: true/.test(b)) throw new Error(`batería al ${carga} %`);
    eran = ajustes(); tocado = true;
    // Si se pierde la conexión, a los 90 s se calla solo y vuelve Claude
    alli(`touch ${VIVO}; echo 'while [ -f ${VIVO} ]; do sleep 10; [ -f ${VIVO} ] && [ $(( $(date +%s) - $(stat -c %Y ${VIVO}) )) -gt 90 ] && { am force-stop ${APP}; ${CLAUDE}; rm -f ${VIVO}; }; done' > ${GUARDIAN}; nohup sh ${GUARDIAN} >/dev/null 2>&1 &`);
    latido = setInterval(() => execFile(ADB, ['-s', SERIE, 'shell', `touch ${VIVO}`], { timeout: 15000 }, () => {}), 20000);
  }
  return { adb, alli, pagina, lista, hora, cuentas, manda, empezar, acabar, latir: () => `while kill -0 ${process.pid}; do ${ADB} -s ${SERIE} shell touch ${VIVO}; sleep 20; done` };
}
