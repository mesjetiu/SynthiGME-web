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
const { COLCHONES } = await import('../../src/assets/js/utils/pruebaLatencia.js');
const { t, setLocale } = await import('../../src/assets/js/i18n/index.js');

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
  const ver = (contexto) => {
    const c = new AudioSettingsModal(contexto ? { contexto: () => contexto } : {}).createEmbeddableContent();
    const lista = c.querySelector('#webAudioLatencySelect'), filas = [...c.querySelectorAll('.settings-row')];
    return { c, lista, rotulos: [...lista.options].map(o => o.textContent),
      detalle: lista.closest('.settings-row').querySelector('.settings-row__detail'),
      ahora: filas.find(f => f.querySelector('.settings-row__label').textContent === t('audio.latency.now')) };
  };
  it('ofrece el mínimo del aparato y ocho búferes en ms, los mismos que mide la prueba', async () => {
    await setLocale('es');
    const v = ver();
    assert.deepEqual(v.rotulos, ['Mínimo del aparato', '20 ms', '30 ms', '40 ms', '60 ms', '80 ms', '100 ms', '150 ms', '200 ms']);
    assert.deepEqual([...v.lista.options].map(o => o.value), COLCHONES);
  });
  it('lo guardado en otra versión sigue valiendo, y sale con su nombre', async () => {
    await setLocale('es');
    for (const [valor, rotulo, cuantas] of [['interactive', 'Mínimo del aparato', 9], ['0.1', '100 ms', 9], ['0.2', '200 ms', 9], ['0.06', '60 ms', 9],
      ['balanced', 'Medio, a criterio del navegador', 10], ['playback', 'Grande, a criterio del navegador', 10], ['0.05', '50 ms', 10]]) {
      localStorage.setItem(STORAGE_KEYS.LATENCY_MODE, valor);
      const { lista } = ver();
      assert.deepEqual([lista.value, lista.selectedOptions[0].textContent, lista.options.length], [valor, rotulo, cuantas]);
      assert.equal(localStorage.getItem(STORAGE_KEYS.LATENCY_MODE), valor, 'abrir Ajustes no lo cambia');
    }
  });
  it('la latencia de salida es la que da el navegador, no la pedida: ms, muestras y frecuencia', async () => {
    await setLocale('es');
    localStorage.setItem(STORAGE_KEYS.LATENCY_MODE, '0.2');
    const { ahora } = ver({ baseLatency: 8192 / 48000, outputLatency: 0.36, sampleRate: 48000 });
    assert.equal(ahora.querySelector('.settings-row__value').textContent, '~360 ms');
    assert.equal(ahora.querySelector('.settings-row__detail').textContent, 'Búfer real: 171 ms (8192 muestras a 48 kHz)');
    const sin = ver({ baseLatency: 441 / 44100, sampleRate: 44100 }).ahora;
    assert.match(sin.querySelector('.settings-row__detail').textContent, /^Búfer real: 10 ms \(441 muestras a 44,1 kHz\)\. Este navegador no dice/);
  });
  it('al cambiarlo dice cuándo se aplica, y al volver al que suena deja de decirlo', async () => {
    await setLocale('es');
    const poner = (v, valor) => { v.lista.value = valor; v.lista.dispatchEvent(new dom.window.Event('change')); return v.detalle.textContent; };
    const v = ver();
    assert.equal(poner(v, '0.08'), t('audio.latency.reloadRequired'));
    assert.match(v.detalle.textContent, /recargar la página/);
    assert.ok(v.detalle.classList.contains('settings-row__detail--warning'));
    assert.equal(poner(v, 'interactive'), t('audio.latency.description'));
    window.electronAPI = {};
    try { assert.equal(poner(v, '0.08'), t('audio.latency.restartRequired')); } finally { delete window.electronAPI; }
  });
  it('ningún texto visible habla del colchón', async () => {
    const { default: es } = await import('../../src/assets/js/i18n/locales/es.js');
    assert.deepEqual(Object.entries(es).filter(([, x]) => /colch/i.test(JSON.stringify(x))), []);
  });
});

describe('la prueba de la latencia', () => {
  const CTX = { baseLatency: 0.012, outputLatency: 0.032, sinkId: 'tarjeta', sampleRate: 48000 };
  /** Ajustes con una prueba de mentira, que acaba cuando se le dice. */
  function montar({ ctx = CTX } = {}) {
    const p = {};
    const modal = new AudioSettingsModal({
      contexto: () => ctx,
      buscarLatencia: (o) => new Promise(listo => {
        p.o = o;
        p.acabar = async (r) => { listo({ motivo: null, valor: null, ms: null, ...r }); await new Promise(s => setTimeout(s)); };
        o.señal.addEventListener('abort', () => p.acabar({ estado: 'cancelada' }));
      })
    });
    const c = modal.createEmbeddableContent();
    const de = (s) => c.querySelector(s);
    return { modal, p, c, boton: de('#latencyTestButton'), usar: de('#latencyTestUse'), barra: de('progress'),
      lista: de('#webAudioLatencySelect'), dice: () => de('[role="status"]').textContent, fila: de('.settings-row--result') };
  }
  const guardada = () => localStorage.getItem(STORAGE_KEYS.LATENCY_MODE);

  it('mide por la salida del Synthi, enseña por dónde va, y al acabar propone sin cambiar nada', async () => {
    const v = montar();
    assert.equal(v.fila.hidden, true);
    v.boton.click();
    assert.deepEqual([v.p.o.sinkId, v.p.o.sampleRate], ['tarjeta', 48000]);
    v.p.o.alAvanzar({ valor: '0.03', ms: 32, tanda: 'corta', hecho: 0.3, vuelta: 1 });
    assert.deepEqual([v.fila.hidden, v.barra.hidden, v.barra.value], [false, false, 0.3]);
    await v.p.acabar({ estado: 'bien', valor: '0.04', ms: 41 });
    assert.deepEqual([v.usar.hidden, v.barra.hidden, guardada()], [false, true, null]);
  });
  it('aceptada, se guarda como si se hubiera elegido a mano, y avisa a quien escucha', async () => {
    const v = montar();
    let avisos = 0;
    v.c.addEventListener('change', () => avisos++);
    v.boton.click();
    await v.p.acabar({ estado: 'bien', valor: '0.04', ms: 41 });
    v.usar.click();
    assert.deepEqual([guardada(), v.lista.value, avisos, v.fila.hidden], ['0.04', '0.04', 1, true]);
    assert.ok(v.lista.closest('.settings-row').querySelector('.settings-row__detail--warning'), 'hay que reiniciar');
  });
  it('si ya la tiene, lo dice y no propone nada', async () => {
    for (const [antes, valor, ms] of [['0.04', '0.04', 41], ['balanced', 'interactive', 13]]) {
      localStorage.setItem(STORAGE_KEYS.LATENCY_MODE, antes);
      const v = montar();
      v.boton.click();
      await v.p.acabar({ estado: 'bien', valor, ms });
      assert.equal(v.usar.hidden, true, antes);
      assert.ok(v.dice());
    }
  });
  it('el botón la cancela, y cerrar Ajustes también', async () => {
    for (const cortar of [v => v.boton.click(), v => v.modal.cancelarPrueba()]) {
      const v = montar();
      v.boton.click();
      cortar(v);
      assert.equal(v.p.o.señal.aborted, true);
      await new Promise(s => setTimeout(s));
      assert.deepEqual([v.barra.hidden, v.usar.hidden, guardada()], [true, true, null]);
    }
  });
  it('cada resultado tiene su texto, en todos los idiomas', async () => {
    const { t, setLocale, getSupportedLocales } = await import('../../src/assets/js/i18n/index.js');
    const claves = ['ninguno', 'noSeElige', 'sinCuenta', 'noArranca', 'seCae', 'fallo', 'cancelada', 'found', 'already', 'preparing', 'trying', 'trying2'];
    const v = montar();
    // El inglés, el último: es el de partida, y elegirlo sin haber salido de él no lo carga
    for (const idioma of getSupportedLocales().toSorted((a, b) => (a === 'en') - (b === 'en'))) {
      await setLocale(idioma);
      const textos = claves.map(k => t(`audio.latency.test.${k}`, { ms: 7 }));
      assert.equal(new Set(textos).size, claves.length, idioma);
      assert.ok(textos.every(x => !x.includes('audio.latency') && !x.includes('{')), idioma);
    }
    await setLocale('es');
    for (const [estado, motivo] of [['ninguno'], ['cancelada'], ['noSeSabe', 'noSeElige'], ['noSeSabe', 'sinCuenta'], ['noSeSabe', 'noArranca'], ['noSeSabe', 'seCae'], ['noSeSabe', 'fallo']]) {
      v.boton.click();
      await v.p.acabar({ estado, motivo });
      assert.equal(v.dice(), t(`audio.latency.test.${motivo ?? estado}`));
      assert.equal(v.usar.hidden, true);
    }
  });
  it('si la prueba se rompe, se dice', async () => {
    const modal = new AudioSettingsModal({ buscarLatencia: async () => { throw new Error('roto'); } });
    const c = modal.createEmbeddableContent();
    await modal.probarLatencia();
    assert.ok(c.querySelector('[role="status"]').textContent);
    assert.equal(modal._prueba, null);
  });
  it('lo que tarda es lo que dice el contexto, y si no dice nada, no se inventa', () => {
    const tarda = (ctx) => { const { modal } = montar({ ctx }); return modal._vista.ahoraFila.hidden ? null : modal._vista.ahora.textContent; };
    assert.equal(tarda(CTX), '~32 ms');
    assert.equal(tarda({ baseLatency: 0, outputLatency: 0.045 }), '~45 ms');
    assert.equal(tarda({ baseLatency: 0.003 }), '~3 ms');
    assert.equal(tarda({}), null);
    assert.equal(tarda(null), null);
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
