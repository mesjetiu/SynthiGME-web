/**
 * El documento compartido de una sala: un mapa de claves (un mando, un
 * conmutador, un pin) a valores, cada una con su versión.
 *
 * La versión es un contador lógico más el identificador de quien escribió,
 * que solo desempata. Gana la mayor, así que da igual en qué orden lleguen los
 * cambios, o que lleguen dos veces: todos acaban en lo mismo. No se usa la
 * hora del reloj, que cada aparato tiene la suya.
 *
 * Un pin quitado es una clave con valor null: la marca viaja y compite como
 * cualquier otro cambio. El documento no sabe qué significa cada clave; una que
 * no entienda (un aparato con una versión más nueva) la guarda y la pasa igual.
 *
 * @module sala/documento
 * @see /SALA-DISTRIBUIDA.md
 */

/** Tope del contador: muy por encima de lo que se puede tocar, y lejos de perder enteros. */
const MAX_RELOJ = 2 ** 50;
const MAX_CLAVE = 64;
const MAX_ID = 64;
/** Un trozo de la memoria del secuenciador son 152 letras (core/memoriaSecuenciador.js). */
const MAX_TEXTO = 160;
const MAX_CLAVES = 20000;
/** Las de los pines nacen al ponerlos, y son las que son: el tope no va con ellas. */
const PIN = /^(audio|control)\/\d{1,2}\/\d{1,2}$/;
/** Lo que puede adelantarse una versión a la mayor que se conoce: tocando no se llega ni de lejos. */
const SALTO = 2 ** 32;

/** @returns {number} > 0 si la versión (n1, id1) gana a (n2, id2) */
export function compararVersion(n1, id1, n2, id2) {
  if (n1 !== n2) return n1 - n2;
  return id1 === id2 ? 0 : (id1 > id2 ? 1 : -1);
}

const valorValido = (v) => v === null || typeof v === 'boolean'
  || (typeof v === 'number' && Number.isFinite(v))
  || (typeof v === 'string' && v.length <= MAX_TEXTO);

const claveValida = (k) => typeof k === 'string' && k.length > 0 && k.length <= MAX_CLAVE;

const versionValida = (n, id) => Number.isSafeInteger(n) && n >= 0 && n <= MAX_RELOJ
  && typeof id === 'string' && id.length > 0 && id.length <= MAX_ID;

/** ¿Es una entrada [clave, valor, n, id] bien formada? Lo que llega de fuera no se da por bueno. */
export function entradaValida(e) {
  return Array.isArray(e) && claveValida(e[0])
    && valorValido(e[1]) && versionValida(e[2], e[3]);
}

/** Dispersión de 32 bits (FNV-1a) de un texto. */
function dispersar(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193);
  // Mezcla final: sin ella, sumar las de claves parecidas choca con facilidad
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

export class Documento {
  /** @param {string} id - identificador de este aparato en la sala */
  constructor(id) {
    this.id = id;
    this.reloj = 0;
    /** @type {Map<string, {v: *, n: number, id: string}>} */
    this._claves = new Map();
    this._huella = 0;
  }

  get tamano() { return this._claves.size; }
  claves() { return this._claves.keys(); }
  tiene(clave) { return this._claves.has(clave); }
  valor(clave) { return this._claves.get(clave)?.v; }

  _poner(clave, v, n, id) {
    const previa = this._claves.get(clave);
    // La huella es una suma: no depende del orden, y se actualiza sin recorrer nada
    if (previa) this._huella -= dispersar(`${clave}|${previa.n}|${previa.id}`);
    this._huella = (this._huella + dispersar(`${clave}|${n}|${id}`)) >>> 0;
    this._claves.set(clave, { v, n, id });
    if (n > this.reloj) this.reloj = n;
  }

  /**
   * Un cambio hecho en este aparato.
   * @returns {Array} la entrada que hay que enviar
   */
  escribir(clave, valor) {
    this._poner(clave, valor, this.reloj + 1, this.id);
    return this.entrada(clave);
  }

  /**
   * Integra entradas llegadas de otro aparato.
   * @param {Array} entradas - [[clave, valor, n, id], …]
   * @returns {string[]} claves que han cambiado aquí
   */
  integrar(entradas) {
    const cambiadas = [];
    if (!Array.isArray(entradas)) return cambiadas;
    for (const e of entradas) {
      if (!entradaValida(e)) continue;
      const [clave, v, n, id] = e;
      // Con una versión en el tope nadie podría escribir después. No se acepta, pero se avanza hacia ella: si otro
      // sí la ha dado por buena y ha seguido tocando, lo suyo entrará a la próxima
      if (n > this.reloj + SALTO) { this.reloj += SALTO; continue; }
      const mia = this._claves.get(clave);
      if (mia ? compararVersion(n, id, mia.n, mia.id) <= 0 : this._claves.size >= MAX_CLAVES && !PIN.test(clave)) continue;
      this._poner(clave, v, n, id);
      cambiadas.push(clave);
    }
    return cambiadas;
  }

  entrada(clave) {
    const e = this._claves.get(clave);
    return e ? [clave, e.v, e.n, e.id] : null;
  }

  /** Todas las entradas, marcas de borrado incluidas. */
  entradas() {
    return [...this._claves.keys()].map(k => this.entrada(k));
  }

  /** Resumen del documento: dos iguales tienen las mismas claves con las mismas versiones. */
  resumen() {
    return `${this._claves.size}.${this._huella.toString(36)}`;
  }

  /** [[clave, n, id], …]: lo que tengo, sin los valores. */
  versiones() {
    return [...this._claves].map(([k, e]) => [k, e.n, e.id]);
  }

  /**
   * Compara con las versiones de otro.
   * @returns {{ dar: Array, pedir: string[] }} entradas mías que le faltan o
   *   tiene viejas, y claves que él tiene más nuevas
   */
  comparar(versiones) {
    const suyas = new Map();
    const pedir = [];
    for (const t of Array.isArray(versiones) ? versiones : []) {
      if (!Array.isArray(t) || !claveValida(t[0]) || !versionValida(t[1], t[2])) continue;
      suyas.set(t[0], t);
      const mia = this._claves.get(t[0]);
      if (!mia || compararVersion(t[1], t[2], mia.n, mia.id) > 0) pedir.push(t[0]);
    }
    const dar = [];
    for (const [k, e] of this._claves) {
      const s = suyas.get(k);
      if (!s || compararVersion(e.n, e.id, s[1], s[2]) > 0) dar.push(this.entrada(k));
    }
    return { dar, pedir };
  }
}
