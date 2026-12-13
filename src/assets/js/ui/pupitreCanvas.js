/**
 * El pupitre de la vista de mueble, pintado en un solo <canvas>.
 *
 * Lo decidido (module_research/mueble/pupitre-foto.md, «Decidido: cómo se
 * monta»): bajo la perspectiva del pupitre no van los tres paneles vivos
 * (miles de nodos que el navegador vuelve a componer en cada fotograma de una
 * PiP), sino un lienzo con:
 *
 * 1. de fondo, la textura de las fotos (mueble_pupitre_foto.webp, una unidad de
 *    matriz por píxel), con el hueco oscuro de cada placa;
 * 2. encima, cada panel con su estado, pintado por un pintor GENÉRICO que
 *    recorre el DOM vivo del panel y dibuja lo que se ve: cajas con su color,
 *    degradados, bordes, radios y sombras; <img>; <svg> en línea (pasado a
 *    imagen, con sus fuentes dentro); texto; ::before y ::after; y el asa de
 *    los <input type=range>, colocada por su valor. Las posiciones salen del
 *    layout (offsetLeft/offsetTop, que no ven las transformaciones) y las
 *    transformaciones de cada antepasado, compuestas en una matriz 2D. Lo que
 *    el DOM enseña, sale, sin un pintor por módulo que se quede desfasado.
 *
 * Los paneles vivos siguen en su sitio, con la perspectiva, solo para el toque
 * (tocar → PiP): transparentes y con `content-visibility: hidden`, que no se
 * pinte ni se recorra su contenido (CSS: body.pupitre-en-lienzo). Un panel
 * desplegado en PiP no se pinta: se ve el hueco de la textura.
 *
 * Cuándo se repinta: un MutationObserver sobre los tres paneles (atributos e
 * hijos) y los eventos input/change, agrupados en un requestAnimationFrame con
 * un tope de frecuencia; al volver un panel de la PiP, en el acto (que no se
 * vea el hueco un fotograma). En el mueble no se maneja nada: solo cambia por
 * OSC, MIDI, cargar un patch o reiniciar.
 *
 * Resolución: 1,2 px por unidad de matriz (la escala del pupitre: a escala 1 de
 * la web, un píxel del lienzo por píxel CSS).
 */

import { pupitreEnUnidades, PANELES_PUPITRE } from '../utils/muebleGeometry.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('PupitreCanvas');

export const TEXTURA_PUPITRE = './assets/panels/mueble_pupitre_foto.webp';

/** Clase del <body> mientras el lienzo pinta los paneles (el CSS esconde los vivos). */
export const CLASE_ACTIVO = 'pupitre-en-lienzo';

/** Tope de frecuencia del repintado por cambios (ms entre dos pintadas). */
export const INTERVALO_MIN_MS = 100;

/**
 * Asas de los <input type=range>: no se pueden leer del DOM (son el
 * ::-webkit-slider-thumb / ::-moz-range-thumb), así que se dicen aquí. Tamaño
 * de las variables CSS que usa la hoja de estilos para el mismo asa.
 */
export const ASAS_RANGO = [
  {
    selector: '.output-channel__slider',
    imagen: './assets/panels/panel7_asa.svg',
    ancho: '--oc-fader-cap-w',
    alto: '--oc-fader-cap-h'
  }
];

// ═══════════════════════════════════════════════════════════════════════════
// Geometría
// ═══════════════════════════════════════════════════════════════════════════

/**
 * El lienzo en px y los huecos de los paneles en unidades de matriz.
 * `r`: píxeles del lienzo por unidad de matriz.
 */
export function geometriaLienzo(pu = pupitreEnUnidades()) {
  const r = pu.escala;
  const huecos = {};
  for (const [id, h] of Object.entries(pu.huecos)) huecos[id] = { ...h };
  return { r, ancho: Math.round(pu.ancho * r), alto: Math.round(pu.alto * r), huecos };
}

/** Rectángulo de un hueco en px del lienzo, ampliado `margen` px y en enteros (para limpiarlo). */
export function rectHueco(h, r, margen = 1) {
  const x0 = Math.floor(h.x * r) - margen;
  const y0 = Math.floor(h.y * r) - margen;
  const x1 = Math.ceil((h.x + h.ancho) * r) + margen;
  const y1 = Math.ceil((h.y + h.alto) * r) + margen;
  return { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 };
}

// ═══════════════════════════════════════════════════════════════════════════
// Matrices 2D: [a, b, c, d, e, f], como DOMMatrix (x' = a x + c y + e)
// ═══════════════════════════════════════════════════════════════════════════

export const IDENTIDAD = Object.freeze([1, 0, 0, 1, 0, 0]);

export function multiplicar(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5]
  ];
}

export function trasladar(m, x, y) {
  return x || y ? multiplicar(m, [1, 0, 0, 1, x, y]) : m;
}

/** Un valor computado de `transform` (none, matrix(…), matrix3d(…)) como matriz 2D, o null. */
export function leerMatriz(css) {
  if (!css || css === 'none') return null;
  const m = /^matrix(3d)?\(([^)]*)\)$/.exec(css.trim());
  if (!m) return null;
  const v = m[2].split(',').map(Number);
  if (v.some(n => !Number.isFinite(n))) return null;
  if (!m[1]) return v.length === 6 ? v : null;
  // matrix3d: la parte que actúa en el plano (m11 m12 m21 m22 m41 m42)
  return v.length === 16 ? [v[0], v[1], v[4], v[5], v[12], v[13]] : null;
}

/** `transform-origin` computado ("30px 15px 0px") → [x, y]. */
export function leerOrigen(css) {
  const v = String(css || '').trim().split(/\s+/).map(parseFloat);
  return [Number.isFinite(v[0]) ? v[0] : 0, Number.isFinite(v[1]) ? v[1] : 0];
}

function anguloEnRad(s) {
  const m = /^(-?[\d.]+(?:e-?\d+)?)(deg|rad|turn|grad)?$/.exec(s);
  if (!m) return 0;
  const v = parseFloat(m[1]);
  switch (m[2]) {
    case 'rad': return v;
    case 'turn': return v * 2 * Math.PI;
    case 'grad': return v * Math.PI / 200;
    default: return v * Math.PI / 180;
  }
}

/**
 * Transformación propia de un elemento, con su origen: las propiedades
 * sueltas (translate, rotate, scale) y después `transform`, como las aplica
 * el navegador. null si no tiene.
 */
export function transformacionPropia(cs) {
  let m = null;
  const usar = (n) => { m = m ? multiplicar(m, n) : n; };
  const tr = cs.translate;
  if (tr && tr !== 'none') {
    const [x, y] = tr.split(/\s+/).map(parseFloat);
    usar([1, 0, 0, 1, x || 0, y || 0]);
  }
  const ro = cs.rotate;
  if (ro && ro !== 'none') {
    const partes = ro.trim().split(/\s+/);
    // "45deg" o "z 45deg" (los otros ejes no se ven en el plano)
    if (partes.length === 1 || partes[0] === 'z') {
      const a = anguloEnRad(partes[partes.length - 1]);
      usar([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]);
    }
  }
  const sc = cs.scale;
  if (sc && sc !== 'none') {
    const [sx, sy] = sc.split(/\s+/).map(parseFloat);
    usar([sx, 0, 0, Number.isFinite(sy) ? sy : sx, 0, 0]);
  }
  const t = leerMatriz(cs.transform);
  if (t) usar(t);
  if (!m) return null;
  const [ox, oy] = leerOrigen(cs.transformOrigin);
  return multiplicar(multiplicar([1, 0, 0, 1, ox, oy], m), [1, 0, 0, 1, -ox, -oy]);
}

// ═══════════════════════════════════════════════════════════════════════════
// Lectura de valores CSS computados
// ═══════════════════════════════════════════════════════════════════════════

/** Parte una lista CSS por las comas (o espacios) de primer nivel, sin romper los paréntesis. */
export function partirNivel(s, sep = ',') {
  const out = [];
  let prof = 0;
  let ini = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') prof++;
    else if (ch === ')') prof--;
    else if (prof === 0 && (sep === ' ' ? /\s/.test(ch) : ch === sep)) {
      out.push(s.slice(ini, i));
      ini = i + 1;
    }
  }
  out.push(s.slice(ini));
  return out.map(x => x.trim()).filter(Boolean);
}

const ES_COLOR = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|^#|^[a-z]+$/i;

/** Una longitud o porcentaje relativo a `base`. */
function longitud(s, base = 0) {
  if (s == null) return NaN;
  s = String(s).trim();
  if (s.endsWith('%')) return parseFloat(s) / 100 * base;
  return parseFloat(s);
}

/**
 * Paradas de un degradado ("rgb(0, 0, 0) 40%", "transparent", …) con su
 * posición entre 0 y 1, rellenando las que faltan como dice CSS. `largo`: el de
 * la línea del degradado, para las paradas en px.
 */
export function leerParadas(partes, largo = 1) {
  const paradas = [];
  for (const p of partes) {
    const trozos = partirNivel(p, ' ');
    const color = trozos.find(t => ES_COLOR.test(t) && !/^-?[\d.]/.test(t));
    if (!color) continue;
    const pos = trozos.filter(t => t !== color).map(t => longitud(t, largo) / (t.endsWith('%') ? largo : largo || 1));
    if (pos.length === 0) paradas.push({ color, pos: null });
    else for (const q of pos) paradas.push({ color, pos: Number.isFinite(q) ? q : null });
  }
  if (!paradas.length) return paradas;
  if (paradas[0].pos == null) paradas[0].pos = 0;
  if (paradas[paradas.length - 1].pos == null) paradas[paradas.length - 1].pos = 1;
  // Cada una, al menos en la anterior
  let max = paradas[0].pos;
  for (const p of paradas) {
    if (p.pos != null) { p.pos = Math.max(p.pos, max); max = p.pos; }
  }
  // Las que faltan, repartidas entre sus vecinas
  for (let i = 1; i < paradas.length; i++) {
    if (paradas[i].pos != null) continue;
    let j = i;
    while (paradas[j].pos == null) j++;
    const a = paradas[i - 1].pos, b = paradas[j].pos;
    for (let k = i; k < j; k++) paradas[k].pos = a + (b - a) * (k - i + 1) / (j - i + 1);
  }
  return paradas;
}

/**
 * Un degradado computado (linear-gradient(…) / radial-gradient(…)) para una
 * caja de `w` × `h`: lo que hace falta para crearlo en un canvas. null si no
 * se entiende (se deja sin pintar).
 */
export function leerDegradado(css, w, h) {
  const m = /^(repeating-)?(linear|radial)-gradient\((.*)\)$/s.exec(String(css).trim());
  if (!m || m[1]) return null;
  const partes = partirNivel(m[3]);
  if (!partes.length) return null;
  if (m[2] === 'linear') {
    let ang = Math.PI;   // hacia abajo
    let primera = partes[0];
    if (/^to\s/.test(primera)) {
      const dir = primera.slice(3).trim().split(/\s+/);
      const dx = dir.includes('right') ? 1 : dir.includes('left') ? -1 : 0;
      const dy = dir.includes('bottom') ? 1 : dir.includes('top') ? -1 : 0;
      if (dx && dy) {
        // A una esquina: perpendicular a la diagonal que no la toca
        ang = Math.atan2(dx * h, -dy * w);
      } else {
        ang = Math.atan2(dx, -dy);
      }
      partes.shift();
    } else if (/^-?[\d.]+(deg|rad|turn|grad)$/.test(primera)) {
      ang = anguloEnRad(primera);
      partes.shift();
    }
    const sx = Math.sin(ang), sy = -Math.cos(ang);
    const largo = Math.abs(w * sx) + Math.abs(h * sy);
    const cx = w / 2, cy = h / 2;
    return {
      tipo: 'linear',
      x0: cx - sx * largo / 2, y0: cy - sy * largo / 2,
      x1: cx + sx * largo / 2, y1: cy + sy * largo / 2,
      paradas: leerParadas(partes, largo)
    };
  }
  // radial-gradient([forma] [tamaño] [at posición], paradas…)
  let forma = 'ellipse', tamano = 'farthest-corner', cx = w / 2, cy = h / 2;
  let rx = null, ry = null;
  const cab = partes[0];
  const esCabecera = /\b(circle|ellipse|closest-side|closest-corner|farthest-side|farthest-corner|at)\b/.test(cab)
    || /^[\d.]+(px|%)(\s+[\d.]+(px|%))?$/.test(cab);
  if (esCabecera) {
    partes.shift();
    const [antes, pos] = cab.split(/\bat\b/).map(s => s.trim());
    if (pos) {
      const p = pos.split(/\s+/);
      const eje = (v, base, menor, mayor) => v === menor ? 0 : v === mayor ? base : v === 'center' ? base / 2 : longitud(v, base);
      let px = p[0], py = p[1] ?? 'center';
      if (px === 'top' || px === 'bottom') [px, py] = [py === 'center' ? 'center' : py, px];
      cx = eje(px, w, 'left', 'right');
      cy = eje(py, h, 'top', 'bottom');
    }
    for (const t of (antes || '').split(/\s+/).filter(Boolean)) {
      if (t === 'circle' || t === 'ellipse') forma = t;
      else if (/^(closest|farthest)-(side|corner)$/.test(t)) tamano = t;
      else if (rx == null) rx = longitud(t, w);
      else ry = longitud(t, h);
    }
    if (rx != null && ry == null && antes && !/ellipse/.test(antes)) forma = 'circle';
  }
  const lados = [cx, w - cx, cy, h - cy].map(Math.abs);
  const esquinas = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy));
  if (rx == null) {
    const [l, rr, t, b] = lados;
    if (forma === 'circle') {
      rx = ry = tamano === 'closest-side' ? Math.min(...lados)
        : tamano === 'farthest-side' ? Math.max(...lados)
          : tamano === 'closest-corner' ? Math.min(...esquinas)
            : Math.max(...esquinas);
    } else {
      const cerca = tamano.startsWith('closest');
      const ax = cerca ? Math.min(l, rr) : Math.max(l, rr);
      const ay = cerca ? Math.min(t, b) : Math.max(t, b);
      const k = tamano.endsWith('corner') ? Math.SQRT2 : 1;
      rx = ax * k;
      ry = ay * k;
    }
  } else if (ry == null) {
    ry = rx;
  }
  if (!(rx > 0) || !(ry > 0)) return null;
  return { tipo: 'radial', cx, cy, rx, ry, paradas: leerParadas(partes, rx) };
}

/** Sombras computadas ("rgba(0, 0, 0, 0.6) 0px 0px 10px 0px inset, …"). */
export function leerSombras(css) {
  if (!css || css === 'none') return [];
  return partirNivel(css).map((s) => {
    const trozos = partirNivel(s, ' ');
    const inset = trozos.includes('inset');
    const color = trozos.find(t => t !== 'inset' && ES_COLOR.test(t) && !/^-?[\d.]/.test(t)) || 'rgba(0, 0, 0, 1)';
    const n = trozos.filter(t => /^-?[\d.]/.test(t)).map(parseFloat);
    return { inset, color, x: n[0] || 0, y: n[1] || 0, blur: n[2] || 0, spread: n[3] || 0 };
  }).filter(s => !/^rgba\([^)]*,\s*0\)$/.test(s.color.replace(/\s+/g, ' ')) && s.color !== 'transparent');
}

/** Radios de las cuatro esquinas (arriba-izq, arriba-der, abajo-der, abajo-izq) como {x, y}. */
export function leerRadios(cs, w, h) {
  const uno = (v) => {
    const [a, b] = String(v || '0px').trim().split(/\s+/);
    const x = longitud(a, w) || 0;
    const y = b != null ? (longitud(b, h) || 0) : (a.endsWith('%') ? longitud(a, h) || 0 : x);
    return { x, y };
  };
  const r = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map(uno);
  return r.every(c => c.x <= 0 || c.y <= 0) ? null : r;
}

function transparente(c) {
  return !c || c === 'transparent' || /^rgba\([^)]*,\s*0\)$/.test(c);
}

// ═══════════════════════════════════════════════════════════════════════════
// Imágenes: url() de los fondos, SVG en línea pasados a imagen
// ═══════════════════════════════════════════════════════════════════════════

const imagenesUrl = new Map();   // url absoluta → HTMLImageElement
const svgEnLinea = new WeakMap(); // <svg> → { texto, img, listo }
let fuentesSvg = null;            // Promise<string>: reglas @font-face con las fuentes dentro

function imagenDeUrl(url, alCargar) {
  let img = imagenesUrl.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    imagenesUrl.set(url, img);
  }
  if (!img.complete) img.addEventListener('load', alCargar, { once: true });
  return img.complete && (img.naturalWidth > 0 || img.naturalHeight > 0) ? img : null;
}

/** La primera url(…) de un valor CSS. */
function urlDe(css) {
  const m = /url\((['"]?)(.*?)\1\)/.exec(css);
  return m ? m[2] : null;
}

function base64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * Las @font-face de la página, con la fuente dentro (data:), para los SVG
 * pasados a imagen: una imagen no carga nada de fuera, y sin ellas sus
 * <text> saldrían con la letra del sistema.
 */
function reglasDeFuentes() {
  if (fuentesSvg) return fuentesSvg;
  fuentesSvg = (async () => {
    const reglas = [];
    for (const hoja of Array.from(document.styleSheets)) {
      let lista;
      try { lista = hoja.cssRules; } catch { continue; }
      for (const regla of Array.from(lista || [])) {
        if (regla.type !== 5 /* FONT_FACE_RULE */) continue;
        const st = regla.style;
        const src = st.getPropertyValue('src');
        const url = urlDe(src);
        if (!url) continue;
        try {
          const abs = new URL(url, hoja.href || document.baseURI).href;
          const resp = await fetch(abs);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const tipo = /\.woff2(\?|$)/.test(abs) ? 'font/woff2' : /\.woff(\?|$)/.test(abs) ? 'font/woff' : 'font/ttf';
          const datos = `data:${tipo};base64,${base64(await resp.arrayBuffer())}`;
          reglas.push(`@font-face{font-family:${st.getPropertyValue('font-family')};src:url(${datos});`
            + `font-weight:${st.getPropertyValue('font-weight') || 'normal'};font-style:${st.getPropertyValue('font-style') || 'normal'};}`);
        } catch (err) {
          log.warn(`No se pudo meter la fuente ${url} en los SVG del pupitre:`, err);
        }
      }
    }
    return reglas.join('');
  })();
  return fuentesSvg;
}

/** El <svg> en línea como imagen (asíncrono la primera vez y tras cambiar). */
function imagenDeSvg(svg, w, h, sucio, alCargar) {
  let e = svgEnLinea.get(svg);
  if (e && !sucio) return e.listo ? e.img : null;
  const clon = svg.cloneNode(true);
  clon.removeAttribute('style');
  clon.setAttribute('width', String(w));
  clon.setAttribute('height', String(h));
  if (!clon.getAttribute('xmlns')) clon.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const texto = new XMLSerializer().serializeToString(clon);
  if (e && e.texto === texto) return e.listo ? e.img : null;
  const anterior = e;
  e = { texto, img: null, listo: false };
  svgEnLinea.set(svg, e);
  const conTexto = /<text\b/.test(texto);
  (conTexto ? reglasDeFuentes() : Promise.resolve('')).then((fuentes) => {
    const final = fuentes
      ? texto.replace(/^(<svg\b[^>]*>)/, `$1<defs><style>${fuentes}</style></defs>`)
      : texto;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([final], { type: 'image/svg+xml' }));
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (svgEnLinea.get(svg) !== e) return;
      e.img = img;
      e.listo = true;
      alCargar();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      log.warn('No se pudo pasar a imagen un SVG del pupitre');
    };
    img.src = url;
  });
  // Mientras se prepara la nueva, la de antes
  return anterior?.listo ? anterior.img : null;
}

/**
 * ¿Tiene tamaño propio un SVG? Sin él (width="100%" o sin width), el navegador
 * lo pinta al tamaño de su <img>, pero un canvas lo toma de 300 × 150.
 */
export function svgSinTamano(texto) {
  const m = /<svg\b[^>]*>/i.exec(texto || '');
  if (!m) return false;
  const attr = (n) => new RegExp(`\\s${n}\\s*=\\s*["']([^"']*)["']`, 'i').exec(m[0])?.[1];
  const absoluta = (v) => v != null && /^\s*[\d.]+(px)?\s*$/.test(v);
  return !(absoluta(attr('width')) && absoluta(attr('height')));
}

const fuentesImg = new Map();     // src → { listo, texto|null } (texto: el SVG, si no tiene tamaño propio)
const imgsATamano = new Map();    // `${src}|${w}x${h}` → HTMLImageElement

/** La imagen que hay que pintar para un <img> de w × h (la misma, o su SVG rehecho a ese tamaño). */
function imagenDeImg(el, w, h, alCargar) {
  const src = el.currentSrc || el.src;
  if (!/\.svg([?#]|$)|^blob:|^data:image\/svg/i.test(src)) return el;
  let f = fuentesImg.get(src);
  if (!f) {
    f = { listo: false, texto: null };
    fuentesImg.set(src, f);
    fetch(src).then(r => r.text()).then((t) => {
      f.texto = svgSinTamano(t) ? t : null;
    }).catch(() => {}).finally(() => { f.listo = true; alCargar(); });
    return null;
  }
  if (!f.listo) return null;
  if (!f.texto) return el;
  const ancho = Math.max(1, Math.round(w)), alto = Math.max(1, Math.round(h));
  const clave = `${src}|${ancho}x${alto}`;
  let img = imgsATamano.get(clave);
  if (!img) {
    const conTamano = f.texto.replace(/<svg\b[^>]*>/i, (tag) => tag
      .replace(/\s(width|height)\s*=\s*["'][^"']*["']/gi, '')
      .replace(/^<svg\b/i, `<svg width="${ancho}" height="${alto}"`));
    img = new Image();
    img.addEventListener('load', alCargar, { once: true });
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(conTamano)}`;
    imgsATamano.set(clave, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

// ═══════════════════════════════════════════════════════════════════════════
// Dibujo de una caja
// ═══════════════════════════════════════════════════════════════════════════

function trazarCaja(ctx, x, y, w, h, radios) {
  ctx.beginPath();
  if (radios && typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radios);
  } else {
    ctx.rect(x, y, w, h);
  }
}

/** Radios encogidos (o agrandados) `d` px: los de la caja de dentro del borde o de una sombra con spread. */
function radiosMenos(radios, d) {
  return radios ? radios.map(r => ({ x: Math.max(0, r.x - d), y: Math.max(0, r.y - d) })) : null;
}

/**
 * Pinta solo la sombra de un trazado: el trazado va lejos (fuera del lienzo)
 * y su sombra, desplazada, cae en su sitio. Así no hay que recortar nada.
 * El desplazamiento y el desenfoque de las sombras del canvas van en píxeles
 * del lienzo, no en los del usuario: se pasan con la matriz actual.
 */
function soloSombra(ctx, trazar, { color, blur, x, y }, regla = 'nonzero') {
  const t = ctx.getTransform();
  const escala = Math.sqrt(Math.abs(t.a * t.d - t.b * t.c)) || 1;
  const LEJOS = 20000;
  // Traslación en espacio de usuario que mueve el trazado LEJOS px a la izquierda en el lienzo
  const det = t.a * t.d - t.b * t.c;
  if (!det) return;
  const ux = (-LEJOS * t.d) / det;
  const uy = (LEJOS * t.b) / det;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * escala;
  ctx.shadowOffsetX = LEJOS + t.a * x + t.c * y;
  ctx.shadowOffsetY = t.b * x + t.d * y;
  ctx.translate(ux, uy);
  trazar();
  ctx.fillStyle = '#000';
  ctx.fill(regla);
  ctx.restore();
}

function pintarDegradado(ctx, g, x, y) {
  let grad;
  if (g.tipo === 'linear') {
    grad = ctx.createLinearGradient(x + g.x0, y + g.y0, x + g.x1, y + g.y1);
  } else {
    // Elipse: un círculo de radio rx, achatado en y
    ctx.translate(x + g.cx, y + g.cy);
    ctx.scale(1, g.ry / g.rx);
    ctx.translate(-(x + g.cx), -(y + g.cy));
    grad = ctx.createRadialGradient(x + g.cx, y + g.cy, 0, x + g.cx, y + g.cy, g.rx);
  }
  for (const p of g.paradas) {
    try { grad.addColorStop(Math.min(1, Math.max(0, p.pos)), p.color); } catch { /* color que el canvas no entiende */ }
  }
  ctx.fillStyle = grad;
  ctx.fillRect(-1e5, -1e5, 2e5, 2e5);   // ya recortado a la caja
}

/** El fondo y el borde de una caja (CSS: sombra de fuera, fondo, sombra de dentro, borde). */
function pintarCaja(ctx, cs, w, h, alCargar) {
  if (w <= 0 || h <= 0) return;
  const radios = leerRadios(cs, w, h);
  const sombras = leerSombras(cs.boxShadow);
  const trazar = () => trazarCaja(ctx, 0, 0, w, h, radios);

  for (const s of sombras) {
    if (s.inset) continue;
    soloSombra(ctx, () => trazarCaja(ctx, -s.spread, -s.spread, w + 2 * s.spread, h + 2 * s.spread, radiosMenos(radios, -s.spread)), s);
  }

  const color = cs.backgroundColor;
  const capas = cs.backgroundImage && cs.backgroundImage !== 'none' ? partirNivel(cs.backgroundImage) : [];
  if (!transparente(color) || capas.length) {
    ctx.save();
    trazar();
    ctx.clip();
    if (!transparente(color)) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
    }
    // Las capas de fondo: la primera, encima
    const tamanos = partirNivel(cs.backgroundSize || 'auto');
    const posiciones = partirNivel(cs.backgroundPosition || '0% 0%');
    for (let i = capas.length - 1; i >= 0; i--) {
      const capa = capas[i];
      if (capa.startsWith('url(')) {
        const img = imagenDeUrl(urlDe(capa), alCargar);
        if (img) pintarImagenDeFondo(ctx, img, w, h, tamanos[i % tamanos.length], posiciones[i % posiciones.length]);
      } else {
        const g = leerDegradado(capa, w, h);
        if (g) {
          ctx.save();
          pintarDegradado(ctx, g, 0, 0);
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  const inset = sombras.filter(s => s.inset);
  if (inset.length) {
    ctx.save();
    trazar();
    ctx.clip();
    for (const s of inset) {
      // Todo lo de fuera de la caja (encogida por el spread y desplazada), con su sombra hacia dentro
      soloSombra(ctx, () => {
        ctx.beginPath();
        ctx.rect(-w - 1000, -h - 1000, 3 * w + 2000, 3 * h + 2000);
        const d = s.spread;
        if (radios && typeof ctx.roundRect === 'function') ctx.roundRect(d, d, w - 2 * d, h - 2 * d, radiosMenos(radios, d));
        else ctx.rect(d, d, w - 2 * d, h - 2 * d);
      }, { ...s, x: s.x, y: s.y }, 'evenodd');
    }
    ctx.restore();
  }

  pintarBorde(ctx, cs, w, h, radios);
}

function pintarBorde(ctx, cs, w, h, radios) {
  const lados = ['Top', 'Right', 'Bottom', 'Left'].map(l => ({
    ancho: cs[`border${l}Style`] === 'none' || cs[`border${l}Style`] === 'hidden' ? 0 : parseFloat(cs[`border${l}Width`]) || 0,
    color: cs[`border${l}Color`]
  }));
  if (lados.every(l => l.ancho <= 0 || transparente(l.color))) return;
  const iguales = lados.every(l => l.ancho === lados[0].ancho && l.color === lados[0].color);
  if (iguales) {
    const b = lados[0].ancho;
    ctx.save();
    ctx.lineWidth = b;
    ctx.strokeStyle = lados[0].color;
    trazarCaja(ctx, b / 2, b / 2, w - b, h - b, radiosMenos(radios, b / 2));
    ctx.stroke();
    ctx.restore();
    return;
  }
  // Lados distintos: cada uno, una franja (sin radios)
  const [t, r, b, l] = lados;
  ctx.save();
  if (t.ancho > 0 && !transparente(t.color)) { ctx.fillStyle = t.color; ctx.fillRect(0, 0, w, t.ancho); }
  if (b.ancho > 0 && !transparente(b.color)) { ctx.fillStyle = b.color; ctx.fillRect(0, h - b.ancho, w, b.ancho); }
  if (l.ancho > 0 && !transparente(l.color)) { ctx.fillStyle = l.color; ctx.fillRect(0, 0, l.ancho, h); }
  if (r.ancho > 0 && !transparente(r.color)) { ctx.fillStyle = r.color; ctx.fillRect(w - r.ancho, 0, r.ancho, h); }
  ctx.restore();
}

function pintarImagenDeFondo(ctx, img, w, h, tamano = 'auto', posicion = '0% 0%') {
  const iw = img.naturalWidth || w, ih = img.naturalHeight || h;
  let dw = iw, dh = ih;
  const t = String(tamano).trim();
  if (t === 'cover' || t === 'contain') {
    const k = t === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
    dw = iw * k; dh = ih * k;
  } else {
    const [a, b = 'auto'] = t.split(/\s+/);
    const ancho = a === 'auto' ? null : longitud(a, w);
    const alto = b === 'auto' ? null : longitud(b, h);
    if (ancho != null && alto != null) { dw = ancho; dh = alto; }
    else if (ancho != null) { dw = ancho; dh = ih * ancho / iw; }
    else if (alto != null) { dh = alto; dw = iw * alto / ih; }
  }
  const [px = '0%', py = '0%'] = String(posicion).trim().split(/\s+/);
  const x = px.endsWith('%') ? (w - dw) * parseFloat(px) / 100 : parseFloat(px) || 0;
  const y = py.endsWith('%') ? (h - dh) * parseFloat(py) / 100 : parseFloat(py) || 0;
  try { ctx.drawImage(img, x, y, dw, dh); } catch { /* imagen sin tamaño */ }
}

/** La caja de contenido (dentro del borde y del relleno). */
function cajaContenido(cs, w, h) {
  const bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
  const br = parseFloat(cs.borderRightWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0;
  const pl = parseFloat(cs.paddingLeft) || 0, pt = parseFloat(cs.paddingTop) || 0;
  const pr = parseFloat(cs.paddingRight) || 0, pb = parseFloat(cs.paddingBottom) || 0;
  return { x: bl + pl, y: bt + pt, w: w - bl - br - pl - pr, h: h - bt - bb - pt - pb };
}

/** Dónde va una imagen de tamaño iw × ih en su caja, según object-fit. */
export function encajar(fit, iw, ih, w, h, posicion = '50% 50%') {
  if (!iw || !ih || fit === 'fill' || !fit) return { x: 0, y: 0, w, h };
  let k;
  if (fit === 'contain') k = Math.min(w / iw, h / ih);
  else if (fit === 'cover') k = Math.max(w / iw, h / ih);
  else if (fit === 'none') k = 1;
  else k = Math.min(1, Math.min(w / iw, h / ih)); // scale-down
  const dw = iw * k, dh = ih * k;
  const [px = '50%', py = '50%'] = String(posicion).trim().split(/\s+/);
  const x = px.endsWith('%') ? (w - dw) * parseFloat(px) / 100 : parseFloat(px) || 0;
  const y = py.endsWith('%') ? (h - dh) * parseFloat(py) / 100 : parseFloat(py) || 0;
  return { x, y, w: dw, h: dh };
}

// ═══════════════════════════════════════════════════════════════════════════
// El pintor genérico: recorre el DOM vivo de un panel
// ═══════════════════════════════════════════════════════════════════════════

/** Orden de pintado entre hermanos: z negativo, en flujo, posicionados, z positivo (aprox. de CSS). */
function claveOrden(cs) {
  const z = parseInt(cs.zIndex, 10);
  const posicionado = cs.position !== 'static';
  if (posicionado && Number.isFinite(z) && z !== 0) return z < 0 ? z - 1e6 : 1e6 + z;
  return posicionado ? 1 : 0;
}

function pintarTexto(ctx, el, cs, w, h) {
  let texto = '';
  for (const n of el.childNodes) if (n.nodeType === 3) texto += n.textContent;
  texto = texto.replace(/\s+/g, ' ').trim();
  if (!texto) return;
  const c = cajaContenido(cs, w, h);
  ctx.save();
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  ctx.fillStyle = cs.color;
  if ('letterSpacing' in ctx && cs.letterSpacing !== 'normal') ctx.letterSpacing = cs.letterSpacing;
  ctx.textBaseline = 'middle';
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
  const al = cs.textAlign;
  ctx.textAlign = al === 'center' ? 'center' : al === 'right' || al === 'end' ? 'right' : 'left';
  const x = ctx.textAlign === 'center' ? c.x + c.w / 2 : ctx.textAlign === 'right' ? c.x + c.w : c.x;
  ctx.fillText(texto, x, c.y + Math.min(c.h, lh) / 2);
  ctx.restore();
}

function pintarRango(ctx, el, cs, w, h, alCargar) {
  const asa = ASAS_RANGO.find(a => el.matches(a.selector));
  const min = parseFloat(el.min) || 0;
  const max = el.max === '' ? 100 : parseFloat(el.max);
  const v = parseFloat(el.value);
  const f = max > min && Number.isFinite(v) ? Math.min(1, Math.max(0, (v - min) / (max - min))) : 0;
  const vertical = /^vertical/.test(cs.writingMode || '') || cs.webkitWritingMode?.startsWith?.('vertical');
  const aw = asa ? parseFloat(cs.getPropertyValue(asa.ancho)) || 16 : (vertical ? w : 16);
  const ah = asa ? parseFloat(cs.getPropertyValue(asa.alto)) || 16 : (vertical ? 16 : h);
  let x, y;
  if (vertical) {
    // vertical-lr con direction: rtl → el mínimo abajo; ltr → arriba
    const abajo = cs.direction === 'rtl';
    x = (w - aw) / 2;
    y = abajo ? (1 - f) * (h - ah) : f * (h - ah);
  } else {
    const derecha = cs.direction === 'rtl';
    y = (h - ah) / 2;
    x = derecha ? (1 - f) * (w - aw) : f * (w - aw);
  }
  const img = asa ? imagenDeUrl(new URL(asa.imagen, document.baseURI).href, alCargar) : null;
  if (img) {
    try { ctx.drawImage(img, x, y, aw, ah); } catch { /* sin tamaño */ }
  } else if (!asa) {
    ctx.fillStyle = '#888';
    ctx.fillRect(x, y, aw, ah);
  }
}

/**
 * Pinta un pseudoelemento (::before o ::after) de `el`, si se ve. Se colocan
 * por su left/top computados (resueltos en px cuando van posicionados).
 */
function pintarPseudo(ctx, el, cs, cual, M, alfa, op) {
  const p = getComputedStyle(el, cual);
  const contenido = p.content;
  if (!contenido || contenido === 'none' || contenido === 'normal' || p.display === 'none') return;
  if (p.visibility !== 'visible') return;
  const a = alfa * (parseFloat(p.opacity) || 0);
  if (a <= 0) return;
  const w = parseFloat(p.width) || 0, h = parseFloat(p.height) || 0;
  if (w <= 0 || h <= 0) return;
  const c = cajaContenido(cs, el.offsetWidth, el.offsetHeight);
  let x, y;
  if (p.position === 'absolute' || p.position === 'fixed') {
    // Desde la caja de relleno del elemento (si está posicionado; si no, aproximado igual)
    const bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
    const L = parseFloat(p.left), T = parseFloat(p.top), R = parseFloat(p.right), B = parseFloat(p.bottom);
    const pw = el.clientWidth, ph = el.clientHeight;
    x = bl + (Number.isFinite(L) ? L : Number.isFinite(R) ? pw - R - w : 0) + (parseFloat(p.marginLeft) || 0);
    y = bt + (Number.isFinite(T) ? T : Number.isFinite(B) ? ph - B - h : 0) + (parseFloat(p.marginTop) || 0);
  } else {
    x = c.x; y = c.y;
  }
  let m = trasladar(M, x, y);
  const t = transformacionPropia(p);
  if (t) m = multiplicar(m, t);
  ctx.save();
  ctx.setTransform(op.base.a, op.base.b, op.base.c, op.base.d, op.base.e, op.base.f);
  ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
  ctx.globalAlpha = a;
  pintarCaja(ctx, p, w, h, op.alCargar);
  ctx.restore();
}

/**
 * Pinta `raiz` (un panel) y todo lo que se ve dentro en `ctx`, en las
 * coordenadas de su caja (0, 0 arriba a la izquierda; 1 = 1 px CSS del
 * panel). La transformación actual de `ctx` lleva la caja del panel a su
 * hueco. No pinta la opacidad ni la transformación del propio panel (en el
 * mueble es transparente y lleva la perspectiva).
 * @param {CanvasRenderingContext2D} ctx
 * @param {HTMLElement} raiz
 * @param {Object} [opciones]
 * @param {() => void} [opciones.alCargar] se llama cuando termina de cargar algo que faltaba
 * @param {Set<Element>} [opciones.svgSucios] SVG en línea que han cambiado desde la última vez
 * @returns {{elementos:number}} cuántos elementos se han recorrido
 */
export function pintarArbol(ctx, raiz, { alCargar = () => {}, svgSucios = null } = {}) {
  const op = { base: ctx.getTransform(), alCargar, svgSucios, elementos: 0 };
  const matrices = new Map([[raiz, IDENTIDAD]]);
  ctx.save();
  pintarElemento(ctx, raiz, raiz, matrices, 1, op);
  ctx.restore();
  return { elementos: op.elementos };
}

function matrizDe(el, raiz, cs, matrices) {
  if (el === raiz) return IDENTIDAD;
  const padre = el.offsetParent;
  if (!padre) return null;   // display: none, o fijo
  let base = matrices.get(padre);
  let dx = el.offsetLeft, dy = el.offsetTop;
  if (base) {
    dx += padre.clientLeft;
    dy += padre.clientTop;
  } else {
    // Su offsetParent está fuera del panel (no debería): relativo al panel
    base = IDENTIDAD;
    const r = raiz.getBoundingClientRect(), e = el.getBoundingClientRect();
    const k = raiz.offsetWidth ? r.width / raiz.offsetWidth : 1;
    dx = (e.left - r.left) / (k || 1);
    dy = (e.top - r.top) / (k || 1);
  }
  let m = trasladar(base, dx, dy);
  const t = transformacionPropia(cs);
  if (t) m = multiplicar(m, t);
  return m;
}

/** Sitio de un <svg> en línea, que no tiene offsetLeft: el inicio de la caja de contenido de su padre. */
function matrizDeSvg(svg, cs, matrices, raiz) {
  const padre = svg.parentElement;
  const mp = matrices.get(padre) || IDENTIDAD;
  const csp = getComputedStyle(padre);
  const c = cajaContenido(csp, padre.offsetWidth, padre.offsetHeight);
  let x = c.x + (parseFloat(cs.marginLeft) || 0);
  let y = c.y + (parseFloat(cs.marginTop) || 0);
  if (cs.position === 'absolute') {
    const L = parseFloat(cs.left), T = parseFloat(cs.top);
    x = (parseFloat(csp.borderLeftWidth) || 0) + (Number.isFinite(L) ? L : 0);
    y = (parseFloat(csp.borderTopWidth) || 0) + (Number.isFinite(T) ? T : 0);
  }
  let m = trasladar(mp === IDENTIDAD && padre !== raiz ? IDENTIDAD : mp, x, y);
  const t = transformacionPropia(cs);
  if (t) m = multiplicar(m, t);
  return m;
}

function pintarElemento(ctx, el, raiz, matrices, alfa, op) {
  const cs = getComputedStyle(el);
  if (cs.display === 'none') return;
  op.elementos++;
  const esSvg = el.namespaceURI === 'http://www.w3.org/2000/svg';
  let M;
  if (esSvg) {
    M = matrizDeSvg(el, cs, matrices, raiz);
  } else if (cs.display === 'contents') {
    M = matrices.get(el.parentElement) || IDENTIDAD;
  } else {
    M = matrizDe(el, raiz, cs, matrices);
  }
  if (!M) return;
  matrices.set(el, M);

  const a = el === raiz ? alfa : alfa * (parseFloat(cs.opacity) || 0);
  if (a <= 0) return;
  const visible = cs.visibility === 'visible';
  const w = esSvg ? el.clientWidth || parseFloat(cs.width) || 0 : el.offsetWidth;
  const h = esSvg ? el.clientHeight || parseFloat(cs.height) || 0 : el.offsetHeight;

  const poner = (m) => {
    const b = op.base;
    ctx.setTransform(b.a, b.b, b.c, b.d, b.e, b.f);
    ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
    ctx.globalAlpha = a;
  };

  if (cs.display !== 'contents') {
    poner(M);
    if (esSvg) {
      if (visible && w > 0 && h > 0) {
        const img = imagenDeSvg(el, w, h, op.svgSucios?.has(el) ?? false, op.alCargar);
        if (img) {
          try { ctx.drawImage(img, 0, 0, w, h); } catch { /* aún sin decodificar */ }
        }
      }
      return;   // dentro de un <svg> no se baja: va entero en la imagen
    }
    if (visible) {
      pintarCaja(ctx, cs, w, h, op.alCargar);
      const tag = el.tagName;
      if (tag === 'IMG') {
        if (el.complete && (el.naturalWidth > 0 || el.naturalHeight > 0)) {
          const c = cajaContenido(cs, w, h);
          const fuente = imagenDeImg(el, c.w, c.h, op.alCargar);
          if (fuente) {
            const f = fuente === el
              ? encajar(cs.objectFit, el.naturalWidth, el.naturalHeight, c.w, c.h, cs.objectPosition)
              : { x: 0, y: 0, w: c.w, h: c.h };
            try { ctx.drawImage(fuente, c.x + f.x, c.y + f.y, f.w, f.h); } catch { /* sin tamaño */ }
          }
        } else if (!el.complete) {
          el.addEventListener('load', op.alCargar, { once: true });
        }
      } else if (tag === 'CANVAS') {
        const c = cajaContenido(cs, w, h);
        if (el.width && el.height) ctx.drawImage(el, c.x, c.y, c.w, c.h);
      } else if (tag === 'INPUT' && el.type === 'range') {
        pintarRango(ctx, el, cs, w, h, op.alCargar);
      } else if (el.firstChild) {
        pintarTexto(ctx, el, cs, w, h);
      }
    }
  }

  // ::before, los hijos (en orden de pintado) y ::after, recortados si el elemento recorta
  const recorta = cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
  const hijos = Array.from(el.children);
  if (!hijos.length && el.tagName !== 'DIV' && el.tagName !== 'SPAN' && el.tagName !== 'BUTTON') return;
  ctx.save();
  if (recorta && cs.display !== 'contents') {
    poner(M);
    const bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
    trazarCaja(ctx, bl, bt, el.clientWidth, el.clientHeight, radiosMenos(leerRadios(cs, w, h), bl));
    ctx.clip();
  }
  pintarPseudo(ctx, el, cs, '::before', M, a, op);
  if (hijos.length) {
    const orden = hijos.map((h2, i) => ({ el: h2, i, k: claveOrden(getComputedStyle(h2)) }));
    orden.sort((p, q) => p.k - q.k || p.i - q.i);
    for (const { el: hijo } of orden) pintarElemento(ctx, hijo, raiz, matrices, a, op);
  }
  pintarPseudo(ctx, el, cs, '::after', M, a, op);
  ctx.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
// El lienzo del pupitre: montaje y repintado
// ═══════════════════════════════════════════════════════════════════════════

/** ¿Puede el navegador esconder el contenido de los paneles vivos? Si no, se pintan ellos encima. */
export function soportaLienzo(win = globalThis) {
  try {
    return !!win.CSS?.supports?.('content-visibility', 'hidden')
      && typeof win.MutationObserver === 'function'
      && typeof win.HTMLCanvasElement === 'function';
  } catch {
    return false;
  }
}

/**
 * Crea el lienzo del pupitre (sin meterlo en la página).
 * @param {Object} opciones
 * @param {HTMLElement} opciones.inner #viewportInner, donde están los paneles
 * @param {() => boolean} opciones.activo si la vista de mueble está puesta
 * @param {string} [opciones.textura] url de la textura
 */
export function crearLienzoPupitre({ inner, activo, textura = TEXTURA_PUPITRE, geometria = geometriaLienzo() } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'mueble-pieza mueble-pupitre';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = geometria.ancho;
  canvas.height = geometria.alto;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  const pintaPaneles = soportaLienzo();
  const ids = Object.keys(PANELES_PUPITRE);
  const { r, huecos } = geometria;

  const img = new Image();
  img.decoding = 'async';
  let texturaLista = false;
  img.onload = () => { texturaLista = true; marcarTodo(); };
  img.onerror = () => log.error(`No se pudo cargar la textura del pupitre (${textura})`);
  img.src = textura;

  const sucios = new Set();
  const svgSucios = new Set();
  let raf = 0, temporizador = 0, ultimo = -Infinity, enMarcha = false;
  const estadisticas = { pintadas: 0, ms: 0, elementos: 0 };

  const panelEnMueble = (id) => {
    const p = document.getElementById(id);
    return p && p.parentElement === inner ? p : null;
  };

  function pintarHueco(id) {
    const h = huecos[id];
    if (!h) return;
    const caja = rectHueco(h, r, 1);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(caja.x, caja.y, caja.ancho, caja.alto);
    ctx.clip();
    if (texturaLista) {
      ctx.drawImage(img, caja.x / r, caja.y / r, caja.ancho / r, caja.alto / r, caja.x, caja.y, caja.ancho, caja.alto);
    } else {
      ctx.fillStyle = '#111';
      ctx.fillRect(caja.x, caja.y, caja.ancho, caja.alto);
    }
    const panel = pintaPaneles && enMarcha ? panelEnMueble(id) : null;
    if (panel) {
      ctx.beginPath();
      ctx.rect(h.x * r, h.y * r, h.ancho * r, h.alto * r);
      ctx.clip();
      const e = r * h.escala;
      ctx.setTransform(e, 0, 0, e, h.x * r, h.y * r);
      try {
        const res = pintarArbol(ctx, panel, { alCargar: () => marcar(id), svgSucios });
        estadisticas.elementos = res.elementos;
      } catch (err) {
        log.error(`Error pintando ${id} en el pupitre:`, err);
      }
      vigilarAnimaciones(panel, id);
    }
    ctx.restore();
  }

  function pintarTodo() {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (texturaLista) ctx.drawImage(img, 0, 0, img.naturalWidth * r, img.naturalHeight * r);
    else { ctx.fillStyle = '#111'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.restore();
    for (const id of ids) pintarHueco(id);
  }

  /** Pinta ya lo pendiente. */
  function pintarAhora() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (temporizador) { clearTimeout(temporizador); temporizador = 0; }
    if (!sucios.size || !activo()) return;
    const t0 = performance.now();
    if (sucios.has('*')) pintarTodo();
    else for (const id of sucios) pintarHueco(id);
    sucios.clear();
    svgSucios.clear();
    ultimo = performance.now();
    estadisticas.pintadas++;
    estadisticas.ms = ultimo - t0;
  }

  function programar() {
    if (raf || temporizador || !activo()) return;
    const espera = ultimo + INTERVALO_MIN_MS - performance.now();
    if (espera > 0) {
      temporizador = setTimeout(() => { temporizador = 0; programar(); }, espera);
    } else {
      raf = requestAnimationFrame(() => { raf = 0; pintarAhora(); });
    }
  }

  function marcar(id) { sucios.add(id); programar(); }
  function marcarTodo() { sucios.add('*'); programar(); }

  // Transiciones y animaciones que acaban sin tocar el DOM: repintar al final
  const esperasAnim = new Map();
  function vigilarAnimaciones(panel, id) {
    if (typeof panel.getAnimations !== 'function' || esperasAnim.has(id)) return;
    let fin = 0;
    for (const an of panel.getAnimations({ subtree: true })) {
      if (an.playState !== 'running') continue;
      const t = an.effect?.getComputedTiming?.();
      if (!t || !Number.isFinite(t.endTime)) continue;
      fin = Math.max(fin, t.endTime - (t.localTime ?? 0));
    }
    if (fin > 0) {
      esperasAnim.set(id, setTimeout(() => { esperasAnim.delete(id); marcar(id); }, Math.min(2000, fin + 30)));
    }
  }

  // ── Vigilancia ──
  const observador = typeof MutationObserver === 'function' ? new MutationObserver((registros) => {
    for (const reg of registros) {
      const t = reg.target;
      const el = t.nodeType === 1 ? t : t.parentElement;
      if (!el) continue;
      const svg = el.closest?.('svg');
      if (svg) svgSucios.add(svg);
      const panel = el.closest?.('.panel');
      if (panel && ids.includes(panel.id) && panel.parentElement === inner) marcar(panel.id);
    }
  }) : null;

  // Los hijos de #viewportInner (un panel que se va a la PiP o vuelve) y su clase (is-low-zoom)
  const observadorInner = typeof MutationObserver === 'function' ? new MutationObserver((registros) => {
    let ahora = false;
    for (const reg of registros) {
      if (reg.type === 'attributes') { marcarTodo(); continue; }
      for (const n of [...reg.addedNodes, ...reg.removedNodes]) {
        const id = n.id?.replace(/^pip-placeholder-/, '');
        if (!ids.includes(id)) continue;
        sucios.add(id);
        if (n.id === id) {
          // Un panel que vuelve: pintado ya, que no se vea el hueco un fotograma
          if (reg.addedNodes.length && Array.from(reg.addedNodes).includes(n)) {
            vigilar(n);
            ahora = true;
          }
        }
      }
    }
    if (ahora) pintarAhora();
    else programar();
  }) : null;

  const alEvento = (e) => {
    const panel = e.target?.closest?.('.panel');
    if (panel && ids.includes(panel.id) && panel.parentElement === inner) marcar(panel.id);
  };

  const vigilados = new WeakSet();
  /** Un panel: sus cambios (atributos, hijos) y el valor de sus <input type=range>. */
  function vigilar(panel) {
    if (!observador || !panel) return;
    observador.observe(panel, { subtree: true, childList: true, attributes: true, characterData: true });
    if (vigilados.has(panel)) return;
    vigilados.add(panel);
    panel.addEventListener('input', alEvento, true);
    panel.addEventListener('change', alEvento, true);
    // Los faders se mueven por programa (OSC, patch) con `input.value = …`, que
    // ni cambia un atributo ni lanza eventos: se avisa desde el propio input.
    for (const input of panel.querySelectorAll('input[type=range]')) avisarValor(input, () => marcar(panel.id));
  }

  function encender() {
    if (enMarcha) return;
    enMarcha = true;
    if (pintaPaneles) document.body.classList.add(CLASE_ACTIVO);
    if (observador) {
      for (const id of ids) vigilar(document.getElementById(id));
      observadorInner.observe(inner, { childList: true, attributes: true, attributeFilter: ['class'] });
    }
    marcarTodo();
  }

  function apagar() {
    if (!enMarcha) return;
    enMarcha = false;
    document.body.classList.remove(CLASE_ACTIVO);
    observador?.disconnect();
    observadorInner?.disconnect();
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (temporizador) { clearTimeout(temporizador); temporizador = 0; }
    for (const t of esperasAnim.values()) clearTimeout(t);
    esperasAnim.clear();
  }

  /** Enciende o apaga según la vista (llamar al cambiar de vista). */
  function actualizar() {
    if (activo()) encender();
    else apagar();
  }

  return {
    canvas,
    actualizar,
    pintarAhora: () => { marcarTodo(); pintarAhora(); },
    marcar,
    get activo() { return enMarcha; },
    get pintaPaneles() { return pintaPaneles; },
    estadisticas
  };
}

const AVISOS_VALOR = new WeakMap();

/**
 * Hace que asignar `input.value` por programa avise (además de cambiarlo).
 * Solo en esa instancia: se sombrea la propiedad del prototipo con una que
 * llama a la original.
 */
export function avisarValor(input, aviso) {
  let avisos = AVISOS_VALOR.get(input);
  if (avisos) { avisos.add(aviso); return; }
  const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')
    || Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  if (!desc?.set || !desc.get) return;
  avisos = new Set([aviso]);
  AVISOS_VALOR.set(input, avisos);
  Object.defineProperty(input, 'value', {
    configurable: true,
    enumerable: desc.enumerable,
    get() { return desc.get.call(this); },
    set(v) {
      const antes = desc.get.call(this);
      desc.set.call(this, v);
      if (desc.get.call(this) !== antes) for (const f of avisos) f();
    }
  });
}
