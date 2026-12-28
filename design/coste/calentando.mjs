#!/usr/bin/env node
// Lo que calienta el motor al girar la llave (utils/calentar.js), en la aplicación compilada: que no salga nada, que se corte y que luego suene lo que ha de sonar.
//   node design/coste/calentando.mjs [web=../../dist-app]     SOLO=<texto>, un caso
//   NAVEGADOR=chromium|firefox|webkit (WEBKIT=<su pw_run.sh>)  ·  ESCRITORIO=<perfil vacío>, Electron sin empaquetar  ·  CANALES=1, con las 16 salidas
// Con el PipeWire de design/multicanal/aplicacion/banco.sh, además, graba lo que llega a la tarjeta (TARJETA=tarjeta).
// Las copias se conocen por la ganancia que nace a cero y va derecha a la salida, que es la única. Lo que llega se mira en tres sitios: en las copias
// (ha de haber señal: si no, no se calienta nada), a la salida del Synthi y en la tarjeta.
// Que se paren se mira en el hilo del sonido, contando las veces que el navegador llama a cada copia: contando los «stop» en la página, WebKit no los
// daba, porque suelta el envoltorio del puerto y con él se va lo que se le había cambiado.
import { spawn } from 'node:child_process';
import { abrir } from '../tutoriales/servir.mjs';

const { NAVEGADOR = 'chromium', ESCRITORIO, CANALES, SOLO, BANCO, LDP, P, TARJETA = 'tarjeta' } = process.env;
const [web = '../../dist-app'] = process.argv.slice(2);
const espera = (ms) => new Promise(r => setTimeout(r, ms));

const ANTES = () => {
  if (window.__c) return;
  // En Chromium, cada `evaluate` cuenta como un toque, y la aplicación se cansa a los 4 s de esperar un sonido que nadie ha dejado sonar (`reanudar`):
  // con «Encender al abrir» no calentaba, y era de aquí. Vale el primer toque de verdad
  let tocado = false;
  for (const t of ['pointerdown', 'keydown']) window.addEventListener(t, (e) => { tocado ||= e.isTrusted; }, { capture: true });
  if (navigator.userActivation) Object.defineProperty(navigator.userActivation, 'hasBeenActive', { get: () => tocado });
  const c = window.__c = { nacen: 0, nombres: [], dentro: 0, sale: 0, contextos: [] }, conecta = AudioNode.prototype.connect, suelta = AudioNode.prototype.disconnect;
  let callada = null;
  const aCero = new WeakSet(), Gana = window.GainNode;
  window.GainNode = class GainNode extends Gana { constructor(ctx, o) { super(ctx, o); if (o?.gain === 0) aCero.add(this); } };
  const sondas = new Map();
  const sonda = (ctx, que) => {
    const k = sondas.get(ctx) ?? sondas.set(ctx, {}).get(ctx);
    if (k[que]) return k[que].entra;
    const entra = new ChannelSplitterNode(ctx, { numberOfOutputs: 16 }), suma = new GainNode(ctx), oye = new AnalyserNode(ctx, { fftSize: 32768 });
    for (let i = 0; i < 16; i++) conecta.call(entra, suma, i);
    conecta.call(suma, oye);
    k[que] = { entra, oye };
    return entra;
  };
  const pico = (oye) => { const b = new Float32Array(oye.fftSize); oye.getFloatTimeDomainData(b); let p = 0; for (const x of b) { const a = Math.abs(x); if (!(a <= p)) p = a; } return p; };
  setInterval(() => { for (const k of sondas.values()) for (const q of ['dentro', 'sale']) if (k[q]) { const p = pico(k[q].oye); if (!(p <= c[q])) c[q] = p; } }, 150);
  AudioNode.prototype.connect = function (a, ...r) {
    const v = conecta.call(this, a, ...r);
    if (a instanceof AudioDestinationNode) {
      if (aCero.has(this)) { callada = this; c.empieza = performance.now(); }
      conecta.call(this, sonda(this.context, 'sale'), ...(r.length ? [r[0]] : []));
    } else if (callada && a === callada) conecta.call(this, sonda(this.context, 'dentro'), ...(r.length ? [r[0]] : []));
    return v;
  };
  AudioNode.prototype.disconnect = function (...r) { if (this === callada && !r.length) { callada = null; c.acaba = performance.now(); } return suelta.apply(this, r); };
  // En el hilo del sonido, antes que ningún módulo: cada copia lleva su número y apunta sus vueltas; «calentando-cuenta» las dice
  const enElHilo = () => {
    const apunta = globalThis.registerProcessor.bind(globalThis), copias = [];
    globalThis.registerProcessor = (nombre, De) => apunta(nombre, class extends De {
      constructor(o) { super(o); const k = o?.processorOptions?.copiaNumero; if (k !== undefined) this.suCuenta = copias[k] = { nombre, vueltas: 0, acaba: false }; }
      process(...a) { const sigue = super.process(...a); if (this.suCuenta) { this.suCuenta.vueltas++; if (!sigue) this.suCuenta.acaba = true; } return sigue; }
    });
    apunta('calentando-cuenta', class extends AudioWorkletProcessor {
      constructor() { super(); this.port.onmessage = () => this.port.postMessage({ copias, bloque: currentFrame }); }
      process() { return true; }
    });
  };
  const delHilo = URL.createObjectURL(new Blob([`(${enElHilo})()`], { type: 'text/javascript' })), mete = AudioWorklet.prototype.addModule, puesto = new WeakMap();
  AudioWorklet.prototype.addModule = async function (...a) {
    if (!puesto.has(this)) puesto.set(this, mete.call(this, delHilo));
    await puesto.get(this);
    return mete.apply(this, a);
  };
  let cuenta = null;
  /** Lo que lleva cada copia: `{ nombre, vueltas, acaba }`. */
  window.__cuentaCopias = async () => {
    if (!cuenta) return { copias: [], bloque: 0 };
    return new Promise((r) => { cuenta.port.onmessage = (e) => r(e.data); cuenta.port.postMessage(0); });
  };
  const De = window.AudioWorkletNode;
  window.AudioWorkletNode = class AudioWorkletNode extends De {
    constructor(...a) {
      const suya = callada && a[0] === callada.context;
      super(a[0], a[1], suya ? { ...a[2], processorOptions: { ...a[2]?.processorOptions, copiaNumero: c.nacen } } : a[2]);
      if (!suya) return;
      cuenta ??= new De(a[0], 'calentando-cuenta');
      c.nacen++; c.nombres.push(a[1]);
    }
  };
  for (const t of ['pointerdown', 'keydown']) window.addEventListener(t, () => { if (callada) c.toque ??= performance.now(); }, { capture: true });
};

async function abre(alAbrir) {
  const almacen = { 'synthigme-encender-al-abrir': String(alAbrir) };
  if (!ESCRITORIO) return abrir({ web, antes: ANTES, almacen, gesto: true });
  const { _electron } = await import('playwright');
  const app = await _electron.launch({ args: ['.', '--no-sandbox', `--user-data-dir=${ESCRITORIO}`, '--enable-unsafe-swiftshader'] });
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
  const page = await app.firstWindow(), errores = [];
  const lista = () => page.waitForFunction(() => window._synthApp?.audioSettingsModal && !document.querySelector('.splash, #splash'), null, { timeout: 120000 });
  await lista();
  await page.evaluate((g) => { for (const [k, v] of Object.entries(g)) localStorage.setItem(k, v); }, { ...almacen, 'synthigme-telemetry-enabled': 'false', 'synthigme-invitacion-vista': 'true',
    'synthigme-restore-on-start': 'false', 'synthigme-language': 'es', 'synthigme-modo-trabajo': 'zoom', 'synthigme-output-mode': CANALES ? 'multichannel' : 'stereo' });
  await page.addInitScript(ANTES);
  page.on('pageerror', e => errores.push(e.stack || e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ServiceWorker/.test(m.text())) errores.push(m.text()); });
  await page.reload(); await lista(); await espera(3000);
  return { page, errores, cerrar: () => Promise.race([app.close(), espera(8000)]) };
}

/** Graba la tarjeta mientras dura `hacer`, y devuelve su pico. */
async function grabando(hacer) {
  if (!BANCO) { await hacer(); return null; }
  let n = 0, pico = 0, resto = Buffer.alloc(0);
  const g = spawn(`${P}/usr/bin/parec`, ['-d', `${TARJETA}.monitor`, '--format=float32le', '--latency-msec=50'], { env: { ...process.env, LD_LIBRARY_PATH: LDP }, stdio: ['ignore', 'pipe', 'inherit'] });
  g.stdout.on('data', (d) => { const b = Buffer.concat([resto, d]), k = b.length >> 2; for (let i = 0; i < k; i++) { const a = Math.abs(b.readFloatLE(4 * i)); if (!(a <= pico)) pico = a; } n += k; resto = b.subarray(4 * k); });
  await espera(400); await hacer(); await espera(300); g.kill(); await espera(50);
  return { pico, muestras: n };
}

const mira = (page) => page.evaluate(async () => {
  // Paradas: las que en medio segundo de sonido no dan ni una vuelta más
  const una = await window.__cuentaCopias(); await new Promise(r => setTimeout(r, 500)); const otra = await window.__cuentaCopias();
  const quietas = otra.copias.filter((k, i) => k.vueltas === una.copias[i]?.vueltas);
  const { contextos, ...c } = window.__c, r = { ...c, paradas: otra.bloque > una.bloque ? quietas.length : 0, acaban: otra.copias.filter(k => k.acaba).length, vueltas: otra.copias.map(k => k.vueltas), estado: window._synthApp.engine.audioCtx?.state, canales: window._synthApp.engine.physicalChannels, otro: !!window._synthApp._multicanal }; window.__c.dentro = window.__c.sale = 0; return r;
});
const empezada = (page) => page.waitForFunction(() => window.__c.empieza, null, { timeout: 20000, polling: 10 });
/** La llave, dentro de un toque de verdad en la pared. */
const llave = async (page) => {
  await page.evaluate(() => window.addEventListener('click', () => document.dispatchEvent(new CustomEvent('synth:alternarEncendido')), { once: true, capture: true }));
  await page.mouse.click(3, 360);
};
const sonido = async (page, id = 'ritmo') => {
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:sonidos')));
  await page.evaluate((s) => document.querySelector(`[data-sonido="${s}"]`).click(), id);
};
/** Un dedo en un mando de verdad, puesto y quitado. */
const mando = (page) => page.evaluate(() => { const k = [...document.querySelectorAll('.knob')].find(x => !x.closest('.pip-panel-preview')); const o = { bubbles: true, pointerId: 1, button: 0 }; k.dispatchEvent(new PointerEvent('pointerdown', o)); k.dispatchEvent(new PointerEvent('pointerup', o)); });

let mal = 0;
const di = (si, que, detalle) => { if (!si) mal++; console.log(`${si ? 'bien' : 'MAL '} · ${que} · ${detalle}`); };
const n = (x) => x === undefined ? '-' : x === 0 ? '0' : x.toPrecision(2);
const tarj = (g) => g ? `tarjeta ${n(g.pico)}${g.muestras ? '' : ' (NO HA GRABADO)'}` : 'tarjeta sin grabar';
// Con los 16 canales, el Synthi en reposo da 1e-10 (-200 dB) sin ninguna copia: es suyo
const nada = CANALES ? 2e-10 : 0;
const callado = (r, g) => r.sale <= nada && (!g || (g.pico <= nada && g.muestras > 0));
const cuenta = (r) => `motor ${r.estado}; nacen ${r.nacen}, se paran ${r.paradas} (${r.acaban} lo dicen; vueltas ${Math.min(...r.vueltas)}-${Math.max(...r.vueltas)}); duran ${r.acaba ? (r.acaba - r.empieza).toFixed(0) : 'SIN ACABAR'} ms${r.toque ? `, cortadas a ${(r.acaba - r.toque).toFixed(1)} ms del toque` : ''}; en las copias ${n(r.dentro)}, a la salida ${n(r.sale)}${r.nacen === r.paradas ? '' : ` · ${r.nombres}`}`;

async function suena(page, que) {
  await sonido(page); await espera(3500); await mira(page);
  const g = await grabando(() => espera(2500)), r = await mira(page);
  di(r.sale > 0.001 && (!g || g.pico > 0.001), `${que}: «ritmo» suena`, `a la salida ${n(r.sale)}, ${tarj(g)}`);
}
const corte = (que, alos, hacer) => [que, false, async (page) => {
  const g = await grabando(async () => { await llave(page); await empezada(page); await espera(alos); await hacer(page); await espera(600); }), r = await mira(page);
  di(r.nacen > 0 && r.paradas === r.nacen && r.acaba - r.empieza < 1950 && callado(r, g), que, `${cuenta(r)}, ${tarj(g)}`);
  await suena(page, que);
}];
const CASOS = [
  ['la llave, sin tocar', false, async (page) => {
    const g = await grabando(async () => { await llave(page); await empezada(page); await espera(2800); }), r = await mira(page);
    di(r.nacen === 14 && r.paradas === 14 && r.dentro > 0.01 && callado(r, g), 'la llave, sin tocar', `${cuenta(r)}, ${tarj(g)}${r.otro ? `, ${r.canales} canales` : ''}`);
    await suena(page, 'la llave, sin tocar');
    await llave(page); await espera(1500); await mira(page);
    const off = await grabando(() => espera(800));
    di(!off || off.pico === 0, 'se quita la llave', tarj(off));
    await llave(page); await espera(2500); await mira(page);
    const on = await grabando(() => espera(2500)), v = await mira(page);
    di(v.estado === 'running' && v.nacen === 14 && v.sale > 0.001 && (!on || on.pico > 0.001), 'y se vuelve a girar: no se repiten las copias, y sigue sonando', `nacen ${v.nacen}; a la salida ${n(v.sale)}, ${tarj(on)}`);
  }],
  // Lo que suena el Synthi en reposo, sin ninguna copia: con qué comparar lo que sale mientras calienta
  ['en reposo, sin copias', false, async (page) => {
    const g = await grabando(async () => { await page.evaluate(() => { document.addEventListener('synth:alternarEncendido', () => document.dispatchEvent(new CustomEvent('synth:userInteraction')), { once: true }); }); await llave(page); await espera(3800); }), r = await mira(page);
    di(r.nacen === 0 && r.estado === 'running', 'en reposo, sin copias', `motor ${r.estado}; nacen ${r.nacen}; a la salida ${n(r.sale)}, ${tarj(g)}`);
  }],
  corte('un mando a los 500 ms', 500, mando),
  corte('una tecla a los 1000 ms', 1000, (p) => p.keyboard.press('q')),
  corte('se abre un sonido a los 600 ms', 600, (p) => p.evaluate(() => document.dispatchEvent(new CustomEvent('synth:sonidos')))),
  corte('se quita la llave a los 400 ms', 400, async (p) => { await llave(p); await espera(900); await llave(p); await espera(500); }),
  ['encender al abrir, con un toque en la pared', true, async (page) => {
    const antes = await mira(page);
    const g = await grabando(async () => { await page.mouse.click(3, 360); await empezada(page); await espera(2800); }), r = await mira(page);
    di(r.nacen === 14 && r.paradas === 14 && callado(r, g), 'encender al abrir', `antes del toque, ${antes.estado} y ${antes.nacen} copias; ${cuenta(r)}, ${tarj(g)}`);
    await suena(page, 'encender al abrir');
  }]
];
for (const [que, alAbrir, hacer] of CASOS.filter(([q]) => !SOLO || q.includes(SOLO))) {
  let s;
  try {
    s = await abre(alAbrir);
    await Promise.race([hacer(s.page), espera(90000).then(() => { throw new Error('más de 90 s'); })]);
    const errores = s.errores.filter(e => !/ServiceWorker/.test(e));   // que el guion los tiene cortados
    di(!errores.length, `${que}: sin errores en la consola`, errores.slice(0, 2).join(' | ').slice(0, 300));
  } catch (e) { di(false, que, e.message.split('\n')[0].slice(0, 200)); } finally { await s?.cerrar(); }
}
console.log(mal ? `${mal} MAL` : 'todo bien');
process.exit(mal ? 1 : 0);
