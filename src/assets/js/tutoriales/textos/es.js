/**
 * Los textos de los tutoriales, en español. De tú, en frases cortas, con alguna frase suelta de historia
 * (`dato`), y esas solo de lo que está en la documentación. De dónde sale cada una:
 *
 * - Los planos de 1982, de Datanomics, en Wareham: manual técnico D100 (la máquina de Cuenca).
 * - Sin pines no suena nada: P. Grogono, «Educational Handbook», EMS, abril de 1972.
 * - Más de cien pines: «Handbook for Synthi 100», PDF 11.
 *
 * `raton` y `dedo`: lo mismo, dicho para lo último que se ha usado. Con el dedo, un mando se enciende con el
 * primer toque y se mueve con el segundo (utils/mandosAlTacto.js), y un pin se señala antes de ponerlo.
 *
 * @module tutoriales/textos/es
 */

export default {
  ui: {
    tarjeta: 'Tutorial',
    aprender: 'Aprender',
    empezar: 'Empezar',
    continuar: 'Continuar',
    deNuevo: 'Empezar de nuevo',
    ahoraNo: 'Ahora no',
    atras: 'Atrás',
    repetir: 'Repetir el paso',
    hazlo: 'Hazlo por mí',
    siguiente: 'Siguiente',
    salir: 'Salir',
    llevame: 'Llévame',
    paso: 'Paso {n} de {de}',
    minutos: '{n} minutos',
    aMedias: 'Lo dejaste en el paso {n} de {de}.',
    reponer: 'Reponerlo',
    roto: 'Ha cambiado algo de antes: {que}.',
    otroPin: 'Has puesto un pin en la fila {fila}, columna {columna}. Quítalo igual que lo has puesto y prueba donde se cruzan las dos luces.',
    fila: 'fila {n}',
    columna: 'columna {n}',
    silencio: 'El sonido está silenciado.',
    quitarSilencio: 'Quitar el silencio',
    sinMotor: 'El motor de sonido está apagado (Ajustes, Sonido): no se oirá nada.',
    recuperar: 'Recuperar lo que tenía',
    quedarme: 'Quedarme con este sonido',
    dejarDeFabrica: 'Dejarlo como al abrir',
    seguir: 'Seguir con este sonido',
    recuperado: 'Has vuelto a lo que tenías puesto.',
    guardado: 'El tutorial se queda en el paso {n}: puedes seguirlo cuando quieras.',
    sinCopia: 'No se ha podido guardar una copia de lo que tenías. Si cierras la página a mitad, se perderá.',
    enSala: 'En una sala no se puede seguir un tutorial: cambiaría el Synthi de los demás.',
    salirDeSala: 'Salir de la sala',
    salaNo: 'Sal antes del tutorial para entrar en una sala.',
    fallo: 'El tutorial no se ha podido abrir.',
    pendiente: 'Dejaste un tutorial a medias',
    pendienteMensaje: '«{titulo}», en el paso {n} de {de}. Lo que tenías puesto antes está guardado.'
  },
  tutoriales: {
    'primer-sonido': {
      titulo: 'Haz sonar un oscilador',
      portada: 'El Synthi 100 nace mudo. En cinco pasos vas a sacarle su primer sonido. Lo que tengas puesto ahora se guarda y vuelve cuando salgas.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: '¡Ya suena!',
        texto: 'Has seguido el camino del sonido: un oscilador, un pin y un canal de salida. Todo lo demás se monta igual, añadiendo cosas en medio.',
        dato: 'El manual del Synthi 100 cuenta que es fácil juntar más de cien pines en un solo sonido. El tuyo lleva uno.'
      },
      pasos: {
        'subir-seno': {
          titulo: 'Sube la onda seno',
          nombre: 'el seno del oscilador 1',
          raton: 'Es el mando iluminado, en el oscilador 1. Arrástralo hacia arriba y, sin soltar, vete hacia la derecha: así gira más deprisa. Con llegar a 3 basta.',
          dedo: 'Es el mando iluminado, en el oscilador 1. Tócalo para encenderlo. Luego arrástralo hacia arriba y, sin soltar, vete hacia la derecha: así gira más deprisa. Con llegar a 3 basta.',
          hecho: 'El oscilador 1 ya da un seno, la onda más sencilla: una sola frecuencia, sin nada más. Aún no se oye, porque no va a ninguna parte.',
          dato: 'Los planos del Synthi de Cuenca son de 1982. Los firma Datanomics, en Wareham (Inglaterra).'
        },
        'pin-salida': {
          titulo: 'Pon un pin',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          raton: 'Esto es la matriz de audio. A la izquierda, lo que suena; arriba, adónde puede ir. Haz clic donde se cruzan la fila {fila} (oscilador 1, seno y sierra) y la columna {columna} (canal de salida 1).',
          dedo: 'Esto es la matriz de audio. A la izquierda, lo que suena; arriba, adónde puede ir. Toca donde se cruzan la fila {fila} (oscilador 1) y la columna {columna} (canal 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'El oscilador 1 ya llega al canal de salida 1. Así se conecta todo en el Synthi: sin cables, con pines.',
          dato: 'Por dentro no hay nada conectado de antemano. Lo avisaba en 1972 el manual educativo de los Synthi: sin pines, no suena nada.'
        },
        encender: {
          titulo: 'Enciende el canal 1',
          nombre: 'el interruptor del canal 1',
          raton: 'Cada canal de salida tiene su interruptor. Haz clic en el del canal 1.',
          dedo: 'Cada canal de salida tiene su interruptor. Toca el del canal 1.',
          hecho: 'El canal 1 está encendido. Solo falta darle volumen.'
        },
        'subir-fader': {
          titulo: 'Sube el volumen',
          nombre: 'el volumen del canal 1',
          raton: 'Coge el deslizador del canal 1 y súbelo despacio, hasta la mitad o un poco más.',
          dedo: 'Toca el deslizador del canal 1 para encenderlo. Luego súbelo despacio con el dedo, hasta la mitad o un poco más.',
          hecho: 'Eso es: el seno del oscilador 1. Con la frecuencia en 5 da 261 hercios, el do central de un piano. ¿No oyes nada? Mira el volumen de tu aparato.'
        },
        jugar: {
          titulo: 'Cambia la altura',
          nombre: 'la frecuencia del oscilador 1',
          raton: 'El mando iluminado es la frecuencia. Muévelo como el de antes: hacia arriba y, para ir más deprisa, hacia la derecha.',
          dedo: 'El mando iluminado es la frecuencia. Muévelo como el de antes: un toque para encenderlo, luego hacia arriba y, para ir más deprisa, hacia la derecha.',
          hecho: 'Hacia arriba, más agudo; hacia abajo, más grave. El mando da diez vueltas enteras: por eso afina tan fino. Juega todo lo que quieras.'
        }
      }
    }
  }
};
