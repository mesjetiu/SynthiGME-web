/**
 * Los mandos del panel 7 en relieve, en el lienzo WebGL del mueble (ui/pintorMueble.js): un solo
 * dibujo más, encima del rectángulo del panel y con su misma textura. La forma la pone
 * utils/relievePanel7.js; aquí solo se sube y se pinta.
 *
 * La altura va multiplicada por lo que queda de perspectiva. Según se aplana, las paredes se van
 * tiñendo de lo que hay dibujado en su sitio y lo que no está en el dibujo se va: a altura 0 es,
 * punto por punto, el panel plano, y llegar ahí no da ningún salto.
 */

import { CAMPOS, POR_VERTICE, crearTriangulos } from '../utils/relievePanel7.js';
import { crearPrograma } from '../utils/programaWebGL.js';

/** El lado del panel, en los px de sus mandos. */
const LADO = 760;
/** Por debajo de cuánta perspectiva empieza a irse cada cosa. */
export const APARECE = 0.35;
export const SE_TINE = 0.2;

// La misma cuenta que la de los rectángulos, con la altura (escenaMueble.enVentana)
const VERTICES = `
attribute vec3 aSitio;  // x, y y altura, en px del panel
attribute vec2 aUV;
attribute vec3 aColor;
attribute vec3 aComo;   // cuánto color (lo demás, textura), si aparece al inclinarse, y la sombra
uniform vec3 uHueco;    // dónde está el panel en el mueble, y su escala
uniform vec2 uOrigen;
uniform vec4 uPlano;
uniform vec2 uAlzado;   // lo que sube y lo que se acerca cada px de altura
uniform vec3 uVista;
uniform vec2 uTam;
varying vec2 vUV;
varying vec3 vColor;
varying vec3 vComo;
void main() {
  vec2 r = uHueco.xy + aSitio.xy * uHueco.z - uOrigen;
  float w = uPlano.z - r.y * uPlano.w - aSitio.z * uAlzado.y;
  vec2 m = vec2(r.x, uPlano.x + r.y * uPlano.y - aSitio.z * uAlzado.x) + uOrigen * w;
  vec2 p = (uVista.xy * w + uVista.z * m) * 2.0 / uTam - vec2(w);
  gl_Position = vec4(p.x, -p.y, 0.0, w);
  vUV = aUV;
  vColor = aColor;
  vComo = aComo;
}`;

const FRAGMENTOS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;
uniform sampler2D uPiel;  // el asa de los faders, que no está en la foto
uniform vec2 uQueda;    // del color de las paredes, y de lo que no está en el dibujo
uniform float uLuz;
varying vec2 vUV;
varying vec3 vColor;
varying vec3 vComo;
void main() {
  // La textura, solo si se ve algo de ella: cuánto, es lo mismo en todo el triángulo
  float tinta = vComo.x * max(uQueda.x, vComo.y);
  vec3 c = vColor;
  float tapa = 1.0;
  if (vUV.x > 1.5) {
    vec4 piel = texture2D(uPiel, vUV - 2.0);
    c = piel.rgb;
    tapa = piel.a;
  } else if (tinta < 0.999) c = mix(texture2D(uTex, vUV).rgb, vColor, tinta);
  float alfa = mix(1.0, uQueda.y, vComo.y);
  if (vComo.z > 0.0) {
    float d = max(0.0, 1.0 - dot(vUV, vUV));
    alfa *= vComo.z * d * d;
  }
  gl_FragColor = vec4(c * uLuz, tapa) * alfa;
}`;

const UNIFORMES = ['uHueco', 'uOrigen', 'uPlano', 'uAlzado', 'uVista', 'uTam', 'uTex', 'uPiel', 'uQueda', 'uLuz'];
const suave = (hasta, v) => { const t = Math.min(1, Math.max(0, v / hasta)); return t * t * (3 - 2 * t); };

/** @param {WebGLRenderingContext} gl cambia el programa y el búfer puestos: quien llama repone los suyos */
export function crearPintorRelieve(gl) {
  const { programa, uniformes: u } = crearPrograma(gl, {
    vertices: VERTICES, fragmentos: FRAGMENTOS, atributos: ['aSitio', 'aUV', 'aColor', 'aComo'], uniformes: UNIFORMES
  });
  gl.useProgram(programa);
  gl.uniform1i(u.uTex, 0);
  gl.uniform1i(u.uPiel, 1);
  const datos = gl.createBuffer();
  const triangulos = crearTriangulos();
  let cuantos = 0;
  let puestos = '';
  return {
    /** Con cada textura nueva del panel: así la forma y la imagen son del mismo momento. */
    poner(valores) {
      // Girar una perilla cambia la imagen, no la forma
      const firma = JSON.stringify(valores);
      if (cuantos && firma === puestos) return;
      puestos = firma;
      const v = triangulos(valores);
      cuantos = v.length / POR_VERTICE;
      gl.bindBuffer(gl.ARRAY_BUFFER, datos);
      gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW);
    },
    /** Los faders y las perillas, a donde están ahora: solo se sube lo suyo. */
    mover(vivos) {
      const cambiados = cuantos ? triangulos.mover(vivos) : [];
      if (!cambiados.length) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, datos);
      for (const [a, b] of cambiados) gl.bufferSubData(gl.ARRAY_BUFFER, a * 4, triangulos.todo().subarray(a, b));
    },
    /**
     * @param {Object} escena
     * @param {Object} vista
     * @param {{x:number, y:number, w:number, plano:string, relieve:number}} pieza el panel, con su textura ya puesta
     * @param {WebGLTexture} [piel] la del asa de los faders
     */
    pintar(escena, vista, pieza, piel) {
      if (!cuantos) return;
      if (piel) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, piel);
        gl.activeTexture(gl.TEXTURE0);
      }
      const k = pieza.w / LADO;
      gl.useProgram(programa);
      gl.bindBuffer(gl.ARRAY_BUFFER, datos);
      let d = 0;
      CAMPOS.forEach((n, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, POR_VERTICE * 4, d * 4);
        d += n;
      });
      gl.uniform3f(u.uHueco, pieza.x, pieza.y, k);
      gl.uniform2f(u.uOrigen, escena.origen.x, escena.origen.y);
      gl.uniform4f(u.uPlano, ...escena.planos[pieza.plano]);
      gl.uniform2f(u.uAlzado, escena.alzado[0] * k * pieza.relieve, escena.alzado[1] * k * pieza.relieve);
      gl.uniform3f(u.uVista, vista.x, vista.y, vista.s);
      gl.uniform2f(u.uTam, vista.w, vista.h);
      gl.uniform2f(u.uQueda, suave(SE_TINE, pieza.relieve), suave(APARECE, pieza.relieve));
      gl.uniform1f(u.uLuz, pieza.luz ?? 1);
      gl.drawArrays(gl.TRIANGLES, 0, cuantos);
      for (let i = 1; i < CAMPOS.length; i++) gl.disableVertexAttribArray(i);
    }
  };
}
