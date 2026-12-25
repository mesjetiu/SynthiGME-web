#!/usr/bin/env node
// La vuelta con doble toque en un móvil de verdad, con su tarjeta, por la depuración remota de su
// Chrome (adb forward tcp:9223 localabstract:chrome_devtools_remote). Abre la web en una pestaña
// nueva, hace N veces: doble toque en un panel, espera, (a veces) mueve un mando, doble toque para
// volver; con los fotogramas de cada vuelta y una traza de Chrome de todo, que lleva lo que hace el
// proceso de la tarjeta. Al acabar cierra la pestaña. La pantalla tiene que estar encendida, sin
// bloquear y apaisada.
// Uso:  node design/zoom-general/trazar_movil.mjs <url> <traza.json> [vueltas=6]
//       CDP=http://127.0.0.1:9223 (por defecto)   PANEL=panel-1[,panel-2…]   MANDO=alterno|nunca|siempre
//       ESPERA=4000[,800…]  lo que se espera ampliado antes de volver, por turno
//       MANUAL=90  no toca nada: graba la traza 90 s mientras la persona hace los gestos con sus dedos,
//                  y apunta todos los gestos del contador (guarda solo 5), con una marca en la traza en cada uno
//       TRAZA_KB=300000  el búfer de la traza en el móvil: con el de Chrome se llenaba a los 28 s
import { writeFile } from 'node:fs/promises';

const [URL_WEB, TRAZA, N = '6'] = process.argv.slice(2);
if (!URL_WEB || !TRAZA) { console.error('uso: trazar_movil.mjs <url> <traza.json> [vueltas]'); process.exit(2); }
const CDP = process.env.CDP || 'http://127.0.0.1:9223';
const PANELES = (process.env.PANEL || 'panel-1').split(',');
/** Cuánto se espera ampliado antes de volver (ms); varias, por turno. */
const ESPERAS = (process.env.ESPERA || '4000').split(',').map(Number);
const MANDO = process.env.MANDO || 'alterno';
const VUELTAS = Number(N);
const MANUAL = Number(process.env.MANUAL || 0);

/** Una conexión CDP con promesas por id y escucha de eventos. */
async function conectar(ws) {
  const s = new WebSocket(ws);
  await new Promise((ok, mal) => { s.onopen = ok; s.onerror = mal; });
  let id = 0;
  const pend = new Map();
  const oyentes = new Map();
  s.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) {
      const { ok, mal } = pend.get(d.id);
      pend.delete(d.id);
      d.error ? mal(new Error(`${d.error.message} ${d.error.data || ''}`)) : ok(d.result);
    } else if (d.method) oyentes.get(d.method)?.(d.params);
  };
  return {
    send: (method, params = {}) => new Promise((ok, mal) => { const i = ++id; pend.set(i, { ok, mal }); s.send(JSON.stringify({ id: i, method, params })); }),
    on: (method, f) => oyentes.set(method, f),
    close: () => s.close()
  };
}

const version = await (await fetch(`${CDP}/json/version`)).json();
const nav = await conectar(version.webSocketDebuggerUrl);
console.log(`Chrome ${version.Browser}`);
const { targetId } = await nav.send('Target.createTarget', { url: URL_WEB });
await nav.send('Target.activateTarget', { targetId });
const ws = `${CDP.replace(/^http/, 'ws')}/devtools/page/${targetId}`;
const pag = await conectar(ws);
// Sin el service worker: si no, una web recién compilada sale con la versión de antes (y el aviso de
// la nueva). Se recarga ya sin él
await pag.send('Network.enable');
await pag.send('Network.setBypassServiceWorker', { bypass: true });
await pag.send('Page.reload', { ignoreCache: true });
const evaluar = async (expr) => {
  const r = await pag.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const esperar = (ms) => new Promise(r => setTimeout(r, ms));
const esperarA = async (expr, ms = 90000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) { if (await evaluar(expr).catch(() => false)) return; await esperar(500); }
  throw new Error(`no llega: ${expr}`);
};

try {
  await esperarA(`!!(window.__synthContador && document.querySelectorAll('.panel').length >= 7)`);
  await evaluar(`document.querySelectorAll('.toast, .orientation-hint').forEach(e => e.remove())`);
  // Un diálogo de confirmación abierto (restaurar la sesión, versión nueva…) tapa los toques: se apunta
  // cuál es y se le quita la clase, sin contestarlo (contestar cambiaría los ajustes de quien lo usa)
  const apartarDialogo = async () => {
    const dialogo = await evaluar(`(() => { const o = document.querySelector('.confirm-dialog-overlay--visible');
      if (!o) return ''; o.classList.remove('confirm-dialog-overlay--visible'); o.inert = true;
      return o.querySelector('.confirm-dialog__title')?.textContent || '(sin título)'; })()`);
    if (dialogo) console.log(`diálogo abierto, apartado: «${dialogo}»`);
  };
  await apartarDialogo();
  await esperarA(`(() => { const e = window.__synthVistaHibrida?.estado(); return !!(e?.fondosListos && e.alDia === 11 && !e.borradores); })()`);
  const tam = await evaluar(`[innerWidth, innerHeight, devicePixelRatio].join(' ')`);
  console.log(`ventana ${tam}`);
  await esperar(3000);
  await apartarDialogo();

  const puntoLibre = (id) => evaluar(`(() => {
    const p = document.getElementById(${JSON.stringify(id)});
    const r = p.getBoundingClientRect();
    // Lo mismo que no cuenta para el doble toque (setupPanelDoubleTapZoom en viewportNavigation.js), y algo más
    const fuera = 'button, input, select, textarea, a, .knob, .knob-inner, .knob-cap, .knob-wrap, .slider, .switch, .toggle, .fader, '
      + '.output-fader, .output-channel__slider, .output-channel__switch, .synth-toggle, .pin-btn, .matrix-cell, .joystick-pad, '
      + '.joystick-handle, .panel7-joystick-pad, .panel7-seq-switch, .panel7-seq-button, .panel-zoom-btn, [role="button"], '
      + '[role="slider"], [draggable="true"], [data-prevent-pan="true"], .rotary-switch, .output-channel__slider-wrap';
    for (let fy = 0.05; fy < 0.95; fy += 0.04) for (let fx = 0.05; fx < 0.95; fx += 0.04) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 20 || y < 20 || x > innerWidth - 20 || y > innerHeight - 20) continue;
      const el = document.elementFromPoint(x, y);
      if (el && p.contains(el) && !el.closest(fuera)) return { x, y };
    }
    return null;
  })()`);
  const unMando = (id) => evaluar(`(() => {
    for (const m of document.getElementById(${JSON.stringify(id)}).querySelectorAll('.knob')) {
      const r = m.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x > 30 && y > 30 && x < innerWidth - 30 && y < innerHeight - 30) return { x, y };
    }
    return null;
  })()`);
  const veces = () => evaluar(`window.__synthNavState.scale / window.__synthNavState.escalaDeEncaje()`);
  const toque = async ({ x, y }) => {
    await pag.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] });
    await pag.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const dobleToque = async (p) => { await toque(p); await esperar(90); await toque(p); };
  const moverMando = async ({ x, y }) => {
    await pag.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] });
    for (let i = 1; i <= 6; i++) {
      await pag.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 4, id: 0 }] });
      await esperar(30);
    }
    await pag.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };

  // La traza, de todo el navegador (también el proceso de la tarjeta)
  const trozos = [];
  let acabada;
  const traza = new Promise(r => { acabada = r; });
  nav.on('Tracing.dataCollected', (p) => trozos.push(...p.value));
  nav.on('Tracing.tracingComplete', () => acabada());
  // Sin 'v8' ni las de devtools.timeline: el hilo del audio (AudioWorklet) mete con ellas unos
  // 30 000 sucesos por segundo, el 70 % de la traza, y llenaba el búfer en medio minuto
  await nav.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: { recordMode: 'recordUntilFull', traceBufferSizeInKb: Number(process.env.TRAZA_KB || 300000),
      includedCategories: ['disabled-by-default-devtools.timeline.frame',
        'blink.user_timing', 'gpu', 'gpu.service', 'cc', 'viz', 'disabled-by-default-gpu.service', 'disabled-by-default-cc.debug.scheduler.frames', 'toplevel', 'skia'] }
  });
  // El contador guarda solo los 5 últimos gestos: se van recogiendo todos, con una marca en la traza
  if (MANUAL) await evaluar(`(() => {
    window.__gestosTodos = [];
    let ultimo = window.__synthContador.historia[0];
    setInterval(() => {
      const r = window.__synthContador.historia[0];
      if (!r || r === ultimo) return;
      ultimo = r;
      window.__gestosTodos.push(r);
      performance.mark('gesto-' + window.__gestosTodos.length + '-' + r.tipo + '-peor-' + Math.round(r.peor));
    }, 150);
  })()`);

  const resultados = [];
  if (MANUAL) {
    console.log(`grabando ${MANUAL} s: ahora los gestos, con los dedos`);
    await esperar(MANUAL * 1000);
    const gestos = await evaluar(`window.__gestosTodos.map((r, i) => ({ n: i + 1, tipo: r.tipo, de: r.de, a: r.a, fps: r.fps, peor: r.peor, largos: r.largos, frames: r.n, dur: r.dur, cuales: r.cuales }))`);
    for (const g of gestos) {
      console.log(`gesto ${g.n} · ${g.tipo} ×${g.de.toFixed(1)}→×${g.a.toFixed(1)} · ${Math.round(g.fps)} fps · peor ${Math.round(g.peor)} ms · largos ${g.largos}/${g.frames}`);
    }
    resultados.push(...gestos);
  }
  for (let v = 0; !MANUAL && v < VUELTAS; v++) {
    const conMando = MANDO === 'siempre' || (MANDO === 'alterno' && v % 2 === 1);
    const PANEL = PANELES[v % PANELES.length];
    const espera = ESPERAS[v % ESPERAS.length];
    const ida = await puntoLibre(PANEL);
    if (!ida) throw new Error(`no hay sitio libre en ${PANEL}`);
    await evaluar(`performance.mark('ida-${v + 1}')`);
    // Un doble toque se pierde a veces (dos toques demasiado seguidos de lo anterior): se repite
    // Acercarse es pasar de ×1,5 lo de antes: la vista de abrir es ×0,6 en la rama y ×1,0 en main
    const desde = await veces();
    for (let intento = 0; intento < 3 && await veces() < desde * 1.5; intento++) {
      await dobleToque(ida);
      await esperar(700);
    }
    if (await veces() < desde * 1.5) {
      const que = await evaluar(`(() => { const e = document.elementFromPoint(${ida.x}, ${ida.y});
        return e ? e.tagName + '.' + [...e.classList].join('.') + ' en ' + (e.closest('.panel')?.id || '-') : 'nada'; })()`);
      throw new Error(`no se acerca a ${PANEL} (toque en ${Math.round(ida.x)},${Math.round(ida.y)}: ${que}; ×${(await veces()).toFixed(2)})`);
    }
    await esperar(espera);
    const cerca = await veces();
    if (conMando) {
      const m = await unMando(PANEL);
      if (m) { await moverMando(m); await esperar(2500); }
    }
    const vuelta = await puntoLibre(PANEL);
    if (!vuelta) throw new Error(`no hay sitio libre en ${PANEL} ampliado`);
    const fotos = evaluar(`new Promise((fin) => {
      const t = [];
      const paso = (a) => { t.push(a); if (a - t[0] < 1100) requestAnimationFrame(paso); else fin(t.slice(1).map((x, i) => x - t[i])); };
      requestAnimationFrame(paso);
    })`);
    // Un doble toque se pierde a veces: se repite, cada intento con su marca (vuelta-N, vuelta-N.2…)
    for (let intento = 1; intento <= 3; intento++) {
      await evaluar(`performance.mark('vuelta-${v + 1}${intento > 1 ? '.' + intento : ''}')`);
      await dobleToque(vuelta);
      await esperar(200);
      if (await veces() < cerca - 0.05) break;
      if (intento > 1) console.log(`  (la vuelta ${v + 1} no arranca: otro doble toque)`);
    }
    const intervalos = await fotos;
    await esperar(600);
    const lejos = await veces();
    const peor = Math.max(...intervalos);
    resultados.push({ v: v + 1, panel: PANEL, espera, conMando, cerca, lejos, peor, intervalos });
    console.log(`vuelta ${v + 1} · ${PANEL} · ${espera} ms${conMando ? ' (con mando)' : ''}: ×${cerca.toFixed(2)} → ×${lejos.toFixed(2)} · ${intervalos.length} fotogramas · peor ${Math.round(peor)} ms · ${intervalos.filter(x => x > 25).length} de más de 25 ms`);
    await esperar(3500);
  }

  await nav.send('Tracing.end');
  await traza;
  await writeFile(TRAZA, JSON.stringify({ traceEvents: trozos }));
  await writeFile(TRAZA.replace(/\.json$/, '.vueltas.json'), JSON.stringify(resultados, null, 1));
  console.log(`traza: ${trozos.length} sucesos en ${TRAZA}`);
  console.log('\n--- contador ---\n' + await evaluar(`window.__synthContador.texto()`));
} finally {
  await nav.send('Target.closeTarget', { targetId }).catch(() => {});
  pag.close();
  nav.close();
}
