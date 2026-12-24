import '../mocks/localStorage.mock.js';

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { nuevaEnvolvente, cuando } from '../../design/envolventes/banco.mjs';
import { tiempoDeAttack, tiempoDeCaida, tiempoDeDelay, voltiosDeSustain } from '../../src/assets/js/utils/envolventeD100.js';
import {
  getEnvelopeShaperTimeTooltipInfo, getEnvelopeShaperSustainTooltipInfo,
  getEnvelopeShaperEnvLevelTooltipInfo, getEnvelopeShaperSignalLevelTooltipInfo
} from '../../src/assets/js/utils/tooltipUtils.js';

const parecido = (a, b, margen, que) => assert.ok(Math.abs(a - b) <= margen * b, `${que}: ${a} y ${b}`);

describe('Rótulos de las envolventes: dicen lo que hace el worklet', () => {
  it('Delay', () => {
    for (const dial of [1, 2, 4]) {
      const { env } = nuevaEnvolvente({ delay: dial }).pasar(6, { puerta: 5 });
      parecido(cuando(env, (v) => v > 0.1), tiempoDeDelay(dial), 0.01, `delay ${dial}`);
    }
  });

  it('Attack: hasta el pico', () => {
    for (const dial of [3, 5, 6]) {
      const e = nuevaEnvolvente({ attack: dial, mode: 4 });
      e.boton(true);
      const { env } = e.pasar(1);
      // Con el Sustain a cero y el Decay al mínimo, tras el pico cae en picado
      parecido(env.findLastIndex((v) => v > 10) / 48000, tiempoDeAttack(dial), 0.05, `attack ${dial}`);
    }
  });

  it('Decay y Release: el 95 % de la caída', () => {
    for (const dial of [3, 5]) {
      const e = nuevaEnvolvente({ release: dial, sustain: 5 });
      e.boton(true);
      e.pasar(0.1);
      e.boton(false);
      parecido(cuando(e.pasar(1.5).env, (v) => v < 0.05 * voltiosDeSustain(5)), tiempoDeCaida(dial), 0.02, `release ${dial}`);
    }
  });

  it('Sustain', () => {
    for (const dial of [1, 4, 6, 9]) {
      const e = nuevaEnvolvente({ sustain: dial });
      e.boton(true);
      parecido(e.pasar(0.2).env.at(-1), voltiosDeSustain(dial), 0.001, `sustain ${dial}`);
    }
  });

  it('y así se leen', () => {
    assert.equal(getEnvelopeShaperTimeTooltipInfo('delay')(5), '+0.0 V · 7.24 s');
    assert.equal(getEnvelopeShaperTimeTooltipInfo('attack')(0), '+0.0 V · 1.3 ms');
    assert.equal(getEnvelopeShaperTimeTooltipInfo('release')(10), '+12.0 V · 61.6 s');
    assert.equal(getEnvelopeShaperSustainTooltipInfo()(5), '+8.5 V · 81 %');
    assert.equal(getEnvelopeShaperEnvLevelTooltipInfo()(-5), '−10.5 V · inverted');
    assert.match(getEnvelopeShaperSignalLevelTooltipInfo(4.46, 100)(10), /4\.46.*13/);
  });
});
