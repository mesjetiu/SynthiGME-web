/**
 * El secuenciador en la sesión que se graba, cuando no lo mueve nadie con la mano: al deshacer un sonido de ejemplo, al
 * reiniciar el Synthi y al reiniciar solo su módulo. Y guardar una sesión mientras se graba otra.
 */
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { montar, nuevoReloj, pasar } from './_synthi.js';
import { ENTRADA, secuenciador } from '../mocks/secuenciador.mock.js';

const { setupUndoRedo } = await import('../../src/assets/js/uiInitializer.js');
const { undoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');
const { resetModule, resetToDefaults } = await import('../../src/assets/js/moduleManager.js');
const { ponerLoGrabado } = await import('../../src/assets/js/sonidos/loGrabado.js');
const { Grabadora } = await import('../../src/assets/js/sesion/grabadora.js');
const { pulsados } = await import('../../src/assets/js/core/pulsados.js');

const ADELANTE = 1;

describe('El secuenciador en la sesión que se graba', () => {
  let app, seq, grabadora;
  beforeEach(() => {
    nuevoReloj();
    mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    app = montar();
    seq = secuenciador();
    app._sequencerModule = seq.sec;
    app._sequencerKnobs = {};
    app._defaultValues = { oscillator: {} };
    app._resetKeyboardKnobs = app._resetJoystickKnobs = () => {};
    pulsados.registrar('boton', { pulsar: (b) => seq.sec.pressButton(b) });
    setupUndoRedo(app);
    grabadora = new Grabadora(app);
    seq.sec.pressButton('runForward');
    seq.sec.setSwitch('abKey1', true);
    seq.poner(ENTRADA.ace, 4);
    seq.pulso(3);
    seq.sec.setSwitch('abKey1', false);
    seq.entregar();
    assert.equal(seq.sec.marcha.transporte, ADELANTE);
  });
  afterEach(() => {
    grabadora.parar();
    mock.timers.reset();
    document.body.replaceChildren();
  });

  /** Lo último que se apuntó de esa clave */
  const ultimo = ({ claves, eventos }, clave) => eventos.findLast(([, k]) => claves[k] === clave)?.[2];

  it('al deshacer un sonido de ejemplo, apunta el secuenciador como queda: en marcha y con lo suyo grabado', async () => {
    const memoria = seq.sec.getMemoria();
    assert.notEqual(memoria, '', 'no hay nada grabado');
    grabadora.empezar();
    await undoRedoManager.registrar(async () => {
      ponerLoGrabado(app, { memoria: '' });
      await app._applyPatch(app._serializeCurrentState(), { abrir: true });
    });
    seq.entregar();
    assert.equal(seq.sec.marcha.transporte, 0);
    undoRedoManager.undo();
    await pasar(50);
    assert.equal(seq.sec.marcha.transporte, ADELANTE, 'al deshacer no vuelve la marcha');
    const foto = ultimo(grabadora.parar(), 'patch');
    assert.equal(foto.marcha.transporte, ADELANTE);
    assert.equal(foto.patch.modules.sequencer.memoria, memoria);
  });

  it('al reiniciar el Synthi, apunta uno de fábrica con el secuenciador parado', async () => {
    grabadora.empezar();
    app.knob(1).setValue(0.7);
    await resetToDefaults(app);
    const foto = ultimo(grabadora.parar(), 'patch');
    assert.ok(foto, 'el reinicio no se apunta');
    assert.equal(foto.marcha.transporte, 0);
    assert.equal(foto.marcha.paso, 0);
    seq.bloques(2).entregar();
    assert.equal(seq.sec.marcha.transporte, 0);
  });

  it('al reiniciar solo el secuenciador, apunta su Master Reset', () => {
    grabadora.empezar();
    resetModule('sequencer', seq.sec, app);
    assert.equal(ultimo(grabadora.parar(), 'boton/masterReset'), true);
    seq.bloques(2).entregar();
    assert.equal(seq.sec.marcha.transporte, 0);
  });
});

describe('Guardar mientras se graba otra', () => {
  it('la que se ha grabado con el diálogo abierto no se da por guardada', async () => {
    const app = montar();
    const { ConfirmDialog } = await import('../../src/assets/js/ui/confirmDialog.js');
    const { initSesiones } = await import('../../src/assets/js/sesion/index.js');
    ConfirmDialog.show = async () => ({ confirmed: true });
    // En el escritorio se sabe cuándo se cierra el diálogo de guardar: aquí, cuando se diga
    let alAcabar;
    window.descargasAPI = { alAcabar: (fn) => { alAcabar = fn; return () => {}; } };
    URL.createObjectURL = () => 'blob:una';
    URL.revokeObjectURL = () => {};
    const s = initSesiones(app);
    s.grabadora.empezar();
    s.pararDeGrabar();
    const guardando = s.guardar();
    await new Promise(r => setTimeout(r, 5));
    assert.ok(alAcabar, 'no se ha abierto el diálogo');
    await s.grabar();
    s.pararDeGrabar();
    alAcabar({ url: 'blob:una', estado: 'completed' });
    await guardando;
    assert.equal(s.sinGuardar, true);
    delete window.descargasAPI;
  });
});
