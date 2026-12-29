/**
 * Suave, solo a la mano (F1i6): deshacer, rehacer, los pasos de los tutoriales, reiniciar un mando, un módulo o un panel,
 * entrar en una sala y seguir una sesión parada ponen los valores al momento (utils/deGolpe.js).
 */
import '../mocks/localStorage.mock.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alMomento, deGolpe, MOMENTO } from '../../src/assets/js/utils/deGolpe.js';
import { setParamSmooth } from '../../src/assets/js/core/engine.js';
import { applyPatch } from '../../src/assets/js/stateSerializer.js';
import { Metas } from '../../src/assets/js/tutoriales/metas.js';

const fuente = (f) => readFileSync(new URL(`../../src/assets/js/${f}`, import.meta.url), 'utf8');

describe('Suave, solo a la mano', () => {
  it('deshacer, rehacer y volver a un paso de un tutorial: aplicar solo lo que cambia', async () => {
    const vistas = [], ui = { deserialize: () => vistas.push(deGolpe()) };
    const app = { _filterModules: { f: ui }, _slewLimiterUIs: { s: ui }, _panel1EchoUI: ui, dormancyManager: { flushPendingUpdate: () => vistas.push(deGolpe()) } };
    const deps = { soloDiferencias: true, sessionManager: { applyingPatch() {} }, flashGlow() {} };
    await applyPatch({ modules: { slewLimiters: { s: {} }, echo: {} } }, app, deps);
    assert.deepEqual(vistas, [MOMENTO, MOMENTO, MOMENTO]);
    assert.equal(deGolpe(), false);
  });

  it('lo que un tutorial pone o devuelve de una vez, sí; lo que gira poco a poco, como una mano, no', () => {
    const vistas = [], mando = { leer: () => 1, poner: () => vistas.push(deGolpe()) };
    const metas = Object.assign(Object.create(Metas.prototype), { mando: () => mando, leer: () => 1, destino: () => 3 });
    metas.hacer({ mando: 'osc/1/frequency', poner: 3 });
    metas.recordar({ mando: 'osc/1/frequency' })();
    assert.deepEqual(vistas, [MOMENTO, MOMENTO]);
    assert.doesNotMatch(fuente('tutoriales/index.js'), /alMomento/);
  });

  it('reiniciar, entrar en una sala y seguir una sesión', () => {
    assert.match(fuente('app.js'), /_handleContextReset\(detail\) \{\s*alMomento\(/);
    assert.match(fuente('sala/enlaceSynthi.js'), /sustituir\(\) \{[^}]*alMomento\(\(\) => this\.aplicar\(claves\)\)/);
    assert.match(fuente('sesion/reproductor.js'), /alMomento\(\(\) => this\._poner\(claves\)\)/);
  });

  it('ni MIDI, ni OSC, ni un mando arrastrado llevan la marca', () => {
    for (const f of ['ui/knob.js', 'midi/midiLearnManager.js', 'modules/outputChannel.js', 'sala/puenteSynthi.js']) assert.doesNotMatch(fuente(f), /alMomento/, f);
  });

  it('un nivel se funde en 5 ms; una tensión salta; y a mano, lo de siempre', () => {
    const pedido = [], ctx = { currentTime: 2 };
    const param = { cancelScheduledValues() {}, setValueAtTime: (v) => pedido.push(['ya', v]), setTargetAtTime: (v, t, tau) => pedido.push([v, tau]) };
    alMomento(() => { setParamSmooth(param, 1, ctx, { ramp: 0.015 }); setParamSmooth(param, 2, ctx, { ramp: 0.015, tension: true }); });
    setParamSmooth(param, 3, ctx, { ramp: 0.015, tension: true });
    assert.deepEqual(pedido, [[1, 0.0012], ['ya', 2], [3, 0.015]]);
  });
});
