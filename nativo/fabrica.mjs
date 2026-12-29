// Escribe fabrica.h: los números de los circuitos y del patch de la voz, sacados de los de la web.  node nativo/fabrica.mjs > nativo/fabrica.h
import { filterConfig } from '../src/assets/js/configs/index.js';
import { opcionesDelWorklet, voltiosDeFrecuencia } from '../src/assets/js/utils/filtroD100.js';
import { limitesDeFrecuencia } from '../src/assets/js/utils/osciladorD100.js';
import { SUAVIZADO_MANDO_S } from '../src/assets/js/configs/suavizado.js';
import { dialToLogGain } from '../src/assets/js/utils/audioConversions.js';
import env from '../src/assets/js/configs/modules/envelopeShaper.config.js';
import tec from '../src/assets/js/configs/modules/keyboard.config.js';
/** El patch, en posiciones de los mandos de la web: teclado de arriba (Pitch 9, Env. Control 5) → oscilador 1, con el do grave en 65,4 Hz → paso bajo 1, sin llegar a saturar el amplificador → envolvente 1 en Gated. */
export const PATCH = { hz: 65.40639132514966, corte: 5.4, resonancia: 2, nivelFiltro: 7.5, ataque: 2, decay: 5, sustain: 8, caida: 5, nivel: 7 };
export const opcionesFiltro = opcionesDelWorklet(filterConfig.lowPass);
export const opcionesEnvolvente = { circuito: env.circuito, logBase: env.signalLevelCurve.logBase, ramps: env.ramps };
export const limites = limitesDeFrecuencia(false);   // el margen HI
export const nivelFiltro = dialToLogGain(PATCH.nivelFiltro, filterConfig.levelLogBase);
export const control = (dial) => voltiosDeFrecuencia(dial) / 4;
export function fabrica() {
  const o = opcionesFiltro, c = o.circuito, f = c.frecuencia, r = c.resonancia, e = env.circuito, { puerta: p, tiempos: t, sustain: s, salida: q, vca: v } = e;
  const filtro = [c.tope.alto, c.tope.bajo, f.voltiosPorOctava, f.poloUnidad, f.gananciaEnCero, f.gananciaMaxima, f.codo, r.mando, r.divisor, r.pendiente, r.codo, r.resistencia,
    c.chip.celda, c.chip.etapa, c.chip.ruido, c.salida.tauChip, c.salida.tauNivel, c.salida.ganancia, 0, o.resistenciaDeResponse, o.entradaDeEtapa, o.oscila, o.realimentacionCritica, o.reposo];
  const n = { VCC: e.vcc, ALTO: e.tope.alto, BAJO: e.tope.bajo, ABRE: p.abre, CIERRA: p.cierra, RC: t.rc, DECADAS: t.decadasPorVoltio, MENOS_ATTACK: t.menosEnAttack, DIODO: t.diodo,
    TECHO: e.chip.techo, PICO: e.chip.pico, D_MANDO: e.delay.mando, D_DIVISOR: e.delay.divisor, D_PENDIENTE: e.delay.pendiente, D_REPOSO: e.delay.reposo, D_VUELTA: e.delay.vuelta, D_MINIMO: e.delay.minimo,
    S_GANANCIA: s.ganancia, S_DIVISOR: s.divisor, Q_GANANCIA: q.ganancia, Q_REPOSO: q.reposo, V_GANANCIA: v.ganancia, V_DB: v.dbPorVoltio, V_TAU: v.tauControl, V_IC5: v.ic5, V_TRAS: v.trasElMando, V_IC6: v.ic6,
    TAU_NIVEL: env.ramps.level, NIVEL: (env.signalLevelCurve.logBase ** (PATCH.nivel / 10) - 1) / (env.signalLevelCurve.logBase - 1), PIVOTE: tec.audio.pivotNote, ULTIMA: tec.audio.ultimaNota, HUECO_MS: tec.audio.retriggerGapMs,
    CORTE_0: control(0), CORTE_10: control(10), TAU_MANDO: SUAVIZADO_MANDO_S, SUELO: limites.min, TECHO_HZ: limites.max, P_HZ: PATCH.hz, P_CORTE: PATCH.corte, P_NIVEL_FILTRO: nivelFiltro, P_RESONANCIA: PATCH.resonancia, P_ATAQUE: PATCH.ataque, P_DECAY: PATCH.decay, P_SUSTAIN: PATCH.sustain, P_CAIDA: PATCH.caida };
  const num = (k, x) => { if (!Number.isFinite(x)) throw new Error(`${k} no es un número`); return String(x); };
  return `// Lo escribe fabrica.mjs con los números de la web: no se toca a mano.\n#pragma once\nnamespace fabrica {\nconstexpr double FILTRO[] = {${filtro.map((x, i) => num(i, x)).join(', ')}};\nconstexpr double ${Object.entries(n).map(([k, x]) => `${k} = ${num(k, x)}`).join(', ')};\n}\n`;
}
if (process.argv[1]?.endsWith('fabrica.mjs')) process.stdout.write(fabrica());
