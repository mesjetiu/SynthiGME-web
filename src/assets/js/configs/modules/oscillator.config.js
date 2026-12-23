// ═══════════════════════════════════════════════════════════════════════════
// Osciladores (panel 3, módulos 1 a 12)
// ═══════════════════════════════════════════════════════════════════════════
//
// Aquí solo están los mandos: de dónde a dónde van, dónde empiezan y cuánto hay
// que arrastrar. Lo que hace cada posición (Hz, ciclo, ganancia, voltios) sale de
// los planos y está en utils/osciladorD100.js; las ondas, en
// worklets/synthOscillator.worklet.js; y de qué página viene cada número, en
// module_research/oscillators/comprobacion_2026-12.md.
//
// Los doce osciladores son iguales. Si hiciera falta que uno arrancara distinto:
//   oscillators: { 3: { knobs: { frequency: { initial: 8 } } } }

const nivel = {
  min: 0,
  max: 1,
  initial: 0,
  pixelsForFullRange: 900
};

export default {
  schemaVersion: 2,

  defaults: {
    knobs: {
      pulseLevel: { ...nivel },
      // La cuadrada está en 5,5; por debajo de 2,5 y por encima de 8,5 no hay onda
      pulseWidth: { min: 0, max: 1, initial: 0.55, pixelsForFullRange: 900 },
      sineLevel: { ...nivel },
      // 0,5 es el seno; a los lados se deforma y se apaga
      sineSymmetry: { min: 0, max: 1, initial: 0.5, pixelsForFullRange: 900 },
      triangleLevel: { ...nivel },
      sawtoothLevel: { ...nivel },
      frequency: {
        min: 0,
        max: 10,
        initial: 6,                // 250 Hz: la posición de ajuste del manual
        pixelsForFullRange: 10000, // milésimas de dial por píxel
        scaleDecimals: 3
      }
    },

    switches: {
      range: { initial: 'hi' }
    },

    audio: {
      pulseHarmonics: 32,          // solo para modules/pulse.js
      smoothingTime: 0.01,         // s, al mover niveles, ancho y forma
      frequencyRampTime: 0.2       // s, al girar el mando de frecuencia
    }
  },

  oscillators: {}
};
