/**
 * El almacenamiento del navegador, cuando no deja usarlo o no le cabe más.
 *
 * - Prohibido (cookies bloqueadas, por ejemplo): solo nombrar `localStorage` ya da error, y son
 *   muchos los que lo leen al arrancar. Se pone otro en su lugar, que vive lo que viva la página.
 * - Lleno: un ajuste que no cabe se aparta, y hasta que se cierre vale como si se hubiera guardado.
 *
 * En los dos casos se avisa con `synth:sinGuardar`, para que se pueda decir. Lo que no son ajustes
 * (la sesión, la copia de un tutorial) sigue fallando al no caber: quien lo guarda tiene que saberlo.
 *
 * app.js lo importa lo primero, antes que nadie que lea el almacenamiento.
 *
 * @module utils/almacen
 */

/** Un almacén como el del navegador, con lo que en ese no ha cabido por delante. */
class AlmacenConMemoria {
  #real;
  #aparte = new Map();

  constructor(real = null) { this.#real = real; }

  get soloEnMemoria() { return !this.#real; }

  getItem(clave) { return this.#aparte.get(String(clave)) ?? this.#real?.getItem(clave) ?? null; }

  setItem(clave, valor) {
    if (this.#real) {
      this.#real.setItem(clave, valor);
      this.#aparte.delete(String(clave));
    } else this.apartar(clave, valor);
  }

  removeItem(clave) {
    this.#aparte.delete(String(clave));
    this.#real?.removeItem(clave);
  }

  clear() {
    this.#aparte.clear();
    this.#real?.clear();
  }

  apartar(clave, valor) { this.#aparte.set(String(clave), String(valor)); }

  #claves() {
    const reales = Array.from({ length: this.#real?.length ?? 0 }, (_, i) => this.#real.key(i));
    return [...new Set([...reales, ...this.#aparte.keys()])];
  }

  get length() { return this.#claves().length; }

  key(i) { return this.#claves()[i] ?? null; }
}

function poner(almacen) {
  Object.defineProperty(globalThis, 'localStorage', { value: almacen, configurable: true, writable: true });
  return almacen;
}

/** Deja un almacenamiento que se puede usar, aunque no guarde nada. */
export function prepararAlmacen() {
  try {
    if (globalThis.localStorage) return;
  } catch { /* prohibido */ }
  // Fuera de un navegador no hace falta ninguno
  if (typeof document !== 'undefined') poner(new AlmacenConMemoria());
}

/**
 * Guarda un ajuste. Si no se puede, vale hasta que se cierre la aplicación, y se avisa.
 * @returns {boolean} si ha quedado guardado
 */
export function guardarAjuste(clave, valor) {
  const almacen = globalThis.localStorage;
  if (!almacen) return false;
  try {
    almacen.setItem(clave, String(valor));
    if (!almacen.soloEnMemoria) return true;
  } catch {
    (almacen instanceof AlmacenConMemoria ? almacen : poner(new AlmacenConMemoria(almacen))).apartar(clave, valor);
  }
  globalThis.document?.dispatchEvent?.(new CustomEvent('synth:sinGuardar', { detail: { clave } }));
  return false;
}

/** Un sí o no guardado. Lo que no sea ni una cosa ni otra vale lo de serie. */
export function leerSiNo(clave, deSerie) {
  const v = globalThis.localStorage?.getItem(clave);
  return v === 'true' ? true : v === 'false' ? false : deSerie;
}

prepararAlmacen();
