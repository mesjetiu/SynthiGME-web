/**
 * A dónde va cada enchufe de la regleta, y cómo se cambia. Lo usan las clavijas (ui/regletaClavijas.js) y la caja de
 * conexiones (ui/cajaDeConexiones.js); no sabe nada de cómo se ven.
 *
 * No es otra conexión que la de Ajustes › Audio, sino la misma: cambia sus tablas (ui/audioSettingsModal.js), que la
 * guardan y la aplican. Un «sitio» es un canal de la tarjeta. En el multicanal, en cambio, cada enchufe tiene una toma en
 * el sistema y lo que se une es la toma con los aparatos y programas que haya abiertos (`sistema`, de electron/patchbay.cjs).
 * Si el sistema no los puede decir, quedan las tomas, como en la tabla.
 */

import { t } from '../i18n/index.js';
import { cruceDe, tablaDe } from './enchufes.js';

/** Los nombres de los canales de dos altavoces, para las etiquetas y la caja. */
const DE_DOS = ['izq', 'der'];

/**
 * @typedef {Object} Sitio
 * @property {string} id
 * @property {string} nombre entero, para la caja
 * @property {string} cinta corto, para la etiqueta
 * @typedef {{id: string, nombre: string, clase: 'tarjeta'|'programa', sitios: Sitio[]}} Grupo
 */

export class Conexiones {
  /**
   * @param {Object} o
   * @param {import('../ui/audioSettingsModal.js').AudioSettingsModal} o.modal
   * @param {Object} [o.sistema] los programas y aparatos (regleta/sistema.js), o nada
   */
  constructor({ modal, sistema = null }) {
    this.modal = modal;
    this.sistema = sistema;
  }

  get multi() { return this.modal.outputMode === 'multichannel'; }

  /**
   * ¿Se une su toma con lo que hay abierto en el sistema? Si en la tabla se le ha dado la toma de otro, lo que hay que
   * enseñar es eso.
   */
  porElSistema(enchufe) {
    if (!this.multi || !this.sistema?.vivo) return false;
    const nombre = tablaDe(enchufe, true);
    return this._canales(enchufe).every((_, c) => {
      const cruce = cruceDe(enchufe, c);
      return this._cruzado(nombre, cruce) === this.modal.esDeSerie(nombre, ...cruce);
    });
  }

  _cruzado(nombre, [f, c]) { return this.modal[nombre]?.[f]?.[c] === true; }

  /** A dónde se puede llevar este enchufe. @returns {Grupo[]} */
  grupos(enchufe) {
    if (this.porElSistema(enchufe)) return this.sistema.grupos(enchufe);
    const { modal } = this;
    const nombre = modal.nombreDeLaTarjeta(enchufe.sale);
    const canales = this._canales(enchufe);
    return [{ id: 'tarjeta', clase: 'tarjeta', nombre, sitios: canales.map((etiqueta, c) => this._canal(enchufe, c, canales.length, etiqueta)) }];
  }

  _canales({ sale }) {
    const { modal } = this;
    if (sale) return modal.channelLabels.slice(0, modal.physicalChannels);
    return this.multi ? modal.inputMultichannelLabels : modal.inputChannelLabels.slice(0, modal.physicalInputChannels);
  }

  _canal({ sale }, c, cuantos, etiqueta) {
    const id = String(c);
    if (this.multi) return { id, nombre: etiqueta.replace(/_/g, ' '), cinta: etiqueta.replace(/_/g, ' ') };
    if (sale && cuantos === 2) return { id, nombre: t(`regleta.sitio.${DE_DOS[c]}`), cinta: t(`regleta.cinta.${DE_DOS[c]}`) };
    const n = c + 1;
    if (!sale) return { id, nombre: t('regleta.sitio.entrada', { n }), cinta: t('regleta.cinta.entrada', { n }) };
    // «FL», «LFE»: lo que diga la tarjeta, si dice algo más que el número
    const suyo = etiqueta && !/^Ch \d+$/.test(etiqueta) ? ` (${etiqueta})` : '';
    return { id, nombre: t('regleta.sitio.canal', { n }) + suyo, cinta: t('regleta.cinta.canal', { n }) };
  }

  /** Los sitios a los que va. @returns {Sitio[]} */
  unidos(enchufe) {
    if (this.porElSistema(enchufe)) return this.sistema.unidos(enchufe);
    const nombre = tablaDe(enchufe, this.multi);
    return this.grupos(enchufe)[0].sitios.filter(({ id }) => this._cruzado(nombre, cruceDe(enchufe, Number(id))));
  }

  estaUnido(enchufe, id) { return this.unidos(enchufe).some(s => s.id === id); }

  unir(enchufe, id) { return this._poner(enchufe, id, true); }
  quitar(enchufe, id) { return this._poner(enchufe, id, false); }

  _poner(enchufe, id, puesto) {
    if (this.porElSistema(enchufe)) return this.sistema.poner(enchufe, id, puesto);
    return this.modal.ponerCruce(tablaDe(enchufe, this.multi), ...cruceDe(enchufe, Number(id)), puesto);
  }

  /** Pasa el cable de un sitio a otro, en un solo paso. */
  llevar(enchufe, de, a) {
    if (this.porElSistema(enchufe)) return this.sistema.ponerVarios(enchufe, [[a, true], [de, false]]);
    return this.modal.conHistorial(() => { this.quitar(enchufe, de); this.unir(enchufe, a); });
  }

  desconectar(enchufe) {
    if (this.porElSistema(enchufe)) return this.sistema.desconectar(enchufe);
    const suyos = this.unidos(enchufe);
    return this.modal.conHistorial(() => { for (const { id } of suyos) this.quitar(enchufe, id); });
  }

  /** Solo lo de este enchufe. En el sistema, lo de serie es ir a la tarjeta por defecto. */
  deSerie(enchufe) {
    const nombre = tablaDe(enchufe, this.multi);
    const porElSistema = this.porElSistema(enchufe);
    if (porElSistema) this.sistema.deSerie(enchufe);
    return this.modal.conHistorial(() => {
      if (enchufe.clase === 'mic') this.modal.ponerDestinoDeMicro(enchufe.indice, enchufe.indice);
      if (porElSistema) return;
      for (const { id } of this.grupos(enchufe)[0].sitios) {
        this._poner(enchufe, id, this.modal.esDeSerie(nombre, ...cruceDe(enchufe, Number(id))));
      }
    });
  }

  /** El micrófono de MIC AMP va a este INPUT, desde 0. */
  destinoDe({ indice }) { return this.modal.micDestinos[indice]; }
  ponerDestino({ indice }, entrada) { this.modal.ponerDestinoDeMicro(indice, entrada); }

  /** Lo que se escribe en la cinta que cuelga de la clavija; '' si no hay clavija. */
  cinta(enchufe) {
    const cintas = this.unidos(enchufe).map(s => s.cinta);
    if (cintas.length < 2) return cintas[0] ?? '';
    if (enchufe.sale && !this.multi && this.modal.physicalChannels === 2) return t('regleta.cinta.dos');
    // «TARJETA 3» y «TARJETA 5»: «TARJETA 3+5»
    const partes = cintas.map(c => /^(.*\S) (\d+)$/.exec(c));
    if (partes.every(p => p && p[1] === partes[0]?.[1]) && partes.length <= 3) {
      return `${partes[0][1]} ${partes.map(p => p[2]).join('+')}`;
    }
    return `${cintas[0]} +${cintas.length - 1}`;
  }

  /** Lo mismo, entero y para leerlo en voz alta. */
  descripcion(enchufe) {
    const suyos = this.unidos(enchufe).map(s => s.nombre);
    return suyos.length ? suyos.join(', ') : t('regleta.sinUsar');
  }

  /** Quien mira se entera de lo que cambie. @returns {Function} para dejar de hacerlo */
  escuchar(alCambiar) {
    let pendiente = 0;
    // Una carga de tarjeta avisa varias veces seguidas
    const avisar = () => {
      if (pendiente) return;
      pendiente = setTimeout(() => { pendiente = 0; alCambiar(); }, 0);
    };
    document.addEventListener('synth:conexionesChange', avisar);
    const dejar = this.sistema?.escuchar(avisar);
    return () => {
      clearTimeout(pendiente);
      document.removeEventListener('synth:conexionesChange', avisar);
      dejar?.();
    };
  }
}

const NOMBRES = {
  pan: ({ indice }) => `Pan ${indice < 2 ? '1-4' : '5-8'} ${indice % 2 ? 'R' : 'L'}`,
  out: ({ indice }) => `Out ${indice + 1}`,
  send: ({ indice }) => `Send ${indice + 1}`,
  return: ({ indice }) => `Return ${indice + 1}`,
  in: ({ indice }) => `Input ${indice + 1}`,
  mic: ({ indice }) => `Mic Amp ${indice + 1}`
};
/** Como en la placa. */
export const nombreDeEnchufe = (enchufe) => NOMBRES[enchufe.clase](enchufe);
