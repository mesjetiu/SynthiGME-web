// ═══════════════════════════════════════════════════════════════════════════
// LOS OCHO CANALES DE SALIDA
// ═══════════════════════════════════════════════════════════════════════════
//
// Planos de Datanomics, 1982: D100-08 C1 y W1 (VCA doble CEM 3330, filtro y
// salida), D100-20 C1 y W1 (panorama), D100-13 C1 y W1 (medidores).
// El circuito, resuelto aparte: design/salidas/circuito.mjs
// La comprobación entera: module_research/output_channels/comprobacion_2026-12.md
//
// ═══════════════════════════════════════════════════════════════════════════

export default {
  schemaVersion: 2,  // Incrementado por cambio de escala del fader (0-1 → 0-10)
  
  // Número de canales
  count: 8,
  
  // ─────────────────────────────────────────────────────────────────────────
  // CONFIGURACIÓN DE KNOBS
  // ─────────────────────────────────────────────────────────────────────────
  
  knobs: {
    // ───────────────────────────────────────────────────────────────────
    // Knob FILTER - Control de filtro LP/HP (escala dial -5 a 5)
    // ───────────────────────────────────────────────────────────────────
    // Escala dial Synthi 100 (-5 a 5):
    //   -5: paso bajo (−3 dB hacia 700 Hz)
    //    0: el centro, casi plano: 1,5 dB más de graves, y −2 dB arriba del todo
    //   +5: paso alto (−3 dB hacia 1 kHz)
    // ───────────────────────────────────────────────────────────────────
    filter: {
      min: -5,
      max: 5,
      initial: 0,           // Centro
      curve: 'linear',
      pixelsForFullRange: 900  // Alta resolución (6× default)
    },
    
    // ───────────────────────────────────────────────────────────────────
    // Knob PAN - Control de paneo estéreo
    // ───────────────────────────────────────────────────────────────────
    // Rango bipolar -1 a +1:
    //   -1: Full izquierda
    //    0: Centro
    //   +1: Full derecha
    //
    // Afecta tanto al routing legacy como a los stereo buses.
    // ───────────────────────────────────────────────────────────────────
    pan: {
      min: -1,
      max: 1,
      initial: 0,           // Centro por defecto
      curve: 'linear',
      pixelsForFullRange: 900  // Alta resolución (6× default)
    }
  },
  
  // ─────────────────────────────────────────────────────────────────────────
  // CONFIGURACIÓN DE FADERS
  // ─────────────────────────────────────────────────────────────────────────
  
  faders: {
    // ───────────────────────────────────────────────────────────────────
    // Fader LEVEL - Control de nivel de salida (escala 0-10)
    // ───────────────────────────────────────────────────────────────────
    // El fader usa escala 0-10 como el dial físico del Synthi 100. No lleva
    // audio: es la tensión de control del VCA, de −12 V (abajo) a 0 V (arriba).
    // ───────────────────────────────────────────────────────────────────
    level: {
      min: 0,
      max: 10,              // Escala 0-10 como dial físico
      initial: 0,           // Silencio por defecto
      step: 0.01,           // 1000 pasos para mayor suavidad
      curve: 'linear'       // El fader es lineal; la curva log la aplica el VCA
    }
  },
  
  // ─────────────────────────────────────────────────────────────────────────
  // CONFIGURACIÓN DE SWITCHES
  // ─────────────────────────────────────────────────────────────────────────
  
  switches: {
    // ───────────────────────────────────────────────────────────────────
    // Switch POWER - On/Off (mute)
    // ───────────────────────────────────────────────────────────────────
    power: {
      initial: false        // Apagado por defecto
    }
  },
  
  // ─────────────────────────────────────────────────────────────────────────
  // PARÁMETROS DE AUDIO
  // ─────────────────────────────────────────────────────────────────────────
  
  audio: {
    // ─────────────────────────────────────────────────────────────────────
    // RAMPAS PARA CONTROLES MANUALES (knobs/faders)
    // ─────────────────────────────────────────────────────────────────────
    //
    // Tiempos de rampa aplicados cuando el usuario manipula los controles
    // directamente. Evita saltos audibles ("zipper noise").
    //
    // Usa setTargetAtTime de Web Audio API con τ = rampTime/3 para alcanzar
    // ~95% del valor objetivo en el tiempo especificado.
    //
    // IMPORTANTE: Estas rampas NO se aplican a:
    // - Control de voltaje (CV) desde la matriz → instantáneo
    // - Automatización programática → usa sus propios tiempos
    //
    ramps: {
      // Rampa para el fader de nivel
      level: 0.06,
      
      // Rampa para el knob de filtro
      filter: 0.2,
      
      // Rampa para el knob de pan
      pan: 0.2
    }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // EL CIRCUITO (lo que recibe worklets/outputChannel.worklet.js)
  // ─────────────────────────────────────────────────────────────────────────
  circuito: {
    // ── VCA: CEM 3330, IC9 e IC5 ─────────────────────────────────────────
    vca: {
      /**
       * De la columna de la matriz a la salida de IC5, con el fader a tope. El chip se
       * queda en lo que diga FADER CAL, y el manual lo ajusta con 8 V p-p en la matriz y
       * +16 dBm en 600 Ω a la salida: a 50 Hz sale 0,9; a 1 kHz, por el filtro, 1,1.
       */
      ganancia: 0.9,
      /** 36K/1K delante del chip, que da 3 mV por dB: 27 mV/V → 9 dB por voltio */
      dbPorVoltio: 9,
      /** R36 100K ‖ C20 330p: 4,8 kHz. No hay más suavizado: con un control de audio hay AM */
      tauControl: 33e-6,
      /** Hasta dónde llega IC9, contando lo que se come el ajuste (V, respecto al fader a tope) */
      min: -12.8,
      max: 9.1
    },

    /** Lo que da un operacional a ±12 V: un 3140 (IC5) y un 5534 (IC6, y los del panorama) */
    topes: { ic5: 10.5, ic6: 10 },

    // ── Filtro: R17-R19 2K7, C11 y C12 47n, mando de 10K con el cursor a masa ──
    filtro: { resistencia: 2700, condensador: 47e-9, mando: 10000 },

    // ── Salida: los acoplos, C10 delante del filtro y C14 a la salida ────
    salida: { c10: 10e-6, c14: 22e-6, carga: 3600 },

    // ── Panorama (D100-20 C1): 10K + 10K por lado, 33K en el sumador ─────
    pan: { rama: 10000, mando: 10000, realimentacion: 33000 },

    // ── Medidor, en SIG (D100-13 C1): C1 16 µ y D2 OA47 fijan la onda por abajo ──
    // `carga` es R6 470R más el aparato, que el plano no dice cuál es: sale de la
    // sensibilidad que da el libro de Belgrado para el mismo medidor.
    medidor: { c1: 16e-6, carga: 1100, diodo: 0.2, cada: 0.1 }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // VOLTÍMETRO — la aguja (Panel 4). Lee la salida del VCA, delante del filtro
  // y del silencio.
  // ─────────────────────────────────────────────────────────────────────────

  voltmeter: {
    /** Fondo de escala en DC: ±2,5 V (R4 4K7 y un aparato de 1 mA) */
    dcFullScale: 2.5,
    /** Fondo de escala en SIG: media de la onda fijada, en V. Con un seno, 2,7 V p-p */
    signalFullScale: 1.1,
    /** Impedancia de referencia para dBm (600Ω, estándar audio pro) */
    dbmRefImpedance: 600,

    // ── Balística de la aguja ──────────────────────────────────────────
    // Smoothing exponencial: 0 = instantáneo, 1 = fijo.
    // La aguja real del Synthi tiene inercia mecánica. Valores más bajos
    // dan respuesta más rápida.

    /** Smoothing modo AC (rectificado) */
    smoothingAC: 0.85,
    /** Smoothing modo DC */
    smoothingDC: 0.75,

    // ── Rango angular de la aguja ──────────────────────────────────────
    // Grados respecto al eje vertical. Negativo = izquierda, positivo = derecha.
    // Un rango de 100° (±50°) cubre el arco típico de un VU-meter analógico.

    /** Ángulo mínimo (cero de escala o extremo negativo DC) */
    needleAngleMin: -50,
    /** Ángulo máximo (fondo de escala o extremo positivo DC) */
    needleAngleMax: 50,

    // ── Tooltip ────────────────────────────────────────────────────────

    /** Tiempo de auto-ocultado del tooltip (ms) */
    tooltipAutoHideMs: 4000
  }
};
