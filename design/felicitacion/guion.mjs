// Lo que se dice y lo que se mira, sobre el tiempo de la partitura. `node design/felicitacion/guion.mjs > design/felicitacion/guion.md`
import { fileURLToPath } from 'node:url';
import { segundos } from './partitura.mjs';

// ── La voz ──────────────────────────────────────────────────────────────────
// [negra en que empieza, lo que se dice, segundos que hay para decirlo]. Hacia 2,6 palabras por segundo; quien narra no es de aquí ni de
// allí: cuenta lo que hacen las manos. Si no cabe, se acorta la frase; la música no se corre. Los huecos sin voz, a propósito.
export const VOZ = [
  [-38.6, 'Synthi 100. Gabinete de Música Electroacústica de Cuenca. Aquí, en el navegador.', 5],
  [-24, 'Un oscilador, y una mano.', 2],
  [-17.6, 'Le doy brillo.', 1.1],
  [-12.6, 'Otro, casi igual.', 1.4],
  [-5.6, 'Que tiemble…', 1],
  [-1.4, '…y el bajo. Eso lo traigo grabado.', 2.8],
  [11.6, 'Escobillas.', 0.9],
  [19.4, 'La melodía sigue sola: manos libres.', 2.5],
  [30.2, 'Arpegio, con eco.', 1.4],
  [35.2, 'Abro el filtro.', 1.1],
  [47.8, 'A menor. Campanas.', 1.7],
  [55.4, 'Y que gire.', 0.9],
  [61.4, 'Más.', 0.5],
  [72.4, 'Lo vacío.', 0.8],
  [77, 'Viento.', 0.6],
  [82, 'El filtro canta.', 1.2],
  [91.4, 'Todo dentro…', 1],
  [97.2, '¡Ya!', 0.4],
  [107.6, 'Doce osciladores.', 1.3],
  [123.4, 'Y una mano encima.', 1.3],
  [156.8, 'Sigue vivo en el ITCT de Cuenca, con Fuzzy Gab y la Universidad de Castilla-La Mancha.', 7.2],
  [180, 'Feliz 2027.', 2]
];
/** Cómo se leen, si la voz no lo sabe. */
export const LECTURA = { 'Synthi 100': 'Sinti cien', ITCT: 'i-te-ce-te', 'Fuzzy Gab': 'Fasi Gab', 2027: 'dos mil veintisiete' };
export const CARTEL = { b: 179.6, texto: 'Feliz 2027', pie: ['Gabinete de Música Electroacústica de Cuenca', 'ITCT · Universidad de Castilla-La Mancha · Fuzzy Gab'], app: ['SynthiGME, la aplicación', 'Muy pronto, disponible'] };

// ── La cámara ───────────────────────────────────────────────────────────────
// Plano a plano, a mano. En `b` la cámara YA ha llegado; el viaje empieza `viaje` segundos antes, sale y llega suave, y un poco antes que las
// manos: el ojo llega primero. `mira`: lo que ha de caber, por sus nombres (los de los mandos y los pines de la partitura; 'panel-3' es el
// panel entero; 'teclas:upper:60-72', unas teclas, y 'todo' el instrumento). `aire`: cuánto margen, 1 = justo. `plano: 0`: en perspectiva. `deriva`: hacia dónde sigue moviéndose, muy despacio, para que
// nunca esté quieta del todo: 'acerca', 'aleja', 'izquierda', 'derecha'. `dibujo`: el módulo cuyo rótulo lleva aquí su dibujo, porque cuenta lo que
// se oye; sin él, solo el valor (lo rápido y lo de varios mandos). `uno`: un solo rótulo a la vez, el último. Al principio, planos largos; luego, cortos; en el estallido, abiertos.
export const CAMARA = [
  { b: -39, viaje: 0, mira: ['teclas:lower:74-93'], aire: 1.25, deriva: 'aleja', nota: 'Empieza cerca de las teclas que ya suenan: nada de rótulo ni de instrumento entero.' },
  { b: -36.4, viaje: 1.3, mira: ['panel-5', 'panel-6'], plano: 0, aire: 1, deriva: 'acerca', nota: 'Las dos matrices, y los primeros pines entrando.' },
  { b: -29.2, viaje: 1.1, mira: ['pin:audio:osc/1/sineSaw:lp/1'], aire: 21, dy: 0.12, deriva: 'acerca', nota: 'El pin que da la voz.' },
  { b: -26.6, viaje: 0.45, mira: ['osc/1'], aire: 1.6, deriva: 'acerca' },
  { b: -23.5, viaje: 0.7, mira: ['teclas:upper:60-84'], aire: 1.15, deriva: 'derecha', nota: 'La mano sola. Que se reconozca el villancico.' },
  { b: -18.2, viaje: 0.9, mira: ['osc/1'], aire: 1.4, deriva: 'acerca', dibujo: 'osc/1', nota: 'La sierra, con su rótulo subiendo.' },
  { b: -12, viaje: 1.0, mira: ['osc/1', 'osc/2'], aire: 1.2, deriva: 'derecha' },
  { b: -6.8, viaje: 0.6, mira: ['pin:control:osc/11/sineSaw:osc/1/frequency', 'pin:control:osc/11/sineSaw:osc/2/frequency'], aire: 21, dy: 0.12, deriva: 'acerca' },
  { b: -3.8, viaje: 0.8, mira: ['panel-6'], aire: 0.8, deriva: 'derecha', nota: 'Los pines del bajo, uno detrás de otro.' },
  { b: -0.6, viaje: 0.7, mira: ['caja:panel-4:40,170,680,420'], aire: 1.05, deriva: 'acerca', nota: 'El botón de marcha, justo en el tiempo fuerte; se ven correr los pasos.' },
  { b: 4, viaje: 1.0, mira: ['lp/1', 'lp/3'], aire: 1.2, dy: 0.05, deriva: 'acerca', dibujo: 'lp/2' },
  { b: 9, viaje: 0.9, mira: ['panel-5', 'panel-6'], plano: 0, aire: 0.8, deriva: 'izquierda' },
  { b: 12.5, viaje: 0.8, mira: ['teclas:upper:60-84'], aire: 1.3, deriva: 'izquierda' },
  { b: 17.8, viaje: 0.8, mira: ['panel-6'], aire: 0.75, deriva: 'acerca', nota: 'Entra el secuenciador en los mismos osciladores y sale el teclado.' },
  { b: 23.4, viaje: 0.7, mira: ['osc/8'], aire: 1.6, deriva: 'acerca' },
  { b: 26.6, viaje: 0.9, mira: ['panel-3'], aire: 1, deriva: 'aleja' },
  { b: 30, viaje: 0.7, mira: ['panel-5'], aire: 0.8, deriva: 'derecha' },
  { b: 35, viaje: 0.7, mira: ['lp/1', 'lp/2', 'lp/3', 'lp/4'], aire: 1.35, dy: 0.05, deriva: 'acerca', dibujo: 'lp/1', nota: 'El filtro que se abre: el mando y lo que se oye, a la vez.' },
  { b: 40, viaje: 0.8, mira: ['panel-6'], aire: 0.7, deriva: 'izquierda', nota: 'Diez pines en seis negras.' },
  { b: 46, viaje: 0.7, mira: ['osc/7', 'osc/10'], aire: 1.3, deriva: 'derecha' },
  { b: 48.2, viaje: 0.6, mira: ['anillo/1', 'env/2'], aire: 1.3, deriva: 'acerca' },
  { b: 52.8, viaje: 0.6, mira: ['pin:control:osc/12/sineSaw:salida/3/level', 'pin:control:invertor:salida/4/level'], aire: 1.9, deriva: 'acerca' },
  { b: 56, viaje: 0.7, mira: ['caja:panel-4:40,165,680,150'], aire: 1.15, deriva: 'aleja', nota: 'Las agujas de los dos canales, una arriba y otra abajo: eso es girar.' },
  { b: 60, viaje: 0.7, mira: ['osc/12'], aire: 1.7, deriva: 'acerca' },
  { b: 63.5, viaje: 0.9, mira: ['todo'], aire: 1, deriva: 'acerca', nota: 'Primera vez que se ve entero.' },
  { b: 68.5, viaje: 0.7, mira: ['eco'], aire: 1.8, dy: 0.08, deriva: 'acerca' },
  { b: 72.6, viaje: 1.2, mira: ['lp/1', 'lp/4'], aire: 1.4, dy: 0.05, deriva: 'acerca', dibujo: 'lp/1', nota: 'Respira: el plano más largo desde el principio.' },
  { b: 80.5, viaje: 1.0, mira: ['osc/2'], aire: 1.6, deriva: 'derecha', dibujo: 'osc/2' },
  { b: 84.5, viaje: 0.8, mira: ['teclas:lower:48-67'], aire: 1.2, deriva: 'izquierda' },
  { b: 86.6, viaje: 0.6, mira: ['panel-5', 'panel-6'], plano: 0, aire: 0.85, deriva: 'acerca' },
  { b: 91, viaje: 0.8, mira: ['lp/4', 'lp/1'], aire: 1.35, dy: 0.05, deriva: 'acerca', nota: 'Cada vez más cerca, hasta el corte.' },
  { b: 96, viaje: 0.6, mira: ['lp/4'], aire: 1.2, dy: 0.05, deriva: 'acerca' },
  { b: 99, viaje: 0.35, mira: ['todo'], aire: 1, deriva: 'acerca', nota: 'Estalla: de lo más cerca a lo más lejos, de golpe, en el tiempo fuerte.' },
  { b: 102.5, viaje: 0.6, mira: ['panel-3'], aire: 0.95, deriva: 'derecha', uno: true, nota: 'Los doce osciladores.' },
  { b: 106.5, viaje: 0.5, mira: ['osc/8', 'osc/10'], aire: 1.2, deriva: 'acerca', uno: true },
  { b: 110.2, viaje: 0.5, mira: ['panel-5'], aire: 0.7, deriva: 'izquierda' },
  { b: 114, viaje: 0.5, mira: ['teclas:upper:74-93'], aire: 1.1, deriva: 'derecha' },
  { b: 117.2, viaje: 0.5, mira: ['lp/3', 'lp/1'], aire: 1.4, dy: 0.05, deriva: 'acerca', dibujo: 'lp/3' },
  { b: 121, viaje: 0.5, mira: ['osc/12'], aire: 1.5, deriva: 'aleja' },
  { b: 123.6, viaje: 0.6, mira: ['teclas:upper:48-93', 'teclas:lower:48-93'], aire: 1.1, deriva: 'izquierda', nota: 'Las dos manos.' },
  { b: 129, viaje: 0.5, mira: ['lp/1', 'lp/3'], aire: 1.2, dy: 0.05, deriva: 'acerca' },
  { b: 132, viaje: 0.5, mira: ['caja:panel-4:40,165,680,260'], aire: 1.1, deriva: 'derecha', nota: 'Los ocho canales bailando.' },
  { b: 135, viaje: 0.5, mira: ['caja:panel-4:200,300,360,190'], aire: 1.1, deriva: 'acerca' },
  { b: 138, viaje: 0.5, mira: ['lp/3'], aire: 1.6, deriva: 'acerca', dibujo: 'lp/3' },
  { b: 141, viaje: 0.5, mira: ['osc/2'], aire: 1.4, deriva: 'aleja' },
  { b: 146, viaje: 1.2, mira: ['todo'], aire: 1.02, deriva: 'aleja', nota: 'El lema, tres veces, con todo a la vista.' },
  { b: 157.5, viaje: 1.6, mira: ['salida/1', 'salida/8'], aire: 1.3, deriva: 'acerca', nota: 'Las capas que se apagan.' },
  { b: 163, viaje: 1.6, mira: ['panel-5', 'panel-6'], plano: 0, aire: 0.85, deriva: 'aleja', nota: 'Todos los pines que se han puesto.' },
  { b: 174.6, viaje: 1.6, mira: ['teclas:lower:74-93'], aire: 1.25, deriva: 'acerca', nota: 'El plano del principio, con el mismo lema.' },
  { b: 180, viaje: 1.8, mira: ['todo'], aire: 1.15, deriva: 'aleja', nota: 'Y el cartel.' }
];

// ── La cámara de la versión 2 ───────────────────────────────────────────────
// La 1 mareaba: cincuenta planos y nunca quieta. Aquí, quieta: `viaje: 0` es un corte, y cae en el pulso; el montaje lo funde un instante. La casa
// es el instrumento entero: se empieza en él, se vuelve a él y se acaba en él. Solo dos viajes, lentos, y los dos hacia el entero. Lo que pasa
// fuera del plano, pasa fuera. En los demás planos, el montaje pone en la esquina un plano pequeño del instrumento, con lo que se ve marcado.
export const CAMARA_2 = [
  { b: -39, viaje: 0, mira: ['todo'], aire: 0.8, nota: 'Lo primero, dónde estamos.' },
  { b: -29, viaje: 0, mira: ['teclas:upper:36-96', 'teclas:lower:36-96'], plano: 0, aire: 1.2, dy: 0.02, nota: 'El teclado: la mano sola.' },
  { b: -18.5, viaje: 0, mira: ['osc/1', 'osc/2'], aire: 1.3, dx: 0.09, dibujo: 'osc/1', nota: 'De cerca: la sierra que sube, y el segundo oscilador al lado.' },
  { b: -1, viaje: 0, mira: ['panel-4'], aire: 1, nota: 'La marcha del secuenciador, y los pasos corriendo.' },
  { b: 12, viaje: 0, mira: ['panel-5', 'panel-6'], plano: 0, aire: 1.05, nota: 'Las dos matrices: entran pines y se quitan los de la mano.' },
  { b: 30, viaje: 0, mira: ['todo'], aire: 0.8 },
  { b: 48, viaje: 0, mira: ['teclas:upper:36-96', 'teclas:lower:36-96'], plano: 0, aire: 1.2, dy: 0.02, nota: 'Las campanas, con la mano de abajo.' },
  { b: 60, viaje: 0, mira: ['panel-3', 'panel-4'], aire: 1.03, nota: 'El oscilador que hace girar, a la izquierda, y las agujas de los dos canales, a la derecha.' },
  { b: 72, viaje: 0, mira: ['lp/1', 'lp/4'], aire: 1.6, dx: -0.05, dy: 0.1, dibujo: 'lp/1', nota: 'De cerca: el filtro que canta, y el viento.' },
  { b: 99, viaje: 2.9, mira: ['todo'], aire: 0.8, nota: 'Todo dentro: la cámara se aleja despacio y llega en el estallido.' },
  { b: 108, viaje: 0, mira: ['panel-3'], aire: 1, uno: true, nota: 'Los doce osciladores.' },
  { b: 123, viaje: 0, mira: ['teclas:upper:36-96', 'teclas:lower:36-96'], plano: 0, aire: 1.2, dy: 0.02, nota: 'Las dos manos.' },
  { b: 141, viaje: 0, mira: ['todo'], aire: 0.8, nota: 'El lema, tres veces, con todo a la vista.' },
  { b: 162, viaje: 0, mira: ['teclas:upper:36-96', 'teclas:lower:36-96'], plano: 0, aire: 1.2, dy: 0.02, nota: 'El lema del principio.' },
  { b: 180, viaje: 2.8, mira: ['todo'], aire: 0.8, nota: 'Y el cartel.' }
];
/** Dónde va el plano pequeño del instrumento, en puntos de 1920×1080: siempre en el mismo sitio. */
export const ENTERO = { x: 24, y: 24, w: 384, h: 216 };
/**
 * La versión 3: los planos de la 2, quietos por dentro, y de uno a otro la cámara se desplaza, sin un corte. `viaje`: lo que tarda, y llega en `b`.
 * Los dos planos de cerca se ven algo menos cerca que en la 2, para que el cambio de tamaño del viaje no sea brusco.
 */
const VIAJES = [0, 2, 2.1, 1.9, 1.9, 1.7, 1.8, 2, 1.8, 2.2, 1.2, 1.9, 1.9, 1.8, 2.2], AIRE_3 = { 2: 1.95, 8: 2 };
export const CAMARA_3 = CAMARA_2.map((p, k) => ({ ...p, viaje: VIAJES[k], aire: AIRE_3[k] ?? p.aire }));
export const CAMARAS = { 1: CAMARA, 2: CAMARA_2, 3: CAMARA_3 };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = (b) => segundos(b).toFixed(1).replace('.', ',');
  console.log('# El guion hablado\n\nSale de `guion.mjs`, que es el que manda. Voz de quien va contando lo que hacen las manos. Los segundos, desde la primera campana.\n\n| Segundo | Se dice | Cabe en |\n|---|---|---|');
  for (const [b, t, d] of VOZ) console.log(`| ${s(b)} | ${t} | ${String(d).replace('.', ',')} s |`);
  console.log(`\nCartel, en el segundo ${s(CARTEL.b)}: **${CARTEL.texto}** / ${[...CARTEL.pie, ...CARTEL.app].join(' / ')}`);
}
