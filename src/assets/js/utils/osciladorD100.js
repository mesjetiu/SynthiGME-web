/**
 * El oscilador del Synthi 100 de 1982, sacado de sus planos.
 *
 * D100-02 C1 (esquema) y D100-02 W (mandos), manual técnico, PDF 31 y 83; ajuste,
 * PDF 4 y 5; ecuaciones del chip, hoja de datos del CEM 3340. Las cuentas, paso
 * a paso: module_research/oscillators/comprobacion_2026-12.md.
 *
 * Los doce son iguales (PC-02 en las doce ranuras del bastidor, PDF 27).
 * Las posiciones de mando van de 0 a 10 aquí; las tensiones, en voltios de
 * entrada por 100K, que es como suman los pines: 1 V, una octava.
 */

/** Mando de frecuencia: potenciómetro de diez vueltas entre −12 y +12 V, por R22 (150K). */
export const OCTAVAS_POR_UNIDAD_DE_DIAL = (24 / 10) * (100 / 150);   // 1,6

/** Con la nota más grave (0 V) y el mando a 6, 250 Hz: PDF 5, corregido a mano sobre «mid-way, 261». */
export const DIAL_DE_AJUSTE = 6;
export const FRECUENCIA_DE_AJUSTE = 250;

/**
 * Lo más lento que va: con corriente nula o negativa en la entrada, el
 * multiplicador ya no baja más (hoja del CEM 3340).
 *   I_REF = 12 V / R15 (1M5) = 8 µA;  V_B = 22·V_T·R17/R10 (1K82 / 5K62)
 *   f = 3·I / (2·Vcc·C)  con C8 = 1 nF (HI) o C9 = 10 nF (LO)
 */
const F_REF_HI = (3 * (12 / 1.5e6)) / (2 * 12 * 1e-9);                // 1000 Hz
export const SUELO_HI = F_REF_HI * Math.exp(-22 * 1.82 / 5.62);       // 0,8 Hz
export const SUELO_LO = SUELO_HI / 10;                                // un ciclo cada 12 s

/** Lo más rápido: el chip no da más de 570 µA (típico) para cargar C8 o C9. */
export const TECHO_HI = (3 * 570e-6) / (2 * 12 * 1e-9);               // 71 kHz
export const TECHO_LO = TECHO_HI / 10;

/** Tensión en la entrada, con el mando a 6 y en HI, para que dé 250 Hz. */
const V_AJUSTE = Math.log2(FRECUENCIA_DE_AJUSTE / SUELO_HI);          // 8,28 V
/** Lo que pone VR3 por R20 (150K) en HI y por R21 (680K) en LO. */
const V_VR3_HI = V_AJUSTE - (DIAL_DE_AJUSTE - 5) * OCTAVAS_POR_UNIDAD_DE_DIAL;
const V_VR3_LO = V_VR3_HI * 150 / 680;

/** Suelo y techo de un margen. */
export function limitesDeFrecuencia(rangeLow) {
  return rangeLow ? { min: SUELO_LO, max: TECHO_LO } : { min: SUELO_HI, max: TECHO_HI };
}

/**
 * Hz que pide el mando más la tensión que llegue, SIN suelo ni techo: el suelo
 * es de la suma, y quien suma la tensión de la matriz es el worklet.
 */
export function frecuenciaPedida(dial, { rangeLow = false, cvVoltage = 0 } = {}) {
  const v = (rangeLow ? V_VR3_LO : V_VR3_HI) + (dial - 5) * OCTAVAS_POR_UNIDAD_DE_DIAL + cvVoltage;
  return (rangeLow ? SUELO_LO : SUELO_HI) * Math.pow(2, v);
}

/** Posición del mando para una frecuencia, sin recortar a 0-10. */
export function dialParaFrecuencia(hz, rangeLow = false) {
  const v = Math.log2(hz / (rangeLow ? SUELO_LO : SUELO_HI));
  return 5 + (v - (rangeLow ? V_VR3_LO : V_VR3_HI)) / OCTAVAS_POR_UNIDAD_DE_DIAL;
}

/**
 * Fracción del ciclo que el pulso está arriba, según el mando (0-10). Por debajo
 * de 0 o por encima de 1 no hay onda, solo continua: los dos extremos del
 * recorrido (Handbook, PDF 25, fig. 5: «no AC output»). Va sin recortar porque la
 * tensión de la matriz se suma antes: 1 V, un cuarto de ciclo.
 *   IC 1: −(100/180)·V_mando − (100/1200)·12 V;  CEM 3340: 0 a Vcc/3 = 4 V, 0 a 100 %
 */
export function cicloDelPulso(dial) {
  const vMando = -12 * (1 - dial / 10);
  const vPwm = -(100 / 180) * vMando - (100 / 1200) * 12;
  return 1 - vPwm / 4;
}

/** Posición del mando para un ciclo: la inversa. */
export function dialParaCiclo(ciclo) {
  return 10 * (1 - (((1 - ciclo) * 4 + 1) * 1.8) / 12);
}

/** Mandos de nivel: 10K LOG (D100-02 W), con la misma curva que los demás de la casa. */
export const BASE_LOG_NIVEL = 100;

/** Voltios de pico a pico de cada onda con su nivel a tope. */
export const VPP_SENO = 2 * 4.056 * Math.tanh(1.4);  // OTA: 86 µA × R51 (47K)
export const VPP_SIERRA = 8;                         // 2/3 de Vcc
export const VPP_TRIANGULO = 4 * (1 + 10 / 10 + 10 / 24);  // Vcc/3 por IC 4
export const VPP_PULSO = 8.18;                       // R35, R11, R12 y el propio mando

/** El seno: tope del OTA (V), cuánto lo sobreexcita y lo que desplaza Sine Shape (worklets/synthOscillator.worklet.js). */
const SENO = { tope: 4.056, k: 1.4, desplaza: 5 };

/**
 * Los voltios de cada onda en cada punto de su vuelta (`fase`, de 0 a 1), con el nivel a tope: las cuentas del worklet, sin lo
 * que redondea las esquinas para no pasarse de la frecuencia de muestreo. Para dibujarlas; las compara tests/ui/dibujosDeMandos.test.js.
 * @param {'seno'|'sierra'|'pulso'|'triangulo'} forma
 * @param {{ simetria?: number, ciclo?: number }} [mandos] Sine Shape, de 0 a 1, y la parte de la vuelta que el pulso está arriba
 * @returns {(fase: number) => number}
 */
export function ondaDelOscilador(forma, { simetria = 0.5, ciclo = 0.5 } = {}) {
  const triangulo = (fase) => (fase < 0.5 ? 1 - 4 * fase : 4 * fase - 3);
  switch (forma) {
    case 'seno': return (fase) => SENO.tope * Math.tanh(-SENO.k * triangulo(fase) - (simetria - 0.5) * 2 * SENO.desplaza);
    case 'sierra': return (fase) => VPP_SIERRA / 2 * (2 * fase - 1);
    case 'triangulo': return (fase) => VPP_TRIANGULO / 2 * triangulo(fase);
    default: {
      const w = Math.max(0, Math.min(1, ciclo));
      return (fase) => VPP_PULSO / 2 * ((fase + 0.5 + w / 2) % 1 < w ? 1 : -1);
    }
  }
}
