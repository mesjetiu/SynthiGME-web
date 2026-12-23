/**
 * ═══════════════════════════════════════════════════════════════════════════
 * STATE MIGRATIONS - SynthiGME
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Funciones para migrar patches de versiones anteriores al formato actual.
 * Cuando cambie FORMAT_VERSION, añadir la migración correspondiente.
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { FORMAT_VERSION } from './schema.js';
import {
  BASE_LOG_NIVEL, VPP_PULSO, VPP_SIERRA, VPP_TRIANGULO, dialParaCiclo, dialParaFrecuencia
} from '../utils/osciladorD100.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('Migrations');

// ─────────────────────────────────────────────────────────────────────────────
// v2 → v3: los osciladores pasan a ser los de los planos de 1982
// ─────────────────────────────────────────────────────────────────────────────
// Cambió lo que hace cada posición de sus mandos. Se buscan las posiciones nuevas
// que dan la altura, el nivel y la forma que daban las viejas.

/** Hz que daba el mando de frecuencia hasta la v2. Solo se conserva para convertir. */
function frecuenciaV2(dial, rangeLow) {
  const desvio = (dial - 5) / 0.95;
  const fuera = Math.max(0, Math.abs(desvio) - 2.5);
  const hz = 261 * Math.pow(2, desvio * (1 - 0.01 * fuera * fuera));
  return rangeLow
    ? Math.max(0.5, Math.min(2000, hz / 10))
    : Math.max(5, Math.min(20000, hz));
}

const entre01 = v => Math.max(0, Math.min(1, v));

/** Posición de un mando logarítmico para una ganancia. */
const nivelParaGanancia = g =>
  Math.log(1 + (BASE_LOG_NIVEL - 1) * entre01(g)) / Math.log(BASE_LOG_NIVEL);

/** Media altura del seno deformado, en unidades digitales; `desplaza`, de 0 a 1. */
const altoDelSeno = desplaza =>
  4.056 / 4 * (Math.tanh(1.4 + 5 * desplaza) + Math.tanh(1.4 - 5 * desplaza)) / 2;

function osciladorV3(osc) {
  if (!Array.isArray(osc?.knobs)) return osc;
  const [pulso, ancho, seno, forma, triangulo, sierra, frecuencia, ...resto] = osc.knobs;
  // Las ondas de antes iban todas a ±1, es decir, a 8 Vpp
  const nivel = (v, vpp) => (Number.isFinite(v) ? nivelParaGanancia(v * 8 / vpp) : v);

  // El seno se deformaba bastante menos en todo el recorrido del mando
  const lado = (Number.isFinite(forma) ? forma - 0.5 : 0) * 2;
  const ladoNuevo = lado * 1.55 * 0.85 / 5;
  const altoViejo = 1 - 0.875 * lado * lado;

  let { rangeState } = osc;
  let dial = frecuencia;
  if (Number.isFinite(frecuencia)) {
    const hz = frecuenciaV2(frecuencia, rangeState === 'lo');
    // El LO de verdad no pasa de unos 57 Hz
    if (rangeState === 'lo' && dialParaFrecuencia(hz, true) > 10) rangeState = 'hi';
    dial = Math.max(0, Math.min(10, dialParaFrecuencia(hz, rangeState === 'lo')));
  }

  return {
    ...osc,
    knobs: [
      nivel(pulso, VPP_PULSO),
      Number.isFinite(ancho) ? entre01(dialParaCiclo(0.01 + ancho * 0.98) / 10) : ancho,
      Number.isFinite(seno) ? nivelParaGanancia(seno * altoViejo / altoDelSeno(ladoNuevo)) : seno,
      Number.isFinite(forma) ? 0.5 + ladoNuevo / 2 : forma,
      nivel(triangulo, VPP_TRIANGULO),
      nivel(sierra, VPP_SIERRA),
      dial,
      ...resto
    ],
    ...(rangeState === undefined ? {} : { rangeState })
  };
}

/**
 * Mapa de funciones de migración.
 * Cada función recibe un patch de versión N y devuelve otro en versión N+1, sin
 * tocar el que recibe.
 * @type {Object<number, Function>}
 */
const migrations = {
  2: (patch) => {
    const oscillators = patch.modules?.oscillators;
    if (!oscillators) return { ...patch, formatVersion: 3 };
    return {
      ...patch,
      formatVersion: 3,
      modules: {
        ...patch.modules,
        oscillators: Object.fromEntries(
          Object.entries(oscillators).map(([id, osc]) => [id, osciladorV3(osc)])
        )
      }
    };
  }
};

/** Los patches guardados antes de la v3 no llevaban número: son de la v2. */
const SIN_NUMERO = 2;

/**
 * Migra un patch a la versión actual del formato.
 * Aplica migraciones secuenciales si es necesario.
 * 
 * @param {Object} patch - Patch a migrar
 * @returns {{patch: Object, migrated: boolean, fromVersion: number}}
 */
export function migratePatch(patch) {
  const fromVersion = patch.formatVersion || SIN_NUMERO;
  let currentPatch = { ...patch };
  let migrated = false;
  
  // Aplicar migraciones secuenciales
  for (let v = fromVersion; v < FORMAT_VERSION; v++) {
    const migrationFn = migrations[v];
    if (migrationFn) {
      log.info(` Migrating patch from v${v} to v${v + 1}`);
      currentPatch = migrationFn(currentPatch);
      migrated = true;
    } else {
      // Si no hay migración definida, simplemente actualizar versión
      currentPatch.formatVersion = v + 1;
    }
  }
  
  return {
    patch: currentPatch,
    migrated,
    fromVersion
  };
}

/**
 * Verifica si un patch necesita migración.
 * @param {Object} patch - Patch a verificar
 * @returns {boolean}
 */
export function needsMigration(patch) {
  const version = patch.formatVersion || SIN_NUMERO;
  return version < FORMAT_VERSION;
}

/**
 * Obtiene información sobre la migración necesaria.
 * @param {Object} patch - Patch a analizar
 * @returns {{needsMigration: boolean, fromVersion: number, toVersion: number}}
 */
export function getMigrationInfo(patch) {
  const fromVersion = patch.formatVersion || SIN_NUMERO;
  return {
    needsMigration: fromVersion < FORMAT_VERSION,
    fromVersion,
    toVersion: FORMAT_VERSION
  };
}
