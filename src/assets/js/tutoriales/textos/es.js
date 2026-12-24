/**
 * Los textos de los tutoriales, en español. De tú, en frases cortas, con alguna frase suelta de historia
 * (`dato`), y esas solo de lo que está en la documentación. De dónde sale cada una:
 *
 * - Los planos de 1982, de Datanomics, en Wareham: manual técnico D100 (la máquina de Cuenca).
 * - Sin pines no suena nada: P. Grogono, «Educational Handbook», EMS, abril de 1972.
 * - Más de cien pines: «Handbook for Synthi 100», PDF 11.
 * - La velocidad de un vibrato: Grogono, p. 33. Que hizo los programas del estudio de EMS: Morgan, p. 17.
 * - EMS, el VCS3, el Synthi 100 y el de Cuenca: tesis de F. Morgan, pp. 16, 17, 25, 26, 27, 114 y 143.
 * - Las dos matrices de 60 por 60, y los osciladores lentos: «Handbook for Synthi 100», pp. 8 y 53. Es la edición de
 *   Datanomics, la que hizo el de Cuenca; sus números de pin no son los de Cuenca.
 * - Los chips de Curtis y los 24 dB por octava: manual D100, pp. 2, 5 y 6.
 *
 * Un paso de mirar lleva `texto` en vez de `donde`, `raton`, `dedo` y `hecho`. `antes` y `ahora` son los dos
 * nombres del botón de comparar; `pie`, lo que va bajo el dibujo.
 *
 * `donde`: en qué parte del Synthi está, para cuando aún se ve de lejos.
 * `raton` y `dedo`: lo mismo, dicho para lo último que se ha usado. Con el dedo, un mando se enciende con el
 * primer toque y se mueve con el segundo (utils/mandosAlTacto.js), y un pin se señala antes de ponerlo.
 *
 * @module tutoriales/textos/es
 */

export default {
  idioma: 'es',
  ui: {
    tarjeta: 'Tutorial',
    aprender: 'Aprender',
    empezar: 'Empezar',
    continuar: 'Continuar',
    deNuevo: 'Empezar de nuevo',
    ahoraNo: 'Ahora no',
    atras: 'Atrás',
    repetir: 'Repetir',
    hazlo: 'Hazlo por mí',
    siguiente: 'Siguiente',
    salir: 'Salir',
    dondeEsta: '¿Dónde está?',
    acercate: {
      raton: 'Acércate: haz doble clic donde brilla.',
      dedo: 'Acércate: da un doble toque donde brilla.'
    },
    acercateMas: {
      raton: 'Acércate más: con Ctrl pulsado, gira la rueda del ratón donde brilla.',
      dedo: 'Acércate más: separa dos dedos donde brilla.'
    },
    paso: 'Paso {n} de {de}',
    minutos: '{curso} · {n} minutos',
    quedan: 'Quedan {n}',
    quedaUno: 'Queda 1',
    ultimo: 'Es el último',
    verPasos: 'Ver u ocultar los pasos',
    vasAHacer: 'Lo que vas a hacer',
    vasAVer: 'Lo que vas a ver',
    todos: 'Los {de} pasos, hechos',
    aMedias: 'Lo dejaste en el paso {n} de {de}.',
    reponer: 'Reponerlo',
    roto: 'Ha cambiado algo de antes: {que}.',
    pasado: 'Se ha ido de su sitio: {que}.',
    loMontado: 'lo que venía montado',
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
    acabar: 'Acabar',
    acercame: 'Acércame',
    oyesAntes: 'Estás oyendo lo de antes. Vuelve cuando quieras.',
    eligeUno: 'Tutoriales',
    cerrar: 'Cerrar',
    verTodos: 'Ver todos los tutoriales',
    enEste: 'Estás en este',
    sigueEn: 'Vas por el paso {n} de {de}',
    hechoYa: 'Hecho',
    dura: '{n} minutos',
    hechosDe: '{hechos} de {de}',
    borrar: 'Olvidar lo hecho',
    borrarMensaje: 'Todos los tutoriales volverán a salir sin empezar.',
    borrarSi: 'Olvidarlo',
    borrarNo: 'Dejarlo',
    antes: 'Mejor si antes has hecho «{titulo}».',
    abrirEse: 'Ir a ese',
    fuente: 'La historia sale {cita}, {paginas}.',
    fuenteDatos: 'Los datos técnicos salen {cita}, {paginas}.',
    fuenteExperimento: 'Sale del experimento {experimento} {cita}, {paginas}.',
    pagina: 'página {paginas}',
    paginas: 'páginas {paginas}',
    adaptado: 'Está adaptado al Synthi 100.',
    guardar: 'Guardar este sonido',
    guardarSi: 'Guardar',
    guardarNo: 'Cancelar',
    nombrePaso: '{titulo}, paso {n}',
    nombreFin: '{titulo}',
    cargar: '¿Dejar el tutorial?',
    cargarMensaje: 'Para cargar «{nombre}» hay que dejar «{titulo}». Podrás seguirlo otro día donde estabas.',
    cargarPierde: 'Lo que tenías puesto antes de empezar se perderá.',
    cargarSi: 'Cargarlo',
    cargarNo: 'Seguir el tutorial',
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
  cursos: {
    conocer: 'Conocer el Synthi',
    historia: 'La historia',
    ondas: 'Las ondas',
    filtros: 'Los filtros',
    control: 'Unos mandan en otros'
  },
  fuentes: {
    grogono: 'del «Educational Handbook» de Peter Grogono (EMS, abril de 1972)',
    morgan: 'de la tesis de Frances Morgan sobre EMS y el Synthi 100 (Royal College of Art, 2020)',
    handbook: 'del «Handbook for Synthi 100», el manual de uso que daba Datanomics (sin fecha)',
    d100: 'del manual técnico del Synthi 100 (Datanomics, 1982)'
  },
  tutoriales: {
    'una-vuelta': {
      titulo: 'Una vuelta por el Synthi',
      portada: 'El Synthi 100 impone, pero son siete paneles y cada uno tiene su oficio. Vas a verlos en el orden que sigue el sonido. Aquí no hay que tocar nada.',
      fin: {
        titulo: 'Ya sabes dónde está todo',
        texto: 'Los osciladores hacen el sonido, la matriz lo reparte, los filtros lo cambian y los canales lo sacan fuera. Lo siguiente es oírlo: «Haz sonar un oscilador».'
      },
      pasos: {
        osciladores: {
          titulo: 'Aquí nace el sonido',
          texto: 'El panel 3 tiene doce osciladores, que dan las notas. Debajo hay dos generadores de ruido y uno que da voltajes al azar.',
          pie: 'El panel 3, arriba.'
        },
        'matriz-audio': {
          titulo: 'Aquí se reparte',
          texto: 'La matriz de audio, en el pupitre. Cada fila es algo que suena y cada columna, un sitio adonde ir. Un pin en el cruce los une.',
          pie: 'El panel 5, abajo a la izquierda.'
        },
        transformar: {
          titulo: 'Aquí cambia',
          texto: 'En el panel 1 están los que transforman el sonido: ocho filtros, tres envolventes, tres moduladores de anillo, la reverberación y el eco.',
          pie: 'El panel 1, arriba a la izquierda.'
        },
        salida: {
          titulo: 'Por aquí sale',
          texto: 'El panel 7 tiene los ocho canales de salida, cada uno con su volumen. También están aquí las dos palancas y los mandos del secuenciador.',
          pie: 'El panel 7, abajo a la derecha.'
        },
        'matriz-control': {
          titulo: 'Aquí se dan órdenes',
          texto: 'La otra matriz, la de control. Es igual que la primera, pero por ella no va sonido: va lo que mueve los mandos por ti.',
          pie: 'El panel 6, abajo.'
        },
        teclados: {
          titulo: 'Aquí se toca',
          texto: 'En el panel 4 están los mandos de los dos teclados y los aparatos que sacan órdenes de un sonido. Los ocho relojes de aguja miden los canales de salida.',
          pie: 'El panel 4, arriba a la derecha.'
        },
        medir: {
          titulo: 'Y aquí se mira',
          texto: 'El panel 2 tiene un osciloscopio, que dibuja el sonido, y un frecuencímetro, que mide su altura. También las entradas para sonidos de fuera.',
          pie: 'El panel 2, arriba.'
        }
      }
    },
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
          donde: 'Mira dónde brilla: es el oscilador 1, en el panel de los osciladores.',
          raton: 'Es el mando iluminado, en el oscilador 1. Arrástralo hacia arriba y, sin soltar, vete hacia la derecha: así gira más deprisa. Con llegar a 7 basta.',
          dedo: 'Es el mando iluminado, en el oscilador 1. Tócalo para encenderlo. Luego arrástralo hacia arriba y, sin soltar, vete hacia la derecha: así gira más deprisa. Con llegar a 7 basta.',
          hecho: 'El oscilador 1 ya da un seno, la onda más sencilla: una sola frecuencia, sin nada más. Aún no se oye, porque no va a ninguna parte.',
          dato: 'Los planos del Synthi de Cuenca son de 1982. Los firma Datanomics, en Wareham (Inglaterra).'
        },
        'pin-salida': {
          titulo: 'Pon un pin',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Ahora brilla en el pupitre, a la izquierda. Es la matriz de audio: ahí se decide adónde va cada sonido.',
          raton: 'Esto es la matriz de audio. A la izquierda, lo que suena; arriba, adónde puede ir. Haz clic donde se cruzan la fila {fila} (oscilador 1, seno y sierra) y la columna {columna} (canal de salida 1).',
          dedo: 'Esto es la matriz de audio. A la izquierda, lo que suena; arriba, adónde puede ir. Toca donde se cruzan la fila {fila} (oscilador 1) y la columna {columna} (canal 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'El oscilador 1 ya llega al canal de salida 1. Así se conecta todo en el Synthi: sin cables, con pines.',
          dato: 'Por dentro no hay nada conectado de antemano. Lo avisaba en 1972 el manual educativo de los Synthi: sin pines, no suena nada.'
        },
        encender: {
          titulo: 'Enciende el canal 1',
          nombre: 'el interruptor del canal 1',
          donde: 'Ahora brilla en el pupitre, a la derecha. Son los canales de salida, y el primero es el 1.',
          raton: 'Cada canal de salida tiene su interruptor. Haz clic en el del canal 1.',
          dedo: 'Cada canal de salida tiene su interruptor. Toca el del canal 1.',
          hecho: 'El canal 1 está encendido. Solo falta darle volumen.'
        },
        'subir-fader': {
          titulo: 'Sube el volumen',
          nombre: 'el volumen del canal 1',
          donde: 'Sigue en el canal 1, a la derecha del pupitre. Ahora brilla su deslizador, el del volumen.',
          raton: 'Coge el deslizador del canal 1 y súbelo despacio, hasta la mitad o un poco más.',
          dedo: 'Toca el deslizador del canal 1 para encenderlo. Luego súbelo despacio con el dedo, hasta la mitad o un poco más.',
          hecho: 'Eso es: el seno del oscilador 1. Con la frecuencia en 6 da 250 hercios, casi el do central de un piano. ¿No oyes nada? Mira el volumen de tu aparato.'
        },
        jugar: {
          titulo: 'Cambia la altura',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Vuelve al oscilador 1. Ahora brilla otro de sus mandos: el negro, el de la frecuencia.',
          raton: 'El mando iluminado es la frecuencia. Muévelo como el de antes: hacia arriba y, para ir más deprisa, hacia la derecha.',
          dedo: 'El mando iluminado es la frecuencia. Muévelo como el de antes: un toque para encenderlo, luego hacia arriba y, para ir más deprisa, hacia la derecha.',
          hecho: 'Hacia arriba, más agudo; hacia abajo, más grave. El mando da diez vueltas enteras: por eso afina tan fino. Juega todo lo que quieras.'
        }
      }
    },
    'de-londres-a-cuenca': {
      titulo: 'De Londres a Cuenca',
      portada: 'El Synthi 100 que tienes delante es el último que se hizo, y lo hicieron para Cuenca. Esta es su historia, contada sobre él. Al final, suena.',
      montado: 'Tres osciladores vienen ya puestos, para el último paso. Lo que tengas puesto se guarda y vuelve al salir.',
      fin: {
        titulo: 'Y sigue sonando',
        texto: 'De tres osciladores a doce, y de Londres a Cuenca. Lo que oyes es el Synthi del Gabinete de Música Electroacústica, reproducido aquí.'
      },
      pasos: {
        vcs3: {
          titulo: '1969: tres osciladores',
          texto: 'Peter Zinovieff tenía en su casa de Londres un estudio electrónico carísimo. Para pagarlo, EMS vendía sintetizadores. El primero fue el VCS3, portátil.',
          pie: 'El VCS3 tenía tres osciladores, como los tres que brillan.'
        },
        'synthi-100': {
          titulo: '1971: doce',
          texto: 'Llega el grande: el Synthi 100, con doce osciladores. Se hacía por encargo, casi siempre para estudios de instituciones.',
          pie: 'Hasta 1979 se hicieron unos treinta.'
        },
        pines: {
          titulo: 'Los pines',
          texto: 'El VCS3 ya se conectaba con pines, en una matriz. En el Synthi 100 había tanto que conectar que hicieron dos, de 60 por 60: a la izquierda, el sonido; a la derecha, las órdenes.'
        },
        secuenciador: {
          titulo: 'Una memoria',
          texto: 'El Synthi 100 llevaba dentro un secuenciador digital de 256 pasos: guardaba lo que se tocaba en los teclados y lo repetía. Estos son los mandos del de Cuenca.'
        },
        cierre: {
          titulo: '1979: EMS cierra',
          texto: 'En diciembre de 1979 EMS quebró. Compró la fabricación Datanomics: está en la placa de arriba, en letra pequeña.',
          pie: 'Diez años justos.'
        },
        cuenca: {
          titulo: '1982: el de Cuenca',
          texto: 'Datanomics hizo un último Synthi 100, para el Gabinete de Cuenca. Partía del diseño de David Cockerell, pero Les Hayward lo cambió mucho.',
          pie: 'Sus planos son de 1982.',
          dato: 'Una de las novedades: los osciladores y las envolventes llevan chips de Curtis.'
        },
        sonar: {
          titulo: 'Hazlo sonar',
          nombre: 'el volumen del canal 1',
          donde: 'Brilla en el pupitre, a la derecha: es el deslizador del canal de salida 1.',
          raton: 'Coge el deslizador del canal 1 y súbelo despacio, hasta la mitad o un poco más.',
          dedo: 'Toca el deslizador del canal 1 para encenderlo. Luego súbelo despacio con el dedo, hasta la mitad o un poco más.',
          hecho: 'Tres osciladores, los mismos que tenía un VCS3: un do, su sol y el do de arriba. Aún te quedan nueve.'
        }
      }
    },
    'cuatro-ondas': {
      titulo: 'Las cuatro ondas',
      portada: 'Cada oscilador da cuatro ondas: seno, triángulo, sierra y pulso. Tocan la misma nota y no se parecen en nada. Vas a oírlas y a verlas, una detrás de otra.',
      montado: 'El oscilador 1 viene ya sonando y conectado al osciloscopio. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Cuatro timbres, una nota',
        texto: 'Lo que cambia de una onda a otra son los armónicos: cuáles hay y con cuánta fuerza. Eso es el timbre. Puedes subir varias ondas a la vez y mezclarlas.'
      },
      pasos: {
        seno: {
          titulo: 'El seno',
          texto: 'Suena un seno. Míralo en el osciloscopio: una curva redonda, sin esquinas. Es la onda más sencilla, una sola frecuencia.',
          pie: 'La onda y, al lado, sus armónicos. El seno solo tiene el primero.'
        },
        triangulo: {
          titulo: 'El triángulo',
          nombre: 'el triángulo del oscilador 1',
          donde: 'Brilla en el oscilador 1: es el mando de la onda triángulo. El seno ya lo he bajado yo.',
          raton: 'He bajado el seno. Sube ahora el triángulo, el mando iluminado: hacia arriba y, para ir más deprisa, hacia la derecha. Con llegar a 7 basta.',
          dedo: 'He bajado el seno. Sube ahora el triángulo: toca el mando iluminado y luego arrástralo hacia arriba y hacia la derecha. Con llegar a 7 basta.',
          hecho: 'La misma nota, con un poco más de brillo. Tiene más armónicos que el seno, pero muy flojos.',
          pie: 'Solo los impares: el 1, el 3, el 5… y enseguida se apagan.',
          antes: 'Oír el seno',
          ahora: 'Volver al triángulo'
        },
        sierra: {
          titulo: 'La sierra',
          nombre: 'la sierra del oscilador 1',
          donde: 'Brilla el mando de la sierra, en el mismo oscilador 1. El triángulo ya lo he bajado yo.',
          raton: 'He bajado el triángulo. Sube la sierra igual que antes, hasta 7 o más.',
          dedo: 'He bajado el triángulo. Sube la sierra igual que antes, hasta 7 o más.',
          hecho: 'Áspera y brillante. Es la más rica de las cuatro: lleva todos los armónicos.',
          pie: 'Están todos, cada uno algo más flojo que el anterior.',
          dato: 'Por eso va tan bien con los filtros: hay mucho que quitar.',
          antes: 'Oír el triángulo',
          ahora: 'Volver a la sierra'
        },
        pulso: {
          titulo: 'El pulso',
          nombre: 'el pulso del oscilador 1',
          donde: 'Brilla el último, el mando del pulso, en el mismo oscilador 1. La sierra ya la he bajado yo.',
          raton: 'He bajado la sierra. Sube el pulso igual que antes, hasta 7 o más.',
          dedo: 'He bajado la sierra. Sube el pulso igual que antes, hasta 7 o más.',
          hecho: 'Suena hueco, y más fuerte que las otras. En el osciloscopio solo hay dos alturas: arriba y abajo.',
          pie: 'Los impares, como el triángulo, pero mucho más fuertes.',
          antes: 'Oír la sierra',
          ahora: 'Volver al pulso'
        },
        jugar: {
          titulo: 'Cambia la altura',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla el mando negro del oscilador 1, el de la frecuencia.',
          raton: 'Mueve la frecuencia: hacia arriba o hacia abajo y, para ir más deprisa, hacia la derecha. Mira a la vez el osciloscopio.',
          dedo: 'Mueve la frecuencia: un toque para encender el mando y luego arriba o abajo, yéndote hacia la derecha para ir más deprisa.',
          hecho: 'La altura cambia y el timbre se queda: la forma de la onda es la misma. Prueba a subir también las otras tres.'
        }
      }
    },
    'quitar-agudos': {
      titulo: 'Quitar agudos',
      portada: 'Un filtro no añade nada: quita. Y quitando se hacen la mitad de los sonidos de un sintetizador. Vas a pasar una sierra por un filtro y a oscurecerla.',
      montado: 'El oscilador 1 viene ya con su sierra subida, y el canal 1, encendido. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Has esculpido un sonido',
        texto: 'Primero, una onda con mucho dentro; después, un filtro que le quita lo que sobra. Con los otros tres filtros paso bajo se hace igual, y los paso alto hacen lo contrario: quitan graves.'
      },
      pasos: {
        filtro: {
          titulo: 'El filtro paso bajo',
          texto: 'Deja pasar lo grave y para lo agudo. Hay cuatro: este es el 1. Lo he abierto del todo, así que de momento no quitará nada.',
          pie: 'Las rayas, los armónicos de una sierra. La curva, lo que el filtro deja pasar.'
        },
        'pin-entrada': {
          titulo: 'Entra en el filtro',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de audio, a la izquierda del pupitre.',
          raton: 'Lleva la sierra al filtro. Haz clic donde se cruzan la fila {fila} (oscilador 1, seno y sierra) y la columna {columna} (filtro paso bajo 1).',
          dedo: 'Lleva la sierra al filtro. Toca donde se cruzan la fila {fila} (oscilador 1) y la columna {columna} (filtro 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'La sierra ya entra en el filtro. No se oye todavía: falta decirle por dónde salir.'
        },
        'pin-salida': {
          titulo: 'Sal del filtro',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla otra vez en la matriz de audio, más abajo: es la fila del filtro.',
          raton: 'Ahora, del filtro al canal 1. Haz clic donde se cruzan la fila {fila} (filtro paso bajo 1) y la columna {columna} (canal de salida 1).',
          dedo: 'Ahora, del filtro al canal 1. Toca donde se cruzan la fila {fila} (filtro 1) y la columna {columna} (canal 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'Ahí está la sierra, entera: pasa por el filtro, pero está abierto. Oscilador, filtro y salida, con dos pines.'
        },
        cerrar: {
          titulo: 'Cierra el filtro',
          nombre: 'la frecuencia del filtro 1',
          donde: 'Brilla en el panel de los filtros, arriba a la izquierda: es la frecuencia del filtro 1.',
          raton: 'Es la frecuencia del filtro: hasta dónde deja pasar. Bájala despacio, de 10 hasta un poco menos de 5, y escucha: hasta el 7 no empieza a quitar.',
          dedo: 'Es la frecuencia del filtro: hasta dónde deja pasar. Toca el mando y bájalo despacio, de 10 hasta un poco menos de 5. Escucha: hasta el 7 no empieza a quitar.',
          hecho: 'El sonido se ha oscurecido. La nota es la misma, pero el filtro se ha llevado los armónicos agudos.',
          pie: 'Lo que está fuera de la curva ya casi no suena.',
          dato: 'Los filtros del Synthi de Cuenca cortan 24 decibelios por octava: muy en seco.',
          antes: 'Oírlo abierto',
          ahora: 'Volver a cerrarlo'
        },
        jugar: {
          titulo: 'Abre y cierra',
          nombre: 'la frecuencia del filtro 1',
          donde: 'Es el mismo mando de antes, la frecuencia del filtro 1.',
          raton: 'Súbela y bájala sin parar, como quien abre y cierra la boca. Si bajas de 4, no quedará casi nada.',
          dedo: 'Súbela y bájala sin parar, como quien abre y cierra la boca. Si bajas de 4, no quedará casi nada.',
          hecho: 'Ese barrido es de los sonidos más conocidos de la música electrónica. Y es un solo mando.'
        }
      }
    },
    'vibrato-y-sirena': {
      titulo: 'Vibrato y sirena',
      portada: 'Un oscilador puede mover el mando de otro. Despacio y mucho, es una sirena; más deprisa y muy poco, un vibrato. Es el mismo montaje, y lo vas a hacer tú.',
      montado: 'El oscilador 1 viene ya sonando por el canal 1. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Un oscilador manda en otro',
        texto: 'Un vibrato y una sirena, con un solo pin: solo cambian cuánto y a qué velocidad. Así se mueve casi todo en el Synthi: no solo la altura, también el volumen o un filtro.',
        dato: 'Peter Grogono, que escribió este experimento, hizo también los programas de ordenador del estudio de EMS.'
      },
      pasos: {
        lento: {
          titulo: 'Un oscilador muy lento',
          texto: 'Lo que suena es el oscilador 1. El que brilla es el 10, y no lo vas a oír: lo he puesto en LO, el margen lento, y da unas seis vueltas por segundo. En vez de sonar, va a mandar.',
          dato: 'El manual de uso del Synthi 100 propone para esto tres osciladores lentos: el 10, el 11 y el 12.'
        },
        'pin-control': {
          titulo: 'Dale el mando',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en el pupitre, en la otra matriz: la de control.',
          raton: 'Por esta matriz no va sonido: van órdenes. Haz clic donde se cruzan la fila {fila} (oscilador 10, seno) y la columna {columna} (frecuencia del oscilador 1).',
          dedo: 'Por esta matriz no va sonido: van órdenes. Toca donde se cruzan la fila {fila} (oscilador 10) y la columna {columna} (frecuencia del 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'El oscilador 10 ya manda en la altura del 1. Aún no se nota, porque su seno está a cero.'
        },
        vibrato: {
          titulo: 'Un vibrato',
          nombre: 'el seno del oscilador 10',
          donde: 'Brilla en el oscilador 10: es el mando de su seno. Aquí dice cuánto manda.',
          raton: 'Sube solo un poco el seno del oscilador 10: hasta 2 y medio. Aquí no te vayas hacia la derecha.',
          dedo: 'Sube solo un poco el seno del oscilador 10: hasta 2 y medio. Toca el mando para encenderlo y arrástralo recto hacia arriba.',
          hecho: 'La nota tiembla: sube y baja un poco, unas seis veces por segundo. Eso es un vibrato.',
          pie: 'La altura de la nota: quieta y, después, temblando.',
          dato: 'El manual de 1972 dice que un vibrato va de cinco a diez veces por segundo.',
          antes: 'Oír sin vibrato',
          ahora: 'Volver al vibrato'
        },
        frenar: {
          titulo: 'Más despacio',
          nombre: 'la frecuencia del oscilador 10',
          donde: 'Sigue en el oscilador 10. Ahora brilla el mando negro, el de la frecuencia.',
          raton: 'Baja la frecuencia del oscilador 10, de 8 hasta 6 y medio. Es un mando de diez vueltas: para ir más deprisa, hacia la derecha.',
          dedo: 'Baja la frecuencia del oscilador 10, de 8 hasta 6 y medio. Toca el mando, arrástralo hacia abajo y, para ir más deprisa, hacia la derecha.',
          hecho: 'Ya no tiembla: ahora se oye cómo la nota sube y baja, poco y despacio.'
        },
        sirena: {
          titulo: 'Y una sirena',
          nombre: 'el seno del oscilador 10',
          donde: 'Vuelve al seno del oscilador 10, el que dice cuánto manda.',
          raton: 'Sube otra vez el seno del oscilador 10, ahora hasta 7.',
          dedo: 'Sube otra vez el seno del oscilador 10, ahora hasta 7.',
          hecho: 'La nota recorre más de una octava, arriba y abajo. Sube más el mando y verás hasta dónde llega.',
          pie: 'La altura de la nota: más despacio y mucho más lejos.',
          antes: 'Oír el vibrato',
          ahora: 'Volver a la sirena'
        }
      }
    }
  }
};
