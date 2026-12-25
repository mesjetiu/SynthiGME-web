/**
 * Las sesiones vistas desde el programa: grabar, reproducir, guardar y abrir, y los avisos.
 *
 * Lo que se pide (el menú ☰, el del escritorio) va por `document`:
 *   sesion:grabar      empezar o parar de grabar
 *   sesion:tocar       reproducir, pausar o seguir
 *   sesion:principio   volver al principio
 *   sesion:esperas     acortar las esperas largas, o no
 *   sesion:guardar, sesion:abrir
 * Y se cuenta con `sesion:estado`: { grabando, estado: 'parado'|'sonando'|'pausa', hay, esperas }.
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
import { showToast } from '../ui/toast.js';
import { Grabadora } from './grabadora.js';
import { Reproductor } from './reproductor.js';
import { EXTENSION, SesionInvalida, escribirSesion, leerSesion } from './fichero.js';
import { leerSeq, pareceSeq } from './seq.js';

const log = createLogger('Sesion');

/** Con las esperas acortadas, lo más que se espera (ms). */
export const ESPERA_CORTA = 2000;
/** Más no es una sesión, y leerlo podría tumbar la página (bytes). */
const MAX_FICHERO = 64 * 1024 * 1024;
/** En el escritorio, un .seq no sale si no se nombra; lo demás, por lo que hace Android (utils/ficheros.js). */
const ACEPTA = '.json,.seq,application/json,text/plain,application/octet-stream';

const dos = (n) => String(n).padStart(2, '0');
const reloj = (ms) => `${Math.floor(ms / 60000)}:${dos(Math.floor(ms / 1000) % 60)}`;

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
      esperas: () => { this.reproductor.ponerEspera(this.esperas ? Infinity : ESPERA_CORTA); this._contar(); },
      guardar: () => this.guardar(),
      abrir: () => this.abrir()
    };
    for (const [pedido, hacer] of Object.entries(pedidos)) {
      document.addEventListener(`sesion:${pedido}`, () => {
        Promise.resolve(hacer()).catch((e) => {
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
  }

  get esperas() { return Number.isFinite(this.reproductor.espera); }

  get estado() {
    return { grabando: this.grabadora.grabando, estado: this.reproductor.estado, hay: !!this.reproductor.sesion, esperas: this.esperas };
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
    showToast(t('sesion.toast.recording'), { duration: 5000 });
  }

  pararDeGrabar() {
    const sesion = this.grabadora.parar();
    if (!sesion) return;
    const d = new Date(sesion.fecha);
    const nombre = `${t('sesion.name')} ${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}.${dos(d.getMinutes())}`;
    this.reproductor.cargar({ nombre, programa: window.synthBuildVersion ?? '', ...sesion });
    this._guardada = false;
    this._contar();
    showToast(t('sesion.toast.recorded', { time: reloj(sesion.duracion) }), { level: 'success', duration: 6000 });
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
    this._guardada = true;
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
    if (this.grabadora.grabando) this.pararDeGrabar();
    if (!(await this._sePuedePerder())) return;
    const nombre = typeof sesion.nombre === 'string' && sesion.nombre.trim()
      ? sesion.nombre : fichero.name.replace(/(\.sesion)?\.(json|seq)$/i, '');
    this.reproductor.cargar({ ...sesion, nombre });
    this._guardada = true;
    this._contar();
    showToast(t('sesion.toast.opened', { name: nombre, time: reloj(sesion.duracion) }), { level: 'success', duration: 6000 });
  }
}

/** @returns {Sesiones} */
export const initSesiones = (app) => new Sesiones(app);
