/**
 * Lo que tardan los mandos en llegar al moverlos a mano está en un solo sitio (configs/suavizado.js): con un número por
 * módulo, el filtro y el pan de las salidas tardaban 920 ms y nadie lo veía.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { SUAVIZADO_MANDO_S, suavizadoSegunLlegan } from '../../src/assets/js/configs/suavizado.js';

const JS = new URL('../../src/assets/js/', import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, JS), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const ficheros = (carpeta) => readdirSync(new URL(carpeta, JS)).filter(f => f.endsWith('.js')).map(f => carpeta + f);

/** Los que no son un mando de estos: la palanca del joystick (medida aparte), los teclados, el secuenciador y el ancho de pulso. */
const APARTE = {
  'configs/modules/joystick.config.js': ['position'],
  'configs/modules/keyboard.config.js': ['level'],
  'configs/modules/sequencer.config.js': ['outputLevel'],
  'configs/modules/oscillator.config.js': ['smoothingTime'],
  'modules/joystick.js': ['position'],
  'modules/keyboard.js': ['level'],
  'panelAssembler.js': ['level']
};

/** Los tiempos de suavizado de un fichero: [nombre, lo escrito]. */
function tiempos(codigo) {
  const salen = [...codigo.matchAll(/ramps:\s*\{([^{}]*)\}/g)].flatMap(([, dentro]) => [...dentro.matchAll(/(\w+):\s*([^,\n}]+)/g)].map(([, k, v]) => [k, v.trim()]));
  for (const [, k, v] of codigo.matchAll(/(\w*[sS]moothingTime|knobSmoothingMs):\s*([^,\n}]+)/g)) salen.push([k, v.trim()]);
  for (const [, k, v] of codigo.matchAll(/[rR]amps\w*\??\.(\w+)\s*(?:\?\?|\|\|)\s*([\w.]+)/g)) salen.push([k, v]);
  return salen;
}

describe('El suavizado de los mandos', () => {
  it('son 15 ms: el 99 % a los 69', () => {
    assert.equal(SUAVIZADO_MANDO_S, 0.015);
  });

  it('está en un solo sitio: ninguna configuración ni módulo lleva otro número', () => {
    const otros = []; let comunes = 0;
    for (const f of [...ficheros('configs/modules/'), ...ficheros('modules/'), 'panelAssembler.js']) {
      for (const [nombre, valor] of tiempos(leer(f))) {
        if (valor.includes('SUAVIZADO_MANDO_S')) comunes++;
        else if (/\d/.test(valor) && !APARTE[f]?.includes(nombre)) otros.push(`${f}: ${nombre} ${valor}`);
      }
    }
    assert.deepEqual(otros, []);
    assert.ok(comunes >= 25, `solo se han encontrado ${comunes}`);
  });

  it('los canales de salida tampoco lo llevan escrito al moverlos, ni por OSC', () => {
    for (const f of ['modules/outputChannel.js', 'osc/oscOutputChannelSync.js', 'core/engine.js']) {
      const llamadas = [...leer(f).matchAll(/setOutput(?:Level|Filter|Pan)\([^\n]*/g)].map(([x]) => x);
      assert.ok(llamadas.length >= 3, f);
      for (const x of llamadas) assert.doesNotMatch(x, /ramp\s*[:=]\s*(?:\d|AUDIO_CONSTANTS)/, f);
    }
  });
});

describe('El corte de un filtro, que da nota si oscila', () => {
  const llegando = (huecos) => { let t = 0; const cual = suavizadoSegunLlegan(() => t); return huecos.map(h => { t += h; return cual(); }); };

  it('un valor suelto y el ratón, lo de todos', () => {
    assert.deepEqual(llegando([5000, 17, 17, 16, 2000, 0]), Array(6).fill(SUAVIZADO_MANDO_S));
  });

  it('si llegan despacio, se alarga para no pararse en cada uno', () => {
    assert.deepEqual(llegando([5000, 79, 100, 500]), [SUAVIZADO_MANDO_S, 0.0395, 0.05, SUAVIZADO_MANDO_S]);
  });
});

/** Los que suavizan dentro de su worklet: el número les llega por las opciones que les pasa su módulo. */
describe('El suavizado de los que lo hacen en su worklet', () => {
  const FS = 48000, B = 128, registrados = {}, creados = [];
  globalThis.sampleRate = FS;
  globalThis.currentTime = 0;
  globalThis.AudioWorkletProcessor ??= class { constructor() { this.port = { onmessage: null, postMessage() {} }; } };
  globalThis.registerProcessor = (nombre, clase) => { registrados[nombre] = clase; };
  const nodo = () => ({ gain: { value: 1 }, connect() {}, disconnect() {} });
  const motor = { audioCtx: { currentTime: 0, sampleRate: FS, createGain: nodo }, workletReady: true };
  const CASOS = {
    'echo-adl': { fichero: 'echoADL', clase: 'EchoADLModule', mensajes: ['setDelay', 'setMix', 'setFeedback'], entradas: 1, salidas: 1 },
    'slew-limiter': { fichero: 'slewLimiter', clase: 'SlewLimiterModule', mensajes: ['setRate'], entradas: 1, salidas: 1 },
    'envelope-follower': { fichero: 'envelopeFollower', clase: 'EnvelopeFollowerModule', mensajes: ['setLevel'], entradas: 1, salidas: 1 },
    'envelope-shaper': { fichero: 'envelopeShaper', clase: 'EnvelopeShaperModule', mensajes: ['setEnvelopeLevel', 'setSignalLevel'], entradas: 8, salidas: 2 }
  };
  /** El valor suavizado de ese mando. */
  const YA = { setDelay: p => p._smooth.delay, setMix: p => p._smooth.mix, setFeedback: p => p._smooth.feedback, setRate: p => p._smooth, setLevel: p => p._smooth,
    setEnvelopeLevel: p => p.nivelEnvYa, setSignalLevel: p => p.nivelSenalYa };

  /** Un procesador con las opciones que le da su módulo de verdad. */
  async function deSuModulo(nombre) {
    const { fichero, clase } = CASOS[nombre], antes = globalThis.AudioWorkletNode;
    await import(`../../src/assets/js/worklets/${fichero}.worklet.js`);
    const modulo = (await import(`../../src/assets/js/modules/${fichero}.js`))[clase];
    creados.length = 0;
    globalThis.AudioWorkletNode = class { constructor(_, cual, o) { Object.assign(this, nodo(), { parameters: new Map(), port: { postMessage() {} } }); creados.push([cual, o]); } };
    try { new modulo(motor, 'prueba').start(); } finally { globalThis.AudioWorkletNode = antes; }
    assert.equal(creados[0]?.[0], nombre);
    return new registrados[nombre](creados[0][1]);
  }
  function corre(p, nombre, n, entrada) {
    const { entradas, salidas } = CASOS[nombre], sale = Array.from({ length: salidas }, () => new Float32Array(n));
    for (let i = 0; i < n; i += B) {
      const o = sale.map(() => [new Float32Array(B)]);
      p.process(Array.from({ length: entradas }, (_, k) => entrada?.[k] ? [Float32Array.from({ length: B }, (_, j) => entrada[k](i + j))] : []), o, { delayCV: [0], mixCV: [0], level: [1], slewCV: [0] });
      sale.forEach((s, k) => s.set(o[k][0], i));
    }
    return sale;
  }

  for (const [nombre, { fichero, mensajes }] of Object.entries(CASOS)) for (const type of mensajes) {
    it(`${nombre}, ${type}: el 63 % a los 15 ms, y de golpe al cargar un patch`, async () => {
      const p = await deSuModulo(nombre), n = 6 * B, ya = YA[type];   // seis bloques, 16 ms
      p.port.onmessage({ data: { type, value: 1, deGolpe: true } });
      corre(p, nombre, B);
      const de = ya(p);
      p.port.onmessage({ data: { type, value: 4, deGolpe: true } });
      corre(p, nombre, B);
      const a = ya(p);
      p.port.onmessage({ data: { type, value: 1, deGolpe: true } });
      corre(p, nombre, B);
      assert.equal(ya(p), de, 'de golpe');
      p.port.onmessage({ data: { type, value: 4 } });
      corre(p, nombre, n);
      const camino = (ya(p) - de) / (a - de);
      assert.ok(Math.abs(camino - (1 - Math.exp(-n / FS / SUAVIZADO_MANDO_S))) < 1e-3, `lleva ${camino}`);
    });
  }

  for (const [nombre, { mensajes }] of Object.entries(CASOS)) for (const type of mensajes) {
    it(`${nombre}, ${type}: si no lo mueve una mano, en 5 ms, y la que venga detrás va suave`, async () => {
      const p = await deSuModulo(nombre), ya = YA[type];
      const poner = (value, deGolpe) => p.port.onmessage({ data: { type, value, deGolpe } });
      poner(4, true); corre(p, nombre, B); const a = ya(p);
      poner(1, true); corre(p, nombre, B); const de = ya(p);
      poner(4, 'momento'); corre(p, nombre, 2 * B);
      assert.ok((ya(p) - de) / (a - de) > 0.98, `lleva ${(ya(p) - de) / (a - de)}`);
      corre(p, nombre, 6 * B); poner(1); corre(p, nombre, 2 * B);
      assert.ok((ya(p) - de) / (a - de) > 0.6);
    });
  }

  it('los worklets no llevan un número suyo: sin el de la configuración, de golpe', () => {
    for (const { fichero } of Object.values(CASOS)) {
      for (const [, v] of leer(`worklets/${fichero}.worklet.js`).matchAll(/knobSmoothingMs:\s*([\d.]+)/g)) assert.equal(v, '0', fichero);
    }
  });

  it('un golpe de envolvente no pierde filo: el suavizado de los niveles no toca el ataque', async () => {
    const golpe = async (ramps) => {
      const p = await deSuModulo('envelope-shaper');
      if (ramps) p.aNivelEnv = p.aNivelSenal = 1;
      for (const [type, value] of [['setEnvelopeLevel', 5], ['setSignalLevel', 10], ['setAttack', 0], ['setSustain', 10]]) p.port.onmessage({ data: { type, value, deGolpe: true } });
      corre(p, 'envelope-shaper', B);
      p.port.onmessage({ data: { type: 'gate', value: true } });
      return corre(p, 'envelope-shaper', 20 * B, [(i) => 0.2 * Math.sin(i / 7)]);
    };
    const [env, sale] = await golpe(), [envSin, saleSin] = await golpe(true);
    assert.ok(Math.max(...env) > 0.5 && Math.max(...sale) > 0.01, 'suena');
    assert.deepEqual([env, sale], [envSin, saleSin]);
  });
});
