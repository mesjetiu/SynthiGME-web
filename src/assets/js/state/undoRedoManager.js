// ═══════════════════════════════════════════════════════════════════════════
// UndoRedoManager - Deshacer/Rehacer basado en snapshots del estado completo
// ═══════════════════════════════════════════════════════════════════════════
//
// Captura el estado completo del sintetizador al finalizar cada gesto del
// usuario (pointerup/click). Los estados intermedios durante un arrastre
// se ignoran: solo se guarda el estado previo al gesto y el posterior.
//
// Estrategia:
//   - Al iniciar un gesto (pointerdown) se captura el estado "antes"
//   - Al finalizar el gesto (synth:userInteraction) se empuja el snapshot
//     previo a la pila de undo
//   - Undo restaura el snapshot anterior y mueve el actual a redo
//   - Redo restaura el snapshot siguiente y mueve el actual a undo
//
// Lo que llega por OSC o MIDI viene en rampas de cientos de mensajes, y no hay un
// «soltar» que diga dónde acaban: se apunta un solo paso, al callarse.
//
// Las fotos no llevan la grabación del secuenciador: deshacer un mando no ha de
// borrar lo grabado después. Los pasos que sí la cambian (abrir un sonido de
// ejemplo, con `registrar`) la guardan aparte, y solo se repone al cruzarlos.
//
// Lo que no es del Synthi sino de la instalación (a qué canal de la tarjeta va un enchufe) no está en
// ninguna foto: su paso lleva escrito cómo se deshace y cómo se rehace (`apuntarAccion`).
//
// ═══════════════════════════════════════════════════════════════════════════

import { createLogger } from '../utils/logger.js';

const log = createLogger('UndoRedo');

/** Máximo de estados en el historial (evita consumo excesivo de memoria) */
const MAX_HISTORY = 50;

/** Silencio con el que se da por acabado lo que llega por OSC o MIDI */
const CALMA_MS = 500;

/**
 * Comparación rápida de dos snapshots serializados.
 * Usa JSON.stringify para comparar (los objetos son puros datos).
 */
function snapshotsEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

export class UndoRedoManager {
  constructor() {
    /** @type {Array<{foto: string, aparte?: *}>} Pila de undo (la foto, en JSON para eficiencia) */
    this._undoStack = [];
    
    /** @type {Array<{foto: string, aparte?: *}>} Pila de redo */
    this._redoStack = [];
    
    /** Pasos que se han salido por abajo, por viejos: no se pueden deshacer, pero tampoco se han deshecho */
    this._caidos = new WeakSet();
    
    /** @type {string|null} Snapshot actual (JSON) - estado base de referencia */
    this._currentSnapshot = null;
    
    /** @type {Function|null} Callback para serializar el estado completo */
    this._serializeFn = null;
    
    /** @type {Function|null} Callback para aplicar un estado completo */
    this._applyFn = null;
    
    /** @type {Function|null} Lo que no va en las fotos y sí en los pasos de registrar() */
    this._leerAparte = null;
    
    /** @type {boolean} True mientras se aplica un undo/redo (evita re-captura) */
    this._applying = false;
    
    /** @type {string|null} Foto que se aplicará al acabar la que está en marcha */
    this._porAplicar = null;
    
    /** Lo de aparte que se repondrá con ella */
    this._aparte = undefined;
    
    /** @type {Map<string, (estado: object) => void>} Cambios de otros aparatos por incorporar */
    this._ajenos = new Map();
    
    /** True mientras se aplica un mensaje de OSC o MIDI */
    this._deFuera = false;
    
    /** Espera a que se callen; null si no hay nada de fuera por apuntar */
    this._espera = null;
    
    /** @type {string|null} Cómo estaba todo al empezar el gesto de aquí que ha caído en medio */
    this._antesDelGesto = null;
    
    /** @type {Function|null} Se llama al apuntar un cambio llegado de fuera */
    this.alCambiarDeFuera = null;
    
    /** @type {Set<Function>} Listeners de cambio de estado */
    this._listeners = new Set();
  }
  
  /**
   * Configura las funciones de serialización y aplicación.
   * @param {Function} serializeFn - () => Object (estado actual del synth)
   * @param {Function} applyFn - (Object, aparte?) => void (aplica un estado)
   * @param {Function} [leerAparte] - () => * (lo que solo guardan los pasos de registrar)
   */
  init(serializeFn, applyFn, leerAparte = null) {
    this._serializeFn = serializeFn;
    this._applyFn = applyFn;
    this._leerAparte = leerAparte;
    
    // Capturar estado inicial como referencia
    this._captureCurrentAsBase();
    
    log.info('Inicializado con estado base');
  }
  
  /**
   * Captura el estado actual como base de referencia.
   * Se llama al inicializar y después de cargar un patch.
   */
  _captureCurrentAsBase() {
    if (!this._serializeFn) return;
    try {
      this._currentSnapshot = JSON.stringify(this._serializeFn());
    } catch (e) {
      log.error('Error capturando estado base:', e);
    }
  }
  
  /**
   * Un cambio que no ha hecho quien está aquí, sino otro aparato de la sala.
   * Se incorpora a todas las fotos del historial: así deshacer quita lo de uno
   * y no lo que han tocado los demás entretanto.
   * @param {string} clave - qué mando es; solo cuenta su último cambio
   * @param {(estado: object) => void} poner - lo aplica a un estado serializado
   * @param {object|null} [tras] - un paso de registrar(): lo de antes de él, y él, se quedan como están
   */
  registrarAjeno(clave, poner, tras = null) {
    this._ajenos.set(clave, { poner, tras });
  }
  
  /** Se hace al usar el historial, no con cada cambio: son hasta 100 fotos. */
  _incorporarAjenos() {
    if (!this._ajenos.size) return;
    const cambios = [...this._ajenos.values()];
    this._ajenos.clear();
    const incorporar = (json, i = Infinity) => {
      const suyos = cambios.filter(({ tras }) => i > this._undoStack.indexOf(tras));
      if (!suyos.length) return json;
      const estado = JSON.parse(json);
      for (const { poner } of suyos) poner(estado);
      return JSON.stringify(estado);
    };
    this._undoStack.forEach((paso, i) => { paso.foto = incorporar(paso.foto, i); });
    this._redoStack.forEach((paso) => { paso.foto = incorporar(paso.foto); });
    if (this._currentSnapshot) this._currentSnapshot = incorporar(this._currentSnapshot);
    if (this._antesDelGesto) this._antesDelGesto = incorporar(this._antesDelGesto);
    for (const pila of [this._undoStack, this._redoStack]) this._quitarPasosVacios(pila);
  }
  
  /** Los pasos que ya no cambian nada: deshacerlos sería una pulsación que no hace nada. */
  _quitarPasosVacios(pila) {
    for (let i = pila.length - 1; i >= 0; i--) {
      const despues = i === pila.length - 1 ? this._currentSnapshot : pila[i + 1].foto;
      if (pila[i].aparte === undefined && !pila[i].accion && pila[i].foto === despues) pila.splice(i, 1);
    }
  }
  
  /**
   * Lo que al final no ha podido ser (un pin que no se conecta): se quita ya de
   * todo el historial, con el paso que lo puso.
   * @param {string} clave
   * @param {(estado: object) => void} poner
   */
  corregir(clave, poner) {
    this.registrarAjeno(clave, poner);
    if (this._applying) return;
    this._incorporarAjenos();
    this._notifyListeners();
  }
  
  /**
   * Llamar cuando el usuario completa un gesto (synth:userInteraction).
   * Compara con el snapshot base y, si hay cambio, empuja a undo.
   */
  commitInteraction() {
    // El aviso de un mando que ha movido un mensaje: lo apunta deFuera()
    if (this._applying || this._deFuera) return;
    if (!this._serializeFn) return;
    
    try {
      this._incorporarAjenos();
      // Lo que llegó de fuera antes de este gesto es un paso, y el gesto otro
      if (this._antesDelGesto) this._apuntar(this._antesDelGesto);
      this._apuntar(JSON.stringify(this._serializeFn()));
      this._yaEstaApuntado();
      this._notifyListeners();
    } catch (e) {
      log.error('Error registrando interacción:', e);
    }
  }
  
  /** Un paso, si es que algo ha cambiado. */
  _apuntar(foto) {
    if (this._currentSnapshot && this._currentSnapshot !== foto) {
      this._empujar({ foto: this._currentSnapshot });
      log.info(`Cambio registrado (undo: ${this._undoStack.length})`);
    }
    this._currentSnapshot = foto;
  }
  
  /**
   * Aplica un mensaje de OSC o MIDI. Los que vienen seguidos son un solo paso,
   * que se apunta cuando se callan.
   * @param {() => void} aplicar
   */
  deFuera(aplicar) {
    this._deFuera = true;
    try {
      aplicar();
    } finally {
      this._deFuera = false;
      if (this._serializeFn && !this._applying) {
        clearTimeout(this._espera);
        this._espera = setTimeout(() => this._cerrarLoDeFuera(), CALMA_MS);
      }
    }
  }
  
  _cerrarLoDeFuera() {
    if (this._espera === null) return;
    this._yaEstaApuntado();
    if (this._applying) return;
    const antes = this._currentSnapshot;
    this.commitInteraction();
    if (this._currentSnapshot !== antes) this.alCambiarDeFuera?.();
  }
  
  _yaEstaApuntado() {
    clearTimeout(this._espera);
    this._espera = null;
    this._antesDelGesto = null;
  }
  
  /** Aquí se pone la mano en algo (puntero o tecla), con mensajes todavía llegando. */
  empiezaGesto() {
    if (this._espera === null || this._applying) return;
    this._antesDelGesto = JSON.stringify(this._serializeFn());
  }
  
  /** El estado previo, a undo; y lo que se podía rehacer se pierde: es otra rama. */
  _empujar(paso) {
    this._undoStack.push(paso);
    if (this._undoStack.length > MAX_HISTORY) this._caidos.add(this._undoStack.shift());
    this._redoStack.length = 0;
  }
  
  /**
   * Un cambio grande que se hace de una vez, y que toca también lo que no va en las fotos. Es un solo paso.
   * @param {() => Promise<void>} cambio
   * @returns {Promise<object|null>} el paso, para volverA(); null si no se ha podido apuntar
   */
  async registrar(cambio) {
    if (this._applying || !this._serializeFn) {
      await cambio();
      return null;
    }
    this.commitInteraction();
    const paso = { foto: this._currentSnapshot, aparte: this._leerAparte?.() };
    this._applying = true;
    try {
      await cambio();
    } finally {
      this._applying = false;
      this._empujar(paso);
      this._captureCurrentAsBase();
      this._notifyListeners();
    }
    return paso;
  }
  
  /**
   * Un cambio que no es de quien está aquí, y que mueve los mandos como si los girara alguien: no se apunta nada.
   * @param {() => Promise<void>} cambio
   */
  async sinApuntar(cambio) {
    if (this._applying) return cambio();
    this._applying = true;
    try {
      return await cambio();
    } finally {
      this._applying = false;
    }
  }
  
  /**
   * Un cambio ya hecho que no sale en las fotos.
   * @param {{deshacer: () => void, rehacer: () => void}} accion
   */
  apuntarAccion(accion) {
    if (!this._serializeFn) return;
    this.commitInteraction();
    this._empujar({ foto: this._currentSnapshot, accion });
    this._notifyListeners();
  }
  
  /** ¿Se puede volver todavía a lo de antes de ese paso? */
  sigue(paso) {
    return this._undoStack.includes(paso);
  }
  
  /** ¿Se ha vuelto a lo de antes de ese paso, o se ha empezado de nuevo? */
  deshecho(paso) {
    return !this.sigue(paso) && !this._caidos.has(paso);
  }
  
  /** Deshace hasta dejarlo como antes de ese paso. */
  volverA(paso) {
    let algo = false;
    while (this.sigue(paso)) algo = this.undo() || algo;
    return algo;
  }
  
  /**
   * Deshace el último cambio.
   * @returns {boolean} true si se deshizo algo
   */
  undo() {
    this._cerrarLoDeFuera();
    if (!this._applying) this._incorporarAjenos();
    if (!this.canUndo) return false;
    return this._mover(this._undoStack, this._redoStack, 'Undo');
  }
  
  /**
   * Rehace el último cambio deshecho.
   * @returns {boolean} true si se rehizo algo
   */
  redo() {
    this._cerrarLoDeFuera();
    if (!this._applying) this._incorporarAjenos();
    if (!this.canRedo) return false;
    return this._mover(this._redoStack, this._undoStack, 'Redo');
  }
  
  /** Pasa la foto actual a una pila y aplica la última de la otra. */
  _mover(desde, hacia, nombre) {
    if (!this._applyFn) return false;
    const { foto, aparte, accion } = desde.pop();
    if (accion) {
      hacia.push({ foto: this._currentSnapshot, accion });
      this._currentSnapshot = foto;
      try {
        accion[desde === this._undoStack ? 'deshacer' : 'rehacer']();
      } catch (e) {
        log.error(`${nombre}: no se ha podido`, e);
      }
      this._notifyListeners();
      return true;
    }
    if (aparte === undefined) hacia.push({ foto: this._currentSnapshot });
    else {
      hacia.push({ foto: this._currentSnapshot, aparte: this._leerAparte?.() });
      this._aparte = aparte;
    }
    this._currentSnapshot = foto;
    const ok = this._aplicar(this._currentSnapshot);
    if (ok) log.info(`${nombre} aplicado (undo: ${this._undoStack.length}, redo: ${this._redoStack.length})`);
    this._notifyListeners();
    return ok;
  }
  
  /**
   * Aplica una foto. Puede ser asíncrono (espera al audio), y los mandos que se
   * mueven avisan como si los girara alguien: hasta que acabe no se apunta nada.
   * Si mientras tanto se pide otra, al acabar se aplica la última pedida.
   * @returns {boolean} false si ha fallado al empezar
   */
  _aplicar(foto) {
    this._porAplicar = foto;
    if (this._applying) return true;
    this._applying = true;
    const fallo = (e) => log.error('Error al aplicar una foto del historial:', e);
    const seguir = () => {
      while (this._porAplicar !== null) {
        const estado = JSON.parse(this._porAplicar);
        const aparte = this._aparte;
        this._porAplicar = null;
        this._aparte = undefined;
        const r = this._applyFn(estado, aparte);
        if (typeof r?.then === 'function') {
          r.then(null, fallo).then(seguir).catch((e) => { fallo(e); this._applying = false; });
          return;
        }
      }
      this._applying = false;
    };
    try {
      seguir();
      return true;
    } catch (e) {
      fallo(e);
      this._applying = false;
      return false;
    }
  }
  
  /** @returns {boolean} true si hay acciones para deshacer */
  get canUndo() {
    return this._undoStack.length > 0;
  }
  
  /** @returns {boolean} true si hay acciones para rehacer */
  get canRedo() {
    return this._redoStack.length > 0;
  }
  
  /** @returns {number} Cantidad de estados en undo */
  get undoCount() {
    return this._undoStack.length;
  }
  
  /** @returns {number} Cantidad de estados en redo */
  get redoCount() {
    return this._redoStack.length;
  }
  
  /**
   * Limpia todo el historial. Se llama al cargar un patch o resetear.
   */
  clear() {
    this._undoStack.length = 0;
    this._redoStack.length = 0;
    this._caidos = new WeakSet();
    this._ajenos.clear();
    this._yaEstaApuntado();
    this._captureCurrentAsBase();
    this._notifyListeners();
    log.info('Historial limpiado');
  }
  
  /**
   * Suscribirse a cambios en la disponibilidad de undo/redo.
   * @param {Function} callback - (canUndo, canRedo) => void
   * @returns {Function} Función para desuscribirse
   */
  onChange(callback) {
    this._listeners.add(callback);
    return () => this._listeners.delete(callback);
  }
  
  /**
   * Notifica a los listeners del cambio de estado.
   */
  _notifyListeners() {
    const canUndo = this.canUndo;
    const canRedo = this.canRedo;
    this._listeners.forEach(cb => {
      try {
        cb(canUndo, canRedo);
      } catch (e) {
        log.error('Error en listener:', e);
      }
    });
  }
  
  /** @returns {boolean} True si se está aplicando un undo/redo */
  get isApplying() {
    return this._applying;
  }
}

/** Instancia singleton */
export const undoRedoManager = new UndoRedoManager();
