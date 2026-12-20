/**
 * Tests del worklet real `scope-capture`: la electrónica del Gould OS300.
 *
 * Se cargan el worklet y el modelo de verdad, se ponen los mandos, se le dan
 * señales conocidas y se miran los trazos que manda (cm de pantalla). Lo que
 * tiene que hacer el aparato: module_research/oscilloscope/NOTAS.md.
 */

import { describe, it, before, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { initialControls, scopeSettings } from '../../src/assets/js/modules/oscilloscopeModel.js';
import { oscilloscopeConfig } from '../../src/assets/js/configs/index.js';

const RATE = 48000;
const BLOCK = 128;
const VOLT = 1 / 4; // 1 V en unidades digitales

let Processor;

before(async () => {
  globalThis.sampleRate = RATE;
  globalThis.AudioWorkletProcessor ??= class {
    constructor() {
      this.port = { onmessage: null, postMessage() {} };
    }
  };
  globalThis.registerProcessor = (name, cls) => {
    if (name === 'scope-capture') Processor = cls;
  };
  await import(`../../src/assets/js/worklets/scopeCapture.worklet.js?t=${Date.now()}`);
});

const TIME = oscilloscopeConfig.secondsPerCm;
const VOLTS = oscilloscopeConfig.voltsPerCm;
const MODE = Object.fromEntries(oscilloscopeConfig.modes.map((m, i) => [m, i]));
const at = (list, value) => {
  const i = list.indexOf(value);
  assert.notEqual(i, -1, `no hay posición ${value}`);
  return i;
};
/** Un canal solo, sin desplazar y a 1 V/cm, para leer los centímetros a pelo. */
const bench = (extra = {}) => ({
  ...initialControls(),
  mode: MODE.ch1, voltsCh1: at(VOLTS, 1), voltsCh2: at(VOLTS, 1),
  positionCh1: 0, positionCh2: 0, triggerCh2: 0, timebase: at(TIME, 0.001),
  ...extra
});

class Scope {
  constructor(controls) {
    this.controls = controls;
    this.proc = new Processor({ processorOptions: { settings: scopeSettings(controls) } });
    this.messages = [];
    this.proc.port.postMessage = (m) => this.messages.push(m);
    this.n = 0;
  }

  set(changes) {
    Object.assign(this.controls, changes);
    this.proc.port.onmessage({ data: { type: 'settings', settings: scopeSettings(this.controls) } });
    return this;
  }

  /** ch1 y ch2: función de los segundos que da voltios. */
  run(seconds, ch1 = null, ch2 = null) {
    const blocks = Math.ceil(seconds * RATE / BLOCK);
    for (let b = 0; b < blocks; b++) {
      const make = (f) => (f ? [Float32Array.from({ length: BLOCK }, (_, i) => f((this.n + i) / RATE) * VOLT)] : []);
      this.alive = this.proc.process([make(ch1), make(ch2)]);
      this.n += BLOCK;
    }
    return this;
  }

  clear() {
    this.messages.length = 0;
    return this;
  }

  /** Trazos sueltos: { channel, points: [{x, y, w}] }. */
  get strokes() {
    return this.messages.flatMap(({ vertices, strokes }) => {
      const list = [];
      for (let i = 0; i < strokes.length; i += 3) {
        const points = [];
        for (let k = strokes[i + 1]; k < strokes[i + 1] + strokes[i + 2]; k++) {
          points.push({ x: vertices[3 * k], y: vertices[3 * k + 1], w: vertices[3 * k + 2] });
        }
        list.push({ channel: strokes[i], points });
      }
      return list;
    });
  }

  get points() {
    return this.strokes.flatMap((s) => s.points);
  }

  heights(channel) {
    return this.strokes.filter((s) => !channel || s.channel === channel).flatMap((s) => s.points.map((p) => p.y));
  }
}

const sine = (hz, volts = 1, phase = 0) => (t) => volts * Math.sin(2 * Math.PI * hz * t + phase);
const dc = (volts) => () => volts;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} ≠ ${b} ± ${tol}`);
const max = (list) => list.reduce((a, b) => Math.max(a, b), -Infinity);
const min = (list) => list.reduce((a, b) => Math.min(a, b), Infinity);

/**
 * Desviación máxima entre los trazos y la curva ideal y(x), para ver si la
 * imagen está quieta y en su sitio.
 */
const worst = (points, curve) => max(points.map((p) => Math.abs(p.y - curve(p.x))));

describe('scope-capture: vertical', () => {
  it('VOLTS/CM: 2 V son 2 cm a 1 V/cm, 1 cm a 2 V/cm y 4 cm a 0,5 V/cm', () => {
    for (const [volts, cm] of [[1, 2], [2, 1], [0.5, 4]]) {
      const s = new Scope(bench({ voltsCh1: at(VOLTS, volts) })).run(0.1, dc(2));
      near(max(s.heights()), cm, 1e-4);
      near(min(s.clear().run(0.1, dc(2)).heights()), cm, 1e-4);
    }
  });

  it('VAR SENS al mínimo reduce 2,5 veces y la posición desplaza', () => {
    const s = new Scope(bench({ varSensCh1: 0, positionCh1: 1.5 })).run(0.05).clear().run(0.1, dc(2));
    near(max(s.heights()), 1.5 + 2 / 2.5, 1e-4);
  });

  it('AC quita la continua y deja pasar la señal; GND la deja en cero', () => {
    const signal = (t) => 3 + Math.sin(2 * Math.PI * 500 * t);
    const ac = new Scope(bench({ couplingCh1: 0 })).run(1, signal).clear().run(0.1, signal);
    near(max(ac.heights()), 1, 0.03);
    near(min(ac.heights()), -1, 0.03);
    const gnd = new Scope(bench({ couplingCh1: 1 })).run(0.1, signal);
    assert.equal(max(gnd.heights().map(Math.abs)), 0);
  });

  it('INV vuelve del revés el canal 2 y no el 1', () => {
    const s = new Scope(bench({ mode: MODE.dual, invert: 1 })).run(0.05, dc(1), dc(2)).clear().run(0.1, dc(1), dc(2));
    near(max(s.heights(1)), 1, 1e-3);
    near(min(s.heights(2)), -2, 1e-3);
  });

  it('ADD suma señales y desplazamientos en un solo trazo; con INV resta', () => {
    const controls = bench({ mode: MODE.add, positionCh1: 1, positionCh2: 0.5 });
    const s = new Scope(controls).run(0.05, dc(1), dc(0.75)).clear().run(0.1, dc(1), dc(0.75));
    near(min(s.heights()), 3.25, 1e-3);
    near(max(s.heights()), 3.25, 1e-3);
    s.set({ invert: 1 }).run(0.02, dc(1), dc(0.75)).clear().run(0.1, dc(1), dc(0.75));
    near(max(s.heights()), 1.75, 1e-3);
  });
});

describe('scope-capture: base de tiempos', () => {
  it('a 1 ms/cm un seno de 500 Hz ocupa 2 cm por ciclo y no se mueve', () => {
    const s = new Scope(bench()).run(0.2, sine(500, 2)).clear().run(0.3, sine(500, 2));
    const h = 0.085; // dispara al pasar la histéresis
    const phase = Math.asin(h / 2);
    assert.ok(s.points.length > 1000);
    assert.ok(worst(s.points, (x) => 2 * Math.sin(Math.PI * (x + 5) + phase)) < 0.03);
  });

  it('el trazo empieza en el borde izquierdo de la retícula y sale por el derecho', () => {
    const s = new Scope(bench()).run(0.2, sine(500, 2));
    near(min(s.points.map((p) => p.x)), -5, 0.03);
    near(max(s.points.map((p) => p.x)), 5.2, 0.03);
  });

  it('a 5 µs/cm un seno de 10 kHz sigue quieto: disparo afinado entre muestras', () => {
    const s = new Scope(bench({ timebase: at(TIME, 5e-6) })).run(0.1, sine(10000, 2)).clear().run(0.1, sine(10000, 2));
    const phase = Math.asin(0.085 / 2);
    assert.ok(s.strokes.length > 5);
    assert.ok(worst(s.points, (x) => 2 * Math.sin(2 * Math.PI * 10000 * 5e-6 * (x + 5) + phase)) < 0.04);
  });

  it('VAR SWEEP al mínimo, tres veces más lento', () => {
    const s = new Scope(bench({ varSweep: 0 })).run(0.3, sine(500, 2)).clear().run(0.3, sine(500, 2));
    const phase = Math.asin(0.085 / 2);
    assert.ok(worst(s.points, (x) => 2 * Math.sin(3 * Math.PI * (x + 5) + phase)) < 0.2); // mínimo y máximo por centésima
  });

  it('MAG ×10 amplía alrededor del centro de la pantalla', () => {
    const s = new Scope(bench({ magnifier: 1 })).run(0.2, sine(500, 2)).clear().run(0.3, sine(500, 2));
    const phase = Math.asin(0.085 / 2);
    assert.ok(s.points.length > 100);
    assert.ok(worst(s.points, (x) => 2 * Math.sin(Math.PI * (x / 10 + 5) + phase)) < 0.03);
  });

  it('◄► corre el trazo', () => {
    const s = new Scope(bench({ positionX: 3 })).run(0.2, sine(500, 2));
    near(min(s.points.map((p) => p.x)), -2, 0.03);
  });

  it('a 0,2 s/cm el haz va cruzando la pantalla, sin esperar al final del barrido', () => {
    const s = new Scope(bench({ timebase: at(TIME, 0.2) })).run(1);
    assert.ok(s.messages.length > 40);
    near(max(s.points.map((p) => p.x)), 0, 0.1); // un segundo: 5 cm
  });

  it('en barridos lentos no se pierden los picos de una señal rápida', () => {
    const s = new Scope(bench({ timebase: at(TIME, 0.05) })).run(0.5, sine(7000, 2));
    const middle = s.points.filter((p) => p.x > -4 && p.x < 2);
    assert.ok(middle.length > 500);
    assert.ok(max(middle.map((p) => p.y)) > 1.95);
    assert.ok(min(middle.map((p) => p.y)) < -1.95);
  });

  it('el haz da menos luz donde corre más', () => {
    const flat = new Scope(bench()).run(0.2);
    assert.ok(min(flat.points.map((p) => p.w)) > 0.99);
    const steep = new Scope(bench()).run(0.2, sine(5000, 3));
    assert.ok(min(steep.points.map((p) => p.w)) < 0.3);
  });
});

describe('scope-capture: dos canales', () => {
  it('troceado (0,5 ms/cm o más lento): los dos trazos a la vez, del mismo barrido', () => {
    const s = new Scope(bench({ mode: MODE.dual, timebase: at(TIME, 0.5e-3), positionCh1: -2, positionCh2: 2 }))
      .run(0.1).clear().run(0.05);
    const ones = s.strokes.filter((k) => k.channel === 1).length;
    const twos = s.strokes.filter((k) => k.channel === 2).length;
    assert.ok(ones > 3);
    assert.equal(ones, twos);
  });

  it('alternado (0,2 ms/cm o más rápido): un canal por barrido, y se ven los dos', () => {
    for (const range of [0.2e-3, 2e-6]) {
      const s = new Scope(bench({ mode: MODE.dual, timebase: at(TIME, range), triggerCh2: 1 }))
        .run(0.1, dc(1), sine(1000, 2)).clear().run(0.2, dc(1), sine(1000, 2));
      const ones = s.strokes.filter((k) => k.channel === 1).length;
      const twos = s.strokes.filter((k) => k.channel === 2).length;
      assert.ok(ones > 5 && twos > 5, `${range}: ${ones} y ${twos}`);
    }
  });

  it('a 0,5 µs/cm no se manda más que lo que cabe ver', () => {
    const s = new Scope(bench({ mode: MODE.dual, timebase: at(TIME, 0.5e-6) })).run(1);
    const perFrame = s.strokes.length / s.messages.length;
    assert.ok(perFrame > 4 && perFrame <= 16, `${perFrame} trazos por envío`);
  });
});

describe('scope-capture: disparo', () => {
  /** Altura a la que empieza cada barrido (borde izquierdo de la retícula). */
  const starts = (s) => s.points.filter((p) => p.x < -4.99).map((p) => p.y);

  it('LEVEL elige la altura y ± la pendiente', () => {
    const up = new Scope(bench({ triggerLevel: 1 })).run(0.2, sine(300, 2)).clear().run(0.2, sine(300, 2));
    assert.ok(starts(up).length > 5);
    for (const y of starts(up)) near(y, 1.085, 0.03);
    const down = new Scope(bench({ triggerLevel: 1, slope: 1 })).run(0.2, sine(300, 2)).clear().run(0.2, sine(300, 2));
    for (const y of starts(down)) near(y, 0.915, 0.03);
    const second = down.points.filter((p) => p.x > -4.9 && p.x < -4.8).map((p) => p.y);
    assert.ok(max(second) < 0.9, 'con − baja');
  });

  it('la posición no cambia el disparo; VOLTS/CM, sí', () => {
    const s = new Scope(bench({ triggerLevel: 1, positionCh1: 2 })).run(0.2, sine(300, 2)).clear().run(0.2, sine(300, 2));
    for (const y of starts(s)) near(y, 3.085, 0.03);
    // A 2 V/cm el seno solo llega a 1 cm: no pasa el nivel y corre libre
    s.set({ voltsCh1: at(VOLTS, 2) }).run(0.2, sine(301.7, 2)).clear().run(0.3, sine(301.7, 2));
    const free = starts(s);
    assert.ok(max(free) - min(free) > 0.5, 'sin enganchar, cada barrido empieza donde cae');
  });

  it('BRIGHT LINE apagada: sin disparo no hay trazo; con ella, línea', () => {
    assert.ok(new Scope(bench()).run(0.2).strokes.length > 5);
    assert.equal(new Scope(bench({ brightLine: 1 })).run(0.2).strokes.length, 0);
    assert.ok(new Scope(bench({ brightLine: 1 })).run(0.2, sine(300, 2)).strokes.length > 5);
  });

  it('la línea brillante corre libre por debajo de 20 Hz', () => {
    const slow = new Scope(bench()).run(0.5, sine(5, 2)).clear().run(1, sine(5, 2));
    assert.ok(starts(slow).some((y) => Math.abs(y) > 1.5));
    const off = new Scope(bench({ brightLine: 1 })).run(0.5, sine(5, 2)).clear().run(1, sine(5, 2));
    for (const y of starts(off)) near(y, 0.085, 0.05);
  });

  it('por debajo de la histéresis (1,7 mm) no engancha', () => {
    const off = (volts) => new Scope(bench({ brightLine: 1 })).run(0.2, sine(300, volts)).strokes.length;
    assert.equal(off(0.08), 0);
    assert.ok(off(0.1) > 0);
  });

  it('botones CH1 y CH2: fuera, canal 1; CH2, canal 2; los dos, EXT, sin señal', () => {
    const run = (buttons, ch1, ch2) => new Scope(bench({ mode: MODE.dual, brightLine: 1, ...buttons }))
      .run(0.2, ch1, ch2).strokes.length;
    const wave = sine(300, 2);
    assert.ok(run({}, wave, null) > 0);
    assert.equal(run({}, null, wave), 0);
    assert.ok(run({ triggerCh1: 1 }, wave, null) > 0);
    assert.equal(run({ triggerCh2: 1 }, wave, null), 0);
    assert.ok(run({ triggerCh2: 1 }, null, wave) > 0);
    assert.equal(run({ triggerCh1: 1, triggerCh2: 1 }, wave, wave), 0);
  });

  it('acoplo AC del disparo: engancha aunque la continua se salga del nivel', () => {
    const signal = (t) => 3 + Math.sin(2 * Math.PI * 300 * t);
    const run = (extra) => new Scope(bench({ brightLine: 1, triggerDc: 0, ...extra }))
      .run(0.5, signal).clear().run(0.2, signal).strokes.length;
    assert.equal(run({}), 0);
    assert.equal(run({ triggerDc: 1 }), 0);
    assert.ok(run({ triggerAc: 1 }) > 0);
  });

  it('TV (AC y DC metidos) engancha los impulsos de sincronismo, no lo de debajo', () => {
    // Impulsos de 0,2 ms cada 4 ms sobre una señal más pequeña y más rápida
    const signal = (t) => ((t % 0.004) < 0.0002 ? 3 : Math.sin(2 * Math.PI * 1100 * t));
    const s = new Scope(bench({ brightLine: 1, triggerAc: 1, triggerDc: 1, timebase: at(TIME, 50e-6) }))
      .run(0.3, signal).clear().run(0.2, signal);
    assert.ok(starts(s).length > 10);
    for (const y of starts(s)) assert.ok(y > 1.4, `empieza en ${y}`);
  });
});

describe('scope-capture: X-Y', () => {
  it('CH1 a lo ancho y CH2 a lo alto; dos senos en cuadratura, un círculo', () => {
    const s = new Scope(bench({ mode: MODE.xy })).run(0.05, sine(400, 3), sine(400, 3, Math.PI / 2))
      .clear().run(0.1, sine(400, 3), sine(400, 3, Math.PI / 2));
    assert.ok(s.points.length > 1000);
    for (const p of s.points) near(Math.hypot(p.x, p.y), 3, 0.02);
  });

  it('sin señal, un punto quieto donde digan ◄► y la posición de CH2, no la de CH1', () => {
    const s = new Scope(bench({ mode: MODE.xy, positionX: 2, positionCh1: 3, positionCh2: -1, brightLine: 1 }))
      .run(0.1).clear().run(0.1);
    assert.ok(s.messages.length >= 5, 'el haz está siempre encendido');
    for (const p of s.points) {
      near(p.x, 2, 1e-6);
      near(p.y, -1, 1e-6);
    }
  });
});

describe('scope-capture: vida', () => {
  it('unos 60 envíos por segundo, con los búferes transferidos', () => {
    const s = new Scope(bench());
    const transfers = [];
    s.proc.port.postMessage = (m, list) => { s.messages.push(m); transfers.push(list); };
    s.run(1, sine(500, 2));
    assert.ok(s.messages.length > 50 && s.messages.length <= 61, `${s.messages.length}`);
    const { type, vertices, strokes } = s.messages[10];
    assert.equal(type, 'traces');
    assert.deepEqual(transfers[10], [vertices.buffer, strokes.buffer]);
  });

  it('apagado o dormido no dibuja; al volver, sigue', () => {
    const s = new Scope(bench({ intensity: 0 })).run(0.2, sine(500, 2));
    assert.equal(s.messages.length, 0);
    s.set({ intensity: 5 }).run(0.1, sine(500, 2));
    assert.ok(s.messages.length > 0);
    s.clear().proc.port.onmessage({ data: { type: 'setDormant', dormant: true } });
    s.run(0.2, sine(500, 2));
    assert.equal(s.messages.length, 0);
    assert.equal(s.alive, true);
    s.proc.port.onmessage({ data: { type: 'setDormant', dormant: false } });
    s.run(0.2, sine(500, 2));
    assert.ok(s.messages.length > 0);
  });

  it('stop deja morir el procesador', () => {
    const s = new Scope(bench());
    s.proc.port.onmessage({ data: { type: 'stop' } });
    s.run(0.01);
    assert.equal(s.alive, false);
  });

  it('sin ajustes todavía, no falla', () => {
    const proc = new Processor();
    assert.equal(proc.process([[], []]), true);
  });
});

// Con todos los rangos y modos: nada se cuelga ni manda números raros
describe('scope-capture: recorrido completo', () => {
  it('cualquier TIME/CM, en cualquier modo y con ×10, da vértices finitos en pantalla', () => {
    for (let timebase = 0; timebase < TIME.length; timebase++) {
      for (let mode = 0; mode < 5; mode++) {
        for (const magnifier of [0, 1]) {
          const s = new Scope({ ...initialControls(), timebase, mode, magnifier }).run(0.08, sine(440, 3), sine(3000, 5));
          for (const { vertices } of s.messages) {
            for (const v of vertices) assert.ok(Number.isFinite(v) && Math.abs(v) <= 12.01);
          }
        }
      }
    }
  });
});
