/**
 * Conciertos al azar, siempre los mismos (con semilla): se toca de todo mientras se graba, se guarda, se abre en un Synthi que
 * estaba de otra manera y se reproduce. Al acabar tiene que estar igual, y cada tecla haber sonado a su hora.
 */
import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { montar, pasar, reloj, nuevoReloj, PARAMETROS } from './_synthi.js';

const { desde } = await import('../../src/assets/js/core/origen.js');
const { leerSesion, escribirSesion, SesionInvalida } = await import('../../src/assets/js/sesion/fichero.js');

/** mulberry32 */
function azarDe(semilla) {
  let a = semilla;
  const r = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.n = (n) => Math.floor(r() * n);
  r.uno = (lista) => lista[r.n(lista.length)];
  return r;
}

const ORIGENES = ['mano', 'midi', 'osc', 'sala'];

/** Un gesto cualquiera, como los deja la interfaz: moviendo y avisando. */
async function gesto(app, azar) {
  const avisar = () => document.dispatchEvent(new CustomEvent('synth:userInteraction'));
  const tecla = `tecla/upper/${36 + azar.n(12)}`;
  await azar.uno([
    () => desde(azar.uno(ORIGENES), () => app.knob(1 + azar.n(2), azar.uno(PARAMETROS)).setValue(azar())),
    async () => {
      const k = app.knob(1 + azar.n(2), azar.uno(PARAMETROS));
      for (let i = 0; i < 8; i++) { k.setValue(azar()); avisar(); await pasar(1 + azar.n(20), 1); }
      app.historial.commitInteraction();
    },
    () => { app.largeMatrixAudio.ponerPin(azar.n(8), azar.n(8), azar.uno(['WHITE', 'RED', 'GREY', null, null])); avisar(); app.historial.commitInteraction(); },
    () => app.pulsados.pulsar(tecla, 1 + azar.n(127), azar.uno(['aqui', 'osc', 'sala:x'])),
    () => { for (const q of ['aqui', 'osc', 'sala:x']) app.pulsados.soltar(tecla, q); },
    () => app.pulsados.toque(`boton/${azar.uno(['runForward', 'stop', 'stepForward'])}`),
    () => app._joystickModules.left.setPosition(azar() * 2 - 1, azar() * 2 - 1),
    () => { app._oscillatorUIs['panel3-osc-1'].ponerRango(azar.uno(['hi', 'lo'])); avisar(); app.historial.commitInteraction(); },
    () => app._keyboardModules.upper.ponerRetenida(azar.uno(['-', '40/90', '52/100'])),
    async () => {
      const otro = structuredClone(app._serializeCurrentState());
      otro.modules.oscillators['panel3-osc-1'].knobs = PARAMETROS.map(() => azar());
      await app._applyPatch(otro);
      app.historial.clear();
    },
    () => app.historial.undo(),
    () => app.historial.redo()
  ])();
}

const comoEsta = (app) => Object.fromEntries([...app.grabadora.leer()].sort(([x], [y]) => (x < y ? -1 : 1)));

/** Los números, con lo que se redondea al grabar. */
function igual(hay, esperado) {
  assert.deepEqual(Object.keys(hay), Object.keys(esperado));
  for (const [k, v] of Object.entries(esperado)) {
    if (typeof v === 'number') assert.ok(Math.abs(hay[k] - v) < 2e-6, `${k}: ${hay[k]} y no ${v}`);
    else assert.equal(hay[k], v, k);
  }
}

const lista = (app, cero) => app.sonado.map(([t, clave, v]) => [t - cero, clave, v]);

beforeEach(() => { nuevoReloj(); mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }); });
afterEach(() => { mock.timers.reset(); document.body.innerHTML = ''; });

describe('sesión: conciertos al azar', () => {
  for (let semilla = 1; semilla <= 40; semilla++) {
    it(`semilla ${semilla}: acaba igual, y cada tecla a su hora`, async () => {
      const azar = azarDe(semilla);
      const a = montar();
      for (let i = 0; i < 6; i++) await gesto(a, azar);
      await pasar(50);
      a.sonado.length = 0;
      const teniaPuesto = a.pulsados.bajadas();
      a.grabadora.empezar();
      const cero = reloj();
      for (let i = 0; i < 60; i++) { await gesto(a, azar); await pasar(azar.n(150)); }
      const esperado = comoEsta(a);
      const s = leerSesion(escribirSesion({ nombre: 'x', ...a.grabadora.parar() }));
      const sono = [...teniaPuesto.map(([k, v]) => [0, k, v]), ...lista(a, cero)];
      const dura = reloj() - cero;
      assert.ok(Math.abs(s.duracion - dura) <= 1);

      document.body.innerHTML = '';
      const b = montar();
      for (let i = 0; i < 10; i++) await gesto(b, azar);
      for (const [k] of b.pulsados.bajadas()) for (const q of ['aqui', 'osc', 'sala:x']) b.pulsados.soltar(k, q);
      await pasar(50);
      b.sonado.length = 0;
      b.reproductor.cargar(s);
      const otroCero = reloj();
      b.reproductor.tocar();
      // Con la página dormida un rato en la mitad de los casos: sale todo junto, y en su orden
      const dormida = semilla % 2 === 0;
      if (dormida) await pasar(s.duracion + 100, 1700);
      await pasar(s.duracion + 200, 5);
      assert.equal(b.reproductor.estado, 'parado');
      igual(comoEsta(b), esperado);
      // Al acabar se sueltan las que aún estaban pulsadas: eso no lo tocó nadie
      const suena = lista(b, otroCero);
      assert.deepEqual(suena.slice(0, sono.length).map(([, ...r]) => r), sono.map(([, ...r]) => r));
      assert.ok(suena.slice(sono.length).every(([, , v]) => v === null));
      if (!dormida) sono.forEach(([t], i) => assert.ok(Math.abs(suena[i][0] - t) <= 10, `${sono[i]} salió en ${suena[i][0]}`));
      assert.equal(b.pulsados.bajadas().length, 0);
    });
  }
});

describe('sesión: ficheros estropeados al azar', () => {
  const buena = async () => {
    const a = montar();
    a.grabadora.empezar();
    const azar = azarDe(7);
    for (let i = 0; i < 40; i++) { await gesto(a, azar); await pasar(30); }
    return escribirSesion({ nombre: 'x', ...a.grabadora.parar() });
  };

  it('cortado por donde sea, se rechaza diciendo por qué', async () => {
    const texto = (await buena()).trimEnd();
    for (let i = 0; i < texto.length; i += 97) assert.throws(() => leerSesion(texto.slice(0, i)), SesionInvalida);
  });

  it('con cualquier cosa cambiada por dentro: o se rechaza, o se reproduce hasta el final', async () => {
    const texto = await buena();
    const azar = azarDe(99);
    const basura = [null, true, -1, 1e300, 0.5, '', 'x', [], {}, [[]], { modules: {} }, 'tecla/upper/60'];
    let entran = 0;
    for (let n = 0; n < 400; n++) {
      const datos = JSON.parse(texto);
      for (let veces = 0; veces < 3; veces++) {
        let sitio = datos;
        for (;;) {
          const k = azar.uno(Object.keys(sitio));
          const dentro = sitio[k];
          if (dentro && typeof dentro === 'object' && Object.keys(dentro).length && azar() < 0.85) { sitio = dentro; continue; }
          sitio[k] = structuredClone(azar.uno(basura));
          break;
        }
      }
      let s;
      try { s = leerSesion(JSON.stringify(datos)); } catch (e) {
        assert.ok(e instanceof SesionInvalida, String(e.stack));
        continue;
      }
      entran++;
      document.body.innerHTML = '';
      const b = montar();
      b.reproductor.cargar(s);
      b.reproductor.tocar();
      await pasar(s.duracion + 100, 50);
      assert.equal(b.reproductor.estado, 'parado', `la ${n} se queda a medias`);
    }
    assert.ok(entran > 20, `solo entran ${entran}: no se está probando nada`);
  });
});
