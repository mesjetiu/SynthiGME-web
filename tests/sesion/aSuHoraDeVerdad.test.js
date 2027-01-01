/** Una sesión entregada con su hora, con el worklet del teclado de verdad detrás: qué sale si en medio hay un pin, una mano, una pausa… (REG1). */
import { describe, test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { montar, pasar, dormir, reloj, nuevoReloj } from './_synthi.js';

const SR = 48000, BLOQUE = 128;
Object.assign(globalThis, { sampleRate: SR, currentTime: 0, currentFrame: 0 });
globalThis.AudioWorkletProcessor ??= class { constructor() { this.port = { onmessage: null, postMessage() {} }; } };
let Teclado, Envolvente;
globalThis.registerProcessor = (_, clase) => { Teclado = clase; };
await import('../../src/assets/js/worklets/keyboard.worklet.js');
globalThis.registerProcessor = (_, clase) => { Envolvente = clase; };
await import('../../src/assets/js/worklets/envelopeShaper.worklet.js');
const { default: envelopeShaperConfig } = await import('../../src/assets/js/configs/modules/envelopeShaper.config.js');
const { DormancyManager } = await import('../../src/assets/js/core/dormancyManager.js');
const { sinSuavizar } = await import('../../src/assets/js/utils/deGolpe.js');
const { sendWorkletMessage } = await import('../../src/assets/js/utils/audio.js');
const { MS_MUESTRA } = await import('../../src/assets/js/sala/enlaceSynthi.js');
const { setParamSmooth } = await import('../../src/assets/js/core/engine.js');

const sesion = (eventos, duracion = 5000, mas = {}) => {
  const claves = [...new Set(eventos.map(e => e[1]))];
  return { duracion, claves, eventos: eventos.map(([t, c, v]) => [t, claves.indexOf(c), v]), ...mas };
};
const DO = 'tecla/upper/60';

describe('Sesión con hora, y el teclado de verdad', () => {
  let app, p, bloques, flancos, mensajes, param, ctx;

  /** El hilo del sonido, hasta la hora que marca el reloj: apunta cuándo sube y baja la puerta (ms de sesión). */
  const sonar = () => {
    for (const hasta = Math.floor((reloj() - 1000) / 1000 * SR / BLOQUE); bloques < hasta; bloques++) {
      globalThis.currentFrame = bloques * BLOQUE;
      const s = [0, 1, 2].map(() => new Float32Array(BLOQUE));
      p.process([], [s]);
      for (let i = 0; i < BLOQUE; i++) {
        const alta = s[2][i] !== 0;
        if (alta !== flancos.alta) { flancos.push([Math.round((currentFrame + i) / SR * 1000), alta ? 1 : 0]); flancos.alta = alta; }
      }
    }
  };
  const correr = async (ms) => { for (let t = 0; t < ms; t += 5) { await pasar(5); sonar(); } };
  /** La página parada, y el sonido no. */
  const parada = (ms) => { dormir(ms); sonar(); };
  const callado = () => { assert.equal(p._keysPressed.size, 0, 'ninguna colgada'); assert.equal(p._cola.length, 0); };
  const cerca = (sale, debe) => assert.ok(sale.length === debe.length && sale.every(([t, a], i) => Math.abs(t - debe[i][0]) <= (debe[i][2] ?? 1) && a === debe[i][1]), JSON.stringify(sale));

  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    nuevoReloj();
    app = montar();
    ctx = { state: 'running', sampleRate: SR, get currentTime() { return (reloj() - 1000) / 1000; } };
    app.engine = { audioCtx: ctx };
    p = new Teclado({});
    bloques = 0; flancos = []; flancos.alta = false; mensajes = [];
    const teclado = app._keyboardModules.upper;
    teclado.workletNode = { port: { postMessage: (m) => { mensajes.push(m); p.port.onmessage({ data: m }); } } };
    teclado.setGateLevel(5);
    app.pulsados.registrar('tecla', {
      pulsar: (r, v) => teclado.noteOn(Number(r.split('/')[1]), v), soltar: (r) => teclado.noteOff(Number(r.split('/')[1]))
    });
    param = { pedido: [], setTargetAtTime(v, t) { this.pedido.push([t, v]); }, setValueAtTime(v, t) { this.pedido.push([t, v]); },
      cancelScheduledValues(t) { this.pedido = this.pedido.filter(q => q[0] < t); } };
    app.knob(1).onChange = (v) => setParamSmooth(param, v, ctx);
  });
  afterEach(() => { app.reproductor.parar(); mock.timers.reset(); });
  const toca = (s) => { app.reproductor.cargar(s); return app.reproductor.tocar(); };

  describe('detrás de un pin', () => {
    /** Fila 0, el teclado; 1, un oscilador. Columna 0, la altura del oscilador; 1, una salida; 2, el filtro. */
    const cablear = (connections = {}) => {
      const k = (kind, mas) => ({ kind, ...mas });
      app._panel3Routing = { connections, sourceMap: new Map([[0, k('keyboardUpper')], [1, k('panel3Osc', { oscIndex: 0 })], [2, k('noiseGen', { index: 0 })]]),
        destMap: new Map([[0, k('oscFreqCV', { oscIndex: 0 })], [1, k('outputBus', { bus: 1 })], [2, k('filterLPInput', { index: 0 })]]) };
    };
    const entregadas = () => mensajes.filter(m => m.hora !== undefined).length;

    test('la tecla que va por él lo espera, y en cuanto está puesto se entrega', async () => {
      cablear({ '1:1': {} });
      let listo; app.engine.dspEnabled = true; app.engine.ensureWorkletReady = () => new Promise(r => { listo = r; });
      await toca(sesion([[100, 'audio/0/0', 'WHITE'], [600, DO, 100], [800, DO, null]]));
      await correr(300);
      assert.equal(entregadas(), 0, 'aún se está conectando');
      listo(); await correr(60);
      assert.equal(entregadas(), 2);
      await correr(700);
      cerca(flancos, [[600, 1], [800, 0]]);
    });

    test('también si el pin está más abajo, por los cables puestos y por los que están por poner', async () => {
      cablear({ '0:0': {} });
      await toca(sesion([[300, 'audio/1/2', 'WHITE'], [600, DO, 100], [800, DO, null]]));
      assert.equal(entregadas(), 0);
      app.reproductor.parar(); cablear();
      await toca(sesion([[300, 'audio/0/0', 'WHITE'], [310, 'audio/1/2', 'WHITE'], [600, DO, 100], [800, DO, null]]));
      assert.equal(entregadas(), 0);
      await correr(1000);
      assert.equal(flancos.length, 2);
      callado();
    });

    test('la que no va por él, no: ni por uno que suma algo a su misma salida', async () => {
      cablear({ '0:0': {}, '1:1': {} });
      await toca(sesion([[300, 'audio/2/1', 'WHITE'], [600, DO, 100], [800, DO, null]]));
      assert.equal(entregadas(), 2);
    });

    test('el rango del oscilador al que va, como un pin', async () => {
      cablear({ '0:0': {} });
      await toca(sesion([[300, 'osc/1/range', 'lo'], [600, DO, 100], [800, DO, null]]));
      assert.equal(entregadas(), 0);
      await correr(1000);
      cerca(flancos, [[600, 1, 6], [800, 0, 6]]);
    });
  });

  describe('la mano en la misma tecla', () => {
    const NOTA = [[500, DO, 100], [700, DO, null], [900, DO, 100], [1000, DO, null]];

    test('la que tiene la mano no la corta lo entregado, y al soltar no queda sonando', async () => {
      await toca(sesion(NOTA));
      await correr(400); app.pulsados.pulsar(DO, 90);
      await correr(1000);
      cerca(flancos, [[400, 1, 6]]);
      app.pulsados.soltar(DO); await correr(50);
      cerca(flancos, [[400, 1, 6], [1400, 0, 9]]);
      callado();
    });

    test('pulsada y soltada en medio de una de la sesión: sigue la de la sesión, y suenan las de después', async () => {
      await toca(sesion(NOTA));
      await correr(550); app.pulsados.pulsar(DO, 90);
      await correr(50); app.pulsados.soltar(DO);
      await correr(600);
      cerca(flancos, [[500, 1], [700, 0, 9], [900, 1, 9], [1000, 0, 9]]);
      callado();
    });

    test('pulsada y soltada antes de la de la sesión: esa suena igual', async () => {
      await toca(sesion(NOTA));
      await correr(300); app.pulsados.pulsar(DO, 90);
      await correr(50); app.pulsados.soltar(DO);
      await correr(900);
      cerca(flancos, [[300, 1, 9], [350, 0, 9], [500, 1, 9], [700, 0, 9], [900, 1, 9], [1000, 0, 9]]);
      callado();
    });

    test('lo que la página pone después de la mano no se lleva una nota más lejana de esa tecla', async () => {
      await toca(sesion([[500, DO, 100], [700, DO, null], [1400, DO, 100], [1500, DO, null]]));
      await correr(300); app.pulsados.pulsar(DO, 90);
      await correr(50); app.pulsados.soltar(DO);
      await correr(1300);
      cerca(flancos.slice(2), [[500, 1, 9], [700, 0, 9], [1400, 1, 9], [1500, 0, 9]]);
      callado();
    });

    test('con la página parada, la mano llega cuando la sesión ya la ha soltado en el sonido: suena', async () => {
      await toca(sesion(NOTA));
      await correr(450); parada(300);
      app.pulsados.pulsar(DO, 90); parada(20);
      assert.equal(flancos.at(-1)[1], 1);
      await correr(600); app.pulsados.soltar(DO); await correr(50);
      callado(); assert.equal(flancos.at(-1)[1], 0);
    });

    test('otro aparato de la sala, igual que la mano', async () => {
      await toca(sesion(NOTA));
      await correr(400); app.pulsados.pulsar(DO, 90, 'otro');
      await correr(1000);
      assert.equal(flancos.length, 1);
      app.pulsados.soltar(DO, 'otro'); await correr(50);
      callado();
    });

    test('otra tecla del mismo teclado no le quita nada', async () => {
      await toca(sesion(NOTA));
      await correr(400); app.pulsados.pulsar('tecla/upper/50', 90);
      assert.equal(p._cola.length, 4);
      await correr(650); app.pulsados.soltar('tecla/upper/50'); await correr(50);
      callado();
    });

    test('tocar en directo no lleva hora ni espera a nada, suene o no una sesión', async () => {
      app.pulsados.pulsar('tecla/upper/50', 90);
      assert.deepEqual(mensajes.at(-1), { type: 'noteOn', note: 50, velocity: 90 });
      await toca(sesion(NOTA)); await correr(100);
      for (const quien of ['aqui', 'osc', 'otro']) {
        app.pulsados.pulsar('tecla/upper/52', 80, quien);
        assert.deepEqual(mensajes.at(-1), { type: 'noteOn', note: 52, velocity: 80 });
        app.pulsados.soltar('tecla/upper/52', quien);
        assert.deepEqual(mensajes.at(-1), { type: 'noteOff', note: 52 });
      }
      app.knob(1).setValue(0.7);
      assert.ok(param.pedido.at(-1)[0] - ctx.currentTime < 0.01);
    });
  });

  test('el dedo encima de un mando, aunque no lo mueva: lo entregado no suena; al soltar, donde vaya la sesión', async () => {
    await toca(sesion([[500, 'osc/1/sineLevel', 0.5], [550, 'osc/1/sineLevel', 0.6], [1200, 'osc/1/sineLevel', 0.8]]));
    await correr(100); app.knob(1).dragging = true;
    await correr(600);
    assert.ok(param.pedido.every(q => q[1] === 0), JSON.stringify(param.pedido));
    app.knob(1).dragging = false; await correr(100);
    assert.equal(app.knob(1).getValue(), 0.6); assert.ok(param.pedido.some(q => q[1] === 0.6));
    await correr(600);
    assert.equal(param.pedido.at(-1)[1], 0.8);
  });

  describe('lo entregado y no sonado se anula', () => {
    const LARGA = [[500, 'osc/1/sineLevel', 0.5], [500, DO, 100], [900, DO, null], [1000, DO, 100], [1100, DO, null]];
    const nadaMas = async () => { const n = flancos.length; await correr(1500); assert.equal(flancos.length, n); callado(); };

    test('al parar, con la tecla bajada', async () => {
      await toca(sesion(LARGA)); await correr(600);
      app.reproductor.parar(); await correr(20);
      cerca(flancos, [[500, 1], [600, 0, 9]]);
      await nadaMas();
    });

    test('al parar cuando el sonido va por delante de la página', async () => {
      await toca(sesion(LARGA)); await correr(450); parada(200);
      app.reproductor.parar(); await correr(20);
      cerca(flancos, [[500, 1], [650, 0, 9]]);
      assert.equal(param.pedido.at(-1)[1], app.knob(1).getValue(), 'el sonido, como se ve');
      await nadaMas();
    });

    test('al parar antes de la primera', async () => {
      await toca(sesion(LARGA)); await correr(100);
      app.reproductor.parar(); await nadaMas();
      assert.equal(flancos.length, 0); assert.equal(param.pedido.at(-1)[1], 0);
    });

    test('en pausa a media nota, y al seguir acaba a su hora', async () => {
      await toca(sesion(LARGA)); await correr(600);
      app.reproductor.pausar(); await correr(1000);
      cerca(flancos, [[500, 1], [600, 0, 9]]);
      await app.reproductor.tocar(); await correr(700);
      cerca(flancos.slice(2), [[1600, 1, 9], [1900, 0, 9], [2000, 1, 9], [2100, 0, 9]]);
      callado();
    });

    test('al volver al principio sonando', async () => {
      await toca(sesion(LARGA)); await correr(600);
      await app.reproductor.alPrincipio(); await correr(1300);
      cerca(flancos.slice(1), [[600, 0, 9], [1100, 1, 9], [1500, 0, 9], [1600, 1, 9], [1700, 0, 9]]);
      callado();
    });

    test('al cambiar la espera', async () => {
      await toca(sesion([[100, DO, 100], [150, DO, null], [1100, DO, 100], [1150, DO, null]])); await correr(200);
      app.reproductor.ponerEspera(300); await correr(800);
      cerca(flancos, [[100, 1], [150, 0], [450, 1, 9], [500, 0, 9]]);
      callado();
    });

    test('al cambiar de pieza', async () => {
      await toca(sesion(LARGA)); await correr(600);
      await toca(sesion([[300, 'tecla/upper/48', 100], [400, 'tecla/upper/48', null]])); await correr(900);
      cerca(flancos, [[500, 1], [600, 0, 9], [900, 1, 9], [1000, 0, 9]]);
      callado();
    });

    test('un patch en medio: lo de detrás no se entrega hasta que está puesto', async () => {
      const patch = app._serializeCurrentState();
      await toca(sesion([[300, DO, 100], [400, DO, null], [500, 'patch', { patch }], [600, DO, 100], [700, DO, null]]));
      await correr(100);
      assert.equal(p._cola.length, 2);
      await correr(1000);
      assert.equal(flancos.length, 4); callado();
    });
  });

  describe('un módulo que despierta con cosas entregadas', () => {
    const NOTA = [[500, DO, 100], [700, DO, null], [900, DO, 100], [1000, DO, null]];
    const despertar = (cual) => { app.dormancyManager._setModuleDormant(cual, true); return () => app.dormancyManager._setModuleDormant(cual, false); };
    beforeEach(() => { app.sesiones = { reproductor: app.reproductor }; app.dormancyManager = new DormancyManager(app); app._keyboardModules.upper.engine = app.engine; });

    test('un teclado, con la nota sonando y la página sin verla: no la corta', async () => {
      const despierta = despertar('keyboard-upper');
      await toca(sesion(NOTA)); await correr(450); parada(100);
      despierta(); await correr(700);
      cerca(flancos, [[550, 1, 9], [700, 0], [900, 1], [1000, 0]]);
      callado();
    });

    test('un teclado, con la nota ya soltada y la página sin verlo: no la deja colgada', async () => {
      const despierta = despertar('keyboard-upper');
      await toca(sesion(NOTA)); await correr(550); parada(200);
      despierta(); await correr(60);
      assert.equal(p._keysPressed.size, 0);
      await correr(500);
      cerca(flancos.slice(-2), [[900, 1], [1000, 0]]);
      callado();
    });

    test('un teclado, con la página al día: se queda con la pulsación que le tocaba con su Retrigger de ahora', async () => {
      const teclado = app._keyboardModules.upper, despierta = despertar('keyboard-upper');
      teclado.setRetrigger(1);
      await toca(sesion([[100, DO, 30], [200, 'tecla/upper/62', 120], [900, DO, null], [900, 'tecla/upper/62', null]])); await correr(300);
      assert.equal(p._currentVelocity, 30);
      despierta();
      assert.equal(p._currentVelocity, 120);
      assert.equal(p._cola.length, 2, 'lo de después sigue entregado');
      await correr(700); callado();
    });

    test('otro aparato suelta otra tecla mientras suena una que la página no ha visto: no la corta', async () => {
      const teclado = app._keyboardModules.upper;
      teclado.noteOn(50, 90, { ajena: true }); await toca(sesion(NOTA)); await correr(450); parada(100);
      teclado.ponerRetenida('48/90'); teclado.noteOff(50, { ajena: true });
      await correr(50);
      assert.equal(flancos.at(-1)[1], 1);
      await correr(600); callado();
    });

    for (const [que, despiertaAsi] of [
      ['que al despertar se pone de golpe', (modulo) => sinSuavizar(() => modulo.poner(modulo.valor))],
      ['que al despertar se pone como si lo moviera alguien', (modulo) => modulo.poner(modulo.valor)]
    ]) test(`un mando de un módulo ${que}: acaba donde vaya la sesión, y no se adelanta`, async () => {
      // Como los osciladores (panelRouting.js) y el banco de octavas: dormidos guardan el valor, y al despertar lo llevan
      const modulo = { _isDormant: false, valor: 0, poner(v) { this.valor = v; if (!this._isDormant) setParamSmooth(param, v, ctx); },
        setDormant(si) { this._isDormant = si; if (!si) despiertaAsi(this); } };
      app._panelAudios = { 3: { nodes: [modulo] } };
      app.knob(1).onChange = (v) => modulo.poner(v);
      const vale = () => param.pedido.filter(q => q[0] <= ctx.currentTime + 0.01).sort((a, b) => a[0] - b[0]).at(-1)?.[1];
      const despierta = despertar('osc-0');
      await toca(sesion([[500, 'osc/1/sineLevel', 0.5], [700, 'osc/1/sineLevel', 0.7], [1000, 'osc/1/sineLevel', 0.9]]));
      await correr(550); despierta();
      assert.equal(vale(), 0.5, 'el de ahora, no el que viene');
      await correr(200); assert.equal(vale(), 0.7);
      await correr(400); assert.equal(vale(), 0.9);
    });

    test('y si despertó con la página atrasada, también', async () => {
      const modulo = { _isDormant: true, valor: 0, poner(v) { this.valor = v; if (!this._isDormant) setParamSmooth(param, v, ctx); }, setDormant(si) { this._isDormant = si; if (!si) this.poner(this.valor); } };
      app._panelAudios = { 3: { nodes: [modulo] } };
      app.knob(1).onChange = (v) => modulo.poner(v);
      const despierta = despertar('osc-0');
      await toca(sesion([[500, 'osc/1/sineLevel', 0.5], [700, 'osc/1/sineLevel', 0.7]]));
      await correr(550); parada(200); despierta(); await correr(300);
      assert.equal(param.pedido.at(-1)[1], 0.7);
    });
  });

  describe('la mano en el pulsador de una envolvente', () => {
    const GATE = 'gate/3', VEZ = [[500, GATE, true], [700, GATE, null], [900, GATE, true], [1000, GATE, null]];
    let e, pulsadores;
    /** El hilo del sonido, envolvente incluida: cuándo sube y baja el botón (ms, por bloques). */
    const conEnvolvente = async (ms) => {
      for (let t = 0; t < ms; t += 5) {
        await pasar(5);
        for (const hasta = Math.floor((reloj() - 1000) / 1000 * SR / BLOQUE); bloques < hasta; bloques++) {
          globalThis.currentFrame = bloques * BLOQUE;
          e.process([[], [], [], []], [[new Float32Array(BLOQUE)], [new Float32Array(BLOQUE)]], {});
          if (e.boton !== pulsadores.alta) { pulsadores.push([Math.round(currentFrame / SR * 1000), e.boton ? 1 : 0]); pulsadores.alta = e.boton; }
        }
      }
    };
    beforeEach(() => {
      e = new Envolvente({ processorOptions: { circuito: envelopeShaperConfig.circuito, logBase: envelopeShaperConfig.signalLevelCurve.logBase, ramps: envelopeShaperConfig.ramps } });
      pulsadores = []; pulsadores.alta = false;
      const env = { workletNode: { port: { postMessage: (m) => e.port.onmessage({ data: m }) } }, sonarGate(si) { sendWorkletMessage(this.workletNode, { type: 'gate', value: si }); } };
      app._envelopeShaperModules = [null, null, env];
      app.pulsados.registrar('gate', { pulsar: () => env.sonarGate(true), soltar: () => env.sonarGate(false) });
    });

    test('sin mano, a su hora', async () => {
      await toca(sesion(VEZ)); await conEnvolvente(1100);
      cerca(pulsadores, [[500, 1, 3], [700, 0, 3], [900, 1, 3], [1000, 0, 3]]);
    });

    test('lo entregado no le corta la suya, y al soltar no queda pulsado', async () => {
      await toca(sesion(VEZ)); await conEnvolvente(400);
      app.pulsados.pulsar(GATE, true); await conEnvolvente(1000);
      cerca(pulsadores, [[400, 1, 9]]);
      app.pulsados.soltar(GATE); await conEnvolvente(50);
      cerca(pulsadores, [[400, 1, 9], [1400, 0, 9]]);
      assert.equal(e.cola.length, 0);
    });

    test('pulsado y soltado en medio de una de la sesión: sigue la de la sesión, y las de después', async () => {
      await toca(sesion(VEZ)); await conEnvolvente(550);
      app.pulsados.pulsar(GATE, true); await conEnvolvente(50); app.pulsados.soltar(GATE); await conEnvolvente(600);
      cerca(pulsadores, [[500, 1, 3], [700, 0, 9], [900, 1, 9], [1000, 0, 9]]);
      assert.equal(e.cola.length, 0);
    });
  });

  test('la nota retenida que pone la página, atrasada, no corta la que ya suena', async () => {
    await toca(sesion([[500, DO, 100], [600, DO, null], [600, 'teclado/upper/retenida', '48/70'], [700, 'tecla/upper/64', 90], [1100, 'tecla/upper/64', null]]));
    await correr(450); parada(350); await correr(800);
    cerca(flancos, [[500, 1], [600, 0], [700, 1], [1100, 0]]);
    callado();
  });

  test('grabar mientras suena una pieza guarda lo mismo con adelanto que sin él', async () => {
    const pieza = sesion([[200, 'osc/1/sineLevel', 0.3], [300, DO, 100], [400, DO, null], [400, 'osc/1/sineLevel', 0.6], [500, 'audio/2/2', 'WHITE'], [700, DO, 80], [900, DO, null]], 1000);
    const graba = async () => {
      app.grabadora.empezar(); await toca(pieza); await correr(1100);
      const { eventos, claves } = app.grabadora.parar();
      app.reproductor.parar(); app.knob(1).setValue(0); app.largeMatrixAudio.ponerPin(2, 2, null); await correr(300);
      return eventos.map(([t, k, v]) => [t, claves[k], v]);
    };
    const con = await graba();
    assert.ok(mensajes.some(m => m.hora !== undefined));
    ctx.state = 'suspended';
    const sin = await graba();
    assert.deepEqual(con.map(e => e.slice(1)), sin.map(e => e.slice(1)));
    con.forEach((e, i) => assert.ok(Math.abs(e[0] - sin[i][0]) <= 2 * MS_MUESTRA, `${e} y ${sin[i]}`));
    assert.ok(con.length >= 7);
  });
});
