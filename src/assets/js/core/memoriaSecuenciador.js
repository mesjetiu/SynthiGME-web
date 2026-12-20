/**
 * La memoria del secuenciador en el hilo principal: 1024 pasos de 8 bytes, los
 * mismos que lleva el worklet (tensiones A-F, los cuatro bits de las llaves y un
 * byte sin usar). Aquí se lee, se escribe y se pasa a texto de dos maneras:
 *
 * - Entera y comprimida, para los patches: pista a pista (todas las A, todas las
 *   B…), porque lo que se repite se repite a lo largo de una pista; repeticiones
 *   contadas (PackBits) y base64. Vacía es un texto vacío; llena de azar, 9,6 KB.
 * - Por bloques de 16 pasos, para la sala: 64 textos cortos, que se comparten
 *   como cualquier otro valor. Vacío, texto vacío; si no, 152 caracteres.
 *
 * @module core/memoriaSecuenciador
 */

export const PASOS = 1024;
export const BYTES_POR_PASO = 8;
/** El octavo byte no se usa: ni se guarda ni viaja. */
const PISTAS = 7;
const PISTA_LLAVES = 6;
export const PASOS_POR_BLOQUE = 16;
export const BLOQUES = PASOS / PASOS_POR_BLOQUE;
const TEXTO_BLOQUE = Math.ceil(PASOS_POR_BLOQUE * PISTAS / 3) * 4;

const aBase64 = (bytes) => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));

/** @returns {Uint8Array|null} null si no es base64 */
function deBase64(texto) {
  try { return Uint8Array.from(atob(texto), c => c.charCodeAt(0)); } catch { return null; }
}

/**
 * Repeticiones contadas. Un byte de cabeza n: de 0 a 127, siguen n+1 bytes tal
 * cual; de 129 a 255, el siguiente se repite 257-n veces.
 */
function comprimir(bytes) {
  const sale = [];
  for (let i = 0; i < bytes.length;) {
    let n = 1;
    while (n < 128 && bytes[i + n] === bytes[i]) n++;
    if (n > 2) {
      sale.push(257 - n, bytes[i]);
      i += n;
      continue;
    }
    const ini = i;
    while (i < bytes.length && i - ini < 128 && !(bytes[i] === bytes[i + 1] && bytes[i] === bytes[i + 2])) i++;
    sale.push(i - ini - 1, ...bytes.subarray(ini, i));
  }
  return sale;
}

/** @returns {Uint8Array|null} null si no salen justo los bytes que tienen que salir */
function descomprimir(bytes, largo) {
  const sale = new Uint8Array(largo);
  let n = 0;
  for (let i = 0; i < bytes.length;) {
    const cabeza = bytes[i++];
    const cuantos = cabeza < 128 ? cabeza + 1 : 257 - cabeza;
    if (cabeza === 128 || n + cuantos > largo || i + (cabeza < 128 ? cuantos : 1) > bytes.length) return null;
    if (cabeza < 128) { sale.set(bytes.subarray(i, i + cuantos), n); i += cuantos; }
    else sale.fill(bytes[i++], n, n + cuantos);
    n += cuantos;
  }
  return n === largo ? sale : null;
}

/** ¿Es el texto de un bloque? Lo que llega de fuera no se da por bueno. */
export function bloqueValido(texto) {
  return texto === '' || (typeof texto === 'string' && texto.length === TEXTO_BLOQUE
    && deBase64(texto)?.length === PASOS_POR_BLOQUE * PISTAS);
}

export class MemoriaSecuenciador {
  constructor() {
    this.datos = new Uint8Array(PASOS * BYTES_POR_PASO);
    /** Texto de cada bloque; null si hay que volver a hacerlo */
    this._bloques = new Array(BLOQUES).fill('');
  }

  /**
   * @param {number} paso - el primero
   * @param {Uint8Array|number[]} bytes - pasos enteros
   */
  poner(paso, bytes) {
    this.datos.set(bytes, paso * BYTES_POR_PASO);
    const ultimo = paso + bytes.length / BYTES_POR_PASO - 1;
    for (let b = Math.floor(paso / PASOS_POR_BLOQUE); b * PASOS_POR_BLOQUE <= ultimo; b++) this._bloques[b] = null;
  }

  /** La memoria entera, comprimida. */
  texto() {
    if (this._bloquesVacios()) return '';
    const pistas = new Uint8Array(PASOS * PISTAS);
    for (let k = 0; k < PISTAS; k++) {
      for (let p = 0; p < PASOS; p++) pistas[k * PASOS + p] = this.datos[p * BYTES_POR_PASO + k];
    }
    return aBase64(comprimir(pistas));
  }

  _bloquesVacios() {
    for (let i = 0; i < BLOQUES; i++) if (this.bloque(i) !== '') return false;
    return true;
  }

  /** Un bloque de 16 pasos. Se lee treinta veces por segundo: solo se rehace si ha cambiado. */
  bloque(i) {
    return this._bloques[i] ??= this._hacerBloque(i);
  }

  _hacerBloque(i) {
    const bytes = new Uint8Array(PASOS_POR_BLOQUE * PISTAS);
    let algo = 0;
    for (let p = 0; p < PASOS_POR_BLOQUE; p++) {
      for (let k = 0; k < PISTAS; k++) algo |= bytes[p * PISTAS + k] = this.datos[(i * PASOS_POR_BLOQUE + p) * BYTES_POR_PASO + k];
    }
    return algo ? aBase64(bytes) : '';
  }
}

/** Los pasos que dice el texto de un bloque, ya con sus 8 bytes. @returns {Uint8Array|null} */
export function leerBloque(texto) {
  if (!bloqueValido(texto)) return null;
  return aPasos(texto === '' ? null : deBase64(texto), PASOS_POR_BLOQUE, (p, k) => p * PISTAS + k);
}

/** La memoria que dice el texto de un patch. @returns {Uint8Array|null} null si no se entiende */
export function leerMemoria(texto) {
  if (typeof texto !== 'string') return null;
  if (texto === '') return new Uint8Array(PASOS * BYTES_POR_PASO);
  const comprimida = deBase64(texto);
  const pistas = comprimida && descomprimir(comprimida, PASOS * PISTAS);
  return pistas && aPasos(pistas, PASOS, (p, k) => k * PASOS + p);
}

function aPasos(bytes, pasos, sitio) {
  const datos = new Uint8Array(pasos * BYTES_POR_PASO);
  if (!bytes) return datos;
  for (let p = 0; p < pasos; p++) {
    for (let k = 0; k < PISTAS; k++) datos[p * BYTES_POR_PASO + k] = bytes[sitio(p, k)] & (k === PISTA_LLAVES ? 0x0F : 0xFF);
  }
  return datos;
}
