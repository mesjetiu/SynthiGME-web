/**
 * El gesto «atrás» de Android en la app instalada.
 *
 * Sin historial, «atrás» termina la app, y con ella el sonido y la sala. Una
 * entrada propia en el historial recoge el primer «atrás»: cierra lo que haya
 * abierto y avisa de que el siguiente sale. Al volver a tocar la pantalla se pone
 * otra vez.
 *
 * Solo en la app instalada: en una pestaña normal, «atrás» es del navegador.
 *
 * @module navigation/atras
 */

const MARCA = 'synthAtras';

/** @returns {boolean} Instalada en Android (con la barra del navegador, no) */
export function instaladaEnAndroid() {
  return /Android/i.test(navigator.userAgent || '')
    && ['standalone', 'fullscreen'].some(modo => window.matchMedia?.(`(display-mode: ${modo})`).matches)
    // Una pestaña a pantalla completa también casa con «fullscreen»
    && !document.fullscreenElement;
}

/**
 * @param {() => void} alIrAtras - Qué hacer con el «atrás» recogido
 */
export function recogerAtras(alIrAtras) {
  if (!instaladaEnAndroid()) return;

  // Tras recargar (una actualización) se sigue sobre la entrada ya puesta
  let puesta = Boolean(history.state?.[MARCA]);

  // Al tocar, no al abrir: Chrome se salta las entradas puestas sin que nadie toque
  const poner = () => {
    if (puesta) return;
    history.pushState({ [MARCA]: true }, '');
    puesta = true;
  };
  document.addEventListener('pointerup', poner, true);
  document.addEventListener('keydown', poner, true);

  window.addEventListener('popstate', () => {
    if (!puesta || history.state?.[MARCA]) return;
    puesta = false;
    alIrAtras();
  });
}
