/**
 * Geometría del mueble del Synthi 100 (vista general «mueble»).
 *
 * Módulo puro: sin DOM. Dadas las proporciones (muebleProporciones.js, que
 * genera design/mueble/generar_mueble.py desde design/mueble/proporciones.json)
 * y la inclinación del pupitre, calcula dónde va cada pieza y cada panel, y la
 * transformación CSS que pone el pupitre en perspectiva.
 *
 * Coordenadas: px de la web a escala 1 (un panel = 760), origen arriba a la
 * izquierda del mueble. El pupitre se da «desplegado» (como si estuviera
 * vertical, debajo de la regleta) y se inclina con una sola transformación,
 * la misma para todas sus piezas: perspective(P) rotateX(a) con el origen en
 * su borde de arriba, frente a quien mira. Así las matrices, el cuero y el
 * panel 7 son un único plano con un único punto de fuga, como en la foto.
 *
 * Quien mira está en el centro del mueble salvo que se diga otra cosa (`mira`):
 * en el modo zoom, frente a lo que hay en el centro de la ventana. Moverse de
 * lado solo cambia `origen.x`: el armario, que es el plano de la imagen, se
 * queda donde está, y el pupitre fuga hacia otro sitio.
 *
 * Debajo del reposabrazos, el pie: otro plano vertical, más atrás que el frente
 * del reposabrazos (que vuela por delante), hasta el suelo. No cuenta para
 * encajar el mueble en la ventana (`altoTotal` es sin él; `altoConPie`, con él):
 * se ve al bajar o al alejar más.
 *
 * Delante del pie, el teclado doble con sus patas, en volumen (utils/volumenTeclado.js): `piezas.teclado`
 * es su dibujo con todo plano, y `cajaDelTeclado`, lo que ocupa ahora.
 *
 * Detrás, la sala: la pared, otro plano vertical, y el suelo, el único horizontal
 * (cajasDeLaSala). Tampoco cuenta para encajar nada.
 *
 * El borde de delante del pupitre, al acercarse, se ensancha: el mueble
 * proyectado es más ancho que el armario. `margenX` es lo que sobresale por
 * cada lado; todo se desplaza eso a la derecha para que nada quede en x < 0.
 *
 * La regleta de enchufes va hundida, un poco por detrás del armario: sus cuatro paneles (A a D) se ven algo
 * más pequeños, encogidos hacia el centro del mueble, y al aplanar se vienen a su plano (`deFrente`). No
 * dependen de desde dónde se mira: el hueco que los rodea es un dibujo.
 *
 * Estudio: module_research/mueble/estudio.md
 */

import { PROPORCIONES_MUEBLE } from './muebleProporciones.js';
import { PANELES_ARMARIO, PANELES_PUPITRE, PANELES_REGLETA } from './paneles.js';
import { MM, TECLADO, esquinasDelTeclado } from './volumenTeclado.js';

/** Los del armario (de frente, por columna), los de la regleta (debajo, hundidos) y los del pupitre (inclinados). */
export { PANELES_ARMARIO, PANELES_REGLETA, PANELES_PUPITRE };

/**
 * Dónde va cada panel del pupitre, desde el borde de dentro del costado
 * izquierdo y desde el borde de atrás de los paneles. El pupitre no sigue las
 * columnas del armario: matriz 5, cuero, matriz 6, junta y panel 7, que es
 * tan alto como las matrices y más estrecho (cuadrado, abajo; arriba sigue
 * su placa lisa, que dibuja el SVG del pupitre).
 */
export function distribucionPupitre(p = PROPORCIONES_MUEBLE) {
  const { matriz, cuero, junta, panel7 } = p.pupitre;
  return {
    'panel-5': { x: 0, y: 0, lado: matriz },
    'panel-6': { x: matriz + cuero, y: 0, lado: matriz },
    'panel-output': { x: matriz * 2 + cuero + junta, y: matriz - panel7, lado: panel7 }
  };
}

const RAD = Math.PI / 180;

/** Recorta la luz del armario (en %) al intervalo permitido; si no es un número, la de por defecto. */
export function normalizarLuzArmario(luz, prop = PROPORCIONES_MUEBLE) {
  const { porDefecto, min, max } = prop.luzArmario;
  const l = Number(luz);
  if (!Number.isFinite(l)) return porDefecto;
  return Math.min(max, Math.max(min, Math.round(l)));
}

/**
 * Opacidad del velo negro que pone la cara del armario con esa luz (en %,
 * frente a la del pupitre). La luz es lineal y el navegador mezcla en sRGB:
 * un velo α deja (1 − α) del valor sRGB, que es luz^(1/2,2).
 */
export function veloDeLuz(luz) {
  const l = Math.min(1, Math.max(0, luz / 100));
  return 1 - Math.pow(l, 1 / 2.2);
}

/** Recorta la inclinación al intervalo permitido; si no es un número, la de por defecto. */
export function normalizarInclinacion(grados, prop = PROPORCIONES_MUEBLE) {
  const { porDefecto, min, max } = prop.inclinacion;
  const g = Number(grados);
  if (!Number.isFinite(g)) return porDefecto;
  return Math.min(max, Math.max(min, Math.round(g)));
}

/**
 * Recorta la inclinación al intervalo permitido sin redondearla: la del
 * aplanado del modo zoom pasa por todos los valores intermedios.
 */
function limitarInclinacion(grados, p) {
  const { porDefecto, min, max } = p.inclinacion;
  const g = Number(grados);
  if (!Number.isFinite(g)) return porDefecto;
  return Math.min(max, Math.max(min, g));
}

/**
 * Calcula el mueble entero para una inclinación.
 * @param {Object} [opciones]
 * @param {number} [opciones.inclinacion] grados (0 = pupitre vertical); admite fracciones
 * @param {number} [opciones.margenMinimo] lo que sobresale como poco por cada lado: con el
 *   margen de la inclinación más alta, el armario no se mueve al cambiar la inclinación
 *   (el aplanado del modo zoom)
 * @param {number|null} [opciones.mira] la x del mueble frente a la que está quien mira (por
 *   defecto, su centro)
 * @param {number} [opciones.deFrente] cuánto se ha venido la regleta al plano del armario: 0, hundida; 1, de frente
 * @param {Object} [opciones.proporciones] tabla de proporciones (por defecto, la generada)
 */
export function calcularMueble({ inclinacion, margenMinimo = 0, mira = null, deFrente = 0, proporciones = PROPORCIONES_MUEBLE } = {}) {
  const p = proporciones;
  const a = limitarInclinacion(inclinacion ?? p.inclinacion.porDefecto, p) * RAD;
  const P = p.perspectiva;
  const sep = p.separador.madera * 2 + p.separador.canal;
  const paso = p.panel + sep;
  const ancho = p.costado * 2 + p.panel * 4 + sep * 3;

  // Armario, de arriba abajo
  const yFranja = p.tapa;
  const yPaneles = yFranja + p.franja;
  const yRiel = yPaneles + p.panel;
  const yRegleta = yRiel + p.riel;
  const yPupitre = yRegleta + p.regleta;
  const altoPupitre = p.pupitre.bordeFondo + p.pupitre.matriz + p.pupitre.bordeFrente;

  // Lo que se acerca el borde de delante y cuánto se agranda
  const zFrente = altoPupitre * Math.sin(a);
  const k = P / (P - zFrente);
  const margenX = Math.max(0, margenMinimo, (ancho / 2) * (k - 1));
  const anchoTotal = ancho + margenX * 2;
  const yFrenteProyectado = yPupitre + altoPupitre * Math.cos(a) * k;
  const altoTotal = yFrenteProyectado + p.reposabrazos * k;

  // El pie: su cara, metida respecto al frente del reposabrazos una parte de todo el fondo del
  // mueble; y el suelo, a su alto por debajo del reposabrazos (medido desde los ojos, sin proyectar)
  const zPie = zFrente - p.pie.metido * (zFrente + p.pie.fondo);
  const kPie = P / (P - zPie);
  const suelo = altoPupitre * Math.cos(a) + p.reposabrazos + p.pie.alto;
  // Las patas del teclado apoyan más adelante todavía, y se ven más abajo (con todo plano, en el plano de los paneles)
  const tPlano = planoDelTeclado(a, p);
  const zPatas = (TECLADO.z + TECLADO.pataDelante) * MM * (1 - tPlano);
  const altoConPie = yPupitre + suelo * Math.max(kPie, P / (P - zPatas));

  const grados = a / RAD;
  const origen = { x: Number.isFinite(mira) ? mira : margenX + ancho / 2, y: yPupitre };
  const columnaX = (col) => margenX + p.costado + col * paso;

  const huecos = {};
  PANELES_ARMARIO.forEach((id, col) => {
    huecos[id] = { x: columnaX(col), y: yPaneles, ancho: p.panel, alto: p.panel, pupitre: false };
  });
  // La regleta, encogida hacia el centro del mueble y el borde de atrás del pupitre (`plano`: su sitio de frente)
  const encoge = P / (P + p.regletaFondo * (1 - Math.min(1, Math.max(0, deFrente))));
  const centro = { x: margenX + ancho / 2, y: yPupitre };
  PANELES_REGLETA.forEach((id, col) => {
    const plano = { x: columnaX(col), y: yRegleta };
    huecos[id] = {
      x: centro.x + (plano.x - centro.x) * encoge, y: centro.y + (plano.y - centro.y) * encoge,
      ancho: p.panel * encoge, alto: p.regleta * encoge, pupitre: false, plano
    };
  });
  for (const [id, d] of Object.entries(distribucionPupitre(p))) {
    huecos[id] = {
      x: margenX + p.costado + d.x, y: yPupitre + p.pupitre.bordeFondo + d.y,
      ancho: d.lado, alto: d.lado, pupitre: true
    };
  }

  const piezas = {
    armario: { x: margenX, y: 0, ancho, alto: yPupitre },
    'regleta-sombra': {
      x: centro.x - (ancho / 2 - p.costado) * encoge, y: yPupitre - p.regleta * encoge,
      ancho: (ancho - p.costado * 2) * encoge, alto: p.regleta * encoge
    },
    pupitre: { x: margenX, y: yPupitre, ancho, alto: altoPupitre, pupitre: true },
    reposabrazos: { x: margenX, y: yPupitre + altoPupitre, ancho, alto: p.reposabrazos },
    // Desplegado como el reposabrazos, debajo de él, y de costado a costado por dentro
    pie: { x: margenX + p.costado, y: yPupitre + altoPupitre + p.reposabrazos, ancho: ancho - p.costado * 2, alto: p.pie.alto },
    teclado: {
      x: margenX + (ancho - TECLADO.ancho * MM) / 2, y: yPupitre + altoPupitre + p.reposabrazos + TECLADO.hueco * MM,
      ancho: TECLADO.ancho * MM, alto: TECLADO.alto * MM
    }
  };
  // Lo que cuelga vertical bajo el borde de delante del pupitre (el reposabrazos y el pie) baja
  // con él al inclinarlo, y solo se agranda hacia el origen lo que le toca a su plano
  const dyColgado = altoPupitre * (Math.cos(a) - 1);
  const colgado = (pz, escala, siempre) => ({
    origin: `${fmt(origen.x - pz.x)}px ${fmt(origen.y - pz.y)}px`,
    transform: grados === 0 && escala === 1 && !siempre ? 'none' : `translate(0px, ${fmt(dyColgado * escala)}px) scale(${fmt6(escala)})`
  });

  return {
    inclinacion: grados,
    perspectiva: P,
    /** Lado de un panel en la página (todos son de 760 y se escalan a su hueco). */
    panel: p.panel,
    ancho, anchoTotal, altoTotal, margenX,
    yPupitre, altoPupitre, ensanche: k,
    /** Lo que se encoge la regleta por estar hundida (1, de frente), y dónde empieza. */
    encogeRegleta: encoge, yRegleta,
    /** Hasta el suelo: lo que ocupa el mueble con su pie y con el teclado que tiene delante. */
    altoConPie,
    /** Lo adelantado que está el plano del pie y cuánto se agranda, y el suelo: su altura bajo los ojos, sin proyectar. */
    zPie, ensanchePie: kPie, suelo,
    /** Lo mismo con el pupitre a 0°: la caja del suelo de la sala no cambia con la inclinación. */
    sueloPlano: altoPupitre + p.reposabrazos + p.pie.alto,
    /** Cuánto está plano el teclado (0 con la inclinación de siempre, 1 a 0°), y la altura de su tapa entonces (mm, del suelo). */
    teclado: { plano: tPlano, arribaPlano: p.pie.alto / MM - TECLADO.hueco },
    sala: { ...p.sala, ruedas: p.pie.ruedas },
    origen, huecos, piezas,
    /**
     * Transformación CSS de una pieza del plano del pupitre colocada en (x, y).
     * Con `escala`, la pieza se agranda antes desde su esquina de arriba a la
     * izquierda (un panel de 760 en un hueco mayor): con el origen en el del
     * pupitre, eso es trasladar a la esquina, escalar y volver.
     * Con `siempre3d`, la perspectiva y el giro van aunque el pupitre esté a
     * 0°: la animación del aplanado necesita la misma lista de funciones en
     * sus dos extremos para interpolar el ángulo (y no las matrices).
     */
    transformPupitre(x, y, escala = 1, { siempre3d = false } = {}) {
      const ox = origen.x - x;
      const oy = origen.y - y;
      const partes = [];
      if (grados !== 0 || siempre3d) partes.push(`perspective(${fmt(P)}px) rotateX(${fmt(grados)}deg)`);
      if (escala !== 1) {
        partes.push(`translate(${fmt(-ox)}px, ${fmt(-oy)}px) scale(${fmt6(escala)}) translate(${fmt(ox)}px, ${fmt(oy)}px)`);
      }
      return { origin: `${fmt(ox)}px ${fmt(oy)}px`, transform: partes.join(' ') || 'none' };
    },
    /** Un panel de la regleta, desde su sitio de frente: se encoge hacia el centro del mueble. */
    transformRegleta(id, { siempre = false } = {}) {
      const { plano } = huecos[id];
      return {
        origin: `${fmt(centro.x - plano.x)}px ${fmt(centro.y - plano.y)}px`,
        transform: encoge === 1 && !siempre ? 'none' : `scale(${fmt6(encoge)})`
      };
    },
    /** El reposabrazos cuelga vertical del borde de delante del pupitre. */
    transformReposabrazos() {
      const { x, y } = piezas.reposabrazos;
      const dy = altoPupitre * (Math.cos(a) - 1);
      return {
        origin: `${fmt(origen.x - x)}px ${fmt(origen.y - y)}px`,
        transform: grados === 0 ? 'none'
          : `perspective(${fmt(P)}px) translate3d(0px, ${fmt(dy)}px, ${fmt(zFrente)}px)`
      };
    },
    /**
     * Lo mismo sin 3D: un plano vertical llevado hacia delante solo se agranda
     * (k) hacia el origen, así que es una transformación plana. Firefox vuelve
     * a componer en cada fotograma lo que lleva perspectiva (ESTRATEGIA-
     * PLATAFORMAS.md, «Arreglo 3»): en la vista de mueble no queda nada en 3D.
     */
    transformReposabrazosPlano({ siempre = false } = {}) {
      return colgado(piezas.reposabrazos, k, siempre);
    },
    /** El pie, igual: un plano vertical, más atrás que el frente del reposabrazos. */
    transformPie({ siempre = false } = {}) {
      return colgado(piezas.pie, kPie, siempre);
    }
  };
}

/** El teclado va hacia su sitio plano como el pupitre: con el coseno de la inclinación. */
function planoDelTeclado(a, p) {
  const c = Math.cos(p.inclinacion.porDefecto * RAD);
  return Math.min(1, Math.max(0, (Math.cos(a) - c) / (1 - c)));
}

/**
 * La caja que ocupa en pantalla (a escala 1, en coordenadas del mueble) el teclado, sin sus patas. Con
 * todo plano es `piezas.teclado`. Es la cuenta del sombreador de ui/pintorTeclado.js.
 */
export function cajaDelTeclado(mueble) {
  const { origen, perspectiva: P, suelo, teclado: { plano, arribaPlano } } = mueble;
  const centro = mueble.margenX + mueble.ancho / 2;
  const xs = [];
  const ys = [];
  for (const [x, alto, z, altoPlano] of esquinasDelTeclado(arribaPlano)) {
    const w = 1 - (TECLADO.z + z) * MM * (1 - plano) / P;
    xs.push(origen.x + (centro + x * MM - origen.x) / w);
    ys.push(origen.y + (suelo - (alto + (altoPlano - alto) * plano) * MM) / w);
  }
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, ancho: Math.max(...xs) - x, alto: Math.max(...ys) - y };
}

/**
 * La caja que ocupa en pantalla (a escala 1, en coordenadas del mueble) lo que cuelga vertical
 * bajo el pupitre: 'reposabrazos' o 'pie'. Es lo que hacen transformReposabrazosPlano() y
 * transformPie() en CSS; el lienzo WebGL pinta esa caja de frente (utils/escenaMueble.js).
 */
export function cajaColgada(mueble, nombre) {
  const pz = mueble.piezas[nombre];
  const escala = nombre === 'pie' ? mueble.ensanchePie : mueble.ensanche;
  const dy = mueble.altoPupitre * (Math.cos(mueble.inclinacion * RAD) - 1);
  return {
    x: mueble.origen.x + (pz.x - mueble.origen.x) * escala,
    y: mueble.origen.y + (pz.y - mueble.origen.y + dy) * escala,
    ancho: pz.ancho * escala,
    alto: pz.alto * escala
  };
}

/**
 * La sala, vista desde donde está quien mira (a escala 1, en coordenadas del mueble).
 *
 * - `pared`: su caja en pantalla. Es un plano vertical: se encoge hacia el origen (`k`) y no
 *   cambia con la inclinación.
 * - `suelo`: en su plano, horizontal, desde la pared hacia quien mira. `v` es la profundidad (0 en
 *   la pared) y `w`, por lo que se divide al proyectarlo, en la pared; en y va a la altura
 *   `mueble.suelo` bajo los ojos.
 * - `sombra`: la del mueble, en ese mismo plano: desde su espalda hasta la cara del pie.
 */
export function cajasDeLaSala(mueble) {
  const { sala, origen, perspectiva: P } = mueble;
  const centro = mueble.margenX + mueble.ancho / 2;
  const k = P / (P + sala.fondo);
  return {
    k,
    w: 1 / k,
    pared: {
      x: origen.x + (centro - sala.alcance - origen.x) * k,
      y: origen.y - sala.arriba * k,
      ancho: sala.alcance * 2 * k,
      alto: (sala.arriba + sala.abajo) * k
    },
    suelo: { x: centro - sala.alcance, v: 0, ancho: sala.alcance * 2, alto: sala.fondo + sala.cerca },
    sombra: { x: centro - 1800, v: sala.fondo - 800, ancho: 3600, alto: 800 + mueble.zPie + 60 }
  };
}

/**
 * Las láminas de los dos altavoces, en coordenadas del mueble: planos verticales, de frente, que se
 * apoyan en el suelo y bajan con él. El de la izquierda es el otro, del revés (`reves`).
 */
export function cajasDeLosGenelec(mueble) {
  const { origen, suelo, perspectiva: P, sala: { genelec: l } } = mueble;
  const centro = mueble.margenX + mueble.ancho / 2;
  const k = P / (P - l.z);
  return [-1, 1].map(lado => ({
    reves: lado < 0,
    x: origen.x + (centro + (lado < 0 ? -l.x - l.ancho : l.x) - origen.x) * k,
    y: origen.y + (suelo - l.arriba) * k,
    ancho: l.ancho * k,
    alto: (l.arriba + l.abajo) * k
  }));
}

/** El trozo de la lámina de un altavoz que lleva el rótulo de su cajón: cada uno, el suyo, para que se lean los dos. */
export function cajaDelRotulo(mueble, { reves, x, y, ancho, alto }) {
  const { rotulo: r } = mueble.sala.genelec;
  return { x: x + (reves ? 1 - r.x - r.ancho : r.x) * ancho, y: y + r.y * alto, ancho: r.ancho * ancho, alto: r.alto * alto };
}

/**
 * Lo que tiene que caber al alejar del todo: el mueble hasta el suelo y los dos altavoces, centrado
 * en el mueble. `arriba` es lo que asoman por encima de él (a 0°, con el suelo más abajo, nada).
 */
export function cajaEntera(mueble) {
  const { origen, suelo, perspectiva: P, sala: { genelec: l } } = mueble;
  const k = P / (P - l.z);
  const arriba = Math.max(0, (l.alto - suelo) * k - origen.y);
  return { ancho: Math.max(mueble.anchoTotal, l.fuera * 2 * k), arriba, alto: arriba + mueble.altoConPie };
}

/**
 * El encuadre de entrada en una ventana apaisada, dictado por Carlos con el medidor del contador en su
 * móvil (764 × 360, 20-dic-2026), en las medidas del mueble a 67°: el armario empieza arriba en 0 y el
 * pie apoya en 2967. Algo de aire por encima, el pie cortado por debajo de los tiradores y los
 * altavoces casi enteros. De lado va centrado en el mueble.
 */
export const ENCUADRE_DE_ABRIR = Object.freeze({ arriba: -231, abajo: 2572, ancho: 5948 });

/**
 * Lo que se encuadra al abrir en el modo zoom, centrado y sin margen: apaisada, el de Carlos; de pie
 * manda el ancho del mueble (con los altavoces se quedaría en dos tercios), hasta donde apoya su pie y
 * con el margen de siempre.
 */
export function cajaDeAbrir(mueble, apaisada) {
  if (apaisada) {
    const { arriba, abajo, ancho } = ENCUADRE_DE_ABRIR;
    return { ancho, arriba, alto: abajo - arriba, margen: 1 };
  }
  return { ancho: mueble.anchoTotal, arriba: 0, alto: mueble.origen.y + mueble.suelo * mueble.ensanchePie, margen: 0.95 };
}

/** El y de pantalla del suelo a esa profundidad (v, desde la pared). */
export function filaDelSuelo(mueble, v) {
  const { w } = cajasDeLaSala(mueble);
  return mueble.origen.y + mueble.suelo / (w - v / mueble.perspectiva);
}

/**
 * La sala en HTML (modo Ventanas, y sin WebGL), mirada siempre desde el centro. La pared es la
 * misma; el suelo, simplificado: la moqueta sin perspectiva y sus sombras, por filas. Su caja es la
 * del mueble plano, y con la inclinación solo se estira hacia los ojos (transformSuelo).
 */
function reglasDeLaSala(mueble, ambito) {
  const { pared, sombra, k } = cajasDeLaSala(mueble);
  const { sala, perspectiva: P, origen } = mueble;
  const estira = mueble.suelo / mueble.sueloPlano;
  const arriba = origen.y + mueble.sueloPlano * k;
  const alto = mueble.sueloPlano * (P / (P - sala.cerca) - k);
  // La sombra del mueble, en la caja sin estirar; la mancha ocupa la mitad central de su imagen
  const fila = (v) => (filaDelSuelo(mueble, v) - origen.y) / estira + origen.y - arriba;
  const [y0, y1] = [fila(sombra.v), fila(sombra.v + sombra.alto)];
  const anchoSombra = sombra.ancho * mueble.ensanchePie;
  const junta = sala.junta * k;
  // El mosaico lleva la junta en el centro
  const primera = origen.x + sala.primera * k - junta / 2 - pared.x;
  const t = transformSuelo(mueble);
  // Los altavoces: su caja es la del mueble plano, y suben y bajan con el suelo
  const altavoces = cajasDeLosGenelec({ ...mueble, suelo: mueble.sueloPlano });
  const suben = transformesGenelec(mueble);
  return [
    `${ambito} > .mueble-sala-pared { left: ${fmt(pared.x)}px; top: ${fmt(pared.y)}px; width: ${fmt(pared.ancho)}px; height: ${fmt(pared.alto)}px;`
    + ` background-size: 100% 100%, ${fmt(junta)}px ${fmt(junta / 8)}px; background-position: 0 0, ${fmt(primera)}px 0; }`,
    `${ambito} > .mueble-sala-suelo { left: ${fmt(pared.x)}px; top: ${fmt(arriba)}px; width: ${fmt(pared.ancho)}px; height: ${fmt(alto)}px;`
    + ` background-size: ${fmt(anchoSombra * 2)}px ${fmt((y1 - y0) * 2)}px, 100% 100%, ${fmt(sala.moqueta)}px ${fmt(sala.moqueta)}px;`
    + ` background-position: ${fmt(origen.x - anchoSombra - pared.x)}px ${fmt(y0 - (y1 - y0) / 2)}px, 0 0, 0 0;`
    + ` transform-origin: 0px ${fmt(origen.y - arriba)}px; transform: ${t}; }`,
    ...altavoces.map((c, i) => `${ambito} > .mueble-sala-genelec-${i} { left: ${fmt(c.x)}px; top: ${fmt(c.y)}px; width: ${fmt(c.ancho)}px; height: ${fmt(c.alto)}px;`
      + ` transform: ${suben[i]}; }`)
  ];
}

const transformSuelo = (mueble) => `scaleY(${fmt6(mueble.suelo / mueble.sueloPlano)})`;

/** El de la izquierda y el de la derecha, desde su sitio en el mueble plano. */
function transformesGenelec(mueble) {
  const { perspectiva: P, sala: { genelec: l } } = mueble;
  const sube = `translateY(${fmt((mueble.suelo - mueble.sueloPlano) * P / (P - l.z))}px)`;
  return [`${sube} scaleX(-1)`, `${sube} scaleX(1)`];
}

/**
 * La fila del pupitre desplegado (v, desde su borde de atrás) que cae en la
 * fila de pantalla yp (desde el borde de atrás, ya proyectada). Es la inversa
 * en vertical de proyectarPupitre: con ella se pinta la perspectiva fila a
 * fila en un lienzo plano (ui/pupitreLienzo.js).
 */
export function filaDelPupitre(mueble, yp) {
  const a = mueble.inclinacion * RAD;
  const P = mueble.perspectiva;
  return (yp * P) / (P * Math.cos(a) + yp * Math.sin(a));
}

/** Cuánto se agranda en horizontal (hacia origen.x) la fila v del pupitre. */
export function escalaDeFila(mueble, v) {
  const a = mueble.inclinacion * RAD;
  return mueble.perspectiva / (mueble.perspectiva - v * Math.sin(a));
}

/** La caja (alineada con los ejes) que ocupa en pantalla un hueco o una pieza, ya proyectados. */
export function cajaProyectada(mueble, r) {
  const esq = esquinasProyectadas(mueble, r);
  const xs = esq.map(p => p.x);
  const ys = esq.map(p => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, ancho: Math.max(...xs) - x, alto: Math.max(...ys) - y };
}

/**
 * Dónde cae en pantalla (a escala 1, en coordenadas del mueble) un punto del
 * pupitre desplegado. Es la misma cuenta que hace el navegador con
 * transformPupitre(), y sirve para los tests y para saber qué ocupa el pupitre.
 */
export function proyectarPupitre(mueble, x, y) {
  const a = mueble.inclinacion * RAD;
  const v = y - mueble.origen.y;
  const z = v * Math.sin(a);
  const s = mueble.perspectiva / (mueble.perspectiva - z);
  return {
    x: mueble.origen.x + (x - mueble.origen.x) * s,
    y: mueble.origen.y + v * Math.cos(a) * s
  };
}

/**
 * Lleva un punto de la vista general (en coordenadas del mueble, ya
 * proyectado) del mueble `a` al mueble `b`, que solo difieren en la
 * inclinación, en el margen y en desde dónde se mira: el mismo sitio del instrumento —un mando del
 * armario, un pin del pupitre, el cuero del reposabrazos— en las dos. Sirve
 * para que, mientras el modo zoom aplana el pupitre, no se mueva lo que está
 * bajo el dedo o el puntero.
 */
export function trasladarPunto(a, b, x, y) {
  const dx = b.margenX - a.margenX;
  if (y <= a.yPupitre) {
    const c = a.margenX + a.ancho / 2;
    // El armario no se inclina: solo el margen. Y la regleta, además, se viene a su plano
    if (y < a.yPupitre + (a.yRegleta - a.yPupitre) * a.encogeRegleta) return { x: x + dx, y };
    const k = b.encogeRegleta / a.encogeRegleta;
    return { x: c + (x - c) * k + dx, y: a.yPupitre + (y - a.yPupitre) * k };
  }
  // En el teclado (lo que no tapa el reposabrazos): el mismo sitio de su caja
  const ca = cajaDelTeclado(a);
  const borde = cajaColgada(a, 'reposabrazos');
  if (x >= ca.x && x <= ca.x + ca.ancho && y >= Math.max(ca.y, borde.y + borde.alto) && y <= ca.y + ca.alto) {
    const cb = cajaDelTeclado(b);
    return { x: cb.x + (x - ca.x) * cb.ancho / ca.ancho, y: cb.y + (y - ca.y) * cb.alto / ca.alto };
  }
  const yFrenteA = a.origen.y + a.altoPupitre * Math.cos(a.inclinacion * RAD) * a.ensanche;
  if (y < yFrenteA) {
    // En el pupitre: la fila desplegada y el punto sin el ensanche de su fila
    const v = Math.min(a.altoPupitre, Math.max(0, filaDelPupitre(a, y - a.origen.y)));
    const xDesplegado = a.origen.x + (x - a.origen.x) / escalaDeFila(a, v);
    return proyectarPupitre(b, xDesplegado + dx, b.origen.y + v);
  }
  // Por debajo (el reposabrazos y lo que haya después): cuelga del borde de delante, agrandado k
  const yFrenteB = b.origen.y + b.altoPupitre * Math.cos(b.inclinacion * RAD) * b.ensanche;
  const xSin = a.origen.x + (x - a.origen.x) / a.ensanche + dx;
  const ySin = (y - yFrenteA) / a.ensanche;
  return { x: b.origen.x + (xSin - b.origen.x) * b.ensanche, y: yFrenteB + ySin * b.ensanche };
}

/** Frente a qué x del mueble está el centro de la ventana: ahí se pone quien mira. */
export function miraDeLaVista({ x, s, w }) {
  return (w / 2 - x) / s;
}

/**
 * El desplazamiento con el que el punto bajo el dedo (`ancla`, px de la ventana) no se mueve al
 * pasar del mueble `de` al que da `hacia(mira)`. Desde dónde se mira depende del desplazamiento, y
 * el desplazamiento, de desde dónde se mira: cada vuelta divide el error por ocho o más.
 * @param {ReturnType<typeof calcularMueble>} de
 * @param {(mira: number|null) => ReturnType<typeof calcularMueble>} hacia
 * @param {{x:number, y:number}} ancla
 * @param {{s:number, x:number, y:number, w:number}} vista
 * @param {boolean} sigueLaMirada si quien mira va con la vista; si no, está en el centro
 * @returns {{x:number, y:number}}
 */
export function desplazamientoAnclado(de, hacia, ancla, vista, sigueLaMirada) {
  let { x, y } = vista;
  const antes = { x: (ancla.x - vista.x) / vista.s, y: (ancla.y - vista.y) / vista.s };
  for (let i = 0; i < (sigueLaMirada ? 5 : 1); i++) {
    const b = hacia(sigueLaMirada ? miraDeLaVista({ ...vista, x }) : null);
    const p = trasladarPunto(de, b, antes.x, antes.y);
    x = ancla.x - p.x * vista.s;
    y = ancla.y - p.y * vista.s;
  }
  return { x, y };
}

/**
 * El aplanado del modo zoom no sigue a la escala paso a paso: el mueble está en
 * perspectiva o plano, y al cruzar un umbral pasa de un estado al otro con una
 * animación por tiempo que siempre llega al final (nunca se queda a medias).
 * Los dos umbrales, en veces la escala con la que cabe el mueble entero, dejan
 * entre medias una banda de histéresis: al ampliar se aplana al pasar de
 * `aplanar`, y al alejar no vuelve a la perspectiva hasta bajar de `volver`;
 * así, un pellizco que tiembla junto al umbral no lo hace ir y venir.
 */
export const APLANADO = Object.freeze({ aplanar: 1.3, volver: 1.12, duracionMs: 360, pasos: 12, pasosDeViaje: 36 });

/**
 * ¿Plano o en perspectiva, para esta escala? `relativa` = 1 con todo a la
 * vista; `planoAntes`, el estado de ahora (en la banda de histéresis se queda).
 */
export function planoSegunEscala(relativa, planoAntes, { aplanar = APLANADO.aplanar, volver = APLANADO.volver } = {}) {
  const r = Number(relativa);
  if (!Number.isFinite(r)) return !!planoAntes;
  if (r >= aplanar) return true;
  if (r <= volver) return false;
  return !!planoAntes;
}

/** La curva de la animación del aplanado: arranca y llega suave (cúbica de entrada y salida). */
export function suavizarAplanado(p) {
  const x = Math.min(1, Math.max(0, Number(p) || 0));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Los fotogramas clave de la animación del aplanado, de `desde` a `hasta`:
 * (con su curva de siempre, o en un viaje de la vista con la del viaje)
 * `pasos` + 1 puntos repartidos en el tiempo (offset de 0 a 1) con el aplanado
 * de la curva en cada uno. Entre dos claves el navegador interpola en línea
 * recta, igual que aplanadoEnCurso(), así que lo que corre en el compositor y
 * lo que calcula la navegación para el punto bajo el dedo van a la par.
 */
export function clavesAplanado(desde, hasta, pasos = APLANADO.pasos, curva = suavizarAplanado) {
  const n = Math.max(1, Math.round(pasos));
  return Array.from({ length: n + 1 }, (_, i) => ({
    offset: i / n,
    aplanado: desde + (hasta - desde) * curva(i / n)
  }));
}

/** El aplanado a una fracción `p` del tiempo de la animación (lineal entre las claves). */
export function aplanadoEnCurso(desde, hasta, p, pasos = APLANADO.pasos, curva = suavizarAplanado) {
  const n = Math.max(1, Math.round(pasos));
  const x = Math.min(1, Math.max(0, Number(p) || 0)) * n;
  const i = Math.min(n - 1, Math.floor(x));
  const a = curva(i / n);
  const b = curva((i + 1) / n);
  return desde + (hasta - desde) * (a + (b - a) * (x - i));
}

/**
 * Lo que se mueve al aplanar, en un mueble dado: la transformación de cada
 * panel de la regleta y del pupitre, de su fondo, del reposabrazos, del pie, del suelo de la sala y de los altavoces, siempre con la misma
 * lista de funciones (también a 0°), para animarlas en el compositor. Lo demás
 * (cajas, orígenes, el armario) no cambia con el aplanado del modo zoom.
 */
export function posturaAplanado(mueble) {
  const paneles = {};
  for (const [id, h] of Object.entries(mueble.huecos)) {
    if (h.plano) paneles[id] = mueble.transformRegleta(id, { siempre: true }).transform;
    if (h.pupitre) paneles[id] = mueble.transformPupitre(h.x, h.y, h.ancho / mueble.panel, { siempre3d: true }).transform;
  }
  const pu = mueble.piezas.pupitre;
  return {
    paneles,
    fondoPupitre: mueble.transformPupitre(pu.x, pu.y, 1, { siempre3d: true }).transform,
    reposabrazos: mueble.transformReposabrazosPlano({ siempre: true }).transform,
    pie: mueble.transformPie({ siempre: true }).transform,
    sueloDeLaSala: transformSuelo(mueble),
    genelec: transformesGenelec(mueble)
  };
}

/** Las cuatro esquinas proyectadas de un hueco o pieza: [arriba-izq, arriba-der, abajo-der, abajo-izq]. */
export function esquinasProyectadas(mueble, r) {
  const esq = [[r.x, r.y], [r.x + r.ancho, r.y], [r.x + r.ancho, r.y + r.alto], [r.x, r.y + r.alto]];
  if (!r.pupitre) return esq.map(([x, y]) => ({ x, y }));
  return esq.map(([x, y]) => proyectarPupitre(mueble, x, y));
}

/**
 * Hoja de estilos de la vista de mueble: coloca cada panel (y su hueco cuando
 * está desplegado, `#pip-placeholder-<id>`) y le pone la perspectiva si va en
 * el pupitre. Se regenera al cambiar la inclinación.
 * @param {ReturnType<typeof calcularMueble>} mueble
 * @param {string} [ambito] selector que limita las reglas a la vista de mueble
 * @param {Object} [opciones]
 * @param {number} [opciones.alto] alto de la vista, si ha de caber más que este mueble (el
 *   mueble plano, mientras el modo zoom lo aplana: la caja no cambia en cada fotograma)
 */
export function cssDelMueble(mueble, ambito = 'body.vista-mueble #viewportInner', { alto } = {}) {
  const reglas = [
    `${ambito} { width: ${fmt(mueble.anchoTotal)}px; height: ${fmt(Math.max(mueble.altoTotal, alto || 0))}px; }`
  ];
  for (const [id, h] of Object.entries(mueble.huecos)) {
    if (h.plano) {
      const t = mueble.transformRegleta(id);
      reglas.push(`${ambito} > #${id}, ${ambito} > #pip-placeholder-${id} { left: ${fmt(h.plano.x)}px; top: ${fmt(h.plano.y)}px;`
        + ` transform-origin: ${t.origin}; transform: ${t.transform}; }`);
      continue;
    }
    if (!h.pupitre) {
      reglas.push(`${ambito} > #${id}, ${ambito} > #pip-placeholder-${id} { left: ${fmt(h.x)}px; top: ${fmt(h.y)}px; }`);
      continue;
    }
    // Vivo (mientras no tiene su instantánea en el lienzo): en perspectiva
    const t = mueble.transformPupitre(h.x, h.y, h.ancho / mueble.panel);
    reglas.push(
      `${ambito} > #${id} { left: ${fmt(h.x)}px; top: ${fmt(h.y)}px;`
      + ` transform-origin: ${t.origin}; transform: ${t.transform}; }`
    );
    // Ya en el lienzo, o desplegado (su hueco): invisible, plano, en la caja de
    // su trapecio. Recibe el toque y da el rectángulo de donde sale la PiP.
    const c = cajaProyectada(mueble, h);
    const plano = `left: ${fmt(c.x)}px; top: ${fmt(c.y)}px; transform-origin: 0 0;`
      + ` transform: scale(${fmt6(c.ancho / mueble.panel)}, ${fmt6(c.alto / mueble.panel)}); }`;
    reglas.push(`${ambito} > #${id}.en-lienzo { ${plano}`);
    reglas.push(`${ambito} > #pip-placeholder-${id} { ${plano}`);
    // El nombre del panel en su hueco lo pinta el lienzo, en perspectiva
    reglas.push(`${ambito} > #pip-placeholder-${id} .pip-placeholder__title { visibility: hidden; }`);
  }
  reglas.push(...reglasDeLaSala(mueble, ambito));
  // El velo de la luz del armario: encima de su imagen y de los paneles 1-4
  const ar = mueble.piezas.armario;
  reglas.push(`${ambito} > .mueble-luz { left: ${fmt(ar.x)}px; top: ${fmt(ar.y)}px; width: ${fmt(ar.ancho)}px; height: ${fmt(ar.alto)}px; }`);
  for (const [nombre, pz] of Object.entries(mueble.piezas)) {
    let caja = pz;
    let t = null;
    // El pupitre es un lienzo con la perspectiva ya pintada: ocupa su caja proyectada
    if (nombre === 'pupitre') caja = cajaProyectada(mueble, pz);
    if (nombre === 'reposabrazos') t = mueble.transformReposabrazosPlano();
    if (nombre === 'pie') t = mueble.transformPie();
    if (nombre === 'teclado') caja = cajaDelTeclado(mueble);
    reglas.push(
      `${ambito} > .mueble-${nombre} { left: ${fmt(caja.x)}px; top: ${fmt(caja.y)}px; width: ${fmt(caja.ancho)}px; height: ${fmt(caja.alto)}px;`
      + (t ? ` transform-origin: ${t.origin}; transform: ${t.transform};` : '')
      + ' }'
    );
  }
  // El fondo del pupitre en SVG (modo zoom; en el modo PiP no se ve): plano, desplegado, y con
  // la misma perspectiva que sus paneles vivos, para que se incline y se aplane con ellos
  const pu = mueble.piezas.pupitre;
  const tp = mueble.transformPupitre(pu.x, pu.y);
  reglas.push(
    `${ambito} > .mueble-pupitre-svg { left: ${fmt(pu.x)}px; top: ${fmt(pu.y)}px; width: ${fmt(pu.ancho)}px; height: ${fmt(pu.alto)}px;`
    + ` transform-origin: ${tp.origin}; transform: ${tp.transform}; }`
  );
  return reglas.join('\n');
}

/**
 * Tamaño y sitio de un panel desplegado desde el mueble: centrado, lo más
 * grande que quepa con su marco y un margen, sin pasar de `escalaMax`, y con su
 * forma (`alto`: los de la regleta son anchos y bajos).
 * @param {{ancho:number, alto:number}} ventana tamaño de la ventana (CSS px)
 * @param {{izq:number, der:number, arriba:number, abajo:number}} marco lo que ocupa el marco por fuera
 * @returns {{x:number, y:number, width:number, height:number, scale:number}}
 */
export function tamanoDesplegado(ventana, marco, { panel = 760, alto: altoPanel = panel, margen = 16, escalaMax = 1.4, minimo = 150 } = {}) {
  const libreAncho = ventana.ancho - marco.izq - marco.der - margen * 2;
  const libreAlto = ventana.alto - marco.arriba - marco.abajo - margen * 2;
  const forma = altoPanel / panel;
  const width = Math.max(minimo, Math.floor(Math.min(libreAncho, libreAlto / forma, panel * escalaMax)));
  const height = Math.round(width * forma);
  const x = Math.round(marco.izq + (ventana.ancho - marco.izq - marco.der - width) / 2);
  const y = Math.round(marco.arriba + (ventana.alto - marco.arriba - marco.abajo - height) / 2);
  return { x, y, width, height, scale: width / panel };
}

function fmt6(v) {
  return (Math.round(v * 1e6) / 1e6).toString();
}

function fmt(v) {
  const s = (Math.round(v * 1000) / 1000).toString();
  return s === '-0' ? '0' : s;
}
