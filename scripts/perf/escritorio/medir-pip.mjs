#!/usr/bin/env node
// Fluidez de la PiP en escritorio, Firefox del sistema frente a Chromium.
//
// Repite en el ordenador la batería de la tablet (scripts/perf/android/): con una ventana PiP
// abierta, mide los fotogramas por segundo mientras se arrastra la ventana y mientras se hace zoom
// con Ctrl+rueda.
//
// - Firefox: el del sistema (`firefox`), con un perfil limpio y manejado por WebDriver BiDi, que trae
//   de serie. No hace falta el Firefox de Playwright.
// - Chromium: el del sistema (/usr/bin/chromium, o $CHROMIUM) por Playwright, en ventana; si no lo
//   hay, el de Playwright (o el más nuevo de ~/.cache/ms-playwright si la versión no casa).
// - Sin Firefox en el sistema (o con FIREFOX=playwright), el de Playwright, también en ventana. En
//   una máquina sin pantalla, todo bajo xvfb-run.
// - VISTA=plana|mueble fija la vista general (sin ella, la que tenga la app por defecto).
//
// El gesto se genera dentro de la página, a 125 Hz y por reloj (la posición depende del tiempo
// transcurrido), como los gestos táctiles de la tablet. La entrada por el driver no sirve para
// esto: espera a que el navegador procese cada movimiento, así que el gesto se alarga justo en el
// navegador que va peor y las cifras dejan de ser comparables.
//
// El experimento «aislado» (paso 1 de ESTRATEGIA-PLATAFORMAS.md) oculta con visibility:hidden toda
// la vista principal, dejando visible solo la capa de las PiP. Si así sube mucho, el coste es la
// página entera y no el panel que se mueve.
//
// Uso:  node scripts/perf/escritorio/medir-pip.mjs [firefox|chromium|ambos] [repeticiones]
// Salida: tabla en consola y una fila por medida en resultados-AAAA-MM-DD.csv (junto a este fichero).

import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { existsSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../..');
const PUERTO_WEB = 8768;
const PUERTO_BIDI = 9333;
// Por defecto, lo publicado (docs/). Con WEB=src, el código sin compilar, para medir un cambio sin
// regenerar docs/ (que es publicar).
const URL_WEB = `http://127.0.0.1:${PUERTO_WEB}/${process.env.WEB === 'src' ? 'src' : 'docs'}/index.html?perf=1`;
const VENTANA = { width: 1600, height: 1000 };
const PANELES = ['panel-2', 'panel-5'];
const DURACION_GESTO_MS = 1500;
const VISTA = process.env.VISTA || null;

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------------------------
// Código que se evalúa dentro de la página (igual en los dos navegadores)

// Cuenta fotogramas con requestAnimationFrame mientras dura `fn` y devuelve fps y huecos.
const JS_MEDIR = `
window.__medirFotogramas = async (fn) => {
  const marcas = []; let activo = true;
  const tic = (t) => { if (!activo) return; marcas.push(t); requestAnimationFrame(tic); };
  requestAnimationFrame(tic);
  await new Promise(r => setTimeout(r, 50));
  const extra = await fn();
  activo = false;
  const huecos = []; let huecoMax = 0;
  for (let i = 1; i < marcas.length; i++) { const h = marcas[i] - marcas[i-1]; huecos.push(h); if (h > huecoMax) huecoMax = h; }
  huecos.sort((a, b) => a - b);
  const dur = marcas[marcas.length-1] - marcas[0];
  return { fps: +((marcas.length - 1) * 1000 / dur).toFixed(1), huecoMax: +huecoMax.toFixed(1),
    p95: +(huecos[Math.floor(huecos.length * 0.95)] ?? 0).toFixed(1), fotogramas: marcas.length - 1, ms: Math.round(dur), ...extra };
};

// Repite paso(t) a 125 Hz durante ms milisegundos, con t de 0 a 1 según el reloj.
window.__porReloj = (ms, paso) => new Promise((res) => {
  const t0 = performance.now(); let n = 0;
  const id = setInterval(() => {
    const t = Math.min(1, (performance.now() - t0) / ms);
    paso(t); n++;
    if (t >= 1) { clearInterval(id); res(n); }
  }, 8);
});

// Arrastre de la ventana PiP con el botón central sobre su contenido (en el modo sin marco no hay
// cabecera visible; el botón central siempre mueve la ventana, esté sobre lo que esté).
window.__arrastrarPip = async (panelId, dx, dy, ms) => {
  const pip = document.querySelector('.pip-container[data-panel-id="' + panelId + '"]');
  const c = pip.querySelector('.pip-content').getBoundingClientRect();
  const x0 = c.left + c.width / 2, y0 = c.top + c.height / 2;
  const blanco = document.elementFromPoint(x0, y0);
  const ev = (tipo, x, y, buttons) => new PointerEvent(tipo, { bubbles: true, cancelable: true, composed: true,
    pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 1, buttons, clientX: x, clientY: y });
  const antes = pip.getBoundingClientRect();
  blanco.dispatchEvent(ev('pointerdown', x0, y0, 4));
  let aMitad = null;
  const eventos = await window.__porReloj(ms, (t) => {
    blanco.dispatchEvent(ev('pointermove', x0 + dx * t, y0 + dy * t, 4));
    if (!aMitad && t >= 0.5) aMitad = pip.getBoundingClientRect();
  });
  blanco.dispatchEvent(ev('pointerup', x0 + dx, y0 + dy, 0));
  await new Promise(r => setTimeout(r, 100));
  const despues = pip.getBoundingClientRect();
  return { eventos, movido: Math.round(Math.hypot(despues.left - antes.left, despues.top - antes.top)),
    movidoMitad: Math.round(Math.hypot(aMitad.left - antes.left, aMitad.top - antes.top)) };
};

// Zoom de la PiP con Ctrl+rueda sobre su vista: deltaY cada 8 ms (negativo acerca). Si el
// navegador se atrasa, cada evento lleva el giro acumulado, como la rueda de verdad, y el zoom
// total es el mismo vaya como vaya.
window.__zoomPip = async (panelId, deltaY, ms) => {
  const pip = document.querySelector('.pip-container[data-panel-id="' + panelId + '"]');
  const vp = pip.querySelector('.pip-viewport');
  const r = vp.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const antes = pip.getBoundingClientRect().width;
  let ultimo = performance.now();
  const eventos = await window.__porReloj(ms, () => {
    const ahora = performance.now();
    const d = deltaY * (ahora - ultimo) / 8; ultimo = ahora;
    vp.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: d, deltaMode: 0, ctrlKey: true, clientX: x, clientY: y }));
  });
  await new Promise(r => setTimeout(r, 400));
  const despues = pip.getBoundingClientRect().width;
  return { eventos, escala: +(despues / antes).toFixed(2) };
};
'ok';
`;

// Variantes: CSS que se inyecta antes de medir, para ver cuánto pesa cada parte de la página o
// probar un arreglo sin tocar el código. Se eligen con MODOS=normal,aislado,… (por defecto, esos dos).
const MODOS = {
  normal: '',
  // Paso 1 de ESTRATEGIA-PLATAFORMAS.md: solo la capa de las PiP.
  aislado: '#viewportOuter{visibility:hidden!important} .pip-layer{visibility:visible}',
  // El indicador de grabación, oculto con opacity:0, tiene dos animaciones infinitas.
  'sin-grabacion': '.recording-overlay, .recording-overlay *{animation:none!important}',
  // Lo que cambia la PiP al empezar a arrastrarla (sombra animada y opacidad).
  'pip-sin-efectos': '.pip-container{transition:none!important; box-shadow:none!important; opacity:1!important}',
  // Partes de la vista principal, ocultas una a una para ver cuánto pesan.
  'sin-matrices-fondo': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .matrix{visibility:hidden!important}',
  'sin-fondos-svg': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .panel-inline-bg{visibility:hidden!important}',
  'sin-modulos-fondo': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .synth-module{visibility:hidden!important}',
  // Solo los pines puestos de las matrices de fondo: lo que daría un fondo de matriz pintado de una vez.
  'pines-sueltos-ocultos': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .matrix .pin-btn:not(.active){visibility:hidden!important}',
  // Contención: que Firefox pueda tratar cada panel o cada matriz por separado.
  'panel-contain': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportInner > .panel{contain:layout paint style!important}',
  'matriz-contain': '.recording-overlay, .recording-overlay *{animation:none!important} .matrix{contain:layout paint style!important}',
  // Bloques grandes de la vista principal, uno a uno.
  'sin-canvas-fondo': '.recording-overlay, .recording-overlay *{animation:none!important} #canvasBgLayer{visibility:hidden!important}',
  'sin-panel-3': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportInner > #panel-3{visibility:hidden!important}',
  'sin-panel-salida': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportInner > #panel-output{visibility:hidden!important}',
  'sin-paneles-1-2-4': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportInner > #panel-1, #viewportInner > #panel-2, #viewportInner > #panel-4{visibility:hidden!important}',
  'solo-matrices': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportInner > .panel:not(#panel-5):not(#panel-6), #canvasBgLayer{visibility:hidden!important}',
  // Sin matrices y además otra parte: qué vendría después de arreglar las matrices.
  'sin-matrices-ni-svg': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .matrix{visibility:hidden!important} #viewportOuter .panel-inline-bg{visibility:hidden!important}',
  'sin-matrices-ni-modulos': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .matrix{visibility:hidden!important} #viewportOuter .synth-module{visibility:hidden!important}',
  'sin-matrices-ni-svg-ni-modulos': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .matrix{visibility:hidden!important} #viewportOuter .panel-inline-bg, #viewportOuter .synth-module{visibility:hidden!important}',
  // Con display:none los nodos dejan de existir para el pintado (visibility:hidden los deja y
  // Firefox los sigue recorriendo): estima lo que se ganaría quitándolos de verdad.
  'matrices-fuera': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .matrix{display:none!important}',
  'pines-sueltos-fuera': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .matrix .pin-btn:not(.active){display:none!important}',
  'matrices-y-svg-fuera': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .matrix, #viewportOuter .panel-inline-bg{display:none!important}',
  // Tras la matriz ligera y los fondos 5 y 6 como imagen: lo que queda en la vista principal.
  'svg-en-linea-fuera': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .panel-inline-bg svg{display:none!important}',
  'modulos-fuera': '.recording-overlay, .recording-overlay *{animation:none!important} #viewportOuter .synth-module{display:none!important}',
  // Vista de mueble (VISTA=mueble): qué pesa además de los paneles. Los paneles 5, 6 y de salida
  // van en el pupitre, con perspectiva 3D; las tres piezas del mueble son <img> de SVG.
  'mueble-sin-3d': 'body.vista-mueble #viewportInner > *{transform:none!important}',
  // Arreglos posibles del 3D: capa activa con will-change, o contención del pintado.
  'mueble-3d-will-change': 'body.vista-mueble #viewportInner > :is(#panel-5, #panel-6, #panel-output, .mueble-pupitre, .mueble-reposabrazos){will-change:transform}',
  'mueble-3d-contain': 'body.vista-mueble #viewportInner > :is(#panel-5, #panel-6, #panel-output){contain:strict}',
  // Sin 3D y sin módulos: cuánto queda.
  'mueble-sin-3d-ni-modulos': 'body.vista-mueble #viewportInner > *{transform:none!important} #viewportOuter .synth-module{display:none!important}',
  'mueble-sin-backface': 'body.vista-mueble #viewportInner > *{backface-visibility:visible!important}',
  'mueble-piezas-fuera': 'body.vista-mueble #viewportInner > .mueble-pieza{display:none!important}',
  'mueble-pupitre-fuera': 'body.vista-mueble #viewportInner > :is(#panel-5, #panel-6, #panel-output){display:none!important}',
  // Por separado: la opacidad 0,95 al arrastrar, y las sombras (de la PiP y de su marco).
  'pip-sin-opacidad': '.pip-container{opacity:1!important}',
  'pip-sin-sombra-marco': '.pip-container, .pip-marco{box-shadow:none!important; transition:none!important}',
  'pip-sin-sombras': '.pip-container, .pip-marco{box-shadow:none!important; opacity:1!important; transition:none!important}',
  'mueble-sin-3d': 'body.vista-mueble #viewportInner > *{transform:none!important}',
  'mueble-lienzo-fuera': 'body.vista-mueble #viewportInner > canvas.mueble-pupitre{display:none!important}',
  'mueble-solo-lienzo-3d': 'body.vista-mueble #viewportInner > :not(canvas.mueble-pupitre){transform:none!important}',
  'mueble-ocultos-planos': 'body.vista-mueble #viewportInner > .panel.en-lienzo{transform:none!important}',
  // El velo de la luz del armario fuera (ui/muebleView.js)
  'mueble-sin-luz': 'body.vista-mueble #viewportInner > .mueble-luz{display:none!important}',
  'mueble-armario-fuera': 'body.vista-mueble #viewportInner > :is(#panel-1, #panel-2, #panel-3, #panel-4){display:none!important}',
  // Filtros: los interruptores (toggle-switch.svg, en línea) llevan dos filtros SVG de sombra cada
  // uno, y las agujas de los voltímetros un drop-shadow. La propiedad CSS anula el atributo.
  'sin-filtros-svg': '#viewportOuter svg [filter]{filter:none!important}',
  'mueble-sin-3d-ni-filtros': 'body.vista-mueble #viewportInner > *{transform:none!important} #viewportOuter svg [filter], #viewportOuter .voltmeter__needle{filter:none!important}',
  'sin-filtros': '#viewportOuter svg [filter], #viewportOuter .voltmeter__needle{filter:none!important}',
  // Desde el 12-dic-2026 los interruptores son dos <img> (tuerca y palanca) con la sombra dentro del
  // SVG. Esta variante los quita del todo, para ver cuánto pesan aún como imagen.
  'interruptores-fuera': '#viewportOuter .toggle-svg-container{display:none!important}',
  // El modo de rendimiento que ya trae la app (body.render-performance).
  rendimiento: '__clase:render-performance'
};

const jsPreparar = (panelId, modo) => `(async () => {
  window.__synthPipDebug.closeAll();
  // Esperar a que acabe la animación de cierre: abrir encima de ella no abre nada.
  for (let i = 0; i < 50 && document.querySelector('.pip-container'); i++) await new Promise(r => setTimeout(r, 100));
  await new Promise(r => setTimeout(r, 300));
  document.getElementById('__aislar')?.remove();
  document.body.classList.remove('render-performance');
  window.__synthPipDebug.open(${JSON.stringify(panelId)});
  let pip = null;
  for (let i = 0; i < 50 && !pip; i++) {
    await new Promise(r => setTimeout(r, 100));
    pip = document.querySelector('.pip-container[data-panel-id=${JSON.stringify(panelId)}]:not(.pip-container--animating)');
  }
  if (!pip) throw new Error('No se abrió la PiP de ${panelId} en 5 s');
  await new Promise(r => setTimeout(r, 700));
  const css = ${JSON.stringify(MODOS[modo] ?? null)};
  if (css === null) throw new Error('Modo desconocido: ${modo}');
  if (css.startsWith('__clase:')) document.body.classList.add(css.slice(8));
  else if (css) {
    const s = document.createElement('style'); s.id = '__aislar';
    s.textContent = css;
    document.head.appendChild(s);
  }
  await new Promise(r => setTimeout(r, 500));
  const r = pip.getBoundingClientRect();
  return JSON.stringify({
    pip: { x: r.left, y: r.top, w: r.width, h: r.height },
    nodos: document.getElementsByTagName('*').length,
    dpr: devicePixelRatio, ventana: [innerWidth, innerHeight]
  });
})()`;

const jsGesto = (expr) => `window.__medirFotogramas(() => ${expr}).then(r => JSON.stringify(r))`;

// ---------------------------------------------------------------------------------------------
// Firefox por WebDriver BiDi

// Con PERFIL_FIREFOX=<fichero.json>, Firefox arranca con su perfilador y lo vuelca al cerrarse. Se
// abre en https://profiler.firefox.com («Load a profile from file»). Cada medida queda marcada con
// performance.measure (pista «UserTiming») para encontrarla.
function entornoPerfilador() {
  if (!process.env.PERFIL_FIREFOX) return {};
  return {
    MOZ_PROFILER_STARTUP: '1',
    MOZ_PROFILER_SHUTDOWN: path.resolve(process.env.PERFIL_FIREFOX),
    MOZ_PROFILER_STARTUP_INTERVAL: '1',
    MOZ_PROFILER_STARTUP_ENTRIES: '134217728',
    MOZ_PROFILER_STARTUP_FILTERS: 'GeckoMain,Compositor,Renderer,RenderBackend,SceneBuilder,WRWorker,WRSceneBuilder,Paint',
    MOZ_PROFILER_STARTUP_FEATURES: 'js,stackwalk,cpu,markers,screenshots'
  };
}

class FirefoxBidi {
  async abrir() {
    this.perfil = path.join(os.homedir(), 'trabajo/SynthiGME-web/firefox-perfil');
    await fs.rm(this.perfil, { recursive: true, force: true });
    await fs.mkdir(this.perfil, { recursive: true });
    await fs.writeFile(path.join(this.perfil, 'user.js'), [
      'user_pref("browser.shell.checkDefaultBrowser", false);',
      'user_pref("browser.aboutwelcome.enabled", false);',
      'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
      'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
      'user_pref("browser.startup.homepage_override.mstone", "ignore");',
      'user_pref("browser.tabs.warnOnClose", false);',
      // Preferencias extra para experimentos: FIREFOX_PREFS='nombre=valor;nombre=valor'.
      ...(process.env.FIREFOX_PREFS || '').split(';').filter(Boolean).map((par) => {
        const [k, v] = par.split('=');
        return `user_pref(${JSON.stringify(k.trim())}, ${/^(true|false|-?\d+)$/.test(v.trim()) ? v.trim() : JSON.stringify(v.trim())});`;
      }),
      ''
    ].join('\n'));
    this.proc = spawn('firefox', ['--new-instance', '--profile', this.perfil,
      `--remote-debugging-port=${PUERTO_BIDI}`, `--width=${VENTANA.width}`, `--height=${VENTANA.height + 90}`, 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, ...entornoPerfilador() } });
    this.proc.stderr.on('data', () => {});
    const inicio = Date.now();
    while (true) {
      try {
        this.ws = await new Promise((res, rej) => {
          const ws = new WebSocket(`ws://127.0.0.1:${PUERTO_BIDI}/session`);
          ws.onopen = () => res(ws); ws.onerror = rej;
        });
        break;
      } catch {
        if (Date.now() - inicio > 30000) throw new Error('Firefox no abrió el puerto BiDi en 30 s');
        await espera(300);
      }
    }
    this.id = 0; this.pendientes = new Map();
    this.ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pendientes.has(m.id)) {
        const { res, rej } = this.pendientes.get(m.id); this.pendientes.delete(m.id);
        if (m.type === 'error') rej(new Error(`${m.error}: ${m.message}`)); else res(m.result);
      }
    };
    const s = await this.enviar('session.new', { capabilities: {} });
    this.version = `Firefox ${s.capabilities.browserVersion}`;
    const arbol = await this.enviar('browsingContext.getTree', {});
    this.ctx = arbol.contexts[0].context;
  }
  enviar(method, params) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pendientes.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async ir(url) {
    await this.enviar('browsingContext.navigate', { context: this.ctx, url, wait: 'complete' });
    await this.enviar('browsingContext.setViewport', { context: this.ctx, viewport: VENTANA });
  }
  async evaluar(expr) {
    const r = await this.enviar('script.evaluate', { expression: expr, target: { context: this.ctx }, awaitPromise: true, resultOwnership: 'none' });
    if (r.type === 'exception') throw new Error(r.exceptionDetails.text);
    return r.result.value;
  }
  async esperarA(expr, ms = 60000) {
    const inicio = Date.now();
    while (!(await this.evaluar(`!!(${expr})`))) {
      if (Date.now() - inicio > ms) throw new Error(`Tiempo agotado esperando ${expr}`);
      await espera(250);
    }
  }
  async cerrar() {
    try { await this.enviar('browser.close', {}); } catch { /* se cierra solo */ }
    try { this.ws.close(); } catch { /* nada */ }
    // Con el perfilador, Firefox tarda en salir porque vuelca el perfil: se le deja hasta 2 min.
    const limite = Date.now() + (process.env.PERFIL_FIREFOX ? 120000 : 1000);
    while (this.proc.exitCode === null && Date.now() < limite) await espera(250);
    if (this.proc.exitCode === null) {
      if (process.env.PERFIL_FIREFOX) console.error('Firefox no salió a tiempo: el perfil puede no estar completo');
      this.proc.kill('SIGTERM');
    }
    await espera(500);
    await fs.rm(this.perfil, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------------------------
// Firefox por Playwright: cuando no hay Firefox en el sistema (o con FIREFOX=playwright).

class FirefoxPw {
  async abrir() {
    const { firefox } = await import('playwright');
    const prefs = {};
    for (const par of (process.env.FIREFOX_PREFS || '').split(';').filter(Boolean)) {
      const [k, v] = par.split('=').map((x) => x.trim());
      prefs[k] = /^(true|false)$/.test(v) ? v === 'true' : /^-?\d+$/.test(v) ? Number(v) : v;
    }
    this.browser = await firefox.launch({ headless: false, firefoxUserPrefs: prefs, env: { ...process.env, ...entornoPerfilador() } });
    this.version = `Firefox ${this.browser.version()} (Playwright)`;
    const ctx = await this.browser.newContext({ viewport: VENTANA, serviceWorkers: 'block' });
    this.page = await ctx.newPage();
  }
  async ir(url) { await this.page.goto(url, { waitUntil: 'load' }); }
  async evaluar(expr) { return this.page.evaluate(expr); }
  async esperarA(expr, ms = 60000) { await this.page.waitForFunction(expr, null, { timeout: ms }); }
  async cerrar() { await this.browser.close(); }
}

async function hayFirefoxDelSistema() {
  if (process.env.FIREFOX === 'playwright') return false;
  for (const dir of (process.env.PATH || '').split(':')) {
    if (await fs.access(path.join(dir, 'firefox')).then(() => true, () => false)) return true;
  }
  return false;
}

// El Chromium de Playwright; si la versión que espera la librería no está descargada, el más nuevo
// que haya en ~/.cache/ms-playwright (en ventana hace falta el completo, no el headless shell).
function chromiumDeCache(chromium) {
  try { if (existsSync(chromium.executablePath())) return undefined; } catch { /* no está */ }
  const cache = path.join(os.homedir(), '.cache/ms-playwright');
  if (!existsSync(cache)) return undefined;
  for (const d of readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()) {
    const exe = path.join(cache, d, 'chrome-linux64/chrome');
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

// ---------------------------------------------------------------------------------------------
// Chromium por Playwright

class ChromiumPw {
  async abrir() {
    const { chromium } = await import('playwright');
    // El Chromium del sistema si lo hay (como con Firefox); si no, el de Playwright.
    const sistema = process.env.CHROMIUM || '/usr/bin/chromium';
    const executablePath = await fs.access(sistema).then(() => sistema, () => chromiumDeCache(chromium));
    this.browser = await chromium.launch({ headless: false, executablePath, args: ['--autoplay-policy=no-user-gesture-required'] });
    this.version = `Chromium ${this.browser.version()}`;
    // Sin service worker: al instalarse recarga la página a mitad de la preparación.
    const ctx = await this.browser.newContext({ viewport: VENTANA, serviceWorkers: 'block' });
    this.page = await ctx.newPage();
  }
  async ir(url) { await this.page.goto(url, { waitUntil: 'load' }); }
  async evaluar(expr) { return this.page.evaluate(expr); }
  async esperarA(expr, ms = 60000) {
    try { await this.page.waitForFunction(expr, null, { timeout: ms }); } catch (e) {
      if (!/context was destroyed/.test(e.message)) throw e;
      await this.page.waitForLoadState('load');
      await this.page.waitForFunction(expr, null, { timeout: ms });
    }
  }
  async cerrar() { await this.browser.close(); }
}

// ---------------------------------------------------------------------------------------------

async function ronda(nav, repeticiones, filas) {
  // El perfil es nuevo cada vez: sin esto sale el diálogo de consentimiento de los informes, que
  // queda encima de todo y falsea la medida. Se contesta que no y se recarga.
  await nav.ir(URL_WEB);
  await nav.evaluar(`(() => { localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-invitacion-vista', 'true');${VISTA ? ` localStorage.setItem('synthigme-vista-general', ${JSON.stringify(VISTA)});` : ''} return 'ok'; })()`);
  await nav.ir(URL_WEB);
  await nav.esperarA('window.__synthPerf && window.__synthPipDebug && !document.getElementById("splash")');
  await nav.evaluar(JS_MEDIR);
  await espera(2500);
  const dialogo = await nav.evaluar(`document.querySelector('.confirm-dialog-overlay--visible')?.innerText?.slice(0, 120) ?? ''`);
  if (dialogo) throw new Error(`Hay un diálogo abierto encima de la página: «${dialogo}»`);
  let n = 0;
  const medir = async (expr) => {
    const marca = `medida-${++n}`;
    await nav.evaluar(`performance.mark('${marca}') && 'ok'`);
    const r = JSON.parse(await nav.evaluar(jsGesto(expr)));
    await nav.evaluar(`performance.measure('${marca}: ' + ${JSON.stringify(expr.slice(0, 60))}, '${marca}') && 'ok'`);
    return r;
  };

  const reposo = await medir('new Promise(r => setTimeout(() => r({}), 2000))');
  console.log(`${nav.version}  reposo sin PiP: ${reposo.fps} fps`);
  filas.push({ navegador: nav.version, panel: '-', modo: 'normal', gesto: 'reposo', rep: 1, ...reposo });

  const D = DURACION_GESTO_MS;
  const modos = (process.env.MODOS || 'normal,aislado').split(',');
  const paneles = process.env.PANELES ? process.env.PANELES.split(',') : PANELES;
  for (const modo of modos) {
    for (const panel of paneles) {
      const info = JSON.parse(await nav.evaluar(jsPreparar(panel, modo)));
      console.log(`  ${panel} ${modo}: PiP ${Math.round(info.pip.w)}×${Math.round(info.pip.h)} en (${Math.round(info.pip.x)}, ${Math.round(info.pip.y)}), ${info.nodos} nodos, dpr ${info.dpr}, ventana ${info.ventana.join('×')}`);
      const p = JSON.stringify(panel);
      const quieto = await medir('new Promise(r => setTimeout(() => r({}), 2000))');
      filas.push({ navegador: nav.version, panel, modo, gesto: 'reposo-pip', rep: 1, ...quieto });
      console.log(`    reposo con la PiP: ${quieto.fps} fps`);
      for (let rep = 1; rep <= repeticiones; rep++) {
        // Arrastre: 1,5 s hacia abajo a la derecha y 1,5 s de vuelta, como en la tablet.
        const a1 = await medir(`window.__arrastrarPip(${p}, 500, 250, ${D})`);
        const a2 = await medir(`window.__arrastrarPip(${p}, -500, -250, ${D})`);
        // Zoom: Ctrl+rueda sobre la vista de la PiP, acercar y alejar.
        const z1 = await medir(`window.__zoomPip(${p}, -3, ${D})`);
        await espera(600);
        const z2 = await medir(`window.__zoomPip(${p}, 3, ${D})`);
        await espera(600);
        // Sin comprobar que la PiP se movió y cambió de tamaño, la medida no vale.
        if (a1.movido < 400 || a1.movidoMitad < 150) throw new Error(`El arrastre no movió la PiP: ${JSON.stringify(a1)}`);
        if (z1.escala < 1.1 || z2.escala > 0.95) throw new Error(`El zoom no cambió la PiP: ${z1.escala} / ${z2.escala}`);
        for (const [gesto, r] of [['arrastre-ida', a1], ['arrastre-vuelta', a2], ['zoom-acercar', z1], ['zoom-alejar', z2]]) {
          filas.push({ navegador: nav.version, panel, modo, gesto, rep, ...r });
        }
        console.log(`    rep ${rep}: arrastre ${a1.fps}/${a2.fps} fps (hueco máx ${Math.max(a1.huecoMax, a2.huecoMax)} ms, ${a1.eventos} eventos, movida ${a1.movido} px), `
          + `zoom ${z1.fps}/${z2.fps} fps (hueco máx ${Math.max(z1.huecoMax, z2.huecoMax)} ms, ×${z1.escala}/×${z2.escala})`);
      }
    }
  }
  await nav.evaluar(`(() => { document.getElementById('__aislar')?.remove(); document.body.classList.remove('render-performance'); window.__synthPipDebug.closeAll(); return 'ok'; })()`);
}

function arrancarServidor() {
  return spawn('npx', ['http-server', '-p', String(PUERTO_WEB), '-c-1', '-s'], { cwd: rootDir, stdio: 'ignore' });
}

async function main() {
  const cual = process.argv[2] || 'ambos';
  const repeticiones = Number(process.argv[3] || 3);
  const navs = cual === 'ambos' ? ['firefox', 'chromium'] : [cual];
  const servidor = arrancarServidor();
  const filas = [];
  try {
    const inicio = Date.now();
    while (true) {
      try { if ((await fetch(URL_WEB)).ok) break; } catch { /* aún no */ }
      if (Date.now() - inicio > 15000) throw new Error('El servidor web no arrancó');
      await espera(250);
    }
    for (const nombre of navs) {
      const nav = nombre === 'firefox' ? ((await hayFirefoxDelSistema()) ? new FirefoxBidi() : new FirefoxPw()) : new ChromiumPw();
      await nav.abrir();
      const filasNav = [];
      try { await ronda(nav, repeticiones, filasNav); } finally {
        await nav.cerrar();
        filas.push(...filasNav);
        await guardar(filasNav);
      }
    }
  } finally {
    servidor.kill('SIGTERM');
  }
  resumir(filas);
}

// Se guarda al acabar cada navegador, para no perder lo medido si el siguiente falla.
async function guardar(filas) {
  if (!filas.length) return;
  const fecha = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  const csv = path.join(__dirname, `resultados-${fecha}.csv`);
  const cab = 'navegador,panel,modo,gesto,rep,fps,huecoMax,p95,fotogramas,ms,eventos,vista';
  let previo = '';
  try { previo = await fs.readFile(csv, 'utf8'); } catch { /* nuevo */ }
  const lineas = filas.map((f) => [f.navegador, f.panel, f.modo, f.gesto, f.rep, f.fps, f.huecoMax, f.p95, f.fotogramas, f.ms, f.eventos ?? '', VISTA ?? ''].join(','));
  await fs.writeFile(csv, (previo || `${cab}\n`) + lineas.join('\n') + '\n');
  console.log(`Guardado en ${path.relative(rootDir, csv)}`);
}

// Resumen: mediana de fps por navegador, panel, modo y tipo de gesto.
function resumir(filas) {
  const grupos = new Map();
  for (const f of filas) {
    const k = `${f.navegador}|${f.panel}|${f.modo}|${f.gesto.split('-')[0]}`;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(f);
  }
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  console.table([...grupos].map(([k, g]) => {
    const [navegador, panel, modo, gesto] = k.split('|');
    return { navegador, panel, modo, gesto, fps: med(g.map((f) => f.fps)), huecoMax: Math.max(...g.map((f) => f.huecoMax)), ms: med(g.map((f) => f.ms)), n: g.length };
  }));
}

main().catch((e) => { console.error('[medir-pip] Error:', e); process.exitCode = 1; });
