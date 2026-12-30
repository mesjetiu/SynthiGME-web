/**
 * Entrada y salida de audio del sistema: permisos, dispositivos que faltan y que vuelven.
 * El navegador es un doble; audioSetup.js y el modal de Ajustes de audio, los de verdad.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import './mocks/localStorage.mock.js';
import { createMockAudioContext } from './mocks/audioContext.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
global.CustomEvent = dom.window.CustomEvent;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);

const { ensureSystemAudioInput, atenderCambioDeDispositivos } = await import('../src/assets/js/audioSetup.js');
const { InputAmplifierModule } = await import('../src/assets/js/modules/inputAmplifier.js');
const { AudioSettingsModal } = await import('../src/assets/js/ui/audioSettingsModal.js');
const { falloDelMicrofono, loHecho, usaMicrofono } = await import('../src/assets/js/tutoriales/microfono.js');
const { TUTORIALES } = await import('../src/assets/js/tutoriales/catalogo.js');
const { STORAGE_KEYS } = await import('../src/assets/js/utils/constants.js');

const navegador = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const error = name => Object.assign(new Error(name), { name });
let enchufados, permiso, pedidos, abiertos;

class Pista extends EventTarget {
  constructor(id, canales) { super(); this.id = id; this.canales = canales; }
  getSettings() { return { deviceId: this.id, channelCount: this.canales }; }
  stop() { abiertos.delete(this); }
}

beforeEach(() => {
  localStorage.clear(); document.body.innerHTML = '';
  enchufados = [{ kind: 'audioinput', deviceId: 'mic-de-serie', canales: 2 }];
  permiso = true; pedidos = []; abiertos = new Set();
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: {
    enumerateDevices: async () => enchufados.map(d => ({ ...d, label: d.deviceId })),
    getUserMedia: async ({ audio }) => {
      pedidos.push(audio.deviceId?.exact ?? null);
      await new Promise(r => setTimeout(r, 5));
      if (!permiso) throw error('NotAllowedError');
      const mics = enchufados.filter(d => d.kind === 'audioinput');
      const quien = audio.deviceId ? mics.find(d => d.deviceId === audio.deviceId.exact) : mics[0];
      if (!quien) throw error(audio.deviceId ? 'OverconstrainedError' : 'NotFoundError');
      const pista = new Pista(quien.deviceId, quien.canales); abiertos.add(pista);
      return { getTracks: () => [pista], getAudioTracks: () => [pista] };
    }
  } } });
});
afterEach(() => Object.defineProperty(globalThis, 'navigator', navegador));

async function nuevaApp() {
  const ctx = createMockAudioContext();
  ctx.createMediaStreamSource = () => ctx.createGain();
  ctx.createChannelSplitter = () => ctx.createGain();
  const app = {
    engine: { audioCtx: ctx, salidas: [], setOutputDevice: async id => { app.engine.salidas.push(id); return { success: true }; } },
    _treatmentReturnModules: [],
    _generateInputLabels: n => Array(n).fill('x'),
    _disconnectSystemAudioInput() {
      app._systemAudioStream?.getTracks().forEach(p => p.stop());
      app._systemAudioStream = null; app._systemAudioConnected = false;
    },
    async _reconnectSystemAudioInput(id) {
      await app._systemAudioPendiente; app._disconnectSystemAudioInput(); await ensureSystemAudioInput(app, id);
    }
  };
  app.inputAmplifiers = new InputAmplifierModule(app.engine, 'input-amplifiers');
  await app.inputAmplifiers.start();
  app.audioSettingsModal = new AudioSettingsModal({});
  return app;
}
const enUso = () => [...abiertos].map(p => p.id);
const aviso = () => document.getElementById('appToast')?.textContent ?? null;
const pausa = (ms = 30) => new Promise(r => setTimeout(r, ms));

describe('entrada del sistema', () => {
  it('tres pines a la vez abren un solo micrófono (antes, tres, y se sumaban)', async () => {
    const app = await nuevaApp();
    await Promise.all([1, 2, 3].map(() => ensureSystemAudioInput(app)));
    assert.equal(pedidos.length, 1);
    assert.equal(abiertos.size, 1);
  });

  it('usa el dispositivo elegido en Ajustes, no el de por defecto', async () => {
    enchufados.push({ kind: 'audioinput', deviceId: 'interfaz', canales: 1 });
    localStorage.setItem(STORAGE_KEYS.INPUT_DEVICE, 'interfaz');
    const app = await nuevaApp();
    await ensureSystemAudioInput(app);
    assert.deepEqual(enUso(), ['interfaz']);
    assert.equal(app._systemAudioChannelCount, 1, 'y sus canales son los de la pista');
  });

  it('si el elegido no está, sigue por el de por defecto y lo dice; cuando vuelve, vuelve a él', async () => {
    localStorage.setItem(STORAGE_KEYS.INPUT_DEVICE, 'interfaz');
    const app = await nuevaApp();
    await ensureSystemAudioInput(app);
    assert.deepEqual(enUso(), ['mic-de-serie']);
    assert.ok(aviso());
    enchufados.push({ kind: 'audioinput', deviceId: 'interfaz', canales: 2 });
    await atenderCambioDeDispositivos(app);
    assert.deepEqual(enUso(), ['interfaz']);
  });

  it('desenchufar el que se usa no deja la entrada muerta', async () => {
    enchufados.unshift({ kind: 'audioinput', deviceId: 'usb', canales: 2 });
    const app = await nuevaApp();
    await ensureSystemAudioInput(app);
    const [pista] = abiertos;
    assert.equal(pista.id, 'usb');
    enchufados.shift(); abiertos.delete(pista);
    pista.dispatchEvent(new Event('ended'));
    await pausa();
    assert.deepEqual(enUso(), ['mic-de-serie']);
  });
});

describe('entradas que se piden mientras otra está al llegar', () => {
  it('recorrer la lista deprisa deja abierto solo el último (antes, varios, y se sumaban)', async () => {
    enchufados.push({ kind: 'audioinput', deviceId: 'b', canales: 2 }, { kind: 'audioinput', deviceId: 'c', canales: 2 }, { kind: 'audioinput', deviceId: 'd', canales: 2 });
    const app = await nuevaApp();
    await Promise.all(['b', 'c', 'd'].map(id => app._reconnectSystemAudioInput(id)));
    assert.deepEqual([...abiertos].map(p => p.id), ['d']);
  });

  it('el micrófono que llega con las catorce tomas ya abiertas se suelta', async () => {
    const app = await nuevaApp();
    const pedido = ensureSystemAudioInput(app);
    app._multichannelInputActive = true;
    await pedido;
    assert.equal(abiertos.size, 0);
    assert.ok(!app._systemAudioConnected);
  });
});

describe('permiso del micrófono', () => {
  it('rechazado: se dice, no se insiste en la sesión, y no queda guardado para siempre', async () => {
    permiso = false;
    let app = await nuevaApp();
    await ensureSystemAudioInput(app);
    await ensureSystemAudioInput(app);
    assert.equal(pedidos.length, 1);
    assert.ok(aviso());

    permiso = true; // se concede en el navegador y se recarga
    app = await nuevaApp();
    await ensureSystemAudioInput(app);
    assert.equal(abiertos.size, 1);
  });

  it('un rechazo guardado por una versión anterior ya no bloquea', async () => {
    localStorage.setItem(STORAGE_KEYS.MIC_PERMISSION_DENIED, 'true');
    const app = await nuevaApp();
    await ensureSystemAudioInput(app);
    assert.equal(abiertos.size, 1);
  });

  it('el botón de Ajustes lo vuelve a pedir y, concedido, avisa para conectar lo pinchado', async () => {
    permiso = false;
    const app = await nuevaApp();
    await ensureSystemAudioInput(app);
    let concedido = 0;
    app.audioSettingsModal.onMicrophoneGranted = () => concedido++;
    permiso = true;
    [...app.audioSettingsModal.createEmbeddableContent().querySelectorAll('.settings-button')][0].click();
    await pausa();
    assert.equal(concedido, 1);
    assert.equal(app.audioSettingsModal.isMicrophonePermissionDenied(), false);
  });
});

describe('salida elegida que desaparece', () => {
  it('sigue por la de por defecto, una vez, y vuelve a la elegida al enchufarla', async () => {
    const altavoz = { kind: 'audiooutput', deviceId: 'altavoz' }, usb = { kind: 'audiooutput', deviceId: 'usb-out' };
    localStorage.setItem(STORAGE_KEYS.OUTPUT_DEVICE, 'usb-out');
    const app = await nuevaApp();
    enchufados = [altavoz];
    await atenderCambioDeDispositivos(app);
    await atenderCambioDeDispositivos(app);
    assert.deepEqual(app.engine.salidas, ['default']);
    enchufados = [altavoz, usb];
    await atenderCambioDeDispositivos(app);
    assert.deepEqual(app.engine.salidas, ['default', 'usb-out']);
  });

  it('sin permiso los identificadores vienen vacíos: no se da por desaparecida', async () => {
    localStorage.setItem(STORAGE_KEYS.OUTPUT_DEVICE, 'usb-out');
    const app = await nuevaApp();
    enchufados = [{ kind: 'audiooutput', deviceId: '' }];
    await atenderCambioDeDispositivos(app);
    assert.deepEqual(app.engine.salidas, []);
  });
});

describe('los tutoriales del micrófono avisan si no llega', () => {
  let veces;
  const cuenta = () => { veces++; };
  beforeEach(() => { veces = 0; document.addEventListener('synth:entradaDelSistema', cuenta); });
  afterEach(() => document.removeEventListener('synth:entradaDelSistema', cuenta));
  /** Como en uiInitializer.js: concedido el permiso, se conecta lo que lo esperaba. */
  const conBoton = async () => {
    const app = await nuevaApp();
    app.audioSettingsModal.onMicrophoneGranted = () => { if (app._entradaPedida && !app._systemAudioConnected) app.luego = ensureSystemAudioInput(app); };
    return app;
  };

  it('sin haberlo pedido, o si llega, no hay nada que avisar', async () => {
    const app = await conBoton();
    assert.equal(falloDelMicrofono(app), null);
    await ensureSystemAudioInput(app);
    assert.equal(falloDelMicrofono(app), null);
    assert.equal(veces, 1);
  });

  it('negado: se dice, y al volver a pedirlo y concederlo, se conecta y se calla', async () => {
    permiso = false;
    const app = await conBoton();
    await ensureSystemAudioInput(app);
    assert.equal(falloDelMicrofono(app), 'negado');
    assert.equal(veces, 1);
    await app.audioSettingsModal.pedirMicrofono();
    assert.equal(falloDelMicrofono(app), 'negado');
    permiso = true;
    await app.audioSettingsModal.pedirMicrofono();
    await app.luego;
    assert.equal(falloDelMicrofono(app), null);
    assert.equal(app._systemAudioConnected, true);
    assert.equal(veces, 2);
  });

  it('sin micrófono: se dice, y al enchufarlo y buscarlo, se conecta', async () => {
    enchufados = [];
    const app = await conBoton();
    await ensureSystemAudioInput(app);
    assert.equal(falloDelMicrofono(app), 'falta');
    enchufados = [{ kind: 'audioinput', deviceId: 'nuevo', canales: 1 }];
    await app.audioSettingsModal.pedirMicrofono();
    await app.luego;
    assert.equal(falloDelMicrofono(app), null);
  });

  it('en multicanal, las entradas tienen sus tomas', async () => {
    enchufados = [];
    const app = await conBoton();
    await ensureSystemAudioInput(app);
    app._multichannelInputActive = true;
    assert.equal(falloDelMicrofono(app), null);
  });

  it('sin micrófono, un paso hecho no dice que se oye la voz', () => {
    const ui = { micro: { sinVoz: 'no se oye' } };
    assert.equal(loHecho('Esa voz es la tuya', null, ui), 'Esa voz es la tuya');
    for (const fallo of ['negado', 'falta']) assert.equal(loHecho('Esa voz es la tuya', fallo, ui), 'no se oye');
  });

  it('solo cuentan los que ponen un pin de una entrada', () => {
    assert.deepEqual(TUTORIALES.filter(usaMicrofono).map(t => t.id), ['tu-voz-en-el-synthi', 'la-voz-manda', 'canta-la-nota']);
    assert.ok(usaMicrofono({ monta: [{ pin: ['audio', 'entrada/1', 'env/1'] }], pasos: [] }), 'también si viene montado');
  });
});
