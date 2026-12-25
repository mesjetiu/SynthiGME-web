/**
 * Ajustes de audio con el modal de verdad: lo guardado sobrevive a abrir la aplicación y a
 * que el aparato tenga menos canales (o desaparezca) durante un rato.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
global.CustomEvent = dom.window.CustomEvent;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);

const { AudioSettingsModal, MEZCLAS } = await import('../../src/assets/js/ui/audioSettingsModal.js');
const { TOMAS } = await import('../../src/assets/js/multicanal.js');
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');

const fila = (n, ...puestos) => Array.from({ length: n }, (_, i) => puestos.includes(i));
const leer = clave => JSON.parse(localStorage.getItem(clave));

/** Como setupAudioSettingsModal: nace en estéreo, antes de saber qué aparato hay. */
function abrir() {
  const modal = new AudioSettingsModal({});
  modal.updatePhysicalChannels(2, ['L', 'R']);
  return modal;
}

beforeEach(() => localStorage.clear());

describe('modo de salida guardado', () => {
  it('abrir la aplicación no olvida que se eligió multicanal', () => {
    localStorage.setItem(STORAGE_KEYS.OUTPUT_MODE, 'multichannel');
    const modal = abrir();
    assert.equal(modal.savedOutputMode, 'multichannel');
    assert.equal(localStorage.getItem(STORAGE_KEYS.OUTPUT_MODE), 'multichannel');
    assert.equal(modal.outputMode, 'stereo', 'hasta que se active, está en estéreo');
  });
  it('sin nada guardado, estéreo', () => {
    assert.equal(abrir().savedOutputMode, 'stereo');
  });
});

describe('selector de latencia', () => {
  it('sin nada elegido enseña la que de verdad se usa', () => {
    assert.equal(abrir().createEmbeddableContent().querySelector('#webAudioLatencySelect').value, 'interactive');
  });
});

describe('ruteo de una interfaz con más canales', () => {
  it('Out 3 → canal 6 sigue ahí al volver a abrir y detectar la interfaz de 8', () => {
    let modal = abrir();
    modal.updatePhysicalChannels(8);
    modal._cambiar('outputRouting', 2, 5);
    modal._cambiar('stereoBusRouting', 0, 7);
    assert.deepEqual(leer(STORAGE_KEYS.AUDIO_ROUTING)[2], fila(8, 5));

    modal = abrir();
    assert.deepEqual(modal.outputRouting[2], [false, false]);
    modal.updatePhysicalChannels(8);
    assert.deepEqual(modal.outputRouting[2], fila(8, 5));
    assert.equal(modal.stereoBusRouting[0][7], true);
  });

  it('desenchufarla y volver a enchufarla sin cerrar, también', () => {
    const modal = abrir();
    modal.updatePhysicalChannels(8);
    modal._cambiar('outputRouting', 2, 5);
    modal.updatePhysicalChannels(2);
    modal._cambiar('outputRouting', 2, 0); // y tocar algo mientras tanto
    modal.updatePhysicalChannels(8);
    assert.deepEqual(modal.outputRouting[2], fila(8, 0, 5));
  });

  it('volver a lo de serie sí lo borra', () => {
    const modal = abrir();
    modal.updatePhysicalChannels(8);
    modal._cambiar('outputRouting', 2, 5);
    modal.updatePhysicalChannels(2);
    const alMotor = [];
    modal.onRoutingChange = (bus, g) => alMotor.push([bus, g]);
    modal.resetRoutingToDefaults();
    assert.deepEqual(alMotor[2], [2, [0, 0]], 'y se le dice al motor, que si no seguía sonando por ahí');
    modal.updatePhysicalChannels(8);
    assert.deepEqual(modal.outputRouting[2], fila(8));
  });

  it('las entradas: pasar por un micro mono no se lleva el ruteo de las otras', () => {
    const modal = abrir();
    modal.updatePhysicalInputChannels(4);
    modal._cambiar('inputRouting', 3, 6);
    modal.updatePhysicalInputChannels(1);
    modal.updatePhysicalInputChannels(4);
    assert.deepEqual(modal.inputRouting[3], fila(8, 3, 6));
  });
});

describe('conexiones de cada tarjeta', () => {
  it('una mono y luego una estéreo: la derecha suena', () => {
    const modal = abrir();
    modal.updatePhysicalChannels(1);
    modal._cambiar('outputRouting', 0, 0);
    modal.updatePhysicalChannels(2);
    assert.deepEqual(modal.stereoBusRouting, [fila(2, 0), fila(2, 1), fila(2, 0), fila(2, 1)]);
  });

  it('cada una guarda las suyas; la nueva parte de las que había, y al cambiar suenan', () => {
    const alMotor = [];
    const modal = abrir();
    modal._cambiar('outputRouting', 0, 0);
    modal.ponerTarjetaSalida('usb');
    assert.deepEqual(modal.outputRouting[0], fila(2, 0), 'hereda');
    modal._cambiar('outputRouting', 0, 1);
    modal.onRoutingChange = (bus, ganancias) => { if (bus === 0) alMotor.push(ganancias); };
    modal.ponerTarjetaSalida('default');
    modal._cambiar('outputRouting', 0, 0);
    modal.ponerTarjetaSalida('usb');
    assert.deepEqual(alMotor, [[1, 0], [0, 0], [1, 1]]);
    assert.deepEqual(leer(STORAGE_KEYS.AUDIO_ROUTING)[0], fila(2));
  });

  it('las de una tarjeta con más canales no se pierden al heredarlas', () => {
    const modal = abrir();
    modal.updatePhysicalChannels(8);
    modal._cambiar('outputRouting', 2, 5);
    modal.updatePhysicalChannels(2);
    modal.ponerTarjetaSalida('usb');
    modal.updatePhysicalChannels(8);
    assert.deepEqual(modal.outputRouting[2], fila(8, 5));
  });

  it('una tarjeta de verdad con dieciséis canales no es el multicanal', () => {
    const modal = abrir();
    modal.updatePhysicalChannels(16);
    assert.equal(modal.outputMode, 'stereo');
    modal._cambiar('outputRouting', 0, 15);
    assert.equal(localStorage.getItem(STORAGE_KEYS.AUDIO_ROUTING_MULTICHANNEL), null);
  });

  it('las de entrada, igual, y las del multicanal no dependen de la tarjeta', () => {
    const modal = abrir();
    modal.ponerTarjetaEntrada('micro');
    modal._cambiar('inputRouting', 0, 7);
    modal.ponerTarjetaEntrada('default');
    assert.deepEqual(modal.inputRouting[0], fila(8, 0));
    modal.updatePhysicalChannels(16, undefined, true);
    modal._cambiar('outputRouting', 0, 0);
    modal.ponerTarjetaSalida('usb');
    assert.equal(modal.outputRouting[0][0], true);
  });

  it('las conexiones de cuando había doce salidas y ocho entradas siguen valiendo; las tomas nuevas, como de serie', () => {
    localStorage.setItem(STORAGE_KEYS.INPUT_ROUTING_MULTICHANNEL, JSON.stringify(Array.from({ length: 8 }, () => fila(8, 2))));
    localStorage.setItem(STORAGE_KEYS.TREATMENT_RETURN_ROUTING_MULTICHANNEL, JSON.stringify(Array.from({ length: 8 }, () => fila(4, 1))));
    localStorage.setItem(STORAGE_KEYS.AUDIO_ROUTING_MULTICHANNEL, JSON.stringify(Array.from({ length: 8 }, () => fila(12, 3))));
    const modal = abrir();
    modal.updatePhysicalChannels(16, TOMAS.salidas, true);
    assert.deepEqual(modal.inputMultichannelRouting.map(f => f.indexOf(true)), [...Array(8).fill(2), -1, -1, -1, -1, -1, -1]);
    assert.deepEqual(modal.treatmentReturnMultichannelRouting.map(f => f.indexOf(true)), [...Array(8).fill(1), 0, 1, 2, 3, -1, -1]);
    assert.deepEqual(modal.outputRouting, Array.from({ length: 8 }, () => fila(16, 3)));
  });
});

describe('la matriz que se ve', () => {
  it('16 salidas y 14 entradas: cada cruce hace lo que dice', () => {
    window.multicanalAPI = { posible: true, activo: true };
    try {
      const modal = abrir();
      const pagina = modal.createEmbeddableContent();
      modal.updatePhysicalChannels(16, TOMAS.salidas, true);
      const cruces = (n) => [...pagina.querySelectorAll('.settings-connections')][n].querySelectorAll('.connections__cross');
      const vistas = (n, tablas) => [...cruces(n)].map(b => {
        const antes = tablas.map(x => structuredClone(modal[x]));
        b.click();
        const cambios = tablas.flatMap((x, i) => modal[x].flatMap((f, j) => f.flatMap((v, c) => v !== antes[i][j][c] ? [[x, j, c, v]] : [])));
        assert.equal(cambios.length, 1, b.title);
        assert.equal(b.getAttribute('aria-pressed'), String(cambios[0][3]));
        return [b.title, ...cambios[0].slice(0, 3)];
      });
      const deSalida = vistas(0, ['stereoBusRouting', 'outputRouting', 'treatmentSendRouting']);
      assert.equal(deSalida.length, 16 * 16);
      const s = TOMAS.salidas;
      for (const [titulo, tabla, f, c] of deSalida) {
        const nombre = { stereoBusRouting: MEZCLAS[f], outputRouting: `Out ${f + 1}`, treatmentSendRouting: `Send ${f + 1}` }[tabla];
        assert.equal(titulo, `${nombre} → ${s[c]}`);
      }
      const deEntrada = vistas(1, ['inputMultichannelRouting', 'treatmentReturnMultichannelRouting', 'micMultichannelRouting']);
      assert.equal(deEntrada.length, 14 * 14);
      for (const [titulo, tabla, f, c] of deEntrada) {
        const nombre = { inputMultichannelRouting: 'In', treatmentReturnMultichannelRouting: 'Ret', micMultichannelRouting: 'Mic' }[tabla];
        assert.equal(titulo, `${TOMAS.entradas[f].replace(/_/g, ' ')} → ${nombre} ${c + 1}`);
      }
    } finally { delete window.multicanalAPI; }
  });
});
