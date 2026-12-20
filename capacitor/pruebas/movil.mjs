/**
 * Lo que la prueba del envoltorio tiene que demostrar, medido en un móvil de verdad.
 *
 *   MOVIL=<ip:puerto de adb> node capacitor/pruebas/movil.mjs <qué>
 *
 *   arranque               qué hay dentro del WebView, si suena y cómo queda la pantalla
 *   atras                  «atrás» (tecla y gesto) minimiza, y al volver sigue igual; y deprisa
 *   fondo [minutos] [no]   en la sala con un navegador de aquí y otra app delante;
 *                          con «no», sin el servicio en primer plano
 *   fluidez <app|chrome>   la prueba automática del contador, tres veces
 *   reloj [app|chrome]     cuánto audio pasa por cada segundo, segundo a segundo (ha de ser 1)
 *   sw                     si hay service worker, y qué versión corre
 *
 * Ensayo sin móvil: CDP=http://127.0.0.1:<puerto> con un Chromium de aquí; lo de Android no hace nada.
 * Abre cosas en la pantalla del móvil y suena: avisar antes a quien lo use.
 */
import { chromium } from 'playwright';
import { adb, conectar, lista, pausa, sh, sonar } from './cdp.mjs';

const APP = 'com.synthigme.prueba';
const WEB = process.env.WEB ?? 'https://mesjetiu.github.io/SynthiGME-web/';
const [que = 'arranque', ...mas] = process.argv.slice(2);
const remoto = process.env.CDP;
const di = (...x) => console.log(...x.map(v => (typeof v === 'string' ? v : JSON.stringify(v))));
const mediana = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];

const abrir = (...extras) => sh(['am start -n', `${APP}/.MainActivity`, '-a android.intent.action.MAIN -c android.intent.category.LAUNCHER', ...extras].join(' '));
const pid = () => { try { return sh(`pidof ${APP}`).trim(); } catch { return ''; } };
async function enApp() {
  if (remoto) return conectar(remoto, () => true);
  for (let i = 0; i < 40 && !pid(); i++) await pausa(250);
  adb('forward', 'tcp:9341', `localabstract:webview_devtools_remote_${pid()}`);
  return conectar('http://127.0.0.1:9341', u => u.startsWith('https://localhost'));
}
/** Recién abierta, la página aún puede cambiar de contexto bajo los pies: se vuelve a preguntar. */
const arrancada = async (p) => {
  for (let i = 0; ; i++) {
    try { return await p.evaluar(lista); } catch (e) { if (i > 20 || !/context|Cannot find/i.test(e.message)) throw e; await pausa(300); }
  }
};
/** Cómo ve Android a la aplicación. */
const segunAndroid = () => {
  const p = sh(`dumpsys activity processes ${APP}`);
  const dato = (re) => p.match(re)?.[1] ?? '?';
  return { pid: pid(), adj: dato(/oom: .*?\bcur=(-?\d+)/), estado: dato(/state: cur=(\S+)/), congelada: dato(/isFrozen=(\w+)/), servicioDelante: /isForeground=true/.test(sh(`dumpsys activity services ${APP}`)) };
};
const actividad = () => {
  const a = sh(`dumpsys activity activities`);
  return { estado: a.match(new RegExp(`Hist.*${APP}[\\s\\S]*?state=(\\w+)`))?.[1] ?? 'no existe', delante: a.match(/(?:topResumedActivity|mResumedActivity)=.*? (\S+?)\/\S+/)?.[1] === APP };
};

const PRUEBAS = {
  async arranque() {
    if (!remoto) { sh(`am force-stop ${APP}`); abrir(); }
    const p = await enApp();
    di('lista a los', await arrancada(p), 'ms');
    await pausa(2500);
    di(await p.evaluar(async () => {
      const ctx = window._synthApp.engine.audioCtx;
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        url: location.href, agente: navigator.userAgent, pantalla: `${innerWidth}×${innerHeight} @${devicePixelRatio} ${screen.orientation?.type}`,
        seguro: isSecureContext, subtle: !!crypto.subtle, webrtc: typeof RTCPeerConnection, worklet: typeof AudioWorkletNode,
        audioSinTocar: ctx?.state, hz: ctx?.sampleRate, baseMs: Math.round(ctx?.baseLatency * 1e3), salidaMs: Math.round(ctx?.outputLatency * 1e3),
        tarjeta: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), hibrida: localStorage.getItem('synthigme-hibrida'),
        sw: (await navigator.serviceWorker?.getRegistrations?.())?.length, wakeLock: 'wakeLock' in navigator, midi: typeof navigator.requestMIDIAccess,
        pantallaCompleta: document.fullscreenEnabled, elegirFichero: typeof window.showSaveFilePicker, micro: !!navigator.mediaDevices?.getUserMedia,
        standalone: matchMedia('(display-mode: standalone)').matches, retrato: document.body.className
      };
    }));
    di('suena:', await p.evaluar(sonar));
    di('pantalla despierta:', await p.evaluar(async () => { try { const s = await navigator.wakeLock.request('screen'); await s.release(); return true; } catch (e) { return String(e); } }));
    di('audio en 3 s:', await p.evaluar(async () => { const c = window._synthApp.engine.audioCtx, a = c.currentTime; await new Promise(r => setTimeout(r, 3000)); return { avanza: +(c.currentTime - a).toFixed(2), salidaMs: Math.round(c.outputLatency * 1e3) }; }));
    p.cerrar();
    if (!remoto) di(actividad(), segunAndroid());
  },

  async atras() {
    abrir();
    let p = await enApp();
    await arrancada(p);
    await p.evaluar(sonar);
    const marca = String(Math.random());
    await p.evaluar((m) => { window.__marca = m; window._synthApp._oscillatorUIs['panel3-osc-4'].knobs[6].setValue(7.25); }, marca);
    const antes = pid();
    for (const [nombre, hacer] of [['la tecla', () => sh('input keyevent 4')], ['el gesto', () => { const [, a, b] = sh('wm size').match(/(\d+)x(\d+)/).map(Number); sh(`input swipe 2 ${Math.min(a, b) >> 1} ${Math.max(a, b) >> 2} ${Math.min(a, b) >> 1} 120`); }]]) {
      p.cerrar();
      hacer();
      await pausa(2500);
      const fuera = actividad();
      await pausa(5000);
      abrir();
      await pausa(1500);
      p = await enApp();
      const sigue = await p.evaluar(() => ({ marca: window.__marca, mando: window._synthApp._oscillatorUIs['panel3-osc-4'].knobs[6].getValue(), audio: window._synthApp.engine.audioCtx.state, eficaz: +window.__nivel().toFixed(4) }));
      di(`atrás con ${nombre}:`, fuera, '· al volver', actividad(), { mismaPagina: sigue.marca === marca, mismoProceso: pid() === antes, ...sigue, marca: undefined });
    }
    p.cerrar();
    // Entrar y salir deprisa: el servicio arranca y para a medias
    const vivo = pid();
    for (let i = 0; i < 12; i++) { sh('input keyevent 4'); await pausa(40 * i); abrir(); await pausa(150); }
    await pausa(20000); // Android da 10 s antes de matar a quien no cumple
    di('entrar y salir deprisa, 12 veces:', { mismoProceso: pid() === vivo }, actividad());
  },

  async fondo(minutos = '3', servicio = 'si') {
    sh(`am force-stop ${APP}`);
    abrir('--ez servicio', servicio === 'no' ? 'false' : 'true');
    let p = await enApp();
    await arrancada(p);
    di('suena:', await p.evaluar(sonar));
    const sala = `prueba-${Math.random().toString(36).slice(2, 10)}`;
    const navegador = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
    const otro = await (await navegador.newContext({ viewport: { width: 1100, height: 750 } })).newPage();
    await otro.goto(WEB);
    await otro.waitForFunction(() => window._synthApp?.largeMatrixControl?.pinesPuestos && document.getElementById('btnSala'));
    await otro.waitForTimeout(2500);
    // La sala no está a la vista desde fuera: se entra por el diálogo, como una persona
    const porElDialogo = async ([sala, nombre]) => {
      document.dispatchEvent(new CustomEvent('sala:abrir'));
      await new Promise(r => setTimeout(r, 300));
      const poner = (n, v) => { const i = document.querySelector(`.sala-dialog input[name=${n}]`); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
      poner('sala', sala); poner('aparato', nombre);
      document.querySelector('.sala-dialog button[type=submit]').click();
      window.__cuantos = () => Number(document.querySelector('.quickbar-sala-cuenta')?.textContent) || 0;
    };
    await p.evaluar(porElDialogo, [sala, 'Móvil']);
    await pausa(2500);
    const t0 = Date.now();
    await otro.evaluate(porElDialogo, [sala, 'Casa']);
    while (await otro.evaluate(() => window.__cuantos()) !== 2) { if (Date.now() - t0 > 40000) throw new Error('no se encuentran'); await pausa(100); }
    di('se encuentran en', Date.now() - t0, 'ms');
    // En el móvil: copia en un mando lo que llega en otro (para medir ida y vuelta) y lleva un diario
    await p.evaluar(() => {
      const k = window._synthApp._oscillatorUIs['panel3-osc-9'].knobs, c = window._synthApp.engine.audioCtx;
      setInterval(() => { if (k[4].getValue() !== k[2].getValue()) k[4].setValue(k[2].getValue()); }, 1);
      window.__diario = [];
      setInterval(() => window.__diario.push([Date.now(), c.currentTime, c.state, document.visibilityState, +window.__nivel().toFixed(4), window.__cuantos()]), 1000);
    });
    const idaYVuelta = () => otro.evaluate(async () => {
      const k = window._synthApp._oscillatorUIs['panel3-osc-9'].knobs, v = +(0.05 + Math.random() * 0.9).toFixed(4), ini = performance.now();
      k[2].setValue(v);
      while (k[4].getValue() !== v) { if (performance.now() - ini > 8000) return null; await new Promise(r => setTimeout(r, 1)); }
      return Math.round(performance.now() - ini);
    });
    const tanda = async (n) => { const t = []; for (let i = 0; i < n; i++) { t.push(await idaYVuelta()); await pausa(300); } return t; };
    const resumen = (t) => ({ mediana: mediana(t.filter(x => x !== null)) ?? null, max: Math.max(...t), perdidas: t.filter(x => x === null).length, de: t.length });
    di('delante, ida y vuelta (ms):', resumen(await tanda(15)), segunAndroid());
    p.cerrar();
    sh('input keyevent 3');
    const salio = Date.now();
    di('— otra app delante —');
    while (Date.now() - salio < Number(minutos) * 60e3) {
      const t = await tanda(5);
      di(`${Math.round((Date.now() - salio) / 1000)} s`, 'en la sala:', await otro.evaluate(() => window.__cuantos()), 'ida y vuelta:', resumen(t), segunAndroid());
      await pausa(10000);
    }
    const vuelve = Date.now();
    abrir();
    await pausa(1500);
    p = await enApp();
    const d = await p.evaluar(() => window.__diario);
    const fondo = d.filter(x => x[0] > salio + 1000 && x[0] < vuelve);
    let hueco = 0, mudo = 0;
    for (let i = 1; i < d.length; i++) { hueco = Math.max(hueco, d[i][0] - d[i - 1][0]); if (d[i][4] < 1e-4) mudo++; }
    const [a, z] = [fondo[0], fondo.at(-1)];
    di('diario:', { anotaciones: fondo.length, huecoMayorMs: hueco, mudas: mudo, audioPorSegundo: a && +((z[1] - a[1]) / ((z[0] - a[0]) / 1000)).toFixed(3), ultima: z && Math.round((vuelve - z[0]) / 1000) + ' s antes de volver', visible: fondo.some(x => x[3] === 'visible'), estados: [...new Set(fondo.map(x => x[2]))] });
    await pausa(6000);
    di('al volver:', { enLaSala: await otro.evaluate(() => window.__cuantos()), ...resumen(await tanda(10)) });
    // Solo las líneas en que Android hace algo con esta aplicación: el resto del registro habla de otras
    di('registro:', sh(`logcat -b events -d | grep -F ${APP} | grep -E 'am_(freeze|unfreeze|kill|proc_died|foreground_service)' | tail -8 || true`).trim() || 'nada');
    p.cerrar();
    await navegador.close();
  },

  async fluidez(donde = 'app') {
    let p;
    if (remoto) p = await conectar(remoto, () => true);
    else if (donde === 'app') { abrir(); p = await enApp(); }
    else {
      sh(`am start -a android.intent.action.VIEW -d '${WEB}?contador=1'`);
      adb('forward', 'tcp:9342', 'localabstract:chrome_devtools_remote');
      p = await conectar('http://127.0.0.1:9342', u => u.startsWith(WEB));
    }
    await arrancada(p);
    if (!(await p.evaluar(() => !!window.__synthContador))) {
      await p.evaluar(() => { localStorage.setItem('synthigme-contador', '1'); setTimeout(() => location.reload(), 50); });
      await pausa(3000);
      await arrancada(p);
    }
    await pausa(5000);
    for (let i = 0; i < 4; i++) {
      await p.evaluar(() => window.__synthContador.auto());
      const texto = await p.evaluar(() => window.__synthContador.texto());
      di(`\n── ${donde}, vuelta ${i + 1}${i ? '' : ' (la primera calienta)'} ──`);
      di(texto.split('\n').slice(0, i ? 14 : 40).join('\n'));
      await pausa(1500);
    }
    await p.evaluar(() => localStorage.removeItem('synthigme-contador'));
    p.cerrar();
  },

  async reloj(donde = 'app') {
    let p;
    if (donde === 'app') { sh(`am force-stop ${APP}`); abrir(); p = await enApp(); }
    else {
      sh(`am start -a android.intent.action.VIEW -d '${WEB}'`);
      adb('forward', 'tcp:9342', 'localabstract:chrome_devtools_remote');
      p = await conectar('http://127.0.0.1:9342', u => u.startsWith(WEB));
    }
    await arrancada(p);
    await p.evaluar(sonar);
    di(donde, await p.evaluar(async () => {
      const c = window._synthApp.engine.audioCtx, v = [];
      let t = c.currentTime, w = performance.now();
      for (let i = 0; i < 40; i++) {
        await new Promise(r => setTimeout(r, 1000));
        const t2 = c.currentTime, w2 = performance.now();
        v.push(+((t2 - t) * 1000 / (w2 - w)).toFixed(1));
        t = t2; w = w2;
      }
      return { porSegundo: v.join(' '), baseMs: c.baseLatency * 1e3, salidaMs: c.outputLatency * 1e3, cortes: c.playbackStats?.underrunEvents };
    }, null, 90000));
    p.cerrar();
  },

  async sw() {
    abrir();
    const p = await enApp();
    await arrancada(p);
    di(await p.evaluar(async () => ({ registrados: (await navigator.serviceWorker.getRegistrations()).length, caches: await caches.keys(), version: (await (await fetch('assets/js/app.js')).text()).match(/\d+\.\d+\.\d+-\d{8}\.\d{6}/)?.[0] })));
    p.cerrar();
  }
};

if (!PRUEBAS[que]) { console.error('No conozco', que); process.exit(2); }
await PRUEBAS[que](...mas);
process.exit(0);
