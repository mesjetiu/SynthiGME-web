// Prueba de techo de un motor: cada pieza del mueble es un rectángulo con su
// textura en un lienzo WebGL. Escrito a mano, sin librería: son diez
// rectángulos, y así se mide lo que da la tarjeta gráfica y nada más (lo que
// añadiría un motor como PixiJS por encima, con diez piezas, no se nota).
//
// - La perspectiva del pupitre es la de la aplicación (perspective(P)
//   rotateX(a) con su origen), hecha en el sombreador de vértices: la tarjeta
//   reparte la textura con la perspectiva correcta.
// - Cada textura lleva su pirámide de reducciones (mipmaps): alejada no baila.
// - Mover y ampliar es cambiar un uniforme y volver a pintar los diez
//   rectángulos. Solo se pinta cuando algo cambia.
//
// ?aa=0: sin suavizado de bordes (MSAA).   ?aniso=0: sin filtro anisótropo.
import { montar } from './comun.js';

const VERTICES = `
attribute vec2 aPos;
attribute vec2 aUV;
uniform vec2 uOrigen;   // el origen de la perspectiva (px del mueble)
uniform float uCos;     // cos(a); 1 para lo que va de frente
uniform float uSenP;    // sen(a) / P; 0 para lo que va de frente
uniform vec3 uVista;    // x, y (px CSS) y escala
uniform vec2 uTam;      // la ventana, en px CSS
varying vec2 vUV;
void main() {
  vec2 r = aPos - uOrigen;
  float w = 1.0 - r.y * uSenP;
  vec2 m = vec2(r.x, r.y * uCos) + uOrigen * w;
  vec2 p = (uVista.xy * w + uVista.z * m) * 2.0 / uTam - vec2(w);
  gl_Position = vec4(p.x, -p.y, 0.0, w);
  vUV = aUV;
}`;

const FRAGMENTOS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;
varying vec2 vUV;
void main() {
  gl_FragColor = texture2D(uTex, vUV);
}`;

function compilar(gl, tipo, fuente) {
  const s = gl.createShader(tipo);
  gl.shaderSource(s, fuente);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'sombreador');
  return s;
}

const potenciaDeDos = (n) => (n & (n - 1)) === 0;

montar({
  nombre: 'WebGL',
  async crearPintor({ escena, parametros }) {
    const lienzo = document.getElementById('lienzo');
    const aa = parametros.get('aa') !== '0';
    const opciones = {
      alpha: false, antialias: aa, depth: false, stencil: false,
      premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance'
    };
    let version = 2;
    let gl = lienzo.getContext('webgl2', opciones);
    if (!gl) {
      version = 1;
      gl = lienzo.getContext('webgl', opciones);
    }
    if (!gl) throw new Error('Este navegador no da un lienzo WebGL');

    const programa = gl.createProgram();
    gl.attachShader(programa, compilar(gl, gl.VERTEX_SHADER, VERTICES));
    gl.attachShader(programa, compilar(gl, gl.FRAGMENT_SHADER, FRAGMENTOS));
    gl.bindAttribLocation(programa, 0, 'aPos');
    gl.bindAttribLocation(programa, 1, 'aUV');
    gl.linkProgram(programa);
    if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(programa) || 'programa');
    gl.useProgram(programa);
    const u = {};
    for (const n of ['uOrigen', 'uCos', 'uSenP', 'uVista', 'uTam', 'uTex']) u[n] = gl.getUniformLocation(programa, n);

    // Un rectángulo por pieza (dos triángulos en tira): x, y del mueble y u, v
    const datos = new Float32Array(escena.piezas.length * 16);
    escena.piezas.forEach((p, i) => {
      datos.set([
        p.x, p.y, 0, 0,
        p.x + p.w, p.y, 1, 0,
        p.x, p.y + p.h, 0, 1,
        p.x + p.w, p.y + p.h, 1, 1
      ], i * 16);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, datos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   // color ya multiplicado por su alfa
    gl.clearColor(0, 0, 0, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.uTex, 0);

    const extAniso = parametros.get('aniso') === '0' ? null : gl.getExtension('EXT_texture_filter_anisotropic');
    const aniso = extAniso ? Math.min(4, gl.getParameter(extAniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 0;
    const maxTextura = gl.getParameter(gl.MAX_TEXTURE_SIZE);

    const a = (escena.pupitre.grados * Math.PI) / 180;
    const planos = {
      frente: { cos: 1, senP: 0 },
      pupitre: { cos: Math.cos(a), senP: Math.sin(a) / escena.pupitre.perspectiva }
    };
    const texturas = new Map();   // id de pieza → textura que enseña
    let vista = { w: 1, h: 1 };
    let perdido = false;
    lienzo.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault();
      perdido = true;
    });

    let depurador = null;
    try { depurador = gl.getExtension('WEBGL_debug_renderer_info'); } catch { /* no lo dice */ }
    const tarjeta = depurador ? String(gl.getParameter(depurador.UNMASKED_RENDERER_WEBGL)) : '';
    const corta = tarjeta.replace(/^ANGLE \(([^)]*)\).*$/, '$1').slice(0, 48);

    return {
      get info() {
        const muestras = aa ? gl.getParameter(gl.SAMPLES) : 0;
        return `WebGL${version}${perdido ? ' (contexto perdido)' : ''} · MSAA ${muestras} · aniso ${aniso} · ${lienzo.width}×${lienzo.height}`
          + (corta ? `\n${corta}` : '');
      },
      redimensionar(v, dpr) {
        vista = v;
        lienzo.width = Math.max(1, Math.round(v.w * dpr));
        lienzo.height = Math.max(1, Math.round(v.h * dpr));
        gl.viewport(0, 0, lienzo.width, lienzo.height);
      },
      pintar(est) {
        if (perdido) return;
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(u.uOrigen, escena.pupitre.ox, escena.pupitre.oy);
        gl.uniform3f(u.uVista, est.x, est.y, est.s);
        gl.uniform2f(u.uTam, vista.w, vista.h);
        let plano = null;
        escena.piezas.forEach((p, i) => {
          const t = texturas.get(p.id);
          if (!t) return;
          if (p.plano !== plano) {
            plano = p.plano;
            gl.uniform1f(u.uCos, planos[plano].cos);
            gl.uniform1f(u.uSenP, planos[plano].senP);
          }
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.drawArrays(gl.TRIANGLE_STRIP, i * 4, 4);
        });
      },
      /** Baja y descodifica la imagen fuera del hilo de la página; subirla a la tarjeta es el «aplicar». */
      async cargar(pieza, nivel) {
        const n = pieza.niveles[nivel];
        if (n.px > maxTextura) throw new Error(`${n.f} pasa del tamaño máximo de textura (${maxTextura})`);
        const respuesta = await fetch(n.f);
        if (!respuesta.ok) throw new Error(`${n.f}: ${respuesta.status}`);
        const mapa = await createImageBitmap(await respuesta.blob(), { premultiplyAlpha: 'premultiply' });
        return {
          aplicar() {
            if (perdido) return;
            const t = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, t);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mapa);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            if (version === 2 || (potenciaDeDos(mapa.width) && potenciaDeDos(mapa.height))) {
              gl.generateMipmap(gl.TEXTURE_2D);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            } else {
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            }
            if (aniso) gl.texParameterf(gl.TEXTURE_2D, extAniso.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
            mapa.close();
            const vieja = texturas.get(pieza.id);
            texturas.set(pieza.id, t);
            if (vieja) gl.deleteTexture(vieja);
          }
        };
      }
    };
  }
}).catch((e) => {
  document.getElementById('contador').textContent = `No se pudo montar: ${e.message}`;
});
