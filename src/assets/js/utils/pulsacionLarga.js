/**
 * La pulsación larga: el dedo lleva un rato quieto, y se abre un menú.
 *
 * El navegador retiene los movimientos del dedo hasta que pinta. Si la página está
 * parada justo tras el toque, el reloj vence antes de que se sepa que el dedo ya se
 * está moviendo, y se abriría el menú en mitad de un arrastre. Por eso, vencido el
 * plazo, se dejan pasar unos fotogramas: los movimientos retenidos, que son los que
 * la cancelan, llegan justo después del primero (design/zoom-general/ESTUDIO.md).
 */

/** Los fotogramas que se dejan pasar tras el plazo: 50 ms si la página va bien. */
export const FOTOGRAMAS = 3;

/**
 * @param {number} ms cuánto hay que mantener el dedo
 * @param {() => void} alCumplirse
 * @returns {() => void} la cancela (el dedo se mueve, se levanta o entra otro)
 */
export function pulsacionLarga(ms, alCumplirse) {
  let fotograma = null;
  let faltan = FOTOGRAMAS;
  const pasar = () => {
    if (faltan-- > 0) fotograma = requestAnimationFrame(pasar);
    else alCumplirse();
  };
  const reloj = setTimeout(pasar, ms);
  return () => {
    clearTimeout(reloj);
    if (fotograma !== null) cancelAnimationFrame(fotograma);
  };
}
