/**
 * Los mandos que comparte la sala (sala/mandos.js): todo lo que guarda un patch
 * tiene su clave, y lo que se lee de un mando es lo que guardaría el patch.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../mocks/localStorage.mock.js';
import { synthi } from '../mocks/synthi.mock.js';

globalThis.window ??= { addEventListener() {}, removeEventListener() {} };

const { mandosDe, ponerEnRuta } = await import('../../src/assets/js/sala/mandos.js');
const { serializeCurrentState } = await import('../../src/assets/js/stateSerializer.js');

/** Un patch en una lista plana: sitio → valor. */
function hojas(v, ruta = '', todas = {}) {
  if (v && typeof v === 'object') for (const k of Object.keys(v)) hojas(v[k], ruta ? `${ruta}/${k}` : k, todas);
  else todas[ruta] = v;
  return todas;
}
const otro = (v) => ({ hi: 'lo', lo: 'hi', signal: 'control', control: 'signal' }[v] ?? (typeof v === 'boolean' ? !v : v === 1 ? 0 : v === 0 ? 1 : v / 2));
/** Los que se guardan en los patches. */
const guardados = (app) => new Map([...mandosDe(app)].filter(([, m]) => m.ruta));
const cerca = (a, b) => (typeof a === 'number' ? Math.abs(a - b) < 1e-9 : a === b);

describe('Sala: los mandos', () => {
  it('cada sitio del patch tiene su mando, y lee lo mismo', () => {
    const app = synthi();
    const guardado = hojas(serializeCurrentState(app).modules);
    const porRuta = new Map([...guardados(app).values()].map(m => [m.ruta.join('/'), m]));
    // La transposición de los teclados no tiene mando en el panel, y lo grabado viaja a trozos
    const sin = Object.keys(guardado).filter(r => !porRuta.has(r));
    assert.deepEqual(sin, ['keyboards/upper/pitchOffset', 'keyboards/lower/pitchOffset', 'sequencer/memoria']);
    for (const [ruta, m] of porRuta) {
      assert.ok(cerca(m.leer(), guardado[ruta]), `${ruta}: ${m.leer()} y en el patch ${guardado[ruta]}`);
      assert.ok(m.vale(m.leer()), ruta);
    }
  });

  it('si los patches guardan una sección nueva, aquí se nota', () => {
    const codigo = readFileSync(new URL('../../src/assets/js/stateSerializer.js', import.meta.url), 'utf8');
    const secciones = new Set([...codigo.matchAll(/state\.modules\.(\w+) =/g)].map(m => m[1]));
    const compartidas = new Set([...guardados(synthi()).values()].map(m => m.ruta[0]));
    assert.deepEqual([...secciones].filter(s => !compartidas.has(s)), ['matrixAudio', 'matrixControl'], 'los pines van aparte');
  });

  it('poner uno cambia ese sitio del patch y ningún otro, sin contar como gesto de aquí', () => {
    const app = synthi();
    for (const [clave, m] of guardados(app)) {
      const antes = hojas(serializeCurrentState(app).modules);
      const ruta = m.ruta.join('/');
      const valor = otro(m.leer());
      m.poner(valor);
      const despues = hojas(serializeCurrentState(app).modules);
      assert.ok(cerca(despues[ruta], valor), `${clave}: ${despues[ruta]} en vez de ${valor}`);
      assert.deepEqual(Object.keys(despues).filter(r => !cerca(antes[r], despues[r])), [ruta], clave);
    }
    assert.equal(app._keyboardKnobs.upper.pitchSpread.avisos + app._noiseUIs['panel3-noise-1'].knobs.level.avisos, 0);
    assert.equal(app.palancaRetrigger.s, 'b', 'la palanca acompaña al módulo');
  });

  it('en el historial se escribe en el mismo sitio', () => {
    const app = synthi();
    const estado = serializeCurrentState(app);
    for (const m of guardados(app).values()) {
      const valor = otro(m.leer());
      ponerEnRuta(estado, m.ruta, valor);
      m.poner(valor);
    }
    const a = hojas(estado.modules), b = hojas(serializeCurrentState(app).modules);
    assert.deepEqual(Object.keys(a).filter(k => !cerca(a[k], b[k])), []);
    assert.doesNotThrow(() => { ponerEnRuta({}, ['a', 'b'], 1); ponerEnRuta({ modules: {} }, ['a', 'b'], 1); });
  });

  it('lo que se comparte sin guardarse en los patches: la nota que retiene cada teclado, y lo grabado a trozos', () => {
    const app = synthi();
    const sin = [...mandosDe(app)].filter(([, m]) => !m.ruta);
    assert.deepEqual(sin.map(([k]) => k), ['teclado/upper/retenida', 'teclado/lower/retenida', ...Array.from({ length: 64 }, (_, i) => `secuenciador/memoria/${i}`)]);
    const [, trozo] = sin.at(-1);
    assert.equal(trozo.leer(), '');
    trozo.poner('x');
    assert.equal(app._sequencerModule.bloques[63], 'x');
    assert.ok(trozo.vale('') && !trozo.vale('x') && !trozo.vale(null));
    const [, m] = sin[0];
    assert.equal(m.leer(), '60/90');
    const antes = hojas(serializeCurrentState(app).modules);
    m.poner('72/3');
    assert.equal(m.leer(), '72/3');
    assert.deepEqual(hojas(serializeCurrentState(app).modules), antes);
    for (const v of ['60', '60/128', '128/1', '-1/5', '60/5/5', ' 60/5', 60, null, '']) assert.equal(m.vale(v), false, String(v));
    assert.ok(m.vale('-') && m.vale('0/0') && m.vale('127/127'));
  });

  it('las claves no cambian: son el idioma común de versiones distintas', () => {
    const claves = [...mandosDe(synthi()).keys()];
    assert.equal(new Set(claves).size, claves.length);
    assert.ok(claves.every(k => k.length <= 64));
    for (const k of ['osc/12/frequency', 'osc/1/range', 'ruido/2/colour', 'azar/key', 'env/3/mode', 'lp/1/frequency', 'hp/4/level', 'anillo/3/level',
      'reverb/mix', 'eco/feedback', 'osciloscopio/focus', 'frecuencimetro/range', 'octava/8', 'entrada/1', 'envio/4/level', 'retorno/1/level',
      'voltimetro/8', 'slew/3/rate', 'seguidor/2/level', 'pvc/range', 'teclado/upper/retrigger', 'teclado/lower/gateLevel', 'secuenciador/clockRate',
      'secuenciador/key4', 'secuenciador/palanca/key4', 'secuenciador/palanca/runClock', 'joystick/left/x', 'joystick/right/rangeY',
      'salida/1/level', 'salida/8/power', 'salida/3/filter', 'salida/3/pan']) assert.ok(claves.includes(k), k);
  });

  it('lo disparatado no vale, y lo que está cogido lo dice', () => {
    const app = synthi();
    const m = mandosDe(app);
    for (const [k, v] of [['ruido/1/level', '3'], ['ruido/1/level', NaN], ['salida/1/power', 1], ['voltimetro/1', 'otro'], ['osc/1/range', 'medio'],
      ['teclado/upper/retrigger', 2], ['secuenciador/palanca/b', 'on'], ['joystick/left/x', null]]) assert.equal(m.get(k).vale(v), false, `${k} ${v}`);
    m.get('salida/1/level').poner(99);
    assert.equal(m.get('salida/1/level').leer(), 10);
    assert.equal(m.get('joystick/left/y').cogido(), true);
    assert.equal(m.get('joystick/right/y').cogido(), false);
    app._envelopeShaperUIs.envelopeShaper1.knobs.attack.dragging = true;
    app._outputFadersModule.channels[0].faderCogido = true;
    assert.deepEqual([...m].filter(([, x]) => x.cogido()).map(([k]) => k), ['env/1/attack', 'joystick/left/x', 'joystick/left/y', 'salida/1/level']);
  });
});
