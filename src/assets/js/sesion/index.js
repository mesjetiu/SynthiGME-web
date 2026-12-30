/**
 * Las sesiones vistas desde el programa: grabar, reproducir, guardar y abrir, y los avisos.
 *
 * Lo que se pide (el menú ☰, el del escritorio) va por `document`:
 *   sesion:grabar      empezar o parar de grabar
 *   sesion:tocar       reproducir, pausar o seguir
 *   sesion:principio   volver al principio
 *   sesion:espera      { ms }: lo más que se espera entre un gesto y el siguiente; null, lo que se tardó
 *   sesion:guardar, sesion:abrir
 *   sesion:ventana     enseñar la ventana (ui/sesionVentana.js); al grabar y al abrir sale sola
 * Y se cuenta con `sesion:estado`: { grabando, estado: 'parado'|'sonando'|'pausa', hay, guardada, nombre, espera,
 * demo, parte }: las dos últimas, en una demo (demos/): cuál es y por qué parte va.
 *
 * @module sesion/index
 */

import { createLogger } from '../utils/logger.js';
import { guardarFichero, elegirFichero } from '../utils/ficheros.js';
import { isEncendido } from '../utils/corriente.js';
import { encender } from '../encendido.js';
import { t } from '../i18n/index.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { ConfirmDialog } from '../ui/confirmDialog.js';
import { crearVentanaSesion, minutos } from '../ui/sesionVentana.js';
import { showToast } from '../ui/toast.js';
import { Grabadora } from './grabadora.js';
import { Reproductor } from './reproductor.js';
import { EXTENSION, SesionInvalida, escribirSesion, leerSesion } from './fichero.js';
import { leerSeq, pareceSeq } from './seq.js';

const log = createLogger('Sesion');

/** Más no es una sesión, y leerlo podría tumbar la página (bytes). */
const MAX_FICHERO = 64 * 1024 * 1024;
/** En el escritorio, un .seq no sale si no se nombra; lo demás, por lo que hace Android (utils/ficheros.js). */
const ACEPTA = '.json,.seq,application/json,text/plain,application/octet-stream';

const dos = (n) => String(n).padStart(2, '0');

export class Sesiones {
  constructor(app) {
    this._app = app;
    this._guardada = true;
    this.grabadora = new Grabadora(app, {
      alLlenarse: () => { this.pararDeGrabar(); showToast(t('sesion.toast.full'), { level: 'warning', duration: 8000 }); }
    });
    this.reproductor = new Reproductor(app, { alCambiar: () => this._contar() });
    const pedidos = {
      grabar: () => (this.grabadora.grabando ? this.pararDeGrabar() : this.grabar()),
      tocar: () => (this.reproductor.estado === 'sonando' ? this.reproductor.pausar() : this.tocar()),
      principio: () => this.reproductor.alPrincipio(),
      espera: ({ ms }) => { this.reproductor.ponerEspera(ms ?? Infinity); this._contar(); },
      guardar: () => this.guardar(),
      abrir: () => this.abrir()
    };
    for (const [pedido, hacer] of Object.entries(pedidos)) {
      document.addEventListener(`sesion:${pedido}`, (e) => {
        Promise.resolve(hacer(e.detail)).catch((e) => {
          log.error(`Al ${pedido} la sesión:`, e);
          showToast(t('sesion.toast.failed'), { level: 'error', duration: 6000 });
        });
      });
    }
    // Se abre otra cosa encima, o se deshace hasta antes de la sesión: ya no es la suya
    document.addEventListener('synth:patchPuesto', () => {
      if (!this.reproductor.poniendo && this.reproductor.estado !== 'parado') this.reproductor.parar();
    });
    undoRedoManager.onChange(() => { if (this.reproductor.deshecha) this.reproductor.parar(); });
    document.addEventListener('synth:encendidoChange', () => { if (!isEncendido()) this.reproductor.pausar(); });
    // Cerrar o recargar la perdería callando: que pregunte el navegador (en el escritorio, electronMenu.cjs)
    window.addEventListener('beforeunload', (e) => {
      if (!this.sinGuardar) return;
      e.preventDefault();
      e.returnValue = '';
    });
    this.ventana = crearVentanaSesion(() => this.momento);
  }

  /** Hay algo grabado, o grabándose, que solo está aquí. */
  get sinGuardar() { return this.grabadora.grabando || (!!this.reproductor.sesion && !this._guardada); }

  /** Por dónde va y cuánto dura (ms). */
  get momento() {
    return this.grabadora.grabando ? { va: this.grabadora.tiempo, total: 0 }
      : { va: this.reproductor.posicion, total: this.reproductor.duracion };
  }

  get estado() {
    const { sesion, estado, espera, parte } = this.reproductor;
    return {
      grabando: this.grabadora.grabando, estado, hay: !!sesion, guardada: this._guardada,
      nombre: sesion?.nombre ?? '', espera: Number.isFinite(espera) ? espera : null,
      demo: sesion?.demo ?? null, parte
    };
  }

  _contar() { document.dispatchEvent(new CustomEvent('sesion:estado', { detail: this.estado })); }

  /** Hay una grabada y sin guardar que se va a perder. @returns {Promise<boolean>} si se puede seguir */
  async _sePuedePerder() {
    if (this._guardada || !this.reproductor.sesion) return true;
    const { confirmed } = await ConfirmDialog.show({
      title: t('sesion.lose.title'), confirmText: t('sesion.lose.yes'), cancelText: t('sesion.lose.no')
    });
    return confirmed;
  }

  async grabar() {
    if (!(await this._sePuedePerder()) || this.grabadora.grabando) return;
    this.reproductor.cargar(null);
    this._guardada = true;
    this.grabadora.empezar();
    this._contar();
    this.ventana.abrir();
  }

  pararDeGrabar() {
    const sesion = this.grabadora.parar();
    if (!sesion) return;
    const d = new Date(sesion.fecha);
    const nombre = `${t('sesion.name')} ${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}.${dos(d.getMinutes())}`;
    this.reproductor.cargar({ nombre, programa: window.synthBuildVersion ?? '', ...sesion });
    this._guardada = false;
    this._contar();
    // Con la ventana delante ya se ve
    if (!this.ventana.abierta) showToast(t('sesion.toast.recorded', { time: minutos(sesion.duracion) }), { level: 'success', duration: 6000 });
  }

  async tocar() {
    const { reproductor } = this;
    if (!reproductor.sesion || this.grabadora.grabando) return;
    if (reproductor.estado === 'parado') {
      // Con un tutorial en marcha, pregunta
      const { antesDeCargar } = this._app.patchBrowser ?? {};
      if (antesDeCargar && !(await antesDeCargar(reproductor.sesion.nombre ?? t('sesion.name')))) return;
    }
    // Pedir que se reproduzca ya es pedir que suene
    encender().catch(e => log.warn('No arranca el audio:', e));
    await reproductor.tocar();
  }

  async guardar() {
    const { sesion } = this.reproductor;
    if (!sesion) return;
    const nombre = (sesion.nombre ?? t('sesion.name')).replace(/[^\p{L}\p{N} ._-]+/gu, '_').slice(0, 80);
    if (!(await guardarFichero(`${nombre}${EXTENSION}`, escribirSesion(sesion)))) return;
    // Con el diálogo abierto se puede haber grabado otra: esa no está guardada
    if (this.reproductor.sesion === sesion) this._guardada = true;
    this._contar();
    showToast(t('sesion.toast.saved'), { level: 'success' });
  }

  async abrir() {
    const fichero = await elegirFichero(ACEPTA);
    if (!fichero) return;
    let sesion;
    try {
      if (fichero.size > MAX_FICHERO) throw new SesionInvalida('otro');
      const texto = await fichero.text();
      sesion = pareceSeq(texto) ? leerSeq(texto) : leerSesion(texto);
    } catch (e) {
      log.warn('No se abre la sesión:', e);
      showToast(t(`sesion.err.${e instanceof SesionInvalida ? e.codigo : 'ilegible'}`), { level: 'error', duration: 8000 });
      return;
    }
    const nombre = typeof sesion.nombre === 'string' && sesion.nombre.trim()
      ? sesion.nombre : fichero.name.replace(/(\.sesion)?\.(json|seq)$/i, '');
    await this._cargar({ ...sesion, nombre });
  }

  /** Pone una sesión que ya está en un fichero, y enseña la ventana. @returns {Promise<boolean>} si se ha puesto */
  async _cargar(sesion) {
    if (this.grabadora.grabando) this.pararDeGrabar();
    if (!(await this._sePuedePerder())) return false;
    this.reproductor.cargar(sesion);
    this._guardada = true;
    this._contar();
    this.ventana.abrir();
    return true;
  }

  /**
   * Abre una demo y la toca. Las esperas, enteras: en una demo son música. Si hay un tutorial en marcha y se
   * prefiere seguir con él, queda abierta y parada.
   * @param {object} sesion - ya comprobada
   * @returns {Promise<boolean>} si se ha puesto
   */
  async ponerDemo(sesion) {
    if (!(await this._cargar(sesion))) return false;
    this.reproductor.ponerEspera(Infinity);
    this._contar();
    await this.tocar();
    return true;
  }
}

/** @returns {Sesiones} */
export const initSesiones = (app) => new Sesiones(app);
