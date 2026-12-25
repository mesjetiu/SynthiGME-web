/**
 * «Cómo está el Synthi»: una ventana con sus módulos en árbol, por paneles. De cada uno, cómo está, qué le entra y a dónde sale; al
 * tocarlo, la vista va a él (estado/arbol.js); y los avisos: qué falla, y un informe para copiar (estado/avisos.js). Se mira cada
 * segundo, solo con la ventana abierta y solo la pestaña que se ve.
 *
 * @module estado/ventana
 */

import { getLocale, onLocaleChange, rotular, t } from '../i18n/index.js';
import { moduloDe } from '../tutoriales/modulos.js';
import { ladoDeCerca } from '../tutoriales/sitio.js';
import { porSacar, sacar, suelto, traer } from '../tutoriales/aparte.js';
import { getLabelForDest, getLabelForSource } from '../ui/matrixTooltip.js';
import { crearVentana } from '../ui/ventanaFlotante.js';
import { latenciaElegida, noHayPorDonde } from '../utils/audio.js';
import { isEncendido } from '../utils/corriente.js';
import { enAndroid } from '../utils/entorno.js';
import { getErrorBuffer } from '../utils/errorHandler.js';
import { zonaLibre } from '../utils/zonaLibre.js';
import { arbolDe, clavijasDe, libreAlLado } from './arbol.js';
import { avisosDe, informeDe, salidasSinCanal } from './avisos.js';

/** Cada cuánto se mira (ms) */
const MS_MIRAR = 1000;
const VIAJE_MS = 700;

const crear = (etiqueta, clase, texto) => {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
};

/** Lleva la vista a un módulo, al lado de la ventana y no debajo. */
function irA(id, ventana) {
  const { panel, zona } = moduloDe(id);
  if (suelto(panel) || porSacar(panel)) {
    if (!suelto(panel)) sacar(panel);
    traer(panel);
    return;
  }
  const z = zonaLibre();
  const { left, top, width, height } = ventana.getBoundingClientRect();
  const libre = libreAlLado({ x: z.x, y: z.y, w: z.ancho, h: z.alto }, { x: left, y: top, w: width, h: height });
  window.__synthAnimateToPanel?.(panel, VIAJE_MS, { zona, lado: ladoDeCerca(zona, libre), libre });
}

/** Cómo está el Synthi en este momento. */
function mirarSynthi(app) {
  const { engine, dormancyManager, _panel3Routing, _panel6Routing } = app;
  return arbolDe({
    clavijas: [...clavijasDe(_panel3Routing, true), ...clavijasDe(_panel6Routing)],
    duerme: id => dormancyManager?.isDormant(id) ?? false,
    canales: engine.outputMutes.map((mudo, i) => ({ encendido: !mudo, nivel: engine.getOutputLevel(i) }))
  });
}

/** @returns {import('./avisos.js').Situacion} */
function situacion(app) {
  const { engine, audioSettingsModal: ajustes } = app;
  const ctx = engine.audioCtx;
  return {
    encendido: isEncendido(),
    dsp: engine.dspEnabled !== false,
    audio: ctx?.state ?? null,
    sinSalida: !!ctx && noHayPorDonde(ctx),
    mudo: !!engine.muted,
    otraTarjeta: !!app._salidaPerdida,
    tomasCaidas: !!app._tomasCaidas,
    sinCanal: salidasSinCanal(ajustes?.outputRouting, engine.physicalChannels),
    errores: getErrorBuffer()
  };
}

/** La situación, y lo demás que lleva el informe. */
function paraElInforme(app) {
  const { engine } = app;
  const { paneles } = mirarSynthi(app);
  return informeDe({
    ...situacion(app),
    version: window.__synthBuildVersion ?? '?',
    donde: window.electronAPI ? 'escritorio' : enAndroid() ? 'aplicación de Android' : 'web',
    ua: navigator.userAgent,
    pantalla: `${window.innerWidth}×${window.innerHeight} @${+window.devicePixelRatio.toFixed(2)}${navigator.maxTouchPoints ? ', táctil' : ''}`,
    idioma: getLocale(),
    frecuencia: engine.audioCtx?.sampleRate,
    canales: engine.physicalChannels,
    latencia: latenciaElegida(),
    desde: performance.timeOrigin,
    ahora: Date.now(),
    modulos: paneles.flatMap(p => p.modulos),
    clavijas: [app._panel3Routing, app._panel6Routing].reduce((n, r) => n + Object.keys(r?.connections ?? {}).length, 0)
  });
}

/** La pestaña de los avisos, con el informe. @returns {{ el: HTMLElement, mirar: () => void, repintar: () => void }} */
function crearAvisos(app) {
  const el = crear('div', 'estado-avisos');
  const lista = crear('div', 'estado-avisos__lista');
  lista.setAttribute('role', 'status');
  const copiar = crear('button', 'estado-avisos__copiar');
  copiar.type = 'button';
  const ver = crear('details', 'estado-avisos__ver');
  const texto = crear('pre', 'estado-avisos__informe');
  texto.tabIndex = 0;
  for (const e of [ver, texto]) e.setAttribute('data-no-arrastra', '');
  const rotulo = crear('summary');
  rotular(rotulo, 'estado.report.see');
  ver.append(rotulo, texto);
  const nota = crear('p', 'estado-avisos__nota');
  rotular(nota, 'estado.report.note');
  el.append(lista, copiar, nota, ver);

  let visto = '';
  let dicho = null;
  const rotularCopiar = (clave = 'estado.report.copy') => { copiar.textContent = t(clave); };
  rotularCopiar();
  ver.addEventListener('toggle', () => { if (ver.open) texto.textContent = paraElInforme(app); });
  copiar.addEventListener('click', async () => {
    texto.textContent = paraElInforme(app);
    clearTimeout(dicho);
    try {
      await navigator.clipboard.writeText(texto.textContent);
      rotularCopiar('estado.report.copied');
    } catch {
      // Sin permiso para copiar: a la vista y elegido, que se copie a mano
      ver.open = true;
      getSelection().selectAllChildren(texto);
      rotularCopiar('estado.report.byHand');
    }
    dicho = setTimeout(rotularCopiar, 4000);
  });

  function pintar() {
    const avisos = avisosDe(situacion(app));
    lista.replaceChildren(...(avisos.length
      ? avisos.map(a => crear('p', `estado-aviso${a.calla ? ' estado-aviso--calla' : ''}`, t(`estado.av.${a.id}`, a.datos)))
      : [crear('p', 'estado-aviso estado-aviso--bien', t('estado.av.ok'))]));
  }
  function mirar() {
    const ahora = JSON.stringify(avisosDe(situacion(app)));
    if (ahora === visto) return;
    visto = ahora;
    pintar();
  }
  return { el, mirar, repintar: () => { pintar(); rotularCopiar(); } };
}

/** La pestaña de los módulos. @returns {{ el: HTMLElement, mirar: () => void, repintar: () => void }} */
function crearModulos(app, ir) {
  const el = crear('div', 'estado-modulos');
  const resumen = crear('p', 'estado-resumen');
  resumen.setAttribute('role', 'status');
  const lista = crear('div', 'estado-lista');
  lista.setAttribute('data-no-arrastra', '');
  el.append(resumen, lista);

  /** Lo que se ha abierto o cerrado a mano; si no, abiertos los paneles con algo en marcha */
  const paneles = new Map();
  let elegido = null;
  let visto = '';
  let ultimo = null;

  const cable = (rotulo, modulo) => {
    const b = crear('button', 'estado-cable', rotulo);
    b.type = 'button';
    b.dataset.foco = `cable:${rotulo}`;
    b.addEventListener('click', () => elegir(modulo));
    return b;
  };
  const cables = (clave, suyos, rotulo) => {
    const fila = crear('div', 'estado-cables');
    fila.append(crear('span', 'estado-cables__que', t(clave)));
    if (suyos.length) fila.append(...suyos.map(c => cable(rotulo(c), c.modulo)));
    else fila.append(crear('span', 'estado-cables__nada', t('estado.nothing')));
    return fila;
  };

  function pintarModulo(m) {
    const caja = crear('div', `estado-modulo estado-modulo--${m.estado}`);
    const b = crear('button', 'estado-modulo__nombre');
    b.type = 'button';
    b.dataset.foco = m.id;
    b.setAttribute('aria-expanded', String(m.id === elegido));
    b.append(crear('span', '', t(m.nombre, m.datos)), crear('span', 'estado-modulo__como', t(`estado.is.${m.estado}`)));
    b.addEventListener('click', () => (m.id === elegido ? elegir(null) : elegir(m.id)));
    caja.append(b);
    if (m.id !== elegido) return caja;
    const detalle = crear('div', 'estado-detalle');
    detalle.append(
      cables('estado.in', m.entra, c => `${getLabelForSource(c.clavija)} → ${getLabelForDest(c.por)}`),
      cables('estado.out', m.sale, c => getLabelForDest(c.clavija))
    );
    if (m.llega.length) detalle.append(crear('p', 'estado-detalle__llega', t('estado.reaches', { n: m.llega.join(', ') })));
    caja.append(detalle);
    return caja;
  }

  function pintar() {
    const { paneles: suyos, salen, cerrados } = ultimo;
    resumen.textContent = !isEncendido() ? t('estado.sum.off')
      : app.engine.muted ? t('estado.av.muted')
      : salen.length ? t('estado.sum.on', { n: salen.join(', ') })
        : cerrados.length ? t('estado.sum.closed', { n: cerrados.join(', ') }) : t('estado.sum.none');
    const foco = lista.contains(document.activeElement) ? document.activeElement.dataset.foco : null;
    const alto = lista.scrollTop;
    lista.replaceChildren(...suyos.map(({ panel, enMarcha, modulos }) => {
      const abierto = paneles.get(panel) ?? enMarcha > 0;
      const caja = crear('div', 'estado-panel');
      const b = crear('button', 'estado-panel__nombre');
      b.type = 'button';
      b.dataset.foco = `panel:${panel}`;
      b.setAttribute('aria-expanded', String(abierto));
      b.append(crear('span', '', t('estado.panel', { n: panel })), crear('span', 'estado-panel__cuantos', enMarcha ? t('estado.active', { n: enMarcha }) : ''));
      b.addEventListener('click', () => { paneles.set(panel, !abierto); pintar(); });
      caja.append(b);
      if (abierto) caja.append(...modulos.map(pintarModulo));
      return caja;
    }));
    lista.scrollTop = alto;
    if (foco) [...lista.querySelectorAll('[data-foco]')].find(b => b.dataset.foco === foco)?.focus({ preventScroll: true });
  }

  function elegir(id) {
    elegido = id;
    if (id) paneles.set(ultimo.paneles.find(p => p.modulos.some(m => m.id === id)).panel, true);
    pintar();
    if (!id) return;
    const b = lista.querySelector(`[data-foco="${id}"]`);
    b.focus({ preventScroll: true });
    b.parentElement.scrollIntoView({ block: 'nearest' });
    ir(id);
  }

  /** Se mira siempre, y se pinta solo si algo ha cambiado */
  function mirar() {
    ultimo = mirarSynthi(app);
    const ahora = JSON.stringify([ultimo, isEncendido(), !!app.engine.muted]);
    if (ahora === visto) return;
    visto = ahora;
    pintar();
  }
  return { el, mirar, repintar: () => ultimo && pintar() };
}

/** @returns {ReturnType<typeof crearVentana>} */
export function crearVentanaEstado(app) {
  let reloj = null;
  let puesta = null;
  const ventana = crearVentana({
    id: 'estado',
    titulo: 'estado.title',
    alCambiar: (abierta) => {
      clearInterval(reloj);
      reloj = abierta ? setInterval(() => puesta.mirar(), MS_MIRAR) : null;
      if (abierta) puesta.mirar();
    }
  });
  const pestanas = [
    { id: 'modules', ...crearModulos(app, id => irA(id, ventana.el)) },
    { id: 'alerts', ...crearAvisos(app) }
  ];
  const barra = crear('div', 'estado-pestanas');
  barra.setAttribute('role', 'tablist');
  const poner = (p) => {
    puesta = p;
    for (const { boton, el } of pestanas) {
      boton.setAttribute('aria-selected', String(el === p.el));
      boton.tabIndex = el === p.el ? 0 : -1;
      el.hidden = el !== p.el;
    }
    if (ventana.abierta) p.mirar();
  };
  for (const [i, p] of pestanas.entries()) {
    p.boton = crear('button', 'estado-pestana');
    p.boton.type = 'button';
    p.boton.id = `estado-pestana-${p.id}`;
    p.boton.setAttribute('role', 'tab');
    p.boton.dataset.pestana = p.id;
    rotular(p.boton, `estado.tab.${p.id}`);
    p.boton.addEventListener('click', () => poner(p));
    p.boton.addEventListener('keydown', (e) => {
      const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!paso) return;
      e.preventDefault();
      e.stopPropagation();
      const otra = pestanas[(i + paso + pestanas.length) % pestanas.length];
      poner(otra);
      otra.boton.focus();
    });
    p.el.setAttribute('role', 'tabpanel');
    p.el.setAttribute('aria-labelledby', p.boton.id);
    barra.append(p.boton);
  }
  ventana.cuerpo.append(barra, ...pestanas.map(p => p.el));
  poner(pestanas[0]);
  onLocaleChange(() => { for (const p of pestanas) p.repintar(); });
  return ventana;
}
