/**
 * Maqueta: los mandos del panel 7 en relieve, dentro del lienzo WebGL del mueble. NO es parte de la
 * aplicación: capturar.mjs sirve la web de src/ y engancha esto al pintor (ui/pintorMueble.js) al vuelo.
 * Estudio: module_research/mueble/estudio.md, «El panel 7 en relieve».
 *
 * La idea: cada mando es una pieza hueca (discos y cajas apilados, mandos_panel7.json) puesta sobre su
 * dibujo. Lo que se ve desde arriba lleva la textura del propio panel, en su mismo sitio; las paredes,
 * un color. Así el mando enseña siempre lo que enseña el panel (la escala girada, el color), y con
 * altura 0 la imagen es la del panel plano: al aplanar, la altura baja a 0 y no hay salto.
 */

const LADO = 760;
const CAMPOS = 11;                     // x, y, h · u, v · r, g, b · cuánto color · aparece · sombra
const LUZ = (115 * Math.PI) / 180;     // de dónde viene: de delante y un poco de la izquierda
const CHAPA = [148, 130];              // un sitio liso del panel, para tapar lo que hay dibujado

/** Los triángulos de todos los mandos, ya ordenados de lejos a cerca. Puro. */
export function triangulos(mandos, valores) {
  const v = [];
  const punto = (p, uv, color, mezcla, aparece = 0, sombra = 0) =>
    v.push(p[0], p[1], p[2], uv[0], uv[1], color[0] / 255, color[1] / 255, color[2] / 255, mezcla, aparece, sombra);
  const cara = (a, b, c, d, o) => {    // a-b por abajo, d-c por arriba
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const p = [a, b, c, d][i];
      punto(p, o.uv ? o.uv(p) : p, o.colores ? o.colores[i] : o.color || [0, 0, 0], o.mezcla ?? 1, o.aparece, o.sombra);
    }
  };
  const gris = (g) => [g, g, g * 1.04];
  const claridad = (fi) => Math.max(0, Math.cos(fi - LUZ));

  /** Una mancha blanda en la chapa: en (u, v), de −1 a 1 desde su centro. */
  const sombra = (x, y, rx, ry, alfa) => {
    const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ p: [x + a * rx, y + b * ry, 0], uv: [a, b] }));
    for (const i of [0, 1, 2, 0, 2, 3]) punto(e[i].p, e[i].uv, [0, 0, 0], 1, 1, alfa);
  };
  /** Un tronco de cono entre dos discos: de atrás adelante, que así lo de delante tapa. */
  const tronco = (d0, d1, n, o) => {
    const trozos = [];
    for (let i = 0; i < n; i++) {
      const [f0, f1] = [(i / n) * 2 * Math.PI, ((i + 1) / n) * 2 * Math.PI];
      const en = (d, f) => [d.x + d.r * Math.cos(f), d.y + d.r * Math.sin(f), d.h];
      trozos.push({ y: Math.sin((f0 + f1) / 2), f: [en(d0, f0), en(d0, f1), en(d1, f1), en(d1, f0)], medio: (f0 + f1) / 2, i });
    }
    trozos.sort((a, b) => a.y - b.y);
    for (const t of trozos) cara(...t.f, o(t.medio, t.i));
  };
  const tapa = (d, n, o) => {
    for (let i = 0; i < n; i++) {
      const [f0, f1] = [(i / n) * 2 * Math.PI, ((i + 1) / n) * 2 * Math.PI];
      for (const f of [null, f0, f1]) {
        const p = f === null ? [d.x, d.y, d.h] : [d.x + d.r * Math.cos(f), d.y + d.r * Math.sin(f), d.h];
        punto(p, o.uv ? o.uv(p) : p, o.color || [0, 0, 0], o.color ? 1 : 0, o.aparece);
      }
    }
  };
  const bloque = (x, y, c0, h0, c1, h1, o) => {
    const en = ([x0, y0, x1, y1], h) => [[x + x0, y + y0, h], [x + x1, y + y0, h], [x + x1, y + y1, h], [x + x0, y + y1, h]];
    const [a, b] = [en(c0, h0), en(c1, h1)];
    // Atrás, los lados y delante
    for (const [i, j, que] of [[0, 1, 'atras'], [3, 0, 'izquierda'], [1, 2, 'derecha'], [2, 3, 'delante']]) cara(a[i], a[j], b[j], b[i], o(que));
    return b;
  };

  const { perfiles, sitios } = mandos;
  const piezas = {
    perilla(x, y, { giro = 0 } = {}) {
      const [b, t] = perfiles.perilla;
      const pared = (fi) => {
        const g = 24 + 34 * claridad(fi) ** 2 + 9 * Math.cos(14 * (fi - giro));
        return { colores: [gris(g * .55), gris(g * .55), gris(g * 1.1), gris(g * 1.1)] };
      };
      tronco({ x, y, ...b }, { x, y, ...t }, 56, pared);
      tapa({ x, y, ...t }, 32, {});
    },
    reloj(x, y) {
      const p = perfiles.reloj.map(d => ({ x, y, ...d }));
      for (const i of [1, 2]) tronco(p[i - 1], p[i], 48, () => ({ mezcla: 0 }));
      tronco(p[2], p[3], 48, (fi) => {
        const g = 20 + 40 * claridad(fi) ** 3 + 6 * Math.cos(20 * fi);
        return { colores: [gris(g * .5), gris(g * .5), gris(g), gris(g)] };
      });
      tapa(p[3], 32, {});
    },
    tecla(x, y, { pulsada = false } = {}) {
      const p = perfiles.tecla;
      const baja = pulsada ? 5 : 0;
      bloque(x, y, p[0].caja, 0, p[0].caja, p[1].h - baja, () => ({ color: gris(16) }));
      const faldas = { atras: [150, 150], izquierda: [128, 140], derecha: [66, 80], delante: [92, 112] };
      const b = bloque(x, y, p[1].caja, p[1].h - baja, p[2].caja, p[2].h - baja, (que) => {
        const [g0, g1] = faldas[que];
        return { colores: [gris(g0), gris(g0), gris(g1), gris(g1)] };
      });
      cara(...b, { mezcla: 0 });
    },
    asa(x, y0, { y = y0 } = {}) {
      // La planta es la de su dibujo: estrecha por detrás y ancha por delante
      const [b, t] = perfiles.asa;
      const en = (h) => [[x - 7, y + b.caja[1], h], [x + 7, y + b.caja[1], h], [x + 12.3, y + b.caja[3], h], [x - 12.3, y + b.caja[3], h]];
      const [a, c] = [en(0), en(t.h)];
      for (const [i, j, g] of [[0, 1, 40], [3, 0, 92], [1, 2, 18], [2, 3, 34]]) {
        cara(a[i], a[j], c[j], c[i], { colores: [gris(g * .6), gris(g * .6), gris(g), gris(g)] });
      }
      cara(...c, { mezcla: 0 });
    },
    interruptor(x, y, { arriba = false } = {}) {
      const p = perfiles.interruptor;
      tronco({ x, y, ...p[0] }, { x, y, ...p[1] }, 6, (fi) => ({ color: gris(95 + 95 * claridad(fi)), aparece: 1 }));
      tapa({ x, y, ...p[1] }, 6, { color: gris(176), aparece: 1 });
      tapa({ x, y, h: p[1].h, r: 3.6 }, 12, { color: gris(52), aparece: 1 });
      const punta = { x, y: y + (arriba ? -3.4 : 3.4), ...p[2] };
      tronco({ x, y, h: p[1].h, r: 1.1 }, punta, 10, (fi) => ({ color: gris(105 + 120 * claridad(fi) ** 2), aparece: 1 }));
      tapa(punta, 10, { color: gris(225), aparece: 1 });
    },
    joystick(x, y, { dx = 0, dy = 0 } = {}) {
      const p = perfiles.joystick;
      const e = p[2].h / p[1].h;
      const pie = { x, y, h: 0, r: 4 };
      const cuello = { ...p[1], x: x + dx / e, y: y + dy / e };
      const alto = { ...p[2], x: x + dx, y: y + dy };
      const negro = (fi, i) => {
        const g = 22 + 50 * claridad(fi) ** 3 + (i % 2) * 7;
        return { colores: [gris(g * .7), gris(g * .7), gris(g), gris(g)], aparece: 1 };
      };
      tronco(pie, cuello, 24, negro);
      tronco(cuello, alto, 36, negro);
      tapa(alto, 28, { color: gris(66), aparece: 1 });
    }
  };

  const lista = [];
  for (const [tipo, todos] of Object.entries(sitios)) {
    todos.forEach(([x, y], i) => lista.push({ tipo, x, y, v: valores?.[tipo]?.[i] || {} }));
  }
  const yDe = (m) => m.v.y ?? m.y;
  // Primero lo que va en la chapa: las cazoletas, lo que tapa las palancas dibujadas y las sombras
  for (const m of lista) {
    if (m.tipo === 'joystick') {
      const R = perfiles.joystick[0].r;
      const aros = [[62, 74], [60, 20], [52, 15], [38, 24], [22, 12], [0, 6]];
      for (let k = 0; k + 1 < aros.length; k++) {
        const [[r0, g0], [r1, g1]] = [aros[k], aros[k + 1]];
        for (let i = 0; i < 48; i++) {
          const [f0, f1] = [(i / 48) * 2 * Math.PI, ((i + 1) / 48) * 2 * Math.PI];
          // El reflejo de la luz en la pared del fondo de la cazoleta, arriba a la derecha
          const brillo = (r, f, g) => gris(g + (r < 56 && r > 30 ? 95 * Math.max(0, Math.cos(f + .95)) ** 14 : 0));
          const en = (r, f) => [m.x + r * (R / 62) * Math.cos(f), m.y + r * (R / 62) * Math.sin(f), 0];
          cara(en(r0, f0), en(r0, f1), en(r1, f1), en(r1, f0), {
            colores: [brillo(r0, f0, g0), brillo(r0, f1, g0), brillo(r1, f1, g1), brillo(r1, f0, g1)], aparece: 1
          });
        }
      }
    }
    if (m.tipo === 'interruptor') {
      const q = [[-7, -12.5], [7, -12.5], [7, 12.5], [-7, 12.5]].map(([a, b]) => [m.x + a, m.y + b, 0]);
      cara(...q, { mezcla: 0, aparece: 1, uv: () => CHAPA });
    }
  }
  for (const m of lista) {
    const y = yDe(m);
    if (m.tipo === 'perilla') { sombra(m.x + 9, y + 2, 31, 25, .5); sombra(m.x, y, 24, 24, .55); }
    if (m.tipo === 'reloj') { sombra(m.x + 8, y + 2, 40, 34, .5); }
    if (m.tipo === 'asa') { sombra(m.x + 8, y + 15, 23, 21, .55); }
    if (m.tipo === 'interruptor') { sombra(m.x + 3, y + 1, 12, 10, .4); }
  }
  // Las de atrás, antes; en la misma fila, de derecha a izquierda (el panel queda a la derecha de quien mira)
  lista.sort((a, b) => yDe(a) - yDe(b) || b.x - a.x);
  for (const m of lista) piezas[m.tipo](m.x, m.y, m.v);
  return new Float32Array(v);
}

/** Cómo está cada mando ahora, leído del panel vivo. */
export function leerValores(mandos, doc = document) {
  const p = doc.getElementById('panel-output');
  if (!p) return {};
  const deslizadores = [...p.querySelectorAll('.output-channel__slider')];
  const palancas = [...p.querySelectorAll('.panel7-seq-switch .toggle-switch__lever'), ...p.querySelectorAll('.output-channel__switch-wrap .toggle-switch__lever')];
  const asas = [...p.querySelectorAll('.panel7-joystick-pad .joystick-handle')];
  return {
    asa: deslizadores.map(s => ({ y: 697.2 - 113.5 * (s.value - s.min) / (s.max - s.min) })),
    interruptor: palancas.map(l => ({ arriba: !l.classList.contains('is-down') })),
    // El asa dibujada recorre toda la cazoleta; el palo de verdad solo se inclina
    joystick: asas.map(a => ({ dx: (parseFloat(a.style.left || '50') - 50) * .5, dy: (parseFloat(a.style.top || '50') - 50) * .5 })),
    tecla: [...p.querySelectorAll('.panel7-seq-button')].map(b => ({ pulsada: b.matches('.is-pressed, :active') }))
  };
}

const VERTICES = `
attribute vec3 aSitio; attribute vec2 aUV; attribute vec3 aColor; attribute vec3 aComo;
uniform vec3 uHueco; uniform vec2 uOrigen; uniform vec4 uPlano; uniform vec3 uAlto; // sen, cos/P, altura
uniform vec3 uVista; uniform vec2 uTam;
varying vec2 vUV; varying vec3 vColor; varying vec3 vComo;
void main() {
  vec2 r = uHueco.xy + aSitio.xy * uHueco.z - uOrigen;
  float h = aSitio.z * uHueco.z * uAlto.z;
  float w = uPlano.z - r.y * uPlano.w - h * uAlto.y;
  vec2 m = vec2(r.x, uPlano.x + r.y * uPlano.y - h * uAlto.x) + uOrigen * w;
  vec2 p = (uVista.xy * w + uVista.z * m) * 2.0 / uTam - vec2(w);
  gl_Position = vec4(p.x, -p.y, 0.0, w);
  vUV = aUV; vColor = aColor; vComo = aComo;
}`;
const FRAGMENTOS = `
precision highp float;
uniform sampler2D uTex; uniform float uRelieve;
varying vec2 vUV; varying vec3 vColor; varying vec3 vComo; // cuánto color, aparece, sombra
void main() {
  vec3 c = vComo.x < 0.5 ? texture2D(uTex, vUV / ${LADO}.0).rgb : vColor;
  float a = mix(1.0, smoothstep(0.0, 0.35, uRelieve), vComo.y);
  if (vComo.z > 0.0) { float d = max(0.0, 1.0 - dot(vUV, vUV)); a *= vComo.z * d * d; }
  gl_FragColor = vec4(c, 1.0) * a;
}`;

/** Lo engancha capturar.mjs: se pinta justo después del rectángulo del panel 7. */
export function crearRelieve(gl, mandos) {
  const compilar = (tipo, fuente) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, fuente); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const programa = gl.createProgram();
  gl.attachShader(programa, compilar(gl.VERTEX_SHADER, VERTICES));
  gl.attachShader(programa, compilar(gl.FRAGMENT_SHADER, FRAGMENTOS));
  ['aSitio', 'aUV', 'aColor', 'aComo'].forEach((n, i) => gl.bindAttribLocation(programa, i, n));
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(programa));
  const u = Object.fromEntries(['uHueco', 'uOrigen', 'uPlano', 'uAlto', 'uVista', 'uTam', 'uTex', 'uRelieve'].map(n => [n, gl.getUniformLocation(programa, n)]));
  const datos = gl.createBuffer();
  let cuantos = 0;
  return {
    get triangulos() { return cuantos / 3; },
    /** Con cada textura nueva del panel: así la forma y la imagen son siempre del mismo momento. */
    actualizar(valores) {
      const v = triangulos(mandos, valores);
      cuantos = v.length / CAMPOS;
      gl.bindBuffer(gl.ARRAY_BUFFER, datos);
      gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW);
    },
    /** La textura del panel ya está puesta. `relieve`: 1 en perspectiva, 0 plano. */
    pintar(escena, vista, hueco, relieve, alto = 1) {
      if (!cuantos || relieve <= 0) return;
      const plano = escena.planos.pupitre;
      const cos = plano[1];
      const sen = Math.sqrt(Math.max(0, 1 - cos * cos));
      gl.useProgram(programa);
      gl.bindBuffer(gl.ARRAY_BUFFER, datos);
      let d = 0;
      [3, 2, 3, 3].forEach((n, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, CAMPOS * 4, d * 4);
        d += n;
      });
      gl.uniform3f(u.uHueco, hueco.x, hueco.y, hueco.w / LADO);
      gl.uniform2f(u.uOrigen, escena.origen.x, escena.origen.y);
      gl.uniform4f(u.uPlano, ...plano);
      gl.uniform3f(u.uAlto, sen, cos / escena.perspectiva, relieve * alto);
      gl.uniform3f(u.uVista, vista.x, vista.y, vista.s);
      gl.uniform2f(u.uTam, vista.w, vista.h);
      gl.uniform1i(u.uTex, 0);
      gl.uniform1f(u.uRelieve, relieve);
      gl.drawArrays(gl.TRIANGLES, 0, cuantos);
      for (const i of [1, 2, 3]) gl.disableVertexAttribArray(i);
    }
  };
}
