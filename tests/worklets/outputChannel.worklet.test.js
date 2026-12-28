/**
 * El canal de salida de verdad (worklet `output-channel`), tocado en Node y comparado con el
 * circuito resuelto en design/salidas/circuito.mjs (planos D100-08, D100-20 y D100-13).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { nuevoCanal } from '../../design/salidas/banco.mjs';
import { filtro, panorama } from '../../design/salidas/circuito.mjs';
import { outputChannelConfig } from '../../src/assets/js/configs/index.js';

const { vca, topes } = outputChannelConfig.circuito;
const dB = (x) => 20 * Math.log10(x);
const seno = (f, v = 0.05) => (t) => v * Math.sin(2 * Math.PI * f * t);
const cerca = (a, b, tol, que = '') => assert.ok(Math.abs(a - b) <= tol, `${que} ${a} ≈ ${b} (±${tol})`);
const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const media = (x) => x.reduce((a, b) => a + b, 0) / x.length;

describe('el VCA', () => {
  it('da 9 dB por voltio, también por encima de 0 V: no hay saturación suave', () => {
    const nivel = (v, cv) => {
      const c = nuevoCanal({ fader: v });
      return dB(c.nivel(c.tocar(0.2, seno(1000, 0.001), { cv: cv && (() => cv) }).vuelta, 1000));
    };
    const tope = nivel(0);
    cerca(nivel(-6) - tope, -54, 0.05, 'fader a la mitad');
    cerca(nivel(0, 1) - tope, 36, 0.05, 'fader a tope y +4 V por la matriz');
    cerca(nivel(-6, 1) - tope, -18, 0.05, 'fader a la mitad y +4 V');
  });

  it('el fader abajo del todo no corta: una tensión positiva abre el canal', () => {
    const c = nuevoCanal({ fader: -12 });
    assert.ok(pico(c.tocar(0.2, seno(1000, 1)).vuelta) < 1e-5, 'solo, no se oye');
    const abierto = pico(c.tocar(0.2, seno(1000, 1), { cv: () => 2 }).vuelta);
    cerca(dB(abierto / vca.ganancia), -36, 0.1, 'con +8 V');
  });

  it('no cambia la polaridad y deja pasar la continua a la matriz', () => {
    const { vuelta, salida } = nuevoCanal().tocar(2, () => 0.5);
    cerca(media(vuelta), 0.5 * vca.ganancia, 1e-4);
    assert.ok(pico(salida.slice(-1000)) < 1e-3, 'y a los altavoces, no');
  });

  it('con un control de audio hay modulación de amplitud', () => {
    const c = nuevoCanal({ fader: -3 });
    const { vuelta } = c.tocar(0.5, seno(3000, 0.1), { cv: seno(400, 0.1) });
    // Las bandas laterales de una AM exponencial: I1/I0 del índice (0,4 V × 9 dB/V)
    const m = 0.4 * 9 * Math.LN10 / 20;
    cerca(c.nivel(vuelta, 3400) / c.nivel(vuelta, 3000), m / 2, 0.02);
  });

  it('al despertar arranca donde está el fader, sin barrido', () => {
    const c = nuevoCanal({ fader: -12 });
    c.tocar(0.1, seno(1000));
    c.tocar(3, null);
    c.mandos.fader = 0;
    c.tocar(0.01, null);
    cerca(c.tocar(0.004, () => 0.1, { desde: 0 }).vuelta[5], 0.1 * vca.ganancia, 1e-3);
  });
});

describe('los topes', () => {
  it('la vuelta a la matriz se queda en ±10,5 V, y bajar el fader quita el recorte', () => {
    const c = nuevoCanal();
    cerca(pico(c.tocar(0.1, seno(100, 10)).vuelta) * 4, topes.ic5, 0.01);
    c.mandos.fader = -3;
    const { vuelta } = c.tocar(0.4, seno(100, 10), { desde: 0.2 });
    cerca(c.nivel(vuelta, 300) / c.nivel(vuelta, 100), 0, 1e-3, 'tercer armónico');
  });

  it('lo que sale a los altavoces no pasa de 1 en un canal a tope', () => {
    const { salida } = nuevoCanal().tocar(0.5, seno(1000, 5), { desde: 0.3 });
    cerca(pico(salida), 1, 0.05);
  });

  it('un NaN de fuera no deja el canal mudo', () => {
    const c = nuevoCanal();
    c.tocar(0.01, () => NaN);
    assert.ok(pico(c.tocar(0.1, seno(1000, 0.5)).salida) > 0.1);
  });
});

describe('el filtro, contra el circuito resuelto', () => {
  for (const dial of [-5, -2, 0, 2, 5]) {
    it(`con el mando a ${dial}`, () => {
      for (const f of [30, 100, 400, 1000, 3000, 8000]) {
        const c = nuevoCanal({ filtro: dial / 5 });
        const { vuelta, salida } = c.tocar(0.9, seno(f), { desde: 0.5 });
        const medido = dB(c.nivel(salida, f) * topes.ic6 / (c.nivel(vuelta, f) * 4));
        // Arriba, el paso bajo digital cae algo más deprisa que el de verdad (bilineal)
        cerca(medido, dB(filtro(f, dial)), f > 5000 && dial < -4 ? 2 : 0.35, `${f} Hz`);
      }
    });
  }

  it('girarlo no da escalones, ni aunque salte de golpe', () => {
    const escalon = (x) => { let m = 0; for (let i = 2; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - 2 * x[i - 1] + x[i - 2])); return m; };
    const c = nuevoCanal({ filtro: 1 });
    const quieto = escalon(c.tocar(0.6, seno(250, 0.5), { desde: 0.5 }).salida);
    let peor = 0;
    for (const p of [0.7, 0, -0.6, -1, -0.5, 0.5, 1]) { c.mandos.filtro = p; peor = Math.max(peor, escalon(c.tocar(0.05, seno(250, 0.5), { desde: 0 }).salida)); }
    assert.ok(quieto < 1e-4 && peor < 0.003, `${peor}, y ${quieto} quieto: de bloque en bloque eran 0,117`);
  });

  it('a la izquierda es paso bajo y a la derecha, paso alto', () => {
    assert.ok(dB(filtro(5000, -5) / filtro(50, -5)) < -20);
    assert.ok(dB(filtro(50, 5) / filtro(5000, 5)) < -20);
  });
});

describe('el silencio y el panorama', () => {
  it('el silencio calla la salida y no lo que vuelve a la matriz', () => {
    const { vuelta, salida, izq, der } = nuevoCanal({ abierto: 0 }).tocar(1, seno(1000, 0.5));
    assert.ok(pico(vuelta) > 0.4);
    for (const x of [salida, izq, der]) assert.ok(pico(x) < 1e-6);
  });

  it('la ley es la de la placa: 1,1 en un extremo, 0,825 en el centro y nada al otro lado', () => {
    for (const pan of [-1, -0.4, 0, 1]) {
      const c = nuevoCanal({ pan });
      const r = c.tocar(0.5, seno(1000), { desde: 0.3 });
      const s = c.nivel(r.salida, 1000);
      const p = panorama(pan);
      cerca(c.nivel(r.izq, 1000) / s, p.izq, 0.002);
      cerca(c.nivel(r.der, 1000) / s, p.der, 0.002);
    }
    cerca(panorama(0).izq, 0.825, 1e-9);
    cerca(panorama(-1).izq, 1.1, 1e-9);
  });
});

describe('la medida', () => {
  const ultima = (senal, mandos = {}) => {
    const c = nuevoCanal({ medir: true, ...mandos });
    c.tocar(1, senal);
    return c.medidas.at(-1);
  };

  it('Signal no se entera de la continua, y Control sí', () => {
    const m = ultima(() => 0.5);
    cerca(m.dc, 0.5 * vca.ganancia, 1e-3);
    cerca(m.signal, 0, 1e-3);
  });

  it('un seno de 2,7 V p-p lleva la aguja de Signal al fondo', () => {
    const m = ultima(seno(1000, 2.7 / 2 / 4 / vca.ganancia));
    cerca(m.signal * 4 / outputChannelConfig.voltmeter.signalFullScale, 1, 0.05);
  });

  it('lee delante del silencio, y dormido deja la aguja a cero', () => {
    assert.ok(ultima(seno(1000, 0.5), { abierto: 0 }).signal > 0.1);
    const c = nuevoCanal({ medir: true });
    c.tocar(0.5, seno(1000, 0.5));
    c.tocar(4, null);
    assert.deepEqual({ ...c.medidas.at(-1) }, { type: 'meter', peak: 0, rms: 0, signal: 0, dc: 0 });
  });

  it('y sin nadie que mire no manda nada', () => {
    const c = nuevoCanal();
    c.tocar(0.5, seno(1000));
    assert.equal(c.medidas.length, 0);
  });
});
