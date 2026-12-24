/**
 * Los tutoriales, como datos (TUTORIALES.md, «Cómo se escribe un tutorial»).
 *
 * De la `meta` de cada paso sale todo: qué se ilumina, cuándo está hecho, qué hace «Hazlo por mí» y cómo
 * se prueba (tests/tutoriales/catalogo.test.js los recorre todos). Las hay de cinco clases:
 *
 *   { mando, entre: [min, max], poner }   un mando entre dos valores (mandos: sala/mandos.js)
 *   { mando, es }                         un interruptor en una posición
 *   { pin: [matriz, origen, destino] }    un pin; matriz: 'audio' (panel 5) o 'control' (panel 6), y los
 *                                         nombres de tutoriales/filas.js
 *   { mover, cuanto, de, a }              jugar con un mando: basta con moverlo `cuanto`
 *   { mira }                              solo mirar: un aparato, varios juntos o un panel (tutoriales/modulos.js)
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
 *              estropean, se avisa. Con solo `poner`, no
 *   fuentes    de qué manual o libro sale: { libro (de textos.fuentes), paginas, experimento?, adaptado?, datos? }
 * Y de un paso, además de `id` y `meta`:
 *   monta      lo que el tutorial cambia él solo al llegar al paso, y lo dice el texto
 *   compara    cómo estaba antes: da un botón que va y viene entre eso y lo de ahora
 *   dibujo     de tutoriales/dibujos.js; sale al hacerlo, con el `pie` de los textos
 *
 * Los pasos se recuerdan por su `id`: no se cambia. Si cambia lo que piden, se sube `version`.
 * Los textos van aparte, en textos/. Lo que digan que se oye se ha medido: design/tutoriales/recorrer.mjs.
 *
 * @module tutoriales/catalogo
 */

/** Los cursos, en el orden del menú. */
export const CURSOS = Object.freeze(['conocer', 'historia', 'ondas', 'filtros', 'control']);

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

export const TUTORIALES = Object.freeze([
  {
    id: 'una-vuelta',
    curso: 'conocer',
    version: 1,
    minutos: 3,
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
  }
]);

export const tutorialDe = (id) => TUTORIALES.find(t => t.id === id) ?? null;
