/**
 * Los tutoriales, como datos (TUTORIALES.md, «Cómo se escribe un tutorial»).
 *
 * De la `meta` de cada paso sale todo: qué se ilumina, cuándo está hecho, qué hace «Hazlo por mí» y cómo
 * se prueba (tests/tutoriales/catalogo.test.js los recorre todos). Las hay de cuatro clases:
 *
 *   { mando, entre: [min, max], poner }   un mando entre dos valores (mandos: sala/mandos.js)
 *   { mando, es }                         un interruptor en una posición
 *   { pin: [matriz, origen, destino] }    un pin; matriz: 'audio' (panel 5) o 'control' (panel 6)
 *   { mover, cuanto, de, a }              jugar con un mando: basta con moverlo `cuanto`
 *
 * Los valores son los que guarda el patch, no siempre los del dial: el nivel de una onda va de 0 a 1.
 *
 * `log` cambia lo que diga para quien tenga puesta la respuesta logarítmica de los faders, la de los VCA
 * de verdad, con la que por debajo de 8 casi no se oye nada.
 *
 * Los pasos se recuerdan por su `id`: no se cambia. Si cambia lo que piden, se sube `version`.
 * Los textos van aparte, en textos/.
 *
 * @module tutoriales/catalogo
 */

export const TUTORIALES = Object.freeze([
  {
    id: 'primer-sonido',
    categoria: 'primeros-sonidos',
    version: 1,
    minutos: 3,
    pasos: [
      { id: 'subir-seno', meta: { mando: 'osc/1/sineLevel', entre: [0.3, 1], poner: 0.6 } },
      { id: 'pin-salida', meta: { pin: ['audio', { osc: 1, salida: 'sineSaw' }, { canal: 1 }] } },
      { id: 'encender', meta: { mando: 'salida/1/power', es: true } },
      { id: 'subir-fader', meta: { mando: 'salida/1/level', entre: [4, 10], poner: 6, log: { entre: [8, 10], poner: 9 } } },
      { id: 'jugar', meta: { mover: 'osc/1/frequency', cuanto: 0.1, de: 5, a: 7 } }
    ]
  }
]);

export const tutorialDe = (id) => TUTORIALES.find(t => t.id === id) ?? null;
