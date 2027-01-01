/**
 * Con qué se escribe una demo: lo que hay montado al empezar, los gestos y las partes. Sale una sesión
 * (src/assets/js/sesion/fichero.js), y no hace falta la aplicación para hacerla.
 */
import { Apuntador } from '../../src/assets/js/sesion/fichero.js';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';
import { memoriaDe } from '../../src/assets/js/sonidos/memoria.js';
import { MemoriaSecuenciador, leerMemoria, BLOQUES } from '../../src/assets/js/core/memoriaSecuenciador.js';

/** El secuenciador, parado en el primer paso (modules/sequencerModule.js). */
const PARADO = { paso: 0, transporte: 0, desborde: false, salida: 1, vista: 0 };

/** Cada cuánto se mueve un mando en un gesto (ms): lo que tarda un ratón, y así no se oyen escalones. */
const MS_GESTO = 40;
const redondo = (v) => Math.round(v * 1000) / 1000;

export const suave = (x) => x * x * (3 - 2 * x);
export const recto = (x) => x;

export class Partitura {
  /**
   * @param {string} id
   * @param {{ faderDelAparato?: boolean }} [o] - los niveles de los canales están escritos en la escala del aparato, 10,8 dB por
   *   unidad, que es en la que suman las tensiones; el fichero los lleva en la otra (sonidos/montar.js, posicionDelFader)
   */
  constructor(id, { faderDelAparato = false } = {}) {
    this.id = id;
    this._delAparato = faderDelAparato;
    this._lista = [];
    this._van = new Map();
    this._parte = 0;
    this._grabado = [];
    this._pines = new Map();
  }

  _a(s, clave, valor) {
    if (this._delAparato && valor > 0 && /^salida\/\d\/level$/.test(clave)) valor = Math.round(1e5 * 10 ** ((valor - 10) * 0.54)) / 1e4;
    this._lista.push([Math.round(s * 1000), clave, valor]);
    return this;
  }

  /** Mandos, de golpe. */
  poner(s, mandos) {
    for (const [clave, v] of Object.entries(mandos)) { this._van.set(clave, v); this._a(s, clave, v); }
    return this;
  }

  /** Dónde está un mando, por lo escrito hasta aquí. */
  va(clave) { return this._van.get(clave); }

  /** Un pin, por nombre. `color` null es quitarlo; sin decir, el que pone la mano. */
  pin(s, matriz, origen, destino, color = matriz === 'audio' ? 'WHITE' : 'GREY') {
    const c = celdaDe([matriz, origen, destino]);
    if (!c) throw new Error(`no hay pin ${matriz} ${origen} → ${destino}`);
    const clave = `${matriz}/${c.r}/${c.c}`;
    if (color) this._pines.set(clave, [matriz, origen, destino]); else this._pines.delete(clave);
    return this._a(s, clave, color);
  }

  /** Lleva un mando de donde esté a `hasta`. Los gestos de un mismo mando, en orden. */
  gesto(desde, hasta, clave, valor, curva = suave) {
    const de = this._van.get(clave);
    if (de === undefined) throw new Error(`${clave}: no se sabe de dónde sale`);
    const pasos = Math.max(1, Math.round((hasta - desde) * 1000 / MS_GESTO));
    let antes = de;
    for (let i = 1; i <= pasos; i++) {
      const v = redondo(de + (valor - de) * curva(i / pasos));
      if (v !== antes) this._a(desde + (hasta - desde) * i / pasos, clave, antes = v);
    }
    this._van.set(clave, valor);
    return this;
  }

  quita(s, matriz, origen, destino) { return this.pin(s, matriz, origen, destino, null); }

  /** Muchos pines seguidos, uno cada `paso` segundos: ['audio', 'eco', 'salida/3', 'CYAN'] */
  pines(s, lista, paso = 0.016) { lista.forEach((x, i) => this.pin(s + i * paso, ...x)); return this; }

  /** Quita todos los que hay puestos, menos los que se digan. Dice cuándo ha acabado. */
  despeja(s, menos = [], paso = 0.012) {
    const quedan = new Set(menos.map(x => x.join(' ')));
    for (const x of [...this._pines.values()]) if (!quedan.has(x.join(' '))) { this.quita(s, ...x); s += paso; }
    return s;
  }

  /** Quita los de esos módulos, uno cada `paso` segundos. */
  despejaDe(s, modulos, paso = 0.016) {
    const es = (x) => modulos.some(m => x === m || x.startsWith(`${m}/`));
    for (const x of [...this._pines.values()]) if (es(x[1]) || es(x[2])) { this.quita(s, ...x); s += paso; }
    return s;
  }

  /** El pulsador de la envolvente `n`, hundido `dura` segundos: una voz más, sin teclado. */
  puerta(s, n, dura) { return this._a(s, `gate/${n}`, true)._a(s + dura, `gate/${n}`, null); }

  /** Un toque a un botón del secuenciador: runForward, stop, masterReset, resetSequence… */
  boton(s, nombre) { return this._a(s, `boton/${nombre}`, true); }

  /** Lo grabado en el secuenciador, por pistas (sonidos/memoria.js). Solo se escriben los trozos que cambian. */
  grabar(s, pistas) {
    const m = new MemoriaSecuenciador();
    m.poner(0, leerMemoria(memoriaDe(pistas)));
    for (let i = 0; i < BLOQUES; i++) {
      const b = m.bloque(i);
      if (b !== (this._grabado[i] ?? '')) this._a(s, `secuenciador/memoria/${i}`, this._grabado[i] = b);
    }
    return this;
  }

  /**
   * Notas de un teclado, de una `frase`. `pulso`: { s, ppm }, dónde cae la negra 0 y a cuántas por minuto.
   * @param {{ b: number, n: number, d: number }[]} notas
   * @param {{ corta?: number, fuerza?: number }} [como] - `corta`: lo que se suelta antes de la siguiente (s)
   */
  notas(lado, notas, pulso, { corta = 0.06, fuerza = 100 } = {}) {
    for (const { b, n, d } of notas) {
      const s = enSegundos(pulso, b);
      this._a(s, `tecla/${lado}/${n}`, fuerza);
      this._a(Math.max(s + 0.03, enSegundos(pulso, b + d) - corta), `tecla/${lado}/${n}`, null);
    }
    return this;
  }

  /**
   * Pone el secuenciador a andar desde el paso 1 en ese momento. Su reloj va suelto y el primer pulso caería en cualquier sitio:
   * se acelera un instante a 50 pulsos por segundo, y así llega a 20 ms como mucho de donde se dice.
   */
  arrancar(s, ppm, pasosPorNegra = 4) {
    this.poner(s - 0.1, { 'secuenciador/clockRate': 10 });
    this.boton(s - 0.06, 'resetSequence').boton(s, 'runForward');
    return this.poner(s + 0.02, { 'secuenciador/clockRate': reloj(ppm, pasosPorNegra) });
  }

  /** Empieza la siguiente parte: cambia lo que dice la ventana (demos.<id>.<n>). */
  parte(s) { return this._a(s, 'parte', ++this._parte); }

  sesion({ nombre, fecha, duracion }) {
    const a = new Apuntador();
    const orden = this._lista.map((e, i) => [e, i]).sort(([a, i], [b, j]) => a[0] - b[0] || i - j);
    for (const [[ms, clave, valor]] of orden) a.apuntar(ms, clave, valor);
    return {
      nombre, demo: this.id, fecha, programa: '', duracion: Math.round(duracion * 1000),
      // Sin nada: lo que falte lo pone de fábrica quien la abre. El montaje son los eventos del ms 0
      inicio: {
        patch: { modules: { matrixAudio: { connections: [] }, matrixControl: { connections: [] }, sequencer: { memoria: '' } } },
        marcha: PARADO, retenidas: { upper: '-', lower: '-' }
      },
      claves: a.claves, eventos: a.eventos
    };
  }
}

export const hz = (f) => redondo(6 + Math.log2(f / 250) / 1.6);
export const lento = (f) => redondo(6 + Math.log2(f / 0.678) / 1.6);
export const canal = (n, level, pan = 0) => ({ [`salida/${n}/power`]: true, [`salida/${n}/level`]: level, [`salida/${n}/pan`]: pan });
export const de = (modulo, mandos) => Object.fromEntries(Object.entries(mandos).map(([k, v]) => [`${modulo}/${k}`, v]));

/** El segundo de cada negra cuando el reloj va de p0 a p1 negras por minuto con un solo giro del mando, que es exponencial. */
export const acelera = (s, p0, p1, negras) => {
  const k = (p1 - p0) / (60 * negras);
  return Object.assign((b) => s + Math.log(1 + k * 60 * b / p0) / k, { s, p0, p1, negras, fin: s + Math.log(p1 / p0) / k });
};
/** El mando del reloj del secuenciador para esas negras por minuto. */
export const reloj = (ppm, pasosPorNegra = 4) => redondo(10 * Math.log(ppm * pasosPorNegra / 60 / 0.1) / Math.log(500));
/** El mando de frecuencia de un filtro: 2,4 octavas por unidad; resonando, canta a 1017 Hz en el 5 (medido). */
export const filtro = (f) => redondo(5 + Math.log2(f / 1017) / 2.4);
export const enSegundos = ({ s, ppm }, b) => s + b * 60 / ppm;

const SEMI = { do: 0, 'do+': 1, 're-': 1, re: 2, 'mi-': 3, mi: 4, fa: 5, 'fa+': 6, sol: 7, 'la-': 8, la: 9, 'si-': 10, si: 11 };
/** «sol4» → 67 */
export const midi = (n) => { const m = /^(\D+)(\d)$/.exec(n); if (!(m?.[1] in SEMI)) throw new Error(`no es una nota: ${n}`); return 12 * (+m[2] + 1) + SEMI[m[1]]; };
export const hercios = (n) => 440 * 2 ** ((n - 69) / 12);
/** «sol4 1, do5 .5, - 1» desde la negra `b`: [{ b, n, d }]. El guion es silencio. */
export const frase = (texto, { b = 0, sube = 0 } = {}) => texto.split(',').map((x) => {
  const [n, d] = x.trim().split(/\s+/);
  const nota = n === '-' ? null : { b, n: midi(n) + sube, d: +d };
  b += +d;
  return nota;
}).filter(Boolean);

/** Con el mando de la pista aquí, un semitono son tres peldaños justos: afinación exacta. */
export const PISTA = 9.107;
const PELDANO = 7 / 255;
/** Las notas en una pista, de `pasos` por negra: cada una se queda hasta la siguiente. `cero`: la nota que da 0 V. */
export function pistaDe(notas, { largo, cero = 36, pasos = 4 }) {
  const t = Array(largo).fill(3 * (notas[0].n - cero) * PELDANO);
  for (const { b, n } of notas) t.fill(3 * (n - cero) * PELDANO, Math.round(b * pasos));
  return t;
}
