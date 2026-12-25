/**
 * «Cómo está el Synthi»: una ventana con sus módulos en árbol, por paneles. De cada uno, cómo está, qué le entra y a dónde sale; al
 * tocarlo, la vista va a él. Lo que se cuenta sale de estado/arbol.js. Se mira cada segundo, y solo con la ventana abierta.
 *
 * @module estado/ventana
 */

import { onLocaleChange, t } from '../i18n/index.js';
import { moduloDe } from '../tutoriales/modulos.js';
import { ladoDeCerca } from '../tutoriales/sitio.js';
import { porSacar, sacar, suelto, traer } from '../tutoriales/aparte.js';
import { getLabelForDest, getLabelForSource } from '../ui/matrixTooltip.js';
import { crearVentana } from '../ui/ventanaFlotante.js';
import { isEncendido } from '../utils/corriente.js';
import { zonaLibre } from '../utils/zonaLibre.js';
import { arbolDe, clavijasDe, libreAlLado } from './arbol.js';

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
    const ahora = JSON.stringify([ultimo, isEncendido()]);
    if (ahora === visto) return;
    visto = ahora;
    pintar();
  }
  return { el, mirar, repintar: () => ultimo && pintar() };
}

/** @returns {ReturnType<typeof crearVentana>} */
export function crearVentanaEstado(app) {
  let reloj = null;
  const ventana = crearVentana({
    id: 'estado',
    titulo: 'estado.title',
    alCambiar: (abierta) => {
      clearInterval(reloj);
      reloj = abierta ? setInterval(modulos.mirar, MS_MIRAR) : null;
      if (abierta) modulos.mirar();
    }
  });
  const modulos = crearModulos(app, id => irA(id, ventana.el));
  ventana.cuerpo.append(modulos.el);
  onLocaleChange(modulos.repintar);
  return ventana;
}
