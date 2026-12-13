/**
 * El resaltado del flujo de señal sobre el pupitre de la vista de mueble.
 *
 * En el pupitre cada panel es una instantánea (ui/pupitreLienzo.js). Si el
 * resaltado (ui/signalFlowHighlighter.js: clases `signal-flow-*`) entrara en
 * ella, saldría fijo, tarde (lo que tarda en rehacerse) y cada toque costaría
 * una instantánea nueva. Así que la instantánea se hace sin él y el halo se
 * pinta aparte, en tres capas finas encima del lienzo del pupitre, con la
 * misma perspectiva fila a fila. Cada capa late con una animación de
 * opacidad en CSS, que no vuelve a pintar nada:
 *
 * - `fijo`: los módulos que envían o reciben y los pines; late como el
 *   módulo vivo (signal-flow-pulse). En modo rendimiento no late y lleva el
 *   contorno grueso en vez del halo difuminado, como en el panel vivo.
 * - `ambos-fuente` y `ambos-destino`: el módulo que envía y recibe a la vez,
 *   en cian en una y en magenta en la otra; se alternan como el
 *   signal-flow-both del panel vivo.
 */

/** Las clases del resaltador (signal-flow-source, -dest, -both, -active, -pin-*). */
export const CLASE_RESALTADO = /^signal-flow-/;

export const CAPAS = ['fijo', 'ambos-fuente', 'ambos-destino'];

/** Los del panel vivo (main.css, «SIGNAL FLOW HIGHLIGHTER»), en px del panel. */
const MODULO = { blur: 18, spread: 12, opacidad: 0.85, borde: 0.7, interior: 0.15, blurInterior: 8 };
const PIN = { blur: 8, spread: 4, opacidad: 0.9, relleno: 0.8, escala: 1.6 };
const CONTORNO = 3;
const COLORES = { fuente: '0, 229, 255', destino: '255, 23, 68' };

const clases = (valor) => new Set((valor || '').split(/\s+/).filter(Boolean));

/**
 * ¿La mutación solo pone o quita clases del resaltado? Esas no cambian la
 * instantánea (se pintan aparte). Necesita `attributeOldValue`.
 * @param {MutationRecord} m
 */
export function esSoloResaltado(m) {
  if (m.type !== 'attributes' || m.attributeName !== 'class') return false;
  const antes = clases(m.oldValue);
  const ahora = clases(m.target.getAttribute?.('class'));
  let alguna = false;
  for (const c of antes) if (!ahora.has(c)) { if (!CLASE_RESALTADO.test(c)) return false; alguna = true; }
  for (const c of ahora) if (!antes.has(c)) { if (!CLASE_RESALTADO.test(c)) return false; alguna = true; }
  return alguna;
}

/** Quita las clases del resaltado de un elemento y de todo lo que lleva dentro (el clon de la instantánea). */
export function quitarResaltado(raiz) {
  const todos = [raiz, ...raiz.querySelectorAll('[class*="signal-flow-"]')];
  for (const el of todos) {
    for (const c of [...el.classList]) if (CLASE_RESALTADO.test(c)) el.classList.remove(c);
  }
}

/**
 * Lo resaltado dentro de un panel del pupitre, en px del pupitre plano.
 * El panel vivo `en-lienzo` está en su sitio con una escala en 2D (sin
 * perspectiva), así que su posición relativa dentro del panel es exacta.
 * @param {HTMLElement} panel
 * @param {{x:number,y:number,ancho:number,alto:number}} hueco el suyo, en px del mueble
 * @param {{x:number,y:number}} pz la pieza del pupitre
 * @returns {Array<{tipo:'modulo'|'pin', color:'fuente'|'destino'|'ambos', x:number, y:number, ancho:number, alto:number, k:number}>}
 */
export function formasDelPanel(panel, hueco, pz) {
  const elementos = panel.querySelectorAll('[class*="signal-flow-"]');
  if (!elementos.length) return [];
  const pr = panel.getBoundingClientRect();
  if (!pr.width || !pr.height) return [];
  // px de la pantalla → px del pupitre plano, y px del panel → px del pupitre
  const sx = hueco.ancho / pr.width;
  const sy = hueco.alto / pr.height;
  const k = Math.sqrt((hueco.ancho / (panel.offsetWidth || pr.width)) * (hueco.alto / (panel.offsetHeight || pr.height)));
  const formas = [];
  for (const el of elementos) {
    const cl = el.classList;
    let tipo = null;
    let color = null;
    if (cl.contains('signal-flow-pin-source')) { tipo = 'pin'; color = 'fuente'; }
    else if (cl.contains('signal-flow-pin-dest')) { tipo = 'pin'; color = 'destino'; }
    else if (cl.contains('signal-flow-both')) { tipo = 'modulo'; color = 'ambos'; }
    else if (cl.contains('signal-flow-source')) { tipo = 'modulo'; color = 'fuente'; }
    else if (cl.contains('signal-flow-dest')) { tipo = 'modulo'; color = 'destino'; }
    if (!tipo) continue;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    const x0 = hueco.x - pz.x;
    const y0 = hueco.y - pz.y;
    if (tipo === 'pin') {
      // El pin resaltado crece (scale 1.6) con una transición: el tamaño, del
      // de reposo, que no depende de cuándo se mida
      const padre = el.parentElement;
      const pantallaPorPx = padre?.offsetWidth ? padre.getBoundingClientRect().width / padre.offsetWidth : 1;
      const lado = (el.offsetWidth || r.width / pantallaPorPx) * pantallaPorPx * PIN.escala;
      const cx = r.left + r.width / 2 - pr.left;
      const cy = r.top + r.height / 2 - pr.top;
      formas.push({
        tipo, color, k,
        x: x0 + (cx - lado / 2) * sx, y: y0 + (cy - lado / 2) * sy,
        ancho: lado * sx, alto: lado * sy
      });
    } else {
      formas.push({
        tipo, color, k,
        x: x0 + (r.left - pr.left) * sx, y: y0 + (r.top - pr.top) * sy,
        ancho: r.width * sx, alto: r.height * sy
      });
    }
  }
  return formas;
}

/** Qué formas van en cada capa, y de qué color. */
export function formasDeCapa(formas, capa, rendimiento = false) {
  if (capa === 'fijo') {
    return formas.filter(f => f.color !== 'ambos' || rendimiento).map(f => ({ ...f, tinta: f.color }));
  }
  if (rendimiento) return [];
  const tinta = capa === 'ambos-fuente' ? 'fuente' : 'destino';
  return formas.filter(f => f.color === 'ambos').map(f => ({ ...f, tinta }));
}

/** Las filas del pupitre plano (px del pupitre) que tocan estas formas, con su halo. */
export function filasDeFormas(formas) {
  if (!formas.length) return null;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const f of formas) {
    const m = (MODULO.blur + MODULO.spread) * f.k;
    v0 = Math.min(v0, f.y - m);
    v1 = Math.max(v1, f.y + f.alto + m);
  }
  return [v0, v1];
}

/**
 * Pinta unas formas (de formasDeCapa) en el pupitre plano.
 * @param {CanvasRenderingContext2D} c
 * @param {Array} formas
 * @param {number} r px del lienzo por px del pupitre
 * @param {Object} [opciones]
 * @param {boolean} [opciones.rendimiento] el contorno grueso, sin difuminar
 * @param {{fuente:string, destino:string}} [opciones.colores] «r, g, b»
 */
export function pintarFormas(c, formas, r, { rendimiento = false, colores = COLORES } = {}) {
  const lejos = (c.canvas?.width || 0) + (c.canvas?.height || 0) + 1000;
  const rgba = (tinta, a) => `rgba(${colores[tinta]}, ${a})`;
  for (const f of formas) {
    const X = f.x * r;
    const Y = f.y * r;
    const W = f.ancho * r;
    const H = f.alto * r;
    const K = f.k * r;
    c.save();
    if (f.tipo === 'pin') {
      if (!rendimiento) {
        // La sombra de una figura pintada lejos, para tener solo el halo
        c.shadowColor = rgba(f.tinta, PIN.opacidad);
        c.shadowBlur = PIN.blur * K;
        c.shadowOffsetX = lejos;
        c.fillStyle = '#000';
        elipse(c, X + W / 2 - lejos, Y + H / 2, W / 2 + PIN.spread * K, H / 2 + PIN.spread * K);
        c.fill();
        c.shadowColor = 'transparent';
      }
      c.fillStyle = rgba(f.tinta, PIN.relleno);
      elipse(c, X + W / 2, Y + H / 2, W / 2, H / 2);
      c.fill();
    } else if (rendimiento) {
      // outline: 3px; outline-offset: -2px (del panel vivo)
      const lw = CONTORNO * K;
      c.lineWidth = lw;
      if (f.color === 'ambos') {
        c.strokeStyle = rgba('fuente', 1);
        c.lineWidth = Math.max(1, K);
        c.strokeRect(X, Y, W, H);
        c.lineWidth = lw;
        c.setLineDash?.([lw * 2, lw * 2]);
        c.strokeStyle = rgba('destino', 1);
      } else {
        c.strokeStyle = rgba(f.tinta, 1);
      }
      c.strokeRect(X + K / 2, Y + K / 2, W - K, H - K);
    } else {
      const spread = MODULO.spread * K;
      // El halo de fuera, sin pintar dentro del módulo (como box-shadow)
      c.beginPath();
      c.rect(0, 0, c.canvas.width, c.canvas.height);
      c.rect(X, Y, W, H);
      c.clip('evenodd');
      c.shadowColor = rgba(f.tinta, MODULO.opacidad);
      c.shadowBlur = MODULO.blur * K;
      c.shadowOffsetX = lejos;
      c.fillStyle = '#000';
      c.fillRect(X - spread - lejos, Y - spread, W + 2 * spread, H + 2 * spread);
      c.restore();
      c.save();
      // El de dentro: la sombra de un marco que rodea el módulo, recortada a él
      c.beginPath();
      c.rect(X, Y, W, H);
      c.clip();
      c.shadowColor = rgba(f.tinta, MODULO.interior);
      c.shadowBlur = MODULO.blurInterior * K;
      c.shadowOffsetX = lejos;
      c.fillStyle = '#000';
      const m = (MODULO.blurInterior + 2) * K;
      c.beginPath();
      c.rect(X - m - lejos, Y - m, W + 2 * m, H + 2 * m);
      c.rect(X - lejos, Y, W, H);
      c.fill('evenodd');
      c.shadowColor = 'transparent';
      // El borde
      const lw = Math.max(1, K);
      c.lineWidth = lw;
      c.strokeStyle = rgba(f.tinta, MODULO.borde);
      c.strokeRect(X + lw / 2, Y + lw / 2, W - lw, H - lw);
    }
    c.restore();
  }
}

function elipse(c, cx, cy, rx, ry) {
  c.beginPath();
  c.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
}

/** Los colores del resaltado, de las variables de main.css (por si un tema los cambia). */
export function coloresDelResaltado(doc = document) {
  const cs = doc.defaultView?.getComputedStyle?.(doc.documentElement);
  const leer = (v, def) => cs?.getPropertyValue(v)?.trim() || def;
  return {
    fuente: leer('--signal-flow-source-color', COLORES.fuente),
    destino: leer('--signal-flow-dest-color', COLORES.destino)
  };
}
