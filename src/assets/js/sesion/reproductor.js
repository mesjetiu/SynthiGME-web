/**
 * Reproduce una sesión en el propio Synthi: los mandos giran, los pines aparecen y las teclas bajan.
 *
 * El momento de cada evento se calcula desde el principio y se compara con el reloj: si uno sale tarde, el
 * siguiente sale a su hora. Los `setTimeout` solo despiertan.
 *
 * El sonido de lo que lo admite (ADELANTABLE) se entrega `ADELANTO_MS` antes, con su hora del reloj del sonido: así una
 * nota sale puntual aunque entonces la página esté dibujando. A su hora, lo de siempre, pero ya sin sonar: se mueve el
 * mando, se baja la tecla y se apunta. Lo demás (pines, patches, botones, OSC) se hace entero cuando la página llega.
 *
 * Tocar algo mientras suena no la para. Mientras un dedo tiene un mando, manda el dedo; al soltarlo, se pone
 * donde la sesión lo haya llevado entretanto, si lo ha movido. Lo que la sesión no toca se queda como se deje.
 *
 * En pausa el Synthi sigue como esté, con el secuenciador en marcha si lo estaba, y se puede seguir tocando.
 * Al continuar, vuelve a como estaba al parar.
 *
 * @module sesion/reproductor
 */

import { alMomento } from '../utils/deGolpe.js';
import { anularLoEntregado, aSuHora, sinSonar } from '../utils/aSuHora.js';
import { createLogger } from '../utils/logger.js';
import { desde } from '../core/origen.js';
import { SESION, pulsacionValida, pulsados as losDeAqui } from '../core/pulsados.js';
import { retenidaValida } from '../modules/keyboard.js';
import { oscBridge } from '../osc/oscBridge.js';
import { completarConFabrica } from '../stateSerializer.js';
import { leerPin, PuenteSynthi } from '../sala/puenteSynthi.js';
import { dormidoDeClave, Espera, moduloDeClave } from './cables.js';
import { CLAVE_PARTE, CLAVE_PATCH } from './fichero.js';

const log = createLogger('Sesion');

/** Con un mando cogido, cada cuánto se mira si lo han soltado (ms). */
const MS_SOLTADO = 50;
/** Lo que se duerme como mucho de una vez (ms). */
const MS_SIESTA = 1000;
/** Cuánto antes se entrega el sonido (ms): más de lo que se queda parada la página dibujando (design/coste/LEEME.md, REG1). */
const ADELANTO_MS = Number(globalThis.window?.__adelantoDeSesion ?? 1000);
/** Y cada cuánto, como mucho: de una vez lo de un rato. */
const MS_TANDA = 50;
/** El sonido calcula por bloques: un mando va al principio del suyo, y así nunca detrás de la tecla que lo espera. */
const BLOQUE = 128;

/** Lo que sabe sonar a una hora: lo que va por parámetros, por el teclado y por las envolventes. */
const ADELANTABLE = /^(tecla\/|gate\/|salida\/\d\/(level|pan)$|osc\/\d+\/(\w+Level|sineSymmetry|frequency)$|octava\/|[lh]p\/|ruido\/|anillo\/|env\/\d\/(?!mode))/;

/** Lo que no admite hora y cambia lo que hace la nota de detrás: cuenta como un pin. */
const ESPERADO = /^(env\/\d\/mode|osc\/\d+\/range)$/;

const esPulsador = (clave) => /^(tecla|gate|boton)\//.test(clave);

/** Cuándo toca cada evento, y el final, con las esperas de más de `espera` ms recortadas. */
export function momentos({ eventos, duracion }, espera = Infinity) {
  let antes = 0;
  let suma = 0;
  const cuando = [...eventos.map(e => e[0]), duracion].map((ms) => {
    suma += Math.min(ms - antes, espera);
    antes = ms;
    return suma;
  });
  return { total: cuando.pop(), cuando };
}

export class Reproductor extends PuenteSynthi {
  /**
   * @param {object} app
   * @param {{ historial?: object, pulsados?: object, osc?: object, reloj?: () => number, alCambiar?: () => void }} [opciones]
   */
  constructor(app, { historial, pulsados = losDeAqui, osc = oscBridge, reloj = () => performance.now(), alCambiar = () => {} } = {}) {
    super(app, { historial });
    this._pulsados = pulsados;
    this._osc = osc;
    this._relojDePagina = reloj;
    this._cambioDeReloj = 0;
    this._ctx = null;
    this._alCambiar = alCambiar;
    this.sesion = null;
    /** 'parado' (al principio o al final) | 'sonando' | 'pausa' */
    this.estado = 'parado';
    /** Lo más que se espera entre un evento y el siguiente (ms) */
    this.espera = Infinity;
    /** Está poniendo un patch de la sesión: lo que avise de ello es suyo */
    this.poniendo = false;
    this._paso = null;
    this._olvidar();
    // La mano, el OSC o la sala en una tecla que la sesión también toca
    const otro = (clave, quien) => { if (quien !== SESION) this._laTocaOtro(clave); };
    pulsados.alGesto((clave, accion, valor, quien) => otro(clave, quien));
    pulsados.alCambiar((clave, accion, quien) => otro(clave, quien));
  }

  _olvidar() {
    this._i = 0;
    this._pos = 0;
    /** Por qué parte va una demo; 0, sin empezar */
    this.parte = 0;
    this._valores = new Map();
    this._teclas = new Map();
    this._aplazadas.clear();
    this._foto = null;
    this._olvidarEntregas();
  }

  _olvidarEntregas() {
    /** Hasta qué evento se ha mirado si se adelanta, y los que se han adelantado */
    this._j = this._i;
    this._entregados = new Set();
    /** Los ya mirados que esperan a un pin, y los pines que esperan ellos */
    this._enEspera = [];
    /** De cada teclado, la última tecla entregada */
    this._ultimaTecla = new Map();
    /** Claves cuyo sonido ya está entregado: al ponerlas no suenan */
    this._mudas = new Set();
    /** Cómo ha de estar cada mando si solo lo mueve la sesión: si marca otra cosa, lo ha movido alguien */
    this._suyos = new Map();
    /** Claves que ha tocado otro, y hasta qué evento lo entregado ya no vale */
    this._tocadas = new Map();
  }

  /** Mientras suena manda el reloj del sonido, que si se corta se para; si no, el de la página. Sin saltos al cambiar. */
  _ahora() {
    const de = (ctx) => (ctx ? ctx.currentTime * 1000 : this._relojDePagina());
    const audio = this._app.engine?.audioCtx, ctx = audio?.state === 'running' ? audio : null;
    if (ctx !== this._ctx) {
      this._cambioDeReloj += de(this._ctx) - de(ctx);
      this._ctx = ctx;
      // Lo entregado era para el otro reloj
      if (this._entregados?.size) this._anular();
    }
    return de(ctx) + this._cambioDeReloj;
  }

  /** Por dónde va (ms), con las esperas ya recortadas. */
  get posicion() { return this.estado === 'sonando' ? Math.min(this._ahora() - this._cero, this._total) : this._pos; }

  get duracion() { return this.sesion ? this._total : 0; }

  /** @param {object|null} sesion - ya comprobada (fichero.js) */
  cargar(sesion) {
    this.parar();
    this.sesion = sesion;
    if (sesion) this._medir();
  }

  _medir() {
    ({ cuando: this._cuando, total: this._total } = momentos(this.sesion, this.espera));
  }

  /** Se puede cambiar mientras suena: sigue por el mismo evento. */
  ponerEspera(ms) {
    if (!this.sesion) { this.espera = ms; return; }
    this._anular();
    const antes = this._i ? this._cuando[this._i - 1] : 0;
    const pasado = this.posicion - antes;
    this.espera = ms;
    this._medir();
    const hueco = (this._cuando[this._i] ?? this._total) - (this._i ? this._cuando[this._i - 1] : 0);
    this._pos = (this._i ? this._cuando[this._i - 1] : 0) + Math.min(pasado, hueco);
    if (this.estado === 'sonando') {
      this._cero = this._ahora() - this._pos;
      if (!this.poniendo) this._avanzar();
    }
  }

  /** Reproduce desde el principio, o sigue desde donde se paró. */
  async tocar() {
    // Aún se está poniendo un patch de la que había: en cuanto acabe
    if (this.poniendo && this.estado !== 'sonando') await this._puesto;
    if (!this.sesion || this.estado === 'sonando' || this.poniendo) return;
    if (this.estado === 'pausa') return this._seguir();
    this._olvidar();
    const { inicio } = this.sesion;
    this._pasar('sonando');
    this._cero = this._ahora();
    if (inicio) {
      // Un paso del historial: con deshacer vuelve lo que hubiera antes de la sesión
      await this._ponerPatch(inicio, async (poner) => { this._paso = await this._historial.registrar(poner); });
      // El patch puede tardar en entrar: el tiempo empieza cuando ya está
      if (this.estado === 'sonando') this._cero = this._ahora();
    }
    this._avanzar();
  }

  pausar() {
    if (this.estado !== 'sonando') return;
    // A medio poner un patch no hay nada fijo que recordar
    if (this.poniendo) { this._puesto.then(() => this.pausar()); return; }
    this._pos = this.posicion;
    clearTimeout(this._despertador);
    this._anular();
    this._foto = this.leer();
    this._pulsados.soltarTodo(SESION);
    this._pasar('pausa');
  }

  _seguir() {
    this._pasar('sonando');
    this._cero = this._ahora() - this._pos;
    const ahora = this.leer();
    const claves = new Set([...this._foto.keys(), ...ahora.keys()].filter(k => this._foto.get(k) !== ahora.get(k)));
    for (const k of claves) this._valores.set(k, this._foto.get(k) ?? null);
    this._foto = null;
    desde('sesion', () => {
      alMomento(() => this._poner(claves));
      for (const [clave, valor] of this._teclas) this._pulsados.pulsar(clave, valor, SESION);
    });
    this._avanzar();
  }

  /** Vuelve al principio, y si estaba sonando sigue desde ahí. */
  async alPrincipio() {
    if (!this.sesion || this.poniendo) return;
    const sonaba = this.estado === 'sonando';
    this.parar();
    if (sonaba) await this.tocar();
  }

  /** La deja, con el Synthi como esté. */
  parar() {
    clearTimeout(this._despertador);
    this._anular();
    this._pulsados.soltarTodo(SESION);
    this._olvidar();
    this._pasar('parado');
  }

  /** ¿Sigue ahí lo de antes de la sesión? Si se ha deshecho hasta más atrás, ya no pinta nada seguir. */
  get deshecha() { return !!this._paso && !this.poniendo && this._historial.deshecho(this._paso); }

  _pasar(estado) {
    if (estado === 'parado') this._paso = null;
    if (estado === this.estado) return;
    this.estado = estado;
    this._alCambiar();
  }

  _valor(clave) { return this._valores.get(clave); }

  /** Lo que haya movido otro desde la última vez no lo ha visto: aquí no se muestrea. */
  _poner(claves) {
    this._visto = this.leer();
    this.aplicar(claves);
  }

  _apuntar(clave, queda, sitio) {
    const paso = this._paso;
    const historial = this._historial;
    // Lo de antes de la sesión se guarda como estaba
    this._historial = { registrarAjeno: (k, poner) => historial.registrarAjeno(k, poner, paso) };
    try {
      return super._apuntar(clave, queda, sitio);
    } finally {
      this._historial = historial;
    }
  }

  _ponerMando(clave, mando, valor) {
    const poner = () => super._ponerMando(clave, mando, valor);
    const cambio = this._mudas.has(clave) ? sinSonar(poner) : poner();
    this._suyos.set(clave, mando.leer());
    return cambio;
  }

  /** ¿Está ya en el sonido lo del evento `i`? Si entretanto lo ha tocado otro, lo entregado no vale. */
  _yaSuena(i, clave) {
    if (!this._entregados.delete(i)) return false;
    if (i < (this._tocadas.get(clave) ?? 0)) return false;
    const mando = this._mandos.get(clave);
    const deOtro = mando ? mando.cogido() || (this._suyos.has(clave) && mando.leer() !== this._suyos.get(clave))
      : this._pulsados.deOtroQue(clave, SESION);
    if (deOtro) this._tocadas.set(clave, this._j);
    return !deOtro;
  }

  /** Otro toca algo que la sesión tiene entregado: de eso se quita, y lo que falte hasta ahí lo pone la página a su hora. */
  _laTocaOtro(clave) {
    if (!this._pendiente(clave)) return;
    this._tocadas.set(clave, this._j);
    const [tipo, cual, nota] = clave.split('/');
    if (tipo === 'tecla') this._app._keyboardModules?.[cual]?.ponerAlDia?.(Number(nota));
    else if (tipo === 'gate') this._app._envelopeShaperModules?.[cual - 1]?.sonarGate(this._pulsados.esta(clave));
    else { const mando = this._mandos.get(clave); desde('sesion', () => mando.sonar(mando.leer())); }
  }

  /** Un módulo que despierta lleva al sonido los mandos como los recuerda, que no es como los tenía entregados: los pone la página. */
  alDespertar(modulo) {
    if (this.estado !== 'sonando' || !this._entregados.size) return;
    const suyas = [...this._entregados].map(i => this.sesion.claves[this.sesion.eventos[i][1]]).filter(c => dormidoDeClave(c) === modulo);
    for (const clave of new Set(suyas)) this._laTocaOtro(clave);
  }

  /** ¿Hay algo suyo entregado, que siga valiendo y aún no se vea? */
  _pendiente(clave) {
    const { eventos, claves } = this.sesion ?? {};
    for (const i of this._entregados) if (claves[eventos[i][1]] === clave && i >= (this._tocadas.get(clave) ?? 0)) return true;
    return false;
  }

  /**
   * Entrega con su hora el sonido de lo que viene. Un patch lo cambia todo: de ahí no se pasa. Un pin lo pone la página, tarde si está
   * ocupada, y solo le espera lo que depende de él: en las demos, 1 de cada 8 teclas tiene un pin en el segundo de antes, y parar en
   * todos dejaría como estaban las de «Te llamo».
   */
  _entregar() {
    const ahora = this._ahora() - this._cero;
    if (!this._ctx) return;
    const { eventos, claves } = this.sesion, { sampleRate, currentTime } = this._ctx;
    // Con el dedo encima manda el dedo, aunque todavía no lo haya movido
    for (const clave of new Set([...this._entregados].map(i => claves[eventos[i][1]]))) if (this._mandos.get(clave)?.cogido()) this._laTocaOtro(clave);
    this._j = Math.max(this._j, this._i);
    const mirar = this._enEspera.filter(i => i >= this._i);
    this._enEspera = [];
    for (; this._j < eventos.length && this._cuando[this._j] <= ahora + ADELANTO_MS && claves[eventos[this._j][1]] !== CLAVE_PATCH; this._j++) mirar.push(this._j);
    const porPoner = new Espera({ audio: this._app._panel3Routing, control: this._app._panel6Routing });
    // Lo que la página pone sin hora quita lo entregado de esa clave: mientras le quede algo, lo de después también espera
    const paradas = new Set(this._aplazadas);
    for (const [clave, hasta] of this._tocadas) if (hasta > this._i) paradas.add(clave);
    // Puestos ya, pero aún conectándose
    for (const clave of this._filas.keys()) porPoner.pin(leerPin(clave));
    for (const i of mirar) {
      const [, k, valor] = eventos[i], clave = claves[k], pin = leerPin(clave), modulo = moduloDeClave(clave);
      if (pin) porPoner.pin(pin);
      else if (ESPERADO.test(clave)) porPoner.modulo(modulo);
      else if (!ADELANTABLE.test(clave)) continue;
      const hora = currentTime + (this._cuando[i] - ahora) / 1000;
      const bloque = Math.floor(hora * sampleRate / BLOQUE) * BLOQUE / sampleRate;
      if (!pin && !porPoner.espera(modulo) && !paradas.has(clave) && this._sonar(clave, valor, hora, bloque)) {
        this._entregados.add(i);
        if (clave.startsWith('tecla/')) this._ultimaTecla.set(modulo, i);
      } else {
        paradas.add(clave);
        this._enEspera.push(i);
      }
    }
  }

  /** La nota retenida la pone la página: si el teclado ya va por delante, él solo se queda con la que le toca, y esto se la cambiaría. */
  _retenidaPasada(i, clave) {
    const [, lado] = /^teclado\/(upper|lower)\/retenida$/.exec(clave) ?? [];
    return !!lado && this._ultimaTecla.get(moduloDeClave(`tecla/${lado}`)) > i;
  }

  /** @returns {boolean} si se ha podido entregar */
  _sonar(clave, valor, hora, bloque) {
    const [tipo, cual, nota] = clave.split('/');
    if (esPulsador(clave) && this._pulsados.deOtroQue(clave, SESION)) return false;
    if (tipo === 'tecla') {
      const teclado = this._app._keyboardModules?.[cual];
      if (!teclado?.conHora || (valor !== null && !pulsacionValida(clave, valor))) return false;
      aSuHora(hora, () => teclado.sonarNota(Number(nota), valor));
      return true;
    }
    if (tipo === 'gate') {
      const env = this._app._envelopeShaperModules?.[cual - 1];
      if (!env?.workletNode || (valor !== null && valor !== true)) return false;
      aSuHora(hora, () => env.sonarGate(!!valor));
      return true;
    }
    const mando = this._mandos.get(clave);
    if (!mando?.sonar || !mando.vale(valor) || mando.cogido()) return false;
    if (!this._suyos.has(clave)) this._suyos.set(clave, mando.leer());
    aSuHora(bloque, () => mando.sonar(valor));
    return true;
  }

  /** Quita del sonido lo entregado que no ha sonado, y lo deja con lo que se ve. */
  _anular() {
    if (!this._entregados.size) return;
    const pendientes = new Set([...this._entregados].map(i => this.sesion.claves[this.sesion.eventos[i][1]]));
    this._olvidarEntregas();
    anularLoEntregado(this._app.engine?.audioCtx);
    // Lo que sonó y aún no se veía, y de paso los módulos, que recuerdan lo último que se les dijo
    desde('sesion', () => { for (const clave of pendientes) { const m = this._mandos.get(clave); if (m && !m.cogido()) m.sonar?.(m.leer()); } });
    for (const t of Object.values(this._app._keyboardModules ?? {})) t.ponerAlDia?.();
    for (const clave of pendientes) if (clave.startsWith('gate/')) this._app._envelopeShaperModules?.[clave.slice(5) - 1]?.sonarGate(this._pulsados.esta(clave));
  }

  /** Pone lo que toque ya, y se duerme hasta lo siguiente. */
  _avanzar() {
    clearTimeout(this._despertador);
    if (this.estado !== 'sonando' || this.poniendo) return;
    // Lo primero, el sonido: lo que se ve puede esperar
    desde('sesion', () => this._entregar());
    const ahora = this._ahora() - this._cero;
    const { eventos, claves } = this.sesion;
    const { parte } = this;
    // Los mandos se ponen juntos, y antes que la tecla que viene detrás
    let movidas = new Set(this._aplazadas);
    const poner = () => { if (movidas.size) this._poner(movidas); movidas = new Set(); };
    const patch = desde('sesion', () => {
      while (this._i < eventos.length && this._cuando[this._i] <= ahora) {
        const i = this._i++, [, k, valor] = eventos[i];
        const clave = claves[k];
        const muda = this._yaSuena(i, clave) || this._retenidaPasada(i, clave);
        if (clave === CLAVE_PATCH) { poner(); return valor; }
        if (clave === CLAVE_PARTE) this.parte = valor;
        else if (clave.startsWith('/')) { poner(); this._osc.recibir(clave.slice(1), valor); }
        else if (esPulsador(clave)) { poner(); if (muda) sinSonar(() => this._pulsar(clave, valor)); else this._pulsar(clave, valor); }
        else { this._valores.set(clave, valor); movidas.add(clave); this._mudas[muda ? 'add' : 'delete'](clave); }
      }
      poner();
      return null;
    });
    if (this.parte !== parte) this._alCambiar();
    if (patch) { this._ponerPatch(patch).then(() => this._avanzar()); return; }
    if (this._i === eventos.length && ahora >= this._total) { this.parar(); return; }
    const entrega = this._ctx && this._j < eventos.length && claves[eventos[this._j][1]] !== CLAVE_PATCH ? this._cuando[this._j] - ADELANTO_MS + MS_TANDA : Infinity;
    const falta = Math.min(this._cuando[this._i] ?? this._total, entrega, this._enEspera.length ? ahora + MS_TANDA : Infinity) - ahora;
    this._despertador = setTimeout(() => this._avanzar(), Math.min(Math.max(0, falta), this._aplazadas.size ? MS_SOLTADO : MS_SIESTA));
  }

  _pulsar(clave, valor) {
    if (valor === null) {
      this._teclas.delete(clave);
      this._pulsados.soltar(clave, SESION);
    } else if (pulsacionValida(clave, valor)) {
      if (clave.startsWith('boton/')) { this._pulsados.toque(clave, SESION); return; }
      this._teclas.set(clave, valor);
      this._pulsados.pulsar(clave, valor, SESION);
    }
  }

  /** El Synthi entero de una vez, con lo que no va en el patch. */
  _ponerPatch(foto, envolver) {
    this._puesto = this._ponerFoto(foto, envolver);
    return this._puesto;
  }

  async _ponerFoto({ patch, marcha, retenidas }, envolver = null) {
    const app = this._app;
    const poner = async () => {
      await app._applyPatch(completarConFabrica(patch, app._estadoDeFabrica), { abrir: true });
      if (marcha) app._sequencerModule?.ponerMarcha(marcha);
      for (const [lado, nota] of Object.entries(retenidas ?? {})) if (retenidaValida(nota)) app._keyboardModules?.[lado]?.ponerRetenida(nota);
    };
    this.poniendo = true;
    this._aplazadas.clear();
    this._visto = this.leer();
    try {
      if (envolver) await envolver(poner);
      else {
        await this._historial.sinApuntar(poner);
        const queda = this.leer();
        for (const k of new Set([...this._visto.keys(), ...queda.keys()])) this._apuntar(k, queda.get(k) ?? null, this._sitio(k));
      }
    } catch (e) {
      log.error('No se pudo poner un patch de la sesión:', e);
    } finally {
      this.poniendo = false;
    }
  }
}
