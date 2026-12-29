/**
 * La `meta` de un paso, sobre el Synthi de verdad: qué hay que tocar, si está hecho y cómo se hace.
 * Sin DOM: se prueba en Node. Las clases de metas, en tutoriales/catalogo.js.
 *
 * Un paso puede pedir varias: aquí se mira cada una por su lado, y la guía (tutoriales/guia.js) las junta.
 *
 * @module tutoriales/metas
 */

import { mandosDe } from '../sala/mandos.js';
import { alMomento } from '../utils/deGolpe.js';
import { desde as viniendoDe, TUTORIAL } from '../core/origen.js';
import { pulsados, SESION } from '../core/pulsados.js';
import { pulsarTecla, soltarTecla } from '../core/teclasDeAqui.js';
import { celdaDe, numerosDe } from './filas.js';
import { moduloDe } from './modulos.js';
import { ORDENES, ordenDe } from './ordenes.js';
import { estaGrabado, grabar, marcaDe, marcar, porEscribir, PISTAS } from './grabado.js';
import { isFaderLinearResponseEnabled, PIN_RESISTANCES } from '../utils/voltageConstants.js';

/** Holgura al comparar valores de mandos, que vienen de sumar arrastres. */
const HOLGURA = 1e-6;
const CUANTO = 0.5;

/** De qué matriz de la app es cada una. */
const MATRICES = { audio: (app) => app.largeMatrixAudio, control: (app) => app.largeMatrixControl };

/** Lo que tocan los tutoriales es de aquí, y se suelta solo lo suyo. */
const MANO = 'tutorial';
const FUERZA = 100;
/** Lo que se toca si da igual qué teclas: un acorde de do. */
const ACORDE = [60, 64, 67, 72];

/** Las metas de un paso: una o varias. */
export const metasDe = ({ meta }) => [meta].flat();

/** El pin del que habla, se ponga o se quite. */
export const pinDe = (meta) => meta.pin ?? meta.sinPin;

/** ¿Hay que avisar si deja de estar como pide? Mirar, jugar y tocar, no; lo montado sin `entre`, tampoco. */
export const seVigila = (meta) => !!(pinDe(meta) || meta.entre || 'es' in meta || meta.marca);

/** ¿Deja algo puesto? Lo que se mira, se toca o se ve de cerca se hace y ya está; el secuenciador, al rehacer, parado. */
export const dejaAlgo = (meta) => !(meta.mira || meta.pulsa || meta.vista || meta.marcha);

/** ¿Es de lo que se graba en el secuenciador? */
const esGrabar = (meta) => !!(meta.graba || meta.escribe || meta.marca);

/** ¿Se hace a base de tocar varias cosas, una detrás de otra, hasta que esté: grabar, o llegar a un paso? */
export const seHaceTocando = (meta) => esGrabar(meta) || 'paso' in meta;

/** ¿Es de manejar el secuenciador: grabar, sus botones o cómo queda? */
export const esDelSecuenciador = (meta) => seHaceTocando(meta) || !!meta.marcha || /^boton\//.test(meta.pulsa || '');

/** ¿Se hace sin tocar el Synthi: una orden al programa, o señalar un aparato para ver su recorrido? */
export const vaAparte = (meta) => /^(orden|flujo)\//.test(meta.pulsa ?? '');

/** El aparato que hay que señalar: 'flujo/osc/1' → 'osc/1'. */
export const flujoDe = ({ pulsa = '' }) => (pulsa.startsWith('flujo/') ? pulsa.slice('flujo/'.length) : null);

/** Más lejos que esto del paso al que se va, se llega antes desde el principio. */
const LEJOS = 8;

/** Cómo va el secuenciador, por su número (modules/sequencerModule.js), y el botón que lo deja así. */
const MARCHAS = { stop: { transporte: 0, boton: 'stop' }, forward: { transporte: 1, boton: 'runForward' }, reverse: { transporte: 2, boton: 'runReverse' } };
const GRABA = ['gesto', 'notas'];

/** Una tecla: 'tecla/upper/60' → { lado, nota }; 'tecla/upper' vale para todas las de ese teclado. */
export function teclaDe({ pulsa }) {
  const [clase, lado, nota] = pulsa?.split('/') ?? [];
  return clase === 'tecla' ? { lado, nota: nota ? Number(nota) : null } : null;
}

/** Las metas de los tutoriales, sobre este Synthi. */
export class Metas {
  /**
   * @param {object} app
   * @param {{ esta: (que: string) => boolean, ir: (que: string) => void, hacer: (clave: string) => void }} [vista] la
   *   vista de ahora, y cómo se hace lo que no es del Synthi (vaAparte)
   */
  constructor(app, vista = { esta: () => false, ir: () => {}, hacer: () => {} }) {
    this._app = app;
    this._mandos = mandosDe(app);
    this._vista = vista;
    /** Lo que se ha pulsado aquí desde el principio: { clave, valor, juntas, bajadas, desde, hasta }; `hasta`, en blanco si sigue bajado. */
    this._toques = [];
    this._bajadas = new Set();
    this._dejar = pulsados.alGesto((clave, accion, valor, quien) => {
      if (quien === SESION) return;
      if (accion === 'soltar') {
        this._bajadas.delete(clave);
        this._levantar(clave);
        return;
      }
      // Vuelta a pulsar sin soltarla: es otra vez
      this._levantar(clave);
      if (accion === 'pulsar') this._bajadas.add(clave);
      const mismas = clave.slice(0, clave.lastIndexOf('/'));
      // Un botón se aprieta y ya está: no se queda bajado
      const juntas = Math.max(1, [...this._bajadas].filter(k => k.startsWith(`${mismas}/`)).length);
      this._toques.push({ clave, valor, juntas, bajadas: [...this._bajadas], desde: performance.now() });
    });
  }

  /** Se ha soltado: hasta cuándo ha estado bajada. */
  _levantar(clave) {
    const suyo = this._toques.findLast(t => t.clave === clave);
    if (suyo) suyo.hasta ??= performance.now();
  }

  /** Se ha dado una orden al programa, o se ha señalado un aparato: cuenta como algo pulsado. */
  apuntar(clave) {
    this._toques.push({ clave, valor: true, juntas: 1, bajadas: [], desde: performance.now() });
  }

  /** Deja de oír lo que se pulsa. */
  quitar() {
    this._dejar();
  }

  /** La meta tal como toca aquí y ahora (la respuesta de los faders). */
  _afinar(meta) {
    return meta.log && !isFaderLinearResponseEnabled() ? { ...meta, ...meta.log } : meta;
  }

  /** @returns {import('../sala/mandos.js').Mando|undefined} */
  mando(meta) {
    return this._mandos.get(meta.mando ?? meta.mover);
  }

  matriz(nombre) {
    return MATRICES[nombre](this._app);
  }

  /** De qué trata: dos metas sobre lo mismo dan la misma clave. */
  clave(meta) {
    if (pinDe(meta)) {
      const p = celdaDe(pinDe(meta));
      return `pin/${p?.matriz}/${p?.r}:${p?.c}`;
    }
    if (meta.marca) return `marca/${meta.marca}`;
    if (esGrabar(meta)) return `graba/${meta.pista ?? 'A'}/${meta.desde ?? 1}`;
    if ('paso' in meta) return 'paso';
    if (meta.marcha) return 'marcha';
    return dejaAlgo(meta) ? meta.mando ?? meta.mover : `${meta.mira ? 'mira' : meta.pulsa ? 'pulsa' : 'vista'}/${meta.mira ?? meta.pulsa ?? meta.vista}`;
  }

  /** ¿Hay en este Synthi lo que pide? */
  existe(meta) {
    if (meta.mira) return !!moduloDe(meta.mira);
    if (meta.vista) return ['teclados', 'entero'].includes(meta.vista) || !!moduloDe(meta.vista);
    if (meta.pulsa) return this._hayQuePulsar(meta.pulsa);
    if (meta.marcha) return Object.hasOwn(MARCHAS, meta.marcha);
    if ('paso' in meta) return Number.isInteger(meta.paso) && meta.paso >= 0;
    if (meta.marca) return [1, 2, 3, 4].includes(meta.marca) && meta.en > 0;
    if (esGrabar(meta)) return !!meta.escribe?.length || (GRABA.includes(meta.graba) && PISTAS.includes(meta.pista ?? 'A') && (!meta.con || !!this._mandos.get(meta.con)));
    if (!pinDe(meta)) return !!this.mando(meta);
    return !!celdaDe(pinDe(meta)) && !!this.matriz(pinDe(meta)[0]) && (!meta.color || Object.hasOwn(PIN_RESISTANCES, meta.color));
  }

  _hayQuePulsar(pulsa) {
    if (ordenDe(pulsa)) return Object.hasOwn(ORDENES, ordenDe(pulsa));
    if (flujoDe({ pulsa })) return !!moduloDe(flujoDe({ pulsa }));
    return /^(tecla\/(upper|lower)(\/(3[6-9]|[4-8]\d|9[0-6]))?|gate\/[1-3]|boton\/[a-zA-Z]+)$/.test(pulsa);
  }

  /** Cómo está ahora, para saber luego si se ha hecho en el paso: el valor de un mando, o cuánto se ha pulsado. */
  leer(meta) {
    if (meta.pulsa) return this._toques.length;
    return pinDe(meta) || !dejaAlgo(meta) || seHaceTocando(meta) ? null : this.mando(meta).leer();
  }

  /** @param {*} [base] en las de mover y de pulsar, lo que daba `leer` cuando empezó el paso */
  hecho(meta, base) {
    const m = this._afinar(meta);
    if (m.mira) return true;
    if (m.vista) return this._vista.esta(m.vista);
    if (m.pulsa) return this._pulsado(m, base ?? 0);
    if (m.marcha) return this._sec.marcha.transporte === MARCHAS[m.marcha].transporte;
    if ('paso' in m) return !this._sec.marcha.transporte && this._sec.marcha.paso === m.paso;
    if (m.marca) return marcaDe(this._sec, m.marca) === m.en;
    if (m.escribe) return !porEscribir(this._sec, m, this._pitch);
    if (m.graba) return estaGrabado(this._sec, m);
    if (pinDe(m)) {
      const color = this._color(m);
      return m.pin ? !!color && (!m.color || color === m.color) : !color;
    }
    const v = this.mando(m).leer();
    if (m.mover) return Math.abs(v - base) >= (m.cuanto ?? CUANTO) - HOLGURA;
    if (m.entre) return v >= m.entre[0] - HOLGURA && v <= m.entre[1] + HOLGURA;
    return 'es' in m ? v === m.es : Math.abs(v - m.poner) <= HOLGURA;
  }

  /** El color del pin de una meta, o null si no está puesto. */
  _color(meta) {
    const { matriz, r, c } = celdaDe(pinDe(meta));
    return this.matriz(matriz).pinesPuestos().find(([x, y]) => x === r && y === c)?.[2] ?? null;
  }

  /** Cómo está ahora lo de una meta, para volver a dejarlo igual. @returns {() => void} */
  recordar(meta) {
    if (pinDe(meta)) {
      const { matriz, r, c } = celdaDe(pinDe(meta));
      const color = this._color(meta);
      return () => this.matriz(matriz).ponerPin(r, c, color);
    }
    const [mando, valor] = [this.mando(meta), this.leer(meta)];
    return () => alMomento(() => mando.poner(valor));
  }

  _pulsado({ pulsa, veces = 1, fuerza: [min, max] = [0, Infinity], juntas = 1, con, dura = 0 }, desde) {
    const otro = con && `tecla/${teclaDe({ pulsa: con }).lado}/`;
    const mantenida = (t) => (t.hasta ?? performance.now()) - t.desde >= dura * 1000 - HOLGURA;
    const suyos = this._toques.slice(desde).filter(t => mantenida(t)).filter(({ clave, valor, juntas: n, bajadas }) =>
      (clave === pulsa || clave.startsWith(`${pulsa}/`)) && n >= juntas && (!otro || bajadas.some(k => k.startsWith(otro))) && (valor === true || (valor >= min && valor <= max)));
    // «Toca varias teclas» son teclas distintas; «pulsa tres veces», la misma
    const cuantas = teclaDe({ pulsa })?.nota === null ? new Set(suyos.map(t => t.clave)).size : suyos.length;
    return cuantas >= veces;
  }

  get _sec() { return this._app._sequencerModule; }

  get _pitch() { return this._mandos.get('teclado/upper/pitchSpread').leer(); }

  /**
   * Lo que hay que tocar ahora mismo para una meta, como otra meta más simple. Es ella misma, salvo en las del
   * secuenciador: para parar, su botón; para grabar, lo que se graba, si está en marcha; para escribir, la tecla o Step;
   * para llegar a un paso o marcarlo, el botón que acerca.
   */
  ahora(meta) {
    if (meta.marcha) return { pulsa: `boton/${MARCHAS[meta.marcha].boton}` };
    if ('paso' in meta) return this._hacia(meta.paso);
    if (meta.marca) return this._sec.marcha.paso === meta.en - 1 ? { pulsa: 'boton/stepForward' } : this._hacia(meta.en - 1);
    if (meta.escribe) {
      const { nota } = porEscribir(this._sec, meta, this._pitch) ?? { nota: meta.escribe.at(-1) };
      return Number(this._mandos.get('teclado/upper/retenida').leer().split('/')[0]) === nota ? { pulsa: 'boton/stepForward' } : { pulsa: `tecla/upper/${nota}` };
    }
    if (!meta.graba) return meta;
    if (!this._sec.marcha.transporte) return { pulsa: 'boton/runForward' };
    if (meta.con) return { mover: meta.con };
    return meta.toca ? { pulsa: 'tecla/upper', toca: meta.toca, veces: meta.toca.length } : { mira: 'secuenciador/visor' };
  }

  /** El botón que lleva el contador hacia un paso. */
  _hacia(paso) {
    const { transporte, paso: va } = this._sec.marcha;
    if (transporte) return { pulsa: 'boton/stop' };
    if (va - paso > LEJOS) return { pulsa: 'boton/resetSequence' };
    return { pulsa: va > paso ? 'boton/stepReverse' : 'boton/stepForward' };
  }

  /** Buscando dónde marcar una llave, ¿ha quedado marcado un paso de antes? */
  marcaDeMas(meta) {
    const puesta = meta.marca ? marcaDe(this._sec, meta.marca) : -1;
    return puesta >= 0 && puesta < meta.en;
  }

  /** ¿Está parado el secuenciador? */
  get parado() { return !this._sec?.marcha.transporte; }

  /** Escribiendo nota a nota, ¿se ha pasado de largo con otra? El contador no deja volver a escribirla sin más. */
  otraNota(meta) {
    const falta = meta.escribe && porEscribir(this._sec, meta, this._pitch);
    return !!falta && this._sec.marcha.paso >= falta.paso;
  }

  /** Se ha acabado la memoria hacia delante: el visor pone «ofof» y ya no cuenta ni graba. */
  get sinMemoria() {
    const { desborde, paso } = this._sec?.marcha ?? {};
    return !!desborde && paso > 0;
  }

  /** El valor en que «Hazlo por mí» deja el mando (nada, si no lo es). */
  destino(meta) {
    const m = this._afinar(meta);
    if (pinDe(m) || !dejaAlgo(m) || seHaceTocando(m)) return undefined;
    if (!m.mover) return m.poner ?? m.es;
    const lejos = (v) => Math.abs(v - this.leer(m));
    return lejos(m.a) >= lejos(m.de) ? m.a : m.de;
  }

  /**
   * Lo que «Hazlo por mí» pulsa, por orden.
   * @returns {{clave:string, valor:number|true, ligada:boolean, sigue?:boolean, dura?:number}[]} `ligada`: baja antes de que
   *   suba la anterior; `sigue`: se queda bajada hasta el final; `dura`: los segundos que hay que tenerla
   */
  toques(meta) {
    const { pulsa, veces = 1, juntas = 1, fuerza, dura } = meta;
    const tecla = teclaDe(meta);
    if (!tecla) return Array.from({ length: veces }, () => ({ clave: pulsa, valor: true, ligada: false, dura }));
    const valor = fuerza ? Math.round((fuerza[0] + fuerza[1]) / 2) : FUERZA;
    const notas = meta.toca ?? (tecla.nota ? Array(veces).fill(tecla.nota) : ACORDE.slice(0, Math.max(veces, juntas)));
    return [
      ...(meta.con ? [{ clave: meta.con, valor, ligada: false, sigue: true }] : []),
      ...notas.map((nota, i) => ({ clave: `tecla/${tecla.lado}/${nota}`, valor, ligada: juntas > 1 && i > 0, dura }))
    ];
  }

  /** Baja una tecla, un pulsador o un botón, como si lo hiciera una mano de aquí. */
  bajar(toque) { viniendoDe(TUTORIAL, () => this._bajar(toque)); }

  _bajar({ clave, valor }) {
    if (clave.startsWith('tecla/')) pulsarTecla(clave, valor, MANO);
    else if (clave.startsWith('boton/')) pulsados.toque(clave);
    else if (vaAparte({ pulsa: clave })) this._vista.hacer(clave);
    else pulsados.pulsar(clave, valor);
  }

  subir(toque) { viniendoDe(TUTORIAL, () => this._subir(toque)); }

  _subir({ clave }) {
    if (clave.startsWith('tecla/')) soltarTecla(clave, MANO);
    else if (clave.startsWith('gate/')) pulsados.soltar(clave);
  }

  /** Deja hecho el paso, de golpe. */
  hacer(meta) { viniendoDe(TUTORIAL, () => this._hacer(meta)); }

  _hacer(meta) {
    if (meta.mira) return;
    if (meta.vista) {
      this._vista.ir(meta.vista);
      return;
    }
    if (meta.pulsa) {
      const toques = this.toques(meta);
      const antes = this._toques.length;
      toques.forEach((t, i) => {
        this.bajar(t);
        if (!toques[i + 1]?.ligada) for (const u of toques.slice(0, i + 1)) if (!u.sigue) this.subir(u);
      });
      for (const u of toques) if (u.sigue) this.subir(u);
      // De golpe no hay quien espere
      if (meta.dura) for (const t of this._toques.slice(antes)) t.hasta = t.desde + meta.dura * 1000;
      return;
    }
    if (meta.marcha) {
      this.bajar({ clave: this.ahora(meta).pulsa });
      return;
    }
    if ('paso' in meta) {
      this._sec.ponerMarcha({ paso: meta.paso, transporte: 0, desborde: false, salida: 0, vista: 0 });
      return;
    }
    if (meta.marca) {
      marcar(this._sec, meta);
      return;
    }
    if (esGrabar(meta)) {
      grabar(this._sec, meta, this._pitch);
      return;
    }
    if (pinDe(meta)) {
      const { matriz, r, c } = celdaDe(pinDe(meta));
      if (meta.pin) this.matriz(matriz).ponerPin(r, c, meta.color);
      else this.matriz(matriz).ponerPin(r, c, null);
      return;
    }
    alMomento(() => this.mando(meta).poner(this.destino(meta)));
  }

  /**
   * Un pin puesto donde no era, mientras no esté el bueno.
   * @param {number[][]} antes los que ya había, y los demás que pide el paso
   * @returns {{fila:number, columna:number}|null}
   */
  pinPerdido(meta, antes = []) {
    if (!meta.pin || this.hecho(meta)) return null;
    const { matriz } = celdaDe(meta.pin);
    const estaban = new Set(antes.map(([r, c]) => `${r}:${c}`));
    const otro = this.matriz(matriz).pinesPuestos().filter(([r, c]) => !estaban.has(`${r}:${c}`)).at(-1);
    return otro ? numerosDe(matriz, otro[0], otro[1]) : null;
  }

  /** Los pines que hay al empezar un paso de poner un pin. */
  pines(meta) {
    return meta.pin ? this.matriz(meta.pin[0]).pinesPuestos() : [];
  }
}
