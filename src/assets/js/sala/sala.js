/**
 * La sala vista desde la aplicación: entrar, salir y contar cómo va. Junta la
 * sesión (protocolo), el enlace con el Synthi y el transporte, que no se carga
 * hasta que alguien entra en una sala.
 *
 * @module sala/sala
 * @see /SALA-DISTRIBUIDA.md
 */

import { createLogger } from '../utils/logger.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { SesionSala } from './sesion.js';
import { EnlaceSynthi } from './enlaceSynthi.js';

const log = createLogger('Sala');

/** Sin relés con los que encontrarse durante este tiempo, se avisa (ms). */
export const MS_SIN_SENAL = 12000;
/** Sin que aparezca nadie durante este tiempo, se dice qué mirar (ms). */
export const MS_SIN_NADIE = 25000;
const MS_VIGILAR = 1000;
const MAX_SALA = 32;

/**
 * Escrito en dos aparatos, el mismo nombre ha de ser el mismo: el teclado del
 * móvil pone mayúsculas y espacios por su cuenta.
 */
export function normalizarSala(nombre) {
  return String(nombre ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, MAX_SALA);
}

/** Un nombre que difícilmente estará usando otra gente: quien lo sepa, entra. */
export function proponerSala() {
  const [n] = crypto.getRandomValues(new Uint32Array(1));
  return `synthi-${String(n % 10000).padStart(4, '0')}`;
}

const leer = (clave) => { try { return localStorage.getItem(clave); } catch { return null; } };
const guardar = (clave, valor) => { try { localStorage.setItem(clave, valor); } catch { /* sin almacenamiento */ } };

async function cargarWebrtc(nombre) {
  // Dirección calculada para que esbuild no lo meta en app.js
  const url = new URL('assets/js/sala/transporteWebrtc.js', document.baseURI).href;
  const { crearTransporte } = await import(url);
  const reles = (leer(STORAGE_KEYS.SALA_RELES) ?? '').split(/[\s,]+/).filter(Boolean);
  return crearTransporte(nombre, { reles });
}

export class Sala {
  /**
   * @param {object} app
   * @param {{ cargar?: (sala: string) => Promise<object> }} [opciones] - de dónde sale el transporte
   */
  constructor(app, { cargar = cargarWebrtc } = {}) {
    this._app = app;
    this._cargar = cargar;
    this._oyentes = new Set();
    this._sesion = null;
    /** 'fuera' | 'entrando' | 'dentro' */
    this.estado = 'fuera';
    /** null | 'cargar' | 'senal' | 'directa' | 'nadie' | 'version' */
    this.aviso = null;
    this.nombre = leer(STORAGE_KEYS.SALA_NOMBRE) || '';
    this.aparato = leer(STORAGE_KEYS.SALA_APARATO) || '';
  }

  /** @param {() => void} fn - cambia el estado, el aviso o quién está */
  alCambiar(fn) {
    this._oyentes.add(fn);
    return () => this._oyentes.delete(fn);
  }

  aparatos() { return this._sesion?.aparatos() ?? []; }

  /** Quién lleva el secuenciador. @returns {{ soy: boolean, candado: boolean }|null} */
  maestro() { return this._sesion?.maestro() ?? null; }

  /** Pasar a llevarlo. @returns {boolean} false si otro tiene echado el candado */
  tomarMaestro() {
    const tomado = this._sesion?.tomarMaestro() ?? false;
    // Es un toque: puede arrancar el audio, que es donde corre el secuenciador
    if (tomado) this._arrancarAudio();
    return tomado;
  }

  ponerCandado(candado) { this._sesion?.ponerCandado(candado); }

  _arrancarAudio() {
    Promise.resolve(this._app.ensureAudio?.()).catch(e => log.warn('No arranca el audio:', e));
  }

  async entrar(nombre, aparato = '') {
    const sala = normalizarSala(nombre);
    if (!sala || this.estado !== 'fuera') return false;
    this.nombre = sala;
    this.aparato = String(aparato).trim();
    guardar(STORAGE_KEYS.SALA_NOMBRE, this.nombre);
    guardar(STORAGE_KEYS.SALA_APARATO, this.aparato);
    this.estado = 'entrando';
    this.aviso = null;
    this._directaFallida = false;
    this._avisar();
    // Aún dentro del toque que pide entrar: puede acabar llevando el secuenciador
    this._arrancarAudio();
    const intento = this._intento = {};
    try {
      // Salir y volver a entrar enseguida: primero hay que haber salido del todo
      await this._saliendo;
      const transporte = await this._cargar(sala);
      if (this._intento !== intento) return false;
      const enlace = new EnlaceSynthi(this._app);
      const sesion = new SesionSala({
        transporte,
        nombre: this.aparato,
        estado: enlace.leer(),
        alCambiar: (...cambios) => enlace.aplicar(...cambios),
        alSustituir: () => enlace.sustituir(),
        alGesto: (...g) => enlace.gesto(...g),
        alMaestro: (soy) => enlace.maestro(soy),
        alMarcha: (datos) => enlace.marcha(datos),
        alPresencia: () => this._revisar(),
        alError: ({ codigo }) => {
          if (codigo === 'directa') this._directaFallida = true;
          this._revisar();
        }
      });
      this._transporte = transporte;
      this._enlace = enlace;
      this._sesion = sesion;
      enlace.iniciar(sesion);
      await sesion.entrar();
      if (this._intento !== intento) return false;
    } catch (e) {
      log.error('No se pudo entrar en la sala:', e);
      if (this._intento !== intento) return false;
      await this._soltar();
      this.estado = 'fuera';
      this.aviso = 'cargar';
      this._avisar();
      return false;
    }
    this.estado = 'dentro';
    this._desde = this._conSenal = performance.now();
    this._vigilante = setInterval(() => this._revisar(), MS_VIGILAR);
    this._avisar();
    return true;
  }

  async salir() {
    if (this.estado === 'fuera') return;
    this._intento = null;
    this.estado = 'fuera';
    this.aviso = null;
    this._saliendo = this._soltar();
    this._avisar();
    await this._saliendo;
  }

  async _soltar() {
    clearInterval(this._vigilante);
    this._enlace?.detener();
    const sesion = this._sesion;
    this._sesion = this._enlace = this._transporte = null;
    try { await sesion?.salir(); } catch (e) { log.warn('Al salir de la sala:', e); }
  }

  _revisar() {
    if (this.estado !== 'dentro') return;
    const ahora = performance.now();
    const otros = this.aparatos();
    if (this._transporte.senal?.() ?? true) this._conSenal = ahora;
    if (otros.length) this._directaFallida = false;
    let aviso = null;
    if (otros.some(a => a.otraVersion)) aviso = 'version';
    else if (otros.length) aviso = null;
    else if (this._directaFallida) aviso = 'directa';
    else if (ahora - this._conSenal > MS_SIN_SENAL) aviso = 'senal';
    else if (ahora - this._desde > MS_SIN_NADIE) aviso = 'nadie';
    const foto = JSON.stringify([aviso, otros, this.maestro()]);
    if (foto === this._foto) return;
    this._foto = foto;
    this.aviso = aviso;
    this._avisar();
  }

  _avisar() {
    this._foto = JSON.stringify([this.aviso, this.aparatos(), this.maestro()]);
    for (const fn of this._oyentes) fn();
  }
}
