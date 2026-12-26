/**
 * El teclado doble y sus patas en un lienzo WebGL: un solo dibujo, con la textura de su SVG en lo que
 * se ve desde arriba. La forma la pone utils/volumenTeclado.js; aquí solo se sube y se pinta. Lo usan
 * el lienzo del mueble entero (ui/pintorMueble.js) y, sin él, el suyo propio (ui/tecladoEnMueble.js).
 * Sin WebGL, lo mismo en un lienzo 2D: ui/pintorTeclado2D.js.
 */

import { CAMPOS, POR_VERTICE, mallaTeclado } from '../utils/volumenTeclado.js';
import { crearPrograma } from '../utils/programaWebGL.js';

// La misma cuenta que muebleGeometry.cajaDelTeclado
const VERTICES = `
attribute vec3 aSitio;  // x desde el centro, alto sobre el suelo y z desde las teclas (mm)
attribute vec2 aPlano;  // alto y z con todo plano
attribute vec2 aUV;
attribute vec3 aColor;
attribute vec2 aComo;   // cuánto color (lo demás, textura), y si es una sombra, cuánta
attribute vec2 aLuz;    // en perspectiva y en plano
uniform vec2 uOrigen;
uniform vec4 uSitio;    // el centro del mueble, el suelo bajo los ojos y la z de las teclas (px), y px por mm
uniform vec2 uForma;    // cuánto está plano, y la perspectiva
uniform vec3 uVista;
uniform vec2 uTam;
varying vec2 vUV;
varying vec3 vColor;
varying vec2 vComo;
varying float vLuz;
void main() {
  float alto = mix(aSitio.y, aPlano.x, uForma.x) * uSitio.w;
  float z = mix(uSitio.z + aSitio.z * uSitio.w, aPlano.y * uSitio.w, uForma.x);
  float w = 1.0 - z / uForma.y;
  vec2 m = vec2(uSitio.x + aSitio.x * uSitio.w - uOrigen.x, uSitio.y - alto) + uOrigen * w;
  vec2 p = (uVista.xy * w + uVista.z * m) * 2.0 / uTam - vec2(w);
  gl_Position = vec4(p.x, -p.y, 0.0, w);
  vUV = aUV;
  vColor = aColor;
  vComo = aComo;
  vLuz = mix(aLuz.x, aLuz.y, uForma.x);
}`;

const FRAGMENTOS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;
uniform float uLuzSala; // la que le llega
uniform float uQueda;   // lo que queda de perspectiva
varying vec2 vUV;
varying vec3 vColor;
varying vec2 vComo;
varying float vLuz;
void main() {
  if (vComo.y > 0.0) {
    vec2 d = vec2(1.0) - smoothstep(vec2(0.35, 0.0), vec2(1.0), abs(vUV));
    gl_FragColor = vec4(0.0, 0.0, 0.0, vComo.y * d.x * d.y * uQueda);
    return;
  }
  // Lo que no sale en el dibujo (los lados de las teclas) se va tiñendo de lo que hay en su sitio
  vec3 c = vColor;
  if (vComo.x < 0.999) c = mix(texture2D(uTex, vUV).rgb, vColor, vComo.x * uQueda);
  gl_FragColor = vec4(c * vLuz * uLuzSala, 1.0);
}`;

const UNIFORMES = ['uOrigen', 'uSitio', 'uForma', 'uVista', 'uTam', 'uTex', 'uQueda', 'uLuzSala'];
/** De cuánto en cuánto (mm) se rehace la malla al moverse quien mira, o la puerta al aplanar: no se nota. */
const PASO_OJO = 12;
const PASO_PIE = 20;
const aPasos = (v, paso) => Math.round(v / paso) * paso;
export const enPasos = (malla) => ({ ...malla, ojo: aPasos(malla.ojo, PASO_OJO), zPie: aPasos(malla.zPie, PASO_PIE) });

/** @param {WebGLRenderingContext} gl cambia el programa y el búfer puestos: quien llama repone los suyos */
export function crearPintorTeclado(gl) {
  const { programa, uniformes: u } = crearPrograma(gl, {
    vertices: VERTICES, fragmentos: FRAGMENTOS, atributos: ['aSitio', 'aPlano', 'aUV', 'aColor', 'aComo', 'aLuz'], uniformes: UNIFORMES
  });
  gl.useProgram(programa);
  gl.uniform1i(u.uTex, 0);
  const datos = gl.createBuffer();
  let cuantos = 0;
  let puesta = '';
  return {
    /**
     * @param {{origen:{x:number, y:number}}} escena
     * @param {{s:number, x:number, y:number, w:number, h:number}} vista
     * @param {ReturnType<import('../utils/escenaMueble.js').volumenDelTeclado>} volumen con la textura del teclado ya puesta
     */
    pintar(escena, vista, volumen, luz = 1) {
      gl.useProgram(programa);
      gl.bindBuffer(gl.ARRAY_BUFFER, datos);
      const malla = enPasos(volumen.malla);
      const firma = JSON.stringify(malla);
      if (firma !== puesta) {
        puesta = firma;
        const v = mallaTeclado(malla);
        cuantos = v.length / POR_VERTICE;
        gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW);
      }
      let d = 0;
      CAMPOS.forEach((n, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, POR_VERTICE * 4, d * 4);
        d += n;
      });
      gl.uniform2f(u.uOrigen, escena.origen.x, escena.origen.y);
      gl.uniform4f(u.uSitio, volumen.centro, volumen.suelo, volumen.z, volumen.mm);
      gl.uniform2f(u.uForma, volumen.plano, volumen.perspectiva);
      gl.uniform3f(u.uVista, vista.x, vista.y, vista.s);
      gl.uniform2f(u.uTam, vista.w, vista.h);
      gl.uniform1f(u.uQueda, 1 - volumen.plano);
      gl.uniform1f(u.uLuzSala, luz);
      gl.drawArrays(gl.TRIANGLES, 0, cuantos);
      for (let i = 1; i < CAMPOS.length; i++) gl.disableVertexAttribArray(i);
    }
  };
}
