/**
 * El pintor WebGL de la vista general (vista híbrida, ui/vistaHibrida.js): cada
 * pieza del mueble y cada panel es un rectángulo con su textura. Sale de la
 * página de prueba que no perdió un fotograma en el móvil (src/pruebas/techo/
 * webgl.js; design/zoom-general/ESTUDIO.md). A mano, sin librería: son una
 * docena de rectángulos.
 *
 * - La perspectiva del pupitre (perspective(P) rotateX(a) con su origen) y la del suelo de la
 *   sala se hacen en el sombreador de vértices, y la tarjeta reparte la textura con ellas.
 *   Aplanar es cambiar unos números.
 * - Cada textura lleva sus reducciones (mipmaps): alejada no baila.
 * - Mover y ampliar no toca ninguna textura.
 * - Los mandos del panel 7 sobresalen en perspectiva: encima de su rectángulo, ui/pintorRelieve.js.
 * - El teclado, delante del pie, va en volumen: en vez de un rectángulo, ui/pintorTeclado.js.
 */

import { crearPintorRelieve } from './pintorRelieve.js';
import { crearPintorTeclado } from './pintorTeclado.js';
import { crearPrograma } from '../utils/programaWebGL.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('PintorMueble');

const VERTICES = `
attribute vec2 aEsquina;
uniform vec4 uCaja;     // x, y, ancho y alto de la pieza (px del mueble)
uniform vec2 uOrigen;   // el origen de la perspectiva (px del mueble)
uniform vec4 uPlano;    // el plano de la pieza: y0, cos, w0 y sen/P (escenaMueble.enVentana)
uniform vec3 uVista;    // x, y (px CSS) y escala
uniform vec2 uTam;      // la ventana, en px CSS
uniform vec4 uTrozo;    // qué trozo de su textura: x, y, ancho y alto, de 0 a 1
uniform vec4 uGiro;     // su giro (coseno y seno) y alrededor de qué punto (px del mueble)
varying vec2 vUV;
void main() {
  vec2 d = uCaja.xy + aEsquina * uCaja.zw - uGiro.zw;
  vec2 r = uGiro.zw + vec2(d.x * uGiro.x - d.y * uGiro.y, d.x * uGiro.y + d.y * uGiro.x) - uOrigen;
  float w = uPlano.z - r.y * uPlano.w;
  vec2 m = vec2(r.x, uPlano.x + r.y * uPlano.y) + uOrigen * w;
  vec2 p = (uVista.xy * w + uVista.z * m) * 2.0 / uTam - vec2(w);
  gl_Position = vec4(p.x, -p.y, 0.0, w);
  vUV = uTrozo.xy + aEsquina * uTrozo.zw;
}`;

const FRAGMENTOS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;
uniform vec2 uLuzAlfa;  // la luz (un velo negro encima) y la opacidad
varying vec2 vUV;
void main() {
  vec4 c = texture2D(uTex, vUV);
  gl_FragColor = vec4(c.rgb * uLuzAlfa.x, c.a) * uLuzAlfa.y;
}`;

const UNIFORMES = ['uCaja', 'uOrigen', 'uPlano', 'uVista', 'uTam', 'uTrozo', 'uGiro', 'uTex', 'uLuzAlfa'];
const ENTERA = { x: 0, y: 0, w: 1, h: 1 };
const DERECHA = [1, 0, 0, 0];
const potenciaDeDos = (n) => (n & (n - 1)) === 0;

/** La textura del asa de los faders del panel 7. */
export const PIEL_ASA = 'piel-asa';

/**
 * @param {HTMLCanvasElement} lienzo
 * @param {Object} [o]
 * @param {() => void} [o.alPerder] se perdió el contexto (el navegador lo quitó)
 * @param {() => void} [o.alRecuperar] ha vuelto, sin ninguna textura
 * @returns {Object|null} null si este navegador no da WebGL
 */
export function crearPintorMueble(lienzo, { alPerder = () => {}, alRecuperar = () => {} } = {}) {
  const opciones = {
    alpha: false, antialias: true, depth: false, stencil: false,
    premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance'
  };
  const pedir = (que) => { try { return lienzo.getContext(que, opciones); } catch { return null; } };
  let version = 2;
  let gl = pedir('webgl2');
  if (!gl) { version = 1; gl = pedir('webgl'); }
  if (!gl) return null;

  let u = {};
  let extAniso = null;
  let aniso = 0;
  let maxTextura = 2048;
  let perdido = false;
  let comoEs = '';                     // versión, suavizado; y la tarjeta
  let tarjeta = '';
  /** Por pieza: la textura, lo que mide y si lleva reducciones. */
  const texturas = new Map();
  let relieve = null;
  let teclado = null;
  /** Deja puesto lo de los rectángulos: su programa y sus cuatro esquinas. */
  let ponerRectangulos = () => {};

  function preparar() {
    const { programa, uniformes } = crearPrograma(gl, { vertices: VERTICES, fragmentos: FRAGMENTOS, atributos: ['aEsquina'], uniformes: UNIFORMES });
    u = uniformes;
    const esquinas = gl.createBuffer();
    ponerRectangulos = () => {
      gl.useProgram(programa);
      gl.bindBuffer(gl.ARRAY_BUFFER, esquinas);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    };
    ponerRectangulos();
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   // color ya multiplicado por su alfa
    gl.clearColor(0, 0, 0, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.uTex, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    extAniso = gl.getExtension('EXT_texture_filter_anisotropic');
    aniso = extAniso ? Math.min(4, gl.getParameter(extAniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 0;
    maxTextura = gl.getParameter(gl.MAX_TEXTURE_SIZE) || maxTextura;
    comoEs = `WebGL${version} · MSAA ${gl.getParameter(gl.SAMPLES)} · aniso ${aniso}`;
    try {
      const d = gl.getExtension('WEBGL_debug_renderer_info');
      if (d) tarjeta = String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)).replace(/^ANGLE \(([^)]*)\).*$/, '$1').slice(0, 48);
    } catch { /* no lo dice */ }
    try {
      relieve = crearPintorRelieve(gl);
    } catch (err) {
      // Sin él, los mandos se ven planos, como el resto del panel
      relieve = null;
      log.error(`Los mandos del panel 7, sin relieve: ${err?.message || err}`);
    }
    try {
      teclado = crearPintorTeclado(gl);
    } catch (err) {
      teclado = null;
      log.error(`El teclado no se puede pintar en el mueble: ${err?.message || err}`);
    }
    ponerRectangulos();
  }
  preparar();

  const alPerderlo = (ev) => {
    // Sin esto, el navegador no lo devuelve nunca
    ev.preventDefault();
    perdido = true;
    texturas.clear();
    alPerder();
  };
  const alVolver = () => {
    perdido = false;
    preparar();
    alRecuperar();
  };
  lienzo.addEventListener('webglcontextlost', alPerderlo);
  lienzo.addEventListener('webglcontextrestored', alVolver);

  return {
    get perdido() { return perdido; },
    get maxTextura() { return maxTextura; },
    /**
     * Una línea para el contador: versión, suavizado y tarjeta. Sin preguntárselo a la
     * tarjeta cada vez: la respuesta espera a todo lo que tenga en cola, y para la página.
     */
    info: () => (perdido ? 'WebGL perdido' : `${comoEs} · ${lienzo.width}×${lienzo.height}${tarjeta ? ` · ${tarjeta}` : ''}`),
    tiene: (id) => texturas.has(id),
    /**
     * Una marca en la cola de la tarjeta: la función dice si ya ha pasado por ella, es decir, si
     * ha acabado lo que tenía antes. Sin WebGL 2 no se puede saber, y dice que sí.
     */
    marcar() {
      if (perdido || version < 2) return () => true;
      const marca = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      let acabada = !marca;
      return () => {
        if (!acabada && (perdido || gl.getSyncParameter(marca, gl.SYNC_STATUS) !== gl.UNSIGNALED)) {
          acabada = true;
          gl.deleteSync(marca);
        }
        return acabada;
      };
    },
    /**
     * Sube (o cambia) la textura de una pieza. Trabajo gordo: solo en reposo. Un mosaico se repite:
     * sus lados han de ser potencia de dos (WebGL 1 no repite otra cosa). `reducir: false`, si nunca se
     * pinta más pequeña: un tercio menos de memoria.
     */
    subir(id, fuente, { mosaico = false, reducir = true } = {}) {
      if (perdido) return false;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fuente);
      } catch (err) {
        gl.deleteTexture(t);
        throw err;
      }
      const borde = mosaico ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, borde);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, borde);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const conReducciones = reducir && (version === 2 || (potenciaDeDos(fuente.width) && potenciaDeDos(fuente.height)));
      if (conReducciones) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      }
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, extAniso.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
      const vieja = texturas.get(id);
      texturas.set(id, { t, w: fuente.width, h: fuente.height, conReducciones });
      if (vieja) gl.deleteTexture(vieja.t);
      return true;
    },
    /** Cambia solo un trozo de la textura de una pieza, desde ese píxel. */
    subirTrozo(id, fuente, x, y) {
      const de = texturas.get(id);
      if (perdido || !de) return false;
      if (x < 0 || y < 0 || x + fuente.width > de.w || y + fuente.height > de.h) {
        throw new Error(`el trozo no cabe en la textura de ${id}: ${fuente.width}×${fuente.height} en ${x},${y} de ${de.w}×${de.h}`);
      }
      gl.bindTexture(gl.TEXTURE_2D, de.t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, fuente);
      if (de.conReducciones) gl.generateMipmap(gl.TEXTURE_2D);
      return true;
    },
    /**
     * Pinta trozos de otras texturas en una suya, a su tamaño, y luego la reduce (ui/mandosQueGiran.js). Lo que
     * no esté en la lista se queda como estaba; si cambia de medidas, empieza vacía.
     * @param {{ancho: number, alto: number, escala: number}} medidas en px de la web, y píxeles por px
     * @param {{de: string, x: number, y: number, ancho: number, alto: number, trozo: Object, giro?: {grados: number, x: number, y: number}, fondo?: boolean}[]} lista
     *   en orden; `fondo`: sustituye a lo que hubiera, en vez de ir encima
     */
    componer(id, { ancho, alto, escala }, lista) {
      if (perdido) return false;
      const [w, h] = [Math.round(ancho * escala), Math.round(alto * escala)];
      let suya = texturas.get(id);
      const nueva = !suya || suya.w !== w || suya.h !== h;
      if (nueva) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const eje of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, eje, gl.CLAMP_TO_EDGE);
        const conReducciones = version === 2;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, conReducciones ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
        if (aniso) gl.texParameterf(gl.TEXTURE_2D, extAniso.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
        if (suya) { gl.deleteTexture(suya.t); gl.deleteFramebuffer(suya.marco); }
        suya = { t, w, h, conReducciones, marco: gl.createFramebuffer() };
        texturas.set(id, suya);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, suya.marco);
      if (nueva) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, suya.t, 0);
      gl.viewport(0, 0, w, h);
      // De frente y a su tamaño; con el alto al revés, la primera fila queda arriba, como en las subidas
      gl.uniform2f(u.uOrigen, 0, 0);
      gl.uniform4f(u.uPlano, 0, 1, 1, 0);
      gl.uniform3f(u.uVista, 0, -alto, 1);
      gl.uniform2f(u.uTam, ancho, -alto);
      gl.uniform2f(u.uLuzAlfa, 1, 1);
      for (const { de, x, y, ancho: a, alto: b, trozo, giro, fondo } of lista) {
        const otra = texturas.get(de);
        if (!otra) continue;
        const rad = giro ? giro.grados * Math.PI / 180 : 0;
        gl.uniform4f(u.uGiro, Math.cos(rad), Math.sin(rad), giro?.x ?? 0, giro?.y ?? 0);
        gl.uniform4f(u.uTrozo, trozo.x, trozo.y, trozo.w, trozo.h);
        gl.uniform4f(u.uCaja, x, y, a, b);
        gl.bindTexture(gl.TEXTURE_2D, otra.t);
        if (fondo) gl.blendFunc(gl.ONE, gl.ZERO);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (fondo) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, lienzo.width, lienzo.height);
      if (suya.conReducciones) {
        gl.bindTexture(gl.TEXTURE_2D, suya.t);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      return true;
    },
    /**
     * Cómo están los mandos en relieve: con cada textura nueva de su panel, y leídos cuando se
     * fotografió (utils/relievePanel7.leerMandos). Rehace sus triángulos, si algo se ha movido.
     */
    ponerMandos(valores) {
      if (!perdido) relieve?.poner(valores);
    },
    /** ¿Se pueden mover los mandos del relieve sin foto nueva? Hace falta la piel del asa. */
    get conRelieve() { return !!relieve && texturas.has(PIEL_ASA); },
    /** Los que se mueven, a donde están ahora, con la textura que haya. */
    moverMandos(vivos) {
      if (!perdido) relieve?.mover(vivos);
    },
    borrar(id) {
      const de = texturas.get(id);
      if (!de) return;
      texturas.delete(id);
      if (perdido) return;
      gl.deleteTexture(de.t);
      if (de.marco) gl.deleteFramebuffer(de.marco);
    },
    /**
     * Un fotograma entero.
     * @param {ReturnType<import('../utils/escenaMueble.js').escenaMueble>} escena
     * @param {{s:number, x:number, y:number, w:number, h:number, dpr:number}} vista
     */
    pintar(escena, vista) {
      if (perdido) return;
      const w = Math.max(1, Math.round(vista.w * vista.dpr));
      const h = Math.max(1, Math.round(vista.h * vista.dpr));
      if (lienzo.width !== w || lienzo.height !== h) {
        lienzo.width = w;
        lienzo.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.uOrigen, escena.origen.x, escena.origen.y);
      gl.uniform3f(u.uVista, vista.x, vista.y, vista.s);
      gl.uniform2f(u.uTam, vista.w, vista.h);
      let plano = null;
      let trozo = null;
      let giro = null;
      for (const p of escena.piezas) {
        const de = texturas.get(p.id);
        if (!de) continue;
        if (p.volumen) {
          if (!teclado) continue;
          gl.bindTexture(gl.TEXTURE_2D, de.t);
          teclado.pintar(escena, vista, p.volumen, p.luz);
          ponerRectangulos();
          continue;
        }
        if (p.plano !== plano) {
          plano = p.plano;
          gl.uniform4f(u.uPlano, ...escena.planos[plano]);
        }
        const suyo = p.trozo || ENTERA;
        if (suyo !== trozo) {
          trozo = suyo;
          gl.uniform4f(u.uTrozo, trozo.x, trozo.y, trozo.w, trozo.h);
        }
        const elSuyo = p.giro || DERECHA;
        if (elSuyo !== giro) {
          giro = elSuyo;
          gl.uniform4f(u.uGiro, ...giro);
        }
        gl.uniform4f(u.uCaja, p.x, p.y, p.w, p.h);
        gl.uniform2f(u.uLuzAlfa, p.luz, p.alfa);
        gl.bindTexture(gl.TEXTURE_2D, de.t);
        // Una luz sobre lo ya pintado (como mix-blend-mode: multiply): de la pieza solo cuenta la caja
        if (p.tinte) {
          gl.blendColor(...p.tinte, 1);
          gl.blendFunc(gl.ZERO, gl.CONSTANT_COLOR);
        }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (p.tinte) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        if (p.relieve && relieve) {
          relieve.pintar(escena, vista, p, texturas.get(PIEL_ASA)?.t);
          ponerRectangulos();
        }
      }
    },
    destruir() {
      lienzo.removeEventListener('webglcontextlost', alPerderlo);
      lienzo.removeEventListener('webglcontextrestored', alVolver);
      for (const { t } of texturas.values()) gl.deleteTexture(t);
      texturas.clear();
    }
  };
}
