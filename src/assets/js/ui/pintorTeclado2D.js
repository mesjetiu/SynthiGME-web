/**
 * El teclado doble en volumen, en un lienzo 2D: el repuesto de ui/pintorTeclado.js para los equipos sin
 * WebGL. La misma malla, la misma cuenta y las mismas luces; aquí, cara a cara y sin tarjeta gráfica.
 *
 * Una textura en perspectiva no se puede pintar en 2D de una vez, pero en esta malla cada cara tiene
 * arriba y abajo dos cantos de lado a lado, así que en cada fila de píxeles la perspectiva no cambia: se
 * pinta por filas, y sale igual que con WebGL. Las teclas negras, que son muchas y pequeñas, de una vez.
 */

import { POR_VERTICE, mallaTeclado } from '../utils/volumenTeclado.js';
import { enPasos } from './pintorTeclado.js';

/** Vértices por cara (dos triángulos: a b c, a c d) y cuáles son sus cuatro esquinas. */
const POR_CARA = 6;
const ESQUINAS = [0, 1, 2, 5];
/** Menos de esto de ancho en el dibujo (de 0 a 1) es una tecla negra: va de una vez, y no por filas. */
const ESTRECHA = .02;
const TAM_SOMBRA = 64;

/**
 * Las caras, en píxeles del lienzo y de lejos a cerca: lo que hace el sombreador de vértices.
 * @param {Float32Array} malla
 * @returns {Array<{esquinas:Array<{x:number,y:number,w:number,u:number,v:number,luz:number}>, color:number[], tinta:number, mancha:number}>}
 */
export function carasEnPantalla(malla, { origen }, vista, { centro, suelo, perspectiva, plano, mm, z: zTeclas }) {
  const caras = [];
  const mezcla = (a, b) => a + (b - a) * plano;
  for (let i = 0; i < malla.length; i += POR_CARA * POR_VERTICE) {
    const esquinas = ESQUINAS.map((n) => {
      const k = i + n * POR_VERTICE;
      const alto = mezcla(malla[k + 1], malla[k + 3]) * mm;
      const w = 1 - mezcla(zTeclas + malla[k + 2] * mm, malla[k + 4] * mm) / perspectiva;
      // El suelo ya viene medido desde los ojos; el centro del mueble, no
      return {
        x: vista.x + vista.s * ((centro + malla[k] * mm - origen.x) / w + origen.x),
        y: vista.y + vista.s * ((suelo - alto) / w + origen.y),
        w, u: malla[k + 5], v: malla[k + 6], luz: mezcla(malla[k + 12], malla[k + 13])
      };
    });
    caras.push({ esquinas, color: [malla[i + 7], malla[i + 8], malla[i + 9]], tinta: malla[i + 10], mancha: malla[i + 11] });
  }
  return caras;
}

const rgb = (color, luz) => `rgb(${color.map(c => Math.round(Math.min(1, c * luz) * 255)).join(',')})`;
const enTrozo = (v) => Math.min(1, Math.max(0, v));

/** @param {CanvasRenderingContext2D} cx @param {HTMLCanvasElement} dibujo el del teclado, de 2048 × 1024 */
export function crearPintorTeclado2D(cx, dibujo) {
  const lienzoDe = (w, h) => Object.assign(cx.canvas.ownerDocument.createElement('canvas'), { width: w, height: h });
  /** El dibujo, cada vez a la mitad: de lejos, reducirlo de golpe se comería las rayas entre las teclas. */
  const reducidos = [dibujo];
  const reducidoPara = (ancho) => {
    let n = 0;
    while (n < 4 && dibujo.width / 2 ** (n + 1) >= ancho * .75) n++;
    while (reducidos.length <= n) {
      const de = reducidos.at(-1);
      const c = lienzoDe(de.width / 2, de.height / 2);
      c.getContext('2d').drawImage(de, 0, 0, c.width, c.height);
      reducidos.push(c);
    }
    return reducidos[n];
  };
  let sombra = null;
  let malla = null;
  let puesta = '';

  /** Pinta lo mismo con más o menos luz: con menos, sobre negro; con más, se suma lo que falta. */
  const conLuz = (luz, pintar) => {
    cx.globalAlpha = Math.min(1, luz);
    pintar();
    if (luz <= 1.004) return;
    cx.globalCompositeOperation = 'lighter';
    cx.globalAlpha = Math.min(1, luz - 1);
    pintar();
    cx.globalCompositeOperation = 'source-over';
  };
  const contorno = (q) => {
    cx.beginPath();
    q.forEach(({ x, y }, i) => (i ? cx.lineTo(x, y) : cx.moveTo(x, y)));
    cx.closePath();
  };

  /** Una cara de un color, con su luz de una esquina a otra. */
  function lisa({ esquinas: q, color }) {
    const orden = [...q].sort((a, b) => a.luz - b.luz);
    const [menos, mas] = [orden[0], orden[3]];
    let relleno = rgb(color, menos.luz);
    if (mas.luz - menos.luz > .01) {
      const medio = (luz) => {
        const de = q.filter(p => Math.abs(p.luz - luz) < .01);
        return [de.reduce((s, p) => s + p.x, 0) / de.length, de.reduce((s, p) => s + p.y, 0) / de.length];
      };
      relleno = cx.createLinearGradient(...medio(menos.luz), ...medio(mas.luz));
      relleno.addColorStop(0, rgb(color, menos.luz));
      relleno.addColorStop(1, rgb(color, mas.luz));
    }
    cx.globalAlpha = 1;
    cx.fillStyle = relleno;
    contorno(q);
    cx.fill();
  }

  /** Una cara con un dibujo (o con la sombra), fila a fila. `alfa`: solo la de la sombra, que no lleva luz. */
  function porFilas(q, imagen, alfa) {
    let [a, b, c, d] = q;
    if (d.y < a.y) [a, b, c, d] = [d, c, b, a];
    const [y0, y1] = [Math.round(a.y), Math.round(d.y)];
    const alto = d.y - a.y;
    if (y1 <= y0 || !(alto > 0)) return;
    const { width: W, height: H } = imagen;
    // Con perspectiva, a mitad de camino en la pantalla no es a mitad de camino en la cara
    const enLaCara = (y) => { const s = enTrozo((y - a.y) / alto); return s / d.w / ((1 - s) / a.w + s / d.w); };
    for (let y = Math.max(0, y0); y < Math.min(y1, cx.canvas.height); y++) {
      const s = enTrozo((y + .5 - a.y) / alto);
      const [t0, t, t1] = [enLaCara(y), enLaCara(y + .5), enLaCara(y + 1)];
      const [x0, x1] = [a.x + (d.x - a.x) * s, b.x + (c.x - b.x) * s];
      const [u0, u1] = [a.u + (d.u - a.u) * t, b.u + (c.u - b.u) * t];
      const de = (a.v + (d.v - a.v) * Math.min(t0, t1)) * H;
      const hasta = (a.v + (d.v - a.v) * Math.max(t0, t1)) * H;
      const arriba = Math.min(de, hasta);
      const pintar = () => cx.drawImage(imagen, u0 * W, arriba, (u1 - u0) * W, Math.max(.01, Math.abs(hasta - de)), x0, y, x1 - x0, 1);
      if (alfa !== undefined) { cx.globalAlpha = alfa; pintar(); continue; }
      const luz = a.luz + (d.luz - a.luz) * t;
      if (luz < 1) { cx.globalAlpha = 1; cx.fillRect(x0, y, x1 - x0, 1); }
      conLuz(luz, pintar);
    }
  }

  /** Una cara pequeña, de una vez: en una tecla negra la perspectiva no da ni medio píxel de diferencia. */
  function deUnaVez({ esquinas: [a, b, c, d], color }, imagen, tinta) {
    const luz = (a.luz + d.luz) / 2;
    const { width: W, height: H } = imagen;
    const [w, h] = [(b.u - a.u + c.u - d.u) / 2 * W, (d.v - a.v) * H];
    if (!(Math.abs(d.y - a.y) > .01) || !(w > 0) || !(h > 0)) return;
    cx.globalAlpha = 1;
    cx.fillStyle = rgb(color, tinta * luz);
    contorno([a, b, c, d]);
    cx.fill();
    cx.save();
    const ancho = (b.x - a.x + c.x - d.x) / 2;
    const [arriba, abajo] = [(a.x + b.x) / 2, (c.x + d.x) / 2];
    cx.transform(ancho, 0, abajo - arriba, d.y - a.y, arriba - ancho / 2, a.y);
    if (tinta) cx.globalCompositeOperation = 'lighter';
    const pintar = () => cx.drawImage(imagen, (a.u + b.u) / 2 * W - w / 2, a.v * H, w, h, 0, 0, 1, 1);
    if (tinta) { cx.globalAlpha = Math.min(1, (1 - tinta) * luz); pintar(); } else conLuz(luz, pintar);
    cx.restore();
  }

  /** La mancha de las sombras: los mismos bordes blandos que en el sombreador de fragmentos. */
  function laSombra() {
    if (sombra) return sombra;
    sombra = lienzoDe(TAM_SOMBRA, TAM_SOMBRA);
    const s = sombra.getContext('2d');
    const suave = (desde, v) => { const t = enTrozo((v - desde) / (1 - desde)); return 1 - t * t * (3 - 2 * t); };
    const enEje = (n) => Math.abs((n + .5) / TAM_SOMBRA * 2 - 1);
    const pixeles = s.createImageData(TAM_SOMBRA, TAM_SOMBRA);
    for (let j = 0; j < TAM_SOMBRA; j++) {
      for (let i = 0; i < TAM_SOMBRA; i++) pixeles.data[(j * TAM_SOMBRA + i) * 4 + 3] = 255 * suave(.35, enEje(i)) * suave(0, enEje(j));
    }
    s.putImageData(pixeles, 0, 0);
    return sombra;
  }

  return {
    /** Como el de ui/pintorTeclado.js, y con lo mismo. */
    pintar(escena, vista, volumen) {
      const pasos = enPasos(volumen.malla);
      const firma = JSON.stringify(pasos);
      if (firma !== puesta) { puesta = firma; malla = mallaTeclado(pasos); }
      const queda = 1 - volumen.plano;
      cx.setTransform(1, 0, 0, 1, 0, 0);
      cx.globalCompositeOperation = 'source-over';
      cx.globalAlpha = 1;
      cx.clearRect(0, 0, vista.w, vista.h);
      const caras = carasEnPantalla(malla, escena, vista, volumen);
      // El ancho del dibujo entero en pantalla: el de la cara que lo lleva casi todo
      const ancho = Math.max(0, ...caras.filter(c => !c.mancha && c.tinta < .999).map(({ esquinas: [a, b] }) => (b.u - a.u > .5 ? (b.x - a.x) / (b.u - a.u) : 0)));
      const imagen = reducidoPara(ancho);
      for (const cara of caras) {
        const { esquinas: q, tinta, mancha } = cara;
        if (mancha > 0) {
          if (queda > 0) porFilas(q.map(p => ({ ...p, u: (p.u + 1) / 2, v: (p.v + 1) / 2 })), laSombra(), mancha * queda);
        } else if (tinta >= .999) lisa(cara);
        else if (Math.abs(q[1].u - q[0].u) < ESTRECHA) deUnaVez(cara, imagen, tinta * queda);
        else { cx.fillStyle = '#000'; porFilas(q, imagen); }
      }
      cx.globalAlpha = 1;
    }
  };
}
