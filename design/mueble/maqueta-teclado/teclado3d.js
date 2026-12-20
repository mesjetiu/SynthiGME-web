/**
 * Maqueta: el teclado doble en la escena del mueble, en volumen. Un solo dibujo WebGL (como los mandos del panel 7,
 * ui/pintorRelieve.js): cada vértice tiene dos sitios, el de la perspectiva y el de cuando está todo plano, y entre
 * uno y otro va en línea recta. Lo que se ve desde arriba lleva la textura de teclado.svg.
 *
 * Medidas en mm, de design/mueble/medir_teclado.py. x: desde el centro del mueble; alto: desde el suelo; z: hacia quien
 * toca, desde el canto de delante de las teclas de abajo.
 */

export const MM = 3394 / 2007;            // px de la web por mm: las 79 in del mueble
const ANCHO = 980, DENTRO = 473, FUERA = 490, TECLAS = 423, ALTO_DIBUJO = 481;
const TECLAS_Y = 665;                     // el canto de las teclas de abajo, sobre el suelo
const PIE_MM = 1289 / MM;                 // del suelo al reposabrazos

export const AJUSTES = {
  z: 850,          // mm de la cara de los paneles al canto de las teclas (en las fotos, ~720; aquí, para que el reposabrazos no tape las de arriba)
  inclina: 8,      // grados de más en lo horizontal, para que se lea, como el pupitre (11° de verdad, 23° en la web)
  hueco: 16        // mm entre el reposabrazos y la tapa, con todo plano
};

/** Triángulos, de lejos a cerca. Cada vértice: x, alto, z | alto y z en plano | u, v | color | cuánto color, mancha | luz */
export const CAMPOS = [3, 2, 2, 3, 2, 1];
const POR = CAMPOS.reduce((a, b) => a + b);

export function malla({ pulsadas = new Set(), ojo = 0, zPie = 265, aj = AJUSTES } = {}) {
  const v = [];
  const tan = Math.tan(aj.inclina * Math.PI / 180);
  const arribaPlano = PIE_MM - aj.hueco;
  const p = (x, y, z, fy, o = {}) => ({ x, h: TECLAS_Y + y - z * tan, z, hf: arribaPlano - fy, u: (x + ANCHO / 2) / ANCHO, v: fy / ALTO_DIBUJO, luz: 1, ...o });
  const cara = (a, b, c, d, { color = [0, 0, 0], tinta = 0, mancha = 0 } = {}) => {
    for (const q of [a, b, c, a, c, d]) v.push(q.x, q.h, q.z, q.hf, q.zf || 0, q.u, q.v, ...color, tinta, mancha, q.luz);
  };
  /** Una franja a todo lo ancho: de (y0, z0) a (y1, z1), en el dibujo de f0 a f1; luz arriba y abajo. */
  const franja = (x0, x1, y0, z0, y1, z1, f0, f1, l0 = 1, l1 = 1) =>
    cara(p(x0, y0, z0, f0, { luz: l0 }), p(x1, y0, z0, f0, { luz: l0 }), p(x1, y1, z1, f1, { luz: l1 }), p(x0, y1, z1, f1, { luz: l1 }));

  // ── Sombras: en el suelo y en la puerta (manchas de bordes blandos), solo en perspectiva ──
  const mancha = (x0, x1, a, b, fuerza) => {
    const e = (x, q, u, w) => ({ x, ...q, u, v: w, luz: 1 });
    cara(e(x0, a, -1, -1), e(x1, a, 1, -1), e(x1, b, 1, 1), e(x0, b, -1, 1), { tinta: 1, mancha: fuerza });
  };
  const suelo = (z) => ({ h: 0, z, hf: 0 });
  mancha(-760, 760, suelo(-640), suelo(330), .5);
  const pared = (h) => ({ h, z: zPie - aj.z, hf: h, zf: 0 });
  mancha(-690, 690, pared(860), pared(300), .62);

  // ── Las patas: tubo negro de 28 mm, en A, con un travesaño cerca del suelo ──
  const negro = [.105, .108, .118], lado = [.055, .056, .062], canto = [.17, .175, .19];
  const bajo = TECLAS_Y - 62;
  const tubo = (s, z0, z1, gx = 28, gz = 28) => {
    const xf = s * 474, xd = s * (474 - gx);
    const q = (x, h, z) => ({ x, h, z, hf: h * (arribaPlano - ALTO_DIBUJO) / bajo, u: 0, v: 0, luz: h ? .75 : 1 });
    // la cara que mira al centro (o a donde esté quien mira) y la de delante
    const xl = Math.abs(ojo) > 474 && Math.sign(ojo) === s ? xf : xd;
    cara(q(xl, bajo, z0 - gz), q(xl, bajo, z0), q(xl, 0, z1), q(xl, 0, z1 - gz), { color: lado, tinta: 1 });
    cara(q(xf, bajo, z0), q(xd, bajo, z0), q(xd, 0, z1), q(xf, 0, z1), { color: negro, tinta: 1 });
    cara(q(xd, bajo, z0), q(xd - s * -2.5, bajo, z0), q(xd - s * -2.5, 0, z1), q(xd, 0, z1), { color: canto, tinta: 1 });
  };
  for (const s of [-1, 1]) {
    tubo(s, -252, -332);
    const x = s * 446, q = (h, z) => ({ x, h, z, hf: h, u: 0, v: 0, luz: 1 });
    cara(q(112, -320), q(112, 12), q(84, 14), q(84, -322), { color: lado, tinta: 1 });
    const t = (xx, z) => ({ x: xx, h: 112, z, hf: 112, u: 0, v: 0, luz: 1 });
    cara(t(s * 474, -320), t(s * 446, -320), t(s * 446, 12), t(s * 474, 12), { color: canto, tinta: 1 });
    tubo(s, -18, 40);
  }

  // ── Los costados: el perfil [y, z, altura en el dibujo, altura del alma en esa z] ──
  const PERFIL = [[77, -307, 0], [77, -95, 250], [12, 8, 394], [-62, 8, ALTO_DIBUJO]];
  const madera = [.33, .165, .10], maderaS = [.17, .085, .055];
  const alma = (x, color, l0, l1) => {
    const b = p(x, -62, -307, 0, { luz: l0 });
    const q = PERFIL.map(([y, z, f]) => p(x, y, z, f, { luz: z > -90 ? l1 : l0 + (l1 - l0) * (z + 307) / 212 }));
    cara(b, q[0], q[1], q[2], { color, tinta: 1 });
    cara(b, q[2], q[3], b, { color, tinta: 1 });
  };
  const cantos = (s) => {
    for (let i = 0; i < 3; i++) {
      const [a, b] = [PERFIL[i], PERFIL[i + 1]];
      franja(Math.min(s * DENTRO, s * FUERA), Math.max(s * DENTRO, s * FUERA), a[0], a[1], b[0], b[1], a[2], b[2], [.45, 1.45, .95][i], [1, 1.35, .75][i]);
    }
  };
  for (const s of [-1, 1]) if (s * ojo < DENTRO) alma(s * DENTRO, maderaS, .35, 1);

  // ── La caja, por franjas, de atrás adelante ──
  const teclado = (cual, y, z, f0, l0, l1) => {
    franja(-DENTRO, DENTRO, y, z - 150, y, z, f0, f0 + 150, l0, l1);
    // Las negras, en volumen: 11 mm por encima de las blancas
    const pisa = (id) => (pulsadas.has(`${cual}-${id}`) ? 1 : 0);
    const orden = [];
    for (let i = 0; i < 35; i++) {
      const nota = 'CDEFGAB'[i % 7];
      if (!'CDFGA'.includes(nota)) continue;
      const cx = -TECLAS + (i + 1) * 23.5 + { C: -1.9, D: 1.9, F: -2.6, G: 0, A: 2.6 }[nota];
      orden.push({ cx, id: `${nota}s${2 + Math.floor(i / 7)}` });
    }
    // De los lados hacia quien mira: cada una tapa un poco a la de más afuera
    orden.sort((a, b) => Math.abs(b.cx - ojo) - Math.abs(a.cx - ojo));
    for (const { cx, id } of orden) {
      const h = 11 - 8 * pisa(id), zb = z - 150, zt = z - 74.5, zf = z - 69;
      const L = (zz) => l0 + (l1 - l0) * (zz - zb) / 150;
      const q = (x, hh, zz, f) => p(x, y + hh, zz, f0 + f, { luz: L(zz) });
      const s = cx < ojo ? 1 : -1;
      const [xb, xt] = [cx + s * 6.5, cx + s * 4.8];
      cara(q(xt, h, zb, 0), q(xt, h, zt, 75.5), q(xb, 0, zf, 81), q(xb, 0, zb, 0), { color: [.10, .10, .105], tinta: 1 });
      cara(q(cx - 4.8, h, zb, 0), q(cx + 4.8, h, zb, 0), q(cx + 4.8, h, zt, 75.5), q(cx - 4.8, h, zt, 75.5));
      cara(q(cx - 4.8, h, zt, 75.5), q(cx + 4.8, h, zt, 75.5), q(cx + 6.2, 0, zf, 81), q(cx - 6.2, 0, zf, 81), { color: [.27, .27, .275], tinta: .8 });
    }
  };
  franja(-DENTRO, DENTRO, 77, -307, 77, -265, 0, 42, .4, .5);
  franja(-DENTRO, DENTRO, 77, -265, 52, -265, 42, 67, .5, .5);
  teclado('upper', 52, -115, 67, .5, 1);
  franja(-DENTRO, DENTRO, 39, -150, 0, -150, 230, 269, .75, .8);
  franja(-DENTRO, DENTRO, 52, -115, 39, -115, 217, 230, .9, .85);
  teclado('lower', 0, 0, 269, .72, 1.04);
  franja(-DENTRO, DENTRO, 0, 0, -12, 0, 419, 431, .95, .9);
  franja(-DENTRO, DENTRO, -12, 0, -12, 6, 431, 431.5, .35, .5);
  franja(-DENTRO, DENTRO, -12, 6, -62, 6, 431, ALTO_DIBUJO, 1, .9);
  for (const s of [-1, 1]) {
    if (s * ojo > FUERA) alma(s * FUERA, madera, .6, 1.1);
    cantos(s);
  }
  return new Float32Array(v);
}

const VERTICES = `#version 300 es
in vec3 aSitio; in vec2 aPlano; in vec2 aUV; in vec3 aColor; in vec2 aComo; in float aLuz;
uniform vec4 uOjos;    // dónde está quien mira (x, y del mueble), el centro del mueble y el suelo bajo los ojos
uniform vec4 uForma;   // aplanado, perspectiva, px por mm, z del canto de las teclas
uniform vec4 uCaja;    // el trozo del mueble que cubre el lienzo
out vec2 vUV; out vec3 vColor; out vec2 vComo; out float vLuz; out float vPlano;
void main() {
  float t = uForma.x;
  float alto = mix(aSitio.y, aPlano.x, t) * uForma.z;
  float z = mix(uForma.w + aSitio.z * uForma.z, aPlano.y * uForma.z, t);
  float w = 1.0 - z / uForma.y;
  vec2 m = vec2(uOjos.z + aSitio.x * uForma.z - uOjos.x, uOjos.w - alto) + (uOjos.xy - uCaja.xy) * w;
  gl_Position = vec4(m.x / uCaja.z * 2.0 - w, w - m.y / uCaja.w * 2.0, 0.0, w);
  vUV = aUV; vColor = aColor; vComo = aComo; vLuz = mix(aLuz, 1.0, t); vPlano = t;
}`;
const FRAGMENTOS = `#version 300 es
precision highp float;
uniform sampler2D uTex;
in vec2 vUV; in vec3 vColor; in vec2 vComo; in float vLuz; in float vPlano;
out vec4 color;
void main() {
  if (vComo.y > 0.0) {
    vec2 d = smoothstep(vec2(1.0), vec2(0.35, 0.0), abs(vUV));
    color = vec4(0.0, 0.0, 0.0, vComo.y * d.x * d.y * (1.0 - vPlano * 0.7));
    return;
  }
  vec3 c = vColor;
  if (vComo.x < 0.999) c = mix(texture(uTex, vUV).rgb, vColor, vComo.x * (1.0 - vPlano));
  color = vec4(c * vLuz, 1.0);
}`;

/**
 * El lienzo del teclado, en coordenadas del mueble: se mete en #viewportInner entre el pie y el reposabrazos.
 * @param {HTMLImageElement|ImageBitmap} imagen teclado.svg, ya en píxeles
 */
export function crearTeclado(imagen) {
  const lienzo = document.createElement('canvas');
  const gl = lienzo.getContext('webgl2', { antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
  const prog = gl.createProgram();
  for (const [tipo, fuente] of [[gl.VERTEX_SHADER, VERTICES], [gl.FRAGMENT_SHADER, FRAGMENTOS]]) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, fuente);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  const NOMBRES = ['aSitio', 'aPlano', 'aUV', 'aColor', 'aComo', 'aLuz'];
  NOMBRES.forEach((n, i) => gl.bindAttribLocation(prog, i, n));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const u = (n) => gl.getUniformLocation(prog, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  let d = 0;
  CAMPOS.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, POR * 4, d * 4); d += n; });
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagen);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  /**
   * @param {Object} g el mueble de ahora (calcularMueble)
   * @param {number} resolucion px de pantalla por px del mueble
   */
  lienzo.pintar = (g, resolucion, { aj = AJUSTES, pulsadas } = {}) => {
    const a67 = Math.cos(67 * Math.PI / 180);
    const t = Math.min(1, Math.max(0, (Math.cos(g.inclinacion * Math.PI / 180) - a67) / (1 - a67)));
    const cx = g.margenX + g.ancho / 2;
    const caja = { x: cx - 1500, y: g.yPupitre, ancho: 3000, alto: g.suelo * 1.6 };
    lienzo.width = Math.min(8192, Math.round(caja.ancho * resolucion));
    lienzo.height = Math.round(lienzo.width * caja.alto / caja.ancho);
    Object.assign(lienzo.style, { position: 'absolute', left: `${caja.x}px`, top: `${caja.y}px`, width: `${caja.ancho}px`, height: `${caja.alto}px`, pointerEvents: 'none' });
    gl.viewport(0, 0, lienzo.width, lienzo.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const datos = malla({ ojo: (g.origen.x - cx) / MM, zPie: g.zPie / MM, aj, pulsadas });
    gl.bufferData(gl.ARRAY_BUFFER, datos, gl.DYNAMIC_DRAW);
    gl.uniform4f(u('uOjos'), g.origen.x, g.origen.y, cx, g.suelo);
    gl.uniform4f(u('uForma'), t, g.perspectiva, MM, aj.z * MM);
    gl.uniform4f(u('uCaja'), caja.x, caja.y, caja.ancho, caja.alto);
    gl.drawArrays(gl.TRIANGLES, 0, datos.length / POR);
    return { t, triangulos: datos.length / POR / 3 };
  };
  return lienzo;
}
