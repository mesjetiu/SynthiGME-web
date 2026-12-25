/**
 * Lo que hay abierto en el sistema, para la regleta: en la aplicación de escritorio, en Linux y con el multicanal puesto, cada
 * enchufe es una toma de PipeWire y se une con las tarjetas y los programas que haya. Quien lo sabe y lo cambia es
 * electron/patchbay.cjs; aquí se le ponen nombres y se hace que se pueda deshacer.
 *
 * Lo que se cambie desde fuera (qpwgraph) llega igual, y no entra en el deshacer: no se ha hecho aquí.
 */

import { t } from '../i18n/index.js';
import { TOMAS } from '../multicanal.js';

/** El nombre de su toma en PipeWire: «Out_3», «Pan_1-4_L», «input_amp_2». */
export const tomaDe = ({ sale, toma }) => TOMAS[sale ? 'salidas' : 'entradas'][toma].replace(/ /g, '_');

/** Para la etiqueta, la primera palabra: «Ardour», «Scarlett». */
const corto = (nombre) => nombre.split(/\s+/)[0].slice(0, 12);

const LADOS = { FL: 'L', FR: 'R', MONO: 'Mono' };
const lado = (puerto) => {
  const suyo = puerto.replace(/^(input|output|playback|capture)_/, '');
  return LADOS[suyo] ?? suyo;
};

export class Sistema {
  /**
   * @param {Object} o
   * @param {Object} o.cables multicanalAPI.cables (electron/preload.cjs)
   * @param {{apuntarAccion: Function}} [o.historial]
   */
  constructor({ cables, historial = null }) {
    this.cables = cables;
    this.historial = historial;
    this._estado = { vivo: false };
    this._oyentes = new Set();
    const llega = (estado) => {
      this._estado = estado;
      for (const f of this._oyentes) f();
    };
    cables.alCambiar(llega);
    cables.estado().then(llega);
  }

  get vivo() { return this._estado.vivo; }

  escuchar(f) {
    this._oyentes.add(f);
    return () => this._oyentes.delete(f);
  }

  _suya(enchufe) { return this._estado.tomas[tomaDe(enchufe)] ?? { unidos: [], quiere: [], elegido: null }; }

  /** @returns {import('./conexiones.js').Grupo[]} */
  grupos({ sale }) {
    const lista = this._estado[sale ? 'salidas' : 'entradas'];
    // Los altavoces, si solo hay unos: con dos tarjetas, cada una por su nombre
    const unosSolos = lista.filter(g => g.clase === 'tarjeta').length === 1;
    return lista.map(({ id, clase, nombre, sitios }) => {
      const altavoces = clase === 'tarjeta' && sale && sitios.length === 2;
      return {
        id, clase, nombre,
        sitios: sitios.map((s, i) => {
          const n = i + 1;
          const cual = i ? 'der' : 'izq';
          if (altavoces) return { id: s.id, nombre: t(`regleta.sitio.${cual}`), cinta: unosSolos ? t(`regleta.cinta.${cual}`) : `${corto(nombre)} ${n}` };
          if (clase === 'tarjeta') {
            const cinta = unosSolos ? t(sale ? 'regleta.cinta.canal' : 'regleta.cinta.entrada', { n }) : `${corto(nombre)} ${n}`;
            return { id: s.id, nombre: t(sale ? 'regleta.sitio.canal' : 'regleta.sitio.entrada', { n }), cinta };
          }
          return { id: s.id, nombre: lado(s.puerto), cinta: sitios.length > 1 ? `${corto(nombre)} ${n}` : corto(nombre) };
        })
      };
    });
  }

  /** Los sitios a los que va, con el nombre de su aparato: aquí hay varios. */
  unidos(enchufe) {
    const van = this._suya(enchufe).unidos;
    return this.grupos(enchufe).flatMap(g => g.sitios.filter(s => van.includes(s.id))
      .map(s => ({ ...s, nombre: `${g.nombre}, ${s.nombre}` })));
  }

  poner(enchufe, id, puesto) { return this.ponerVarios(enchufe, [[id, puesto]]); }

  ponerVarios(enchufe, cambios) {
    let lista = this._suya(enchufe).quiere;
    for (const [id, puesto] of cambios) lista = puesto ? [...new Set([...lista, id])] : lista.filter(x => x !== id);
    return this._llevar(enchufe, lista);
  }

  desconectar(enchufe) { return this._llevar(enchufe, []); }
  deSerie(enchufe) { return this._llevar(enchufe, null); }

  _llevar(enchufe, lista) {
    const toma = tomaDe(enchufe);
    const antes = this._suya(enchufe).elegido;
    if (JSON.stringify(antes) === JSON.stringify(lista)) return undefined;
    this.historial?.apuntarAccion({ deshacer: () => this.cables.poner(toma, antes), rehacer: () => this.cables.poner(toma, lista) });
    return this.cables.poner(toma, lista);
  }
}
