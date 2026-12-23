/**
 * Un tutorial en marcha sobre el Synthi de verdad: junta la guía (qué paso, si está hecho), el aro, la
 * tarjeta, la vista y la memoria. Se carga al pedir uno (tutoriales/entrada.js). Diseño: /TUTORIALES.md.
 *
 * Mientras dura, el autoguardado está en pausa y lo que había está en una copia aparte. No se bloquea nada:
 * se puede tocar todo.
 *
 * @module tutoriales
 */

import { createLogger } from '../utils/logger.js';
import { sessionManager } from '../state/sessionManager.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { completarConFabrica } from '../stateSerializer.js';
import { showToast } from '../ui/toast.js';
import { ConfirmDialog } from '../ui/confirmDialog.js';
import { hibridaEnMovimiento } from '../ui/vistaHibrida.js';
import { isPipped, focusPip, openPip, closePip } from '../ui/pipManager.js';
import { isModoZoom, isAplanadoEnTransicion } from '../utils/muebleState.js';
import { APLANADO } from '../utils/muebleGeometry.js';
import { ponerLibre } from '../navigation/detalle.js';
import { TUTORIALES, tutorialDe } from './catalogo.js';
import { Metas, celdaDe } from './metas.js';
import { Guia } from './guia.js';
import { Aro } from './aro.js';
import { Tarjeta } from './tarjeta.js';
import { leerCopia, guardarCopia, borrarCopia, progresoDe, guardarProgreso } from './memoria.js';
import es from './textos/es.js';

const log = createLogger('Tutoriales');
const ui = es.ui;

/** Cada cuánto se mira si el paso está hecho (ms). */
const MIRAR_MS = 200;
/** Lo que tarda la vista en llegar, y «Hazlo por mí» en mover un mando (ms). */
const VIAJE_MS = 900;
const GIRO_MS = 700;
const JUEGO_MS = 1800;
/** Lo menos que ha de medir lo que hay que tocar, de cerca: con ratón y con el dedo (px). */
const LADO = { mando: { raton: 28, dedo: 40 }, pin: { raton: 7, dedo: 20 } };
/** Con la vista ampliada, por debajo de esta parte de `LADO` aún hay que acercarse más. */
const PEQUENO = 0.6;
/** Lo más que se espera a que la vista llegue (ms). */
const LLEGAR_MS = 6000;

const poner = (texto, datos) => texto.replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? `{${k}}`);
const fotograma = () => new Promise(r => requestAnimationFrame(r));

let sesion = null;

/** Abre un tutorial por su portada. Si ya hay uno en marcha, se queda ese. */
export function abrir(app, id = TUTORIALES[0].id) {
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
    this.metas = new Metas(app);
    this.guia = null;
    this.copia = null;
    this.enMarcha = false;
    this.tarjeta = null;
    this.aro = null;
    this._moviendo = null;
    this._abiertos = new Set();
    this._dedo = !!window.matchMedia?.('(pointer: coarse)').matches;
    this._soltar = [];
    // El Synthi de fábrica, también con el secuenciador en blanco
    const { modules } = app._estadoDeFabrica;
    this.fabrica = { ...app._estadoDeFabrica, modules: { ...modules, sequencer: { ...modules.sequencer, memoria: '' } } };
  }

  // ─── Portada, empezar y acabar ─────────────────────────────────────────

  portada() {
    this.tarjeta ??= new Tarjeta(ui);
    const { textos, tutorial } = this;
    const enSala = (this.app.sala?.estado ?? 'fuera') !== 'fuera';
    const progreso = progresoDe(tutorial.id);
    const n = tutorial.pasos.findIndex(p => p.id === progreso.paso) + 1;
    const parrafos = enSala ? [{ texto: ui.enSala, clase: 'aviso' }]
      : [{ texto: textos.portada }, { texto: textos.aviso, clase: 'dato' }];
    if (n && !enSala) parrafos.push({ texto: poner(ui.aMedias, { n, de: tutorial.pasos.length }) });
    const botones = enSala ? [{ texto: ui.salirDeSala, principal: true, hacer: () => {
      document.dispatchEvent(new CustomEvent('sala:salir'));
      document.addEventListener('sala:estado', () => { if (!this.enMarcha) this.portada(); }, { once: true });
    } }] : n ? [
      { texto: ui.deNuevo, hacer: () => this._arrancar(null) },
      { texto: ui.continuar, principal: true, hacer: () => this._arrancar(progreso) }
    ] : [{ texto: ui.empezar, principal: true, hacer: () => this._arrancar(null) }];
    this.tarjeta.pintar({
      portada: true, ante: poner(ui.minutos, { n: tutorial.minutos }), nombre: textos.titulo, parrafos, botones,
      ...this._pasos(Math.max(0, n - 1), { conActual: false }), rotulo: ui.vasAHacer,
      salir: { texto: ui.ahoraNo, hacer: () => this.quitar() }
    });
  }

  /** Guarda lo que hay y empieza. */
  _arrancar(progreso) {
    if (this.enMarcha) return;
    if ((this.app.sala?.estado ?? 'fuera') !== 'fuera') { this.portada(); return; }
    this.copia = {
      tutorial: this.tutorial.id, estado: this.app._serializeCurrentState(), sucio: sessionManager.isDirty(), fecha: Date.now()
    };
    if (!guardarCopia(this.copia)) showToast(ui.sinCopia, { level: 'warning', duration: 7000 });
    this.empezar(progreso).catch(e => this._fallo(e));
  }

  /** @param {object|null} progreso de otro día, para seguirlo */
  async empezar(progreso) {
    this.enMarcha = true;
    sessionManager.pausar(true);
    // Sus halos de color competirían con el aro
    this.app._signalFlowHighlighter?.pausar(true);
    this._soltar.push(() => this.app._signalFlowHighlighter?.pausar(false));
    this.tarjeta ??= new Tarjeta(ui);
    this.aro = new Aro();
    this._soltar.push(() => ponerLibre(null));
    this.guia = new Guia({
      tutorial: this.tutorial,
      metas: this.metas,
      fabrica: this.fabrica,
      leer: () => this.app._serializeCurrentState(),
      poner: (estado) => this._aplicar(estado),
      alCambiar: () => this.pintar()
    });
    this._escuchar();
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
    oir(window, 'pointerdown', (e) => {
      const dedo = e.pointerType === 'touch';
      if (dedo === this._dedo) return;
      this._dedo = dedo;
      this.pintar();
    }, { capture: true, passive: true });
    oir(window, 'resize', () => this._libre());
    oir(document, 'visibilitychange', () => { if (document.visibilityState === 'hidden') this._recordar(); });
    oir(window, 'pagehide', () => this._recordar());
    // Entrar en una sala compartiría lo del tutorial. En captura: antes que quien abre el diálogo
    oir(window, 'sala:abrir', (e) => {
      e.stopPropagation();
      showToast(ui.salaNo, { duration: 4000 });
    }, { capture: true });
  }

  async _aplicar(estado) {
    await this.app._applyPatch(completarConFabrica(estado, this.fabrica), { soloDiferencias: true });
  }

  /** Vuelve a poner lo que había antes del tutorial y se cierra. */
  async devolver() {
    const { copia } = this;
    this.enMarcha = true;
    sessionManager.pausar(true);
    await this._aplicar(copia.estado);
    this._cerrar(copia.sucio || !this.eraDeFabrica());
    showToast(ui.recuperado, { duration: 3500 });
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

  /** Se deja a mitad. */
  async salir() {
    this._pararGiro();
    if (!this.guia || this.guia.ocupada) return;
    this._recordar();
    const n = this.guia.i + 1;
    await this.devolver();
    showToast(`${ui.recuperado} ${poner(ui.guardado, { n })}`, { duration: 6000 });
  }

  /** Se ha acabado: volver a lo de antes o quedarse con lo hecho. */
  async acabar(quedarse) {
    guardarProgreso(this.tutorial.id, { hecho: Date.now() });
    if (quedarse) this._cerrar(true);
    else await this.devolver();
  }

  quitar() {
    this._pararGiro();
    for (const f of this._soltar.splice(0)) f();
    this.tarjeta?.quitar();
    this.aro?.quitar();
    for (const id of this._abiertos) if (isPipped(id)) closePip(id);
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
    const antes = this.guia.cumplido;
    this.guia.comprobar();
    if (this.guia.cumplido && !antes) this._recordar();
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
    if (this.guia.fin) {
      this.aro.senalar(null);
      this.pintar();
      return;
    }
    const { meta } = this.guia.paso;
    if (meta.pin) {
      const p = celdaDe(meta.pin);
      this.aro.senalar({
        panel: p.panel, celda: this.metas.matriz(p.matriz).celdaEnPanel(p.r, p.c),
        fila: poner(ui.fila, { n: p.fila }), columna: poner(ui.columna, { n: p.columna })
      });
    } else {
      const clave = this.metas.clave(meta);
      const el = this.metas.mando(meta).el();
      this.aro.senalar({ panel: el.closest('.panel').id, el, clave });
    }
    this.pintar();
    this.orientar();
  }

  /**
   * El Synthi entero, con lo que hay que tocar brillando en su sitio: así se aprende dónde está cada cosa, y
   * acercarse es cosa de quien aprende (Carlos, 23-dic-2026). En el modo Ventanas no hay a qué acercarse: su
   * ventana, delante.
   */
  orientar() {
    const { panel } = this.aro;
    if (!panel) return;
    if (isPipped(panel) || !isModoZoom()) {
      this.acercar();
      return;
    }
    this._libre();
    window.__synthAnimateToPanel(null, VIAJE_MS);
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
    if (isPipped(panel) || !isModoZoom()) {
      if (!isPipped(panel)) {
        openPip(panel);
        this._abiertos.add(panel);
        this.aro.seguir();
      }
      focusPip(panel);
      return;
    }
    // Aplanándose, el pupitre no se puede medir
    while (isAplanadoEnTransicion()) await fotograma();
    if (paso !== this.guia?.paso || !this.enMarcha) return;
    const zona = this.aro.zona();
    if (!zona) return;
    const libre = this._libre();
    const lado = LADO[paso.meta.pin ? 'pin' : 'mando'][this._dedo ? 'dedo' : 'raton'];
    window.__synthAnimateToPanel(panel, VIAJE_MS, { zona, lado, libre });
    // Y a que llegue: lo que se haga se ha de ver
    const tope = performance.now() + LLEGAR_MS;
    const llega = performance.now() + VIAJE_MS;
    do await fotograma();
    while (performance.now() < llega || (performance.now() < tope && (hibridaEnMovimiento() || isAplanadoEnTransicion())));
  }

  /** ¿Se ha ido de la vista, o lo tapa la tarjeta? */
  _perdido() {
    const caja = this.aro?.caja;
    if (!caja || isPipped(this.aro.panel)) return false;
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
    if (!caja || isPipped(this.aro.panel) || !isModoZoom()) return null;
    // Lo mismo con lo que el doble toque decide si acerca o si vuelve
    const nav = window.__synthNavState;
    if (nav.scale / nav.escalaDeEncaje() <= APLANADO.volver) return 'acercate';
    const lado = LADO[this.guia.paso.meta.pin ? 'pin' : 'mando'][this._dedo ? 'dedo' : 'raton'];
    // Por su tamaño y no por su lado corto: un deslizador es estrecho, pero se coge bien, y más cerca no cabría
    return Math.sqrt(caja.w * caja.h) < PEQUENO * lado ? 'acercateMas' : null;
  }

  /** «Hazlo por mí»: se acerca y lo hace; los mandos, girando a la vista; lo demás, de golpe. */
  async hazlo() {
    const { meta } = this.guia.paso;
    const giro = this._moviendo = {};
    this.pintar();
    if (this._lejos() || this._perdido()) {
      await this.acercar();
      if (this._moviendo !== giro) return;
    }
    const hasta = this.metas.destino(meta);
    if (typeof hasta === 'number') {
      const mando = this.metas.mando(meta);
      const desde = mando.leer();
      const dura = meta.mover ? JUEGO_MS : GIRO_MS;
      const empieza = performance.now();
      for (let p = 0; p < 1;) {
        await fotograma();
        if (this._moviendo !== giro) return;
        p = Math.min(1, (performance.now() - empieza) / dura);
        mando.poner(desde + (hasta - desde) * p * p * (3 - 2 * p));
      }
      this._moviendo = null;
    } else {
      this._moviendo = null;
      this.metas.hacer(meta);
    }
    document.dispatchEvent(new CustomEvent('synth:userInteraction'));
  }

  _pararGiro() {
    this._moviendo = null;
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
      const que = guia.rotos.map(p => this._conNumeros(this.textos.pasos[p.id].nombre, p.meta)).join(', ');
      aviso(poner(ui.roto, { que }), { texto: ui.reponer, hacer: () => this.reponer() });
    }
    const otro = guia.pinPerdido();
    if (otro) aviso(poner(ui.otroPin, otro));
    if (!app.engine.dspEnabled) aviso(ui.sinMotor);
    else if (app.engine.muted) {
      aviso(ui.silencio, { texto: ui.quitarSilencio, hacer: () => document.dispatchEvent(new CustomEvent('synth:toggleMute')) });
    }
    return avisos;
  }

  /**
   * Los pasos de antes del `i`, con lo que se aprendió en cada uno, y los de después.
   * @param {boolean} [opciones.conActual] el paso `i` se cuenta aparte; si no, va con los de después
   */
  _pasos(i, { conActual = true, hecho = false, rotos = [] } = {}) {
    const { pasos } = this.tutorial;
    const de = ({ id }) => this.textos.pasos[id];
    return {
      antes: pasos.slice(0, i).map(p => ({ id: p.id, titulo: de(p).titulo, texto: de(p).hecho, roto: rotos.includes(p) })),
      despues: pasos.slice(conActual ? i + 1 : i).map(p => ({ titulo: de(p).titulo })),
      avance: { hechos: i + (hecho ? 1 : 0), de: pasos.length, ahora: conActual && !hecho ? i : null }
    };
  }

  /** Los números de la fila y la columna los pone la matriz, no el texto. */
  _conNumeros(texto, meta) {
    return meta.pin ? poner(texto, celdaDe(meta.pin)) : texto;
  }

  pintar() {
    const { guia, tarjeta, aro } = this;
    if (!guia || !tarjeta) return;
    const salir = { texto: ui.salir, hacer: () => this.salir().catch(e => this._fallo(e)) };
    const ir = (que) => () => this._ir(que).catch(e => this._fallo(e));
    const cabeza = { ante: ui.tarjeta, nombre: this.textos.titulo };
    if (guia.fin) {
      const { fin } = this.textos;
      const nada = this.eraDeFabrica();
      const acabar = (quedarse) => () => this.acabar(quedarse).catch(e => this._fallo(e));
      tarjeta.pintar({
        ...cabeza, ...this._pasos(guia.pasos, { conActual: false }), fin: true,
        paso: poner(ui.todos, { de: guia.pasos }), titulo: fin.titulo, hecho: true,
        parrafos: [...this._avisos(), { texto: fin.texto }, { texto: fin.dato, clase: 'dato' }],
        botones: [
          { texto: nada ? ui.seguir : ui.quedarme, hacer: acabar(true), principal: nada },
          { texto: nada ? ui.dejarDeFabrica : ui.recuperar, hacer: acabar(false), principal: !nada },
          { texto: ui.atras, hacer: ir('atras'), menor: true }
        ]
      });
      return;
    }
    const { paso } = guia;
    const t = this.textos.pasos[paso.id];
    const hecho = guia.cumplido;
    const parado = guia.ocupada || !!this._moviendo;
    aro?.poner(hecho ? 'hecho' : 'pide');
    const como = this._dedo ? 'dedo' : 'raton';
    const lejos = this._lejos();
    const parrafos = hecho ? [{ texto: t.hecho, clase: 'hecho' }]
      // De lejos, dónde está y cómo acercarse; lo que hay que hacer, cuando ya se ve
      : lejos ? [{ texto: t.donde }, { texto: ui[lejos][como], clase: 'acercate' }]
        : [{ texto: this._conNumeros(t[como], paso.meta) }];
    // Lo que hay que arreglar va delante, y sin el dato: en un móvil apaisado no cabe todo
    const avisos = this._avisos();
    if (hecho && t.dato && !avisos.length) parrafos.push({ texto: t.dato, clase: 'dato' });
    const quedan = guia.pasos - guia.i - 1;
    tarjeta.pintar({
      ...cabeza, ...this._pasos(guia.i, { hecho, rotos: guia.rotos }),
      paso: poner(ui.paso, { n: guia.i + 1, de: guia.pasos }), n: guia.i + 1, titulo: t.titulo, hecho, salir,
      quedan: quedan > 1 ? poner(ui.quedan, { n: quedan }) : quedan ? ui.quedaUno : ui.ultimo,
      parrafos: [...avisos, ...parrafos],
      botones: [
        { texto: ui.hazlo, hacer: () => this.hazlo().catch(e => this._fallo(e)), apagado: parado || (hecho && !paso.meta.mover) },
        { texto: ui.siguiente, principal: true, hacer: ir('siguiente'), apagado: parado || !hecho },
        { texto: ui.atras, menor: true, hacer: ir('atras'), apagado: parado || guia.i === 0 },
        { texto: ui.repetir, menor: true, hacer: ir('repetir'), apagado: parado },
        ...(this._perdido() ? [{ texto: ui.dondeEsta, menor: true, hacer: () => this.orientar() }] : [])
      ]
    });
  }
}
