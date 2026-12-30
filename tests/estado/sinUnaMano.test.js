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
    assert.match(fuente('sala/enlaceSynthi.js'), /sustituir\(\) \{[^}]*this\.aplicar\(claves, \{ sinMano: true \}\)/);
    assert.match(fuente('sala/enlaceSynthi.js'), /if \(!sinMano\) return poner\(\);[^}]*alMomento\(poner\)/);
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

  it('todo a la vez, aunque aplicar el patch lleve tiempo: las órdenes salen al acabar, en su orden, y también si algo falla', () => {
    const pedido = [], ctx = { currentTime: 2 };
    const param = (n) => ({ cancelScheduledValues() {}, setValueAtTime: (v, t) => pedido.push([n, v, t]), setTargetAtTime: (v, t) => pedido.push([n, v, t]) });
    const cambiar = () => {
      setParamSmooth(param('a'), 1, ctx); ctx.currentTime = 2.03;
      setParamSmooth(param('b'), 2, ctx, { tension: true });
      assert.deepEqual(pedido, []);
      throw new Error('a medias');
    };
    assert.throws(() => alMomento(cambiar), /a medias/);
    assert.deepEqual(pedido, [['a', 1, 2.03], ['b', 2, 2.03]]);
    assert.equal(deGolpe(), false);
  });

  it('el panorama queda clavado al acabar el fundido, y no se lleva por delante lo que llegue justo después', () => {
    const pedido = [], ctx = { currentTime: 2 };
    const param = { cancelScheduledValues: (t) => pedido.push(['quita', t]), setValueAtTime: (v, t) => pedido.push(['clava', v, t]), setTargetAtTime: (v) => pedido.push(['va', v]) };
    const mover = (v) => setParamSmooth(param, v, ctx, { clavar: true });
    alMomento(() => mover(1));
    ctx.currentTime = 2.002; mover(0.5);
    ctx.currentTime = 2.5; mover(0.6);
    assert.deepEqual(pedido, [['va', 1], ['clava', 1, 2.005], ['quita', 2.002], ['va', 0.5], ['va', 0.6]]);
    assert.match(fuente('core/engine.js'), /clavar: nombre === 'pan'/);
  });
});
