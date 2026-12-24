/**
 * OSC de los módulos que son sólo unos cuantos mandos: los ocho filtros, el
 * banco de octavas y los interruptores de los voltímetros.
 *
 * Lo que llega se le pone al mando, y es él quien mueve el módulo: como si se
 * girara con la mano.
 *
 * Direcciones (OSC.md, apartados 12, 13 y 24):
 *   /filter/{1-8}/{frequency|response|level}   1-4 paso bajo, 5-8 paso alto
 *   /filterBank/{63…8000}
 *   /voltmeter/{1-8}/mode                      0 señal, 1 tensión de control
 *
 * @module osc/oscMandosSync
 */

import { oscBridge } from './oscBridge.js';
import { escucharMando } from './oscEntrada.js';
import { MODULE_PARAMETERS } from './oscAddressMap.js';

export class MandosOSCSync {
  /**
   * @param {string} modulo - Clave en MODULE_PARAMETERS
   * @param {(app: Object, parametro: string, indice: number) => ({ setValue: (v: number) => void }|null|undefined)} mandoDe
   *   Quién recibe el valor; el índice empieza en 0
   */
  constructor(modulo, mandoDe) {
    this._modulo = modulo;
    this._mandoDe = mandoDe;
    this._app = null;
    this._bajas = [];
    this._ignoreOSCUpdates = false;
    /** @type {Map<string, number>} Lo último que saben los demás, por dirección */
    this._lastSentValues = new Map();
  }

  /** @returns {string} Dirección sin prefijo */
  direccion(parametro, indice = 0) {
    const { indexed } = MODULE_PARAMETERS[this._modulo];
    return indexed ? `${this._modulo}/${indice + 1}/${parametro}` : `${this._modulo}/${parametro}`;
  }

  init(app) {
    this.destroy();
    this._app = app;
    const { count = 1, parameters } = MODULE_PARAMETERS[this._modulo];
    for (let indice = 0; indice < count; indice++) {
      for (const [parametro, recorrido] of Object.entries(parameters)) {
        this._bajas.push(escucharMando(this, this.direccion(parametro, indice),
          (valor) => this._recibir(parametro, indice, valor), recorrido));
      }
    }
  }

  /** Cuenta fuera lo que se mueve aquí. Lo que acaba de llegar no se devuelve. */
  sendChange(parametro, valor, indice = 0) {
    if (this._ignoreOSCUpdates || !oscBridge.connected) return;
    const { type } = MODULE_PARAMETERS[this._modulo].parameters[parametro];
    const enviar = type === 'int' ? Math.round(valor) : valor;
    const direccion = this.direccion(parametro, indice);
    const ultimo = this._lastSentValues.get(direccion);
    if (ultimo !== undefined && Math.abs(ultimo - enviar) < 0.0001) return;
    this._lastSentValues.set(direccion, enviar);
    oscBridge.send(direccion, enviar);
  }

  _recibir(parametro, indice, valor) {
    const { type } = MODULE_PARAMETERS[this._modulo].parameters[parametro];
    this._ignoreOSCUpdates = true;
    try {
      this._mandoDe(this._app, parametro, indice)?.setValue(type === 'int' ? Math.round(valor) : valor);
    } finally {
      this._ignoreOSCUpdates = false;
    }
  }

  destroy() {
    this._bajas.forEach(baja => baja());
    this._bajas = [];
    this._app = null;
  }
}

/** Los módulos del panel 1 en el orden de la matriz: 1-4 paso bajo, 5-8 paso alto. */
export const FILTROS = ['flp1', 'flp2', 'flp3', 'flp4', 'fhp1', 'fhp2', 'fhp3', 'fhp4'];

/** Las bandas del banco, en el orden de sus mandos. */
export const BANDAS = ['63', '125', '250', '500', '1000', '2000', '4000', '8000'];

export const filterOSCSync = new MandosOSCSync('filter',
  (app, parametro, i) => app._panel1FilterUIs?.[`${FILTROS[i]}-module`]?.knobs[parametro]);

export const filterBankOSCSync = new MandosOSCSync('filterBank',
  (app, banda) => app._octaveFilterBankUI?.knobs[BANDAS.indexOf(banda)]);

export const voltmeterOSCSync = new MandosOSCSync('voltmeter', (app, _, i) => {
  const voltimetro = app._panel4Data?.voltmeters?.[`voltmeter${i + 1}`];
  return voltimetro && { setValue: (v) => voltimetro.deserialize({ mode: v ? 'control' : 'signal' }) };
});
