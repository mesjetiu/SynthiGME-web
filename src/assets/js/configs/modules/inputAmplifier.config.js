// ═══════════════════════════════════════════════════════════════════════════
// INPUT AMPLIFIER CONFIG
// ═══════════════════════════════════════════════════════════════════════════
//
// Configuración de los 8 amplificadores de entrada del Synthi 100.
//
// Planos D100-12 C1 (esquema) y D100-12 W1/1 (cableado): entrada diferencial
// ×1, LEVEL de 10K LOG y ×3,55 detrás. La misma placa que los retornos
// externos, y la misma normalización: con el mando al tope, ganancia 1.
// Análisis: module_research/treatment_sends/NOTAS.md
//
// ═══════════════════════════════════════════════════════════════════════════

export default {
  schemaVersion: 1,
  
  // Número de canales de entrada
  count: 8,
  
  // ─────────────────────────────────────────────────────────────────────────
  // CONFIGURACIÓN DE KNOBS
  // ─────────────────────────────────────────────────────────────────────────
  
  knobs: {
    level: {
      min: 0,
      max: 10,
      initial: 0,           // Empiezan en silencio
      curve: 'log',         // 10K LOG
      pixelsForFullRange: 900  // Alta resolución (6× para mayor precisión)
    }
  },
  
  // ─────────────────────────────────────────────────────────────────────────
  // PARÁMETROS DE AUDIO
  // ─────────────────────────────────────────────────────────────────────────
  
  audio: {
    levelLogBase: 100,         // Curva del 10K LOG: a 5, −21 dB
    levelSmoothingTime: 0.03   // Tiempo de suavizado para evitar clicks
  }
};
