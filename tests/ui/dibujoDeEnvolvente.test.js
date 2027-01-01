/**
 * La envolvente dibujada en el rótulo es la que da el worklet con los mandos así: la cuenta, muestra a muestra y en los cinco modos, y lo
 * que se pinta (los puntos del SVG, vueltos a voltios y a decibelios).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import '../mocks/localStorage.mock.js';
import { nuevaEnvolvente, FS } from '../../design/envolventes/banco.mjs';
import { ENV_MODES } from '../../src/assets/js/configs/modules/envelopeShaper.config.js';
import { formaDeEnvolvente, tensionEn, voltiosDeEnvolvente, tiempoDeAttack, tiempoDeCaida, tiempoDeDelay } from '../../src/assets/js/utils/envolventeD100.js';
import { dibujoDeEnvolvente, ENVOLVENTE } from '../../src/assets/js/ui/dibujosDeMandos.js';
import { setLocale } from '../../src/assets/js/i18n/index.js';

globalThis.document = new JSDOM('').window.document;
await setLocale('es', false);

const { GATED_FR, FREE_RUN, GATED, TRIGGERED, HOLD } = ENV_MODES;
const NOMBRES = { [GATED_FR]: 'Gated F/R', [FREE_RUN]: 'Free Run', [GATED]: 'Gated', [TRIGGERED]: 'Triggered', [HOLD]: 'Hold' };
const MANDOS = [
  { delay: 0, attack: 0, decay: 0, sustain: 0, release: 0 },
  { delay: 0, attack: 3, decay: 4, sustain: 5, release: 3 },
  { delay: 0.3, attack: 5, decay: 2, sustain: 2.5, release: 4 },
  { delay: 0.1, attack: 1, decay: 5, sustain: 10, release: 1 },
  { delay: 0, attack: 4.4, decay: 3, sustain: 7.5, release: 5 }
];
const POSTURAS = Object.values(ENV_MODES).flatMap(mode => MANDOS.map(m => ({ mode, ...m })));
const nombre = (m) => `${NOMBRES[m.mode]} ${JSON.stringify(Object.values(m).slice(1))}`;

/** Lo que dura la puerta en las pruebas: hasta la mitad de la meseta, y el doble. */
const puertaDe = (forma) => {
  const [delay, attack, decay] = forma.tramos;
  return Math.ceil((delay.dura + attack.dura + 2 * decay.dura + 0.003) * FS) / FS;
};

/**
 * Lo que la cuenta dice que pasa en cada momento: `{ tramo, t }`, qué tramo y cuánto lleva en él. Los que dan vueltas
 * empiezan de cero la primera vez, y eso no se dibuja: `desde`, cuándo empieza la segunda vuelta.
 */
function guionDe(mandos) {
  const forma = formaDeEnvolvente(mandos);
  const { tramos, periodo } = forma;
  const [delay, attack, decay] = tramos;
  if (periodo) {
    const desde = delay.dura + tiempoDeAttack(mandos.attack) + decay.dura + tramos.at(-1).dura;
    return { forma, desde, hasta: desde + Math.max(4 * periodo, 0.05), donde: (t) => {
      let resto = (t - desde) % periodo;
      for (const tramo of tramos) { if (resto <= tramo.dura) return { tramo, t: resto }; resto -= tramo.dura; }
      return { tramo: tramos[0], t: 0 };
    } };
  }
  const release = tramos.at(-1);
  const cierra = mandos.mode === HOLD ? Infinity : mandos.mode === TRIGGERED ? delay.dura + attack.dura + decay.dura : puertaDe(forma);
  return { forma, desde: 0, cierra, hasta: Math.min(cierra, puertaDe(forma)) + 2 * release.dura, donde: (t) => {
    if (t > cierra) return { tramo: release, t: t - cierra };
    if (t <= delay.dura) return { tramo: delay, t };
    if (t <= delay.dura + attack.dura) return { tramo: attack, t: t - delay.dura };
    return { tramo: decay, t: t - delay.dura - attack.dura };   // la meseta es lo que queda de Decay
  } };
}

/** El worklet, con la puerta que pide el guion, y `mira(muestra, lo que toca)` en cada una. */
function correr(mandos, mira, { senal } = {}) {
  const guion = guionDe(mandos);
  const abierta = mandos.mode === GATED_FR || mandos.mode === HOLD ? Infinity : puertaDe(guion.forma);
  const e = nuevaEnvolvente(mandos);
  const sale = e.pasar(guion.hasta, { ...(mandos.mode !== FREE_RUN && { puerta: (t) => (t < abierta - 1e-9 ? 5 : 0) }), ...(senal && { senal }) });
  let miradas = 0;
  sale.env.forEach((v, i) => {
    const t = (i + 1) / FS;                     // lo que sale de una muestra es lo que hay al acabarla
    if (t < guion.desde + 2 / FS || t > guion.hasta) return;
    mira({ env: v, senal: sale.senal[i], i, t, ...Object.fromEntries(Object.entries(guion.donde(t)).map(([k, x]) => [k === 't' ? 'lleva' : k, x])) });
    miradas++;
  });
  assert.ok(miradas > 100, `solo ${miradas}`);
  return guion.forma;
}

describe('la cuenta de la envolvente es la del worklet, muestra a muestra', () => {
  for (const mandos of POSTURAS) it(nombre(mandos), () => {
    correr(mandos, ({ env, i, tramo, lleva }) => {
      const dice = voltiosDeEnvolvente(tensionEn(tramo, lleva));
      assert.ok(Math.abs(dice - env) < 0.02, `muestra ${i} (${tramo.fase}): dice ${dice.toFixed(4)} V, suena ${env.toFixed(4)} V`);
    });
  });

  it('los tramos duran lo que dicen los rótulos, donde el modo no los corta', () => {
    const m = { mode: GATED, delay: 2, attack: 4, decay: 6, sustain: 3, release: 5 };
    const dura = Object.fromEntries(formaDeEnvolvente(m).tramos.map(t => [t.fase, t.dura]));
    assert.ok(Math.abs(dura.delay - tiempoDeDelay(2)) < 1e-9);
    assert.ok(Math.abs(dura.attack - tiempoDeAttack(4)) < 1e-9);
    assert.ok(Math.abs(dura.decay - tiempoDeCaida(6)) < 1e-9);
    assert.ok(Math.abs(dura.release - tiempoDeCaida(5)) < 1e-9);
  });
});

const puntosDe = (d) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [+x, +y]);
const pieza = (dibujo, clase) => dibujo.piezas.find(([, c]) => c === clase);
/** Lo alto que va una línea quebrada en `x`. */
function alturaEn(puntos, x) {
  const i = Math.max(1, puntos.findIndex(([px]) => px >= Math.min(x, puntos.at(-1)[0])));   // el trazo va redondeado a la décima
  const [[x0, y0], [x1, y1]] = [puntos[i - 1], puntos[i]];
  return x1 === x0 ? y1 : y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}
const deY = (y, [arriba, abajo]) => arriba + (y - ENVOLVENTE.y0) / (ENVOLVENTE.y1 - ENVOLVENTE.y0) * (abajo - arriba);

describe('lo que se pinta es lo que suena', () => {
  /** El trazo de verdad (en Hold, la caída va aparte y tenue) y dónde cae cada momento. */
  const comparar = (mandos, mando, escala, vale, margen, senal) => {
    const dibujo = dibujoDeEnvolvente({ envelopeLevel: 5, signalLevel: 10, ...mandos }, mando);
    const trazo = puntosDe(pieza(dibujo, 'trazo')[2].d);
    let [mirados, peor] = [0, 0];
    correr(mandos, (m) => {
      const x = dibujo.sitioDe(m.tramo.fase, m.lleva);
      if (x === null) return;                                  // más allá de lo que cabe en el dibujo
      const suena = vale(m);
      if (suena < Math.min(...escala) || suena > Math.max(...escala)) return;
      const pintado = deY(alturaEn(trazo, x), escala);
      peor = Math.max(peor, Math.abs(pintado - suena));
      assert.ok(Math.abs(pintado - suena) < margen, `muestra ${m.i} (${m.tramo.fase}): pintado ${pintado.toFixed(3)}, suena ${suena.toFixed(3)}`);
      mirados++;
    }, { senal });
    assert.ok(mirados > 50, `solo ${mirados}`);
  };
  for (const mandos of POSTURAS) {
    it(`${nombre(mandos)}: la envolvente, en voltios`, () => comparar(mandos, 'attack', ENVOLVENTE.voltios, ({ env }) => env, 0.15));
  }
  it('Envelope Level: la que sale a la matriz, también del revés', () => {
    for (const envelopeLevel of [5, 2, -3, -5]) comparar({ mode: GATED, ...MANDOS[1], envelopeLevel }, 'envelopeLevel', ENVOLVENTE.conSigno, ({ env }) => env, 0.3);
  });
  it('Signal Level: lo que deja pasar de la señal, en decibelios', () => {
    for (const [mode, signalLevel] of [[GATED, 10], [GATED, 5], [TRIGGERED, 8], [FREE_RUN, 10]]) {
      comparar({ mode, ...MANDOS[1], signalLevel }, 'signalLevel', ENVOLVENTE.db, ({ senal }) => (senal > 0 ? 20 * Math.log10(senal / 0.1) : -Infinity), 2.5, 0.1);
    }
  });
});

describe('el dibujo de la envolvente', () => {
  const MANDOS_CON_DIBUJO = ['delay', 'attack', 'decay', 'sustain', 'release', 'envelopeLevel', 'signalLevel'];

  it('en cualquier postura salen las mismas piezas, sin números rotos y dentro del recuadro', () => {
    for (const mando of MANDOS_CON_DIBUJO) {
      let molde;
      for (let mode = 0; mode < 5; mode++) for (const a of [0, 3, 10]) for (const b of [0, 6, 10]) for (const c of [0, 5, 10]) for (const nivel of [-5, 0, 5]) {
        const dibujo = dibujoDeEnvolvente({ mode, delay: c, attack: a, decay: b, sustain: c, release: a, envelopeLevel: nivel, signalLevel: nivel + 5 }, mando);
        molde ??= dibujo.piezas.map(([e]) => e).join();
        assert.equal(dibujo.piezas.map(([e]) => e).join(), molde);
        assert.doesNotMatch(JSON.stringify(dibujo.piezas) + dibujo.texto, /NaN|Infinity|null|undefined/);
        for (const [, clase, { d = '' }] of dibujo.piezas) if (/trazo|tocado/.test(clase)) {
          for (const [x, y] of puntosDe(d)) assert.ok(x >= 0 && x <= ENVOLVENTE.ancho && y >= 0 && y <= ENVOLVENTE.alto, `${clase}: ${x} ${y}`);
        }
      }
    }
  });

  it('resalta el tramo del mando que se toca, y solo su cifra', () => {
    const m = { mode: GATED, delay: 1, attack: 3, decay: 4, sustain: 5, release: 6, envelopeLevel: 5, signalLevel: 5 };
    const tocados = ['delay', 'attack', 'decay', 'release'].map(mando => {
      const d = dibujoDeEnvolvente(m, mando);
      assert.equal(d.piezas.filter(([, c]) => c.includes('cifra--marca')).length, 1);
      return pieza(d, 'tocado')[2].d;
    });
    assert.equal(new Set(tocados).size, 4);
    assert.ok(tocados.every(d => d.startsWith('M')));
  });

  it('cada modo se cuenta con sus palabras', () => {
    const textos = [0, 1, 2, 3, 4].map(mode => dibujoDeEnvolvente({ mode, ...MANDOS[1], envelopeLevel: 5, signalLevel: 5 }, 'attack').texto);
    assert.equal(new Set(textos).size, 5);
  });
});
