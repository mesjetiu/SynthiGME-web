/**
 * Los dibujos que salen en el rótulo de un mando: lo que hace el módulo con los mandos así. Sin DOM: cada uno da sus piezas, y
 * ui/rotuloDibujado.js las pone. Las curvas salen de las cuentas del sonido (utils/osciladorD100.js, utils/filtroD100.js); las comparan
 * con los worklets tests/ui/dibujosDeMandos.test.js.
 *
 * Un dibujo es `{ clase, ancho, alto, texto, piezas }`. `texto`, lo mismo con palabras, para quien no lo ve. Cada pieza,
 * `[etiqueta, clase, atributos, letra?]`, y siempre las mismas y en el mismo orden, para que al girar el mando solo cambien los
 * atributos: la que ahora no hace falta va con `d` o la letra en blanco.
 *
 * Los que vengan (envolventes, banco de octavas): otra función como estas, y `getDibujo` en las opciones de su mando.
 *
 * @module ui/dibujosDeMandos
 */

import { ondaDelOscilador } from '../utils/osciladorD100.js';
import { pasoBajo } from '../utils/filtroD100.js';
import { formatFrequencyHz } from '../utils/tooltipUtils.js';
import { t } from '../i18n/index.js';

const f = (v) => +v.toFixed(1);
const camino = (puntos) => (puntos.length ? `M${puntos.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}` : '');
const entre = (v, a, b) => Math.max(a, Math.min(b, v));

// ─── Las ondas del oscilador ───

/** `voltio`, lo que mide uno; `medio`, dónde está el cero. */
export const ONDA = Object.freeze({ ancho: 204, alto: 58, medio: 29, voltio: 5.2, vueltas: 2 });

/** En qué punto de la vuelta empieza cada una: donde se reconoce mejor. */
export const EMPIEZA = Object.freeze({ seno: 0.25, triangulo: 0.75, sierra: 0, pulso: 0 });

/** Dónde poner puntos, de 0 a 1: el seno es curvo; las demás, rectas entre esquinas (y en un salto, dos). */
function esquinas(forma, ciclo) {
  if (forma === 'seno') return Array.from({ length: 48 }, (_, i) => i / 48);
  if (forma === 'triangulo') return [0, 0.25, 0.75];
  if (forma === 'sierra') return [0, 1 - 1e-9];
  const w = entre(ciclo, 0, 1);
  if (w === 0 || w === 1) return [0];
  return [0, 0.5 - w / 2 - 1e-9, 0.5 - w / 2 + 1e-9, 0.5 + w / 2 - 1e-9, 0.5 + w / 2 + 1e-9, 1 - 1e-9];
}

/**
 * @param {{ forma: string, simetria?: number, ciclo?: number, nivel: number }} mandos `nivel`, la ganancia del mando, de 0 a 1
 */
export function dibujoDeOnda({ forma, simetria, ciclo = 0.5, nivel }) {
  const { ancho, alto, medio, voltio, vueltas } = ONDA;
  const onda = ondaDelOscilador(forma, { simetria, ciclo });
  const sitios = [...Array.from({ length: vueltas }, (_, n) => esquinas(forma, ciclo).map(p => n + p)).flat(), vueltas - 1e-9];
  const puntos = sitios.map(p => [p / vueltas * ancho, onda((p + EMPIEZA[forma]) % 1)]);
  const a = (ganancia) => camino(puntos.map(([x, v]) => [x, medio - voltio * v * ganancia]));
  const plana = forma === 'pulso' && (ciclo <= 0 || ciclo >= 1);
  return {
    clase: 'onda', ancho, alto,
    texto: t(plana ? 'dibujo.onda.plana' : 'dibujo.onda', { onda: t(`dibujo.onda.${forma}`), nivel: Math.round(nivel * 100) }),
    piezas: [
      ['path', 'eje', { d: `M0 ${medio}H${ancho}` }],
      // A tope, detrás: con el nivel bajo la forma se sigue viendo, y se ve cuánto falta
      ['path', 'trazo trazo--tope', { d: a(1) }],
      ['path', 'trazo', { d: nivel > 0 ? a(nivel) : '' }]
    ]
  };
}

// ─── El paso bajo ───

/** El recuadro de la curva, y lo que cabe en él: hercios (cada octava, lo mismo) y decibelios. */
export const FILTRO = Object.freeze({ ancho: 204, alto: 98, x0: 24, x1: 200, y0: 15, y1: 84, hz: [20, 20000], db: [18, -48] });

const OCTAVAS = Math.log2(FILTRO.hz[1] / FILTRO.hz[0]);
export const sitioDeHz = (hz) => FILTRO.x0 + (FILTRO.x1 - FILTRO.x0) * Math.log2(hz / FILTRO.hz[0]) / OCTAVAS;
export const alturaDeDb = (db) => FILTRO.y0 + (FILTRO.y1 - FILTRO.y0) * (FILTRO.db[0] - db) / (FILTRO.db[0] - FILTRO.db[1]);

/** Los hercios donde se mira la curva; alrededor del pico, más juntos (en octavas). */
const REJA = Array.from({ length: 81 }, (_, i) => FILTRO.hz[0] * 2 ** (i / 80 * OCTAVAS));
const ALREDEDOR = [-0.3, -0.15, -0.08, -0.04, -0.02, -0.01, 0, 0.01, 0.02, 0.04, 0.08, 0.15, 0.3];
/** Desde cuántos decibelios se señala el realce: menos no se ve. */
const REALCE_MINIMO = 1;

/** Lo fijo: las rayas de los decibelios y las cifras de los dos ejes. */
const EJES = [
  ['path', 'eje', { d: [0, -24, -48].map(db => `M${FILTRO.x0} ${f(alturaDeDb(db))}H${FILTRO.x1}`).join('') }],
  ['path', 'eje eje--hz', { d: [200, 2000].map(hz => `M${f(sitioDeHz(hz))} ${FILTRO.y0}V${FILTRO.y1}`).join('') }],
  ...[0, -24, -48].map(db => ['text', 'cifra cifra--db', { x: FILTRO.x0 - 3, y: f(alturaDeDb(db) + 3) }, db ? `−${-db}` : '0']),
  ['text', 'cifra cifra--db', { x: FILTRO.x0 - 3, y: FILTRO.y0 + 4 }, 'dB'],
  ...[[20, '20'], [200, '200'], [2000, '2k'], [20000, '20k Hz']].map(([hz, letra], i) =>
    ['text', `cifra${i === 0 ? ' cifra--izquierda' : i === 3 ? ' cifra--derecha' : ''}`, { x: f(sitioDeHz(hz)), y: FILTRO.alto - 3 }, letra])
];

/**
 * @param {Object} banco filterConfig.lowPass
 * @param {{ frecuencia: number, response: number, fs?: number }} mandos de 0 a 10
 */
export function dibujoDePasoBajo(banco, { frecuencia, response, fs }) {
  const { x0, x1, y0, y1, ancho, alto, hz: [grave, agudo] } = FILTRO;
  const { corte, oscila, fondo, pico, realce, enDb } = pasoBajo(banco, frecuencia, response, fs);
  const cabe = (hz) => hz >= grave && hz <= agudo;

  const donde = [...REJA, ...ALREDEDOR.map(o => pico * 2 ** o).filter(cabe)].sort((a, b) => a - b);
  const curva = donde.map(hz => [sitioDeHz(hz), entre(alturaDeDb(enDb(hz)), y0, y1)]);

  // Fuera de lo que se oye, la marca se queda en el borde, con una flecha
  const x = sitioDeHz(entre(corte, grave, agudo));
  const cifra = formatFrequencyHz(corte);
  const marca = `${corte < grave ? '◂ ' : ''}${oscila ? `${t('dibujo.oscila')} ` : ''}${cifra}`;
  const lado = x < 70 ? 'izquierda' : x > 140 ? 'derecha' : 'centro';

  // Del fondo a la punta del borde, y al lado, cuánto es: a la derecha, que ahí la curva cae; si no cabe, a la izquierda y arriba
  const xPico = sitioDeHz(entre(pico, grave, agudo));
  const [abajo, arriba] = [alturaDeDb(fondo), entre(alturaDeDb(fondo + realce), y0, y1)];
  const seRealza = !oscila && realce >= REALCE_MINIMO && cabe(pico);
  const cuanto = `+${realce.toFixed(realce < 10 ? 1 : 0)} dB`;
  const aLaDerecha = xPico < x1 - 48;

  return {
    clase: oscila ? 'filtro rotulo-dibujo--oscila' : 'filtro', ancho, alto,
    texto: t(oscila ? 'dibujo.pasoBajo.oscila' : realce >= REALCE_MINIMO ? 'dibujo.pasoBajo.realza' : 'dibujo.pasoBajo', { corte: cifra, realce: cuanto }),
    piezas: [
      ...EJES,
      ['path', 'relleno', { d: `${camino(curva)}V${y1}H${x0}Z` }],
      ['path', 'marca', { d: `M${f(x)} ${y0 - 2}V${y1}` }],
      ['path', 'trazo', { d: camino(curva) }],
      ['path', 'realce', { d: seRealza ? `M${f(xPico)} ${f(abajo)}V${f(arriba)}` : '' }],
      ['text', `cifra cifra--marca cifra--${lado}`, { x: f(x), y: y0 - 5 }, marca],
      ['text', `cifra cifra--realce cifra--${aLaDerecha ? 'izquierda' : 'derecha'}`,
        { x: f(xPico + (aLaDerecha ? 9 : -9)), y: f(entre(aLaDerecha ? (abajo + arriba) / 2 + 3 : arriba + 4, y0 + 8, y1)) }, seRealza ? cuanto : '']
    ]
  };
}
