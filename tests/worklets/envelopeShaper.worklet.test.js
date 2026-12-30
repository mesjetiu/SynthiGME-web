/**
 * Las envolventes, contra el worklet de verdad (design/envolventes/banco.mjs): lo que hace el
 * circuito de Datanomics de 1982, planos D100-17 y D100-08. Los números, resueltos aparte desde las
 * piezas, en design/envolventes/circuito.mjs. Todo en voltios.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { nuevaEnvolvente, cuando, FS } from '../../design/envolventes/banco.mjs';
import envelopeShaperConfig, { ENV_MODES } from '../../src/assets/js/configs/modules/envelopeShaper.config.js';

const { GATED_FR, FREE_RUN, GATED, TRIGGERED, HOLD } = ENV_MODES;
const PICO = envelopeShaperConfig.circuito.tope.alto;

const maximo = (x) => x.reduce((m, v) => Math.max(m, v), -Infinity);
const cerca = (x, y, margen, que = '') => assert.ok(Math.abs(x - y) <= margen, `${que} ${x}, y se esperaba ${y} ± ${margen}`);
const seno = (pico, hz = 1000) => (t) => pico * Math.sin(2 * Math.PI * hz * t);
/** Mayor salto entre dos muestras seguidas. */
const salto = (x) => x.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - x[i - 1])) : 0), 0);

describe('Envolvente: la puerta', () => {
  const arranca = (tomas, mandos) => maximo(nuevaEnvolvente(mandos).pasar(0.3, tomas).env) > 5;

  it('la de control abre a 1,23 V y no antes', () => {
    assert.ok(!arranca({ puerta: 1.2 }));
    assert.ok(arranca({ puerta: 1.26 }));
  });

  it('una vez abierta, aguanta hasta 0,94 V', () => {
    const e = nuevaEnvolvente({ sustain: 5 });
    e.pasar(0.1, { puerta: 5 });
    assert.ok(e.pasar(0.1, { puerta: 0.96 }).env.at(-1) > 5);
    assert.equal(e.pasar(0.2, { puerta: 0.9 }).env.at(-1), 0);
  });

  it('una tensión negativa no la abre', () => assert.ok(!arranca({ puerta: -8 })));

  it('la de señal pide un seno de 1,9 V de pico; una tensión quieta no la abre', () => {
    assert.ok(!arranca({ disparo: seno(1.8) }));
    assert.ok(arranca({ disparo: seno(1.95) }));
    assert.ok(!arranca({ disparo: 0.5 }));
  });

  it('un seno grave la tiene abierta sin parpadear', () => {
    const e = nuevaEnvolvente({ sustain: 5 });
    e.pasar(0.3, { disparo: seno(4, 40) });
    const { env } = e.pasar(0.5, { disparo: seno(4, 40) });
    cerca(Math.min(...env), 8.48, 0.02);
    cerca(maximo(env), 8.48, 0.02);
  });
});

describe('Envolvente: el botón', () => {
  it('no pasa por el Delay ni por el selector', () => {
    const e = nuevaEnvolvente({ mode: HOLD, delay: 10, sustain: 5 });
    e.boton(true);
    cerca(e.pasar(0.2).env.at(-1), 8.48, 0.02);
    e.boton(false);
    assert.equal(e.pasar(0.2).env.at(-1), 0, 'en Hold tampoco se queda');
  });

  it('un toque que llega y se va entre dos bloques suena y termina', () => {
    const e = nuevaEnvolvente();
    e.boton(true);
    e.boton(false);
    const { env } = e.pasar(0.3);
    assert.ok(maximo(env) > 5);
    assert.equal(env.at(-1), 0);
  });
});

describe('Envolvente: el Delay', () => {
  const tarda = (mandos, tomas = {}) => cuando(nuevaEnvolvente({ sustain: 5, ...mandos }).pasar(9, { puerta: 5, ...tomas }).env, (v) => v > 0.5);

  it('va en línea recta con el mando: 1,66 s por división', () => {
    cerca(tarda({ delay: 2 }), 2.25, 0.02);
    cerca(tarda({ delay: 4 }), 5.58, 0.02);
  });

  it('por debajo de 0,6 no hay', () => assert.ok(tarda({ delay: 0.6 }) < 0.002));

  it('la matriz lo alarga con tensión positiva, 0,69 s por voltio', () => {
    cerca(tarda({ delay: 3 }, { delay: 1 }) - tarda({ delay: 3 }), 0.693, 0.01);
    cerca(tarda({ delay: 3 }, { delay: -1 }) - tarda({ delay: 3 }), -0.693, 0.01);
  });

  it('en Triggered y en Hold, un disparo más corto que él no hace nada', () => {
    for (const mode of [TRIGGERED, HOLD]) {
      const e = nuevaEnvolvente({ mode, delay: 1 });
      e.pasar(0.3, { puerta: 5 });
      assert.equal(maximo(e.pasar(1, { puerta: 0 }).env), 0);
      assert.ok(maximo(e.pasar(0.65, { puerta: 5 }).env) > 5, 'y uno más largo, sí');
    }
  });

  it('en Gated, soltar antes de que acabe aborta el ciclo', () => {
    const e = nuevaEnvolvente({ delay: 1 });
    e.pasar(0.3, { puerta: 5 });
    assert.equal(maximo(e.pasar(2, { puerta: 0 }).env), 0);
  });

  it('un segundo disparo durante él no lo empieza de nuevo', () => {
    const e = nuevaEnvolvente({ delay: 1, sustain: 5 });
    e.pasar(0.3, { puerta: 5 });
    e.pasar(0.05, { puerta: 0 });
    cerca(0.35 + cuando(e.pasar(1, { puerta: 5 }).env, (v) => v > 0.5), 0.59, 0.02);
  });
});

describe('Envolvente: Attack, Decay y Release', () => {
  const ataque = (attack, tomas = {}) => {
    const e = nuevaEnvolvente({ attack });
    e.boton(true);
    return cuando(e.pasar(1, tomas).env, (v) => v > 5);
  };
  const caida = (mandos, tomas = {}) => {
    const e = nuevaEnvolvente({ sustain: 5, ...mandos });
    e.boton(true);
    const desde = e.pasar(0.1).env.at(-1);
    e.boton(false);
    return cuando(e.pasar(2, tomas).env, (v) => v < desde / Math.E);
  };

  it('cada división multiplica el tiempo por 2,75', () => {
    cerca(ataque(5) / ataque(4), 2.75, 0.03);
    cerca(caida({ release: 5 }) / caida({ release: 4 }), 2.75, 0.03);
  });

  it('el Release en 5 baja a 1/e en 215 ms', () => cerca(caida({ release: 5 }), 0.2147, 0.002));

  it('la matriz los alarga con tensión positiva: 2,33 veces por voltio', () => {
    cerca(ataque(4, { attack: 1 }) / ataque(4), 2.33, 0.03);
    cerca(caida({ release: 4 }, { release: 1 }) / caida({ release: 4 }), 2.33, 0.03);
    const decae = (cv) => {
      const e = nuevaEnvolvente({ decay: 4 });
      e.boton(true);
      return cuando(e.pasar(1, { decay: cv }).env.slice(200), (v) => v < 3);
    };
    cerca(decae(1) / decae(0), 2.33, 0.05);
  });

  it('la caída es una curva de condensador: en tiempos iguales pierde la misma proporción', () => {
    const e = nuevaEnvolvente({ sustain: 5, release: 5 });
    e.boton(true);
    e.pasar(0.1);
    e.boton(false);
    const { env } = e.pasar(0.6);
    const en = (s) => env[Math.round(s * FS)];
    cerca(en(0.2) / en(0.1), en(0.5) / en(0.4), 0.001);
  });

  it('el ataque también se dobla, y topa en 10,5 V', () => {
    const e = nuevaEnvolvente({ attack: 6 });
    e.boton(true);
    const { env } = e.pasar(0.2);
    const [a, b, c] = [0, 0.1, 0.19].map((s) => env[Math.round(s * FS)]);
    assert.ok((b - a) / 0.1 > (c - b) / 0.09 * 1.2, 'sube cada vez más despacio');
    cerca(maximo(e.pasar(1).env), PICO, 1e-5);
  });

  it('un disparo durante el Release ataca desde donde estaba, sin saltar', () => {
    const e = nuevaEnvolvente({ sustain: 5, attack: 4, release: 6 });
    e.boton(true);
    e.pasar(0.3);
    e.boton(false);
    const antes = e.pasar(0.3).env.at(-1);
    e.boton(true);
    const { env } = e.pasar(0.05);
    assert.ok(antes > 2);
    cerca(env[0], antes, 0.05);
    assert.ok(env.at(-1) > antes);
  });

  for (const mando of ['attack', 'decay', 'release']) {
    it(`mover ${mando} en su fase sigue desde donde estaba`, () => {
      const e = nuevaEnvolvente({ sustain: 3, [mando]: 6 });
      e.boton(true);
      if (mando === 'release') { e.pasar(0.1); e.boton(false); }
      const antes = e.pasar(0.1).env.at(-1);
      e.poner({ [mando]: 8 });
      cerca(e.pasar(0.01).env[0], antes, 0.02);
    });
  }
});

describe('Envolvente: el Sustain', () => {
  const sostiene = (sustain, cv = 0) => {
    const e = nuevaEnvolvente({ sustain });
    e.boton(true);
    return e.pasar(0.2, { sustain: cv }).env.at(-1);
  };

  it('1,7 V por división, y a partir de 6,2 ya está en el tope', () => {
    cerca(sostiene(0), 0, 1e-3);
    cerca(sostiene(2), 3.39, 0.01);
    cerca(sostiene(5), 8.48, 0.01);
    cerca(sostiene(6.3), PICO, 1e-5);
  });

  it('una tensión positiva por la matriz lo baja', () => {
    cerca(sostiene(5, 2), 5.65, 0.01);
    cerca(sostiene(2, -2), 6.22, 0.02);
  });
});

describe('Envolvente: los modos', () => {
  const ciclos = (env) => env.reduce((n, v, i) => n + (i > 0 && env[i - 1] < 5 && v >= 5 ? 1 : 0), 0);

  it('Triggered hace un ciclo y se cierra solo, aunque la puerta siga', () => {
    const { env } = nuevaEnvolvente({ mode: TRIGGERED, sustain: 5 }).pasar(1, { puerta: 5 });
    assert.equal(ciclos(env), 1);
    assert.equal(env.at(-1), 0);
  });

  it('Free Run repite solo; Gated F/R, mientras haya puerta', () => {
    assert.ok(ciclos(nuevaEnvolvente({ mode: FREE_RUN }).pasar(0.5).env) > 20);
    const e = nuevaEnvolvente({ mode: GATED_FR });
    assert.equal(ciclos(e.pasar(0.5).env), 0);
    assert.ok(ciclos(e.pasar(0.5, { puerta: 5 }).env) > 20);
    e.pasar(0.1, { puerta: 0 });
    assert.equal(ciclos(e.pasar(0.5, { puerta: 0 }).env), 0);
  });

  it('Free Run, todo al mínimo, da 113 ciclos por segundo', () => {
    cerca(ciclos(nuevaEnvolvente({ mode: FREE_RUN }).pasar(4).env) / 4, 113, 0.7);
  });

  it('en los que se cierran solos, el Sustain dice de dónde sale el Release', () => {
    // Con Decay corto y Release largo, el codo está en 2,33 veces la salida de IC11
    const codo = (sustain) => {
      const { env } = nuevaEnvolvente({ mode: TRIGGERED, sustain, release: 8 }).pasar(0.06, { puerta: 5 });
      return env.at(-1);
    };
    cerca(codo(0), 1.56, 0.1);
    cerca(codo(10), 8.5, 0.2);
  });

  it('el Delay se arma por flanco: en Free Run, si el Sustain cierra la puerta ya en reposo, se queda parada hasta otro flanco', () => {
    // D100-17 C1: la línea va al reloj de un 4013. No es un fallo: design/caza-bugs-2026-12/sonido.md
    const parada = () => {
      const e = nuevaEnvolvente({ mode: FREE_RUN, attack: 3, decay: 3, release: 3 });
      e.pasar(6, { sustain: seno(4, 1) });
      assert.equal(ciclos(e.pasar(2).env), 0, 'ni quitando el pin');
      return e;
    };
    const conBoton = parada();
    conBoton.boton(true);
    conBoton.pasar(0.1);
    conBoton.boton(false);
    assert.ok(ciclos(conBoton.pasar(2).env) > 5, 'el botón GATE la saca');
    const conSelector = parada();
    conSelector.poner({ mode: GATED });
    conSelector.pasar(0.1);
    conSelector.poner({ mode: FREE_RUN });
    assert.ok(ciclos(conSelector.pasar(2).env) > 5, 'y el selector');
  });

  it('Hold aguanta sin puerta hasta que se mueve el selector', () => {
    for (const mode of [GATED, TRIGGERED, GATED_FR]) {
      const e = nuevaEnvolvente({ mode: HOLD, sustain: 5 });
      e.pasar(0.1, { puerta: 5 });
      cerca(e.pasar(1, { puerta: 0 }).env.at(-1), 8.48, 0.01);
      e.poner({ mode });
      assert.equal(e.pasar(0.3, { puerta: 0 }).env.at(-1), 0, `a ${mode}`);
    }
  });
});

describe('Envolvente: el piloto', () => {
  it('luce con la puerta abierta: ni en el Delay ni en el Release', () => {
    const e = nuevaEnvolvente({ delay: 1, sustain: 5, release: 7 });
    e.pasar(0.9, { puerta: 5 });
    e.pasar(0.5, { puerta: 0 });
    assert.deepEqual(e.pilotos.map((p) => p.encendido), [true, false]);
    cerca(e.pilotos[0].t, 0.59, 0.03);
    cerca(e.pilotos[1].t, 0.92, 0.03);
  });
});

describe('Envolvente: los dos niveles', () => {
  it('Envelope Level va de −10,5 a +10,5 V, con el cero en medio', () => {
    for (const [envelopeLevel, v] of [[5, PICO], [2.5, PICO / 2], [0, 0], [-5, -PICO]]) {
      const e = nuevaEnvolvente({ sustain: 10, envelopeLevel });
      e.boton(true);
      cerca(e.pasar(0.1).env.at(-1), v, 1e-3);
    }
  });

  const sonando = (mandos, pico = 0.2) => {
    const e = nuevaEnvolvente({ sustain: 10, ...mandos });
    e.boton(true);
    e.pasar(0.2, { senal: seno(pico) });
    return maximo(e.pasar(0.05, { senal: seno(pico) }).senal);
  };

  it('la señal sale con 9 dB por voltio de envolvente', () => {
    const dB = 20 * Math.log10(sonando({ sustain: 5 }) / sonando({ sustain: 10 }));
    cerca(dB, -9 * (PICO - 8.48), 0.2);
  });

  it('a tope gana 13 dB, y se recorta en 10 V', () => {
    cerca(sonando({}) / 0.2, 4.46, 0.03);
    cerca(sonando({}, 4), 10, 0.3);
  });

  it('en reposo no suena, y Signal Level a cero la calla', () => {
    assert.ok(maximo(nuevaEnvolvente().pasar(0.1, { senal: seno(4) }).senal) < 1e-3);
    assert.equal(sonando({ signalLevel: 0 }), 0);
  });

  it('Envelope Level no toca lo que suena', () => {
    cerca(sonando({ envelopeLevel: -5 }), sonando({ envelopeLevel: 5 }), 1e-6);
  });

  it('girar un nivel de golpe no chasquea', () => {
    const e = nuevaEnvolvente({ sustain: 10 });
    e.boton(true);
    const antes = e.pasar(0.2, { senal: 1 });
    e.poner({ envelopeLevel: -5, signalLevel: 0 });
    const luego = e.pasar(0.2, { senal: 1 });
    for (const k of ['env', 'senal']) {
      assert.ok(Math.abs(luego[k].at(-1) - antes[k].at(-1)) > 3, `${k} cambia`);
      assert.ok(salto([antes[k].at(-1), ...luego[k]]) < 0.15, `${k} sin saltos`);
    }
  });
});

describe('Envolvente: que nada la deje rota', () => {
  it('un NaN por la matriz no se queda dentro', () => {
    const tomas = ['senal', 'disparo', 'puerta', 'delay', 'attack', 'decay', 'sustain', 'release'];
    const e = nuevaEnvolvente({ sustain: 5 });
    e.boton(true);
    e.pasar(0.05, Object.fromEntries(tomas.map((k) => [k, NaN])));
    e.boton(false);
    e.pasar(0.2);
    e.boton(true);
    const { env, senal } = e.pasar(0.2, { senal: seno(0.2) });
    cerca(env.at(-1), 8.48, 0.02);
    assert.ok(senal.every(Number.isFinite));
  });

  it('stop la para', () => {
    const e = nuevaEnvolvente();
    e.procesador.port.onmessage({ data: { type: 'stop' } });
    assert.equal(e.procesador.process([], [[new Float32Array(128)], [new Float32Array(128)]]), false);
  });
});
