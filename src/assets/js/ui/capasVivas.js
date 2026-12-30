/**
 * Lo que el Synthi enseña y se mueve solo —las agujas de los voltímetros, las cifras del
 * frecuencímetro y del secuenciador, las luces de las envolventes y de los enchufes, el tubo del osciloscopio—,
 * vivo también en la vista general, donde los paneles son fotos (ui/vistaHibrida.js y
 * ui/armarioLienzo.js). Norma de Carlos: de lejos no se toca, pero se ve.
 *
 * Rehacer la foto, aunque sea un trozo, cuesta decenas de ms en un móvil. Así que nada de esto
 * sale en ella (`limpiar`): va encima, en capas. Cada cosa se dibuja una sola vez, encendida y
 * suelta, en una lámina; y en cada fotograma cada capa es un trozo de esa lámina en su sitio, con
 * su giro. El tubo es ya un lienzo: se sube tal cual cuando el haz lo cambia.
 *
 * Los cambios los cuenta quien mira el panel (ui/instantaneasPaneles.js, `cambio`); el tubo, que
 * no deja rastro en el DOM, con su suceso `dibujado`. Aquí no se mira nada mientras nada cambia.
 *
 * Lo que tiene luz propia no se oscurece con la de los paneles ni con la de la sala (utils/corriente.js): el fondo de un
 * visor o de un voltímetro es otra vez el trozo de su panel, encima y con toda la luz. Y con el Synthi apagado, ni eso ni
 * las cifras ni los pilotos: solo las agujas, a oscuras.
 *
 * Si la lámina no se puede hacer, `fallo` y las fotos vuelven a llevarlo todo, como antes.
 */

import { createLogger } from '../utils/logger.js';
import { isEncendido, lucenLosVisores } from '../utils/corriente.js';
import { panelDe } from '../utils/paneles.js';
import { VENTANAS } from './velosPaneles.js';

const log = createLogger('CapasVivas');

/** Los lados de los paneles por dentro (px); los de la regleta son más bajos (`panelDe`). */
export const LADO = 760;
/** Aire alrededor de cada pieza de la lámina: el halo de las luces, y que no se mezclen al reducirla. */
const AIRE = 14;
/** Lo que tiene que girar una aguja para volver a pintarla (grados): menos no se ve ni de cerca. */
export const GIRO_MINIMO = 0.08;
/** Píxeles de la lámina por px de la web. */
export const ESCALA_LAMINA = 2;

/** Una copia, en la esquina de su caja, esté donde esté la suya. */
const EN_SU_SITIO = { position: 'absolute', left: '0', top: '0', margin: '0', transform: 'none' };

const AGUJA = '.voltmeter__needle';
const CIFRA_FRECUENCIA = '.freq-meter-display > g';
const CIFRA_SECUENCIADOR = '.seq-7seg';
/** Cada clase de luz, con la que se enciende. Las de los enchufes lucen más o menos (ui/regletaClavijas.js) */
const LUCES = { '.envelope-shaper__led': 'envelope-shaper__led--active', '.regleta-piloto': 'esta-viva' };
const LUZ = Object.keys(LUCES).join();
const BRILLO = { 'nivel-1': 0.35, 'nivel-2': 0.6, 'nivel-3': 0.8 };
const TUBO = '.gould-screen';
const TODO = [AGUJA, '.freq-meter-display', CIFRA_SECUENCIADOR, LUZ, TUBO].join();

/** ¿Ha cambiado algo que va en una capa, y no en la foto? */
export const esDeUnaCapa = (m) => typeof m.target?.closest === 'function' && !!m.target.closest(TODO);

/** La copia del panel que se fotografía, sin nada de lo que va en las capas. */
export function quitarLoVivo(clon) {
  for (const el of clon.querySelectorAll(`${AGUJA}, ${TUBO}`)) el.style.visibility = 'hidden';
  for (const el of clon.querySelectorAll('.freq-meter-display__seg.is-on')) el.classList.remove('is-on');
  for (const el of clon.querySelectorAll('.seq-7seg__seg.--on')) el.classList.remove('--on');
  for (const [cual, clase] of Object.entries(LUCES)) for (const el of clon.querySelectorAll(`${cual}.${clase}`)) el.classList.remove(clase);
  for (const el of clon.querySelectorAll('.regleta-piloto')) el.className = 'regleta-piloto';
}

/** Los grados de un `rotate(a, x, y)`. */
const giroDe = (el) => parseFloat(/rotate\(\s*(-?[\d.eE+-]+)/.exec(el.getAttribute('transform') || '')?.[1] ?? 0);

/** Los segmentos de una cifra, cada uno con su nombre en la lámina, y con qué clase se encienden. */
const segmentosDe = (cifra) => [...cifra.querySelectorAll('.freq-meter-display__seg, .seq-7seg__seg')];

/**
 * @param {Object} o
 * @param {(id: string) => HTMLElement|null} o.panel
 * @param {{fotografiarLamina: Function}} o.fotografo utils/instantaneaPanel.js
 * @param {(id: string) => void} o.alCambiar hay que volver a pintar lo de ese panel
 * @param {(ids: string[]) => void} [o.alFallar] no hay lámina: las fotos de esos paneles vuelven a llevarlo todo
 */
export function crearCapasVivas({ panel, fotografo, alCambiar, alFallar = () => {}, doc = document }) {
  /** Por panel, sus capas: [{ el, pieza, x, y, dx, dy… }] (px del panel) */
  const capas = new Map();
  /** La lámina y qué hay en ella: nombre → { x, y, ancho, alto }, en px de la web. */
  const sitios = new Map();
  let lamina = null;
  let fallo = false;
  let haciendose = null;
  const oyendo = [];

  /** En px del panel, sin contar la escala con que se ve. El armario está siempre de frente. */
  function cajaEnPanel(p, el) {
    const de = p.getBoundingClientRect();
    // Sin esto, lo suyo no saldría ni en la foto ni en su capa, y callando
    if (!de.width) throw new Error(`${p.id} no se puede medir`);
    const k = p.offsetWidth / de.width;
    const c = el.getBoundingClientRect();
    return { x: (c.left - de.left) * k, y: (c.top - de.top) * k, ancho: c.width * k, alto: c.height * k };
  }

  /** Donde la pinta el navegador: una caja sin transformar empieza en un px entero. */
  const cuadrada = (c) => ({ ...c, x: Math.round(c.x), y: Math.round(c.y) });

  /** A un px entero, como el navegador, que cuenta en sesentaicuatroavos: medido con el zoom, 214,5 llega como 214,49997. */
  const alPx = (v) => Math.round(Math.round(v * 64) / 64);

  /** Una pieza de la lámina: un trozo de la web, suelto, con la caja que hay que fotografiar de él. */
  const piezas = [];
  function pieza(nombre, caja, hacer) {
    if (sitios.has(nombre)) return;
    sitios.set(nombre, { x: 0, y: 0, ancho: caja.ancho + 2 * AIRE, alto: caja.alto + 2 * AIRE });
    piezas.push({ nombre, hacer });
  }
  /** Envuelve una copia para que su caja quede a `AIRE` del borde de la pieza. */
  function colgar(copia, { ancho, alto }, { x = 0, y = 0 } = {}) {
    const caja = doc.createElement('div');
    caja.style.cssText = `position:absolute;left:${AIRE - x}px;top:${AIRE - y}px;width:${ancho}px;height:${alto}px`;
    caja.appendChild(copia);
    return caja;
  }

  function buscarAgujas(id, p) {
    return [...p.querySelectorAll(AGUJA)].flatMap((el) => {
      const svg = el.ownerSVGElement;
      const dial = cuadrada(cajaEnPanel(p, svg));
      const cristal = cajaEnPanel(p, svg.parentElement);
      if (!dial.ancho) return [];
      const k = dial.ancho / parseFloat(svg.getAttribute('viewBox').split(/[\s,]+/)[2]);
      const [x1, y1, y2] = ['x1', 'y1', 'y2'].map(a => parseFloat(el.getAttribute(a)) * k);
      const caja = { x: x1, y: y2, ancho: 0, alto: y1 - y2 };
      pieza('aguja', caja, () => {
        const copia = svg.cloneNode(true);
        for (const otro of copia.querySelectorAll('rect, path, text, circle, line')) if (!otro.matches(AGUJA)) otro.remove();
        copia.querySelector(AGUJA).removeAttribute('transform');
        copia.style.overflow = 'visible';
        return colgar(copia, dial, caja);
      });
      const eje = { x: dial.x + x1, y: dial.y + y1 };
      // El eje queda por debajo del cristal: lo que asoma lo vuelve a tapar el panel
      const bajo = alPx(cristal.y + cristal.alto);
      return [{
        el, aguja: true, pieza: 'aguja', x: dial.x + caja.x - AIRE, y: dial.y + caja.y - AIRE, eje, giro: giroDe(el), pintado: NaN,
        tapa: { x: cristal.x, y: bajo, ancho: cristal.ancho, alto: eje.y + AIRE - bajo }
      }];
    });
  }

  function buscarCifras(id, p) {
    return [...p.querySelectorAll(`${CIFRA_FRECUENCIA}, ${CIFRA_SECUENCIADOR}`)].flatMap((el) => {
      const svg = el.ownerSVGElement || null;
      const tipo = svg ? 'frecuencia' : 'secuenciador';
      const caja = svg ? cajaEnPanel(p, el) : cuadrada(cajaEnPanel(p, el));
      if (!caja.ancho) return [];
      const marco = svg ? cajaEnPanel(p, svg) : caja;
      const enSuMarco = { x: caja.x - marco.x, y: caja.y - marco.y };
      const segmentos = segmentosDe(el).map((seg, i) => {
        const nombre = `${tipo}-${i}`;
        pieza(nombre, caja, () => {
          const copia = (svg || el).cloneNode(true);
          // De las cifras, solo la primera; y de ella, un segmento encendido
          if (svg) [...copia.children].forEach((g, n) => { if (n !== [...svg.children].indexOf(el)) g.remove(); });
          segmentosDe(copia).forEach((s, n) => { if (n === i) s.classList.add(svg ? 'is-on' : '--on'); else s.remove(); });
          if (svg) Object.assign(copia.style, { ...EN_SU_SITIO, width: `${marco.ancho}px`, height: `${marco.alto}px`, overflow: 'visible' });
          return colgar(copia, marco, enSuMarco);
        });
        return { seg, nombre, clase: svg ? 'is-on' : '--on' };
      });
      return [{ el, segmentos, x: caja.x - AIRE, y: caja.y - AIRE, encendidos: leerSegmentos(segmentos) }];
    });
  }
  const leerSegmentos = (segmentos) => segmentos.filter(s => s.seg.classList.contains(s.clase)).map(s => s.nombre);

  /** Cuánto luce: 0, apagada; 1, del todo. */
  const encendida = (el) => {
    const [cual, clase] = Object.entries(LUCES).find(([c]) => el.matches(c));
    if (!el.classList.contains(clase)) return 0;
    return cual === '.regleta-piloto' ? BRILLO[Object.keys(BRILLO).find(n => el.classList.contains(n))] ?? 1 : 1;
  };
  function buscarLuces(id, p) {
    return [...p.querySelectorAll(LUZ)].flatMap((el) => {
      const caja = cajaEnPanel(p, el);
      if (!caja.ancho) return [];
      const [cual, clase] = Object.entries(LUCES).find(([c]) => el.matches(c));
      const nombre = `luz${cual}`;
      pieza(nombre, caja, () => {
        const copia = el.cloneNode(true);
        copia.classList.add(clase);
        Object.assign(copia.style, EN_SU_SITIO, { opacity: '1', visibility: 'visible' });
        return colgar(copia, caja);
      });
      return [{ el, luz: true, pieza: nombre, x: caja.x - AIRE, y: caja.y - AIRE, encendida: encendida(el) }];
    });
  }

  /** Los fondos que lucen: el dial de un voltímetro, los visores y el cristal del osciloscopio. */
  function buscarVentanas(id, p) {
    return [...p.querySelectorAll(VENTANAS)].flatMap((el) => {
      const caja = cajaEnPanel(p, el);
      return caja.ancho ? [{ el, ventana: true, ...caja }] : [];
    });
  }

  function buscarTubos(id, p) {
    return [...p.querySelectorAll(TUBO)].flatMap((el) => {
      const caja = cajaEnPanel(p, el);
      if (!caja.ancho) return [];
      const capa = { el, tubo: true, id: `tubo-${id}`, ...caja, sucio: true };
      const alDibujar = () => { capa.sucio = true; alCambiar(id); };
      el.addEventListener('dibujado', alDibujar);
      oyendo.push(() => el.removeEventListener('dibujado', alDibujar));
      return [capa];
    });
  }

  /** Las piezas, en filas, y la foto de todas. */
  async function hacerLamina() {
    let [x, y, alto, ancho] = [0, 0, 0, 0];
    for (const { nombre } of piezas) {
      const s = sitios.get(nombre);
      s.ancho = Math.ceil(s.ancho);
      s.alto = Math.ceil(s.alto);
      if (x + s.ancho > 512) { x = 0; y += alto; alto = 0; }
      Object.assign(s, { x, y });
      x += s.ancho;
      alto = Math.max(alto, s.alto);
      ancho = Math.max(ancho, x);
    }
    const copias = piezas.map(({ nombre, hacer }) => ({ nodo: hacer(), ...sitios.get(nombre) }));
    lamina = await fotografo.fotografiarLamina(copias, { ancho, alto: y + alto, escala: ESCALA_LAMINA });
    lamina.medidas = { ancho, alto: y + alto };
  }

  /** Un trozo de la lámina, de 0 a 1. */
  function trozoDe(nombre) {
    const s = sitios.get(nombre);
    const { ancho, alto } = lamina.medidas;
    return { x: s.x / ancho, y: s.y / alto, w: s.ancho / ancho, h: s.alto / alto };
  }

  /** Lo que hay que pintar ahora de un panel, en px suyos: de la lámina, del tubo o del propio panel. */
  function loDe(id) {
    const salida = [];
    const conLuz = isEncendido();
    const visores = lucenLosVisores();
    for (const c of capas.get(id) || []) {
      if (c.ventana) {
        if (conLuz) salida.push({ de: 'panel', propia: true, fondo: true, x: c.x, y: c.y, ancho: c.ancho, alto: c.alto, trozo: { x: c.x / LADO, y: c.y / LADO, w: c.ancho / LADO, h: c.alto / LADO } });
        continue;
      }
      if (c.tubo) { if (conLuz) salida.push({ de: c.id, propia: true, x: c.x, y: c.y, ancho: c.ancho, alto: c.alto }); continue; }
      if (!lamina) continue;
      const poner = (nombre, giro, alfa) => {
        const { ancho, alto } = sitios.get(nombre);
        c.trozos ??= {};
        salida.push({ de: 'lamina', propia: conLuz, x: c.x, y: c.y, ancho, alto, trozo: c.trozos[nombre] ??= trozoDe(nombre), ...(giro && { giro }), ...(alfa < 1 && { alfa }) });
      };
      if (c.aguja) {
        c.pintado = c.giro;
        poner(c.pieza, { grados: c.giro, x: c.eje.x, y: c.eje.y });
        const t = c.tapa;
        salida.push({ de: 'panel', ...t, trozo: { x: t.x / LADO, y: t.y / LADO, w: t.ancho / LADO, h: t.alto / LADO } });
      } else if (c.luz) {
        if (c.encendida && visores) poner(c.pieza, null, c.encendida);
      } else if (visores) for (const nombre of c.encendidos) poner(nombre);
    }
    return salida;
  }

  return {
    /** Busca las capas de estos paneles, ya montados, y hace la lámina. */
    preparar(ids) {
      haciendose ??= (async () => {
        try {
          for (const id of ids) {
            const p = panel(id);
            if (!p) continue;
            const suyas = [buscarVentanas, buscarTubos, buscarAgujas, buscarCifras, buscarLuces].flatMap(buscar => buscar(id, p));
            if (suyas.length) capas.set(id, suyas);
          }
          if (piezas.length) await hacerLamina();
        } catch (err) {
          fallo = true;
          lamina = null;
          log.error(`Lo que se mueve solo irá en la foto de su panel, y despacio: ${err?.message || err}`);
          const suyos = [...capas.keys()];
          capas.clear();
          alFallar(suyos);
          return;
        }
        for (const id of capas.keys()) alCambiar(id);
      })();
      return haciendose;
    },
    get fallo() { return fallo; },
    get lamina() { return lamina; },
    /** La copia que se va a fotografiar, sin lo que va aquí. */
    limpiar(clon) { if (!fallo) quitarLoVivo(clon); },
    /** ¿Este cambio es de una capa? Entonces la foto sigue valiendo. */
    esSuyo: (m) => !fallo && esDeUnaCapa(m),
    /** Algo de este panel que va en una capa ha cambiado. */
    cambio(id, mutaciones) {
      let hay = false;
      for (const c of capas.get(id) || []) {
        if (c.tubo || c.ventana || !mutaciones.some(m => c.el === m.target || c.el.contains(m.target))) continue;
        if (c.aguja) {
          c.giro = giroDe(c.el);
          hay ||= !(Math.abs(c.giro - c.pintado) < GIRO_MINIMO);
        } else if (c.luz) {
          const ahora = encendida(c.el);
          hay ||= ahora !== c.encendida;
          c.encendida = ahora;
        } else {
          const ahora = leerSegmentos(c.segmentos);
          hay ||= ahora.join() !== c.encendidos.join();
          c.encendidos = ahora;
        }
      }
      if (hay) alCambiar(id);
    },
    loDe,
    /** Los tubos de un panel: su nombre (`id`), su lienzo (`el`) y si ha cambiado (`sucio`, que quita quien lo sube). */
    tubos: (id) => (capas.get(id) || []).filter(c => c.tubo),
    ids: () => [...capas.keys()],
    destruir() { for (const quitar of oyendo.splice(0)) quitar(); capas.clear(); }
  };
}

/**
 * Las capas de un panel como piezas de la escena WebGL, encima de la suya: con su plano y su luz.
 * @param {Object} p la pieza del panel (utils/escenaMueble.js)
 * @param {ReturnType<ReturnType<typeof crearCapasVivas>['loDe']>} lista
 */
export function enLaEscena(p, lista) {
  const [kx, ky] = [p.w / LADO, p.h / (panelDe(p.id)?.alto ?? LADO)];
  // Con toda la luz, los fondos ya están en la foto del panel
  return lista.filter(c => !c.fondo || p.luz < 1).map(({ de, propia, x, y, ancho, alto, trozo, giro, alfa = 1 }) => {
    const rad = giro ? giro.grados * Math.PI / 180 : 0;
    return {
      id: de === 'panel' ? p.id : de, plano: p.plano, luz: propia ? 1 : p.luz, alfa: alfa === 1 ? p.alfa : (p.alfa ?? 1) * alfa,
      x: p.x + x * kx, y: p.y + y * ky, w: ancho * kx, h: alto * ky,
      ...(trozo && { trozo }),
      ...(giro && { giro: [Math.cos(rad), Math.sin(rad), p.x + giro.x * kx, p.y + giro.y * ky] })
    };
  });
}

/**
 * Lo mismo en un lienzo 2D (sin WebGL), con el panel en (x0, y0) y a `k` píxeles por px suyo.
 * @param {(id: string) => CanvasImageSource} fuente la lámina, el tubo o la foto del panel
 */
export function enUnLienzo(ctx, lista, { x0, y0, k, fuente }) {
  for (const { de, x, y, ancho, alto, trozo, giro, alfa = 1 } of lista) {
    const f = fuente(de);
    if (!f) continue;
    ctx.save();
    ctx.globalAlpha *= alfa;
    if (giro) {
      ctx.translate(x0 + giro.x * k, y0 + giro.y * k);
      ctx.rotate(giro.grados * Math.PI / 180);
      ctx.translate(-(x0 + giro.x * k), -(y0 + giro.y * k));
    }
    const t = trozo || { x: 0, y: 0, w: 1, h: 1 };
    ctx.drawImage(f, t.x * f.width, t.y * f.height, t.w * f.width, t.h * f.height, x0 + x * k, y0 + y * k, ancho * k, alto * k);
    ctx.restore();
  }
}
