/**
 * Los tutoriales, como datos (TUTORIALES.md, «Cómo se escribe un tutorial»).
 *
 * De la `meta` de cada paso sale todo: qué se ilumina, cuándo está hecho, qué hace «Hazlo por mí» y cómo
 * se prueba (tests/tutoriales/catalogo.test.js los recorre todos). Las hay de estas clases:
 *
 *   { mando, entre: [min, max], poner }   un mando entre dos valores (mandos: sala/mandos.js)
 *   { mando, es }                         un interruptor en una posición
 *   { pin: [matriz, origen, destino] }    un pin; matriz: 'audio' (panel 5) o 'control' (panel 6), y los
 *                                         nombres de tutoriales/filas.js
 *                                         puede llevar `color`, de PIN_RESISTANCES: 'GREEN'. Sin él, vale cualquiera
 *   { sinPin: [matriz, origen, destino] } quitar un pin que estaba puesto
 *   { mover, cuanto, de, a }              jugar con un mando: basta con moverlo `cuanto`
 *   { mira }                              solo mirar: un aparato, varios juntos o un panel (tutoriales/modulos.js)
 *   { pulsa: 'tecla/upper/60' }           pulsar algo que no es un mando, con el ratón, el dedo o un teclado MIDI: una
 *                                         tecla (la nota, en MIDI: de 36 a 96), cualquiera de un teclado ('tecla/upper'),
 *                                         el pulsador de una envolvente ('gate/1') o un botón del secuenciador
 *                                         ('boton/runForward'; core/pulsados.js). Cuenta lo pulsado desde que empieza el
 *                                         paso, y puede llevar:
 *                                           veces    cuántas; de `tecla/upper`, teclas distintas
 *                                           fuerza   [min, max], de 1 a 127: brilla la parte de la tecla que la da
 *                                           juntas   con cuántas a la vez abajo: 2 es ligar
 *                                           con      una tecla del otro teclado: solo cuenta con alguna de él bajada
 *                                           dura     los segundos que hay que tenerla pulsada
 *                                           toca     las notas de «Hazlo por mí», si no valen las de siempre
 *   { marcha: 'stop' }                    dejar el secuenciador parado, 'forward' o 'reverse', se haga como se haga
 *   { graba: 'gesto', cuanto, pasos }     grabar en la pista A (o en `pista`) algo que varíe `cuanto` voltios y dure `pasos`;
 *                                         brilla `con`, el mando con que se hace, o, sin él, el visor
 *   { graba: 'notas', n, toca }           grabar `n` notas en la pista A y la llave 1; `toca`, las de «Hazlo por mí»
 *   { escribe: [60, 62], desde }          escribir esas notas en la pista A con Step Forward, una por paso, desde el 1 o el
 *                                         que se diga: brillan por turno cada tecla y el botón
 *   { paso: 6 }                           el secuenciador, parado en ese paso: brilla el botón que acerca
 *   { marca: 4, en: 8 }                   la llave 4 grabada en ese paso, y en ninguno de antes, llegando con Step Forward
 *   { vista }                             verlo de cerca: 'teclados', un panel, un aparato (tutoriales/modulos.js), o
 *                                         'entero' para volver al Synthi entero
 *   { pulsa: 'flujo/osc/1' }              señalar un aparato, con el ratón o el dedo, para ver adónde va su señal
 *   { pulsa: 'orden/guardar' }            una orden al programa, se dé por donde se dé: deshacer, guardar, cargar, grabar o
 *                                         parar (tutoriales/ordenes.js); brilla su botón o, si no se ve, el del menú
 *
 * Un paso puede pedir varias cosas, en una lista (menos `mira`): se hacen en cualquier orden, está hecho cuando lo están
 * todas, y se ilumina la primera que falta. Sus textos `nombre`, `donde`, `raton` y `dedo` son también listas.
 *
 * Los valores son los que guarda el patch, no siempre los del dial: el nivel de una onda va de 0 a 1, y es
 * logarítmico (a 0,5 suena la onceava parte). En la frecuencia de un oscilador, una octava es 0,625.
 *
 * `log` cambia lo que diga para quien tenga puesta la respuesta logarítmica de los faders, la de los VCA
 * de verdad, con la que por debajo de 8 casi no se oye nada.
 *
 * De un tutorial:
 *   curso      de CURSOS          minutos   lo que dura
 *   antes      el que conviene haber hecho antes; se dice, no se exige
 *   monta      metas que ya vienen puestas al empezar. Las que llevan `entre`, `es` o `pin` se vigilan: si se
 *              estropean, se avisa. Con solo `poner`, no. La nota que guarda un teclado es 'teclado/upper/retenida',
 *              «nota/fuerza»
 *   toque      cómo se quedan las teclas de la pantalla: 'legato' deja cada una puesta hasta la siguiente
 *   fuentes    de qué manual o libro sale: { libro (de textos.fuentes), paginas, experimento?, adaptado?, datos? }
 *   enlaces    páginas de fuera, de ENLACES: salen en la portada y al acabar
 * Y de un paso, además de `id` y `meta`:
 *   monta      lo que el tutorial cambia él solo al llegar al paso, y lo dice el texto
 *   compara    cómo estaba antes (mandos, o el color de un pin): da un botón que va y viene entre eso y lo de ahora
 *   quieta     la vista se queda donde esté, si se toca lo mismo que en el anterior: los demás empiezan con el Synthi entero
 *   corre      el paso solo se oye con el secuenciador en marcha: si está parado, se dice
 *   dibujo     de tutoriales/dibujos.js; sale al hacerlo, con el `pie` de los textos
 *   enlaces    como los del tutorial; salen al hacerlo
 *
 * Los pasos se recuerdan por su `id`: no se cambia. Si cambia lo que piden, se sube `version`.
 * Los textos van aparte, en textos/. Lo que digan que se oye se ha medido: design/tutoriales/recorrer.mjs.
 *
 * @module tutoriales/catalogo
 */

import { sitioDelArmonico } from './dibujos.js';

/** Los cursos, en el orden del menú. */
export const CURSOS = Object.freeze(['conocer', 'historia', 'ondas', 'filtros', 'envolventes', 'control', 'teclados', 'espacio', 'secuenciador', 'afinar', 'obras']);

/** Las páginas de fuera a las que se manda. Sus nombres, en los textos. */
export const ENLACES = Object.freeze({
  fuzzygab: 'https://fuzzygab.uclm.es/',
  trayectoria: 'https://fuzzygab.uclm.es/origen/',
  restauracion: 'https://fuzzygab.uclm.es/restauracion-synthi-100/',
  charla: 'https://sulponticello.com/iii-epoca/recuperacion-del-synthi-100-charla-entre-julio-sanz-vazquez-y-sylvia-molina/',
  synthposium: 'https://fuzzygab.uclm.es/synthposium-2025/',
  uclm: 'https://www.uclm.es/'
});

/** El canal 1, encendido y con volumen. */
const CANAL_1 = [
  { mando: 'salida/1/power', es: true },
  { mando: 'salida/1/level', entre: [2, 10], poner: 6, log: { entre: [7, 10], poner: 9 } }
];

/** El osciloscopio, con el canal 2 (la entrada Y) a lo grande y la línea del 1 apartada abajo. */
const PANTALLA = [
  { mando: 'osciloscopio/voltsCh2', poner: 3 },
  { mando: 'osciloscopio/positionCh2', poner: 1.2 },
  { mando: 'osciloscopio/positionCh1', poner: -3 }
];

/** Lo que se da a la vez al canal 1 y al osciloscopio: se oye y se ve. */
const SE_VE = (...filas) => [
  ...filas.flatMap(fila => [{ pin: ['audio', fila, 'salida/1'] }, { pin: ['audio', fila, 'osciloscopio/Y'] }]),
  ...PANTALLA,
  ...CANAL_1
];
/** Lo que flojean los cuatro primeros armónicos de una sierra, con el mando del seno, que es logarítmico. */
const SENOS = [0.9, 0.75, 0.67, 0.61];
/** El tercer armónico del oscilador 1, cuando está en 6: 750 hercios. El segundo es 6,625, y el cuarto, 7,25. */
const TERCERO = 6.991;

/** El oscilador 1, con el do más grave del teclado en 132 hercios: una octava por encima de lo que dicen las teclas. */
const AGUDO = 5.425;
const TRIANGULO = [{ mando: 'osc/1/triangleLevel', poner: 0.85 }, { mando: 'osc/1/frequency', poner: AGUDO }];
const ALTURA_1 = { pin: ['control', 'teclado/upper/pitch', 'osc/1/frequency'] };
const DISPARO_1 = [
  { pin: ['control', 'teclado/upper/gate', 'env/1/key'] },
  { mando: 'teclado/upper/gateLevel', entre: [1.5, 5], poner: 5 }
];
/** La envolvente 1, entre el oscilador (o lo que sea) y el canal 1. */
const ENVOLVENTE_1 = [
  { pin: ['audio', 'env/1', 'salida/1'] },
  { mando: 'env/1/signalLevel', poner: 7 }
];
/** El sonido `fila` por la envolvente `n`, y de ahí al canal 1. */
const POR_LA_ENVOLVENTE = (fila, n = 1) => [{ pin: ['audio', fila, `env/${n}`] }, { pin: ['audio', `env/${n}`, 'salida/1'] }];
/** Unos mandos de la envolvente `n`. En `mode`, las posiciones del selector: MODOS. */
const env = (n, mandos) => Object.entries(mandos).map(([k, poner]) => (k === 'mode' ? { mando: `env/${n}/mode`, es: poner } : { mando: `env/${n}/${k}`, poner }));
const MODOS = { rafagas: 0, libre: 1, gated: 2, triggered: 3, hold: 4 };
const MANTENER = (dura) => ({ pulsa: 'gate/1', dura });
const TECLA = (nota, dura = 1) => ({ pulsa: `tecla/upper/${nota}`, dura });
const UN_DO = { mando: 'teclado/upper/retenida', poner: '60/100' };
/** El oscilador 1 a 125 hercios, una octava por debajo de su sitio: una nota grave, con los armónicos cerca unos de otros. */
const GRAVE = 5.375;
/** Dónde va la frecuencia de un filtro para dar con el armónico `n` de esa nota: a 5 está en 1 kHz, y va a 2,4 octavas por división. */
const armonico = (n) => +(5 + Math.log2(n * 0.125) / 2.4).toFixed(2);
/** Bajar a cero esos mandos del banco de octavas. */
const bandas = (cuales) => cuales.map(n => ({ mando: `octava/${n}`, entre: [0, 1], poner: 0 }));
/** El pin que hace correr al secuenciador: la salida de su reloj a su propia entrada. */
const RELOJ = { pin: ['audio', 'secuenciador/clock', 'secuenciador/clock'] };
/**
 * Con el Pitch del teclado aquí, un semitono son tres peldaños justos de los 256 que caben en 7 voltios, y con la pista A
 * aquí vuelve a medir un semitono: se graba sin que la altura baile, como manda el Handbook, y sale a menos de 2 cents.
 */
const AFINADO = [{ mando: 'teclado/upper/pitchSpread', poner: 8.89 }, { mando: 'secuenciador/voltageA', poner: 9.11 }];
const DE_LA_PISTA_A = [{ pin: ['control', 'secuenciador/voltageA', 'osc/1/frequency'] }, ...AFINADO];
const GRABANDO = { mando: 'secuenciador/palanca/abKey1', es: true };
const DESDE_EL_PRINCIPIO = [{ mando: 'secuenciador/palanca/abKey1', es: false }, { pulsa: 'boton/resetSequence' }, { pulsa: 'boton/runForward' }];
/** De do a do, por las blancas. */
const ESCALA = [48, 50, 52, 53, 55, 57, 59, 60];
/** Para los dibujos: un gesto y unos saltos sin orden. */
const GESTO = Array.from({ length: 24 }, (_, i) => Math.sin(Math.PI * i / 23) ** 2 * (i > 14 ? 0.8 : 1));
const AZAR = [4, 4, 1, 1, 1, 8, 6, 6, 3, 3, 3, 9, 9, 2, 7, 7, 7, 5, 1, 1, 8, 8, 4, 6];
/** Fray Jacques, dos veces cada frase, y la misma con la séptima nota medio tono de más. */
const CANCION = [60, 62, 64, 60, 60, 62, 64, 60, 64, 65, 67, 67, 64, 65, 67, 67];
const SOBRE_DO = (notas) => notas.map(n => n - 60);
const CON_FALLO = CANCION.with(6, 66);
const VUELTA = [60, 62, 64, 60, 64, 65, 67, 67];
/** Un bajo que se repite, para ponerle otra capa encima. */
const BAJO = [48, 55, 60, 63, 67, 63, 60, 55];
/** El oscilador 2, de reloj: su pulso, en la gama baja. */
const RELOJ_2 = { pin: ['audio', 'osc/2/triPulse', 'secuenciador/clock'] };
const RELOJ_3 = { pin: ['audio', 'osc/3/triPulse', 'secuenciador/clock'] };
/** El oscilador 1, un triángulo de 250 hercios; el 10, lento, para mandar en él: en `cuanto` está lo que lo mueve. */
const VOZ = [{ mando: 'osc/1/triangleLevel', poner: 0.85 }];
const LENTO = (cuanto) => [{ mando: 'osc/10/range', es: 'lo' }, { mando: 'osc/10/frequency', poner: 8 }, { mando: 'osc/10/sineLevel', poner: cuanto }];
const DE_LA_VOZ = { pin: ['audio', 'osc/1/triPulse', 'salida/1'] };
const AL_VOLUMEN = ['control', 'osc/10/sineSaw', 'salida/1/level'];
/** El joystick de la izquierda, en el centro: cero voltios por los dos lados. */
const PALANCA_EN_MEDIO = [{ mando: 'joystick/left/y', poner: 0 }, { mando: 'joystick/left/x', poner: 0 }];
const DEL_LENTO = { pin: ['control', 'osc/10/sineSaw', 'osc/1/frequency'] };
const FLOJA = { pulsa: 'tecla/upper', fuerza: [1, 50], toca: [60] };
const FUERTE = { pulsa: 'tecla/upper', fuerza: [85, 127], toca: [60] };

/** Los dibujos de las envolventes. Tres que esperan a la misma llamada, y los modos del selector con las mismas dos teclas. */
const LLAMADAS = [[0.05, 0.3], [0.55, 0.8]];
const PLUMAZO = (retardo) => ({ retardo, caida: 0.1, sostenido: 0, extincion: 0.02, modo: 'triggered' });
const DOS_TECLAS = [[0.06, 0.14], [0.45, 0.8]];
const EN_MODO = (modo) => ({ ataque: 0.02, caida: 0.1, sostenido: 0.4, extincion: 0.05, modo });
const SOLA = (nivel) => ({ ataque: 0.08, caida: 0.12, sostenido: 0.3, extincion: 0.1, modo: 'libre', nivel });
const GRAVE_Y_AGUDA = [[0.04, 0.48], [0.54, 0.96]];
const DE_DOS = (...caida) => ({ caida, sostenido: 0 });
const AL_FILTRO = { pin: ['control', 'env/1', 'lp/1/frequency'] };
const LA_ALTURA_AL_DECAY = { pin: ['control', 'teclado/upper/pitch', 'env/1/decay'] };
const DEL_INVERTOR = { pin: ['control', 'invertor', 'env/1/decay'] };

export const TUTORIALES = Object.freeze([
  {
    id: 'una-vuelta',
    curso: 'conocer',
    version: 1,
    minutos: 3,
    enlaces: ['fuzzygab', 'uclm'],
    pasos: [
      { id: 'osciladores', meta: { mira: 'panel-3' }, dibujo: { mapa: 'panel-3' } },
      { id: 'matriz-audio', meta: { mira: 'panel-5' }, dibujo: { mapa: 'panel-5' } },
      { id: 'transformar', meta: { mira: 'panel-1' }, dibujo: { mapa: 'panel-1' } },
      { id: 'salida', meta: { mira: 'panel-output' }, dibujo: { mapa: 'panel-output' } },
      { id: 'matriz-control', meta: { mira: 'panel-6' }, dibujo: { mapa: 'panel-6' } },
      { id: 'teclados', meta: { mira: 'panel-4' }, dibujo: { mapa: 'panel-4' } },
      { id: 'medir', meta: { mira: 'panel-2' }, dibujo: { mapa: 'panel-2' } }
    ]
  },
  {
    id: 'primer-sonido',
    curso: 'conocer',
    version: 2,
    minutos: 3,
    pasos: [
      { id: 'subir-seno', meta: { mando: 'osc/1/sineLevel', entre: [0.7, 1], poner: 0.9 } },
      { id: 'pin-salida', meta: { pin: ['audio', 'osc/1/sineSaw', 'salida/1'] } },
      { id: 'encender', meta: { mando: 'salida/1/power', es: true } },
      { id: 'subir-fader', meta: { mando: 'salida/1/level', entre: [4, 10], poner: 6, log: { entre: [8, 10], poner: 9 } } },
      { id: 'jugar', meta: { mover: 'osc/1/frequency', cuanto: 0.06, de: 6, a: 7.3 } }
    ]
  },
  {
    id: 'moverte',
    curso: 'conocer',
    version: 1,
    minutos: 2,
    pasos: [
      { id: 'acercarse', meta: { vista: 'panel-3' } },
      { id: 'mas-cerca', quieta: true, meta: { vista: 'osc/1' } },
      { id: 'pasear', quieta: true, meta: { vista: 'osc/12' } },
      { id: 'volver', quieta: true, meta: { vista: 'entero' } }
    ]
  },
  {
    id: 'los-mandos',
    curso: 'conocer',
    version: 1,
    minutos: 4,
    antes: 'primer-sonido',
    monta: [...VOZ, DE_LA_VOZ, ...CANAL_1],
    // De un píxel en un píxel, este mando va de milésima en milésima: de un número a otro, mil. Y el oscilador 1 está arriba: hay sitio para bajar
    pasos: [
      { id: 'girar', meta: { mover: 'osc/1/frequency', cuanto: 0.06, de: 6, a: 6.3 } },
      { id: 'deprisa', quieta: true, meta: { mando: 'osc/1/frequency', entre: [4.7, 5.3], poner: 5 } },
      { id: 'fino', quieta: true, meta: { mando: 'osc/1/frequency', entre: [5.48, 5.52], poner: 5.5 } },
      // Su valor de serie, 6: el que pone «Reiniciar»
      { id: 'a-su-sitio', quieta: true, meta: { mando: 'osc/1/frequency', entre: [6, 6], poner: 6 } },
      { id: 'deshacer', quieta: true, meta: [{ mover: 'osc/1/frequency', cuanto: 0.06, de: 5, a: 7.5 }, { pulsa: 'orden/deshacer' }] }
    ]
  },
  {
    id: 'dos-matrices',
    curso: 'conocer',
    version: 1,
    minutos: 4,
    antes: 'primer-sonido',
    // Un do y su sol
    monta: [
      { mando: 'osc/1/triangleLevel', poner: 0.76 }, { mando: 'osc/1/frequency', poner: 6.041 },
      { mando: 'osc/2/triangleLevel', poner: 0.76 }, { mando: 'osc/2/frequency', poner: 6.406 }, ...LENTO(0.25), ...CANAL_1
    ],
    pasos: [
      { id: 'filas', meta: { mira: 'panel-5' }, dibujo: { mapa: 'panel-5' } },
      { id: 'sonido', meta: DE_LA_VOZ },
      { id: 'sumar', meta: { pin: ['audio', 'osc/2/triPulse', 'salida/1'] } },
      { id: 'ordenes', meta: { mira: 'panel-6' }, dibujo: { mapa: 'panel-6' } },
      { id: 'mandar', meta: DEL_LENTO },
      { id: 'quitar', meta: { sinPin: ['audio', 'osc/2/triPulse', 'salida/1'] } }
    ]
  },
  {
    id: 'pines-y-colores',
    curso: 'conocer',
    version: 1,
    minutos: 5,
    antes: 'dos-matrices',
    fuentes: [{ libro: 'handbook', paginas: [2, 84, 85], datos: true }],
    monta: [...VOZ, ...LENTO(0.68), ...CANAL_1, ...PANTALLA],
    pasos: [
      { id: 'blanco', meta: DE_LA_VOZ },
      { id: 'verde', quieta: true, meta: { ...DE_LA_VOZ, color: 'GREEN' }, compara: [{ ...DE_LA_VOZ, color: 'WHITE' }] },
      { id: 'morado', quieta: true, meta: { ...DE_LA_VOZ, color: 'PURPLE' }, compara: [{ ...DE_LA_VOZ, color: 'WHITE' }] },
      { id: 'ordenes', monta: [{ ...DE_LA_VOZ, color: 'WHITE' }], meta: DEL_LENTO, dibujo: { altura: 0.95, vueltas: 8 } },
      { id: 'vibrato', quieta: true, meta: { ...DEL_LENTO, color: 'PURPLE' }, compara: [{ ...DEL_LENTO, color: 'GREY' }], dibujo: { altura: 0.12, vueltas: 8 } },
      { id: 'rojo', meta: { pin: ['audio', 'osc/1/triPulse', 'osciloscopio/Y'] } }
    ]
  },
  {
    id: 'seguir-la-senal',
    curso: 'conocer',
    version: 1,
    minutos: 5,
    antes: 'dos-matrices',
    // Dos averías: del filtro no sale ningún pin, y tiene el volumen a cero
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.85 }, { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] },
      { mando: 'lp/1/frequency', poner: 7 }, { mando: 'lp/1/level', poner: 0 }, ...CANAL_1, ...PANTALLA
    ],
    pasos: [
      { id: 'oscilador', meta: { pulsa: 'flujo/osc/1' } },
      { id: 'filtro', meta: { pulsa: 'flujo/lp/1' } },
      { id: 'pin', meta: { pin: ['audio', 'lp/1', 'salida/1'] } },
      { id: 'aguja', meta: { mira: 'voltimetro/1' } },
      { id: 'nivel', meta: { mando: 'lp/1/level', entre: [6, 10], poner: 8 } },
      { id: 'pantalla', meta: [{ pin: ['audio', 'lp/1', 'osciloscopio/Y'] }, { mover: 'lp/1/frequency', cuanto: 1, de: 3.5, a: 9 }] }
    ]
  },
  {
    id: 'guardar-y-grabar',
    curso: 'conocer',
    version: 1,
    minutos: 4,
    antes: 'primer-sonido',
    monta: [...VOZ, DE_LA_VOZ, ...LENTO(0.25), DEL_LENTO, ...CANAL_1],
    pasos: [
      { id: 'guardar', meta: { pulsa: 'orden/guardar' } },
      { id: 'cambiar', meta: { mover: 'osc/1/frequency', cuanto: 0.1, de: 6, a: 7.5 } },
      { id: 'cargar', meta: { pulsa: 'orden/cargar' } },
      { id: 'grabar', meta: [{ pulsa: 'orden/grabar' }, { mover: 'osc/1/frequency', cuanto: 0.1, de: 5, a: 7 }, { pulsa: 'orden/parar' }] }
    ]
  },
  {
    id: 'de-londres-a-cuenca',
    curso: 'historia',
    version: 1,
    minutos: 4,
    antes: 'primer-sonido',
    fuentes: [
      { libro: 'morgan', paginas: [16, 17, 25, 26, 27, 114, 143] },
      { libro: 'handbook', paginas: [8], datos: true },
      { libro: 'd100', paginas: [2, 6], datos: true }
    ],
    // Un do, su sol y el do de arriba
    monta: [
      { mando: 'osc/1/triangleLevel', poner: 0.76 },
      { mando: 'osc/2/triangleLevel', poner: 0.76 },
      { mando: 'osc/3/triangleLevel', poner: 0.76 },
      { mando: 'osc/1/frequency', poner: 6.041 },
      { mando: 'osc/2/frequency', poner: 6.406 },
      { mando: 'osc/3/frequency', poner: 6.666 },
      { pin: ['audio', 'osc/1/triPulse', 'salida/1'] },
      { pin: ['audio', 'osc/2/triPulse', 'salida/1'] },
      { pin: ['audio', 'osc/3/triPulse', 'salida/1'] },
      { mando: 'salida/1/power', es: true }
    ],
    pasos: [
      { id: 'vcs3', meta: { mira: ['osc/1', 'osc/2', 'osc/3'] }, dibujo: { anyos: 1969 } },
      { id: 'synthi-100', meta: { mira: 'panel-3' }, dibujo: { anyos: 1971 } },
      { id: 'pines', meta: { mira: 'panel-5' } },
      { id: 'secuenciador', meta: { mira: 'secuenciador' } },
      { id: 'cierre', meta: { mira: 'panel-4' }, dibujo: { anyos: 1979 } },
      { id: 'cuenca', meta: { mira: 'panel-1' }, dibujo: { anyos: 1982 } },
      { id: 'sonar', meta: { mando: 'salida/1/level', entre: [4, 10], poner: 6, log: { entre: [8, 10], poner: 9 } } }
    ]
  },
  {
    id: 'el-gabinete-de-cuenca',
    curso: 'historia',
    version: 1,
    minutos: 4,
    enlaces: ['fuzzygab', 'trayectoria', 'charla', 'uclm'],
    // La campana de los sonidos de ejemplo (sonidos/catalogo.js), una octava más grave y sin teclado: por el concierto de 2006
    monta: [
      { mando: 'osc/1/frequency', poner: 6.041 },
      { mando: 'osc/2/frequency', poner: 6.419 },
      { mando: 'osc/1/sineLevel', poner: 1 },
      { mando: 'osc/2/sineLevel', poner: 1 },
      { mando: 'anillo/1/level', poner: 9 },
      { mando: 'lp/1/frequency', poner: 5.2 },
      { mando: 'lp/1/response', poner: 2 },
      { mando: 'lp/1/level', poner: 8.5 },
      { mando: 'env/1/mode', poner: 2 },
      { mando: 'env/1/delay', poner: 0 },
      { mando: 'env/1/attack', poner: 0 },
      { mando: 'env/1/decay', poner: 8.2 },
      { mando: 'env/1/sustain', poner: 0 },
      { mando: 'env/1/release', poner: 8.2 },
      { mando: 'env/1/signalLevel', poner: 8.5 },
      { mando: 'reverb/mix', poner: 5 },
      { mando: 'reverb/level', poner: 7.5 },
      { pin: ['audio', 'osc/1/sineSaw', 'anillo/1/a'] },
      { pin: ['audio', 'osc/2/sineSaw', 'anillo/1/b'] },
      { pin: ['audio', 'anillo/1', 'lp/1'] },
      { pin: ['audio', 'lp/1', 'env/1'] },
      { pin: ['audio', 'env/1', 'reverb'] },
      { pin: ['audio', 'reverb', 'salida/1'] },
      ...CANAL_1
    ],
    pasos: [
      { id: 'abrir', meta: { mira: 'panel-4' }, dibujo: { anyos: 1983, de: 'gabinete' } },
      { id: 'musicos', meta: { mira: 'panel-5' } },
      { id: 'cierre', meta: { mira: 'panel-2' }, dibujo: { anyos: 2006, de: 'gabinete' } },
      { id: 'universidad', meta: { mira: 'panel-3' }, dibujo: { anyos: 2016, de: 'gabinete' }, enlaces: ['fuzzygab'] },
      { id: 'restauracion', meta: { mira: 'panel-1' }, dibujo: { anyos: 2019, de: 'gabinete' }, enlaces: ['restauracion', 'charla'] },
      { id: 'manuales', meta: { mira: 'panel-6' } },
      { id: 'hoy', meta: { mira: 'panel-output' }, enlaces: ['trayectoria', 'synthposium'] },
      { id: 'campana', meta: { pulsa: 'gate/1' } }
    ]
  },
  {
    id: 'que-es-un-sonido',
    curso: 'ondas',
    version: 1,
    minutos: 4,
    antes: 'primer-sonido',
    fuentes: [{ libro: 'grogono', paginas: [11, 17], datos: true }],
    monta: [
      { mando: 'osc/1/range', poner: 'lo' },
      { mando: 'osc/1/frequency', poner: 6 },
      { mando: 'osc/1/sineLevel', poner: 0.9 },
      { mando: 'frecuencimetro/range', poner: 2 },
      ...SE_VE('osc/1/sineSaw')
    ],
    pasos: [
      { id: 'vibrar', meta: { mira: 'osciloscopio' } },
      { id: 'deprisa', meta: { mando: 'osc/1/range', es: 'hi' } },
      {
        id: 'volumen',
        meta: { mando: 'osc/1/sineLevel', entre: [0.5, 0.65], poner: 0.6 },
        compara: [{ mando: 'osc/1/sineLevel', poner: 0.9 }],
        dibujo: { ondas: [[3, 1], [3, 0.3]] }
      },
      {
        id: 'altura',
        monta: [{ mando: 'osc/1/sineLevel', poner: 0.9 }],
        meta: { mando: 'osc/1/frequency', entre: [6.6, 6.65], poner: 6.625 },
        compara: [{ mando: 'osc/1/frequency', poner: 6 }],
        dibujo: { ondas: [[2, 1], [4, 1]] }
      },
      { id: 'hercios', meta: { pin: ['audio', 'osc/1/sineSaw', 'frecuencimetro'] } },
      { id: 'jugar', meta: { mover: 'osc/1/frequency', cuanto: 0.3, de: 5.4, a: 7.2 } }
    ]
  },
  {
    id: 'hasta-donde-oyes',
    curso: 'ondas',
    version: 1,
    minutos: 4,
    antes: 'que-es-un-sonido',
    fuentes: [{ libro: 'grogono', paginas: [17, 18], experimento: 3, adaptado: true }],
    monta: [{ mando: 'osc/1/sineLevel', poner: 0.9 }, ...SE_VE('osc/1/sineSaw')],
    pasos: [
      { id: 'bajar', meta: { mando: 'osc/1/frequency', entre: [3.1, 3.5], poner: 3.3 }, dibujo: { oido: 12.5 } },
      {
        id: 'golpes',
        monta: [{ mando: 'osc/1/sineLevel', poner: 0 }],
        meta: { mando: 'osc/1/sawtoothLevel', entre: [0.7, 1], poner: 0.9 }
      },
      {
        id: 'juntarse',
        meta: { mando: 'osc/1/frequency', entre: [4.3, 4.7], poner: 4.5 },
        compara: [{ mando: 'osc/1/frequency', poner: 3.3 }],
        dibujo: { oido: 47 }
      },
      {
        id: 'subir',
        monta: [{ mando: 'osc/1/sawtoothLevel', poner: 0 }, { mando: 'osc/1/sineLevel', poner: 0.7 }, { mando: 'osc/1/frequency', poner: 8 }],
        meta: { mando: 'osc/1/frequency', entre: [9.3, 10], poner: 9.7 },
        dibujo: { oido: 15000 }
      },
      { id: 'jugar', meta: { mover: 'osc/1/frequency', cuanto: 0.6, de: 9.7, a: 4.5 } }
    ]
  },
  {
    id: 'fuerte-y-flojo',
    curso: 'ondas',
    version: 1,
    minutos: 5,
    antes: 'que-es-un-sonido',
    fuentes: [{ libro: 'grogono', paginas: [12, 13, 14, 17], experimento: 1, adaptado: true }],
    monta: [{ mando: 'osc/1/sineLevel', poner: 0.9 }, ...SE_VE('osc/1/sineSaw')],
    pasos: [
      { id: 'mirar', meta: { mira: 'osciloscopio' } },
      {
        id: 'mitad',
        meta: { mando: 'osc/1/sineLevel', entre: [0.73, 0.77], poner: 0.75 },
        compara: [{ mando: 'osc/1/sineLevel', poner: 0.9 }],
        dibujo: { ondas: [[3, 1], [3, 0.5]] }
      },
      {
        id: 'decima',
        meta: { mando: 'osc/1/sineLevel', entre: [0.4, 0.46], poner: 0.43 },
        compara: [{ mando: 'osc/1/sineLevel', poner: 0.9 }],
        dibujo: { ondas: [[3, 1], [3, 0.1]] }
      },
      { id: 'mando', meta: { mover: 'osc/1/sineLevel', cuanto: 0.25, de: 0.4, a: 0.9 }, dibujo: { nivel: 0.5 } },
      {
        id: 'grave',
        monta: [{ mando: 'osc/1/sineLevel', poner: 0.7 }, { mando: 'osc/1/frequency', poner: 6 }],
        meta: { mando: 'osc/1/frequency', entre: [4.6, 4.85], poner: 4.71 },
        compara: [{ mando: 'osc/1/frequency', poner: 6 }]
      },
      {
        id: 'agudo',
        monta: [{ mando: 'osc/1/frequency', poner: 7.5 }],
        meta: { mando: 'osc/1/frequency', entre: [8.35, 8.65], poner: 8.5 },
        compara: [{ mando: 'osc/1/frequency', poner: 4.71 }]
      }
    ]
  },
  {
    id: 'cuatro-ondas',
    curso: 'ondas',
    version: 2,
    minutos: 4,
    antes: 'primer-sonido',
    monta: [
      { mando: 'osc/1/sineLevel', poner: 0.9 },
      ...['osc/1/sineSaw', 'osc/1/triPulse'].flatMap(fila => [
        { pin: ['audio', fila, 'salida/1'] },
        { pin: ['audio', fila, 'osciloscopio/Y'] }
      ]),
      ...PANTALLA,
      ...CANAL_1
    ],
    pasos: [
      { id: 'seno', meta: { mira: 'osciloscopio' }, dibujo: { onda: 'seno' } },
      {
        id: 'triangulo',
        monta: [{ mando: 'osc/1/sineLevel', poner: 0 }],
        meta: { mando: 'osc/1/triangleLevel', entre: [0.7, 1], poner: 0.85 },
        compara: [{ mando: 'osc/1/triangleLevel', poner: 0 }, { mando: 'osc/1/sineLevel', poner: 0.9 }],
        dibujo: { onda: 'triangulo' }
      },
      {
        id: 'sierra',
        monta: [{ mando: 'osc/1/triangleLevel', poner: 0 }],
        meta: { mando: 'osc/1/sawtoothLevel', entre: [0.7, 1], poner: 0.9 },
        compara: [{ mando: 'osc/1/sawtoothLevel', poner: 0 }, { mando: 'osc/1/triangleLevel', poner: 0.85 }],
        dibujo: { onda: 'sierra' }
      },
      {
        id: 'pulso',
        monta: [{ mando: 'osc/1/sawtoothLevel', poner: 0 }],
        meta: { mando: 'osc/1/pulseLevel', entre: [0.7, 1], poner: 0.9 },
        compara: [{ mando: 'osc/1/pulseLevel', poner: 0 }, { mando: 'osc/1/sawtoothLevel', poner: 0.9 }],
        dibujo: { onda: 'pulso' }
      },
      { id: 'jugar', meta: { mover: 'osc/1/frequency', cuanto: 0.18, de: 5.4, a: 6.7 } }
    ]
  },
  {
    id: 'el-timbre',
    curso: 'ondas',
    version: 1,
    minutos: 5,
    antes: 'cuatro-ondas',
    fuentes: [{ libro: 'grogono', paginas: [18, 20], experimento: 4, adaptado: true }, { libro: 'handbook', paginas: [19], datos: true }],
    monta: [
      { mando: 'osc/1/sineLevel', poner: SENOS[0] },
      { mando: 'osc/2/frequency', poner: 6.625 },
      { mando: 'osc/3/frequency', poner: TERCERO },
      { mando: 'osc/4/frequency', poner: 7.25 },
      ...SE_VE('osc/1/sineSaw', 'osc/2/sineSaw', 'osc/3/sineSaw', 'osc/4/sineSaw')
    ],
    pasos: [
      { id: 'uno', meta: { mira: 'osciloscopio' }, dibujo: { onda: 'seno' } },
      {
        id: 'segundo',
        meta: { mando: 'osc/2/sineLevel', entre: [0.7, 0.8], poner: SENOS[1] },
        compara: [{ mando: 'osc/2/sineLevel', poner: 0 }],
        dibujo: { suma: 2 }
      },
      {
        id: 'cuatro',
        meta: [
          { mando: 'osc/3/sineLevel', entre: [0.6, 0.72], poner: SENOS[2] },
          { mando: 'osc/4/sineLevel', entre: [0.55, 0.67], poner: SENOS[3] }
        ],
        compara: [2, 3, 4].map(n => ({ mando: `osc/${n}/sineLevel`, poner: 0 })),
        dibujo: { suma: 4 }
      },
      {
        id: 'fuera',
        meta: { mando: 'osc/3/frequency', entre: [7.07, 7.15], poner: 7.1 },
        compara: [{ mando: 'osc/3/frequency', poner: TERCERO }],
        dibujo: { suma: 4, fuera: 3.39 }
      },
      {
        id: 'sierra',
        monta: [...SENOS.map((_, i) => ({ mando: `osc/${i + 1}/sineLevel`, poner: 0 })), { mando: 'osc/3/frequency', poner: TERCERO }],
        meta: { mando: 'osc/1/sawtoothLevel', entre: [0.7, 1], poner: 0.9 },
        compara: [{ mando: 'osc/1/sawtoothLevel', poner: 0 }, ...SENOS.map((v, i) => ({ mando: `osc/${i + 1}/sineLevel`, poner: v }))],
        dibujo: { onda: 'sierra' }
      }
    ]
  },
  {
    id: 'torcer-la-onda',
    curso: 'ondas',
    version: 1,
    minutos: 5,
    antes: 'el-timbre',
    fuentes: [{ libro: 'grogono', paginas: [18, 19], experimento: 4, adaptado: true }, { libro: 'handbook', paginas: [18, 19, 22, 23], datos: true }],
    monta: [{ mando: 'osc/1/sineLevel', poner: 0.9 }, ...SE_VE('osc/1/sineSaw', 'osc/1/triPulse')],
    pasos: [
      {
        id: 'simetria',
        meta: { mando: 'osc/1/sineSymmetry', entre: [0.58, 0.63], poner: 0.6 },
        compara: [{ mando: 'osc/1/sineSymmetry', poner: 0.5 }],
        dibujo: { onda: 'seno', simetria: 0.6 }
      },
      {
        id: 'al-reves',
        meta: { mando: 'osc/1/sineSymmetry', entre: [0.37, 0.42], poner: 0.4 },
        compara: [{ mando: 'osc/1/sineSymmetry', poner: 0.6 }],
        dibujo: { onda: 'seno', simetria: 0.4 }
      },
      {
        id: 'pulso',
        monta: [{ mando: 'osc/1/sineLevel', poner: 0 }, { mando: 'osc/1/pulseWidth', poner: 0.55 }, { mando: 'osc/1/pulseLevel', poner: 0.9 }],
        meta: { mando: 'osc/1/pulseWidth', entre: [0.33, 0.4], poner: 0.35 },
        compara: [{ mando: 'osc/1/pulseWidth', poner: 0.55 }],
        dibujo: { onda: 'pulso', ancho: 0.17 }
      },
      {
        id: 'hilo',
        meta: { mando: 'osc/1/pulseWidth', entre: [0.262, 0.285], poner: 0.27 },
        compara: [{ mando: 'osc/1/pulseWidth', poner: 0.35 }],
        dibujo: { onda: 'pulso', ancho: 0.04 }
      },
      { id: 'jugar', meta: { mover: 'osc/1/pulseWidth', cuanto: 0.2, de: 0.3, a: 0.8 } }
    ]
  },
  {
    id: 'dos-osciladores',
    curso: 'ondas',
    version: 1,
    minutos: 5,
    antes: 'el-timbre',
    fuentes: [{ libro: 'grogono', paginas: [17], datos: true }, { libro: 'handbook', paginas: [19], datos: true }],
    monta: [
      { mando: 'osc/1/triangleLevel', poner: 0.76 },
      { mando: 'osc/1/frequency', entre: [5.999, 6.001], poner: 6 },
      { mando: 'osc/2/frequency', poner: 6.03 },
      ...SE_VE('osc/1/sineSaw', 'osc/1/triPulse', 'osc/2/sineSaw', 'osc/2/triPulse')
    ],
    pasos: [
      {
        id: 'segundo',
        meta: { mando: 'osc/2/triangleLevel', entre: [0.72, 0.8], poner: 0.76 },
        compara: [{ mando: 'osc/2/triangleLevel', poner: 0 }],
        dibujo: { batidos: 4 }
      },
      {
        id: 'unisono',
        meta: { mando: 'osc/2/frequency', entre: [5.995, 6.005], poner: 6.002 },
        compara: [{ mando: 'osc/2/frequency', poner: 6.03 }]
      },
      {
        id: 'octava',
        monta: [1, 2].flatMap(n => [{ mando: `osc/${n}/triangleLevel`, poner: 0 }, { mando: `osc/${n}/sawtoothLevel`, poner: 0.76 }])
          .concat({ mando: 'osc/2/frequency', poner: 6.6 }),
        meta: { mando: 'osc/2/frequency', entre: [6.62, 6.63], poner: 6.625 },
        compara: [{ mando: 'osc/2/frequency', poner: 6.6 }],
        dibujo: { ondas: [[2, 1], [4, 1]] }
      },
      {
        id: 'quinta',
        monta: [{ mando: 'osc/2/frequency', poner: 6.4 }],
        meta: { mando: 'osc/2/frequency', entre: [6.361, 6.371], poner: 6.366 },
        compara: [{ mando: 'osc/2/frequency', poner: 6.4 }],
        dibujo: { ondas: [[2, 1], [3, 1]] }
      },
      { id: 'jugar', meta: { mover: 'osc/2/frequency', cuanto: 0.1, de: 6.366, a: 6.18 } }
    ]
  },
  {
    id: 'el-ruido',
    curso: 'ondas',
    version: 1,
    minutos: 4,
    antes: 'el-timbre',
    fuentes: [{ libro: 'grogono', paginas: [23], experimento: 6 }, { libro: 'handbook', paginas: [24], datos: true }, { libro: 'd100', paginas: [6], datos: true }],
    monta: [
      { mando: 'ruido/1/level', poner: 9 },
      { mando: 'ruido/1/colour', poner: 5 },
      { pin: ['audio', 'ruido/1', 'osciloscopio/Y'] },
      ...PANTALLA,
      ...CANAL_1
    ],
    pasos: [
      { id: 'pin', meta: { pin: ['audio', 'ruido/1', 'salida/1'] } },
      { id: 'mirar', meta: { mira: 'osciloscopio' }, dibujo: { ruido: 'blanco' } },
      {
        id: 'oscuro',
        meta: { mando: 'ruido/1/colour', entre: [0, 0.2], poner: 0 },
        compara: [{ mando: 'ruido/1/colour', poner: 5 }],
        dibujo: { ruido: 'oscuro' }
      },
      {
        id: 'claro',
        meta: { mando: 'ruido/1/colour', entre: [9.8, 10], poner: 10 },
        compara: [{ mando: 'ruido/1/colour', poner: 5 }],
        dibujo: { ruido: 'claro' }
      },
      { id: 'olas', monta: [{ mando: 'ruido/1/colour', poner: 0 }], meta: { mover: 'ruido/1/level', cuanto: 3, de: 9, a: 5 } }
    ]
  },
  {
    id: 'quitar-agudos',
    curso: 'filtros',
    version: 2,
    minutos: 4,
    antes: 'primer-sonido',
    fuentes: [{ libro: 'd100', paginas: [5], datos: true }],
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.9 },
      { mando: 'lp/1/frequency', poner: 10 },
      { mando: 'lp/1/level', poner: 6 },
      { pin: ['audio', 'lp/1', 'osciloscopio/Y'] },
      ...PANTALLA,
      ...CANAL_1
    ],
    pasos: [
      { id: 'filtro', meta: { mira: 'lp/1' }, dibujo: { filtro: 'lp', corte: 0.95 } },
      { id: 'pin-entrada', meta: { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] } },
      { id: 'pin-salida', meta: { pin: ['audio', 'lp/1', 'salida/1'] } },
      {
        id: 'cerrar',
        meta: { mando: 'lp/1/frequency', entre: [4.2, 5.2], poner: 4.7 },
        compara: [{ mando: 'lp/1/frequency', poner: 10 }],
        dibujo: { filtro: 'lp', corte: 0.3 }
      },
      { id: 'jugar', meta: { mover: 'lp/1/frequency', cuanto: 1, de: 4.2, a: 7 } }
    ]
  },
  {
    id: 'quitar-graves',
    curso: 'filtros',
    version: 1,
    minutos: 5,
    antes: 'quitar-agudos',
    fuentes: [{ libro: 'handbook', paginas: [25, 29, 30], datos: true }],
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.9 },
      { mando: 'hp/1/frequency', poner: 2 },
      { mando: 'hp/1/level', poner: 9 },
      { mando: 'lp/1/frequency', poner: 10 },
      { mando: 'lp/1/level', poner: 7 },
      ...CANAL_1
    ],
    pasos: [
      { id: 'filtro', meta: { mira: 'hp/1' }, dibujo: { filtro: 'hp', corte: 0.1 } },
      { id: 'pines', meta: [{ pin: ['audio', 'osc/1/sineSaw', 'hp/1'] }, { pin: ['audio', 'hp/1', 'salida/1'] }] },
      {
        id: 'subir',
        meta: { mando: 'hp/1/frequency', entre: [5.1, 5.6], poner: 5.3 },
        compara: [{ mando: 'hp/1/frequency', poner: 2 }],
        dibujo: { filtro: 'hp', corte: 0.35 }
      },
      {
        id: 'encadenar',
        meta: [
          { sinPin: ['audio', 'hp/1', 'salida/1'] },
          { pin: ['audio', 'hp/1', 'lp/1'] },
          { pin: ['audio', 'lp/1', 'salida/1'] }
        ]
      },
      {
        id: 'banda',
        meta: { mando: 'lp/1/frequency', entre: [5.1, 5.7], poner: 5.4 },
        compara: [{ mando: 'lp/1/frequency', poner: 10 }],
        dibujo: { filtro: 'banda', corte: [0.35, 0.55] }
      },
      { id: 'jugar', meta: { mover: 'hp/1/frequency', cuanto: 0.5, de: 4.2, a: 5.8 } }
    ]
  },
  {
    id: 'resonancia',
    curso: 'filtros',
    version: 1,
    minutos: 5,
    antes: 'quitar-agudos',
    fuentes: [{ libro: 'handbook', paginas: [25, 26, 29], datos: true }],
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.9 },
      { mando: 'osc/1/frequency', poner: GRAVE },
      { mando: 'lp/1/frequency', poner: 4.6 },
      { mando: 'lp/1/level', poner: 6 },
      UN_DO,
      { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] },
      { pin: ['audio', 'lp/1', 'salida/1'] },
      ...CANAL_1
    ],
    pasos: [
      {
        id: 'realzar',
        meta: { mando: 'lp/1/response', entre: [2.4, 3], poner: 2.8 },
        compara: [{ mando: 'lp/1/response', poner: 0 }],
        dibujo: { filtro: 'lp', corte: sitioDelArmonico(4), realza: 0.8 }
      },
      { id: 'barrer', meta: { mover: 'lp/1/frequency', cuanto: 0.8, de: 4, a: 5.6 } },
      {
        id: 'canta-solo',
        monta: [{ mando: 'lp/1/frequency', poner: 4 }],
        meta: [{ sinPin: ['audio', 'osc/1/sineSaw', 'lp/1'] }, { mando: 'lp/1/response', entre: [4.5, 7], poner: 5 }],
        dibujo: { onda: 'seno' }
      },
      { id: 'pin-teclado', meta: { pin: ['control', 'teclado/upper/pitch', 'lp/1/frequency'] } },
      { id: 'tocar', meta: { pulsa: 'tecla/upper', veces: 4 } }
    ]
  },
  {
    id: 'buscar-armonicos',
    curso: 'filtros',
    version: 1,
    minutos: 5,
    antes: 'resonancia',
    fuentes: [{ libro: 'grogono', paginas: [21, 22], experimento: 5, adaptado: true }],
    monta: [
      // Poco volumen a la entrada, como pide el libro: así el filtro separa mejor
      { mando: 'osc/1/sawtoothLevel', poner: 0.6 },
      { mando: 'osc/1/frequency', poner: GRAVE },
      { mando: 'lp/1/frequency', poner: armonico(1) },
      { mando: 'lp/1/level', poner: 8 },
      { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] },
      { pin: ['audio', 'osc/1/triPulse', 'lp/1'] },
      { pin: ['audio', 'lp/1', 'salida/1'] },
      ...CANAL_1
    ],
    pasos: [
      {
        id: 'afilar',
        meta: { mando: 'lp/1/response', entre: [2.8, 3.1], poner: 3 },
        dibujo: { filtro: 'lp', corte: sitioDelArmonico(1), realza: 1 }
      },
      { id: 'barrer', meta: { mover: 'lp/1/frequency', cuanto: 1, de: armonico(1), a: armonico(8) } },
      {
        id: 'quinto',
        meta: { mando: 'lp/1/frequency', entre: [4.69, 4.76], poner: armonico(5) },
        compara: [{ mando: 'lp/1/response', poner: 0 }],
        dibujo: { filtro: 'lp', corte: sitioDelArmonico(5), realza: 1 }
      },
      { id: 'pulso', meta: [{ mando: 'osc/1/sawtoothLevel', entre: [0, 0.02], poner: 0 }, { mando: 'osc/1/pulseLevel', entre: [0.5, 0.7], poner: 0.6 }] },
      {
        id: 'cuarto',
        meta: { mando: 'lp/1/frequency', entre: [4.55, 4.61], poner: armonico(4) },
        compara: [{ mando: 'lp/1/frequency', poner: armonico(5) }],
        dibujo: { filtro: 'lp', corte: sitioDelArmonico(4), realza: 1, de: 'pulso' }
      }
    ]
  },
  {
    id: 'ruido-afinado',
    curso: 'filtros',
    version: 1,
    minutos: 5,
    antes: 'resonancia',
    fuentes: [{ libro: 'handbook', paginas: [27, 28], datos: true }, { libro: 'grogono', paginas: [25], datos: true }],
    monta: [
      { mando: 'ruido/1/level', poner: 7 },
      { mando: 'lp/1/frequency', poner: 5 },
      { mando: 'lp/1/level', poner: 9 },
      UN_DO,
      ...CANAL_1
    ],
    pasos: [
      { id: 'pines', meta: [{ pin: ['audio', 'ruido/1', 'lp/1'] }, { pin: ['audio', 'lp/1', 'salida/1'] }] },
      { id: 'viento', meta: { mover: 'lp/1/frequency', cuanto: 0.8, de: 4.4, a: 5.8 }, dibujo: { filtro: 'lp', corte: 0.5, de: 'ruido' } },
      {
        id: 'silbar',
        monta: [{ mando: 'lp/1/frequency', poner: 4 }],
        meta: { mando: 'lp/1/response', entre: [3.1, 3.4], poner: 3.2 },
        compara: [{ mando: 'lp/1/response', poner: 0 }],
        dibujo: { filtro: 'lp', corte: 0.5, realza: 1, de: 'ruido' }
      },
      { id: 'pin-teclado', meta: { pin: ['control', 'teclado/upper/pitch', 'lp/1/frequency'] } },
      { id: 'tocar', meta: { pulsa: 'tecla/upper', veces: 4 } },
      { id: 'jugar', meta: { mover: 'lp/1/response', cuanto: 0.4, de: 2.6, a: 3.8 } }
    ]
  },
  {
    id: 'banco-de-octavas',
    curso: 'filtros',
    version: 1,
    minutos: 5,
    antes: 'quitar-graves',
    fuentes: [{ libro: 'handbook', paginas: [47, 48], datos: true }],
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.8 },
      { mando: 'osc/1/frequency', poner: GRAVE },
      ...CANAL_1
    ],
    pasos: [
      { id: 'banco', meta: { mira: 'octava' }, dibujo: { octavas: Array(8).fill(10) } },
      { id: 'pines', meta: [{ pin: ['audio', 'osc/1/sineSaw', 'octava'] }, { pin: ['audio', 'octava', 'salida/1'] }] },
      {
        id: 'sin-graves',
        meta: bandas([1, 2, 3]),
        compara: [1, 2, 3].map(n => ({ mando: `octava/${n}`, poner: 10 })),
        dibujo: { octavas: [0, 0, 0, 10, 10, 10, 10, 10] }
      },
      {
        id: 'una-sola',
        meta: bandas([4, 6, 7, 8]),
        compara: [4, 6, 7, 8].map(n => ({ mando: `octava/${n}`, poner: 10 })),
        dibujo: { octavas: [0, 0, 0, 0, 10, 0, 0, 0] }
      },
      { id: 'mover-la-nota', meta: { mover: 'osc/1/frequency', cuanto: 0.4, de: 4.9, a: 6 } },
      {
        id: 'otra-vocal',
        meta: [...bandas([5]), { mando: 'octava/3', entre: [8, 10], poner: 10 }],
        compara: [{ mando: 'octava/5', poner: 10 }, { mando: 'octava/3', poner: 0 }],
        dibujo: { octavas: [0, 0, 10, 0, 0, 0, 0, 0] }
      }
    ]
  },
  {
    id: 'de-un-pitido-a-una-nota',
    curso: 'envolventes',
    version: 1,
    minutos: 4,
    antes: 'primer-sonido',
    fuentes: [{ libro: 'grogono', paginas: [14, 15], experimento: 2, adaptado: true }, { libro: 'handbook', paginas: [34], datos: true }],
    monta: [
      { mando: 'osc/1/triangleLevel', poner: 0.85 },
      DE_LA_VOZ,
      ...env(1, { signalLevel: 8, release: 4 }),
      ...CANAL_1
    ],
    pasos: [
      { id: 'pitido', meta: { mira: 'env/1' }, dibujo: { envolvente: { ataque: 0.06, caida: 0.15, sostenido: 0.6, extincion: 0.2 }, pulsos: [[0.12, 0.6]] } },
      { id: 'desviar', meta: [{ sinPin: DE_LA_VOZ.pin }, ...POR_LA_ENVOLVENTE('osc/1/triPulse')] },
      { id: 'pulsar', meta: { pulsa: 'gate/1', veces: 3 }, dibujo: { envolvente: { sostenido: 1, extincion: 0.02 }, pulsos: [[0.06, 0.16], [0.28, 0.6], [0.74, 0.84]] } },
      {
        id: 'apagarse',
        meta: [{ mando: 'env/1/release', entre: [6.2, 7.2], poner: 6.7 }, { pulsa: 'gate/1' }],
        dibujo: { envolvente: { sostenido: 1, extincion: 0.45 }, pulsos: [[0.1, 0.3]], este: 'extincion' }
      },
      { id: 'otra-altura', meta: [{ mover: 'osc/1/frequency', cuanto: 0.4, de: 5, a: 7.2 }, { pulsa: 'gate/1', veces: 2 }] }
    ]
  },
  {
    id: 'los-cuatro-tiempos',
    curso: 'envolventes',
    version: 1,
    minutos: 6,
    antes: 'de-un-pitido-a-una-nota',
    fuentes: [{ libro: 'grogono', paginas: [14, 15, 16], experimento: 2, adaptado: true }],
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.7 },
      ...POR_LA_ENVOLVENTE('osc/1/sineSaw'),
      ...env(1, { signalLevel: 8, attack: 0, decay: 5, sustain: 10, release: 3 }),
      ...CANAL_1
    ],
    pasos: [
      { id: 'cuatro', meta: { mira: 'env/1' }, dibujo: { envolvente: { ataque: 0.12, caida: 0.2, sostenido: 0.5, extincion: 0.25 }, pulsos: [[0.05, 0.65]] } },
      {
        id: 'golpe',
        meta: [{ mando: 'env/1/sustain', entre: [0, 0.6], poner: 0 }, MANTENER(1)],
        dibujo: { envolvente: { caida: 0.12, sostenido: 0 }, pulsos: [[0.1, 0.75]], este: 'caida' }
      },
      {
        id: 'cuerda',
        meta: [{ mando: 'env/1/decay', entre: [6.6, 7.4], poner: 7 }, MANTENER(1)],
        dibujo: { envolvente: { caida: 0.55, sostenido: 0 }, pulsos: [[0.1, 0.75]], este: 'caida' }
      },
      {
        id: 'sostener',
        monta: [{ mando: 'env/1/decay', poner: 5.5 }],
        meta: [{ mando: 'env/1/sustain', entre: [5.4, 6.1], poner: 5.8 }, MANTENER(1.5)],
        dibujo: { envolvente: { caida: 0.2, sostenido: 0.45, extincion: 0.02 }, pulsos: [[0.1, 0.8]], este: 'sostenido' }
      },
      {
        id: 'soplo',
        meta: [{ mando: 'env/1/attack', entre: [5.6, 6.4], poner: 6 }, MANTENER(1)],
        compara: [{ mando: 'env/1/attack', poner: 0 }],
        dibujo: { envolvente: { ataque: 0.25, caida: 0.2, sostenido: 0.6, extincion: 0.02 }, pulsos: [[0.1, 0.8]], este: 'ataque' }
      },
      {
        id: 'arco',
        meta: [{ mando: 'env/1/attack', entre: [6.45, 7.1], poner: 6.7 }, { mando: 'env/1/release', entre: [6.2, 7.2], poner: 6.7 }, MANTENER(1.5)],
        compara: [{ mando: 'env/1/attack', poner: 0 }, { mando: 'env/1/decay', poner: 7 }, { mando: 'env/1/sustain', poner: 0 }, { mando: 'env/1/release', poner: 3 }],
        dibujo: { envolvente: { ataque: 0.3, caida: 0.15, sostenido: 0.7, extincion: 0.35 }, pulsos: [[0.05, 0.6]], este: 'extincion' }
      }
    ]
  },
  {
    id: 'el-retardo',
    curso: 'envolventes',
    version: 1,
    minutos: 5,
    antes: 'los-cuatro-tiempos',
    fuentes: [{ libro: 'handbook', paginas: [34, 36, 38], datos: true }],
    // El pulso del oscilador 10 da un golpe cada 2,3 segundos, y dura la mitad: 1,15. Do, sol y el do de arriba
    monta: [
      ...[AGUDO, AGUDO + 0.625 * 7 / 12, AGUDO + 0.625].flatMap((poner, i) => [
        { mando: `osc/${i + 1}/triangleLevel`, poner: 0.85 }, { mando: `osc/${i + 1}/frequency`, poner },
        ...POR_LA_ENVOLVENTE(`osc/${i + 1}/triPulse`, i + 1),
        ...env(i + 1, { mode: MODOS.triggered, attack: 0, decay: 5.5, sustain: 0, release: 5.5, signalLevel: 7 })
      ]),
      { mando: 'osc/10/range', es: 'lo' }, { mando: 'osc/10/frequency', poner: 5.6 }, { mando: 'osc/10/pulseLevel', poner: 0.9 },
      { pin: ['control', 'osc/10/triPulse', 'env/1/key'] },
      ...CANAL_1
    ],
    pasos: [
      { id: 'llamador', meta: { mira: 'osc/10' } },
      { id: 'a-la-vez', meta: { pin: ['control', 'osc/10/triPulse', 'env/2/key'] }, dibujo: { envolvente: [PLUMAZO(0), PLUMAZO(0)], pulsos: LLAMADAS } },
      {
        id: 'detras',
        meta: { mando: 'env/2/delay', entre: [0.75, 0.9], poner: 0.82 },
        compara: [{ mando: 'env/2/delay', poner: 0 }],
        dibujo: { envolvente: [PLUMAZO(0), PLUMAZO(0.08)], pulsos: LLAMADAS }
      },
      {
        id: 'la-tercera',
        meta: [{ pin: ['control', 'osc/10/triPulse', 'env/3/key'] }, { mando: 'env/3/delay', entre: [0.98, 1.15], poner: 1.05 }],
        dibujo: { envolvente: [PLUMAZO(0), PLUMAZO(0.08), PLUMAZO(0.16)], pulsos: LLAMADAS }
      },
      {
        id: 'demasiado',
        meta: { mando: 'env/2/delay', entre: [2, 10], poner: 3 },
        compara: [{ mando: 'env/2/delay', poner: 0.82 }],
        dibujo: { envolvente: [PLUMAZO(0), PLUMAZO(0.6), PLUMAZO(0.16)], pulsos: LLAMADAS }
      }
    ]
  },
  {
    id: 'la-que-se-repite',
    curso: 'envolventes',
    version: 1,
    minutos: 6,
    antes: 'los-cuatro-tiempos',
    fuentes: [{ libro: 'handbook', paginas: [34, 35, 36], datos: true }],
    monta: [
      ...TRIANGULO, ALTURA_1, ...DISPARO_1, UN_DO,
      ...POR_LA_ENVOLVENTE('osc/1/triPulse'),
      ...env(1, { signalLevel: 8, attack: 3, decay: 5, sustain: 5.5, release: 4.5 }),
      ...CANAL_1
    ],
    pasos: [
      { id: 'gated', meta: { pulsa: 'tecla/upper', dura: 1 }, dibujo: { envolvente: EN_MODO('gated'), pulsos: DOS_TECLAS } },
      { id: 'triggered', meta: [{ mando: 'env/1/mode', es: MODOS.triggered }, { pulsa: 'tecla/upper', dura: 1 }], dibujo: { envolvente: EN_MODO('triggered'), pulsos: DOS_TECLAS } },
      { id: 'libre', meta: { mando: 'env/1/mode', es: MODOS.libre }, dibujo: { envolvente: EN_MODO('libre') } },
      {
        id: 'deprisa',
        meta: [{ mando: 'env/1/decay', entre: [2.5, 3.5], poner: 3 }, { mando: 'env/1/release', entre: [2.5, 3.5], poner: 3 }],
        compara: [{ mando: 'env/1/decay', poner: 5 }, { mando: 'env/1/release', poner: 4.5 }],
        dibujo: { envolvente: { ...EN_MODO('libre'), ataque: 0.005, caida: 0.03, extincion: 0.02 } }
      },
      { id: 'rafagas', meta: [{ mando: 'env/1/mode', es: MODOS.rafagas }, { pulsa: 'tecla/upper', dura: 1 }], dibujo: { envolvente: { ...EN_MODO('rafagas'), ataque: 0.005, caida: 0.03, extincion: 0.02 }, pulsos: DOS_TECLAS } },
      { id: 'hold', meta: [{ mando: 'env/1/mode', es: MODOS.hold }, { pulsa: 'tecla/upper' }], dibujo: { envolvente: EN_MODO('hold'), pulsos: [[0.1, 0.18]], este: 'sostenido' } },
      { id: 'callarla', meta: { mando: 'env/1/mode', es: MODOS.gated } }
    ]
  },
  {
    id: 'mover-otra-cosa',
    curso: 'envolventes',
    version: 1,
    minutos: 6,
    antes: 'la-que-se-repite',
    fuentes: [{ libro: 'grogono', paginas: [27, 28], experimento: 8, adaptado: true }],
    // La envolvente se repite sola, cada segundo y medio largo; el osciloscopio, a su paso más lento y con un solo haz
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.9 }, { mando: 'osc/1/frequency', poner: GRAVE },
      { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] }, { pin: ['audio', 'lp/1', 'salida/1'] },
      { mando: 'lp/1/frequency', poner: 4 }, { mando: 'lp/1/response', poner: 2 }, { mando: 'lp/1/level', poner: 7 },
      ...env(1, { mode: MODOS.libre, attack: 6, decay: 5.8, sustain: 4, release: 5.5, envelopeLevel: 0 }),
      { mando: 'osciloscopio/mode', poner: 3 }, { mando: 'osciloscopio/timebase', poner: 0 }, { mando: 'osciloscopio/positionCh2', poner: -2 },
      ...CANAL_1
    ],
    pasos: [
      { id: 'verla', meta: [{ pin: ['control', 'env/1', 'osciloscopio/Y'] }, { mando: 'env/1/envelopeLevel', entre: [2, 3], poner: 2.5 }], dibujo: { envolvente: SOLA(1) } },
      { id: 'al-filtro', meta: AL_FILTRO, compara: [{ mando: 'env/1/envelopeLevel', poner: 0 }], dibujo: { filtro: 'lp', corte: 0.7, realza: 0.4 } },
      {
        id: 'del-reves',
        monta: [{ mando: 'lp/1/frequency', poner: 6 }],
        meta: { mando: 'env/1/envelopeLevel', entre: [-3, -1.5], poner: -2.3 },
        compara: [{ mando: 'env/1/envelopeLevel', poner: 2.5 }, { mando: 'lp/1/frequency', poner: 4 }],
        dibujo: { envolvente: SOLA(-1) }
      },
      {
        id: 'a-la-altura',
        monta: [{ mando: 'env/1/envelopeLevel', poner: 1 }],
        meta: [{ sinPin: AL_FILTRO.pin }, { pin: ['control', 'env/1', 'osc/1/frequency'] }],
        dibujo: { envolvente: SOLA(1) }
      },
      { id: 'jugar', meta: { mover: 'env/1/envelopeLevel', cuanto: 0.7, de: -1, a: 2 } }
    ]
  },
  {
    id: 'mandar-en-la-envolvente',
    curso: 'envolventes',
    version: 1,
    minutos: 6,
    antes: 'mover-otra-cosa',
    fuentes: [{ libro: 'handbook', paginas: [38], datos: true }],
    monta: [
      ...TRIANGULO, ALTURA_1, ...DISPARO_1, UN_DO,
      ...POR_LA_ENVOLVENTE('osc/1/triPulse'),
      ...env(1, { signalLevel: 8, attack: 0, decay: 5.5, sustain: 0, release: 5 }),
      { mando: 'joystick/left/rangeY', poner: 3 },
      ...CANAL_1
    ],
    pasos: [
      { id: 'iguales', meta: [TECLA(36), TECLA(84)], dibujo: { envolvente: { caida: 0.18, sostenido: 0 }, pulsos: GRAVE_Y_AGUDA } },
      { id: 'mas-voltios', meta: [LA_ALTURA_AL_DECAY, TECLA(36), TECLA(84, 2)], dibujo: { envolvente: DE_DOS(0.04, 0.4), pulsos: GRAVE_Y_AGUDA } },
      { id: 'invertor', meta: [{ sinPin: LA_ALTURA_AL_DECAY.pin }, { pin: ['control', 'teclado/upper/pitch', 'invertor'] }, DEL_INVERTOR] },
      {
        id: 'como-un-piano',
        monta: [{ mando: 'env/1/decay', poner: 7.5 }],
        meta: [{ mando: 'invertor/gain', entre: [-2.6, -1.4], poner: -2 }, TECLA(36, 2), TECLA(84)],
        dibujo: { envolvente: DE_DOS(0.4, 0.04), pulsos: GRAVE_Y_AGUDA }
      },
      {
        id: 'joystick',
        monta: [{ sinPin: DEL_INVERTOR.pin }, UN_DO, ...env(1, { mode: MODOS.libre, attack: 4, decay: 5, sustain: 4, release: 5 })],
        meta: [...['attack', 'decay', 'release'].map(que => ({ pin: ['control', 'joystick/left/y', `env/1/${que}`] })), { mover: 'joystick/left/y', cuanto: 0.5, de: -1, a: 1 }]
      }
    ]
  },
  {
    id: 'mando-que-se-mueve-solo',
    curso: 'control',
    version: 1,
    minutos: 5,
    antes: 'quitar-agudos',
    fuentes: [{ libro: 'grogono', experimento: 9, paginas: [29], adaptado: true }],
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.85 }, { mando: 'osc/1/frequency', poner: GRAVE },
      { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] }, { pin: ['audio', 'lp/1', 'salida/1'] },
      { mando: 'lp/1/frequency', poner: 5 }, { mando: 'lp/1/response', poner: 2 }, { mando: 'lp/1/level', poner: 8.5 },
      { mando: 'osc/10/range', es: 'lo' }, { mando: 'osc/10/frequency', poner: 6 },
      { mando: 'osciloscopio/mode', poner: 3 }, { mando: 'osciloscopio/timebase', poner: 0 },
      ...PANTALLA, { mando: 'osciloscopio/positionCh2', poner: 0 },
      ...CANAL_1
    ],
    pasos: [
      { id: 'a-mano', meta: { mover: 'lp/1/frequency', cuanto: 1, de: 5, a: 7 }, dibujo: { filtro: 'lp', corte: 0.4, realza: 0.2 } },
      {
        id: 'ver',
        meta: [{ pin: ['control', 'osc/10/triPulse', 'osciloscopio/Y'] }, { mando: 'osc/10/triangleLevel', entre: [0.6, 0.78], poner: 0.7 }]
      },
      { id: 'mirarlo', meta: { mira: 'osciloscopio' } },
      {
        id: 'al-filtro',
        monta: [{ mando: 'lp/1/frequency', poner: 5 }],
        meta: { pin: ['control', 'osc/10/triPulse', 'lp/1/frequency'] },
        compara: [{ mando: 'osc/10/triangleLevel', poner: 0 }],
        dibujo: { altura: 0.45, vueltas: 3, con: 'triangulo' }
      },
      {
        id: 'cuanto',
        meta: { mando: 'osc/10/triangleLevel', entre: [0.8, 0.96], poner: 0.88 },
        compara: [{ mando: 'osc/10/triangleLevel', poner: 0.7 }],
        dibujo: { altura: 0.95, vueltas: 3, con: 'triangulo' }
      },
      { id: 'se-suma', meta: { mover: 'lp/1/frequency', cuanto: 1, de: 5, a: 3.5 } },
      {
        id: 'a-saltos',
        monta: [{ mando: 'lp/1/frequency', poner: 5 }],
        meta: [{ mando: 'osc/10/triangleLevel', entre: [0, 0.1], poner: 0 }, { mando: 'osc/10/pulseLevel', entre: [0.74, 0.94], poner: 0.85 }],
        compara: [{ mando: 'osc/10/triangleLevel', poner: 0.88 }, { mando: 'osc/10/pulseLevel', poner: 0 }]
      }
    ]
  },
  {
    id: 'vibrato-y-sirena',
    curso: 'control',
    version: 2,
    minutos: 5,
    antes: 'primer-sonido',
    fuentes: [
      { libro: 'grogono', experimento: 9, paginas: [29, 33], adaptado: true },
      { libro: 'handbook', paginas: [53], datos: true }
    ],
    monta: [
      { mando: 'osc/1/sineLevel', poner: 0.9 },
      { pin: ['audio', 'osc/1/sineSaw', 'salida/1'] },
      ...CANAL_1,
      { mando: 'osc/10/range', es: 'lo' },
      { mando: 'osc/10/frequency', poner: 8 }
    ],
    pasos: [
      { id: 'lento', meta: { mira: 'osc/10' } },
      { id: 'pin-control', meta: { pin: ['control', 'osc/10/sineSaw', 'osc/1/frequency'] } },
      {
        id: 'vibrato',
        meta: { mando: 'osc/10/sineLevel', entre: [0.16, 0.44], poner: 0.25 },
        compara: [{ mando: 'osc/10/sineLevel', poner: 0 }],
        dibujo: { altura: 0.16, vueltas: 8 }
      },
      { id: 'frenar', meta: { mando: 'osc/10/frequency', entre: [5.5, 7.1], poner: 6.4 } },
      {
        id: 'sirena',
        meta: { mando: 'osc/10/sineLevel', entre: [0.6, 0.83], poner: 0.68 },
        compara: [{ mando: 'osc/10/sineLevel', poner: 0.25 }, { mando: 'osc/10/frequency', poner: 8 }],
        dibujo: { altura: 0.95, vueltas: 2 }
      }
    ]
  },
  {
    id: 'tremolo',
    curso: 'control',
    version: 1,
    minutos: 5,
    antes: 'vibrato-y-sirena',
    fuentes: [{ libro: 'grogono', paginas: [33], adaptado: true }],
    monta: [
      { mando: 'osc/1/sineLevel', poner: 0.9 },
      { pin: ['audio', 'osc/1/sineSaw', 'salida/1'] },
      ...CANAL_1,
      { mando: 'osc/10/range', es: 'lo' },
      { mando: 'osc/10/frequency', poner: 8 }
    ],
    pasos: [
      { id: 'pin', meta: { pin: AL_VOLUMEN } },
      {
        id: 'tremolo',
        meta: { mando: 'osc/10/sineLevel', entre: [0.5, 0.68], poner: 0.6 },
        compara: [{ mando: 'osc/10/sineLevel', poner: 0 }],
        dibujo: { volumen: 0.45, vueltas: 8 }
      },
      {
        id: 'despacio',
        meta: { mando: 'osc/10/frequency', entre: [5.8, 6.8], poner: 6.4 },
        dibujo: { volumen: 0.45, vueltas: 2 }
      },
      {
        id: 'a-golpes',
        monta: [{ mando: 'osc/10/sineLevel', poner: 0 }, { mando: 'osc/10/frequency', poner: 7 }],
        meta: [{ pin: ['control', 'osc/10/triPulse', 'salida/1/level'] }, { mando: 'osc/10/pulseLevel', entre: [0.6, 0.8], poner: 0.7 }],
        dibujo: { volumen: 0.75, vueltas: 4, golpes: true }
      },
      {
        id: 'vibrato',
        monta: [{ mando: 'osc/10/pulseLevel', poner: 0 }, { mando: 'osc/10/frequency', poner: 8 }, { mando: 'osc/10/sineLevel', poner: 0.25 }],
        meta: [{ sinPin: AL_VOLUMEN }, DEL_LENTO],
        compara: [{ mando: 'osc/10/sineLevel', poner: 0 }],
        dibujo: { altura: 0.16, vueltas: 8 }
      }
    ]
  },
  {
    id: 'joystick',
    curso: 'control',
    version: 1,
    minutos: 5,
    antes: 'mando-que-se-mueve-solo',
    fuentes: [{ libro: 'handbook', paginas: [60], datos: true }],
    // El Range, de 0 a 10, son de 0 a 8 voltios a cada lado: a 10, la altura se va de lo que se oye; a 1,5, poco más de una octava
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.85 }, { mando: 'osc/1/frequency', poner: GRAVE },
      { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] }, { pin: ['audio', 'lp/1', 'salida/1'] },
      { mando: 'lp/1/frequency', poner: 5 }, { mando: 'lp/1/response', poner: 2 }, { mando: 'lp/1/level', poner: 8.5 },
      { mando: 'joystick/left/rangeY', poner: 10 }, { mando: 'joystick/left/rangeX', poner: 3 }, ...PALANCA_EN_MEDIO,
      ...CANAL_1
    ],
    pasos: [
      { id: 'dos-voltajes', meta: { mira: 'joystick/left' } },
      { id: 'pin-altura', meta: { pin: ['control', 'joystick/left/y', 'osc/1/frequency'] } },
      { id: 'demasiado', meta: { mover: 'joystick/left/y', cuanto: 0.2, de: 0, a: 0.4 } },
      {
        id: 'margen',
        monta: PALANCA_EN_MEDIO,
        meta: [{ mando: 'joystick/left/rangeY', entre: [0.75, 2.25], poner: 1.5 }, { mover: 'joystick/left/y', cuanto: 0.4, de: -0.8, a: 0.8 }],
        dibujo: { altura: 0.3, vueltas: 2 }
      },
      {
        id: 'filtro',
        monta: PALANCA_EN_MEDIO,
        meta: [{ pin: ['control', 'joystick/left/x', 'lp/1/frequency'] }, { mover: 'joystick/left/x', cuanto: 0.4, de: -0.8, a: 0.8 }]
      },
      {
        id: 'en-diagonal',
        monta: PALANCA_EN_MEDIO,
        meta: [{ mover: 'joystick/left/y', cuanto: 0.4, de: -0.8, a: 0.8 }, { mover: 'joystick/left/x', cuanto: 0.4, de: -0.8, a: 0.8 }],
        compara: PALANCA_EN_MEDIO
      }
    ]
  },
  {
    id: 'azar',
    curso: 'control',
    version: 1,
    minutos: 5,
    antes: 'joystick',
    fuentes: [{ libro: 'handbook', paginas: [63, 64, 65], datos: true }],
    // Mean y Variance van de −5 a 5: Variance no está quieto a cero, sino a −5. Voltage 1, a 7, es poco más de una octava; a 10, cinco
    monta: [
      { mando: 'osc/1/triangleLevel', poner: 0.9 }, { mando: 'osc/1/frequency', poner: 6.6 },
      { pin: ['audio', 'osc/1/triPulse', 'salida/1'] },
      { mando: 'azar/mean', poner: 0 }, { mando: 'azar/variance', poner: -5 }, { mando: 'azar/voltage1', poner: 0 },
      ...CANAL_1
    ],
    pasos: [
      { id: 'que-es', meta: { mira: 'azar' } },
      {
        id: 'a-la-altura',
        meta: [{ pin: ['control', 'azar/voltage1', 'osc/1/frequency'] }, { mando: 'azar/voltage1', entre: [6.3, 7.7], poner: 7 }],
        dibujo: { saltos: 0.35, cuantos: 7 }
      },
      {
        id: 'a-tope',
        meta: { mando: 'azar/voltage1', entre: [9, 10], poner: 10 },
        compara: [{ mando: 'azar/voltage1', poner: 7 }],
        dibujo: { saltos: 1, cuantos: 7 }
      },
      {
        id: 'mean',
        monta: [{ mando: 'azar/voltage1', poner: 7 }],
        meta: { mando: 'azar/mean', entre: [1.3, 2.7], poner: 2 },
        compara: [{ mando: 'azar/mean', poner: 0 }],
        dibujo: { saltos: 0.35, cuantos: 28 }
      },
      {
        id: 'variance',
        monta: [{ mando: 'azar/mean', poner: 1 }],
        meta: { mando: 'azar/variance', entre: [1.5, 5], poner: 3 },
        compara: [{ mando: 'azar/variance', poner: -5 }],
        dibujo: { saltos: 0.35, cuantos: 20, desiguales: true }
      },
      {
        id: 'temblor',
        monta: [{ mando: 'azar/mean', poner: 2.5 }, { mando: 'azar/variance', poner: -2 }],
        meta: { mando: 'azar/voltage1', entre: [1.3, 2.7], poner: 2 },
        compara: [{ mando: 'azar/voltage1', poner: 0 }],
        dibujo: { saltos: 0.1, cuantos: 40, desiguales: true }
      }
    ]
  },
  {
    id: 'teclado-altura',
    curso: 'teclados',
    version: 1,
    minutos: 4,
    antes: 'vibrato-y-sirena',
    fuentes: [{ libro: 'handbook', paginas: [54, 56], datos: true }, { libro: 'd100', paginas: [14], datos: true }],
    monta: [...TRIANGULO, { pin: ['audio', 'osc/1/triPulse', 'salida/1'] }, ...CANAL_1],
    pasos: [
      { id: 'ir', meta: { vista: 'teclados' } },
      { id: 'nada', meta: { pulsa: 'tecla/upper', veces: 2 } },
      { id: 'pin-altura', meta: ALTURA_1 },
      { id: 'melodia', meta: { pulsa: 'tecla/upper', veces: 4 }, dibujo: { notas: [0, 4, 7, 12] } },
      { id: 'transportar', meta: { mover: 'osc/1/frequency', cuanto: 0.25, de: 4.8, a: 6.05 } }
    ]
  },
  {
    id: 'teclado-disparo',
    curso: 'teclados',
    version: 1,
    minutos: 5,
    antes: 'teclado-altura',
    fuentes: [{ libro: 'handbook', paginas: [54, 56], datos: true }],
    monta: [...TRIANGULO, UN_DO, { pin: ['audio', 'osc/1/triPulse', 'env/1'] }, ...ENVOLVENTE_1, { mando: 'env/1/release', poner: 4 }, ALTURA_1, ...CANAL_1],
    pasos: [
      { id: 'a-mano', meta: { pulsa: 'gate/1', veces: 2 } },
      { id: 'pin-disparo', meta: { pin: ['control', 'teclado/upper/gate', 'env/1/key'] } },
      { id: 'cuanto', meta: { mando: 'teclado/upper/gateLevel', entre: [2, 5], poner: 5 } },
      { id: 'tocar', meta: { pulsa: 'tecla/upper', veces: 3 }, dibujo: { notas: [0, 4, 7], puerta: 'sueltas' } },
      {
        id: 'cola',
        meta: [{ mando: 'env/1/release', entre: [6, 7.2], poner: 6.6 }, { pulsa: 'tecla/upper', veces: 2 }],
        dibujo: { notas: [0, 4, 7], puerta: 'sueltas', cola: 1 }
      }
    ]
  },
  {
    id: 'teclado-pulsacion',
    curso: 'teclados',
    version: 1,
    minutos: 6,
    antes: 'teclado-disparo',
    fuentes: [{ libro: 'handbook', paginas: [54, 56], datos: true }],
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.85 }, { mando: 'osc/1/frequency', poner: AGUDO }, UN_DO,
      { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] }, { pin: ['audio', 'lp/1', 'env/1'] },
      { mando: 'lp/1/frequency', poner: 8 }, { mando: 'lp/1/level', poner: 7 }, { mando: 'env/1/release', poner: 4 },
      ...ENVOLVENTE_1, ALTURA_1, ...DISPARO_1,
      { mando: 'salida/1/power', es: true },
      { mando: 'salida/1/level', entre: [3, 7], poner: 5, log: { entre: [7, 9.7], poner: 9 } }
    ],
    pasos: [
      { id: 'iguales', meta: [FLOJA, FUERTE] },
      { id: 'pin-volumen', meta: { pin: ['control', 'teclado/upper/velocity', 'salida/1/level'] } },
      { id: 'cuanto', meta: { mando: 'teclado/upper/velocityLevel', entre: [1.5, 2.6], poner: 2 } },
      { id: 'distintas', meta: [FLOJA, FUERTE] },
      { id: 'al-reves', meta: [{ mando: 'teclado/upper/velocityLevel', entre: [-2.6, -1.5], poner: -2 }, FLOJA, FUERTE] },
      {
        id: 'al-filtro',
        monta: [{ mando: 'lp/1/frequency', poner: 5.6 }],
        meta: [
          { sinPin: ['control', 'teclado/upper/velocity', 'salida/1/level'] },
          { pin: ['control', 'teclado/upper/velocity', 'lp/1/frequency'] },
          { mando: 'teclado/upper/velocityLevel', entre: [1.5, 2.6], poner: 2 }
        ]
      },
      { id: 'brillo', meta: [FLOJA, FUERTE] }
    ]
  },
  {
    id: 'teclado-ligar',
    curso: 'teclados',
    version: 1,
    minutos: 3,
    antes: 'teclado-disparo',
    toque: 'legato',
    fuentes: [{ libro: 'handbook', paginas: [58, 59], datos: true }, { libro: 'd100', paginas: [14], datos: true }],
    monta: [
      ...TRIANGULO, UN_DO, { pin: ['audio', 'osc/1/triPulse', 'env/1'] }, ...ENVOLVENTE_1, ALTURA_1, ...DISPARO_1,
      { mando: 'env/1/decay', poner: 5 }, { mando: 'env/1/sustain', poner: 4.8 }, ...CANAL_1
    ],
    pasos: [
      { id: 'ligar', meta: { pulsa: 'tecla/upper', veces: 3, juntas: 2, toca: [60, 64, 67, 72] }, dibujo: { notas: [0, 4, 7, 12], puerta: 'ligadas' } },
      { id: 'palanca', meta: { mando: 'teclado/upper/retrigger', es: 1 } },
      { id: 'atacar', meta: { pulsa: 'tecla/upper', veces: 3, juntas: 2, toca: [60, 64, 67, 72] }, dibujo: { notas: [0, 4, 7, 12], puerta: 'redispara' } }
    ]
  },
  {
    id: 'deslizar-notas',
    curso: 'teclados',
    version: 1,
    minutos: 4,
    antes: 'teclado-altura',
    fuentes: [{ libro: 'handbook', paginas: [67, 68, 69], datos: true }],
    monta: [...TRIANGULO, { mando: 'teclado/upper/retenida', poner: '48/100' }, { pin: ['audio', 'osc/1/triPulse', 'salida/1'] }, ALTURA_1, ...CANAL_1],
    pasos: [
      { id: 'saltar', meta: { pulsa: 'tecla/upper', veces: 2, toca: [48, 72] }, dibujo: { notas: [0, 12, 0] } },
      {
        id: 'en-medio',
        meta: [
          { sinPin: ALTURA_1.pin },
          { pin: ['control', 'teclado/upper/pitch', 'slew/1'] },
          { pin: ['control', 'slew/1', 'osc/1/frequency'] }
        ]
      },
      { id: 'frenar', meta: { mando: 'slew/1/rate', entre: [9, 9.35], poner: 9.2 } },
      { id: 'resbalar', meta: { pulsa: 'tecla/upper', veces: 2, toca: [48, 72, 48] }, dibujo: { notas: [0, 12, 0], desliza: 0.6 } }
    ]
  },
  {
    id: 'dos-teclados',
    curso: 'teclados',
    version: 1,
    minutos: 5,
    antes: 'teclado-disparo',
    toque: 'legato',
    fuentes: [{ libro: 'handbook', paginas: [57, 59], adaptado: true }, { libro: 'd100', paginas: [14], datos: true }],
    monta: [
      { mando: 'osc/1/sineLevel', poner: 0.9 }, { mando: 'osc/1/frequency', poner: AGUDO }, { pin: ['audio', 'osc/1/sineSaw', 'env/1'] },
      ...ENVOLVENTE_1, ALTURA_1, ...DISPARO_1, ...CANAL_1,
      { mando: 'osc/2/triangleLevel', poner: 0.85 }, { mando: 'osc/2/frequency', poner: AGUDO }, { pin: ['audio', 'osc/2/triPulse', 'env/2'] },
      { pin: ['audio', 'env/2', 'salida/2'] }, { mando: 'env/2/signalLevel', poner: 7 },
      { mando: 'salida/2/power', es: true }, { ...CANAL_1[1], mando: 'salida/2/level' }
    ],
    pasos: [
      { id: 'arriba', meta: { pulsa: 'tecla/upper', veces: 2, toca: [72, 76] } },
      {
        id: 'pines',
        meta: [{ pin: ['control', 'teclado/lower/pitch', 'osc/2/frequency'] }, { pin: ['control', 'teclado/lower/gate', 'env/2/key'] }]
      },
      { id: 'cuanto', meta: { mando: 'teclado/lower/gateLevel', entre: [2, 5], poner: 5 } },
      { id: 'abajo', meta: { pulsa: 'tecla/lower', veces: 2, toca: [48, 55] } },
      { id: 'juntos', meta: { pulsa: 'tecla/upper', veces: 3, con: 'tecla/lower/48', toca: [72, 76, 79] } }
    ]
  },
  {
    id: 'la-salida',
    curso: 'espacio',
    version: 1,
    minutos: 5,
    antes: 'primer-sonido',
    fuentes: [{ libro: 'handbook', paginas: [13], datos: true }],
    // De serie, el panorama de los ocho canales va a los dos altavoces. El oscilador 2, una octava y una quinta por encima del 1
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.85 }, { mando: 'osc/1/frequency', poner: GRAVE },
      { mando: 'osc/2/triangleLevel', poner: 0.85 }, { mando: 'osc/2/frequency', poner: 6.366 },
      { pin: ['audio', 'osc/1/sineSaw', 'salida/1'] },
      ...[1, 2].flatMap(n => [
        { mando: `salida/${n}/power`, es: true },
        ...['level', 'pan', 'filter'].map(que => ({ mando: `salida/${n}/${que}`, poner: 0 }))
      ])
    ],
    pasos: [
      { id: 'nivel', meta: { mando: 'salida/1/level', entre: [4.5, 7.5], poner: 6, log: { entre: [7, 10], poner: 9 } } },
      { id: 'izquierda', meta: { mando: 'salida/1/pan', entre: [-1, -0.8], poner: -1 }, compara: [{ mando: 'salida/1/pan', poner: 0 }] },
      { id: 'derecha', meta: { mando: 'salida/1/pan', entre: [0.8, 1], poner: 1 }, compara: [{ mando: 'salida/1/pan', poner: -1 }] },
      { id: 'filtro', monta: [{ mando: 'salida/1/pan', poner: 0 }], meta: { mando: 'salida/1/filter', entre: [3.8, 5], poner: 5 }, compara: [{ mando: 'salida/1/filter', poner: -5 }] },
      {
        id: 'canal-2',
        monta: [{ mando: 'salida/1/filter', poner: 0 }],
        meta: [
          { pin: ['audio', 'osc/2/triPulse', 'salida/2'] },
          { mando: 'salida/2/level', entre: [4.5, 7.5], poner: 6, log: { entre: [7, 10], poner: 9 } }
        ]
      },
      {
        id: 'repartir',
        meta: [{ mando: 'salida/1/pan', entre: [-1, -0.8], poner: -1 }, { mando: 'salida/2/pan', entre: [0.8, 1], poner: 1 }],
        compara: [{ mando: 'salida/1/pan', poner: 0 }, { mando: 'salida/2/pan', poner: 0 }]
      }
    ]
  },
  {
    id: 'reverberacion-de-muelle',
    curso: 'espacio',
    version: 1,
    minutos: 6,
    antes: 'de-un-pitido-a-una-nota',
    fuentes: [{ libro: 'handbook', paginas: [48, 49], datos: true }],
    // Un golpe corto, que dure lo mismo se pulse como se pulse: con la cola detrás, se oye dónde acaba uno y empieza la otra
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.85 }, { mando: 'osc/1/frequency', poner: 6 },
      ...env(1, { mode: MODOS.gated, delay: 0, attack: 0, decay: 4.5, sustain: 0, release: 4.5, signalLevel: 8 }),
      ...POR_LA_ENVOLVENTE('osc/1/sineSaw'),
      { mando: 'reverb/mix', poner: 0 }, { mando: 'reverb/level', poner: 0 }, ...CANAL_1
    ],
    pasos: [
      { id: 'seco', meta: { pulsa: 'gate/1', veces: 2 } },
      {
        id: 'desviar',
        meta: [{ sinPin: ['audio', 'env/1', 'salida/1'] }, { pin: ['audio', 'env/1', 'reverb'] }, { pin: ['audio', 'reverb', 'salida/1'] }]
      },
      { id: 'level', meta: [{ mando: 'reverb/level', entre: [5.5, 8.5], poner: 7 }, { pulsa: 'gate/1' }] },
      { id: 'mix', meta: [{ mando: 'reverb/mix', entre: [4, 6], poner: 5 }, { pulsa: 'gate/1', veces: 2 }] },
      {
        id: 'solo-muelles',
        meta: [{ mando: 'reverb/mix', entre: [8.5, 10], poner: 10 }, { pulsa: 'gate/1', veces: 2 }],
        compara: [{ mando: 'reverb/mix', poner: 0 }]
      },
      {
        id: 'antes',
        monta: [
          { mando: 'reverb/mix', poner: 5 },
          ...[['osc/1/sineSaw', 'env/1'], ['env/1', 'reverb'], ['reverb', 'salida/1']].map(([de, a]) => ({ sinPin: ['audio', de, a] })),
          { pin: ['audio', 'osc/1/sineSaw', 'reverb'] }, { pin: ['audio', 'env/1', 'salida/1'] }
        ],
        meta: [{ pin: ['audio', 'reverb', 'env/1'] }, { pulsa: 'gate/1', veces: 2 }]
      },
      {
        id: 'al-final',
        monta: [
          ...[['osc/1/sineSaw', 'reverb'], ['reverb', 'env/1'], ['env/1', 'salida/1']].map(([de, a]) => ({ sinPin: ['audio', de, a] })),
          { pin: ['audio', 'osc/1/sineSaw', 'env/1'] }, { pin: ['audio', 'env/1', 'reverb'] }, { pin: ['audio', 'reverb', 'salida/1'] }
        ],
        meta: { pulsa: 'gate/1', veces: 2 }
      }
    ]
  },
  {
    id: 'el-eco',
    curso: 'espacio',
    version: 1,
    minutos: 6,
    antes: 'reverberacion-de-muelle',
    fuentes: [{ libro: 'handbook', paginas: [49], datos: true }],
    // El mismo golpe corto. Con Level a 5, el eco deja pasar el golpe tan fuerte como sin él
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.85 }, { mando: 'osc/1/frequency', poner: 6 },
      ...env(1, { mode: MODOS.gated, delay: 0, attack: 0, decay: 4.5, sustain: 0, release: 4.5, signalLevel: 8 }),
      ...POR_LA_ENVOLVENTE('osc/1/sineSaw'),
      { mando: 'eco/delay', poner: 10 }, { mando: 'eco/mix', poner: 0 }, { mando: 'eco/feedback', poner: 0 }, { mando: 'eco/level', poner: 5 }, ...CANAL_1
    ],
    pasos: [
      { id: 'seco', meta: { pulsa: 'gate/1', veces: 2 } },
      {
        id: 'desviar',
        meta: [{ sinPin: ['audio', 'env/1', 'salida/1'] }, { pin: ['audio', 'env/1', 'eco'] }, { pin: ['audio', 'eco', 'salida/1'] }, { pulsa: 'gate/1' }]
      },
      { id: 'mix', meta: [{ mando: 'eco/mix', entre: [8.5, 10], poner: 10 }, { pulsa: 'gate/1', veces: 2 }] },
      {
        id: 'delay',
        meta: [{ mando: 'eco/delay', entre: [6, 7.4], poner: 7 }, { pulsa: 'gate/1', veces: 2 }],
        compara: [{ mando: 'eco/delay', poner: 10 }]
      },
      {
        id: 'feedback',
        monta: [{ mando: 'eco/delay', poner: 9 }],
        meta: [{ mando: 'eco/feedback', entre: [7, 8], poner: 7.5 }, { pulsa: 'gate/1' }]
      },
      // Oscila desde 9,5, con un silbido de unos 3400 Hz que no para: el tope sube 2 dB sobre el golpe. Por los oídos, Level baja
      // antes a 3, 8 dB menos, y no vuelve a subir mientras suena
      { id: 'sin-fin', monta: [{ mando: 'eco/level', poner: 3 }], meta: { mando: 'eco/feedback', entre: [9.7, 10], poner: 10 } },
      { id: 'volver', meta: [{ mando: 'eco/feedback', entre: [0, 2], poner: 0 }, { pulsa: 'gate/1' }] }
    ]
  },
  {
    id: 'el-sonido-que-gira',
    curso: 'espacio',
    version: 1,
    minutos: 6,
    antes: 'tremolo',
    fuentes: [{ libro: 'grogono', paginas: [50], adaptado: true }],
    // El Pan no tiene columna en la matriz de control; el nivel, sí. El mismo sonido, en dos canales, uno a cada lado, y sus niveles
    // al revés uno del otro: el Invertor, con Gain a −5, le da la vuelta al voltaje. Con el seno en 0,65, 12 dB de un lado a otro
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.85 }, { mando: 'osc/1/frequency', poner: GRAVE },
      { pin: ['audio', 'osc/1/sineSaw', 'salida/1'] },
      ...CANAL_1, ...CANAL_1.map(m => ({ ...m, mando: m.mando.replace('salida/1', 'salida/2') })),
      { mando: 'salida/1/pan', poner: -1 }, { mando: 'salida/2/pan', poner: 1 },
      { mando: 'osc/10/range', es: 'lo' }, { mando: 'osc/10/frequency', poner: 6 },
      { mando: 'invertor/gain', poner: 0 }, { mando: 'invertor/offset', poner: 0 },
      ...env(1, { mode: MODOS.gated, delay: 0, attack: 7, decay: 5, sustain: 10, release: 7, envelopeLevel: 0.45 })
    ],
    pasos: [
      { id: 'dos-lados', meta: { pin: ['audio', 'osc/1/sineSaw', 'salida/2'] } },
      {
        id: 'un-lado',
        meta: [{ pin: AL_VOLUMEN }, { mando: 'osc/10/sineLevel', entre: [0.57, 0.73], poner: 0.65 }],
        dibujo: { volumen: 0.45, vueltas: 2 }
      },
      {
        id: 'del-reves',
        meta: [
          { pin: ['control', 'osc/10/sineSaw', 'invertor'] },
          { pin: ['control', 'invertor', 'salida/2/level'] },
          { mando: 'invertor/gain', entre: [-5, -4], poner: -5 }
        ],
        compara: [{ mando: 'invertor/gain', poner: 5 }]
      },
      { id: 'despacio', meta: { mando: 'osc/10/frequency', entre: [4.6, 5.2], poner: 4.9 } },
      // Desde 6: del 4,9 al 7,5, de pie, es demasiado para un dedo
      { id: 'deprisa', monta: [{ mando: 'osc/10/frequency', poner: 6 }], meta: { mando: 'osc/10/frequency', entre: [7.1, 7.8], poner: 7.5 } },
      // El trapecio en 0,45 lleva el sonido a la izquierda sin que asuste: a 0,7 sube ya 9 dB, y a 2, 20
      {
        id: 'un-viaje',
        monta: [{ sinPin: AL_VOLUMEN }, { sinPin: ['control', 'osc/10/sineSaw', 'invertor'] }],
        meta: [{ pin: ['control', 'env/1', 'salida/1/level'] }, { pin: ['control', 'env/1', 'invertor'] }, MANTENER(3)]
      }
    ]
  },
  {
    id: 'tu-voz-en-el-synthi',
    curso: 'espacio',
    version: 1,
    minutos: 6,
    antes: 'quitar-agudos',
    fuentes: [{ libro: 'handbook', paginas: [15], datos: true }],
    // La entrada, cerrada: el permiso se pide con el primer pin, y el sonido lo abre la mano, poco a poco, por si pita. Lo que se
    // oye está medido con una voz de prueba (design/tutoriales/voz.mjs). Response, a 0: a 4, el filtro oscila solo y la tapa
    monta: [
      { mando: 'entrada/1', poner: 0 },
      { mando: 'lp/1/frequency', poner: 10 }, { mando: 'lp/1/response', poner: 0 }, { mando: 'lp/1/level', poner: 7 },
      { mando: 'osc/1/sineLevel', poner: 0.9 }, { mando: 'osc/1/frequency', poner: 5 }, { mando: 'anillo/1/level', poner: 9 }, ...CANAL_1
    ],
    pasos: [
      { id: 'pin', meta: { pin: ['audio', 'entrada/1', 'salida/1'] } },
      { id: 'abrir', meta: { mando: 'entrada/1', entre: [7.5, 10], poner: 8 } },
      {
        id: 'al-filtro',
        meta: [{ sinPin: ['audio', 'entrada/1', 'salida/1'] }, { pin: ['audio', 'entrada/1', 'lp/1'] }, { pin: ['audio', 'lp/1', 'salida/1'] }]
      },
      // Desde 6: del 10 al 4,5, de pie, es demasiado para un dedo
      {
        id: 'tapar',
        monta: [{ mando: 'lp/1/frequency', poner: 6 }],
        meta: { mando: 'lp/1/frequency', entre: [4.4, 4.7], poner: 4.5 },
        compara: [{ mando: 'lp/1/frequency', poner: 10 }]
      },
      // El oscilador, en 5, va a 82 Hz; en 6, a 250. De la voz de verdad no queda nada: solo lo que sale a los lados de cada armónico
      {
        id: 'al-anillo',
        monta: [{ sinPin: ['audio', 'entrada/1', 'lp/1'] }, { sinPin: ['audio', 'lp/1', 'salida/1'] }],
        meta: [{ pin: ['audio', 'entrada/1', 'anillo/1/a'] }, { pin: ['audio', 'osc/1/sineSaw', 'anillo/1/b'] }, { pin: ['audio', 'anillo/1', 'salida/1'] }]
      },
      { id: 'subir', meta: { mando: 'osc/1/frequency', entre: [5.8, 6.3], poner: 6 }, compara: [{ mando: 'osc/1/frequency', poner: 5 }] },
      { id: 'cerrar', meta: { mando: 'entrada/1', entre: [0, 0.4], poner: 0 } }
    ]
  },
  {
    id: 'la-voz-manda',
    curso: 'espacio',
    version: 1,
    minutos: 6,
    antes: 'tu-voz-en-el-synthi',
    fuentes: [{ libro: 'handbook', paginas: [80, 81], datos: true }],
    // Lo que suena es un oscilador, y la voz solo mueve el filtro. Medido con la voz de prueba y un fondo de -55 dB, el de una
    // habitación (FONDO=-55 medir_voz.mjs manda): con el filtro en 2 y Range a 8 no lo abre el fondo, y sí una voz floja
    monta: [
      { mando: 'entrada/1', poner: 8 },
      { mando: 'osc/1/sawtoothLevel', poner: 0.85 }, { mando: 'osc/1/frequency', poner: 5.5 }, { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] },
      { mando: 'lp/1/frequency', poner: 2 }, { mando: 'lp/1/response', poner: 0 }, { mando: 'lp/1/level', poner: 7 }, { pin: ['audio', 'lp/1', 'salida/1'] },
      { mando: 'seguidor/1/level', poner: 5 }, ...CANAL_1
    ],
    pasos: [
      { id: 'escuchar', meta: { pin: ['audio', 'entrada/1', 'seguidor/1'] } },
      { id: 'al-mando', meta: { pin: ['control', 'seguidor/1', 'lp/1/frequency'] } },
      { id: 'mandar', meta: { mando: 'seguidor/1/level', entre: [7.7, 8.3], poner: 8 }, compara: [{ mando: 'seguidor/1/level', poner: 5 }] },
      { id: 'tope', meta: { mando: 'seguidor/1/level', entre: [9.7, 10], poner: 10 }, compara: [{ mando: 'seguidor/1/level', poner: 8 }] },
      // El filtro, medio abierto: al callar, el zumbido suena entero
      {
        id: 'al-reves',
        monta: [{ mando: 'lp/1/frequency', poner: 5 }, { mando: 'seguidor/1/level', poner: 5 }],
        meta: { mando: 'seguidor/1/level', entre: [2.7, 3.3], poner: 3 },
        compara: [{ mando: 'seguidor/1/level', poner: 5 }]
      },
      // Lo que propone el manual: la voz, por el filtro que ella misma abre
      {
        id: 'la-tuya',
        monta: [{ sinPin: ['audio', 'osc/1/sineSaw', 'lp/1'] }, { mando: 'lp/1/frequency', poner: 3 }, { mando: 'seguidor/1/level', poner: 8 }],
        meta: { pin: ['audio', 'entrada/1', 'lp/1'] },
        compara: [{ mando: 'lp/1/frequency', poner: 10 }]
      }
    ]
  },
  {
    id: 'canta-la-nota',
    curso: 'espacio',
    version: 1,
    minutos: 6,
    antes: 'la-voz-manda',
    fuentes: [{ libro: 'handbook', paginas: [81, 82, 83], datos: true }],
    // Con el oscilador en 6,22 (320 Hz, donde el conversor da 0 V) canta la misma nota que oye. La entrada, en 7: en 8, el fondo de
    // una habitación (-55 dB) ya lo hace saltar al callar (FONDO=-55 medir_voz.mjs canta)
    monta: [
      { mando: 'entrada/1', poner: 7 }, { mando: 'pvc/range', poner: 10 },
      { mando: 'osc/1/sineLevel', poner: 0.9 }, { mando: 'osc/1/frequency', poner: 6.22 }, { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] },
      { mando: 'lp/1/frequency', poner: 10 }, { mando: 'lp/1/response', poner: 0 }, { mando: 'lp/1/level', poner: 7 }, { pin: ['audio', 'lp/1', 'salida/1'] },
      { mando: 'seguidor/1/level', poner: 8 }, ...CANAL_1
    ],
    pasos: [
      { id: 'escuchar', meta: { pin: ['audio', 'entrada/1', 'pvc'] } },
      { id: 'cantar', meta: { pin: ['control', 'pvc', 'osc/1/frequency'] }, compara: [{ mando: 'pvc/range', poner: 0 }] },
      { id: 'encoger', meta: { mando: 'pvc/range', entre: [4.5, 5.5], poner: 5 }, compara: [{ mando: 'pvc/range', poner: 10 }] },
      {
        id: 'a-duo',
        monta: [{ mando: 'pvc/range', poner: 10 }],
        meta: { mando: 'osc/1/frequency', entre: [6.75, 7.25], poner: 7 },
        compara: [{ mando: 'osc/1/frequency', poner: 6.22 }]
      },
      // Lo que propone el manual: el conversor y el seguidor, los dos con la misma voz. Al unísono y con el filtro en 3: con el
      // oscilador en 7 y el filtro en 2, la voz no lo abría bastante y no se oía
      {
        id: 'callar',
        monta: [{ mando: 'osc/1/frequency', poner: 6.22 }, { pin: ['audio', 'entrada/1', 'seguidor/1'] }, { mando: 'lp/1/frequency', poner: 3 }],
        meta: { pin: ['control', 'seguidor/1', 'lp/1/frequency'] },
        compara: [{ mando: 'lp/1/frequency', poner: 10 }]
      }
    ]
  },
  {
    id: 'grabadora-de-gestos',
    curso: 'secuenciador',
    version: 1,
    minutos: 5,
    antes: 'vibrato-y-sirena',
    fuentes: [{ libro: 'handbook', paginas: [76], adaptado: true }],
    // Un zumbido grave. El joystick, a 5, llega a 4 voltios: cuatro octavas, o un filtro cerrado que se abre del todo
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.85 }, { mando: 'osc/1/frequency', poner: 4.8 }, { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] },
      { mando: 'lp/1/frequency', poner: 9 }, { mando: 'lp/1/level', poner: 7 }, { pin: ['audio', 'lp/1', 'salida/1'] },
      { mando: 'joystick/left/rangeY', poner: 5 }, { pin: ['control', 'joystick/left/y', 'secuenciador/voltageACE'] },
      { pin: ['control', 'secuenciador/voltageA', 'osc/1/frequency'] }, { mando: 'secuenciador/voltageA', poner: 9 },
      RELOJ, { mando: 'secuenciador/clockRate', poner: 8 }, ...CANAL_1
    ],
    pasos: [
      { id: 'secuenciador', meta: { mira: 'secuenciador' } },
      { id: 'palanca', meta: GRABANDO },
      {
        id: 'gesto',
        meta: [{ pulsa: 'boton/runForward' }, { graba: 'gesto', cuanto: 1.5, pasos: 20, con: 'joystick/left/y' }, { marcha: 'stop' }],
        dibujo: { secuencia: GESTO, va: 'adelante', curva: true }
      },
      { id: 'repite', meta: DESDE_EL_PRINCIPIO, dibujo: { secuencia: GESTO, va: 'adelante' } },
      {
        id: 'al-filtro',
        monta: [{ mando: 'lp/1/frequency', poner: 3.5 }],
        meta: [{ sinPin: ['control', 'secuenciador/voltageA', 'osc/1/frequency'] }, { pin: ['control', 'secuenciador/voltageA', 'lp/1/frequency'] }]
      },
      { id: 'otra-vez', meta: DESDE_EL_PRINCIPIO.slice(1) }
    ]
  },
  {
    id: 'reloj-del-secuenciador',
    curso: 'secuenciador',
    version: 1,
    minutos: 5,
    antes: 'grabadora-de-gestos',
    fuentes: [{ libro: 'handbook', paginas: [76, 77], datos: true }],
    monta: [
      ...TRIANGULO, { pin: ['audio', 'osc/1/triPulse', 'salida/1'] }, ...DE_LA_PISTA_A, { mando: 'secuenciador/clockRate', poner: 6 },
      { escribe: Array.from({ length: 1023 }, (_, i) => ESCALA[i % 8]) }, ...CANAL_1
    ],
    pasos: [
      { id: 'sin-reloj', meta: { pulsa: 'boton/runForward' } },
      { id: 'pin-reloj', meta: RELOJ, dibujo: { secuencia: [0, 2, 4, 5, 7, 9, 11, 12], va: 'adelante' } },
      { id: 'velocidad', corre: true, meta: { mando: 'secuenciador/clockRate', entre: [7, 8.5], poner: 7.5 } },
      { id: 'parar', meta: { pulsa: 'boton/stop' } },
      { id: 'a-mano', meta: [{ pulsa: 'boton/stepForward', veces: 3 }, { pulsa: 'boton/stepReverse', veces: 2 }] },
      { id: 'al-reves', meta: { pulsa: 'boton/runReverse' }, dibujo: { secuencia: [0, 2, 4, 5, 7, 9, 11, 12], va: 'atras' } },
      { id: 'al-principio', meta: [{ pulsa: 'boton/runForward' }, { pulsa: 'boton/resetSequence', veces: 2 }] }
    ]
  },
  {
    id: 'graba-una-melodia',
    curso: 'secuenciador',
    version: 1,
    minutos: 7,
    antes: 'grabadora-de-gestos',
    fuentes: [{ libro: 'handbook', paginas: [78], adaptado: true }],
    monta: [
      ...TRIANGULO, UN_DO, { pin: ['audio', 'osc/1/triPulse', 'env/1'] }, ...ENVOLVENTE_1, { mando: 'teclado/upper/gateLevel', entre: [1.5, 5], poner: 5 },
      RELOJ, { mando: 'secuenciador/clockRate', poner: 8 }, ...AFINADO, ...CANAL_1
    ],
    pasos: [
      { id: 'entrar', meta: [{ pin: ['control', 'teclado/upper/pitch', 'secuenciador/voltageACE'] }, { pin: ['control', 'teclado/upper/gate', 'secuenciador/key'] }] },
      { id: 'salir', meta: [{ pin: ['control', 'secuenciador/voltageA', 'osc/1/frequency'] }, { pin: ['control', 'secuenciador/key1', 'env/1/key'] }] },
      { id: 'llave', meta: { mando: 'secuenciador/key1', entre: [2, 5], poner: 5 } },
      { id: 'palanca', meta: GRABANDO },
      {
        id: 'tocar',
        meta: [{ pulsa: 'boton/runForward' }, { graba: 'notas', n: 4, toca: [60, 64, 67, 72] }, { marcha: 'stop' }],
        dibujo: { notas: [0, 4, 7, 12], puerta: 'sueltas' }
      },
      { id: 'escuchar', meta: DESDE_EL_PRINCIPIO },
      {
        id: 'despacio',
        meta: [{ mando: 'secuenciador/clockRate', entre: [6, 7.2], poner: 7 }, ...DESDE_EL_PRINCIPIO.slice(1)]
      }
    ]
  },
  {
    id: 'escribir-sin-tocar',
    curso: 'secuenciador',
    version: 1,
    minutos: 5,
    antes: 'graba-una-melodia',
    fuentes: [{ libro: 'handbook', paginas: [9, 77], datos: true }],
    monta: [
      ...TRIANGULO, { mando: 'teclado/upper/retenida', poner: '48/100' }, { pin: ['audio', 'osc/1/triPulse', 'salida/1'] },
      { pin: ['control', 'teclado/upper/pitch', 'secuenciador/voltageACE'] }, ...DE_LA_PISTA_A, RELOJ, { mando: 'secuenciador/clockRate', poner: 5.5 }, ...CANAL_1
    ],
    pasos: [
      { id: 'palanca', meta: GRABANDO },
      { id: 'primera', meta: { escribe: [60] } },
      { id: 'tres-mas', meta: { escribe: [62, 64, 60], desde: 2 }, dibujo: { secuencia: [0, 2, 4, 0] } },
      { id: 'larga', meta: { escribe: [64, 65, 67, 67], desde: 5 }, dibujo: { secuencia: [0, 2, 4, 0, 4, 5, 7, 7] } },
      { id: 'escuchar', meta: DESDE_EL_PRINCIPIO, dibujo: { secuencia: [0, 2, 4, 0, 4, 5, 7, 7], va: 'adelante' } },
      { id: 'canon', meta: { mando: 'secuenciador/clockRate', entre: [6.2, 8], poner: 7 } }
    ]
  },
  {
    id: 'atrapa-el-azar',
    curso: 'secuenciador',
    version: 1,
    minutos: 5,
    antes: 'grabadora-de-gestos',
    fuentes: [{ libro: 'handbook', paginas: [65, 66], adaptado: true }],
    // El azar va de menos a más, y aquí solo se graba lo que pasa de cero: el joystick, arriba, lo sube 2 voltios
    monta: [
      ...TRIANGULO, { pin: ['audio', 'osc/1/triPulse', 'salida/1'] }, { mando: 'azar/mean', poner: 1 }, { mando: 'azar/voltage1', poner: 9 },
      { mando: 'joystick/left/rangeY', poner: 2.5 }, { mando: 'joystick/left/y', poner: 1 }, { pin: ['control', 'joystick/left/y', 'secuenciador/voltageACE'] },
      ...DE_LA_PISTA_A, RELOJ, { mando: 'secuenciador/clockRate', poner: 8 }, ...CANAL_1
    ],
    pasos: [
      { id: 'pin-azar', meta: { pin: ['control', 'azar/voltage1', 'secuenciador/voltageACE'] } },
      {
        id: 'atrapar',
        meta: [GRABANDO, { pulsa: 'boton/runForward' }, { graba: 'gesto', cuanto: 1, pasos: 70 }, { marcha: 'stop' }],
        dibujo: { secuencia: AZAR, va: 'adelante' }
      },
      { id: 'repetir', meta: DESDE_EL_PRINCIPIO },
      { id: 'otra-vez', meta: DESDE_EL_PRINCIPIO.slice(1), dibujo: { secuencia: AZAR, va: 'adelante' } },
      { id: 'del-reves', meta: { marcha: 'reverse' }, dibujo: { secuencia: AZAR, va: 'atras' } }
    ]
  },
  {
    id: 'corregir-un-paso',
    curso: 'secuenciador',
    version: 1,
    minutos: 5,
    antes: 'escribir-sin-tocar',
    fuentes: [{ libro: 'handbook', paginas: [9, 77], datos: true }],
    monta: [
      ...TRIANGULO, { pin: ['audio', 'osc/1/triPulse', 'salida/1'] }, { pin: ['control', 'teclado/upper/pitch', 'secuenciador/voltageACE'] },
      ...DE_LA_PISTA_A, RELOJ, { mando: 'secuenciador/clockRate', poner: 5.5 }, { escribe: CON_FALLO }, ...CANAL_1
    ],
    pasos: [
      { id: 'oir', meta: [{ pulsa: 'boton/resetSequence' }, { pulsa: 'boton/runForward' }], dibujo: { secuencia: SOBRE_DO(CON_FALLO), va: 'adelante' } },
      { id: 'buscar', meta: [{ marcha: 'stop' }, { pulsa: 'boton/resetSequence' }, { paso: 7 }], dibujo: { secuencia: SOBRE_DO(CON_FALLO), este: 6 } },
      { id: 'uno-atras', meta: { paso: 6 } },
      { id: 'corregir', meta: [GRABANDO, { escribe: [64], desde: 7 }], dibujo: { secuencia: SOBRE_DO(CANCION), este: 6 } },
      { id: 'escuchar', meta: DESDE_EL_PRINCIPIO }
    ]
  },
  {
    id: 'otra-capa',
    curso: 'secuenciador',
    version: 1,
    minutos: 6,
    antes: 'graba-una-melodia',
    fuentes: [{ libro: 'handbook', paginas: [9, 78, 79], adaptado: true }],
    // El bajo dura algo más de un minuto; el filtro, casi cerrado, y el joystick, a 5, lo abre cuatro octavas
    monta: [
      { mando: 'osc/1/sawtoothLevel', poner: 0.85 }, { mando: 'osc/1/frequency', poner: 4.8 }, { pin: ['audio', 'osc/1/sineSaw', 'lp/1'] },
      { mando: 'lp/1/frequency', poner: 4.5 }, { mando: 'lp/1/level', poner: 7 }, { pin: ['audio', 'lp/1', 'env/1'] }, ...ENVOLVENTE_1,
      ...DE_LA_PISTA_A, { pin: ['control', 'secuenciador/key1', 'env/1/key'] }, { mando: 'secuenciador/key1', entre: [2, 5], poner: 5 },
      { graba: 'notas', n: 8, toca: Array.from({ length: 168 }, (_, i) => BAJO[i % 8]) },
      { mando: 'joystick/left/rangeY', poner: 5 }, { mando: 'secuenciador/voltageB', poner: 9 },
      RELOJ, { mando: 'secuenciador/clockRate', poner: 8 }, ...CANAL_1
    ],
    pasos: [
      { id: 'oir', meta: [{ pulsa: 'boton/resetSequence' }, { pulsa: 'boton/runForward' }] },
      { id: 'pines', meta: [{ pin: ['control', 'joystick/left/y', 'secuenciador/voltageBDF'] }, { pin: ['control', 'secuenciador/voltageB', 'lp/1/frequency'] }] },
      { id: 'palanca', meta: [{ marcha: 'stop' }, { mando: 'secuenciador/palanca/b', es: true }] },
      {
        id: 'mover',
        meta: [
          { pulsa: 'boton/resetSequence' }, { pulsa: 'boton/runForward' },
          { graba: 'gesto', pista: 'B', cuanto: 1.5, pasos: 40, con: 'joystick/left/y' }, { marcha: 'stop' }
        ],
        dibujo: { secuencia: [...BAJO, ...BAJO, ...BAJO].map(n => n - 48), encima: GESTO }
      },
      { id: 'juntas', meta: [{ mando: 'secuenciador/palanca/b', es: false }, { pulsa: 'boton/resetSequence' }, { pulsa: 'boton/runForward' }] },
      { id: 'despacio', meta: [{ mando: 'secuenciador/clockRate', entre: [6, 7.2], poner: 7 }, { pulsa: 'boton/resetSequence' }] }
    ]
  },
  {
    id: 'que-se-repita-sola',
    curso: 'secuenciador',
    version: 1,
    minutos: 6,
    antes: 'escribir-sin-tocar',
    fuentes: [{ libro: 'handbook', paginas: [77], datos: true }],
    // El joystick de la izquierda, arriba, da los voltios con que se marca una llave
    monta: [
      ...TRIANGULO, { pin: ['audio', 'osc/1/triPulse', 'salida/1'] }, ...DE_LA_PISTA_A, { escribe: VUELTA, desde: 0 },
      { mando: 'joystick/left/rangeY', poner: 5 }, { mando: 'joystick/left/y', poner: 1 }, { pin: ['control', 'joystick/left/y', 'secuenciador/key'] },
      RELOJ, { mando: 'secuenciador/clockRate', poner: 6 }, ...CANAL_1
    ],
    pasos: [
      { id: 'oir', meta: [{ pulsa: 'boton/resetSequence' }, { pulsa: 'boton/runForward' }], dibujo: { secuencia: SOBRE_DO(VUELTA), va: 'adelante' } },
      { id: 'pin-vuelta', meta: [{ pin: ['audio', 'secuenciador/key4', 'secuenciador/reset'] }, { mando: 'secuenciador/key4', entre: [2, 5], poner: 5 }] },
      { id: 'buscar', meta: [{ marcha: 'stop' }, { pulsa: 'boton/resetSequence' }, { paso: 7 }] },
      { id: 'marcar', meta: [{ mando: 'secuenciador/palanca/key4', es: true }, { marca: 4, en: 8 }] },
      {
        id: 'girar',
        meta: [{ mando: 'secuenciador/palanca/key4', es: false }, { pulsa: 'boton/runForward' }],
        dibujo: { secuencia: SOBRE_DO(VUELTA), va: 'vuelve' }
      },
      { id: 'jugar', corre: true, meta: { mover: 'osc/1/frequency', cuanto: 0.3, de: 4.8, a: 6.05 } }
    ]
  },
  {
    id: 'relojes-raros',
    curso: 'secuenciador',
    version: 1,
    minutos: 6,
    antes: 'reloj-del-secuenciador',
    fuentes: [{ libro: 'handbook', paginas: [63, 77], datos: true }],
    monta: [
      ...TRIANGULO, { pin: ['audio', 'osc/1/triPulse', 'salida/1'] }, ...DE_LA_PISTA_A, RELOJ, { mando: 'secuenciador/clockRate', poner: 6 },
      { escribe: Array.from({ length: 1023 }, (_, i) => ESCALA[i % 8]) },
      ...[2, 3].flatMap(n => [{ mando: `osc/${n}/range`, poner: 'lo' }, { mando: `osc/${n}/pulseLevel`, poner: 1 }]),
      { mando: 'osc/2/frequency', poner: 7.5 }, { mando: 'osc/3/frequency', poner: 8 },
      { mando: 'azar/key', poner: 5 }, { mando: 'azar/mean', poner: 1.5 }, { mando: 'azar/variance', poner: 3 }, { mando: 'salida/2/level', poner: 10 }, ...CANAL_1
    ],
    pasos: [
      { id: 'quitar', meta: [{ pulsa: 'boton/runForward' }, { sinPin: RELOJ.pin }] },
      { id: 'oscilador', corre: true, meta: RELOJ_2 },
      { id: 'acelerar', corre: true, meta: { mando: 'osc/2/frequency', entre: [7.9, 8.6], poner: 8.2 } },
      { id: 'dos', corre: true, meta: RELOJ_3 },
      {
        id: 'azar', corre: true,
        monta: [{ sinPin: RELOJ_2.pin }, { sinPin: RELOJ_3.pin }],
        meta: [{ pin: ['control', 'azar/key', 'salida/2'] }, { pin: ['audio', 'salida/2', 'secuenciador/clock'] }]
      },
      { id: 'jugar', corre: true, meta: { mover: 'azar/mean', cuanto: 1, de: 0, a: 3.5 } }
    ]
  },
  {
    id: 'octava-afinada',
    curso: 'afinar',
    version: 1,
    minutos: 5,
    antes: 'teclado-altura',
    fuentes: [{ libro: 'handbook', paginas: [57, 58], adaptado: true }, { libro: 'd100', paginas: [3, 14], datos: true }],
    // El oscilador 2, quieto, da el do de en medio; el Pitch, casi un tono corto
    monta: [
      ...TRIANGULO, { mando: 'osc/2/triangleLevel', poner: 0.85 }, { mando: 'osc/2/frequency', poner: AGUDO + 1.25 },
      { mando: 'teclado/upper/retenida', poner: '36/100' }, { mando: 'teclado/upper/pitchSpread', poner: 8.3 },
      { pin: ['audio', 'osc/1/triPulse', 'salida/1'] }, { pin: ['audio', 'osc/2/triPulse', 'salida/1'] }, ALTURA_1, ...CANAL_1
    ],
    pasos: [
      { id: 'desafinado', meta: { pulsa: 'tecla/upper/60' } },
      { id: 'afinar', meta: { mando: 'teclado/upper/pitchSpread', entre: [8.97, 9.03], poner: 9 } },
      { id: 'comprobar', meta: [{ pulsa: 'tecla/upper/36' }, { pulsa: 'tecla/upper/84' }] },
      { id: 'cuartos', monta: [{ mando: 'osc/2/triangleLevel', poner: 0 }], meta: [{ mando: 'teclado/upper/pitchSpread', entre: [4.4, 4.6], poner: 4.5 }, { pulsa: 'tecla/upper', veces: 3, toca: [60, 61, 62, 63, 64] }] }
    ]
  },
  {
    id: 'teclados-de-acuerdo',
    curso: 'afinar',
    version: 1,
    minutos: 5,
    antes: 'octava-afinada',
    fuentes: [{ libro: 'handbook', paginas: [57, 58], adaptado: true }, { libro: 'd100', paginas: [4], datos: true }],
    monta: [
      ...TRIANGULO, { mando: 'osc/2/triangleLevel', poner: 0.85 }, { mando: 'osc/2/frequency', poner: 5.5 },
      { mando: 'teclado/upper/retenida', poner: '48/100' }, { mando: 'teclado/lower/retenida', poner: '48/100' },
      { mando: 'teclado/lower/pitchSpread', poner: 8.7 },
      { pin: ['audio', 'osc/1/triPulse', 'salida/1'] }, { pin: ['audio', 'osc/2/triPulse', 'salida/1'] },
      ALTURA_1, { pin: ['control', 'teclado/lower/pitch', 'osc/2/frequency'] }, ...CANAL_1
    ],
    pasos: [
      { id: 'graves', meta: [{ pulsa: 'tecla/upper/36' }, { pulsa: 'tecla/lower/36' }] },
      { id: 'unisono', meta: { mando: 'osc/2/frequency', entre: [5.415, 5.435], poner: 5.425 } },
      { id: 'agudos', meta: [{ pulsa: 'tecla/upper/72' }, { pulsa: 'tecla/lower/72' }] },
      { id: 'pitch', meta: { mando: 'teclado/lower/pitchSpread', entre: [8.965, 9.01], poner: 8.987 } },
      { id: 'comprobar', meta: [{ pulsa: 'tecla/upper/60' }, { pulsa: 'tecla/lower/60' }] }
    ]
  },
  {
    id: 'secuenciador-afinado',
    curso: 'afinar',
    version: 1,
    minutos: 7,
    antes: 'octava-afinada',
    fuentes: [{ libro: 'handbook', paginas: [78], adaptado: true }],
    // Está grabando sin parar. El Pitch, donde afina el teclado solo; el oscilador 2, callado, en el do de en medio
    monta: [
      ...TRIANGULO, { mando: 'osc/2/frequency', poner: AGUDO + 1.25 }, { mando: 'teclado/upper/retenida', poner: '36/100' },
      { pin: ['audio', 'osc/1/triPulse', 'salida/1'] }, { pin: ['audio', 'osc/2/triPulse', 'salida/1'] },
      { pin: ['control', 'teclado/upper/pitch', 'secuenciador/voltageACE'] }, { pin: ['control', 'secuenciador/voltageA', 'osc/1/frequency'] },
      { mando: 'teclado/upper/pitchSpread', poner: 9 }, { mando: 'secuenciador/voltageA', poner: 8.5 },
      GRABANDO, RELOJ, { mando: 'secuenciador/clockRate', poner: 6.5 }, ...CANAL_1
    ],
    pasos: [
      { id: 'quieta', meta: [{ pulsa: 'boton/runForward' }, { pulsa: 'tecla/upper/60' }] },
      { id: 'baila', corre: true, meta: { pulsa: 'tecla/upper/50' }, dibujo: { secuencia: [5, 6, 6, 5, 6, 5, 5, 5, 6, 5, 6, 6, 6, 5, 5, 6] } },
      { id: 'pitch', corre: true, meta: { mando: 'teclado/upper/pitchSpread', entre: [8.875, 8.91], poner: 8.89 }, dibujo: { secuencia: Array(16).fill(6) } },
      { id: 'todo-el-teclado', corre: true, meta: { pulsa: 'tecla/upper', veces: 4, toca: [38, 57, 78, 60] } },
      { id: 'corta', corre: true, monta: [{ mando: 'osc/2/triangleLevel', poner: 0.85 }], meta: { pulsa: 'tecla/upper/60' } },
      { id: 'nivel', corre: true, meta: { mando: 'secuenciador/voltageA', entre: [9.09, 9.125], poner: 9.11 } },
      { id: 'comprobar', corre: true, meta: [{ pulsa: 'tecla/upper/36' }, { pulsa: 'tecla/upper/84' }] }
    ]
  },
  // Las obras: patches para escuchar, montados desde el Synthi vacío en el orden de quien los inventa. Los volúmenes y las
  // velocidades vienen puestos; el sonido, no. Lo medido, con design/tutoriales/medir_obras.mjs
  {
    id: 'viento-y-mar',
    curso: 'obras',
    version: 1,
    minutos: 6,
    antes: 'ruido-afinado',
    monta: [
      // El mar, a la izquierda. Los dos osciladores lentos, a pasos distintos: crestas cada 7 a 13 segundos
      { mando: 'ruido/1/level', poner: 9 }, { mando: 'ruido/1/colour', poner: 5 },
      { mando: 'lp/1/frequency', poner: 4.5 }, { mando: 'lp/1/response', poner: 0 }, { mando: 'lp/1/level', poner: 9 },
      { mando: 'osc/10/range', es: 'lo' }, { mando: 'osc/10/frequency', poner: 4.3 }, { mando: 'osc/10/sineLevel', poner: 0.8 },
      { mando: 'osc/11/range', es: 'lo' }, { mando: 'osc/11/frequency', poner: 4.6 }, { mando: 'osc/11/sineLevel', poner: 0.8 },
      ...CANAL_1, { mando: 'salida/1/pan', poner: -0.5 },
      // El viento, a la derecha. Con el Slew en 9,6 o más, la altura no se mueve
      { mando: 'ruido/2/level', poner: 9 }, { mando: 'ruido/2/colour', poner: 5 },
      { mando: 'lp/2/frequency', poner: 4.8 }, { mando: 'lp/2/response', poner: 0 }, { mando: 'lp/2/level', poner: 7 },
      { mando: 'azar/mean', poner: 0 }, { mando: 'azar/variance', poner: 3 }, { mando: 'azar/voltage1', poner: 7 }, { mando: 'slew/1/rate', poner: 9.2 },
      ...CANAL_1.map(m => ({ ...m, mando: m.mando.replace('/1/', '/2/') })), { mando: 'salida/2/pan', poner: 0.5 }
    ],
    pasos: [
      { id: 'rumor', meta: [{ pin: ['audio', 'ruido/1', 'lp/1'] }, { pin: ['audio', 'lp/1', 'salida/1'] }] },
      { id: 'ola', meta: { pin: ['control', 'osc/10/sineSaw', 'lp/1/frequency'] } },
      { id: 'desiguales', meta: { pin: ['control', 'osc/11/sineSaw', 'lp/1/frequency'] } },
      // En 3 todavía es ruido, y en 4 el filtro oscila solo. En 3,3, el pico sale 23 dB por encima de lo que hay una octava más abajo
      {
        id: 'silbido',
        meta: [{ pin: ['audio', 'ruido/2', 'lp/2'] }, { pin: ['audio', 'lp/2', 'salida/2'] }, { mando: 'lp/2/response', entre: [3.15, 3.5], poner: 3.3 }],
        compara: [{ mando: 'lp/2/response', poner: 0 }]
      },
      { id: 'rachas', meta: [{ pin: ['control', 'azar/voltage1', 'slew/1'] }, { pin: ['control', 'slew/1', 'lp/2/frequency'] }] },
      { id: 'acercarse', meta: { mover: 'lp/1/frequency', cuanto: 0.7, de: 4.5, a: 5.5 } }
    ]
  },
  {
    id: 'campana-y-gong',
    curso: 'obras',
    version: 1,
    minutos: 7,
    antes: 'azar',
    fuentes: [{ libro: 'handbook', paginas: [43, 44], datos: true }, { libro: 'grogono', paginas: [35, 36], datos: true }],
    monta: [
      // La campana, a la izquierda: 330 y 465 Hz, y del anillo, su diferencia y su suma, 136 y 795
      { mando: 'osc/1/frequency', poner: 6.25 }, { mando: 'osc/1/sineLevel', poner: 0.8 },
      { mando: 'osc/2/frequency', poner: 6.56 }, { mando: 'osc/2/sineLevel', poner: 1 }, { mando: 'anillo/1/level', poner: 10 },
      ...env(1, { mode: MODOS.gated, delay: 0, attack: 0, decay: 8.5, sustain: 0, release: 8.5, signalLevel: 9 }),
      ...CANAL_1, { mando: 'salida/1/pan', poner: -0.5 },
      // El azar, y la envolvente 3, que es el mazo: la llave del azar, directa, dura 0,36 ms y el golpe sale cada vez a un nivel
      // Con Mean en -1, cuatro de cada diez esperas son de 5 s clavados, y suena a compás; en 1, ninguna
      { mando: 'azar/mean', poner: 1 }, { mando: 'azar/variance', poner: 5 }, { mando: 'azar/key', poner: 5 },
      { mando: 'azar/voltage1', poner: 5 }, { mando: 'azar/voltage2', poner: 9 },
      ...env(3, { mode: MODOS.triggered, delay: 0, attack: 2, decay: 4, sustain: 0, release: 2, envelopeLevel: 5 }),
      // La sala, a la derecha. Con Level en 7, el pico llegaba a 0,92
      { mando: 'reverb/mix', poner: 6 }, { mando: 'reverb/level', poner: 6 },
      ...CANAL_1.map(m => ({ ...m, mando: m.mando.replace('/1/', '/2/') })), { mando: 'salida/2/pan', poner: 0.5 },
      // El gong: 180 y 250 Hz, que dan 71 y 429. Con Voltage 2 en 8 no cae nunca
      { mando: 'osc/3/frequency', poner: 5.7 }, { mando: 'osc/3/sineLevel', poner: 1 },
      { mando: 'osc/4/frequency', poner: 6 }, { mando: 'osc/4/triangleLevel', poner: 1 }, { mando: 'anillo/2/level', poner: 9 },
      ...env(2, { mode: MODOS.gated, delay: 0, attack: 4, decay: 9, sustain: 0, release: 9, signalLevel: 7 })
    ],
    pasos: [
      { id: 'golpe', meta: [{ pin: ['audio', 'osc/1/sineSaw', 'env/1'] }, { pin: ['audio', 'env/1', 'salida/1'] }, { pulsa: 'gate/1' }] },
      {
        id: 'metal',
        meta: [
          { pin: ['audio', 'osc/1/sineSaw', 'anillo/1/a'] }, { pin: ['audio', 'osc/2/sineSaw', 'anillo/1/b'] },
          { pin: ['audio', 'anillo/1', 'env/1'] }, { pulsa: 'gate/1' }
        ]
      },
      {
        id: 'campanero',
        meta: [
          { pin: ['control', 'azar/key', 'env/3/key'] }, { pin: ['control', 'env/3', 'env/1/key'] },
          { pin: ['control', 'azar/voltage1', 'osc/2/frequency'] }
        ]
      },
      { id: 'sala', meta: [{ pin: ['audio', 'env/1', 'reverb'] }, { pin: ['audio', 'reverb', 'salida/2'] }] },
      {
        id: 'gong',
        meta: [
          { pin: ['audio', 'osc/3/sineSaw', 'anillo/2/a'] }, { pin: ['audio', 'osc/4/triPulse', 'anillo/2/b'] }, { pin: ['audio', 'anillo/2', 'env/2'] },
          { pin: ['audio', 'env/2', 'salida/2'] }, { pin: ['control', 'azar/voltage2', 'env/2/key'] }
        ]
      },
      // Los parciales se juntan: 136, 330 y 795 Hz pasan a unos 265, 330 y 395
      { id: 'fundir', meta: { mover: 'osc/2/frequency', cuanto: 1.2, de: 6.56, a: 4.8 } }
    ]
  },
  {
    id: 'un-bajo-que-se-contesta',
    curso: 'obras',
    version: 1,
    minutos: 6,
    antes: 'el-eco',
    fuentes: [{ libro: 'handbook', paginas: [34, 36, 43, 49], datos: true }],
    monta: [
      // El bajo: 82 Hz. En ráfagas, una nota de 110 ms cada 0,2 s; con Sustain en 0 duraba 20 ms, y era un chasquido
      { mando: 'osc/1/frequency', poner: 5 }, { mando: 'osc/1/triangleLevel', poner: 1 },
      ...env(1, { mode: MODOS.rafagas, delay: 0, attack: 0, decay: 5, sustain: 9, release: 1, signalLevel: 8 }),
      ...CANAL_1, { mando: 'salida/1/pan', poner: -1 },
      // La frase: cuántas notas caben mientras el pulso está arriba. En 0,32 son dos y en 0,36, cuatro, que se pisan con la respuesta
      { mando: 'osc/10/range', poner: 'lo' }, { mando: 'osc/10/frequency', poner: 5.2 },
      { mando: 'osc/10/pulseLevel', poner: 1 }, { mando: 'osc/10/pulseWidth', poner: 0.34 },
      // La altura: una quinta, algo ancha
      { mando: 'osc/11/range', poner: 'lo' }, { mando: 'osc/11/frequency', poner: 7.1 },
      { mando: 'osc/11/pulseLevel', poner: 0.46 }, { mando: 'osc/11/pulseWidth', poner: 0.5 },
      // La respuesta, a la derecha. El voltaje del Inversor se suma al del fader: con Level en 2 ya topa. En `log`, la misma ganancia
      { mando: 'eco/delay', poner: 10 }, { mando: 'eco/mix', poner: 10 }, { mando: 'eco/feedback', poner: 0 }, { mando: 'eco/level', poner: 6 },
      { mando: 'invertor/gain', poner: -2 }, { mando: 'anillo/1/level', poner: 9 },
      { mando: 'salida/2/power', es: true }, { mando: 'salida/2/level', poner: 1.5, log: { poner: 8.47 } }, { mando: 'salida/2/pan', poner: 1 }
    ],
    pasos: [
      {
        id: 'frase',
        meta: [
          { pin: ['audio', 'osc/1/triPulse', 'env/1'] }, { pin: ['audio', 'env/1', 'salida/1'] }, { pin: ['control', 'osc/10/triPulse', 'env/1/key'] }
        ]
      },
      { id: 'notas', meta: { pin: ['control', 'osc/11/triPulse', 'osc/1/frequency'] } },
      { id: 'eco', meta: [{ pin: ['audio', 'env/1', 'eco'] }, { pin: ['audio', 'eco', 'salida/2'] }] },
      { id: 'turnos', meta: [{ pin: ['control', 'osc/10/triPulse', 'invertor'] }, { pin: ['control', 'invertor', 'salida/2/level'] }] },
      // El anillo, con lo mismo por las dos entradas, lo multiplica por sí mismo: una octava más arriba
      {
        id: 'otra-voz',
        meta: [
          { sinPin: ['audio', 'eco', 'salida/2'] }, { pin: ['audio', 'eco', 'anillo/1/a'] }, { pin: ['audio', 'eco', 'anillo/1/b'] },
          { pin: ['audio', 'anillo/1', 'salida/2'] }
        ]
      },
      // En 7, la tercera respuesta casi no está; desde 9,5, el eco oscila solo
      { id: 'insistir', meta: { mando: 'eco/feedback', entre: [8.2, 8.8], poner: 8.5 } }
    ]
  }
]);

export const tutorialDe = (id) => TUTORIALES.find(t => t.id === id) ?? null;
