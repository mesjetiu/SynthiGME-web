/**
 * Con qué se escribe una demo: lo que hay montado al empezar, los gestos y las partes. Sale una sesión
 * (src/assets/js/sesion/fichero.js), y no hace falta la aplicación para hacerla.
 */
import { Apuntador } from '../../src/assets/js/sesion/fichero.js';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

/** El secuenciador, parado en el primer paso (modules/sequencerModule.js). */
const PARADO = { paso: 0, transporte: 0, desborde: false, salida: 1, vista: 0 };

/** Cada cuánto se mueve un mando en un gesto (ms): lo que tarda un ratón, y así no se oyen escalones. */
const MS_GESTO = 40;
const redondo = (v) => Math.round(v * 1000) / 1000;

export const suave = (x) => x * x * (3 - 2 * x);
export const recto = (x) => x;

export class Partitura {
  constructor(id) {
    this.id = id;
    this._lista = [];
    this._van = new Map();
    this._parte = 0;
  }

  _a(s, clave, valor) { this._lista.push([Math.round(s * 1000), clave, valor]); return this; }

  /** Mandos, de golpe. */
  poner(s, mandos) {
    for (const [clave, v] of Object.entries(mandos)) { this._van.set(clave, v); this._a(s, clave, v); }
    return this;
  }

  /** Un pin, por nombre. `color` null es quitarlo; sin decir, el que pone la mano. */
  pin(s, matriz, origen, destino, color = matriz === 'audio' ? 'WHITE' : 'GREY') {
    const c = celdaDe([matriz, origen, destino]);
    if (!c) throw new Error(`no hay pin ${matriz} ${origen} → ${destino}`);
    return this._a(s, `${matriz}/${c.r}/${c.c}`, color);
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
