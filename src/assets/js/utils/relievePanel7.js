/**
 * Los mandos del panel 7 en relieve, para el lienzo WebGL del mueble (ui/pintorRelieve.js): qué forma
 * tienen y dónde está cada uno. Sin WebGL ni DOM, salvo leerMandos.
 * Estudio: module_research/mueble/estudio.md, «El panel 7 en relieve».
 *
 * Cada mando es una pieza hueca (discos y cajas apilados, perfilesMandos.js) puesta sobre su dibujo.
 * Lo que se ve desde arriba lleva la textura del propio panel, en su mismo sitio; las paredes, un
 * color. Así enseña siempre lo que enseña el panel (la escala girada, el color del capuchón), y con
 * altura 0 cada cara cae en su dibujo: al aplanarse el pupitre no hay salto.
 *
 * Lo que se mueve de sitio (deslizadores, palancas, joysticks, teclas) se lee del panel cuando se
 * fotografía para su textura (leerMandos): la forma y la imagen son del mismo momento.
 */

import panel7Blueprint from '../panelBlueprints/panel7.blueprint.js';
import { channelPlacement, joystickPlacement, sequencerPlacement } from './panel7Geometry.js';
import { PERFILES_MANDOS as PERFILES } from './perfilesMandos.js';

export const PANEL_EN_RELIEVE = 'panel-output';
/** El lado del panel, en sus px. */
const LADO = 760;
/**
 * Los números de cada vértice: x, y y altura (px del panel) · u, v (de 0 a 1 en la textura; en una
 * sombra, de −1 a 1 desde su centro) · su color · cuánto color y cuánto textura, si aparece al
 * inclinarse (lo que no está en el dibujo) y cuánto tapa como sombra.
 */
export const CAMPOS = Object.freeze([3, 2, 3, 3]);
export const POR_VERTICE = CAMPOS.reduce((a, b) => a + b);

/** De dónde viene la luz: de delante y un poco de la izquierda. */
const LUZ = (115 * Math.PI) / 180;
/** Un sitio liso de la chapa, para tapar las palancas dibujadas. */
const CHAPA = [148, 130];
/**
 * Lo que se va a un lado el botón del joystick, en px, por cada 1 % que se mueve el dibujado: ese
 * recorre toda la cazoleta, y el palo de verdad solo se inclina.
 */
const PALO_POR_CIENTO = 0.5;
/** La imagen del asa va en su propia textura: a partir de esta coordenada, la de esa. */
const EN_LA_PIEL = 2;
const { capWidth: ASA_ANCHO, capHeight: ASA_ALTO } = panel7Blueprint.outputChannelUI.fader;
/** Los gajos de la tapa de una perilla. */
const GAJOS = 32;

/**
 * ¿Es este cambio el de un fader o una perilla que se mueve? Se mueven en el relieve, sin foto.
 * También lo que escriben al moverse y no se ve: su número, escondido, y lo que lee un lector de pantalla.
 * @param {MutationRecord} m en el panel 7
 */
export function seMueveEnRelieve(m) {
  const el = m.target?.nodeType === 3 ? m.target.parentElement : m.target;
  if (!el?.closest?.('.output-channel-module, .panel7-joystick')) return false;
  if (el.closest('.output-channel__value, .knob-value')) return true;
  return m.type === 'attributes' && !!el.closest('.knob') && /^(style|aria-value)/.test(m.attributeName);
}

/**
 * Dónde está la base de cada mando, en px del panel, por tipos. El de un deslizador es su cero.
 * @returns {Record<'perilla'|'reloj'|'tecla'|'asa'|'interruptor'|'joystick', number[][]>}
 */
export function sitiosDeLosMandos({ layout, outputChannelUI: ui } = panel7Blueprint) {
  const centro = ({ x, y, w, h }) => [x + w / 2, y + h / 2];
  const secuenciador = sequencerPlacement(layout.sequencer);
  const joysticks = [joystickPlacement(layout.joystickLeft), joystickPlacement(layout.joystickRight, true)];
  const canales = layout.outputChannels.boxes.map(box => ({ ...channelPlacement(ui, box), eje: box.x + box.w / 2 }));
  return {
    perilla: [...joysticks, ...canales].flatMap(m => m.knobs),
    reloj: [centro(secuenciador.clockRate)],
    tecla: secuenciador.keys.map(centro),
    asa: canales.map(c => [c.eje, ui.fader.scaleBottom]),
    interruptor: [...secuenciador.switches.map(centro), ...canales.map(c => c.switch)],
    joystick: joysticks.map(j => j.pad)
  };
}

const SITIOS = sitiosDeLosMandos();

/**
 * Cómo está ahora cada mando de los que se mueven de sitio, leído del panel vivo, en el orden de
 * sitiosDeLosMandos.
 * @param {Element|null} panel
 */
export function leerMandos(panel, { outputChannelUI: { fader } } = panel7Blueprint, { asasAparte = false } = {}) {
  if (!panel) return {};
  const todos = (sel) => [...panel.querySelectorAll(sel)];
  const recorrido = fader.scaleBottom - fader.scaleTop;
  const desvio = (v) => (parseFloat(v || '50') - 50) * PALO_POR_CIENTO;
  return {
    asa: todos('.output-channel__slider')
      .map(s => ({ y: fader.scaleBottom - recorrido * (s.value - s.min) / (s.max - s.min), ...(asasAparte ? { aparte: true } : {}) })),
    perilla: [...todos('.panel7-joystick .knob-inner'), ...todos('.output-channel-module .knob-inner')]
      .map(p => ({ giro: parseFloat(/rotate\((-?[\d.]+)deg/.exec(p.style.transform)?.[1] || 0) })),
    interruptor: [...todos('.panel7-seq-switch .toggle-switch__lever'), ...todos('.output-channel__switch-wrap .toggle-switch__lever')]
      .map(p => ({ arriba: !p.classList.contains('is-down') })),
    joystick: todos('.panel7-joystick-pad .joystick-handle')
      .map(a => ({ dx: desvio(a.style.left), dy: desvio(a.style.top) })),
    tecla: todos('.panel7-seq-button').map(b => ({ pulsada: b.matches('.is-pressed, :active') }))
  };
}

/**
 * Los valores de una textura a la que se le ha puesto un trozo: de los mandos que caen en él, los de
 * ahora; de los demás, los de antes, que es lo que su imagen enseña.
 * @param {{x:number, y:number, ancho:number, alto:number}} trozo px del panel
 */
export function mandosConTrozo(antes, ahora, trozo) {
  const dentro = (x, y) => x >= trozo.x && x <= trozo.x + trozo.ancho && y >= trozo.y && y <= trozo.y + trozo.alto;
  return Object.fromEntries(Object.entries(ahora).map(([tipo, lista]) => [tipo, lista.map((v, i) => {
    const viejo = antes?.[tipo]?.[i];
    const [x, y] = SITIOS[tipo][i] || [];
    return !viejo || (dentro(x, v.y ?? y) && dentro(x, viejo.y ?? y)) ? v : viejo;
  })]));
}

/**
 * Los triángulos de un mando, por capas: lo que va en la chapa y debajo de todo (la cazoleta, el
 * parche que tapa la palanca dibujada), su sombra y la pieza.
 */
function triangulosDeUno(tipo, x, y, valor) {
  const capas = { suelo: [], sombra: [], pieza: [] };
  let v = capas.suelo;
  const punto = (p, uv, color, mezcla, aparece = 0, sombra = 0) => {
    const k = sombra ? 1 : LADO;
    v.push(p[0], p[1], p[2], uv[0] / k, uv[1] / k, color[0] / 255, color[1] / 255, color[2] / 255, mezcla, aparece, sombra);
  };
  const NEGRO = [0, 0, 0];
  /** Un cuadrilátero: a-b por abajo, d-c por arriba. Sin `uv`, la textura de su mismo sitio. */
  const cara = (a, b, c, d, o) => {
    const esquinas = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const p = esquinas[i];
      punto(p, o.piel ? enLaPiel(p) : o.uv || p, o.colores ? o.colores[i] : o.color || NEGRO, o.mezcla ?? 1, o.aparece);
    }
  };
  const enLaPiel = (p) => [((p[0] - x) / ASA_ANCHO + 0.5 + EN_LA_PIEL) * LADO, ((p[1] - y) / ASA_ALTO + EN_LA_PIEL) * LADO];
  const gris = (g) => [g, g, g * 1.04];
  const deAbajoArriba = (g0, g1) => [gris(g0), gris(g0), gris(g1), gris(g1)];
  const claridad = (fi) => Math.max(0, Math.cos(fi - LUZ));
  const angulo = (i, n) => (i / n) * 2 * Math.PI;
  const enDisco = (d, f) => [d.x + d.r * Math.cos(f), d.y + d.r * Math.sin(f), d.h];

  /** Una mancha blanda en la chapa. */
  const sombra = (x, y, rx, ry, alfa) => {
    const esquinas = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [a, b] = esquinas[i];
      punto([x + a * rx, y + b * ry, 0], [a, b], NEGRO, 1, 1, alfa);
    }
  };
  /** Un tronco de cono entre dos discos: de atrás adelante, que así lo de delante tapa. */
  const tronco = (d0, d1, n, o) => {
    const trozos = [];
    for (let i = 0; i < n; i++) trozos.push({ i, f0: angulo(i, n), f1: angulo(i + 1, n), medio: angulo(i + 0.5, n) });
    trozos.sort((a, b) => Math.sin(a.medio) - Math.sin(b.medio));
    for (const { i, f0, f1, medio } of trozos) cara(enDisco(d0, f0), enDisco(d0, f1), enDisco(d1, f1), enDisco(d1, f0), o(medio, i));
  };
  /** Un disco: con `color`, o con la textura de su sitio. */
  const tapa = (d, n, { color, aparece } = {}) => {
    for (let i = 0; i < n; i++) {
      for (const p of [[d.x, d.y, d.h], enDisco(d, angulo(i, n)), enDisco(d, angulo(i + 1, n))]) punto(p, p, color || NEGRO, color ? 1 : 0, aparece);
    }
  };

  const piezas = {
    perilla(x, y) {
      const [b, t] = PERFILES.perilla;
      tronco({ x, y, ...b }, { x, y, ...t }, 56, (fi) => {
        const g = 24 + 34 * claridad(fi) ** 2 + 9 * Math.cos(14 * fi);
        return { colores: deAbajoArriba(g * 0.55, g * 1.1) };
      });
      tapa({ x, y, ...t }, GAJOS);
    },
    reloj(x, y) {
      const p = PERFILES.reloj.map(d => ({ x, y, ...d }));
      // El faldón cromado y el dial, con su dibujo; encima, la perilla
      for (const i of [1, 2]) tronco(p[i - 1], p[i], 48, () => ({ mezcla: 0 }));
      tronco(p[2], p[3], 48, (fi) => {
        const g = 20 + 40 * claridad(fi) ** 3 + 6 * Math.cos(20 * fi);
        return { colores: deAbajoArriba(g * 0.5, g) };
      });
      tapa(p[3], 32);
    },
    tecla(x, y, { pulsada = false }) {
      const p = PERFILES.tecla;
      const baja = pulsada ? 5 : 0;
      const en = ([x0, y0, x1, y1], h) => [[x + x0, y + y0, h], [x + x1, y + y0, h], [x + x1, y + y1, h], [x + x0, y + y1, h]];
      /** Las cuatro paredes: atrás, los lados y delante. Devuelve su tapa. */
      const bloque = (c0, h0, c1, h1, grises) => {
        const [a, b] = [en(c0, h0), en(c1, h1)];
        [[0, 1], [3, 0], [1, 2], [2, 3]].forEach(([i, j], k) => cara(a[i], a[j], b[j], b[i], { colores: deAbajoArriba(...grises[k]) }));
        return b;
      };
      const negro = [16, 16];
      bloque(p[0].caja, 0, p[0].caja, p[1].h - baja, [negro, negro, negro, negro]);
      const arriba = bloque(p[1].caja, p[1].h - baja, p[2].caja, p[2].h - baja, [[150, 150], [128, 140], [66, 80], [92, 112]]);
      cara(...arriba, { mezcla: 0 });
    },
    asa(x, y, { aparte = false }) {
      // La planta es la de su dibujo: estrecha por detrás y ancha por delante
      const { h, caja: [, y0, ancho, y1] } = PERFILES.asa[1];
      const en = (z) => [[x - 7, y + y0, z], [x + 7, y + y0, z], [x + ancho, y + y1, z], [x - ancho, y + y1, z]];
      const [a, c] = [en(0), en(h)];
      for (const [i, j, g] of [[0, 1, 40], [3, 0, 92], [1, 2, 18], [2, 3, 34]]) cara(a[i], a[j], c[j], c[i], { colores: deAbajoArriba(g * 0.6, g) });
      cara(...c, { mezcla: 0, piel: aparte });
    },
    interruptor(x, y, { arriba = false }) {
      const [pie, tuerca, punta] = PERFILES.interruptor;
      tronco({ x, y, ...pie }, { x, y, ...tuerca }, 6, (fi) => ({ color: gris(95 + 95 * claridad(fi)), aparece: 1 }));
      tapa({ x, y, ...tuerca }, 6, { color: gris(176), aparece: 1 });
      tapa({ x, y, h: tuerca.h, r: 3.6 }, 12, { color: gris(52), aparece: 1 });
      const extremo = { x, y: y + (arriba ? -3.4 : 3.4), ...punta };
      tronco({ x, y, h: tuerca.h, r: 1.1 }, extremo, 10, (fi) => ({ color: gris(105 + 120 * claridad(fi) ** 2), aparece: 1 }));
      tapa(extremo, 10, { color: gris(225), aparece: 1 });
    },
    joystick(x, y, { dx = 0, dy = 0 }) {
      const [, cuello, boton] = PERFILES.joystick;
      const k = cuello.h / boton.h;
      const discos = [{ x, y, h: 0, r: 4 }, { ...cuello, x: x + dx * k, y: y + dy * k }, { ...boton, x: x + dx, y: y + dy }];
      const negro = (fi, i) => {
        const g = 22 + 50 * claridad(fi) ** 3 + (i % 2) * 7;
        return { colores: deAbajoArriba(g * 0.7, g), aparece: 1 };
      };
      tronco(discos[0], discos[1], 24, negro);
      tronco(discos[1], discos[2], 36, negro);
      tapa(discos[2], 28, { color: gris(66), aparece: 1 });
    }
  };

  if (tipo === 'joystick') {
    const k = PERFILES.joystick[0].r / 62;
    const aros = [[62, 74], [60, 20], [52, 15], [38, 24], [22, 12], [0, 6]];
    // El reflejo de la luz en la pared del fondo, arriba a la derecha
    const tono = (r, f, g) => gris(g + (r < 56 && r > 30 ? 95 * Math.max(0, Math.cos(f + 0.95)) ** 14 : 0));
    const en = (r, f) => [x + r * k * Math.cos(f), y + r * k * Math.sin(f), 0];
    for (let n = 0; n + 1 < aros.length; n++) {
      const [[r0, g0], [r1, g1]] = [aros[n], aros[n + 1]];
      for (let i = 0; i < 48; i++) {
        const [f0, f1] = [angulo(i, 48), angulo(i + 1, 48)];
        cara(en(r0, f0), en(r0, f1), en(r1, f1), en(r1, f0), { colores: [tono(r0, f0, g0), tono(r0, f1, g0), tono(r1, f1, g1), tono(r1, f0, g1)], aparece: 1 });
      }
    }
  }
  if (tipo === 'interruptor') {
    cara(...[[-7, -12.5], [7, -12.5], [7, 12.5], [-7, 12.5]].map(([a, b]) => [x + a, y + b, 0]), { mezcla: 0, aparece: 1, uv: CHAPA });
  }
  if (tipo === 'asa' && valor.aparte) {
    // No está en la foto: su dibujo, con su sombra, en la chapa
    const [x0, x1, y1] = [x - ASA_ANCHO / 2, x + ASA_ANCHO / 2, y + ASA_ALTO];
    cara([x0, y, 0], [x1, y, 0], [x1, y1, 0], [x0, y1, 0], { mezcla: 0, piel: true });
  }
  v = capas.sombra;
  if (tipo === 'perilla') { sombra(x + 9, y + 2, 31, 25, 0.5); sombra(x, y, 24, 24, 0.55); }
  if (tipo === 'reloj') sombra(x + 8, y + 2, 40, 34, 0.5);
  if (tipo === 'asa') sombra(x + 8, y + 15, 23, 21, 0.55);
  if (tipo === 'interruptor') sombra(x + 3, y + 1, 12, 10, 0.4);
  v = capas.pieza;
  piezas[tipo](x, y, valor);
  return capas;
}

/**
 * Los triángulos de todos los mandos, ya ordenados de lejos a cerca: no hay búfer de profundidad.
 * @returns {(valores?: ReturnType<typeof leerMandos>) => Float32Array} POR_VERTICE números por
 *   vértice. Guarda los de cada mando, y la vez siguiente solo rehace los que se han movido
 */
export function crearTriangulos(sitios = SITIOS) {
  const mandos = Object.entries(sitios).flatMap(([tipo, lista]) => lista.map(([x, y], i) => ({ tipo, i, x, y })));
  let todo = null;
  let foto = {};
  const triangulos = (valores = {}) => {
    foto = valores;
    for (const m of mandos) {
      const valor = valores[m.tipo]?.[m.i] || {};
      const firma = JSON.stringify(valor);
      if (firma === m.firma) continue;
      m.firma = firma;
      m.ahora = valor.y ?? m.y;
      m.capas = triangulosDeUno(m.tipo, m.x, m.ahora, valor);
    }
    // Las piezas de atrás, antes; en la misma fila, de derecha a izquierda (el panel queda a la
    // derecha de quien mira)
    const porOrden = [...mandos].sort((a, b) => a.ahora - b.ahora || b.x - a.x);
    const trozos = ['suelo', 'sombra', 'pieza'].flatMap(capa => porOrden.map(m => ({ m, v: m.capas[capa] })));
    todo = new Float32Array(trozos.reduce((n, t) => n + t.v.length, 0));
    for (const m of mandos) { m.sitio = []; m.puesta = m.ahora; m.girada = 0; }
    let d = 0;
    for (const { m, v } of trozos) {
      todo.set(v, d);
      if (v.length) m.sitio.push([d, d + v.length]);
      d += v.length;
    }
    return todo;
  };
  /**
   * Lleva los faders y las perillas a donde están ahora, sin rehacer nada: la foto sigue siendo la
   * de antes, y de ella se gira la tapa.
   * @param {Object} vivos leerMandos, de ahora
   * @returns {number[][]} los trozos de la lista que han cambiado, [desde, hasta)
   */
  triangulos.mover = (vivos) => {
    const cambiados = [];
    if (!todo) return cambiados;
    for (const m of mandos) {
      const vivo = vivos[m.tipo]?.[m.i];
      if (m.tipo === 'asa' && vivo && vivo.y !== m.puesta) {
        for (const [a, b] of m.sitio) {
          for (let i = a + 1; i < b; i += POR_VERTICE) todo[i] += vivo.y - m.puesta;
          cambiados.push([a, b]);
        }
        m.puesta = vivo.y;
      }
      const giro = m.tipo === 'perilla' && vivo ? vivo.giro - (foto.perilla?.[m.i]?.giro ?? vivo.giro) : 0;
      if (giro !== m.girada) {
        const [c, s] = [Math.cos(giro * Math.PI / 180), Math.sin(giro * Math.PI / 180)];
        const b = m.sitio.at(-1)[1];
        const a = b - GAJOS * 3 * POR_VERTICE;
        for (let i = a; i < b; i += POR_VERTICE) {
          const [dx, dy] = [todo[i] - m.x, todo[i + 1] - m.y];
          todo[i + 3] = (m.x + dx * c + dy * s) / LADO;
          todo[i + 4] = (m.y - dx * s + dy * c) / LADO;
        }
        m.girada = giro;
        cambiados.push([a, b]);
      }
    }
    return cambiados;
  };
  triangulos.todo = () => todo;
  return triangulos;
}
