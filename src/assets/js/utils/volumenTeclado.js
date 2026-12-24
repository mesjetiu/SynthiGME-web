/**
 * El teclado doble en la escena del mueble, en volumen: la caja con sus dos teclados y las patas en A
 * en las que se apoya. Puro, sin DOM. Lo pinta ui/pintorTeclado.js, de un solo dibujo.
 *
 * Cada vértice tiene dos sitios, el de la perspectiva y el de cuando está todo plano, y entre uno y
 * otro va en línea recta: aplanar es cambiar un número. Plano es, punto por punto, el dibujo de
 * src/assets/panels/keyboards.svg en su sitio (muebleGeometry: piezas.teclado), con las patas debajo.
 *
 * Medidas en mm, de las fotos (design/mueble/medir_teclado.py; module_research/mueble/estudio.md).
 * x: desde el centro del mueble; alto: desde el suelo; z: hacia quien toca, desde el canto de delante
 * de las teclas de abajo.
 */

/** Px de la web por mm: las 79 pulgadas del mueble. */
export const MM = 3394 / 2007;
/** Medias anchuras: los costados por dentro y por fuera, y las teclas. */
const DENTRO = 473;
const FUERA = 490;
const TECLAS = 423;
const BLANCA = 23.5;
/** El canto de las teclas de abajo, sobre el suelo. */
const TECLAS_Y = 665;
/** Las patas: de fuera a dentro, y hasta dónde suben. */
const PATA = [474, 446];
const PATA_ARRIBA = TECLAS_Y - 62;

/**
 * Su sitio. `z`: de la cara de los paneles al canto de las teclas (en las fotos, unos 720: aquí algo
 * más, para que el reposabrazos no tape el teclado de arriba). `inclina`: grados de más en lo
 * horizontal, para que se lea, como el pupitre. `hueco`: entre el reposabrazos y la tapa, con todo plano.
 */
export const TECLADO = Object.freeze({ ancho: FUERA * 2, alto: 481, z: 850, inclina: 8, hueco: 16, pataDelante: 40, patas: PATA });

/** Números por vértice: x, alto, z | alto y z en plano | u, v | color | cuánto color, mancha | luz, y la de plano. */
export const CAMPOS = [3, 2, 2, 3, 2, 2];
export const POR_VERTICE = CAMPOS.reduce((a, b) => a + b);

/** El perfil de los costados: y y z desde el canto de las teclas, y a qué altura del dibujo cae. */
const PERFIL = [[77, -307, 0], [77, -95, 250], [12, 8, 394], [-62, 8, TECLADO.alto]];
const PENDIENTE = Math.tan(TECLADO.inclina * Math.PI / 180);
const altura = (y, z) => TECLAS_Y + y - z * PENDIENTE;

const NEGRO = [.105, .108, .118];
const NEGRO_LADO = [.055, .056, .062];
const NEGRO_CANTO = [.17, .175, .19];
const MADERA = [.33, .165, .10];
const MADERA_SOMBRA = [.17, .085, .055];
/** Lo que baja una tecla pulsada, y cómo cambia de luz: la blanca se oscurece; la negra, hundida, coge más. */
const BAJA = 8;
const LUZ_BLANCA = .8;
const LUZ_NEGRA = 2;

const NEGRAS = [];
const BLANCAS = [];
for (let i = 0; i < 36; i++) {
  const nota = 'CDEFGAB'[i % 7];
  const octava = 2 + Math.floor(i / 7);
  BLANCAS.push({ x: -TECLAS + i * BLANCA, id: `${nota}${octava}` });
  const corrida = { C: -1.9, D: 1.9, F: -2.6, G: 0, A: 2.6 }[nota];
  if (i < 35 && corrida !== undefined) NEGRAS.push({ cx: -TECLAS + (i + 1) * BLANCA + corrida, id: `${nota}s${octava}` });
}

/** De lado, de atrás adelante, lo que se ve de la caja: y y z desde el canto de las teclas, y a qué altura del dibujo. */
const DE_LADO = [
  [77, -307, 0], [77, -265, 42], [52, -265, 67], [52, -115, 217], [39, -115, 230], [39, -150, 230], [0, -150, 269],
  [0, 0, 419], [-12, 6, 431], [-62, 6, TECLADO.alto]
];

/**
 * Dónde está en la escena un punto del dibujo (px de keyboards.svg, que son mm).
 * @returns {{x:number, alto:number, z:number, deArriba:number}} como los vértices: x desde el centro, alto desde el
 *   suelo, z hacia quien toca; y lo que baja de la tapa cuando está todo plano
 */
export function puntoDelDibujo(x, f) {
  const cae = DE_LADO.findIndex(([, , hasta], n) => n && f <= hasta);
  const i = cae < 0 ? DE_LADO.length - 1 : cae;
  const [[y0, z0, f0], [y1, z1, f1]] = [DE_LADO[i - 1], DE_LADO[i]];
  const p = f1 > f0 ? (f - f0) / (f1 - f0) : 0;
  const z = z0 + (z1 - z0) * p;
  return { x: x - FUERA, alto: altura(y0 + (y1 - y0) * p, z), z, deArriba: f };
}

/** La nota más grave (MIDI) y dónde empieza en el dibujo cada teclado. */
const GRAVE = 36;
const EN_EL_DIBUJO = { upper: 67, lower: 269 };
const NOMBRES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];

/** La caja de una tecla, en px del dibujo. @returns {{x,y,w,h}|null} null si no hay tecla para esa nota */
export function cajaDeTecla(lado, nota) {
  const id = `${NOMBRES[nota % 12]}${Math.floor(nota / 12) - 1}`;
  const y = EN_EL_DIBUJO[lado];
  if (y === undefined || nota < GRAVE) return null;
  const blanca = BLANCAS.find(b => b.id === id);
  if (blanca) return { x: blanca.x + FUERA, y, w: BLANCA, h: 150 };
  const negra = NEGRAS.find(b => b.id === id);
  return negra ? { x: negra.cx + FUERA - 6.5, y, w: 13, h: 81 } : null;
}

/** Las esquinas de la caja, para saber qué sitio ocupa en pantalla: [x, alto, z, alto en plano]. */
export function esquinasDelTeclado(arribaPlano) {
  return PERFIL.flatMap(([y, z, f]) => [-FUERA, FUERA].map(x => [x, altura(y, z), z, arribaPlano - f]));
}

/**
 * Los triángulos, de lejos a cerca: se pintan sin búfer de profundidad.
 * @param {Object} o
 * @param {number} o.arribaPlano la altura de la tapa sobre el suelo, con todo plano
 * @param {number} [o.ojo] frente a qué x está quien mira, desde el centro del mueble
 * @param {number} [o.zPie] lo adelantada que está la puerta, donde cae la sombra
 * @param {Iterable<string>} [o.pulsadas] las teclas pulsadas, por su id del dibujo (upper-C4, lower-Fs3)
 * @param {boolean} [o.fuera] el teclado está en su ventana: solo quedan las patas
 * @returns {Float32Array}
 */
export function mallaTeclado({ arribaPlano, ojo = 0, zPie = 265, pulsadas = [], fuera = false }) {
  const v = [];
  const abajo = new Set(pulsadas);
  /** Un punto de la caja: su sitio y, en el dibujo, a qué altura (f) está. */
  const p = (x, y, z, f, o = {}) => ({
    x, h: altura(y, z), z, hf: arribaPlano - f, u: (x + FUERA) / TECLADO.ancho, v: f / TECLADO.alto, luz: 1, plana: 1, ...o
  });
  const cara = (a, b, c, d, { color = [0, 0, 0], tinta = 0, mancha = 0 } = {}) => {
    for (const q of [a, b, c, a, c, d]) v.push(q.x, q.h, q.z, q.hf, q.zf || 0, q.u, q.v, ...color, tinta, mancha, q.luz, q.plana);
  };
  /** Una franja de lado a lado: de (y0, z0) a (y1, z1), en el dibujo de f0 a f1; luz arriba y abajo. */
  const franja = (x0, x1, [y0, z0, f0], [y1, z1, f1], l0 = 1, l1 = 1, plana = 1) => cara(
    p(x0, y0, z0, f0, { luz: l0, plana }), p(x1, y0, z0, f0, { luz: l0, plana }),
    p(x1, y1, z1, f1, { luz: l1, plana }), p(x0, y1, z1, f1, { luz: l1, plana })
  );

  // Las sombras, de bordes blandos, en el suelo y en la puerta: en plano no hay (ui/pintorTeclado.js)
  const sombra = (x0, x1, a, b, mancha) => {
    const e = (x, q, u, w) => ({ x, ...q, u, v: w, luz: 1, plana: 1 });
    cara(e(x0, a, -1, -1), e(x1, a, 1, -1), e(x1, b, 1, 1), e(x0, b, -1, 1), { tinta: 1, mancha });
  };
  const enElSuelo = (z) => ({ h: 0, z, hf: 0 });
  sombra(-760, 760, enElSuelo(-640), enElSuelo(330), fuera ? .25 : .5);
  const enLaPuerta = (h) => ({ h, z: zPie - TECLADO.z, hf: h });
  if (!fuera) sombra(-690, 690, enLaPuerta(860), enLaPuerta(300), .62);

  patas({ cara, arribaPlano, ojo });
  if (fuera) return new Float32Array(v);

  // Los costados por dentro, que tapan los teclados desde el otro lado
  const alma = (x, color, l0, l1) => {
    const b = p(x, -62, -307, 0, { luz: l0 });
    const q = PERFIL.map(([y, z, f]) => p(x, y, z, f, { luz: z > -90 ? l1 : l0 + (l1 - l0) * (z + 307) / 212 }));
    cara(b, q[0], q[1], q[2], { color, tinta: 1 });
    cara(b, q[2], q[3], b, { color, tinta: 1 });
  };
  for (const s of [-1, 1]) if (s * ojo < DENTRO) alma(s * DENTRO, MADERA_SOMBRA, .35, 1);

  /** Un teclado: las blancas, del dibujo (y las pulsadas, hundidas, encima), y las negras, en volumen. */
  const teclado = (cual, y, z, f0, l0, l1) => {
    franja(-DENTRO, DENTRO, [y, z - 150, f0], [y, z, f0 + 150], l0, l1);
    for (const { x, id } of BLANCAS) {
      if (!abajo.has(`${cual}-${id}`)) continue;
      franja(x, x + BLANCA, [y, z - 150, f0], [y - BAJA, z, f0 + 150], l0 * LUZ_BLANCA, l1 * LUZ_BLANCA, LUZ_BLANCA);
    }
    // De los lados hacia quien mira: cada una tapa un poco a la de más afuera
    const orden = [...NEGRAS].sort((a, b) => Math.abs(b.cx - ojo) - Math.abs(a.cx - ojo));
    for (const { cx, id } of orden) {
      const baja = abajo.has(`${cual}-${id}`);
      const h = 11 - (baja ? BAJA : 0);
      const mas = baja ? LUZ_NEGRA : 1;
      const zb = z - 150;
      const zt = z - 74.5;
      const zf = z - 69;
      const q = (x, hh, zz, f) => p(x, y + hh, zz, f0 + f, { luz: (l0 + (l1 - l0) * (zz - zb) / 150) * mas, plana: mas });
      const s = cx < ojo ? 1 : -1;
      const [xb, xt] = [cx + s * 6.5, cx + s * 4.8];
      cara(q(xt, h, zb, 0), q(xt, h, zt, 75.5), q(xb, 0, zf, 81), q(xb, 0, zb, 0), { color: [.10, .10, .105], tinta: 1 });
      cara(q(cx - 4.8, h, zb, 0), q(cx + 4.8, h, zb, 0), q(cx + 4.8, h, zt, 75.5), q(cx - 4.8, h, zt, 75.5));
      cara(q(cx - 4.8, h, zt, 75.5), q(cx + 4.8, h, zt, 75.5), q(cx + 6.2, 0, zf, 81), q(cx - 6.2, 0, zf, 81), { color: [.27, .27, .275], tinta: .8 });
    }
  };
  // La caja, por franjas, de atrás adelante: la tapa y su canto, un teclado, el escalón, el otro y el frente
  const deLado = (a, b, l0, l1) => franja(-DENTRO, DENTRO, a, b, l0, l1);
  deLado([77, -307, 0], [77, -265, 42], .4, .5);
  deLado([77, -265, 42], [52, -265, 67], .5, .5);
  teclado('upper', 52, -115, 67, .5, 1);
  deLado([39, -150, 230], [0, -150, 269], .75, .8);
  deLado([52, -115, 217], [39, -115, 230], .9, .85);
  teclado('lower', 0, 0, 269, .72, 1.04);
  deLado([0, 0, 419], [-12, 0, 431], .95, .9);
  deLado([-12, 0, 431], [-12, 6, 431.5], .35, .5);
  deLado([-12, 6, 431], [-62, 6, TECLADO.alto], 1, .9);
  for (const s of [-1, 1]) {
    if (s * ojo > FUERA) alma(s * FUERA, MADERA, .6, 1.1);
    const [x0, x1] = [Math.min(s * DENTRO, s * FUERA), Math.max(s * DENTRO, s * FUERA)];
    for (let i = 0; i < 3; i++) franja(x0, x1, PERFIL[i], PERFIL[i + 1], [.45, 1.45, .95][i], [1, 1.35, .75][i]);
  }
  return new Float32Array(v);
}

/** Tubo negro de 28 mm, en A, con un travesaño cerca del suelo. En plano, solo la cara de delante. */
function patas({ cara, arribaPlano, ojo }) {
  const [fuera, dentro] = PATA;
  const canto = dentro + 2.5;
  const plano = (h) => h * (arribaPlano - TECLADO.alto) / PATA_ARRIBA;
  const tubo = (s, z0, z1) => {
    const q = (x, h, z) => ({ x: s * x, h, z, hf: plano(h), u: 0, v: 0, luz: h ? .75 : 1, plana: h ? .75 : 1 });
    const tramo = (xa, xb, color) => cara(q(xa, PATA_ARRIBA, z0), q(xb, PATA_ARRIBA, z0), q(xb, 0, z1), q(xa, 0, z1), { color, tinta: 1 });
    // La cara que mira al centro, o la de fuera si quien mira está más allá; y la de delante
    const lado = s * ojo > fuera ? fuera : dentro;
    cara(q(lado, PATA_ARRIBA, z0 - 28), q(lado, PATA_ARRIBA, z0), q(lado, 0, z1), q(lado, 0, z1 - 28), { color: NEGRO_LADO, tinta: 1 });
    tramo(fuera, dentro, NEGRO);
    tramo(dentro, canto, NEGRO_CANTO);
  };
  for (const s of [-1, 1]) {
    tubo(s, -252, -332);
    const q = (x, h, z) => ({ x: s * x, h, z, hf: plano(h), u: 0, v: 0, luz: 1, plana: 1 });
    cara(q(dentro, 112, -320), q(dentro, 112, 12), q(dentro, 84, 14), q(dentro, 84, -322), { color: NEGRO_LADO, tinta: 1 });
    cara(q(fuera, 112, -320), q(dentro, 112, -320), q(dentro, 112, 12), q(fuera, 112, 12), { color: NEGRO_CANTO, tinta: 1 });
    tubo(s, -18, TECLADO.pataDelante);
  }
}
