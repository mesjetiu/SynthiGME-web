/**
 * La caja de conexiones: se toca un enchufe de la regleta y aquí salen los sitios a los que puede ir, agrupados por
 * aparato, con un cable entero hasta los que ya usa. Se une tocando un sitio o llevando el cable de un lado al otro, en
 * cualquiera de los dos sentidos; se quita tocando el cable, o tirando de la clavija del sitio hacia fuera.
 *
 * Va encima de todo, a tamaño de dedo, y no dentro del panel: en un móvil la placa se ve a la mitad de su tamaño, y la
 * caja con ella no se podría leer. Sigue al enchufe se mueva como se mueva la vista (ui/proyeccionPanel.js), así que vale
 * en el mueble, en la vista plana y en las ventanas. No tapa el resto: se sigue tocando el Synthi con ella abierta.
 *
 * Qué hay y qué va a dónde lo dice regleta/conexiones.js.
 */

import { rotular, t } from '../i18n/index.js';
import { nombreDeEnchufe } from '../regleta/conexiones.js';
import { cajaDe } from '../tutoriales/sitio.js';
import { crearDetectorToque } from '../utils/toqueSimple.js';
import { boton, desplegable, el, texto } from './ajustes/piezas.js';
import { apuntarAbierto } from './dialogos.js';
import { proyeccionDe, seguirPanel } from './proyeccionPanel.js';
import { DIBUJO_CLAVIJA } from './regletaClavijas.js';
import { alCambiarLoLibre, zonaLibre } from '../utils/zonaLibre.js';

const SVG = 'http://www.w3.org/2000/svg';
/** Los cables, cada uno de su color: así se siguen aunque se crucen. */
const COLORES = ['#e8b23a', '#d8574a', '#4f9ddb', '#69b35a', '#b07cd0', '#e08a3c', '#5fc0b4', '#d977a5'];
const BORDE = 8;
/** Lo que se separa del enchufe, para que se vea el cable, y el sitio que hace falta para ponerla ahí. */
const HUECO = 26;
const MINIMO = { ancho: 250, alto: 200 };
/** Lo que hay que mover el dedo para que sea arrastrar, y lo cerca del enchufe que vale soltar (px). */
const ARRASTRE = 8;
const CERCA = 48;

/**
 * Dónde se pone la caja: debajo de la placa, encima del enchufe, o al lado, donde quepa entera; si no, donde más quepa. Y si
 * no hay sitio en ninguna parte (el enchufe no se ve), abajo.
 * @param {{x: number, y: number, r: number, bajo?: number}} e el enchufe, en px de la ventana, y dónde acaba su placa
 * @param {{ancho: number, alto: number}} caja lo que mediría entera
 * @param {{ancho: number, alto: number}} ventana
 */
export function sitioDeLaCaja(e, caja, ventana) {
  const ancho = Math.min(caja.ancho, ventana.ancho - 2 * BORDE);
  const centrada = Math.max(BORDE, Math.min(ventana.ancho - ancho - BORDE, e.x - ancho / 2));
  // Sin tapar la etiqueta, si cabe
  const pegada = e.y + e.r + HUECO;
  const suelta = Math.max(pegada, (e.bajo ?? 0) + BORDE);
  const debajo = ventana.alto - BORDE - suelta >= caja.alto ? suelta : pegada;
  const libreDebajo = ventana.alto - BORDE - debajo;
  const libreEncima = e.y - e.r - HUECO - BORDE;
  const dentro = e.y > 0 && e.y < ventana.alto && e.x > 0 && e.x < ventana.ancho;
  const cabeDebajo = libreDebajo >= caja.alto || (libreDebajo >= MINIMO.alto && libreDebajo >= libreEncima);
  if (dentro && cabeDebajo) return { x: centrada, y: debajo, ancho, maximo: libreDebajo };
  if (dentro && libreEncima >= Math.min(caja.alto, MINIMO.alto)) {
    return { x: centrada, y: e.y - e.r - HUECO - Math.min(caja.alto, libreEncima), ancho, maximo: libreEncima };
  }
  const maximo = ventana.alto - 2 * BORDE;
  const y = Math.max(BORDE, Math.min(ventana.alto - BORDE - Math.min(caja.alto, maximo), e.y - Math.min(caja.alto, maximo) / 2));
  const lados = [
    { x: e.x + e.r + HUECO, libre: ventana.ancho - BORDE - (e.x + e.r + HUECO) },
    { x: null, libre: e.x - e.r - HUECO - BORDE }
  ].sort((a, b) => b.libre - a.libre);
  if (dentro && lados[0].libre >= MINIMO.ancho) {
    const w = Math.min(ancho, lados[0].libre);
    return { x: lados[0].x ?? e.x - e.r - HUECO - w, y, ancho: w, maximo };
  }
  const bajo = Math.round(ventana.alto * 0.6);
  return { x: (ventana.ancho - ancho) / 2, y: ventana.alto - BORDE - Math.min(caja.alto, bajo), ancho, maximo: bajo };
}

/** Un cable de `a` a `b`, que cuelga de los dos. */
export function trazoDeCable(a, b) {
  const sentido = b.y >= a.y ? 1 : -1;
  const k = Math.max(26, Math.hypot(b.x - a.x, b.y - a.y) * 0.42) * sentido;
  const n = (v) => Math.round(v * 10) / 10;
  return `M${n(a.x)} ${n(a.y)}C${n(a.x)} ${n(a.y + k)} ${n(b.x)} ${n(b.y - k)} ${n(b.x)} ${n(b.y)}`;
}

const deSvg = (etiqueta, atributos = {}) => {
  const e = document.createElementNS(SVG, etiqueta);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
};

export class CajaDeConexiones {
  /**
   * @param {Object} o
   * @param {import('../regleta/conexiones.js').Conexiones} o.conexiones
   * @param {(sale: boolean) => void} o.verEnAjustes
   */
  constructor({ conexiones, verEnAjustes }) {
    this.conexiones = conexiones;
    this.verEnAjustes = verEnAjustes;
    this.enchufe = null;
    this._montar();
    // Al girar el móvil la caja se rehace: cambia lo que cabe y por dónde va la cámara
    alCambiarLoLibre(() => { if (this.abierta) this._medir(); });
  }

  get abierta() { return !!this.enchufe; }

  _montar() {
    this.capa = el('div', 'conexiones-capa');
    this.agarre = el('div', 'conexiones-agarre');
    this.agarre.dataset.preventPan = 'true';
    this.titulo = el('h3', 'conexiones-caja__titulo');
    const cerrar = el('button', 'conexiones-caja__cerrar', '×');
    cerrar.type = 'button';
    rotular(cerrar, 'regleta.caja.cerrar', 'aria-label');
    cerrar.addEventListener('click', () => this.cerrar());
    this.ayuda = el('p', 'conexiones-caja__ayuda');
    this.cables = deSvg('svg', { class: 'conexiones-cables', 'aria-hidden': 'true' });
    this.lista = el('div', 'conexiones-caja__lista');
    this.caja = el('div', 'conexiones-caja',
      this.cables,
      el('div', 'conexiones-caja__cabecera', this.titulo, this.ayuda, cerrar),
      this.lista,
      el('div', 'conexiones-caja__pie',
        boton('regleta.caja.desconectar', () => this.conexiones.desconectar(this.enchufe)),
        boton('regleta.caja.deSerie', () => this.conexiones.deSerie(this.enchufe)),
        boton('regleta.caja.enAjustes', () => { const { sale } = this.enchufe; this.cerrar(); this.verEnAjustes(sale); })));
    this.caja.setAttribute('role', 'dialog');
    this.caja.tabIndex = -1;
    this.capa.append(this.caja, this.agarre);

    // Solo se mueven los sitios: volver a medir la caja suelta su alto un momento, y la lista se iría arriba
    this.lista.addEventListener('scroll', () => { if (this.enchufe && this._s) { this._medirBocas(); this._pintarCables(); } }, { passive: true });
    this.lista.addEventListener('click', (e) => {
      const sitio = e.target.closest?.('[data-sitio]');
      if (this._acabaDeArrastrar) return;
      if (sitio) this._cambiar(sitio.dataset.sitio);
      else {
        const cable = this._cableDebajo(e);
        if (cable) this.conexiones.quitar(this.enchufe, cable.dataset.sitio);
      }
    });
    this.lista.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') this.lista.classList.toggle('esta-sobre-cable', !!this._cableDebajo(e));
    });
    this.cables.addEventListener('click', (e) => {
      const { sitio } = e.target.dataset ?? {};
      if (sitio !== undefined) this.conexiones.quitar(this.enchufe, sitio);
    });
    for (const zona of [this.agarre, this.lista]) zona.addEventListener('pointerdown', (e) => this._cogerCable(e));
  }

  /** El cable que pasa por detrás de la lista donde no hay otra cosa que tocar: la lista ha de coger el dedo para desplazarse. */
  _cableDebajo({ target, clientX, clientY }) {
    if (target.closest?.('button, label, select')) return null;
    return document.elementsFromPoint(clientX, clientY).find(x => x.classList.contains('conexiones-cable__toca')) ?? null;
  }

  _cambiar(id) {
    const { conexiones, enchufe } = this;
    if (conexiones.estaUnido(enchufe, id)) conexiones.quitar(enchufe, id);
    else conexiones.unir(enchufe, id);
  }

  // ─── Abrir y cerrar ───

  /** @param {HTMLElement} [vuelve] a dónde va el foco al cerrar */
  abrir(enchufe, vuelve = null) {
    if (this.enchufe?.id === enchufe.id) { this.cerrar(); return; }
    this._soltarTodo();
    this.enchufe = enchufe;
    this._vuelve = vuelve;
    apuntarAbierto(this, () => this.abierta, () => this.cerrar());
    document.body.append(this.capa);
    this.pintar();
    this._verLoUnido();
    const { modal } = this.conexiones;
    modal.refreshDevices();
    const alPulsar = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.cerrar();
    };
    // Un toque fuera la cierra; mover la vista, no. Y otro enchufe la cambia de sitio
    const detector = crearDetectorToque({
      esControl: (donde) => this.capa.contains(donde) || !!donde?.closest?.('.regleta-enchufe, .settings-overlay, .pip-context-menu')
    });
    const oyentes = [
      ['keydown', alPulsar], ['pointerdown', (e) => detector.down(e)], ['pointermove', (e) => detector.move(e)],
      ['pointercancel', (e) => detector.cancel(e)], ['pointerup', (e) => { if (detector.up(e)) this.cerrar(); }]
    ];
    for (const [que, f] of oyentes) window.addEventListener(que, f, true);
    this._dejar = [
      () => { for (const [que, f] of oyentes) window.removeEventListener(que, f, true); },
      this.conexiones.escuchar(() => this.pintar()),
      seguirPanel(enchufe.panel, () => this.colocar())
    ];
    this.caja.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('synth:cajaDeConexiones', { detail: { enchufe: enchufe.id } }));
  }

  _soltarTodo() {
    for (const dejar of this._dejar ?? []) dejar();
    this._dejar = null;
    this._quitarElasticos();
  }

  cerrar() {
    if (!this.enchufe) return;
    this._soltarTodo();
    this.enchufe = null;
    const conFoco = this.capa.contains(document.activeElement);
    this.capa.remove();
    if (conFoco) this._vuelve?.focus?.({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('synth:cajaDeConexiones', { detail: { enchufe: null } }));
  }

  // ─── Lo que se ve ───

  pintar() {
    const { enchufe, conexiones } = this;
    if (!enchufe) return;
    const { modal } = conexiones;
    const enfocado = document.activeElement?.closest?.('[data-sitio]')?.dataset.sitio;
    this.titulo.textContent = nombreDeEnchufe(enchufe);
    this.caja.setAttribute('aria-label', t('regleta.caja.nombre', { enchufe: nombreDeEnchufe(enchufe) }));
    this.ayuda.textContent = t(enchufe.sale ? 'regleta.caja.sale' : 'regleta.caja.entra');
    const grupos = conexiones.grupos(enchufe);
    this.unidos = conexiones.unidos(enchufe).map(s => s.id);
    const dentro = grupos.map(g => el('section', 'conexiones-grupo', this._cabeceraDe(g),
      el('div', 'conexiones-grupo__sitios', ...g.sitios.map(s => this._sitio(s)))));
    if (!grupos.some(g => g.sitios.length)) dentro.push(texto('p', 'conexiones-caja__ayuda', 'regleta.caja.vacia'));
    if (!enchufe.sale && modal.faltaElMicrofono) {
      dentro.unshift(el('div', 'conexiones-fila', texto('span', '', 'audio.inputs.enable'), boton('audio.inputs.allow', () => modal.pedirMicrofono())));
    }
    if (enchufe.clase === 'mic') dentro.push(this._destino());
    // En el escritorio, en Linux: los programas solo se ven desde el multicanal
    if (!conexiones.multi && window.multicanalAPI?.posible) {
      dentro.push(boton('regleta.caja.programas', () => { this.cerrar(); modal.setOutputMode('multichannel'); }, 'conexiones-caja__programas'));
    }
    this.lista.replaceChildren(...dentro);
    if (enfocado !== undefined) this.lista.querySelector(`[data-sitio="${CSS.escape(enfocado)}"]`)?.focus({ preventScroll: true });
    this._medir();
  }

  /** Con muchos sitios no caben todos: que se vea a dónde va el primer cable. */
  _verLoUnido() {
    const boca = this.lista.querySelector('.conexiones-sitio[aria-pressed="true"]')?.getBoundingClientRect();
    if (!boca) return;
    const lista = this.lista.getBoundingClientRect();
    if (boca.bottom > lista.bottom) this.lista.scrollTop += boca.top - lista.top - (lista.height - boca.height) / 2;
  }

  _cabeceraDe(grupo) {
    const { conexiones: { multi, modal }, enchufe: { sale } } = this;
    if (multi) return el('h4', 'conexiones-grupo__nombre', grupo.nombre);
    const lista = desplegable({ id: 'conexiones-tarjeta', nombre: sale ? 'audio.device.output' : 'audio.device.input' });
    modal.ponerTarjetasEn(lista.control, sale);
    // Con una sola no hay nada que elegir (Firefox y Safari no dicen cuáles hay de salida)
    if (lista.control.options.length < 2) return el('h4', 'conexiones-grupo__nombre', grupo.nombre);
    lista.control.addEventListener('change', () => modal.elegirTarjeta(sale, lista.control.value));
    return lista.fila;
  }

  _sitio({ id, nombre }) {
    const unido = this.unidos.includes(id);
    const b = el('button', 'conexiones-sitio', el('span', 'conexiones-boca'), el('span', 'conexiones-sitio__nombre', nombre));
    b.type = 'button';
    b.dataset.sitio = id;
    b.setAttribute('aria-pressed', String(unido));
    if (unido) {
      const clavija = el('img', 'conexiones-boca__clavija');
      Object.assign(clavija, { src: DIBUJO_CLAVIJA, alt: '', draggable: false });
      b.firstChild.append(clavija);
    }
    return b;
  }

  _destino() {
    const { conexiones, enchufe } = this;
    const lista = desplegable({ id: 'conexiones-destino', nombre: 'regleta.caja.destino' });
    for (let i = 0; i < conexiones.modal.inputCount; i++) lista.control.append(new Option(`INPUT ${i + 1}`, String(i)));
    lista.control.value = String(conexiones.destinoDe(enchufe));
    lista.control.addEventListener('change', () => conexiones.ponerDestino(enchufe, Number(lista.control.value)));
    return lista.fila;
  }

  /** Lo que cuesta medir se mide una vez, y no en cada fotograma. */
  _medir() {
    if (!this.enchufe) return;
    const { scrollTop } = this.lista;
    this.caja.style.maxHeight = '';
    this.caja.style.width = '';
    this._libre = zonaLibre();
    this._medidas = { ancho: this.caja.offsetWidth, alto: this.caja.offsetHeight };
    this._puesta = null;
    this.colocar();
    // Al soltar el alto para medir, la lista se ha ido arriba
    if (this.lista.scrollTop !== scrollTop) this.lista.scrollTop = scrollTop;
  }

  _medirBocas() {
    const de = this.caja.getBoundingClientRect();
    const lista = this.lista.getBoundingClientRect();
    this._bocas = new Map([...this.lista.querySelectorAll('[data-sitio]')].map((b) => {
      const r = b.firstChild.getBoundingClientRect();
      const y = r.top + r.height / 2;
      return [b.dataset.sitio, {
        x: r.left + r.width / 2 - de.left,
        y: Math.max(lista.top, Math.min(lista.bottom, y)) - de.top,
        oculta: y < lista.top || y > lista.bottom
      }];
    }));
  }

  /** El centro del enchufe, en px de la ventana. */
  _enLaVentana() {
    const { panel, caja: { cx, cy } } = this.enchufe;
    const p = proyeccionDe(panel);
    if (!p) return null;
    const c = cajaDe(p.de({ x: cx - 23, y: cy - 23, w: 46, h: 46 }));
    const placa = cajaDe(p.de({ x: 0, y: 0, w: 760, h: 176 }));
    return { x: c.x + c.w / 2, y: c.y + c.h / 2, r: Math.max(c.w, c.h) / 2, bajo: placa.y + placa.h };
  }

  colocar() {
    const e = this.enchufe && this._enLaVentana();
    if (!e) return;
    this._e = e;
    const libre = this._libre;
    const clave = `${e.x.toFixed(1)} ${e.y.toFixed(1)} ${e.r.toFixed(1)} ${window.innerWidth} ${window.innerHeight}`;
    if (this._puesta === clave) return;
    const s = sitioDeLaCaja({ ...e, x: e.x - libre.x, y: e.y - libre.y, bajo: e.bajo - libre.y }, this._medidas, libre);
    s.x += libre.x;
    const { style } = this.caja;
    const forma = `${Math.round(s.ancho)} ${Math.round(s.maximo)}`;
    const otraForma = this._forma !== forma || this._puesta === null;
    this._puesta = clave;
    this._forma = forma;
    this._s = s;
    if (otraForma) {
      style.width = `${s.ancho}px`;
      style.maxHeight = `${Math.max(120, s.maximo)}px`;
      // Más estrecha, los textos ocupan más líneas y es más alta de lo que se midió
      this._alto = this.caja.offsetHeight;
    }
    s.y = libre.y + Math.max(BORDE, Math.min(s.y, libre.alto - BORDE - this._alto));
    style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
    const d = Math.max(44, 2 * e.r);
    this.agarre.style.cssText = `width:${d.toFixed(1)}px;height:${d.toFixed(1)}px;transform:translate(${(e.x - d / 2).toFixed(1)}px, ${(e.y - d / 2).toFixed(1)}px)`;
    if (otraForma) this._medirBocas();
    this._pintarCables();
  }

  _pintarCables() {
    const { _e: e, _s: s } = this;
    const de = { x: e.x - s.x, y: e.y - s.y };
    const cogido = this._cogido?.movido ? this._cogido : null;
    const trazos = [];
    const poner = (d, color, sitio, clase = '') => {
      trazos.push(deSvg('path', { d, class: `conexiones-cable__sombra ${clase}` }), deSvg('path', { d, class: `conexiones-cable ${clase}`, stroke: color }));
      if (sitio === null) return;
      const toca = deSvg('path', { d, class: 'conexiones-cable__toca' });
      toca.dataset.sitio = sitio;
      const nombre = deSvg('title');
      nombre.textContent = t('regleta.caja.quitar', { sitio: this.lista.querySelector(`[data-sitio="${CSS.escape(sitio)}"]`)?.textContent ?? '' });
      toca.append(nombre);
      trazos.push(toca);
    };
    this.unidos.forEach((id, i) => {
      const boca = this._bocas.get(id);
      if (!boca || (cogido?.sitio === id && cogido.estabaUnido)) return;
      poner(trazoDeCable(de, boca), COLORES[i % COLORES.length], id, boca.oculta ? 'esta-oculto' : '');
    });
    if (cogido) {
      const punta = { x: cogido.x - s.x, y: cogido.y - s.y };
      // Lo que se arrastra sale del enchufe, salvo un cable nuevo empezado en un sitio de la caja
      const fijo = cogido.sitio === null || cogido.estabaUnido ? de : this._bocas.get(cogido.sitio);
      poner(trazoDeCable(fijo, punta), COLORES[(cogido.estabaUnido ? this.unidos.indexOf(cogido.sitio) : this.unidos.length) % COLORES.length], null);
    }
    this.cables.replaceChildren(...trazos);
  }

  // ─── Llevar un cable de un lado a otro ───

  _cogerCable(e) {
    if (e.button > 0 || this._cogido) return;
    // Solo de la boca: del resto de la lista se tira para desplazarla
    const sitio = e.currentTarget === this.agarre ? null : e.target.closest?.('.conexiones-boca')?.closest('[data-sitio]')?.dataset.sitio;
    if (sitio === undefined) return;
    const cogido = this._cogido = {
      sitio, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, movido: false,
      estabaUnido: sitio !== null && this.unidos.includes(sitio)
    };
    const mover = (ev) => {
      if (ev.pointerId !== cogido.id) return;
      Object.assign(cogido, { x: ev.clientX, y: ev.clientY });
      cogido.movido ||= Math.hypot(ev.clientX - cogido.x0, ev.clientY - cogido.y0) > ARRASTRE;
      if (!cogido.movido) return;
      ev.preventDefault();
      this.capa.classList.add('esta-arrastrando');
      this._marcar(this._sitioEn(ev.clientX, ev.clientY));
      this._pintarCables();
    };
    const soltar = (ev) => {
      if (ev.pointerId !== cogido.id) return;
      this._quitarElasticos();
      if (ev.type === 'pointerup' && cogido.movido) this._soltarEn(cogido, ev.clientX, ev.clientY);
      if (this.enchufe) this._pintarCables();
    };
    const oyentes = [['pointermove', mover], ['pointerup', soltar], ['pointercancel', soltar]];
    for (const [que, f] of oyentes) window.addEventListener(que, f, { capture: true, passive: false });
    this._elastico = () => { for (const [que, f] of oyentes) window.removeEventListener(que, f, { capture: true }); };
    e.stopPropagation();
  }

  _quitarElasticos() {
    this._elastico?.();
    this._elastico = null;
    // El clic que sigue a un arrastre no es un toque
    this._acabaDeArrastrar = !!this._cogido?.movido;
    setTimeout(() => { this._acabaDeArrastrar = false; }, 0);
    this._cogido = null;
    this.capa.classList.remove('esta-arrastrando');
    this._marcar(null);
  }

  _sitioEn(x, y) {
    return document.elementFromPoint(x, y)?.closest?.('.conexiones-capa [data-sitio]:not(path)') ?? null;
  }

  _marcar(sitio) {
    for (const otro of this.lista.querySelectorAll('.esta-debajo')) if (otro !== sitio) otro.classList.remove('esta-debajo');
    sitio?.classList.add('esta-debajo');
  }

  _soltarEn({ sitio, estabaUnido }, x, y) {
    const { conexiones, enchufe, _e: e } = this;
    const otro = this._sitioEn(x, y)?.dataset.sitio;
    if (sitio === null) {
      if (otro !== undefined) conexiones.unir(enchufe, otro);
      return;
    }
    if (!estabaUnido) {
      if (Math.hypot(x - e.x, y - e.y) < Math.max(CERCA, e.r)) conexiones.unir(enchufe, sitio);
      return;
    }
    // Se ha tirado de su clavija: a otro sitio, o fuera
    if (otro === sitio) return;
    if (otro === undefined) conexiones.quitar(enchufe, sitio);
    else conexiones.llevar(enchufe, sitio, otro);
  }
}
