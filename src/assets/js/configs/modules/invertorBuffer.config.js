// ═══════════════════════════════════════════════════════════════════════════
// INVERTOR/BUFFER CONFIG — Synthi 100 Cuenca / Datanomics 1982
// ═══════════════════════════════════════════════════════════════════════════
//
// Le suma un voltaje fijo a otro y lo saca tal cual, atenuado o del revés.
// Panel 4, encima de Key 4. Planos D100-15 W1/2 y C1/2; las cuentas, en
// module_research/invertor_buffer/NOTAS.md.

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

export default {
  schemaVersion: 1,
  id: 'invertor-buffer',
  title: 'Invertor/Buffer',

  circuito: {
    /** OFFSET: 10K LIN entre +12 y −12 V, por 100K; IC3 lleva R8 100K, así que entra uno por uno */
    offset: 12,
    /** Donde topan IC3 e IC4, 3140 a ±12 V */
    tope: 10.5,
    /** R9: a la salida de IC3, fuera de su lazo. Carga con lo que sigue y se lleva un 1 a 3 % */
    r9: 100,
    /** BUFFER LEVEL, 10K LIN de la salida de IC3 a 0 V, con el cursor a la + de IC4 */
    mando: 10e3,
    /** Entrada − de IC4 y su realimentación, iguales */
    r10: 4700
  },

  ramps: { knob: SUAVIZADO_MANDO_S },

  knobs: {
    // El plano no dice hacia dónde gira cada mando. Se ha seguido el rótulo: a
    // +5, igual que entra; a −5, del revés. Al contrario: gain.sentido = −1.
    gain: { min: -5, max: 5, initial: 0, sentido: 1, curve: 'linear', pixelsForFullRange: 900 },
    offset: { min: -5, max: 5, initial: 0, curve: 'linear', pixelsForFullRange: 900 }
  }
};
