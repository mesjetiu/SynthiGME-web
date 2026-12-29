/**
 * La prueba de la latencia: el colchón de sonido más corto que aguanta este aparato, sin que se oiga nada.
 *
 * Abre contextos aparte, uno por colchón y de menor a mayor, con módulos del Synthi trabajando y la salida a cero, y lee
 * los huecos que cuenta el navegador (`playbackStats`, Chromium 148 en adelante). El que pasa una tanda corta ha de pasar otra
 * larga: con el secuenciador, un móvil justo daba siete huecos por minuto, y en seis segundos se escapan.
 * Lo que vale y lo que no en cada navegador, medido: design/coste/LEEME.md, «La latencia, medida por el propio Synthi».
 */
import { filterConfig, noiseConfig, outputChannelConfig } from '../configs/index.js';
import { comoLatencyHint } from './audio.js';
import { opcionesDelWorklet } from './filtroD100.js';
import { createLogger } from './logger.js';

const log = createLogger('PruebaLatencia');

/** Lo que se prueba, tal como se guarda en Ajustes (`latencyHint`; los números, en segundos). */
export const COLCHONES = ['interactive', '0.02', '0.03', '0.04', '0.06', '0.08', '0.1', '0.15', '0.2'];

/**
 * Segundos: lo que se deja asentar (al abrir hay huecos que no cuentan), la tanda corta y la que lo confirma; y lo que el reloj del
 * contexto puede quedarse atrás sin darlo por caído: avanza a bloques, y el más largo es de 0,2.
 */
export const TIEMPOS = { asentar: 2, corta: 6, larga: 30, atraso: 0.5 };

const WORKLETS = ['synthOscillator', 'synthiFilter', 'noiseGenerator', 'outputChannel'];
/** Voces de la carga: 1,8 veces lo que gasta `ritmo`, el sonido de ejemplo más pesado, medidos a la vez. Es el margen: con 4 gastaban lo mismo. */
const VOCES = 7;
/** Donde con ésas no vale ningún colchón, otra pasada con menos y desde éste: cinco voces se quedan cortas en un escalón, y se propone el siguiente. */
const APURADA = { voces: 5, desde: '0.04' };
const ARRANCAR_MS = 4000;
const cancelada = () => Object.assign(new Error('cancelada'), { name: 'AbortError' });

/** Espera que se corta al cancelar. */
function esperar(ms, señal) {
  return new Promise((listo, no) => {
    if (señal?.aborted) return no(cancelada());
    const alCancelar = () => { clearTimeout(reloj); no(cancelada()); };
    const reloj = setTimeout(() => { señal?.removeEventListener('abort', alCancelar); listo(); }, ms);
    señal?.addEventListener('abort', alCancelar, { once: true });
  });
}

/** Lo que trabaja mientras se mide. Todo acaba en una ganancia a cero. */
function ponerCarga(ctx, voces) {
  const callada = new GainNode(ctx, { gain: 0 });
  callada.connect(ctx.destination);
  const mono = { channelCount: 1, channelCountMode: 'explicit' };
  const oscilador = (frequency) => new AudioWorkletNode(ctx, 'synth-oscillator',
    { ...mono, numberOfOutputs: 2, outputChannelCount: [1, 1], processorOptions: { mode: 'multi', frequency } });
  const mueve = oscilador(3);
  for (let i = 0; i < voces; i++) {
    const osc = oscilador(110 * (i + 1));
    const filtro = new AudioWorkletNode(ctx, 'synthi-filter', { outputChannelCount: [1], parameterData: { response: 6, level: 0.5 },
      processorOptions: opcionesDelWorklet(i % 2 ? filterConfig.highPass : filterConfig.lowPass) });
    const canal = new AudioWorkletNode(ctx, 'output-channel', { ...mono, numberOfInputs: 2, numberOfOutputs: 4, outputChannelCount: [1, 1, 1, 1],
      processorOptions: outputChannelConfig.circuito });
    osc.connect(filtro, 0);
    osc.connect(filtro, 1);
    mueve.connect(filtro.parameters.get('cutoffControl'), 0);
    if (i < 2) new AudioWorkletNode(ctx, 'noise-generator', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { circuito: noiseConfig.circuito } }).connect(filtro);
    filtro.connect(canal, 0, 0);
    for (let sale = 0; sale < 4; sale++) canal.connect(callada, sale);
  }
}

/**
 * Un contexto con ese colchón, ya en marcha. Se separa para poder probar la lógica sin navegador.
 * @returns {Promise<{base: number, salida: () => number, cuenta: () => ({huecos: number, perdido: number}|null), reloj: () => number, caido: () => boolean, cerrar: () => Promise<void>}>}
 *   `reloj`, en segundos; `caido`, si el navegador ha dado un error de sonido o lo ha parado
 */
export async function abrirBanco(valor, { sinkId, sampleRate, conCarga = true, voces = VOCES, señal } = {}) {
  const Clase = globalThis.AudioContext || globalThis.webkitAudioContext;
  const ctx = new Clase({ latencyHint: comoLatencyHint(valor), ...(sinkId ? { sinkId } : {}), ...(sampleRate ? { sampleRate } : {}) });
  const cerrar = () => ctx.close().catch(() => {});
  let error = false;
  ctx.addEventListener?.('error', () => { error = true; });
  try {
    if (conCarga) {
      await Promise.all(WORKLETS.map(w => ctx.audioWorklet.addModule(`./assets/js/worklets/${w}.worklet.js`)));
      ponerCarga(ctx, voces);
    }
    // En un aparato sin salida, `resume()` puede no contestar nunca
    ctx.resume().catch(() => {});
    for (let queda = ARRANCAR_MS; ctx.state !== 'running'; queda -= 50) {
      if (queda <= 0) throw Object.assign(new Error('el sonido no arranca'), { motivo: 'noArranca' });
      await esperar(50, señal);
    }
  } catch (e) { await cerrar(); throw e; }
  return {
    base: 1000 * (ctx.baseLatency || 0),
    salida: () => 1000 * (ctx.outputLatency || 0),
    cuenta: () => {
      const p = ctx.playbackStats;
      return p ? { huecos: p.underrunEvents, perdido: 1000 * p.underrunDuration } : null;
    },
    reloj: () => ctx.currentTime,
    caido: () => error || ctx.state !== 'running',
    cerrar
  };
}

/** ¿Se puede medir aquí? Devuelve por qué no, o `null`. Sin contador, mira al menos si el navegador deja elegir. */
async function porQueNo(abrir, opciones) {
  const corto = await abrir('interactive', { ...opciones, conCarga: false });
  let base, hay;
  try { base = corto.base; hay = corto.cuenta(); } finally { await corto.cerrar(); }
  if (hay) return null;
  const largo = await abrir('0.2', { ...opciones, conCarga: false });
  try { return Math.abs(largo.base - base) < 1 ? 'noSeElige' : 'sinCuenta'; } finally { await largo.cerrar(); }
}

/**
 * Pasa la prueba. No toca el contexto del Synthi, que puede seguir sonando, y cierra siempre lo que abre.
 *
 * @param {Object} [o]
 * @param {AbortSignal} [o.señal] para cancelarla
 * @param {(p: {valor: string, ms: number, tanda: 'corta'|'larga', hecho: number}) => void} [o.alAvanzar] `hecho`, de 0 a 1 y sin
 *   volver atrás: la prueba acaba en el primero que aguanta, así que cada tanda va hacia el final
 * @param {string} [o.sinkId] la salida del Synthi: cada una tiene su aguante
 * @param {number} [o.sampleRate] la frecuencia del contexto del Synthi
 * @param {number} [o.voces] las de la carga
 * @param {string[]} [o.colchones]
 * @returns {Promise<{estado: 'bien'|'ninguno'|'noSeSabe'|'cancelada', motivo: ?string, valor: ?string, ms: ?number, medidas: Object[]}>}
 *   `bien`: `valor` es lo que hay que guardar, y `ms` su colchón. `ninguno`: ni el más largo aguanta. `noSeSabe`: `motivo` es
 *   `noSeElige` (el navegador pone la que quiere), `sinCuenta` (no dice sus huecos), `noArranca`, `seCae` (el sonido se ha caído
 *   también con el más largo) o `fallo`.
 */
export async function probarLatencia({ señal, alAvanzar, sinkId, sampleRate, voces = VOCES, colchones = COLCHONES, tiempos = TIEMPOS, abrir = abrirBanco } = {}) {
  const medidas = [], opciones = { sinkId, sampleRate, voces, señal };
  const fin = (estado, resto = {}) => ({ estado, motivo: null, valor: null, ms: null, medidas, ...resto });
  try {
    if (señal?.aborted) throw cancelada();
    const motivo = await porQueNo(abrir, opciones);
    if (motivo) return fin('noSeSabe', { motivo });
    let anterior = 0, hecho = 0;
    for (const [i, valor] of colchones.entries()) {
      if (señal?.aborted) throw cancelada();
      const banco = await abrir(valor, opciones);
      try {
        // Dos valores que en este aparato son el mismo colchón: con uno basta
        if (banco.base <= anterior + 1) continue;
        anterior = banco.base;
        const medida = { valor, voces, ms: banco.base, salida: 0, segundos: 0, huecos: 0, perdido: 0, caido: false, aguanta: false };
        medidas.push(medida);
        const avisar = (tanda, parte) => {
          hecho = Math.max(hecho, 1 - (1 - i / colchones.length) * (1 - Math.min(1, parte)));
          alAvanzar?.({ valor, ms: banco.base, tanda, hecho });
        };
        avisar('corta', 0);
        // Contado en su reloj: con la carga, al abrir se queda parado más de un segundo aunque diga que está en marcha
        const desde = banco.reloj(), paso = tiempos.asentar / 10;
        for (let i = 0; i < 30 && !banco.caido() && banco.reloj() - desde < tiempos.asentar; i++) await esperar(1000 * paso, señal);
        const antes = banco.cuenta(), reloj = banco.reloj(), real = performance.now();
        // Un sonido caído deja de contar huecos: cero no quiere decir que aguante
        const seHaCaido = () => banco.caido() || (performance.now() - real) / 1000 - (banco.reloj() - reloj) > tiempos.atraso;
        for (const tanda of ['corta', 'larga']) {
          for (let s = 0; s < tiempos[tanda] && !medida.huecos && !medida.caido; s++) {
            await esperar(1000 * Math.min(1, tiempos[tanda] - s), señal);
            const ahora = banco.cuenta();
            medida.segundos += Math.min(1, tiempos[tanda] - s);
            medida.huecos = ahora.huecos - antes.huecos;
            medida.perdido = ahora.perdido - antes.perdido;
            medida.caido = seHaCaido();
            avisar(tanda, medida.segundos / (tiempos.corta + tiempos.larga));
          }
        }
        medida.salida = banco.salida();
        medida.aguanta = medida.huecos === 0 && !medida.caido;
        if (medida.aguanta) {
          alAvanzar?.({ valor, ms: banco.base, tanda: 'larga', hecho: 1 });
          return fin('bien', { valor, ms: banco.base });
        }
      } finally { await banco.cerrar(); }
    }
    return medidas.at(-1)?.caido ? fin('noSeSabe', { motivo: 'seCae' }) : fin('ninguno');
  } catch (e) {
    if (e?.name === 'AbortError') return fin('cancelada');
    log.error('La prueba de la latencia no ha podido acabar:', e);
    return fin('noSeSabe', { motivo: e?.motivo ?? 'fallo' });
  }
}

/**
 * La prueba tal como se le ofrece a la persona. Donde el aparato va justo el resultado baila (41, 20 y 32 ms en tres pasadas): se
 * pasa otra vez desde el que ha salido, y así manda el mayor de los dos. También si ha valido el primer colchón: con una sola vuelta,
 * en un procesador en el borde salía el más corto una de cada tres o cuatro veces, y los sonidos necesitaban el siguiente.
 * Y si en alguna de las dos no vale ninguno, puede ser la carga, que gasta el doble que los sonidos, y no el aparato: se pasa la
 * `APURADA`, sin proponer nunca menos de lo que salió en la primera.
 * Lo mismo que `probarLatencia()`, y `alAvanzar` lleva además `vuelta`, con `hecho` contándolas todas y sin volver atrás.
 */
export async function buscarLatencia({ alAvanzar, colchones = COLCHONES, ...resto } = {}) {
  const medidas = [];
  let n = 0, va = 0;
  const vuelta = async (desde, mas) => {
    // La primera, media barra; las demás, lo que quede: de la tercera no se sabe hasta que hace falta
    const de = n++ ? Math.max(va, 0.5) : 0, hasta = n === 1 ? 0.5 : 1;
    const r = await probarLatencia({ ...resto, ...mas, colchones: colchones.slice(Math.max(0, colchones.indexOf(desde))),
      alAvanzar: p => { va = de + (hasta - de) * p.hecho; alAvanzar?.({ ...p, vuelta: n, hecho: va }); } });
    medidas.push(...r.medidas);
    return { ...r, medidas };
  };
  const primera = await vuelta(colchones[0]);
  if (primera.estado === 'bien') {
    const segunda = await vuelta(primera.valor);
    if (segunda.estado !== 'ninguno') return segunda;
  } else if (primera.estado !== 'ninguno') return primera;
  // Con siete voces ya están medidos todos, de menos a más y sin los que aquí son el mismo colchón
  const medidos = [...medidas], apurada = await vuelta(APURADA.desde, { voces: APURADA.voces });
  if (apurada.estado !== 'bien') return apurada;
  const { valor, ms } = medidos.find(m => m.ms > apurada.ms + 1 && m.ms >= (primera.ms ?? 0)) ?? apurada;
  return { ...apurada, valor, ms };
}
