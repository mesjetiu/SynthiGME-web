/**
 * Un tutorial en marcha sobre el Synthi de verdad: junta la guía (qué paso, si está hecho), el aro, la
 * tarjeta, la vista y la memoria. Se carga al pedir uno (tutoriales/entrada.js). Diseño: /TUTORIALES.md.
 *
 * Mientras dura, el autoguardado está en pausa y lo que había está en una copia aparte. No se bloquea nada:
 * se puede tocar todo.
 *
 * @module tutoriales
 */

import { desde as viniendoDe, TUTORIAL } from '../core/origen.js';
import { isEncendido } from '../utils/corriente.js';
import { createLogger } from '../utils/logger.js';
import { noHayPorDonde } from '../utils/audio.js';
import { prestarRotulos } from '../utils/tooltipUtils.js';
import { sessionManager } from '../state/sessionManager.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { completarConFabrica } from '../stateSerializer.js';
import { showToast } from '../ui/toast.js';
import { apuntarAbierto } from '../ui/dialogos.js';
import { ConfirmDialog } from '../ui/confirmDialog.js';
import { getPinColorMenu } from '../ui/pinColorMenu.js';
import { findModuleElement } from '../ui/signalFlowHighlighter.js';
import { mandosDe } from '../sala/mandos.js';
import { hibridaEnMovimiento } from '../ui/vistaHibrida.js';
import { modoDeToque, ponerModoDeToque } from '../ui/keyboardWindow.js';
import { geometriaVista, isModoZoom, isAplanadoEnTransicion } from '../utils/muebleState.js';
import { APLANADO } from '../utils/muebleGeometry.js';
import { ponerLibre } from '../navigation/detalle.js';
import { InputDialog } from '../ui/inputDialog.js';
import { TUTORIALES, CURSOS, ENLACES, tutorialDe } from './catalogo.js';
import { Metas, esDelSecuenciador, flujoDe, seHaceTocando, metasDe, pinDe, teclaDe, vaAparte } from './metas.js';
import { falloDelMicrofono, loHecho, usaMicrofono } from './microfono.js';
import { botonDe, darOrden, oirOrdenes, ordenDe } from './ordenes.js';
import { celdaDe } from './filas.js';
import { moduloDe } from './modulos.js';
import { Guia } from './guia.js';
import { rotulosQuePide } from './rotulos.js';
import { Aro } from './aro.js';
import { apartarCabeceras } from '../ui/cabecerasMatriz.js';
import { LADO as LADO_PANEL, ladoDeCerca, seVeDeCerca } from './sitio.js';
import { ID_TECLADO, anchoDe, guardar, porSacar, sacar, sePuedeTocar, suelto, traer, zonaDeTeclas } from './aparte.js';
import { Tarjeta } from './tarjeta.js';
import { Menu } from './menu.js';
import { leerCopia, guardarCopia, borrarCopia, progresoDe, guardarProgreso, borrarProgreso } from './memoria.js';
import { t, getLocale } from '../i18n/index.js';
import es from './textos/es.js';

const log = createLogger('Tutoriales');
const ui = es.ui;

/** Cada cuánto se mira si el paso está hecho (ms). */
const MIRAR_MS = 200;
/** Lo que tarda «Hazlo por mí» en mover un mando (ms). */
const GIRO_MS = 700;
const JUEGO_MS = 1800;
/** Cuánto dura cada tecla de «Hazlo por mí», y lo que hay entre una y otra (ms). */
const TOQUE_MS = 420;
const ENTRE_MS = 140;
/** Grabando por quien aprende: lo menos que dura, lo que tarda el gesto en ir y volver, y lo más que se espera. */
const GRABAR_MS = { dura: 3500, gesto: 2400, tope: 15000 };
/** Lo menos que ha de medir lo que hay que tocar, de cerca: con ratón y con el dedo (px). */
const LADO = { mando: { raton: 28, dedo: 40 }, pin: { raton: 7, dedo: 20 }, mira: { raton: 130, dedo: 130 },
  tecla: { raton: 12, dedo: 24 }, teclas: { raton: 14, dedo: 24 }, vista: { raton: 40, dedo: 40 }, flujo: { raton: 60, dedo: 60 } };
const clase = (meta) => {
  if (pinDe(meta)) return 'pin';
  if (flujoDe(meta)) return 'flujo';
  if (meta.mira || meta.vista) return meta.mira ? 'mira' : 'vista';
  const tecla = teclaDe(meta);
  return tecla ? (tecla.nota ? 'tecla' : 'teclas') : 'mando';
};
/** De una tecla, dónde se toca con el ratón o el dedo para que suene tan fuerte. */
const parteDe = ({ fuerza }) => (fuerza ? (fuerza[0] > 1 ? 'fuerte' : 'floja') : undefined);
/** Adónde lleva cada `vista`: un panel, el teclado doble o el Synthi entero. */
const VISTAS = { teclados: ID_TECLADO, entero: null };
const panelDeVista = (que) => (que in VISTAS ? VISTAS[que] : que);
/** En la foto de un paso, además del Synthi, la nota que guarda cada teclado: no va en los sonidos. */
const LADOS = ['upper', 'lower'];
/** Con la vista ampliada, por debajo de esta parte de `LADO` aún hay que acercarse más. */
const PEQUENO = 0.6;
/** Lo más que se espera a que se cumpla una orden: guardar, cargar y grabar tardan un poco (ms). */
const ORDEN_MS = 8000;
/** Lo que se deja ver de cerca un aparato encendido antes de alejarse: con el ratón ya encima, se enciende al llegar (ms). */
const FLUJO_MS = 1500;
/** Lo más que se espera a que la vista llegue (ms). */
const LLEGAR_MS = 6000;

const poner = (texto, datos) => texto.replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? `{${k}}`);
/** Un texto del paso, o el de la cosa que toca ahora si hay uno para cada una. */
const deParte = (texto, parte) => (Array.isArray(texto) ? texto[parte] : texto);
/** 16, 17 y 25 */
const enLista = (cosas) => new Intl.ListFormat(es.idioma, { type: 'conjunction' }).format(cosas.map(String));
/** Con la aplicación en otro idioma, que se sepa de antemano que los tutoriales no lo están. */
const otroIdioma = () => (getLocale() === es.idioma ? '' : t('tutorials.spanishOnly'));
const encender = () => document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: true } }));
const fotograma = () => new Promise(r => requestAnimationFrame(r));
const espera = (ms) => new Promise(r => setTimeout(r, ms));

let sesion = null;
let menu = null;

/** Por dónde se va en un tutorial, para contarlo: sin empezar, a medias (y en qué paso) o hecho. */
function estadoDe(tutorial) {
  const { paso, hecho } = progresoDe(tutorial.id);
  const n = tutorial.pasos.findIndex(p => p.id === paso) + 1;
  return { n, de: tutorial.pasos.length, hecho: !!hecho, estado: n ? 'medias' : hecho ? 'hecho' : 'nuevo' };
}

/** El menú: los cursos, sus tutoriales y por dónde se va en cada uno. Se abre también a mitad de uno. */
export function abrirMenu(app) {
  menu?.quitar();
  const cerrar = () => { menu?.quitar(); menu = null; };
  const elegir = async (id) => {
    cerrar();
    if (sesion?.enMarcha) {
      if (sesion.tutorial.id === id) return;
      await sesion.salir();
      if (sesion) return;
    }
    abrir(app, id);
  };
  const cursos = CURSOS.map((curso) => {
    const suyos = TUTORIALES.filter(t => t.curso === curso);
    const lista = suyos.map((t) => {
      const e = estadoDe(t);
      const ahora = sesion?.enMarcha && sesion.tutorial === t;
      return {
        id: t.id, titulo: es.tutoriales[t.id].titulo, estado: ahora ? 'ahora' : e.estado, avance: e.n ? (e.n - 1) / e.de : 0,
        dato: ahora ? ui.enEste : e.n ? poner(ui.sigueEn, e) : e.hecho ? ui.hechoYa : poner(ui.dura, { n: t.minutos }),
        hacer: () => elegir(t.id)
      };
    });
    const hechos = suyos.filter(t => estadoDe(t).hecho).length;
    return { titulo: es.cursos[curso], cuantos: poner(ui.hechosDe, { hechos, de: suyos.length }), completo: hechos === suyos.length, tutoriales: lista };
  });
  menu = new Menu(ui, {
    cursos, cerrar, aviso: otroIdioma(),
    // Con uno en marcha no se borra: se volvería a apuntar enseguida
    ...(!sesion?.enMarcha && TUTORIALES.some(t => estadoDe(t).estado !== 'nuevo') && { borrar: async () => {
      const { confirmed } = await ConfirmDialog.show({ title: ui.borrar, message: ui.borrarMensaje, confirmText: ui.borrarSi, cancelText: ui.borrarNo });
      if (!confirmed) return;
      borrarProgreso();
      abrirMenu(app);
    } })
  });
  apuntarAbierto(abrirMenu, () => !!menu, cerrar);
}

/** Abre un tutorial por su portada. Si ya hay uno en marcha, se queda ese. */
export function abrir(app, id) {
  const tutorial = tutorialDe(id);
  if (!tutorial || sesion?.enMarcha) return;
  sesion?.quitar();
  sesion = new Sesion(app, tutorial);
  sesion.portada();
}

/**
 * Al abrir la página con un tutorial sin acabar: seguirlo o volver a lo que había antes de él.
 * @returns {Promise<boolean>} false si no había ninguno
 */
export async function retomar(app) {
  const copia = leerCopia();
  if (!copia) return false;
  const tutorial = tutorialDe(copia.tutorial);
  sesion = new Sesion(app, tutorial ?? TUTORIALES[0]);
  sesion.copia = copia;
  if (!tutorial) {
    await sesion.devolver();
    return true;
  }
  const progreso = progresoDe(tutorial.id);
  const n = Math.max(0, tutorial.pasos.findIndex(p => p.id === progreso.paso)) + 1;
  const { confirmed } = await ConfirmDialog.show({
    title: ui.pendiente,
    message: poner(ui.pendienteMensaje, { titulo: es.tutoriales[tutorial.id].titulo, n, de: tutorial.pasos.length }),
    confirmText: ui.continuar,
    cancelText: ui.recuperar
  });
  if (confirmed) await sesion.empezar(progreso.paso ? progreso : null);
  else await sesion.devolver();
  return true;
}

class Sesion {
  constructor(app, tutorial) {
    this.app = app;
    this.tutorial = tutorial;
    this.textos = es.tutoriales[tutorial.id];
    this.metas = new Metas(app, { esta: (que) => this._enVista(que), ir: (que) => this._irAVer(que), hacer: (clave) => this._aparte(clave) });
    this.guia = null;
    this.copia = null;
    this.enMarcha = false;
    this.tarjeta = null;
    this.aro = null;
    this._moviendo = null;
    this._abiertos = new Set();
    this._dedo = !!window.matchMedia?.('(pointer: coarse)').matches;
    this._soltar = [];
    /** Solo se mira y no viene nada montado: no hay sonido que guardar ni con el que quedarse. */
    this._soloMira = !tutorial.monta && tutorial.pasos.every(p => p.meta.mira);
    /** Lo que se está tocando con «Hazlo por mí». */
    this._tocando = new Set();
    // El Synthi de fábrica, también con el secuenciador en blanco
    const { modules } = app._estadoDeFabrica;
    this.fabrica = { ...app._estadoDeFabrica, modules: { ...modules, sequencer: { ...modules.sequencer, memoria: '' } } };
  }

  // ─── Portada, empezar y acabar ─────────────────────────────────────────

  portada() {
    this.tarjeta ??= new Tarjeta(ui);
    this._apuntar();
    const { textos, tutorial } = this;
    const enSala = (this.app.sala?.estado ?? 'fuera') !== 'fuera';
    const progreso = progresoDe(tutorial.id);
    const { n } = estadoDe(tutorial);
    const parrafos = enSala ? [{ texto: ui.enSala, clase: 'aviso' }] : [{ texto: textos.portada }];
    if (otroIdioma()) parrafos.unshift({ texto: otroIdioma(), clase: 'aviso' });
    if (!enSala) {
      if (n) parrafos.push({ texto: poner(ui.aMedias, { n, de: tutorial.pasos.length }) });
      if (textos.montado) parrafos.push({ texto: textos.montado });
      const antes = tutorialDe(tutorial.antes);
      if (antes && !n && estadoDe(antes).estado !== 'hecho') {
        parrafos.push({ texto: poner(ui.antes, { titulo: es.tutoriales[antes.id].titulo }), boton: { texto: ui.abrirEse, hacer: () => {
          this.quitar();
          abrir(this.app, antes.id);
        } } });
      }
      if (textos.aviso) parrafos.push({ texto: textos.aviso, clase: 'dato' });
      parrafos.push(...this._fuentes(), ...this._enlaces(tutorial, ui.saberMas));
    }
    const botones = enSala ? [{ texto: ui.salirDeSala, principal: true, hacer: () => {
      document.dispatchEvent(new CustomEvent('sala:salir'));
      document.addEventListener('sala:estado', () => { if (!this.enMarcha) this.portada(); }, { once: true });
    } }] : n ? [
      { texto: ui.deNuevo, hacer: () => this._arrancar(null) },
      { texto: ui.continuar, principal: true, hacer: () => this._arrancar(progreso) }
    ] : [{ texto: ui.empezar, principal: true, hacer: () => this._arrancar(null) }];
    botones.push({ texto: ui.verTodos, menor: true, hacer: () => { this.quitar(); abrirMenu(this.app); } });
    this.tarjeta.pintar({
      portada: true, ante: poner(ui.minutos, { curso: es.cursos[tutorial.curso], n: tutorial.minutos }), nombre: textos.titulo, parrafos, botones,
      ...this._pasos(Math.max(0, n - 1), { conActual: false }), rotulo: this._soloMira ? ui.vasAVer : ui.vasAHacer,
      salir: { texto: ui.ahoraNo, hacer: () => this.quitar() }
    });
  }

  /** De qué manual o libro sale, con su año y sus páginas. */
  _fuentes() {
    return (this.tutorial.fuentes ?? []).map(({ libro, experimento, paginas, adaptado, datos }) => ({
      texto: [
        poner(experimento ? ui.fuenteExperimento : datos ? ui.fuenteDatos : ui.fuente, {
          experimento, cita: es.fuentes[libro], paginas: poner(paginas.length > 1 ? ui.paginas : ui.pagina, { paginas: enLista(paginas) })
        }),
        ...(adaptado ? [ui.adaptado] : [])
      ].join(' '),
      clase: 'fuente'
    }));
  }

  /** Páginas de fuera, del tutorial o de un paso. */
  _enlaces({ enlaces }, texto = '') {
    return enlaces ? [{ texto, enlaces: enlaces.map(id => ({ texto: es.enlaces[id], url: ENLACES[id] })) }] : [];
  }

  /** Guarda lo que hay y empieza. */
  _arrancar(progreso) {
    if (this.enMarcha) return;
    if ((this.app.sala?.estado ?? 'fuera') !== 'fuera') { this.portada(); return; }
    // Una sesión o una demo que suene seguiría moviendo mandos encima del tutorial
    this.app.sesiones?.reproductor.parar();
    this.copia = {
      tutorial: this.tutorial.id, estado: this._leer(), toque: modoDeToque(), sucio: sessionManager.isDirty(), fecha: Date.now()
    };
    if (!guardarCopia(this.copia)) showToast(ui.sinCopia, { level: 'warning', duration: 7000 });
    this.empezar(progreso).catch(e => this._fallo(e));
  }

  /** @param {object|null} progreso de otro día, para seguirlo */
  async empezar(progreso) {
    apartarCabeceras(true);
    this.enMarcha = true;
    this._apuntar();
    sessionManager.pausar(true);
    // Sus halos de color competirían con el aro
    this.app._signalFlowHighlighter?.pausar(true);
    this._soltar.push(() => {
      this.app._signalFlowHighlighter?.forzar(false);
      this.app._signalFlowHighlighter?.pausar(false);
    });
    // El color elegido para los pines es de quien aprende, no de sus tutoriales
    const colores = getPinColorMenu().cambiarElegidos();
    this._soltar.push(() => getPinColorMenu().cambiarElegidos(colores));
    // Con los rótulos quitados en Ajustes no se sabría dónde está el 7,5
    this._soltar.push(prestarRotulos(rotulosQuePide(this.tutorial, this.textos)));
    this._soltar.push(oirOrdenes((clave) => { this.metas.apuntar(clave); this._mirar(); }));
    this.tarjeta ??= new Tarjeta(ui);
    this.aro = new Aro();
    this._soltar.push(() => ponerLibre(null));
    ponerModoDeToque(this.tutorial.toque ?? 'normal');
    this.guia = new Guia({
      tutorial: this.tutorial,
      metas: this.metas,
      fabrica: this.fabrica,
      leer: () => this._leer(),
      poner: (estado) => this._aplicar(estado),
      alCambiar: () => this.pintar()
    });
    this._escuchar();
    this.app.patchBrowser.antesDeCargar = (nombre) => this._antesDeCargar(nombre);
    this._soltar.push(() => { this.app.patchBrowser.antesDeCargar = null; });
    await this.guia.empezar(progreso);
    undoRedoManager.clear();
    this._recordar();
    this._enPaso();
  }

  _escuchar() {
    const oir = (donde, que, f, opciones) => {
      donde.addEventListener(que, f, opciones);
      this._soltar.push(() => donde.removeEventListener(que, f, opciones));
    };
    const cada = setInterval(() => this._mirar(), MIRAR_MS);
    this._soltar.push(() => clearInterval(cada));
    oir(document, 'synth:userInteraction', () => this._mirar());
    oir(document, 'synth:encendidoChange', () => { if (!this._soloMira) this._enPaso(); });
    oir(window, 'pointerdown', (e) => {
      const dedo = e.pointerType === 'touch';
      if (dedo === this._dedo) return;
      this._dedo = dedo;
      this.pintar();
    }, { capture: true, passive: true });
    oir(document, 'synth:flujoResaltado', (e) => {
      const que = flujoDe(this.guia?.meta ?? {});
      if (!que || this._moduloDom(que)?.id !== e.detail.id) return;
      this.metas.apuntar(`flujo/${que}`);
      this._mirar();
    });
    oir(document, 'synth:entradaDelSistema', () => this.pintar());
    oir(window, 'resize', () => this._libre());
    oir(document, 'visibilitychange', () => { if (document.visibilityState === 'hidden') this._recordar(); });
    oir(window, 'pagehide', () => this._recordar());
    // Entrar en una sala compartiría lo del tutorial. En captura: antes que quien abre el diálogo
    oir(window, 'sala:abrir', (e) => {
      e.stopPropagation();
      showToast(ui.salaNo, { duration: 4000 });
    }, { capture: true });
  }

  /** El Synthi, la nota que guarda cada teclado y por dónde va el secuenciador: nada de eso va en los sonidos. */
  _leer() {
    const { app } = this;
    return { ...app._serializeCurrentState(), retenidas: LADOS.map(l => app._keyboardModules?.[l]?.retenida), marcha: app._sequencerModule?.marcha };
  }

  async _aplicar(estado) {
    const { retenidas = [], marcha, ...synthi } = estado;
    const sec = this.app._sequencerModule;
    // Parado mientras tanto: en marcha y grabando, escribiría encima de lo que se le devuelve
    sec?.ponerMarcha();
    // Sin ella, los dos teclados sin tocar: la última nota de antes desafinaría el tutorial
    LADOS.forEach((l, i) => this.app._keyboardModules?.[l]?.ponerRetenida(retenidas[i] ?? '-'));
    await this.app._applyPatch(completarConFabrica(synthi, this.fabrica), { soloDiferencias: true });
    if (marcha) sec?.ponerMarcha(marcha);
  }

  /** Vuelve a poner lo que había antes del tutorial y se cierra. */
  async devolver() {
    const { copia } = this;
    this.enMarcha = true;
    sessionManager.pausar(true);
    await this._aplicar(copia.estado);
    const nada = this.eraDeFabrica();
    this._cerrar(copia.sucio || !nada);
    if (!nada) showToast(ui.recuperado, { duration: 3500 });
  }

  /** Lo que había antes, ¿era el Synthi recién abierto? */
  eraDeFabrica() {
    return JSON.stringify(this.copia.estado.modules) === JSON.stringify(this.fabrica.modules);
  }

  /** @param {boolean} sucio si lo que queda puesto hay que autoguardarlo */
  _cerrar(sucio) {
    this.quitar();
    borrarCopia();
    undoRedoManager.clear();
    sessionManager.pausar(false);
    if (sucio) sessionManager.markDirty();
    else sessionManager.markClean();
  }

  /** «Atrás» en Android: dejarlo sin perder nada, por donde se quede. */
  _apuntar() {
    apuntarAbierto(this, () => sesion === this, () => {
      if (!this.enMarcha) this.quitar();
      else (this.guia?.fin ? this.acabar(this.eraDeFabrica()) : this.salir()).catch(e => this._fallo(e));
    });
  }

  /** Se deja a mitad; acabado, no queda nada que seguir. */
  async salir() {
    this._pararGiro();
    if (!this.guia || this.guia.ocupada) return;
    if (this.guia.fin) {
      await this.acabar(false);
      return;
    }
    this._recordar();
    const n = this.guia.i + 1;
    await this.devolver();
    showToast(`${ui.recuperado} ${poner(ui.guardado, { n })}`, { duration: 6000 });
  }

  /**
   * Van a cargar otro sonido con el tutorial en marcha: los dos a la vez no pueden ser.
   * @returns {Promise<boolean>} si se carga (y el tutorial se deja, para seguirlo otro día)
   */
  async _antesDeCargar(nombre) {
    // El propio tutorial lo pide: se carga y se sigue
    if (metasDe(this.guia.paso).some(m => m.pulsa === 'orden/cargar') && !this.guia.fin) return true;
    const { confirmed } = await ConfirmDialog.show({
      title: ui.cargar,
      message: [poner(ui.cargarMensaje, { nombre, titulo: this.textos.titulo }), ...(this.eraDeFabrica() ? [] : [ui.cargarPierde])].join(' '),
      confirmText: ui.cargarSi, cancelText: ui.cargarNo
    });
    if (!confirmed) return false;
    if (this.enMarcha) {
      if (this.guia.fin) this._darPorHecho();
      else this._recordar();
      this._cerrar(false);
    }
    return true;
  }

  /** Guarda lo que suena como un sonido más, sin dejar el tutorial. */
  async guardar() {
    const { guia, textos } = this;
    this._pararGiro();
    if (guia.comparando) guia.comparar();
    const { confirmed, value } = await InputDialog.show({
      title: ui.guardar, confirmText: ui.guardarSi, cancelText: ui.guardarNo,
      defaultValue: poner(guia.fin ? ui.nombreFin : ui.nombrePaso, { titulo: textos.titulo, n: guia.i + 1 })
    });
    if (confirmed && value.trim()) await this.app.patchBrowser.guardarComo(value.trim());
  }

  /** Se ha acabado: volver a lo de antes o quedarse con lo hecho. */
  async acabar(quedarse) {
    this._darPorHecho();
    if (quedarse) this._cerrar(true);
    else await this.devolver();
  }

  _darPorHecho() {
    guardarProgreso(this.tutorial.id, { hecho: Date.now() });
  }

  /** Acabado: el menú, para seguir con otro. */
  async otro() {
    await this.acabar(false);
    abrirMenu(this.app);
  }

  quitar() {
    apartarCabeceras(false);
    this._pararGiro();
    this.metas.quitar();
    for (const f of this._soltar.splice(0)) f();
    this.tarjeta?.quitar();
    this.aro?.quitar();
    for (const id of this._abiertos) if (suelto(id)) guardar(id);
    if (this.enMarcha && this.copia?.toque) ponerModoDeToque(this.copia.toque);
    this.enMarcha = false;
    if (sesion === this) sesion = null;
  }

  /** Algo ha fallado: se dice, y se intenta dejar todo como estaba. La copia solo se borra si vuelve. */
  async _fallo(e) {
    log.error('Ha fallado el tutorial:', e);
    showToast(ui.fallo, { level: 'error', duration: 6000 });
    try {
      await this.devolver();
    } catch (otro) {
      log.error('No se ha podido devolver lo que había:', otro);
      this.quitar();
      sessionManager.pausar(false);
    }
  }

  /** Apunta por dónde se va, por si se cierra la página o se sale. */
  _recordar() {
    const { guia } = this;
    if (!guia || guia.ocupada) return;
    const { hecho } = progresoDe(this.tutorial.id);
    guardarProgreso(this.tutorial.id, { ...guia.apunte(), fecha: Date.now(), ...((guia.fin || hecho) && { hecho: guia.fin ? Date.now() : hecho }) });
  }

  // ─── Los pasos ─────────────────────────────────────────────────────────

  _mirar() {
    if (!this.guia || this.guia.ocupada || hibridaEnMovimiento()) return;
    const { cumplido: antes, parte } = this.guia;
    this.guia.comprobar();
    if (this.guia.cumplido && !antes) {
      this._recordar();
      if (flujoDe(this.guia.meta)) this._verRecorrido(FLUJO_MS);
    }
    // Hecha una de las cosas del paso, la luz pasa a la siguiente; la vista, no: la lleva quien aprende
    if ((this.guia.parte !== parte || this._brilla !== this._queBrilla()) && !this._moviendo) {
      this._alumbrar();
      this._acompanar();
    }
    this.pintar();
  }

  /** Un botón que cambia de paso. */
  async _ir(que) {
    this._pararGiro();
    if (this.guia.ocupada) return;
    const antes = [this.guia.i, this.guia.fin].join();
    await this.guia[que]();
    this._recordar();
    // Atrás y Repetir también se pueden deshacer
    if (que !== 'siguiente') document.dispatchEvent(new CustomEvent('synth:userInteraction'));
    if (que === 'repetir' || antes !== [this.guia.i, this.guia.fin].join()) this._enPaso();
  }

  /** El aro en su sitio y la vista allí. */
  _enPaso() {
    this._alumbrar();
    this.pintar();
    if (this.guia.fin) return;
    if (this._apagado) this._verLaLlave();
    else if (!this.guia.paso.quieta) this.orientar();
    else this._libre();
    // El recorrido de la señal, solo donde se enseña: en los demás pasos, sus halos competirían con el aro
    this.app._signalFlowHighlighter?.forzar(!this._apagado && metasDe(this.guia.paso).some(m => flujoDe(m)));
  }

  /**
   * Con el secuenciador se va y se viene entre el teclado, las palancas y los botones, y a veces sin tiempo que perder: con
   * la vista ya ampliada, va sola con la luz. En los demás pasos la lleva quien aprende.
   */
  _acompanar() {
    if (this._apagado || this.guia.cumplido || !metasDe(this.guia.paso).some(esDelSecuenciador)) return;
    const { panel } = this.aro;
    const lejos = this._lejos();
    if (porSacar(panel) || (lejos !== 'acercate' && (lejos || this._perdido()))) this.acercar().catch(e => this._fallo(e));
  }

  /** Lo que toca ahora mismo: grabando en el secuenciador, cambia sin que cambie el paso. */
  get _ahora() { return this.metas.ahora(this.guia.meta); }

  /** Con la llave quitada no hay nada que oír: es lo primero que se pide. Lo que solo se mira no la necesita. */
  get _apagado() { return !isEncendido() && !this._soloMira; }

  _queBrilla() { return this.guia.fin ? '' : this._apagado ? 'llave' : this.metas.clave(this._ahora); }

  /** El aro, sobre lo que toca ahora. */
  _alumbrar() {
    this._brilla = this._queBrilla();
    // La llave ya brilla sola (ui/llave.js)
    if (this.guia.fin || this._apagado) {
      this.aro.senalar(null);
      return;
    }
    const meta = this._ahora;
    const tecla = teclaDe(meta);
    if (meta.mira) {
      this.aro.senalar(moduloDe(meta.mira));
    } else if (tecla) {
      this.aro.senalar({ panel: ID_TECLADO, zona: zonaDeTeclas(tecla.lado, tecla.nota, parteDe(meta)) });
    } else if (meta.vista) {
      this.aro.senalar(this._zonaDeVista(meta.vista));
    } else if (flujoDe(meta)) {
      this.aro.senalar(moduloDe(flujoDe(meta)));
    } else if (ordenDe(meta.pulsa)) {
      this.aro.senalar({ fuera: () => botonDe(ordenDe(meta.pulsa)) });
    } else if (meta.pulsa) {
      const el = document.querySelector(`[data-pulsa="${meta.pulsa}"]`);
      this.aro.senalar({ panel: el.closest('.panel').id, el, clave: meta.pulsa });
    } else if (pinDe(meta)) {
      const p = celdaDe(pinDe(meta));
      this.aro.senalar({
        panel: p.panel, celda: this.metas.matriz(p.matriz).celdaEnPanel(p.r, p.c),
        fila: poner(ui.fila, { n: p.fila }), columna: poner(ui.columna, { n: p.columna })
      });
    } else {
      const clave = this.metas.clave(meta);
      const el = this.metas.mando(meta).el();
      this.aro.senalar({ panel: el.closest('.panel').id, el, clave });
    }
  }

  _zonaDeVista(que) {
    const panel = panelDeVista(que);
    if (!panel) return null;
    if (panel !== ID_TECLADO) return moduloDe(panel);
    const [a, b] = LADOS.map(l => zonaDeTeclas(l, null));
    return { panel, zona: { ...a, h: b.y + b.h - a.y } };
  }

  /** El elemento de un aparato, por su nombre: el que rodea a sus mandos. */
  _moduloDom(que) {
    for (const [clave, mando] of mandosDe(this.app)) if (clave.startsWith(`${que}/`)) return findModuleElement(mando.el());
    return null;
  }

  /** Lo que no es del Synthi: señalar un aparato para ver su recorrido, o una orden al programa. */
  _aparte(clave) {
    const que = flujoDe({ pulsa: clave });
    if (que) this.app._signalFlowHighlighter.resaltar(this._moduloDom(que));
    else darOrden(this.app, ordenDe(clave), this.textos.sonido).catch(e => this._fallo(e));
  }

  /** Lleva la vista a un panel, a un aparato suyo o al Synthi entero. */
  _irAVer(que) {
    const { panel, zona } = moduloDe(que) ?? {};
    if (!panel || panel === que) {
      window.__synthAnimateToPanel(panelDeVista(que));
      return;
    }
    const libre = this._libre();
    window.__synthAnimateToPanel(panel, { zona, lado: ladoDeCerca(zona, libre), libre });
  }

  /** ¿Se está viendo de cerca eso (o el Synthi entero)? */
  _enVista(que) {
    const aparato = moduloDe(que);
    const panel = aparato?.panel ?? panelDeVista(que);
    if (panel && suelto(panel)) return true;
    if (!isModoZoom()) return !panel;
    const nav = window.__synthNavState;
    const deCerca = nav.scale / nav.escalaDeEncaje() > APLANADO.volver;
    if (!panel || !deCerca) return !panel && !deCerca;
    // De cerca va todo plano: ¿se ve buena parte de él, y ocupa casi todo lo que deja libre la tarjeta?
    const { g } = geometriaVista({ aplanado: 1 });
    const caja = panel === ID_TECLADO ? g.piezas.teclado : g.huecos[panel];
    const { scale, offsetX, offsetY } = window.__synthViewTransform;
    const l = this.tarjeta.libre();
    if (aparato && panel !== que) {
      const { zona } = aparato;
      const k = caja.ancho / LADO_PANEL * scale;
      return seVeDeCerca({
        x: caja.x * scale + offsetX + zona.x * k, y: caja.y * scale + offsetY + zona.y * k, w: zona.w * k, h: zona.h * k
      }, l);
    }
    const seVe = (desde, largo, corrido, libre0, libre) =>
      Math.max(0, Math.min(desde * scale + corrido + largo * scale, libre0 + libre) - Math.max(desde * scale + corrido, libre0));
    const [w, h] = [seVe(caja.x, caja.ancho, offsetX, l.x, l.w), seVe(caja.y, caja.alto, offsetY, l.y, l.h)];
    return Math.max(w / l.w, h / l.h) >= 0.7 && (w * h >= 0.4 * caja.ancho * caja.alto * scale * scale || w * h >= 0.5 * l.w * l.h);
  }

  /**
   * El Synthi entero, con lo que hay que tocar brillando en su sitio: así se aprende dónde está cada cosa, y
   * acercarse es cosa de quien aprende (Carlos, 23-dic-2026). En el modo Ventanas no hay a qué acercarse: su
   * ventana, delante.
   */
  orientar() {
    const { panel, fuera } = this.aro;
    if (!panel && !fuera) return;
    if (panel && (suelto(panel) || porSacar(panel))) {
      this.acercar();
      return;
    }
    this._verEntero();
  }

  _verEntero() {
    this._libre();
    if (isModoZoom()) window.__synthAnimateToPanel(null);
  }

  /** Señalado un aparato: lo que se enciende está en paneles distintos y solo se ve de lejos, sin el aro encima. */
  async _verRecorrido(tras = 0) {
    const { paso } = this.guia;
    this.aro.senalar(null);
    if (tras) await espera(tras);
    if (this.guia?.paso === paso && this.guia.cumplido) this._verEntero();
  }

  /** El Synthi entero, con la llave brillando. */
  _verLaLlave() {
    this._verEntero();
  }

  /** Dice lo que deja libre la tarjeta a la vista y a los rótulos del aro. */
  _libre() {
    const libre = this.tarjeta.libre();
    ponerLibre(libre);
    this.aro?.libre(libre);
    return libre;
  }

  /** Lleva la vista a lo que hay que tocar: solo para «Hazlo por mí». */
  async acercar() {
    const { paso } = this.guia;
    const { panel } = this.aro;
    if (!panel) return;
    if (suelto(panel) || porSacar(panel)) {
      // La ventana del teclado va siempre encima: si la ha abierto el tutorial, se quita de delante
      if (panel !== ID_TECLADO && this._abiertos.delete(ID_TECLADO) && suelto(ID_TECLADO)) guardar(ID_TECLADO);
      if (!suelto(panel)) {
        sacar(panel);
        this._abiertos.add(panel);
        this.aro.seguir();
      }
      traer(panel);
      return;
    }
    // Aplanándose, el pupitre no se puede medir
    while (isAplanadoEnTransicion()) await fotograma();
    if (paso !== this.guia?.paso || !this.enMarcha) return;
    const zona = this.aro.zona();
    if (!zona) return;
    const libre = this._libre();
    const lado = LADO[clase(this._ahora)][this._dedo ? 'dedo' : 'raton'];
    if (flujoDe(this._ahora)) this._verEntero();
    else window.__synthAnimateToPanel(panel, { zona, ancho: anchoDe(panel), lado, libre });
    // Y a que llegue: lo que se haga se ha de ver
    const tope = performance.now() + LLEGAR_MS;
    do await fotograma();
    while (performance.now() < tope && (window.__synthNavState?.viajando || hibridaEnMovimiento() || isAplanadoEnTransicion()));
  }

  /** ¿Se ha ido de la vista, o lo tapa la tarjeta? */
  _perdido() {
    const caja = this.aro?.caja;
    if (!caja || suelto(this.aro.panel)) return false;
    const l = this.tarjeta.libre();
    const [x, y] = [caja.x + caja.w / 2, caja.y + caja.h / 2];
    return x < l.x || y < l.y || x > l.x + l.w || y > l.y + l.h;
  }

  /**
   * ¿Hay que acercarse para tocarlo?
   * @returns {'acercate'|'acercateMas'|null} con el Synthi entero a la vista, o ya con la vista ampliada
   */
  _lejos() {
    const caja = this.aro?.caja;
    if (!caja || suelto(this.aro.panel) || !isModoZoom()) return null;
    // Lo mismo con lo que el doble toque decide si acerca o si vuelve
    const nav = window.__synthNavState;
    if (nav.scale / nav.escalaDeEncaje() <= APLANADO.volver) return 'acercate';
    const lado = LADO[clase(this._ahora)][this._dedo ? 'dedo' : 'raton'];
    // Por su tamaño y no por su lado corto: un deslizador es estrecho, pero se coge bien, y más cerca no cabría
    return Math.sqrt(caja.w * caja.h) < PEQUENO * lado || !sePuedeTocar(this.aro.panel) ? 'acercateMas' : null;
  }

  /** «Hazlo por mí»: se acerca y hace lo que falte; los mandos, girando a la vista; las teclas, a su ritmo. */
  async hazlo() {
    const { guia } = this;
    const { paso } = guia;
    const giro = this._moviendo = {};
    const sigue = () => this._moviendo === giro && guia.paso === paso && !guia.fin;
    this.pintar();
    // Ya estaba todo hecho: otra vez lo que se toca, todo seguido, que para eso se ha pedido
    const tocar = guia.cumplido ? metasDe(paso).filter(m => m.pulsa && !vaAparte(m)) : [];
    if (tocar.length && (this._lejos() || this._perdido())) {
      await this.acercar();
      if (!sigue()) return;
    }
    for (const meta of tocar) if (!await this._hacer(meta, sigue)) return;
    // Lo que falte, una por una
    for (let n = tocar.length ? 0 : guia.cumplido ? 1 : metasDe(paso).length; n > 0; n--) {
      const { parte } = guia;
      if (this._lejos() || this._perdido()) {
        await this.acercar();
        if (!sigue()) return;
      }
      if (!await this._hacer(guia.meta, sigue)) return;
      document.dispatchEvent(new CustomEvent('synth:userInteraction'));
      guia.comprobar();
      if (guia.parte === parte) break;
      this._alumbrar();
      this.pintar();
      await espera(ENTRE_MS);
      if (!sigue()) return;
    }
    this._moviendo = null;
    if (flujoDe(guia.meta)) this._verRecorrido();
    this._mirar();
  }

  /** @returns {Promise<boolean>} false si se ha dejado a medias */
  async _hacer(meta, sigue) {
    if (vaAparte(meta)) {
      const desde = this.metas.leer(meta);
      this.metas.bajar({ clave: meta.pulsa });
      return this._hasta(() => this.metas.hecho(meta, desde), sigue, ORDEN_MS);
    }
    if (meta.pulsa) return this._tocar(this.metas.toques(meta), sigue);
    if (meta.marcha) return await this._tocar(this.metas.toques(this.metas.ahora(meta)), sigue) && this._hasta(() => this.metas.hecho(meta), sigue);
    if (seHaceTocando(meta)) return this._grabar(meta, sigue);
    // Al acercarse ya se ha hecho
    if (meta.vista && this.metas.hecho(meta)) return true;
    const hasta = this.metas.destino(meta);
    if (typeof hasta !== 'number') {
      this.metas.hacer(meta);
      return true;
    }
    const mando = this.metas.mando(meta);
    const desde = mando.leer();
    const dura = meta.mover ? JUEGO_MS : GIRO_MS;
    const empieza = performance.now();
    for (let p = 0; p < 1;) {
      await fotograma();
      if (!sigue()) return false;
      p = Math.min(1, (performance.now() - empieza) / dura);
      viniendoDe(TUTORIAL, () => mando.poner(desde + (hasta - desde) * p * p * (3 - 2 * p)));
    }
    return true;
  }

  /** Graba o escribe en el secuenciador como lo haría quien aprende: con lo que vaya tocando, a la vista. */
  async _grabar(meta, sigue) {
    const { metas } = this;
    const empieza = performance.now();
    const quedaTiempo = () => performance.now() - empieza < GRABAR_MS.tope;
    while (!metas.hecho(meta) && quedaTiempo()) {
      this._alumbrar();
      const ahora = metas.ahora(meta);
      if (ahora.pulsa) {
        if (!await this._tocar(metas.toques(ahora), sigue)) return false;
      } else if (ahora.mover) {
        if (!await this._gesto(metas.mando(ahora), sigue)) return false;
      } else if (!await this._hasta(() => metas.hecho(meta), sigue, GRABAR_MS.tope)) return false;
    }
    return sigue();
  }

  /** Lleva un joystick arriba y lo devuelve al centro, las veces que quepan. */
  async _gesto(mando, sigue) {
    const empieza = performance.now();
    for (let t = 0; t < GRABAR_MS.dura;) {
      await fotograma();
      if (!sigue()) return false;
      t = performance.now() - empieza;
      viniendoDe(TUTORIAL, () => mando.poner(Math.sin(Math.PI * Math.min(t, GRABAR_MS.dura) / GRABAR_MS.dura * Math.round(GRABAR_MS.dura / GRABAR_MS.gesto)) ** 2));
    }
    viniendoDe(TUTORIAL, () => mando.poner(0));
    return true;
  }

  /** Espera a que se cumpla: lo del secuenciador lo cuenta el hilo del audio, y tarda un poco. */
  async _hasta(cumple, sigue, tope = 2000) {
    for (const fin = performance.now() + tope; !cumple() && performance.now() < fin;) {
      await espera(MIRAR_MS / 4);
      if (!sigue()) return false;
    }
    return sigue();
  }

  async _tocar(toques, sigue) {
    await this.app.ensureAudio();
    for (const [i, toque] of toques.entries()) {
      if (!sigue()) return false;
      const antes = [...this._tocando].filter(t => !t.sigue);
      if (!toque.ligada) await this._levantar(antes);
      if (!sigue()) return false;
      this.metas.bajar(toque);
      this._tocando.add(toque);
      if (toque.ligada) for (const t of antes) this._subir(t);
      await espera(Math.max(TOQUE_MS, (toque.dura ?? 0) * 1000 + ENTRE_MS));
      if (i === toques.length - 1) await this._levantar([...this._tocando]);
    }
    return sigue();
  }

  /** Suelta lo que se esté tocando, y un respiro para que se oiga que son dos. */
  async _levantar(toques) {
    if (!toques.length) return;
    for (const t of toques) this._subir(t);
    await espera(ENTRE_MS);
  }

  _subir(toque) {
    this._tocando.delete(toque);
    this.metas.subir(toque);
  }

  _pararGiro() {
    this._moviendo = null;
    for (const t of [...this._tocando]) this._subir(t);
  }

  reponer() {
    this.guia.reponer();
    document.dispatchEvent(new CustomEvent('synth:userInteraction'));
  }

  // ─── Lo que se cuenta ──────────────────────────────────────────────────

  /** Lo que estropea el paso o impide oírlo. */
  _avisos() {
    const { guia, app } = this;
    const avisos = [];
    const aviso = (texto, boton) => avisos.push({ texto, clase: 'aviso', boton });
    if (guia.rotos.length) {
      const nombre = ({ id, meta, parte }) => (id ? this._conNumeros(deParte(this.textos.pasos[id].nombre, parte), meta) : ui.loMontado);
      const que = [...new Set(guia.rotos.map(nombre))].join(', ');
      // Si solo es lo de este paso, es que se ha pasado de largo
      const deAhora = !guia.fin && guia.rotos.every(p => p.id === guia.paso.id);
      aviso(poner(deAhora ? ui.pasado : ui.roto, { que }), { texto: ui.reponer, hacer: () => this.reponer() });
    }
    if (this.metas.sinMemoria) aviso(ui.ofof, { texto: ui.alPrincipio, hacer: () => this.metas.bajar({ clave: 'boton/resetSequence' }) });
    else if (!guia.fin && guia.paso.corre && this.metas.parado) aviso(ui.parado, { texto: ui.arrancar, hacer: () => this.metas.bajar({ clave: 'boton/runForward' }) });
    if (!guia.fin && !guia.cumplido && this.metas.marcaDeMas(guia.meta)) aviso(ui.otraMarca, { texto: ui.repetir, hacer: () => this._ir('repetir').catch(e => this._fallo(e)) });
    if (!guia.fin && !guia.cumplido && this.metas.otraNota(guia.meta)) aviso(ui.otraNota, { texto: ui.repetir, hacer: () => this._ir('repetir').catch(e => this._fallo(e)) });
    const otro = guia.pinPerdido();
    if (otro) aviso(poner(ui.otroPin, otro));
    if (this._apagado) aviso(ui.apagado, { texto: ui.encender, hacer: encender });
    else if (!app.engine.dspEnabled) aviso(ui.sinMotor);
    else if (noHayPorDonde(app.engine.audioCtx)) {
      // Lo que solo se lee se lee igual: el aviso, donde haya algo que oír
      if (!guia.fin && !guia.paso.meta.mira) aviso(ui.sinSalida);
    }
    else if (app.engine.muted) {
      aviso(ui.silencio, { texto: ui.quitarSilencio, hacer: () => document.dispatchEvent(new CustomEvent('synth:toggleMute')) });
    }
    const micro = this._sinMicrofono();
    if (micro) {
      const negado = micro === 'negado';
      const texto = this._microPedido ? (negado ? ui.micro.sigueNegado : ui.micro.sigueFalta) : ui.micro[micro];
      aviso(texto, { texto: negado ? ui.micro.pedir : ui.micro.buscar, hacer: () => this._pedirMicrofono().catch(e => this._fallo(e)) });
    }
    return avisos;
  }

  /** Por qué no llega el micrófono, si este tutorial lo usa: 'negado', 'falta' o nada. */
  _sinMicrofono() {
    return !this._apagado && usaMicrofono(this.tutorial) && falloDelMicrofono(this.app);
  }

  /** Vuelve a pedir el micrófono; si llega, se conecta solo (`onMicrophoneGranted`). */
  async _pedirMicrofono() {
    await this.app.audioSettingsModal.pedirMicrofono();
    this._microPedido = true;
    this.pintar();
  }

  /**
   * Los pasos de antes del `i`, con lo que se aprendió en cada uno, y los de después.
   * @param {boolean} [opciones.conActual] el paso `i` se cuenta aparte; si no, va con los de después
   */
  _pasos(i, { conActual = true, hecho = false, rotos = [] } = {}) {
    const { pasos } = this.tutorial;
    const de = ({ id }) => this.textos.pasos[id];
    return {
      antes: pasos.slice(0, i).map(p => ({ id: p.id, titulo: de(p).titulo, texto: de(p).texto ?? loHecho(de(p).hecho, this._sinMicrofono(), ui), roto: rotos.some(r => r.id === p.id) })),
      despues: pasos.slice(conActual ? i + 1 : i).map(p => ({ titulo: de(p).titulo })),
      avance: { hechos: i + (hecho ? 1 : 0), de: pasos.length, ahora: conActual && !hecho ? i : null }
    };
  }

  /** Los números de la fila y la columna los pone la matriz, no el texto. */
  _conNumeros(texto, meta) {
    return pinDe(meta) ? poner(texto, celdaDe(pinDe(meta))) : texto;
  }

  pintar() {
    const { guia, tarjeta, aro } = this;
    if (!guia || !tarjeta) return;
    const salir = { texto: ui.salir, hacer: () => this.salir().catch(e => this._fallo(e)) };
    const ir = (que) => () => this._ir(que).catch(e => this._fallo(e));
    const cabeza = { ante: es.cursos[this.tutorial.curso], nombre: this.textos.titulo };
    const guardar = { texto: ui.guardar, menor: true, hacer: () => this.guardar(), apagado: guia.ocupada };
    if (guia.fin) {
      const { fin } = this.textos;
      const nada = this.eraDeFabrica();
      const acabar = (quedarse) => () => this.acabar(quedarse).catch(e => this._fallo(e));
      tarjeta.pintar({
        ...cabeza, ...this._pasos(guia.pasos, { conActual: false }), fin: true,
        paso: poner(ui.todos, { de: guia.pasos }), titulo: fin.titulo, hecho: true,
        parrafos: [...this._avisos(), { texto: fin.texto }, ...(fin.dato ? [{ texto: fin.dato, clase: 'dato' }] : []), ...this._fuentes(), ...this._enlaces(this.tutorial, ui.saberMas)],
        botones: this._soloMira ? [{ texto: ui.verTodos, hacer: () => this.otro().catch(e => this._fallo(e)), principal: true }, { texto: ui.acabar, hacer: acabar(false) },
          { texto: ui.atras, hacer: ir('atras'), menor: true }] : [
          { texto: nada ? ui.seguir : ui.quedarme, hacer: acabar(true), principal: nada },
          { texto: nada ? ui.dejarDeFabrica : ui.recuperar, hacer: acabar(false), principal: !nada },
          { texto: ui.atras, hacer: ir('atras'), menor: true },
          { texto: ui.verTodos, hacer: () => this.otro().catch(e => this._fallo(e)), menor: true },
          guardar
        ]
      });
      return;
    }
    if (this._apagado) {
      tarjeta.pintar({
        ...cabeza, ...this._pasos(guia.i, { conActual: false, rotos: guia.rotos }), salir, paso: ui.antesDeEmpezar, titulo: ui.llave,
        parrafos: [{ texto: ui.llaveTexto[this._dedo ? 'dedo' : 'raton'] }],
        botones: [{ texto: ui.hazlo, hacer: encender }]
      });
      return;
    }
    const { paso, meta, parte } = guia;
    const t = this.textos.pasos[paso.id];
    const partes = guia.metasDelPaso.length;
    const hecho = guia.cumplido;
    const parado = guia.ocupada || !!this._moviendo;
    aro?.poner(hecho && !paso.meta.mira ? 'hecho' : 'pide');
    const como = this._dedo ? 'dedo' : 'raton';
    const lejos = this._lejos();
    const { mira } = paso.meta;
    const parrafos = mira ? [{ texto: t.texto }]
      : guia.comparando ? [{ texto: ui.oyesAntes }]
        : hecho ? [{ texto: loHecho(t.hecho, this._sinMicrofono(), ui), clase: 'hecho' }]
          // De lejos, dónde está y cómo acercarse; lo que hay que hacer, cuando ya se ve
          : lejos ? [{ texto: deParte(t.donde, parte) }, { texto: ui[lejos][como], clase: 'acercate' }]
            : [{ texto: this._conNumeros(deParte(t[como], parte), meta) }];
    // Lo que hay que arreglar va delante, y sin el dato: en un móvil apaisado no cabe todo
    const avisos = this._avisos();
    if (hecho && paso.dibujo && !guia.comparando) parrafos.push({ dibujo: paso.dibujo, pie: t.pie });
    if (hecho && t.dato && !avisos.length) parrafos.push({ texto: t.dato, clase: 'dato' });
    if (hecho) parrafos.push(...this._enlaces(paso));
    // «Hazlo por mí» no hace falta en lo que solo se mira, ni en lo hecho si se puede comparar
    const primero = mira ? { texto: ui.acercame, hacer: () => this.acercar(), apagado: parado || !lejos }
      : hecho && paso.compara ? { texto: guia.comparando ? t.ahora : t.antes, hacer: () => guia.comparar(), apagado: parado }
        : { texto: ui.hazlo, hacer: () => this.hazlo().catch(e => this._fallo(e)), apagado: parado || (hecho && !(meta.mover || (meta.pulsa && !vaAparte(meta)))) };
    const quedan = guia.pasos - guia.i - 1;
    tarjeta.pintar({
      lectura: !!mira && !!this.tutorial.enlaces && this.tutorial.curso === 'historia',
      ...cabeza, ...this._pasos(guia.i, { hecho: hecho && !mira, rotos: guia.rotos }),
      paso: poner(ui.paso, { n: guia.i + 1, de: guia.pasos }), n: guia.i + 1, hecho: hecho && !mira, salir,
      titulo: partes > 1 && !hecho ? poner(ui.parte, { titulo: t.titulo, n: parte + 1, de: partes }) : t.titulo,
      quedan: quedan > 1 ? poner(ui.quedan, { n: quedan }) : quedan ? ui.quedaUno : ui.ultimo,
      parrafos: [...avisos, ...parrafos],
      botones: [
        primero,
        { texto: ui.siguiente, principal: true, hacer: ir('siguiente'), apagado: parado || !hecho },
        { texto: ui.atras, menor: true, hacer: ir('atras'), apagado: parado || guia.i === 0 },
        ...(mira ? [] : [{ texto: ui.repetir, menor: true, hacer: ir('repetir'), apagado: parado }]),
        ...(this._soloMira ? [] : [guardar]),
        ...(this._perdido() ? [{ texto: ui.dondeEsta, menor: true, hacer: () => this.orientar() }] : [])
      ]
    });
  }
}
