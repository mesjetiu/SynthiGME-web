// Mínimos de fps por navegador para `npm run perf:ui -- --comprobar` (scripts/perf/measure-ui.mjs).
//
// Para que una mejora de rendimiento no se pierda sin que nadie lo note: si un cambio hace que un
// escenario baje de su mínimo, la medida falla. Se fijaron con la matriz ligera y los fondos de las
// matrices como imagen (plan «Firefox fluido», ESTRATEGIA-PLATAFORMAS.md, 12-dic-2026), midiendo
// el código sin pantalla (headless, WEB=src: lo mismo que irá a docs/) en una máquina sin GPU, con la vista por defecto. Cada mínimo queda
// bastante por debajo de lo medido, con margen para el ruido entre pasadas; aun así, es una medida
// de esa clase de máquina: en otra, con GPU o más lenta, puede hacer falta ajustarlos.
//
// Los escenarios de reposo y de pan de la vista general están a 60 en los dos navegadores y no
// distinguen nada; los que cuentan son los de la PiP, que es donde Firefox iba a saltos.

export const MINIMOS = {
  // medido (dos pasadas): reposo 60, pip-pan-1 48–50, pip-zoom-1 18–19, pip-pan-5 58–60, pip-zoom-5 46–48
  chromium: {
    'idle-3s': 50,
    'pip-pan-panel-1': 35,
    'pip-zoom-panel-1': 12,
    'pip-pan-panel-5': 42,
    'pip-zoom-panel-5': 32
  },
  // medido (dos pasadas): reposo 60, pip-pan-1 52,5, pip-zoom-1 11–12,7, pip-pan-5 51–53, pip-zoom-5 11,3–12,8.
  // Antes de la matriz ligera, la PiP con la rueda iba a ~29–33 en Firefox: el mínimo de 40 lo
  // detecta. El zoom con la rueda dentro de la PiP va igual de lento en los dos navegadores sin GPU
  // (re-rasteriza a cada paso); su mínimo solo vigila que no se hunda.
  firefox: {
    'idle-3s': 50,
    'pip-pan-panel-1': 40,
    'pip-zoom-panel-1': 7,
    'pip-pan-panel-5': 40,
    'pip-zoom-panel-5': 7
  }
};

/**
 * Escenarios de un navegador por debajo de su mínimo.
 * @param {string} navegador - 'chromium' | 'firefox'
 * @param {Record<string, number>} fps - fps medidos por escenario
 * @param {Record<string, Record<string, number>>} [minimos]
 * @returns {{escenario: string, fps: number|null, minimo: number}[]} vacío si todo está bien; un
 *   escenario con mínimo que no se midió cuenta como fallo (fps null).
 */
export function comprobarMinimos(navegador, fps, minimos = MINIMOS) {
  const tabla = minimos[navegador];
  if (!tabla) return [];
  return Object.entries(tabla)
    .filter(([escenario, minimo]) => !(Number.isFinite(fps[escenario]) && fps[escenario] >= minimo))
    .map(([escenario, minimo]) => ({
      escenario,
      fps: Number.isFinite(fps[escenario]) ? fps[escenario] : null,
      minimo
    }));
}
