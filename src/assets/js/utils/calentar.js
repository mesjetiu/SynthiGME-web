/**
 * Calentar el motor al girar la llave, para que el primer sonido no se atasque.
 *
 * La primera vez que suena cada módulo, el navegador tarda en calcularlo hasta el doble que después: con un colchón corto,
 * un hueco. Lo quita haber corrido antes su código con señal de verdad; que el módulo exista, no (design/coste/LEEME.md,
 * «Lo que calienta es usar el código»). Aquí se montan, en el mismo contexto, copias de los módulos de un sonido de ejemplo, `ritmo`,
 * a una ganancia a cero, y al segundo se pasan a otro, `secuencia`, sin soltarlas: los mismos módulos, como al abrirlo. Montando el
 * segundo aparte, con módulos nuevos, se queda a medias.
 *
 * No pasa por la aplicación: ni mandos, ni historial, ni sesión, ni grabación, ni sala se enteran. Y no estorba: si alguien
 * toca un mando o una tecla, abre algo, llega MIDI, OSC o la sala, o se quita la llave, se corta en el acto.
 *
 * Las opciones de cada worklet son las de su módulo. Si cambian allí, hay que cambiarlas aquí: lo vigila
 * tests/utils/calentar.test.js.
 */

import { echoConfig, envelopeShaperConfig, filterConfig, noiseConfig, outputChannelConfig, sequencerConfig } from '../configs/index.js';
import { leerMemoria } from '../core/memoriaSecuenciador.js';
import { sonidoDe } from '../sonidos/catalogo.js';
import { memoriaDe } from '../sonidos/memoria.js';
import { opcionesDelWorklet } from './filtroD100.js';
import { createLogger } from './logger.js';

const log = createLogger('Calentar');

/** Lo que suena, callada, cada copia (ms). Con 300, `ritmo` se queda a medias. */
export const CADA_UNA_MS = 1000;

/** Lo que, al tocarlo, corta. Pasear la vista no corta: es lo primero que se hace en un móvil tras girar la llave. */
export const SE_TOCA = ['button', 'input', 'select', 'textarea', 'a', '.knob', '.knob-wrap', '.slider', '.fader', '.output-fader',
  '.switch', '.toggle', '.synth-toggle', '.pin-btn', '.matrix-cell', '.joystick-pad', '.joystick-handle', '.panel7-joystick-pad',
  '.panel7-seq-switch', '.panel7-seq-button', '[role="button"]', '[role="slider"]', '[data-prevent-pan="true"]', '#tecladoEnMueble',
  '[id*="eyboard"]'].join(',');
/** Lo que dice la aplicación cuando se ha movido o se va a abrir algo. */
const AVISOS = ['synth:userInteraction', 'synth:sonidos', 'synth:patchPuesto'];

/** Lo que entra y sale de las tomas va a 1 por cada 4 V. */
const VOLTIOS = 4;
/** Por qué canal saca cada cosa el secuenciador (CANALES_VOLTAJE y CANALES_LLAVE, en su worklet). */
const PISTA = { A: 2, B: 3, C: 5 }, LLAVE = { 1: 4, 2: 7, 3: 10, 4: 11 }, RELOJ = 12;
const mono = { channelCount: 1, channelCountMode: 'explicit' };

/** Contextos ya calentados: una vez basta. */
const hechos = new WeakSet();
/** Lo que se está calentando ahora: `{ cortar }`. */
let enMarcha = null;

/** Las piezas, con las opciones que les pone cada módulo. Todo nodo que nace se apunta en `nodos`, para soltarlo; si uno se para solo, `alFallar`. */
function piezas(ctx, nodos, alFallar) {
  const apuntar = (n) => { nodos.push(n); return n; }, pines = [];
  /**
   * Los mandos llegan a su sitio por una rampa, como al abrir un sonido, y a media copia se mueven otra vez: con un parámetro
   * que se mueve el worklet corre por otro camino que con uno quieto, y con el código ya caliente ha de haber pasado por los dos.
   */
  const mover = (param, v) => {
    const t = ctx.currentTime;
    param.setValueAtTime(0.5 * v, t);
    param.setTargetAtTime(v, t, 0.02);
    param.setTargetAtTime(0.9 * v, t + 0.5, 0.02);
    param.setTargetAtTime(v, t + 0.7, 0.02);
  };
  const worklet = (nombre, opciones, mensajes = []) => {
    const n = apuntar(new AudioWorkletNode(ctx, nombre, opciones));
    n.onprocessorerror = () => alFallar(new Error(`se ha parado ${nombre}`));
    for (const [k, v] of Object.entries(opciones.parameterData ?? {})) mover(n.parameters.get(k), v);
    for (const m of mensajes) n.port.postMessage(m);
    return n;
  };
  const ganancia = (gain = 1) => apuntar(new GainNode(ctx, { gain }));
  /** Un cable con su pin, que en el Synthi es siempre una ganancia. */
  const cable = (de, a, { sale = 0, entra = 0, por = 1 } = {}) => {
    const pin = ganancia(por);
    de.connect(pin, sale);
    if (typeof AudioParam !== 'undefined' && a instanceof AudioParam) pin.connect(a); else pin.connect(a, 0, entra);
    pines.push(() => { de.disconnect(pin, sale); pin.disconnect(); });
  };
  /** Quita todos los pines, como al abrir otro sonido. */
  const quitarPines = () => { for (const q of pines.splice(0)) q(); };
  return {
    ctx, cable, ganancia, quitarPines,
    oscilador: ({ frequency, ...niveles }) => worklet('synth-oscillator', {
      ...mono, numberOfInputs: 1, numberOfOutputs: 2, outputChannelCount: [1, 1],
      parameterData: { frequency, sineLevel: 0, sawLevel: 0, triLevel: 0, pulseLevel: 0, ...niveles },
      processorOptions: { mode: 'multi', frequency }
    }),
    ruido: (colour) => worklet('noise-generator', {
      numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], parameterData: { colour, level: 0.7 },
      processorOptions: { circuito: noiseConfig.circuito }
    }),
    filtro: (banco, parameterData) => worklet('synthi-filter', {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], parameterData, processorOptions: opcionesDelWorklet(banco)
    }),
    envolvente: (mandos) => worklet('envelope-shaper', {
      ...mono, numberOfInputs: 8, numberOfOutputs: 2, outputChannelCount: [1, 1],
      processorOptions: { circuito: envelopeShaperConfig.circuito, logBase: envelopeShaperConfig.signalLevelCurve.logBase, ramps: envelopeShaperConfig.ramps }
    }, Object.entries({ setMode: 2, setDelay: 0, setAttack: 0, setSustain: 0, setEnvelopeLevel: 0, setSignalLevel: 8, ...mandos })
      .map(([type, value]) => ({ type, value }))),
    canal: (pan) => worklet('output-channel', {
      ...mono, numberOfInputs: 2, numberOfOutputs: 4, outputChannelCount: [1, 1, 1, 1],
      parameterData: { fader: -3, filtro: 0, abierto: 1, pan }, processorOptions: outputChannelConfig.circuito
    }),
    eco: () => worklet('echo-adl', {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], parameterData: { delayCV: 0, mixCV: 0, level: 0.7 },
      processorOptions: {
        ...Object.fromEntries(Object.entries(echoConfig.audio ?? {}).filter(([k, v]) => k !== 'levelLogBase' && typeof v === 'number')),
        initialDelay: 5, initialMix: 4, initialFeedback: 4
      }
    }),
    /** Andando, con lo que lleva grabado ese sonido y los niveles de sus pistas. */
    secuenciador: (id, clockRate, niveles) => {
      const a = sequencerConfig.audio ?? {};
      const s = worklet('sequencer', {
        ...mono, numberOfInputs: 8, numberOfOutputs: 1, outputChannelCount: [RELOJ + 1],
        processorOptions: Object.fromEntries(['clockMinFreq', 'clockMaxFreq', 'extClockThreshold', 'extClockLowThreshold', 'extClockBlankingTime',
          'analogVoltageRange', 'adcNoise', 'keyOnVoltage', 'keyThreshold', 'outputUnityDial', 'clockRateKnobVoltage'].map(k => [k, a[k]]))
      }, [
        { type: 'setMemoria', paso: 0, datos: leerMemoria(memoriaDe(sonidoDe(id).grabado)), tanda: 1 },
        ...Object.entries(niveles).map(([knob, value]) => ({ type: 'setKnob', knob, value })),
        { type: 'setClockRate', value: clockRate }, { type: 'setRunClock', value: true }, { type: 'button', value: 'runForward' }
      ]);
      const pistas = apuntar(new ChannelSplitterNode(ctx, { numberOfOutputs: RELOJ + 1 }));
      s.connect(pistas);
      pistas.sec = s;
      // Los dos pines de vuelta: el reloj a su entrada, y la llave 4 al principio. Con un retardo, que Firefox no admite el lazo sin él
      pistas.vueltas = () => {
        const vuelta = (sale, entra) => { const r = apuntar(new DelayNode(ctx, { delayTime: 0 })); cable(pistas, r, { sale }); r.connect(s, 0, entra); pines.push(() => r.disconnect()); };
        vuelta(RELOJ, 0);
        vuelta(LLAVE[4], 1);
      };
      pistas.vueltas();
      return pistas;
    }
  };
}

/** `ritmo`: tres llaves, tres envolventes; bombo, caja y platillo. */
function ritmo(p, sale) {
  const { cable } = p;
  const sec = p.secuenciador('ritmo', 7.2, { voltageA: 9, key1: 5, key2: 5, key3: 5, key4: 5 });
  const envs = [];
  const golpe = (n, fuente, decay, pan, { de = 0, nivel = 0 } = {}) => {
    const env = p.envolvente({ setDecay: decay, setRelease: decay, setEnvelopeLevel: nivel });
    cable(sec, env, { sale: LLAVE[n], entra: 2 });
    cable(fuente, env, { sale: de });
    envs.push([env, sale(env, 1, pan)]);
    return env;
  };
  const bombo = p.oscilador({ frequency: 52, sineLevel: 1 });
  const afina = bombo.parameters.get('detune');
  cable(sec, afina, { sale: PISTA.A, por: 1200 * VOLTIOS });
  cable(golpe(1, bombo, 5.8, 0, { nivel: 0.7 }), afina, { por: 1200 * VOLTIOS });
  const caja = p.filtro(filterConfig.lowPass, { cutoffControl: 0.5, response: 3, level: 0.7 });
  const ruidos = [p.ruido(0), p.ruido(0.6)];
  cable(ruidos[0], caja);
  golpe(2, caja, 5.5, -0.2);
  const plato = p.filtro(filterConfig.highPass, { cutoffControl: 1.5, response: 2, level: 0.8 });
  cable(ruidos[1], plato);
  golpe(3, plato, 4.6, 0.4);
  return { sec, envs, bombo, caja, plato, ruidos };
}

/** Lo que tarda la aplicación entre quitar los pines de un sonido y poner los del otro (ms). */
export const HUECO_MS = 10;

/** De `ritmo` a `secuencia` sin soltar nada: los mismos módulos, que se duermen, pierden los pines, cambian de mandos y despiertan. */
function pasar(p, sale, { sec, envs, bombo, caja, plato, ruidos }) {
  const { cable } = p, s = sec.sec, dice = (n, m) => n.port.postMessage(m);
  const a = (n, valores, tau = 0.02) => { for (const [k, v] of Object.entries(valores)) n.parameters.get(k).setTargetAtTime(v, p.ctx.currentTime, tau); };
  const dormir = (dormant, ...n) => { for (const x of n) dice(x, { type: 'setDormant', dormant }); };
  const mandos = (n, m) => { for (const [type, value] of Object.entries(m)) dice(n, { type, value }); };
  const [[envA, canalA], [envC, canalC], [envX]] = envs;
  const grave = p.oscilador({ frequency: 65.4, sawLevel: 0.5 });
  a(bombo, { sineLevel: 0, triLevel: 1 }, 0.01); a(bombo, { frequency: 65.4 }, 0.067);
  for (const r of ruidos) a(r, { colour: 0, level: 0 });
  mandos(envA, { setDecay: 6.3, setRelease: 6, setEnvelopeLevel: 5 });
  mandos(envC, { setAttack: 1, setDecay: 7, setSustain: 3, setRelease: 6, setEnvelopeLevel: 0, setSignalLevel: 7 });
  mandos(envX, { setDecay: 5, setSustain: 7, setRelease: 3, setSignalLevel: 0 });
  a(caja, { cutoffControl: -0.84, response: 4, level: 0.31 }, 0.03); a(plato, { cutoffControl: 0, response: 0, level: 0 }, 0.03);
  a(canalA, { pan: 0.3 }); a(canalC, { pan: -0.2 });
  p.quitarPines();
  mandos(s, { setRunClock: true, setClockRate: 6.8 });
  dice(s, { type: 'setMemoria', paso: 0, datos: leerMemoria(memoriaDe(sonidoDe('secuencia').grabado)), tanda: 2 });
  dormir(true, bombo, grave, ...ruidos, caja, plato);
  dice(s, { type: 'setDormant', value: true });
  return () => {
    for (const [knob, value] of Object.entries({ voltageA: 9, voltageB: 9, voltageC: 9, key1: 5, key2: 5, key3: 0, key4: 5 })) dice(s, { type: 'setKnob', knob, value });
    const eco = p.eco();
    cable(bombo, envA, { sale: 1 });
    cable(envA, eco, { sale: 1 });
    cable(eco, canalA);
    cable(grave, caja);
    cable(sec, bombo.parameters.get('detune'), { sale: PISTA.A, por: 1200 * VOLTIOS });
    cable(sec, grave.parameters.get('detune'), { sale: PISTA.C, por: 1200 * VOLTIOS });
    cable(sec, caja.parameters.get('cutoffControl'), { sale: PISTA.B, por: VOLTIOS });
    dice(s, { type: 'button', value: 'runForward' });
    sec.vueltas();
    cable(caja, envC);
    cable(envC, canalC, { sale: 1 });
    cable(sec, envA, { sale: LLAVE[1], entra: 2 });
    cable(sec, envC, { sale: LLAVE[2], entra: 2 });
    dormir(false, bombo, grave, caja, eco);
    dice(s, { type: 'setDormant', value: false });
  };
}

/** Monta la copia de `ritmo`. Devuelve cómo pasarla a `secuencia` y cómo soltarla. `alFallar` recibe lo que falle después. */
function montar(ctx, alFallar) {
  const nodos = [];
  let reloj = null;
  const soltar = () => {
    clearTimeout(reloj);
    // Sin ningún cable, el navegador entra una vez más en el worklet: ahí contesta que ha acabado, y se libera
    for (const n of nodos) { n.port?.postMessage({ type: 'stop' }); n.disconnect(); }
    nodos.length = 0;
  };
  try {
    const p = piezas(ctx, nodos, alFallar), callada = p.ganancia(0);
    callada.connect(ctx.destination);
    const sale = (de, sale, pan) => {
      const canal = p.canal(pan);
      p.cable(de, canal, { sale });
      for (let i = 0; i < 4; i++) canal.connect(callada, i);
      return canal;
    };
    const vivos = ritmo(p, sale);
    return {
      soltar,
      pasar: () => {
        const poner = pasar(p, sale, vivos);
        reloj = setTimeout(() => { try { poner(); } catch (e) { alFallar(e); } }, HUECO_MS);
      }
    };
  } catch (e) { soltar(); throw e; }
}

/** Calienta ese contexto ahora mismo: `calentarCuando`, sin nada que esperar. */
export const calentar = (ctx) => calentarCuando(null, () => ctx);

/**
 * Calienta el motor cuando el sonido haya arrancado, si no se ha hecho ya. No hay que esperarlo, y nunca lanza.
 *
 * Se apunta desde ya para enterarse de lo que se haga mientras arranca: si se mueve o se abre algo, llega algo de fuera, se
 * pulsa una tecla o hay un dedo en un mando al ir a empezar, no se empieza. Un botón pulsado y soltado sí vale: es el toque
 * con el que el navegador deja sonar, cuando se enciende al abrir.
 * @param {Promise|null} listo - lo que tarda en haber sonido
 * @param {() => AudioContext|null} contexto - se pregunta entonces: en marcha y con los worklets cargados
 * @returns {Promise<'hecho'|'cortado'|'no'>} `no`, si no había que calentar o no se ha podido
 */
export function calentarCuando(listo, contexto) {
  if (enMarcha) return Promise.resolve('no');
  return new Promise((acaba) => {
    let copia = null, reloj = null, dedo = false, empezado = false;
    const terminar = (como) => {
      // La suya, no la que haya: una que ya acabó no puede dar por acabada a la siguiente
      if (enMarcha !== esta) return;
      enMarcha = null;
      clearTimeout(reloj);
      copia?.soltar();
      copia = null;
      for (const [t, f] of ESCUCHAS) window.removeEventListener(t, f, { capture: true });
      for (const a of AVISOS) document.removeEventListener(a, cortar);
      acaba(como);
    };
    const cortar = () => terminar('cortado');
    // De error, que en lo publicado los avisos no salen
    const fallar = (e) => { log.error('No se puede calentar:', e); terminar('no'); };
    const tecla = (e) => { if (!e.repeat) cortar(); };
    const baja = (e) => {
      if (!e.target?.closest?.(SE_TOCA)) return;
      if (empezado) cortar(); else dedo = true;
    };
    const sube = () => { dedo = false; };
    // Con `{ capture: true }` y no `true`: Node hace caso de un `true` al ponerlas y no al quitarlas
    const ESCUCHAS = [['pointerdown', baja], ['pointerup', sube], ['pointercancel', sube], ['keydown', tecla]];
    const esta = { cortar };
    enMarcha = esta;
    for (const [t, f] of ESCUCHAS) window.addEventListener(t, f, { capture: true });
    for (const a of AVISOS) document.addEventListener(a, cortar);

    let quedan;
    const siguiente = () => {
      const paso = quedan.shift();
      if (!paso) return terminar('hecho');
      try { paso(); } catch (e) { return fallar(e); }
      if (enMarcha === esta) reloj = setTimeout(siguiente, CADA_UNA_MS);
    };
    const empezar = () => {
      if (enMarcha !== esta) return;
      if (dedo) return cortar();
      const ctx = contexto();
      if (!ctx || ctx.state !== 'running' || hechos.has(ctx)) return terminar('no');
      hechos.add(ctx);
      empezado = true;
      quedan = [() => { copia = montar(ctx, fallar); }, () => copia.pasar()];
      siguiente();
    };
    // Si lo que falla es el arranque, ya lo dice quien lo arranca
    if (listo) listo.then(empezar, () => terminar('no')).catch(fallar); else empezar();
  });
}

/** Corta lo que se esté calentando, o lo que fuera a calentarse. Lo llama lo que llega de fuera o va a sonar; si no hay nada, no hace nada. */
export function dejarDeCalentar() {
  enMarcha?.cortar();
}
