/**
 * Los dibujos del rótulo no están hechos a ojo: lo que se pinta (los puntos del SVG, vueltos a voltios y a decibelios) es lo que dan
 * los worklets del oscilador y del filtro con los mandos así, y lo que dice el rótulo.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

import '../mocks/localStorage.mock.js';
import { clasesDe } from '../mocks/motorDeAudio.js';
import { setLocale } from '../../src/assets/js/i18n/index.js';
import { filterConfig } from '../../src/assets/js/configs/index.js';
import { opcionesDelWorklet, voltiosDeFrecuencia, pasoBajo, polo } from '../../src/assets/js/utils/filtroD100.js';
import { cicloDelPulso } from '../../src/assets/js/utils/osciladorD100.js';
import { nivelDeMando } from '../../src/assets/js/core/oscillatorState.js';
import { getFilterFrequencyTooltipInfo, getFilterResponseTooltipInfo } from '../../src/assets/js/utils/tooltipUtils.js';
import { dibujoDeOnda, dibujoDePasoBajo, dibujoDePasoBajoReal, ONDA, EMPIEZA, FILTRO, sitioDeHz } from '../../src/assets/js/ui/dibujosDeMandos.js';

globalThis.document = new JSDOM('').window.document;
await setLocale('es', false);

const FS = 48000;
const banco = filterConfig.lowPass;
const worklet = (f) => fileURLToPath(new URL(`../../src/assets/js/worklets/${f}`, import.meta.url));
const antes = { sr: globalThis.sampleRate, azar: Math.random, clase: globalThis.AudioWorkletProcessor };
let Oscilador, Filtro;

before(async () => {
  globalThis.sampleRate = FS;
  globalThis.AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {} }; } };
  Oscilador = Object.values(await clasesDe(worklet('synthOscillator.worklet.js')))[0];
  Filtro = Object.values(await clasesDe(worklet('synthiFilter.worklet.js')))[0];
  Math.random = () => 0.5;   // sin el ruido del chip
});
after(() => {
  globalThis.sampleRate = antes.sr;
  Math.random = antes.azar;
  globalThis.AudioWorkletProcessor = antes.clase;
});

const pieza = (dibujo, clase) => dibujo.piezas.find(([, c]) => c.split(' ').at(-1) === clase || c === clase);
const puntosDe = (d) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [+x, +y]);
/** Lo alto que va una línea quebrada en `x`. */
function alturaEn(puntos, x) {
  const i = Math.max(1, puntos.findIndex(([px]) => px >= x));
  const [[x0, y0], [x1, y1]] = [puntos[i - 1], puntos[i]];
  return x1 === x0 ? y1 : y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}

/** Una vuelta entera de una onda del worklet, en voltios: 4096 muestras, desde el principio de su fase. */
function vueltaDelWorklet(forma, { simetria = 0.5, ciclo = 0.5, nivel }) {
  const p = new Oscilador({ processorOptions: { mode: 'multi' } });
  const niveles = { seno: 'sineLevel', sierra: 'sawLevel', triangulo: 'triLevel', pulso: 'pulseLevel' };
  const parametros = { frequency: FS / 4096, detune: 0, pulseWidth: ciclo, symmetry: simetria, gain: 1, minFrequency: 0.01, maxFrequency: 22050, sinMano: 0,
    sineLevel: 0, sawLevel: 0, triLevel: 0, pulseLevel: 0, [niveles[forma]]: nivel };
  const listos = Object.fromEntries(Object.entries(parametros).map(([k, v]) => [k, new Float32Array([v])]));
  const sale = [];
  for (let b = 0; b < 64; b++) {
    const salidas = [[new Float32Array(128)], [new Float32Array(128)]];
    p.process([[]], salidas, listos);
    sale.push(...salidas[forma === 'seno' || forma === 'sierra' ? 0 : 1][0]);
  }
  return sale.slice(4096).map(v => v * 4);
}

describe('la onda dibujada es la del worklet', () => {
  const casos = [
    ['seno', { simetria: 0.5, mando: 1 }], ['seno', { simetria: 0.62, mando: 0.8 }], ['seno', { simetria: 0.2, mando: 1 }],
    ['sierra', { mando: 1 }], ['triangulo', { mando: 0.7 }],
    ['pulso', { ciclo: cicloDelPulso(5.5), mando: 1 }], ['pulso', { ciclo: cicloDelPulso(3), mando: 0.9 }], ['pulso', { ciclo: cicloDelPulso(10), mando: 1 }]
  ];
  for (const [forma, { mando, ...resto }] of casos) {
    it(`${forma} ${JSON.stringify({ mando, ...resto })}`, () => {
      const nivel = nivelDeMando(mando);
      const trazo = puntosDe(pieza(dibujoDeOnda({ forma, ...resto, nivel }), 'trazo')[2].d);
      const suena = vueltaDelWorklet(forma, { ...resto, nivel });
      const salto = (i) => Math.abs(suena[(i + 24) % 4096] - suena[(i + 4072) % 4096]) > 1.5 * nivel;
      let mirados = 0;
      suena.forEach((v, i) => {
        if ((forma === 'pulso' || forma === 'sierra') && salto(i)) return;   // en el salto, la línea es vertical
        const vuelta = (i / 4096 - EMPIEZA[forma] + 1) % 1;
        const pintado = (ONDA.medio - alturaEn(trazo, vuelta / ONDA.vueltas * ONDA.ancho)) / ONDA.voltio;
        assert.ok(Math.abs(pintado - v) < 0.06, `muestra ${i}: pintado ${pintado.toFixed(3)} V, suena ${v.toFixed(3)} V`);
        mirados++;
      });
      assert.ok(mirados > 3900, `solo ${mirados}`);
    });
  }

  it('con el nivel a cero queda la forma, detrás, y con el pulso en un extremo dice que no suena', () => {
    const mudo = dibujoDeOnda({ forma: 'seno', simetria: 0.5, nivel: 0 });
    assert.equal(pieza(mudo, 'trazo')[2].d, '');
    assert.ok(puntosDe(pieza(mudo, 'trazo--tope')[2].d).length > 50);
    const textos = [0, 0.5, 1].map(ciclo => dibujoDeOnda({ forma: 'pulso', ciclo, nivel: 1 }).texto);
    assert.equal(textos[0], textos[2]);
    assert.notEqual(textos[0], textos[1]);
  });
});

/** Un filtro de verdad, con sus mandos así. `entrada(n)`, digital; devuelve lo que sale tras `calla` bloques. */
function filtrar(frecuencia, response, entrada, bloques, calla) {
  const p = new Filtro({ processorOptions: opcionesDelWorklet(banco) });
  const parameters = { cutoffControl: new Float32Array([voltiosDeFrecuencia(frecuencia) / 4]), response: new Float32Array([response]), level: new Float32Array([1]) };
  const sale = [];
  for (let b = 0; b < bloques; b++) {
    const salida = new Float32Array(128);
    p.process([[Float32Array.from({ length: 128 }, (_, i) => entrada(b * 128 + i))]], [[salida]], parameters);
    if (b >= calla) sale.push(...salida);
  }
  return sale;
}
const fuerza = (v, hz, desde) => {
  let [c, s] = [0, 0];
  v.forEach((y, i) => { const w = 2 * Math.PI * hz * (desde + i) / FS; c += y * Math.cos(w); s += y * Math.sin(w); });
  return 2 * Math.hypot(c, s) / v.length;
};
/** Decibelios que deja pasar el worklet en `hz`, respecto a la banda de paso sin Response. */
function medido(frecuencia, response, hz) {
  const alto = 1e-3;
  const sale = filtrar(frecuencia, response, (n) => alto * Math.sin(2 * Math.PI * hz * n / FS), 525, 150);   // un segundo justo
  const deSerie = banco.entradaDeEtapa ** 4 * filterConfig.circuito.salida.ganancia;
  return 20 * Math.log10(fuerza(sale, hz, 150 * 128) / alto / deSerie);
}
const deY = (y) => FILTRO.db[0] - (y - FILTRO.y0) / (FILTRO.y1 - FILTRO.y0) * (FILTRO.db[0] - FILTRO.db[1]);
/** La posición de Response que da ese tanto por uno de lo que hace falta para oscilar. */
const conQ = (q) => {
  let [a, b] = [0, 10];
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (pasoBajo(banco, 5, m).q < q) a = m; else b = m; }
  return b;
};

describe('la curva dibujada es la del worklet', () => {
  for (const [frecuencia, q] of [[5, 0], [5, 0.5], [5, 0.85], [3.5, 0.3], [4, 0.9], [6.2, 0.6], [6.6, 0], [7.2, 0.8]]) {
    it(`Frequency ${frecuencia}, Response al ${q * 100} %`, () => {
      const response = q ? conQ(q) : 0;
      const dibujo = dibujoDePasoBajo(banco, { frecuencia, response, fs: FS });
      const curva = puntosDe(pieza(dibujo, 'trazo')[2].d);
      const { pico } = pasoBajo(banco, frecuencia, response, FS);
      let mirados = 0;
      for (const hz of [30, 80, 200, 500, 800, 1000, 1300, 2000, 4000, 7000, 12000, 18000, Math.max(20, Math.round(pico))]) {
        const suena = medido(frecuencia, response, hz);
        if (suena < FILTRO.db[1] + 1 || suena > FILTRO.db[0] - 1) continue;   // se sale del dibujo
        const pintado = deY(alturaEn(curva, sitioDeHz(hz)));
        assert.ok(Math.abs(pintado - suena) < 1, `${hz} Hz: pintado ${pintado.toFixed(2)} dB, suena ${suena.toFixed(2)} dB`);
        mirados++;
      }
      assert.ok(mirados >= 4, `solo ${mirados}`);
    });
  }

  it('el realce es el que se mide, y su cifra, la que se enseña', () => {
    for (const q of [0.4, 0.7, 0.9]) {
      const { pico, realce } = pasoBajo(banco, 5, conQ(q), FS);
      const suena = medido(5, conQ(q), Math.round(pico)) - medido(5, conQ(q), 60);
      assert.ok(Math.abs(suena - realce) < 1, `${q}: dice ${realce.toFixed(2)}, mide ${suena.toFixed(2)}`);
      const letra = pieza(dibujoDePasoBajo(banco, { frecuencia: 5, response: conQ(q), fs: FS }), 'realce')[2].d;
      assert.ok(letra.startsWith('M'));
    }
  });

  it('desde donde el rótulo dice que oscila, el dibujo también, y a la frecuencia a la que suena', () => {
    const rotulo = getFilterResponseTooltipInfo(banco);
    for (const response of [conQ(0.97), conQ(1.03), 10]) {
      const dibujo = dibujoDePasoBajo(banco, { frecuencia: 5, response, fs: FS });
      assert.equal(/oscila/.test(dibujo.clase), rotulo(response) === 'self-osc');
    }
    const suena = filtrar(5, conQ(1.1), (n) => (n < 10 ? 0.01 : 0), 1500, 1125);
    const cruces = suena.filter((v, i) => i && suena[i - 1] < 0 && v >= 0).length;
    const { pico, oscila } = pasoBajo(banco, 5, conQ(1.1), FS);
    assert.ok(oscila && Math.abs(cruces / (suena.length / FS) - pico) < pico * 0.02, `suena a ${cruces} Hz, dice ${pico}`);
  });

  it('el corte marcado es el del rótulo, también fuera de lo que se oye', () => {
    for (const frecuencia of [0, 2, 5, 7.3, 10]) {
      const dibujo = dibujoDePasoBajo(banco, { frecuencia, response: 0, fs: FS });
      const cifra = dibujo.piezas.find(([, c]) => c.includes('cifra--marca'))[3].replace('◂ ', '');
      assert.ok(getFilterFrequencyTooltipInfo(banco)(frecuencia).includes(`fc ≈ ${cifra}`), cifra);
      const x = +pieza(dibujo, 'marca')[2].d.match(/M([\d.]+)/)[1];
      assert.ok(Math.abs(x - sitioDeHz(Math.max(20, Math.min(20000, polo(banco, frecuencia))))) < 0.1);
    }
  });

  it('en cualquier postura salen las mismas piezas, sin números rotos y dentro del recuadro', () => {
    const molde = dibujoDePasoBajo(banco, { frecuencia: 5, response: 0 }).piezas.map(([e]) => e).join();
    for (let frecuencia = 0; frecuencia <= 10; frecuencia += 0.5) for (let response = 0; response <= 10; response += 0.5) {
      const { piezas, texto } = dibujoDePasoBajo(banco, { frecuencia, response });
      assert.equal(piezas.map(([e]) => e).join(), molde);
      assert.doesNotMatch(JSON.stringify(piezas) + texto, /NaN|Infinity|null/);
      for (const [x, y] of puntosDe(pieza({ piezas }, 'trazo')[2].d)) assert.ok(x >= 0 && x <= FILTRO.ancho && y >= 0 && y <= FILTRO.alto);
    }
  });
});

describe('lo que de verdad hace el filtro con sus cables', () => {
  const pintado = (real) => Object.fromEntries(dibujoDePasoBajoReal(banco, { fs: FS, ...real }).map(([, clase, { d }]) => [clase, d]));

  it('la curva es la que saldría con el mando puesto ahí', () => {
    for (const [dial, response] of [[3, 0], [5, 4], [7.5, 9.5]]) {
      const v = voltiosDeFrecuencia(dial);
      const { real, franja } = pintado({ desde: v, hasta: v, response });
      assert.equal(real, pieza(dibujoDePasoBajo(banco, { frecuencia: dial, response, fs: FS }), 'trazo')[2].d);
      assert.equal(franja, '');
    }
  });

  it('por la franja pasan todas las curvas de en medio, y no sobra', () => {
    for (const response of [0, 4, 6, 10]) {
      const [desde, hasta] = [-2, 2.5];
      const puntos = puntosDe(pintado({ desde, hasta, response }).franja);
      const mitad = puntos.length / 2;
      const arriba = puntos.slice(0, mitad), abajo = puntos.slice(mitad).reverse();
      const curvas = Array.from({ length: 226 }, (_, i) => pasoBajo(banco, 5, response, FS, desde + i * 0.02).enDb);
      const enY = (x, enDb) => {
        const hz = FILTRO.hz[0] * (FILTRO.hz[1] / FILTRO.hz[0]) ** ((x - FILTRO.x0) / (FILTRO.x1 - FILTRO.x0));
        return Math.max(FILTRO.y0, Math.min(FILTRO.y1, FILTRO.y0 + (FILTRO.y1 - FILTRO.y0) * (FILTRO.db[0] - enDb(hz)) / (FILTRO.db[0] - FILTRO.db[1])));
      };
      arriba.forEach(([x, y], i) => {
        assert.equal(x, abajo[i][0]);
        // El sitio va redondeado a la décima, y junto al pico la curva es tan empinada que eso ya son varios puntos de alto
        const vecinos = [-0.05, 0, 0.05].map(d => curvas.map(enDb => enY(x + d, enDb)));
        for (const [es, de] of [[y, vecinos.map(ys => Math.min(...ys))], [abajo[i][1], vecinos.map(ys => Math.max(...ys))]]) {
          assert.ok(es > Math.min(...de) - 1 && es < Math.max(...de) + 1, `Response ${response}, x ${x}: ${es} y es ${de}`);
        }
      });
    }
  });
});
