/**
 * Lo que tardan los mandos en llegar a su sitio al moverlos a mano, en un solo sitio para todos los módulos que se
 * suavizan con `setParamSmooth`, y para los que lo hacen en su worklet (eco, slew, seguidor y niveles de las envolventes),
 * que lo reciben en sus opciones: constante de tiempo en segundos, 63 % del camino. Con 15 ms, el 99 % a los 69.
 *
 * Es para la mano (y para lo que mueve un mando por ella: MIDI, OSC, la sala). Al cargar un patch se pone de golpe
 * (utils/deGolpe.js); al deshacer, en un paso de un tutorial o al reiniciar, al momento, con un fundido de 5 ms en los
 * niveles (`alMomento`, allí mismo); y la tensión de la matriz no pasa por aquí. Los osciladores llevan una recta en su worklet
 * (`MANDO_S`); de dónde sale el número, en design/coste/LEEME.md.
 */
export const SUAVIZADO_MANDO_S = 0.015;

/** Valores más separados que esto (s) ya no son el mismo gesto. */
const MISMO_GESTO_S = 0.12;
/** Parte del hueco entre dos valores que dura la constante cuando llegan despacio. */
const PARTE_DEL_HUECO = 0.5;

/**
 * La constante, para un mando que da nota (el corte de un filtro que oscila). Si los valores llegan despacio, como con
 * un MIDI girado poco a poco, con 15 ms se pararía en cada uno y se oiría la escalera: se alarga según lo que haya
 * tardado el último. Un valor suelto, o arrastrando con el ratón, siguen en los 15.
 * @param {() => number} [reloj] - en ms
 * @returns {() => number} La constante del valor que llega ahora (s)
 */
export function suavizadoSegunLlegan(reloj = () => performance.now()) {
  let antes = -Infinity;
  return () => {
    const ahora = reloj();
    const hueco = (ahora - antes) / 1000;
    antes = ahora;
    return hueco <= MISMO_GESTO_S ? Math.max(SUAVIZADO_MANDO_S, PARTE_DEL_HUECO * hueco) : SUAVIZADO_MANDO_S;
  };
}
