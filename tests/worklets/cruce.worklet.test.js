/**
 * El cruce entre las dos tarjetas de ocho canales: lo que sale por la segunda va clavado con lo
 * que sale por la primera, llegue quien llegue antes en cada tirón.
 */
import { describe, it, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';

const BLOQUE = 128;
const MEMORIA = 8 + 256 * 8 + 8 * 32768 * 4;
// Las entradas pares, por la primera tarjeta; las impares, por la segunda
const ORDEN = [0, 2, 4, 6, 8, 10, 12, 14, 1, 3, 5, 7, 9, 11, 13, 15];
const registrados = {};
globalThis.sampleRate = 48000;

before(async () => {
  globalThis.AudioWorkletProcessor = class {
    constructor() { this.port = { onmessage: null, dichos: [], postMessage(m) { this.dichos.push(m); } }; }
  };
  globalThis.registerProcessor = (nombre, clase) => { registrados[nombre] = clase; };
  await import('../../src/assets/js/worklets/cruce.worklet.js');
  mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
});
after(() => mock.timers.reset());

/**
 * Los dos contextos en marcha: una rampa por los dieciséis canales y tirones de `bloques`.
 * `tarde`: en qué tirones el Synthi no llega, y hace dos en el siguiente.
 */
function enMarcha({ bloques, tirones, largo = BLOQUE, primeroEntra = () => false, tarde = () => false, apagado = () => false }) {
  const opciones = { processorOptions: { memoria: new SharedArrayBuffer(MEMORIA), orden: ORDEN } };
  const sale = new registrados['cruce-sale'](opciones);
  const entra = new registrados['cruce-entra'](opciones);
  const canales = () => Array.from({ length: 8 }, () => new Float32Array(largo));
  let n = 0;
  const pares = [];
  for (let t = 0; t < tirones; t++) {
    const una = [], otra = [];
    const pideSale = () => {
      for (let b = 0; b < bloques; b++, n += largo) {
        const s = canales();
        sale.process([Array.from({ length: 16 }, (_, c) => Float32Array.from({ length: largo }, (_, i) => n + i + 1 + c / 16))], [s]);
        una.push(s);
      }
    };
    const pideEntra = () => {
      for (let b = 0; b < bloques; b++) { const s = canales(); entra.process([], [s]); otra.push(s); }
    };
    if (apagado(t)) { pideEntra(); mock.timers.tick(11); continue; }
    if (tarde(t)) { pideEntra(); mock.timers.tick(11); continue; }
    if (t && tarde(t - 1)) { pideEntra(); pideSale(); pideSale(); mock.timers.tick(11); continue; }
    const orden = primeroEntra(t) ? [pideEntra, pideSale] : [pideSale, pideEntra];
    orden[0]();
    mock.timers.tick(1);
    orden[1]();
    mock.timers.tick(10);
    for (let b = 0; b < bloques; b++) pares.push([una[b], otra[b]]);
  }
  entra.port.onmessage({ data: 'estado' });
  return { pares, estado: entra.port.dichos.at(-1) };
}

describe('El cruce de las dos tarjetas', () => {
  const casos = {
    'el Synthi, siempre antes': () => false,
    'la segunda tarjeta, siempre antes': () => true,
    'unas veces uno y otras el otro': (t) => t % 3 === 0,
  };
  for (const [nombre, primeroEntra] of Object.entries(casos)) {
    it(`${nombre}: la misma muestra a la vez en los dieciséis canales`, () => {
      const { pares, estado } = enMarcha({ bloques: 4, tirones: 60, primeroEntra });
      const [una, otra] = pares.at(-1);
      for (let c = 0; c < 8; c++) {
        for (const i of [0, BLOQUE - 1]) {
          assert.equal(Math.floor(otra[c][i]), Math.floor(una[c][i]));
          assert.ok(Math.abs(otra[c][i] - una[c][i] - 1 / 16) < 0.01, 'cada canal, el suyo');
        }
      }
      assert.deepEqual(estado, { colocado: true, faltas: 0, recolocadas: 0, retraso: 5 * BLOQUE });
    });
  }

  for (const largo of [256, 512, 1024]) {
    it(`con bloques de ${largo}: la misma muestra a la vez, y colocarse no cuesta más que un bloque`, () => {
      const { pares, estado } = enMarcha({ bloques: 1024 / largo, tirones: 60, largo, primeroEntra: (t) => t % 3 === 0 });
      const [una, otra] = pares.at(-1);
      for (let c = 0; c < 8; c++) for (let i = 0; i < largo; i++) assert.ok(Math.abs(otra[c][i] - una[c][i] - 1 / 16) < 0.01, `canal ${c}, muestra ${i}`);
      assert.deepEqual(estado, { colocado: true, faltas: 0, recolocadas: 0, retraso: 1024 + largo });
    });
  }

  it('si el Synthi llega tarde una y otra vez, se retrasan los dos y deja de faltar', () => {
    const tarde = (t) => t > 60 && t % 200 === 0;
    const corto = enMarcha({ bloques: 4, tirones: 1000, tarde });
    const largo = enMarcha({ bloques: 4, tirones: 3000, tarde });
    assert.ok(corto.estado.faltas > 0);
    assert.equal(largo.estado.faltas, corto.estado.faltas);
    assert.equal(largo.estado.retraso, 9 * BLOQUE);
    const [una, otra] = largo.pares.at(-1);
    assert.equal(Math.floor(otra[0][0]), Math.floor(una[0][0]));
  });

  it('apagar el Synthi un rato no cuenta como llegar tarde', () => {
    const apagado = (t) => t % 300 > 200;
    const { pares, estado } = enMarcha({ bloques: 4, tirones: 1000, apagado });
    assert.ok(estado.faltas > 0);
    assert.equal(estado.retraso, 5 * BLOQUE);
    const [una, otra] = pares.at(-1);
    assert.equal(Math.floor(otra[0][0]), Math.floor(una[0][0]));
  });

  it('nunca sale silencio del todo: Chromium soltaría la tarjeta, y al volver a sonar faltaría medio segundo', () => {
    const opciones = { processorOptions: { memoria: new SharedArrayBuffer(MEMORIA), orden: ORDEN } };
    for (const nombre of ['cruce-sale', 'cruce-entra']) {
      const salida = Array.from({ length: 8 }, () => new Float32Array(BLOQUE));
      new registrados[nombre](opciones).process([[]], [salida]);
      const [gota] = salida[0];
      assert.ok(gota > 0 && gota < 2 ** -24, 'por debajo de lo que saca una tarjeta de 24 bits');
    }
  });

  // Colchón de 4096 y sistema de 1024: cada tarjeta pide cada cuatro bloques, y no siempre en el mismo (medido con una tarjeta de verdad)
  for (const [despues, quien] of [[1, 'la segunda'], [2, 'la segunda'], [3, 'la segunda'], [0, 'ninguna']]) {
    it(`si ${quien} pide ${despues} bloques del sistema más tarde, lo que suena a la vez es lo mismo`, () => {
      const opciones = { processorOptions: { memoria: new SharedArrayBuffer(MEMORIA), orden: ORDEN } };
      const nodos = [new registrados['cruce-sale'](opciones), new registrados['cruce-entra'](opciones)];
      // Por cada bloque del sistema, qué muestra sale por cada tarjeta: lo pedido en el bloque q empieza a salir en el q
      const suena = [new Map(), new Map()];
      let n = 0;
      const pedir = (cual, q) => {
        for (let b = 0; b < 32; b++) {
          const s = Array.from({ length: 8 }, () => new Float32Array(BLOQUE));
          if (cual === 0) { nodos[0].process([Array.from({ length: 16 }, () => Float32Array.from({ length: BLOQUE }, (_, i) => n + i + 1))], [s]); n += BLOQUE; } else nodos[1].process([], [s]);
          suena[cual].set(q * 1024 + b * BLOQUE, s[1][5]);
        }
      };
      for (let q = 0; q < 400; q++) {
        if (q % 4 === 0) pedir(0, q);
        mock.timers.tick(1);
        if (q >= despues && (q - despues) % 4 === 0) pedir(1, q);
        mock.timers.tick(q % 3 ? 20 : 21);
      }
      let mirados = 0;
      for (const [cuando, v] of suena[1]) if (cuando > 200 * 1024 && suena[0].has(cuando)) { mirados++; assert.equal(v, suena[0].get(cuando)); }
      assert.ok(mirados > 1000);
      nodos[1].port.onmessage({ data: 'estado' });
      assert.equal(nodos[1].port.dichos.at(-1).faltas, 0);
    });
  }

  // Un tirón que no casa con el del sistema: cada uno se mide distinto y no ganaba ninguno. Pan y envíos, callados hasta cerrar
  for (const [trozo, sistema, retrasos] of [[480, 512, [32, 96, 160, 224, 288, 352, 416]], [960, 1024, [64, 448, 832]]]) {
    it(`con tirones de ${trozo} y el sistema en ${sistema}, la segunda tarjeta acaba sonando, y sin faltas`, () => {
      for (const retraso of retrasos) {
        const opciones = { processorOptions: { memoria: new SharedArrayBuffer(MEMORIA), orden: ORDEN } };
        const nodos = [new registrados['cruce-sale'](opciones), new registrados['cruce-entra'](opciones)];
        const canales = (n) => Array.from({ length: n }, () => new Float32Array(BLOQUE).fill(0.5));
        const debe = [0, -retraso], hecho = [0, 0];
        const pide = (cual) => {
          for (debe[cual] += sistema; debe[cual] >= trozo; debe[cual] -= trozo) {
            for (hecho[cual] -= trozo; hecho[cual] < 0; hecho[cual] += BLOQUE) nodos[cual].process(cual ? [] : [canales(16)], [salida = canales(8)]);
          }
        };
        let salida;
        for (let q = 0; q < 300; q++) {
          pide(0);
          mock.timers.tick(1);
          pide(1);
          mock.timers.tick(Math.round((q + 1) * sistema / 48) - Math.round(q * sistema / 48) - 1);
        }
        nodos[1].port.onmessage({ data: 'estado' });
        const { colocado, faltas } = nodos[1].port.dichos.at(-1);
        assert.deepEqual({ colocado, faltas }, { colocado: true, faltas: 0 }, `retraso ${retraso}`);
        assert.ok(salida[0][5] === 0.5);
      }
    });
  }

  it('hasta colocarse calla: nada de sonido a destiempo', () => {
    const { pares } = enMarcha({ bloques: 4, tirones: 5 });
    assert.ok(pares.every(([, otra]) => otra.every(c => c.every(x => Math.abs(x) < 1e-9))));
  });
});
