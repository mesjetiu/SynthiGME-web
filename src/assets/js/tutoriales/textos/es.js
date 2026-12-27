/**
 * Los textos de los tutoriales, en español. De tú, en frases cortas, con alguna frase suelta de historia
 * (`dato`), y esas solo de lo que está en la documentación. De dónde sale cada una:
 *
 * - Los planos de 1982, de Datanomics, en Wareham: manual técnico D100 (la máquina de Cuenca).
 * - Sin pines no suena nada: P. Grogono, «Educational Handbook», EMS, abril de 1972.
 * - Más de cien pines: «Handbook for Synthi 100», PDF 11.
 * - La velocidad de un vibrato: Grogono, p. 33. Que hizo los programas del estudio de EMS: Morgan, p. 17.
 * - EMS, el VCS3, el Synthi 100 y el de Cuenca: tesis de F. Morgan, pp. 16, 17, 25, 26, 27, 114 y 143.
 * - El Gabinete de Cuenca, de principio a fin: module_research/gabinete/NOTAS.md, con la página de cada cosa.
 * - Las dos matrices de 60 por 60, y los osciladores lentos: «Handbook for Synthi 100», pp. 8 y 53. Es la edición de
 *   Datanomics, la que hizo el de Cuenca; sus números de pin no son los de Cuenca.
 * - Los chips de Curtis y los 24 dB por octava: manual D100, pp. 2, 5 y 6.
 * - Las ondas, de P. Grogono: que todo lo que suena se mueve, p. 11; la báscula de pulgas y elefantes, la orquesta y los
 *   decibelios, p. 12; Hertz, la octava, las casi diez que oímos, los 4000 hercios, la edad, y los golpes por debajo de 20,
 *   p. 17; los armónicos y el timbre, p. 18; las esquinas, p. 20; el ruido blanco, el mar, el viento y lo que tardaba en
 *   calentarse, p. 23. Del «Handbook for Synthi 100»: que entre dos osciladores siempre hay batidos, y sumar senos, p. 19; el
 *   pulso que desaparece y el zumbido de justo antes, y que con cualquier asimetría entran los pares, p. 23; el ruido, que ruge o
 *   sisea, p. 24. El transistor del ruido: manual D100, p. 6. Lo que se dice que se oye: medir_ondas.mjs.
 * - Los filtros, con la página impresa: que si todo cae fuera no se oye nada, «Handbook for Synthi 100», p. 30; que cantan solos y su
 *   seno, más puro que el de los osciladores 1 a 6, pp. 25 y 26; el ruido a punto de cantar, los silbidos, el vapor y el
 *   portamento, pp. 27 y 28; el banco de octavas, lo que sube la señal y el zumbido, pp. 47 y 48. Buscar los armónicos con el
 *   filtro, los intervalos entre ellos y Helmholtz: Grogono, pp. 21 y 22. Lo que se dice que se oye: medir_filtros.mjs.
 * - Las envolventes: que un sonido, además de fuerte o flojo, es largo o corto, y que casi toda la música son sonidos que empiezan y
 *   acaban, Grogono, p. 14; imitar instrumentos con sus tiempos y oír la misma envolvente a otra altura, p. 15; mandar con ella en la
 *   altura y en el filtro, pp. 27 y 28. El pulsador GATE, «Handbook for Synthi 100», p. 34 (allí es rojo; en
 *   la máquina de Cuenca, negro); los modos, pp. 35 y 36; que el disparo ha
 *   de durar más que el Delay, p. 36; varias envolventes con el mismo disparo, y un joystick a todos los tiempos, p. 38. Los del
 *   selector y los tiempos de los mandos, los de la máquina de Cuenca: module_research/envelope_shapers/comprobacion_2026-12.md. Lo
 *   que se dice que se oye: design/tutoriales/medir_envolventes.mjs.
 * - El joystick, sus 8 voltios a cada lado y sus dos oficios: «Handbook for Synthi 100», p. 60. El azar: pp. 63 a 66. Lo que se dice
 *   que se oye en los del control por voltaje: design/tutoriales/medir_control.mjs.
 * - Los pines: el blanco, de 100K, para casi todo; el verde, de 68K; uno de 1M para cuando hace falta poco; el rojo, de
 *   2K7, solo para el osciloscopio; y nunca un puente: «Handbook for Synthi 100», pp. 2, 84 y 85.
 * - Las tres salidas de un teclado, su memoria, el disparo a más 5, la pulsación a un filtro y la afinación hacia el 9:
 *   «Handbook for Synthi 100», pp. 54, 56, 57 y 58. Los voltios de la tecla más grave y la más aguda, y ajustar por
 *   batidos en el taller: manual D100, pp. 3, 4 y 14.
 * - Lo que se dice que se oye en los tutoriales de los teclados está medido: design/tutoriales/medir_teclados.mjs.
 * - El secuenciador, comparado con un magnetófono de seis pistas, y que sin reloj no ocurre nada: «Handbook for Synthi
 *   100», pp. 76 y 77. El montaje típico y «tiresome but unavoidable»: p. 78. Meter los datos sin tocar en directo: p. 9.
 *   Corregir un paso «without the least disturbance», y oír lo grabado al añadir otra voz: p. 9. La cuarta llave a Reset, y un reloj
 *   de fuera por debajo de 50 Hz: p. 77. Que la nota baila y se quita con el Pitch: p. 78. Mean, de 0,2 a 20 Hz: p. 63.
 *   El azar «frozen» en la memoria: pp. 65 y 66. Lo que se dice que se oye: design/tutoriales/medir_secuenciador.mjs.
 *
 * Un paso de mirar lleva `texto` en vez de `donde`, `raton`, `dedo` y `hecho`. `antes` y `ahora` son los dos
 * nombres del botón de comparar; `pie`, lo que va bajo el dibujo.
 *
 * Un paso que pide varias cosas lleva en `nombre`, `donde`, `raton` y `dedo` una lista, con el texto de cada una.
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
    parte: '{titulo} ({n} de {de})',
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
    ofof: 'Se ha acabado la memoria: el panel 4 pone «ofof» y ya no graba ni avanza.',
    alPrincipio: 'Volver al principio',
    parado: 'El secuenciador está parado: así no se oye nada nuevo.',
    arrancar: 'Ponerlo en marcha',
    otraMarca: 'Se ha marcado un paso de antes. Lo más fácil es repetirlo desde aquí.',
    otraNota: 'Ese paso ya está escrito con otra nota. Lo más fácil es repetirlo desde aquí.',
    fila: 'fila {n}',
    columna: 'columna {n}',
    silencio: 'El sonido está silenciado.',
    quitarSilencio: 'Quitar el silencio',
    apagado: 'El Synthi está apagado: gira la llave.',
    encender: 'Encender',
    antesDeEmpezar: 'Antes de nada',
    llave: 'Enciende el Synthi',
    llaveTexto: {
      dedo: 'Gira la llave que brilla, abajo a la derecha del armario: basta con tocarla, aunque se vea pequeña. Se encienden las luces, las cifras y el osciloscopio, y ya puede sonar.',
      raton: 'Gira la llave que brilla, abajo a la derecha del armario: basta con hacer clic en ella. Se encienden las luces, las cifras y el osciloscopio, y ya puede sonar.'
    },
    sinMotor: 'El motor de sonido está apagado (Ajustes, Audio): no se oirá nada.',
    sinSalida: 'Este ordenador no tiene por dónde sonar: conecta unos altavoces o unos auriculares. Sin ellos se puede seguir, pero el secuenciador no anda y no se puede grabar.',
    micro: {
      negado: 'No hay permiso para usar el micrófono, y sin él no se oye tu voz. Puedes seguir, pero en silencio.',
      falta: 'No encuentro ningún micrófono que funcione, y sin él no se oye tu voz. Conecta uno, o sigue en silencio.',
      sigueNegado: 'Sigue sin haber permiso. Dáselo al micrófono en los ajustes del navegador para esta página, y vuelve a pedirlo.',
      sigueFalta: 'Sigo sin encontrar ningún micrófono. Mira que esté conectado y que no lo esté usando otro programa.',
      pedir: 'Pedirlo otra vez',
      buscar: 'Buscarlo otra vez',
      sinVoz: 'Eso ya está, pero lo que hace no lo puedes oír sin micrófono.'
    },
    recuperar: 'Recuperar lo que tenía',
    quedarme: 'Quedarme con este sonido',
    dejarDeFabrica: 'Dejarlo como al abrir',
    seguir: 'Seguir con este sonido',
    acabar: 'Acabar',
    acercame: 'Acércame',
    oyesAntes: 'Estás oyendo lo de antes. Vuelve cuando quieras.',
    eligeUno: 'Tutoriales',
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
    saberMas: 'Para saber más:',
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
    envolventes: 'Las envolventes',
    control: 'Unos mandan en otros',
    teclados: 'Los teclados',
    espacio: 'Espacio y sonido de fuera',
    secuenciador: 'El secuenciador',
    afinar: 'Afinar',
    obras: 'Obras'
  },
  fuentes: {
    grogono: 'del «Educational Handbook» de Peter Grogono (EMS, abril de 1972)',
    morgan: 'de la tesis de Frances Morgan sobre EMS y el Synthi 100 (Royal College of Art, 2020)',
    handbook: 'del «Handbook for Synthi 100», el manual de uso que daba Datanomics (sin fecha)',
    d100: 'del manual técnico del Synthi 100 (Datanomics, 1982)'
  },
  /** Las páginas de fuera (catalogo.js, ENLACES). */
  enlaces: {
    fuzzygab: 'La web de Fuzzy Gab',
    trayectoria: 'Su trayectoria, año a año',
    restauracion: 'La restauración',
    charla: 'Sus protagonistas lo cuentan',
    synthposium: 'El Synthposium',
    uclm: 'La UCLM'
  },
  tutoriales: {
    'una-vuelta': {
      titulo: 'Una vuelta por el Synthi',
      portada: 'Este es el Synthi 100 del Gabinete de Música Electroacústica de Cuenca, que hoy custodia la Universidad de Castilla-La Mancha. Impone, pero son siete paneles y cada uno tiene su oficio. Aquí no hay que tocar nada: solo mirar.',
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
    moverte: {
      titulo: 'Moverte por el Synthi',
      portada: 'El Synthi es grande y la pantalla, pequeña. Acércate, paséate y vuelve: son tres gestos, y ya no los olvidas. Lo que tengas puesto se guarda y vuelve al salir.',
      fin: {
        titulo: 'Ya vas adonde quieres',
        texto: 'Doble toque para acercarte, arrastrar para pasear y doble toque para volver. Ningún mando se mueve mientras tanto: aquí no se rompe nada.'
      },
      pasos: {
        acercarse: {
          titulo: 'Acércate',
          nombre: 'el panel 3 de cerca',
          donde: 'Brilla arriba: es el panel 3, el de los osciladores.',
          raton: 'Haz doble clic en el panel que brilla.',
          dedo: 'Da un doble toque en el panel que brilla.',
          hecho: 'Ya lo ves de cerca. Vale con cualquier panel, y con los teclados.'
        },
        'mas-cerca': {
          titulo: 'Y más',
          nombre: 'el oscilador 1 de cerca',
          donde: 'Vuelve al panel 3, el que brilla.',
          raton: 'Pon el ratón sobre el oscilador que brilla y, con la tecla Ctrl pulsada, gira la rueda hacia delante, hasta que lo veas bien grande.',
          dedo: 'Pon dos dedos sobre el oscilador que brilla y sepáralos, hasta que lo veas bien grande.',
          hecho: 'Así, hasta leer el rótulo más pequeño. Al revés, te alejas.'
        },
        pasear: {
          titulo: 'Paséate',
          nombre: 'el oscilador 12 de cerca',
          donde: 'Vuelve al panel 3: ahora brilla el oscilador 12.',
          raton: 'Falta el oscilador 12, que está abajo a la derecha. Coge el panel por un sitio sin mandos y arrástralo hacia arriba y hacia la izquierda.',
          dedo: 'Falta el oscilador 12, que está abajo a la derecha. Arrastra el panel con un dedo hacia arriba y hacia la izquierda.',
          hecho: 'Has cruzado el panel sin alejarte. Igual se pasa de un panel a otro.'
        },
        volver: {
          titulo: 'Y vuelve',
          nombre: 'el Synthi entero',
          donde: 'Hay que ver el Synthi entero.',
          raton: 'Otro doble clic, en cualquier sitio sin mandos, y vuelves a verlo entero.',
          dedo: 'Otro doble toque, en cualquier sitio sin mandos, y vuelves a verlo entero.',
          hecho: 'El Synthi entero otra vez. Si te pierdes, este es el gesto.'
        }
      }
    },
    'los-mandos': {
      titulo: 'Los mandos',
      portada: 'Deprisa, muy fino, de vuelta a su sitio y deshacer. Con eso ya no hay mando que se resista.',
      montado: 'El oscilador 1 viene ya sonando. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Ya mandas tú',
        texto: 'Todos los mandos redondos van igual. Prueba lo que quieras sin miedo: siempre puedes reiniciarlo o deshacer.'
      },
      pasos: {
        girar: {
          titulo: 'Gíralo',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla en el oscilador 1, arriba: es su mando negro, el de la frecuencia.',
          raton: 'Coge el mando que brilla y arrastra hacia arriba: sube. Hacia abajo: baja.',
          dedo: 'Toca el mando que brilla para encenderlo. Luego arrastra hacia arriba: sube. Hacia abajo: baja.',
          hecho: 'No hay que dar vueltas con la mano: el mando gira solo, y al lado te dice por dónde va.'
        },
        deprisa: {
          titulo: 'Deprisa',
          nombre: 'la frecuencia del oscilador 1, cerca del 5',
          donde: 'Sigue en el mando negro del oscilador 1.',
          raton: 'Llévalo cerca del 5. Arrastra hacia abajo y, sin soltar, vete hacia la derecha: cuanto más a la derecha, más corre. Con la tecla Ctrl también.',
          dedo: 'Llévalo cerca del 5. Arrastra hacia abajo y, sin soltar, vete hacia la derecha: cuanto más a la derecha, más corre.',
          hecho: 'A la derecha corre hasta diez veces más. Este mando da diez vueltas enteras, así que se agradece.'
        },
        fino: {
          titulo: 'Y muy fino',
          nombre: 'la frecuencia del oscilador 1, en 5,5',
          donde: 'Sigue en el mando negro del oscilador 1.',
          raton: 'Ahora déjalo justo en 5,5. Sube y, cuando estés cerca, vete hacia la izquierda sin soltar: cuanto más a la izquierda, más fino. Con la tecla Mayúsculas también.',
          dedo: 'Ahora déjalo justo en 5,5. Sube y, cuando estés cerca, vete hacia la izquierda sin soltar: cuanto más a la izquierda, más fino.',
          hecho: 'A la izquierda va hasta diez veces más despacio. Así se afina.'
        },
        'a-su-sitio': {
          titulo: 'De vuelta a su sitio',
          nombre: 'la frecuencia del oscilador 1, en 6',
          donde: 'Sigue en el mando negro del oscilador 1.',
          raton: 'Haz clic derecho sobre el mando. En el menú que sale, elige «Reiniciar Frequency».',
          dedo: 'Deja el dedo quieto sobre el mando hasta que salga un menú. Elige «Reiniciar Frequency».',
          hecho: 'Ha vuelto al 6, como estaba al abrir el Synthi. El mismo menú reinicia el oscilador entero, o el panel.'
        },
        deshacer: {
          titulo: 'Deshacer',
          nombre: ['la frecuencia del oscilador 1', 'deshacer'],
          donde: ['Sigue en el mando negro del oscilador 1.', 'Brilla arriba a la derecha.'],
          raton: [
            'Mueve otra vez el mando, adonde quieras.',
            '¿Te gustaba más antes? Haz clic en la flecha que brilla arriba. O pulsa Ctrl y Z.'
          ],
          dedo: [
            'Mueve otra vez el mando, adonde quieras.',
            '¿Te gustaba más antes? Toca la flecha que brilla arriba.'
          ],
          hecho: 'El mando ha vuelto adonde estaba. Vale también para los pines, y se puede deshacer varias veces. La otra flecha lo rehace.'
        }
      }
    },
    'dos-matrices': {
      titulo: 'Las dos matrices',
      portada: 'Dos cuadrículas de agujeros, y todo el Synthi pasa por ellas. La de la izquierda lleva el sonido; la de la derecha, las órdenes.',
      montado: 'Los osciladores vienen ya puestos: faltan los pines. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Ya sabes leerlas',
        texto: 'De la fila a la columna: lo que sale y adonde va. A la izquierda, sonido; a la derecha, órdenes. Lo siguiente: por qué los pines son de colores.'
      },
      pasos: {
        filas: {
          titulo: 'Filas y columnas',
          texto: 'La matriz de audio. Cada fila es algo que suena: su nombre está a la izquierda. Cada columna es un sitio adonde ir: su nombre está arriba. Al acercarte se leen.',
          pie: 'El panel 5, abajo a la izquierda.'
        },
        sonido: {
          titulo: 'Un sonido, a un sitio',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de la izquierda, la de audio.',
          raton: 'Sigue la fila {fila} (oscilador 1, triángulo) hasta la columna {columna} (canal de salida 1). Haz clic donde se cruzan.',
          dedo: 'Sigue la fila {fila} (oscilador 1) hasta la columna {columna} (canal de salida 1). Toca donde se cruzan: el primer toque lo señala y el segundo pone el pin.',
          hecho: 'Suena el oscilador 1. El pin une su fila con la columna del canal 1.'
        },
        sumar: {
          titulo: 'Y otro, al mismo',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la misma matriz, un poco más abajo.',
          raton: 'Pon otro pin en la misma columna: fila {fila} (oscilador 2), columna {columna}.',
          dedo: 'Pon otro pin en la misma columna: fila {fila} (oscilador 2), columna {columna}.',
          hecho: 'Los dos a la vez. En una columna caben todos los pines que quieras, y se suman. Y una fila puede ir a muchas columnas.'
        },
        ordenes: {
          titulo: 'La otra matriz',
          texto: 'La de control se lee igual, pero por ella no va sonido. Sus filas son lo que manda, como un oscilador lento o un teclado, y sus columnas, los mandos que se dejan mandar.',
          pie: 'El panel 6, abajo.'
        },
        mandar: {
          titulo: 'Una orden',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de la derecha, la de control.',
          raton: 'Haz clic donde se cruzan la fila {fila} (oscilador 10, que va muy lento) y la columna {columna} (frecuencia del oscilador 1).',
          dedo: 'Toca donde se cruzan la fila {fila} (oscilador 10, que va muy lento) y la columna {columna} (frecuencia del oscilador 1).',
          hecho: 'El oscilador 1 tiembla. No hay ningún sonido nuevo: el 10 le está moviendo el mando de la frecuencia.'
        },
        quitar: {
          titulo: 'Quitar un pin',
          nombre: 'el pin quitado de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de la izquierda: es el pin del oscilador 2.',
          raton: 'Se quita igual que se pone. Haz clic en el pin de la fila {fila}, columna {columna}.',
          dedo: 'Se quita igual que se pone. Toca dos veces el pin de la fila {fila}, columna {columna}.',
          hecho: 'El oscilador 2 se ha callado. Sigue funcionando, pero ya no va a ninguna parte.'
        }
      }
    },
    'pines-y-colores': {
      titulo: 'Los pines y sus colores',
      portada: 'Dentro de cada pin hay una resistencia, y el color dice cuál. Cuanto mayor, menos deja pasar. Vas a oírlo.',
      montado: 'Los osciladores vienen ya puestos: faltan los pines. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Un mando en cada pin',
        texto: 'Con el color decides cuánto pasa por cada cruce, sin tocar nada más. Para casi todo, el blanco; los demás, cuando algo sobre o falte.',
        dato: 'Nunca un pin sin resistencia, avisa el manual: se puede averiar la entrada. Aquí ni siquiera sale en el menú.'
      },
      pasos: {
        blanco: {
          titulo: 'El blanco, el de siempre',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en el pupitre, a la izquierda: la matriz de audio.',
          raton: 'Haz clic donde se cruzan la fila {fila} (oscilador 1) y la columna {columna} (canal de salida 1).',
          dedo: 'Toca donde se cruzan la fila {fila} (oscilador 1) y la columna {columna} (canal de salida 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'Es un pin blanco: 100.000 ohmios. El sonido pasa tal como viene. Fíjate en lo fuerte que suena.'
        },
        verde: {
          titulo: 'El verde, un poco más',
          nombre: 'el pin verde de la fila {fila}, columna {columna}',
          donde: 'Es el mismo pin, en la matriz de audio.',
          raton: 'Haz clic derecho en el pin que acabas de poner (fila {fila}, columna {columna}) y elige el verde.',
          dedo: 'Deja el dedo quieto en el pin que acabas de poner (fila {fila}, columna {columna}) hasta que salga el menú, y elige el verde.',
          hecho: 'Suena algo más fuerte: 68.000 ohmios dejan pasar la mitad más que el blanco.',
          antes: 'Oír el blanco',
          ahora: 'Volver al verde'
        },
        morado: {
          titulo: 'El morado, casi nada',
          nombre: 'el pin morado de la fila {fila}, columna {columna}',
          donde: 'Es el mismo pin, en la matriz de audio.',
          raton: 'Otra vez clic derecho en el pin de la fila {fila}, columna {columna}. Ahora elige el morado.',
          dedo: 'Otra vez el dedo quieto en el pin de la fila {fila}, columna {columna}. Ahora elige el morado.',
          hecho: 'Un millón de ohmios: pasa la décima parte. Sirve para que un sonido se quede al fondo de una mezcla.',
          antes: 'Oír el blanco',
          ahora: 'Volver al morado'
        },
        ordenes: {
          titulo: 'También en las órdenes',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la otra matriz, la de control.',
          raton: 'He vuelto a poner el pin blanco. Ahora haz que el oscilador 10 mande en el 1: fila {fila}, columna {columna}.',
          dedo: 'He vuelto a poner el pin blanco. Ahora haz que el oscilador 10 mande en el 1: fila {fila}, columna {columna}.',
          hecho: 'Una sirena alocada: la nota sube y baja mucho, seis veces por segundo. El pin de aquí es gris: igual que el blanco, pero más exacto.',
          pie: 'La altura de la nota, con el pin gris.'
        },
        vibrato: {
          titulo: 'Y con uno morado',
          nombre: 'el pin morado de la fila {fila}, columna {columna}',
          donde: 'Es el pin de la matriz de control.',
          raton: 'Cámbiale el color: clic derecho en el pin de la fila {fila}, columna {columna}, y elige el morado.',
          dedo: 'Cámbiale el color: el dedo quieto en el pin de la fila {fila}, columna {columna}, y elige el morado.',
          hecho: 'De sirena a vibrato, sin tocar ningún mando. El oscilador 10 manda lo mismo, pero llega diez veces menos.',
          pie: 'La altura de la nota, con el pin morado.',
          dato: 'El manual de uso lo recomienda: tener a mano algún pin de un millón, porque muchos mandos se mueven con muy poco.',
          antes: 'Oír el gris',
          ahora: 'Volver al morado'
        },
        rojo: {
          titulo: 'El rojo, para mirar',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de audio, casi en la última columna: la del osciloscopio.',
          raton: 'Lleva el oscilador 1 al osciloscopio: fila {fila}, columna {columna}. Y mira el panel 2, arriba.',
          dedo: 'Lleva el oscilador 1 al osciloscopio: fila {fila}, columna {columna}. Y mira el panel 2, arriba.',
          hecho: 'Ahí está la onda, en la pantalla del panel 2. El pin ha salido rojo él solo: 2.700 ohmios, solo para el osciloscopio.'
        }
      }
    },
    'seguir-la-senal': {
      titulo: '¿Por qué no suena?',
      portada: 'Todo parece puesto y no se oye nada. Pasa siempre, y siempre se arregla igual: siguiendo el camino del sonido. Este montaje tiene dos averías. Vamos a por ellas.',
      montado: 'El montaje viene ya hecho, y estropeado. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Averías, resueltas',
        texto: 'Empieza por lo que suena y ve de uno en uno: ¿le llega?, ¿sale?, ¿adónde va? Los colores, las agujas y el osciloscopio te lo dicen. Y si todo está bien, mira el volumen.'
      },
      pasos: {
        oscilador: {
          titulo: '¿Adónde va?',
          nombre: 'el recorrido del oscilador 1',
          donde: 'Empieza por lo que suena: brilla el oscilador 1, arriba.',
          raton: 'Pon el ratón sobre el oscilador 1 y déjalo ahí.',
          dedo: 'Toca el oscilador 1 en un sitio sin mandos.',
          hecho: 'Al señalarlo se enciende en azul: de ahí sale la señal. Y de lejos se ve quien la recibe, en rojo: el filtro paso bajo 1. En la matriz brilla el pin que los une.'
        },
        filtro: {
          titulo: '¿Y de ahí?',
          nombre: 'el recorrido del filtro 1',
          donde: 'Ahora brilla el filtro 1, arriba a la izquierda.',
          raton: 'Haz lo mismo con el filtro 1: pon el ratón encima.',
          dedo: 'Haz lo mismo con el filtro 1: tócalo en un sitio sin mandos.',
          hecho: 'El oscilador, en azul: al filtro sí le llega. Pero el filtro está en rojo y no hay nadie más: de él no sale nada. Primera avería.'
        },
        pin: {
          titulo: 'El pin que faltaba',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de audio, en el pupitre.',
          raton: 'Lleva el filtro 1 al canal 1: haz clic donde se cruzan la fila {fila} y la columna {columna}.',
          dedo: 'Lleva el filtro 1 al canal 1: toca donde se cruzan la fila {fila} y la columna {columna}.',
          hecho: 'El camino ya está entero: oscilador, filtro y canal. Y sigue sin oírse.'
        },
        aguja: {
          titulo: 'Mira la aguja',
          texto: 'En el panel 4, cada canal de salida tiene un medidor. La aguja del 1 no se mueve: al canal no le llega nada. Entonces no es el volumen del canal: el problema está antes.'
        },
        nivel: {
          titulo: 'Estaba cerrado',
          nombre: 'el volumen del filtro 1',
          donde: 'Vuelve al filtro 1, arriba a la izquierda. Ahora brilla su último mando.',
          raton: 'El filtro tiene su propio volumen, y estaba a cero. Súbelo hasta 8.',
          dedo: 'El filtro tiene su propio volumen, y estaba a cero. Toca el mando y súbelo hasta 8.',
          hecho: 'Suena, y la aguja del canal 1 se ha levantado. Segunda avería, arreglada.'
        },
        pantalla: {
          titulo: 'Mirar a mitad de camino',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'la frecuencia del filtro 1'],
          donde: ['Brilla en la matriz de audio, casi en la última columna.', 'Brilla otra vez en el filtro 1: el mando de su frecuencia.'],
          raton: [
            'Lleva también el filtro al osciloscopio: fila {fila}, columna {columna}. Así ves lo que sale de él, vaya adonde vaya.',
            'Mueve la frecuencia del filtro y mira la pantalla del panel 2.'
          ],
          dedo: [
            'Lleva también el filtro al osciloscopio: fila {fila}, columna {columna}. Así ves lo que sale de él, vaya adonde vaya.',
            'Mueve la frecuencia del filtro y mira la pantalla del panel 2.'
          ],
          hecho: 'La onda cambia con el filtro. Con un pin al osciloscopio puedes mirar en cualquier punto del camino.'
        }
      }
    },
    'guardar-y-grabar': {
      titulo: 'Guardar y grabar',
      portada: 'Dos cosas distintas. Guardar un sonido es apuntar cómo están los mandos y los pines, para volver a él. Grabar es quedarte con lo que se oye, en un fichero.',
      montado: 'Un sonido con vibrato viene ya puesto. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      sonido: 'Mi primer sonido',
      fin: {
        titulo: 'Ya nada se pierde',
        texto: 'Los sonidos que guardes están en el menú, en Patches: ahí también se cambian de nombre, se borran y se pasan a un fichero. Y en cualquier tutorial tienes «Guardar este sonido».'
      },
      pasos: {
        guardar: {
          titulo: 'Guarda el sonido',
          nombre: 'el sonido guardado',
          donde: 'Brilla arriba a la derecha, en el menú.',
          raton: 'Abre el menú que brilla y elige Patches. Escribe un nombre arriba y haz clic en Guardar nuevo. Luego cierra la ventana.',
          dedo: 'Abre el menú que brilla y elige Patches. Escribe un nombre arriba y toca Guardar nuevo. Luego cierra la ventana.',
          hecho: 'Guardado: todos los mandos y todos los pines, tal como están ahora.'
        },
        cambiar: {
          titulo: 'Ahora, estropéalo',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla en el oscilador 1, arriba.',
          raton: 'Mueve la frecuencia del oscilador 1, o lo que quieras. Sin miedo.',
          dedo: 'Mueve la frecuencia del oscilador 1, o lo que quieras. Sin miedo.',
          hecho: 'Ya no es el mismo. Pero lo tienes guardado.'
        },
        cargar: {
          titulo: 'Y vuelve a él',
          nombre: 'el sonido cargado',
          donde: 'Brilla arriba a la derecha, en el menú.',
          raton: 'Abre otra vez Patches, en el menú. Haz doble clic en tu sonido. Luego cierra la ventana.',
          dedo: 'Abre otra vez Patches, en el menú. Toca tu sonido, luego Cargar, y di que sí. Después cierra la ventana.',
          hecho: 'Todo en su sitio, como cuando lo guardaste.'
        },
        grabar: {
          titulo: 'Graba lo que suena',
          nombre: ['empezar a grabar', 'la frecuencia del oscilador 1', 'dejar de grabar'],
          donde: ['Brilla arriba a la derecha, en el menú.', 'Brilla en el oscilador 1, arriba.', 'Brilla arriba a la derecha, en el menú.'],
          raton: [
            'Abre el menú que brilla y elige Grabar.',
            'Está grabando. Mueve la frecuencia del oscilador 1, para que pase algo.',
            'Vuelve al menú y elige Parar de grabar.'
          ],
          dedo: [
            'Abre el menú que brilla y elige Grabar.',
            'Está grabando. Mueve la frecuencia del oscilador 1, para que pase algo.',
            'Vuelve al menú y elige Parar de grabar.'
          ],
          hecho: 'El fichero está en tus descargas. Es sonido, como el de un disco: puedes mandarlo o abrirlo en otro programa.'
        }
      }
    },
    'de-londres-a-cuenca': {
      titulo: 'De Londres a Cuenca',
      portada: 'El Synthi 100 que tienes delante es el último que se hizo, y lo hicieron para Cuenca. Esta es su historia, y al final suena.',
      montado: 'Tres osciladores vienen ya puestos, para el último paso. Lo que tengas puesto se guarda y vuelve al salir.',
      fin: {
        titulo: 'Y sigue sonando',
        texto: 'De tres osciladores a doce, y de Londres a Cuenca. El de verdad lo custodia hoy la Universidad de Castilla-La Mancha. Lo que vivió aquí se cuenta en el siguiente: «El Gabinete de Cuenca».'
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
    'el-gabinete-de-cuenca': {
      titulo: 'El Gabinete de Cuenca',
      portada: 'El Synthi que tienes delante es el del Gabinete de Música Electroacústica de Cuenca. Cómo empezó, cómo se apagó y quién lo ha devuelto a la vida.',
      montado: 'La campana viene ya montada, para el último paso. Lo que tengas puesto se guarda y vuelve al salir.',
      fin: {
        titulo: 'Un instrumento vivo',
        texto: 'El Synthi 100 de Cuenca está custodiado, restaurado y en uso en la Universidad de Castilla-La Mancha, gracias a Fuzzy Gab. Este es su retrato: tócalo cuanto quieras.'
      },
      pasos: {
        abrir: {
          titulo: '1983: abre el Gabinete',
          texto: 'La idea fue del compositor Jesús Villa-Rojo. La hizo realidad Pablo López de Osaba, al frente del Conservatorio, con Leopoldo Amigo como técnico. Este Synthi era su gran instrumento.',
          pie: 'El primer centro público de España dedicado a la música electroacústica.'
        },
        musicos: {
          titulo: 'Quién pasó por aquí',
          texto: 'Dieron cursos Luis de Pablo, Cristóbal Halffter, Tomás Marco u Horacio Vaggione. Gabriel Brnčić fue el alma de sus clases. Y Julio Sanz Vázquez, desde 1989, su técnico, profesor y compositor residente.'
        },
        cierre: {
          titulo: '2006: se apaga',
          texto: 'El Gabinete cerró en 2006, y el Synthi pasó diez años en un almacén. Músicos y vecinos lo defendieron con un gran concierto en la Hoz del Huécar, haciendo sonar las campanas de Cuenca.',
          pie: 'Lo recuerda la etiqueta que lleva el teclado: 1983 – 2006.'
        },
        universidad: {
          titulo: '2016: lo rescata la Universidad',
          texto: 'Fuzzy Gab, el grupo de investigación que dirige Sylvia Molina en Bellas Artes, lo recuperó. Desde entonces lo custodia la Universidad de Castilla-La Mancha, en su campus de Cuenca.',
          pie: 'Tiene sala propia en el ITCT, un instituto de investigación de la Universidad.'
        },
        restauracion: {
          titulo: '2019: la restauración',
          texto: 'Empezó en diciembre de 2019, con apoyo del Patronato Universitario Cardenal Gil de Albornoz. La hizo el técnico Daniel Araya, con Julio Sanz Vázquez y Fuzzy Gab.',
          pie: 'En 2020 volvió a sonar.'
        },
        manuales: {
          titulo: 'Los manuales, a salvo',
          texto: 'Del Gabinete se conservan también los dos libros que daba Datanomics: el manual técnico de 1982, con todos sus circuitos, y el de uso. De esos planos sale, módulo a módulo, el Synthi de esta pantalla.'
        },
        hoy: {
          titulo: 'Hoy, y el que estás tocando',
          texto: 'El Gabinete vuelve a tener conciertos, talleres y un encuentro propio, el Synthposium. El Synthi de esta pantalla es parte de ese mismo proyecto: conservar el instrumento y que cualquiera lo pueda tocar.'
        },
        campana: {
          titulo: 'Toca la campana',
          nombre: 'el pulsador de la envolvente 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es el pulsador de la envolvente 1.',
          raton: 'Pulsa el botón de la envolvente 1 y déjala sonar.',
          dedo: 'Pulsa el botón de la envolvente 1 y déjala sonar.',
          hecho: 'Una campana hecha con dos ondas seno y un modulador de anillo. Por las que sonaron en 2006 para que este Synthi volviera.'
        }
      }
    },
    'que-es-un-sonido': {
      titulo: 'Qué es un sonido',
      portada: 'Algo que tiembla, y nada más. Vas a ver una onda despacio, a acelerarla hasta que suene, y a cambiarla.',
      montado: 'El oscilador 1 viene ya conectado. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Vibrar, y nada más',
        texto: 'Cuántas veces por segundo es la altura. Con cuánta fuerza, el volumen. Falta la tercera, la forma de la onda: es el timbre, y tiene sus propios tutoriales.'
      },
      pasos: {
        vibrar: {
          titulo: 'Despacio, no suena',
          texto: 'Mira el osciloscopio: la raya sube y baja, sube y baja. El oscilador 1 vibra ya, pero tarda más de un segundo en cada vaivén. A ese paso el oído no oye nada.',
          dato: 'Lo dice un manual de EMS de 1972: todo lo que suena se mueve. Hasta una campanilla, aunque no lo veas.'
        },
        deprisa: {
          titulo: 'Deprisa, sí',
          nombre: 'el conmutador HI/LO del oscilador 1',
          donde: 'Brilla en el oscilador 1: es el conmutador de HI a LO, de deprisa a despacio.',
          raton: 'Está en LO, el margen lento. Haz clic en el conmutador que brilla para pasarlo a HI.',
          dedo: 'Está en LO, el margen lento. Toca el conmutador que brilla para pasarlo a HI.',
          hecho: 'Es la misma onda, casi cuatrocientas veces más deprisa. Ahora vibra 250 veces por segundo, y a eso lo llamamos una nota.'
        },
        volumen: {
          titulo: 'El volumen',
          nombre: 'el seno del oscilador 1',
          donde: 'Brilla en el oscilador 1: es el nivel del seno.',
          raton: 'Baja el mando iluminado hasta 6 y mira la onda en el osciloscopio.',
          dedo: 'Toca el mando iluminado y bájalo hasta 6. Mira la onda en el osciloscopio.',
          hecho: 'Más flojo, y la onda es más baja. La nota no se ha movido: vibra igual de deprisa, con menos fuerza.',
          pie: 'En blanco, la de antes. Las dos van a la vez.',
          antes: 'Oírlo fuerte',
          ahora: 'Volver a lo flojo'
        },
        altura: {
          titulo: 'La altura',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla el mando negro del oscilador 1, el de la frecuencia. El volumen lo he subido yo.',
          raton: 'He vuelto a subir el volumen. Ahora sube la frecuencia de 6 a 6,625, o muy cerca.',
          dedo: 'He vuelto a subir el volumen. Ahora toca la frecuencia y súbela de 6 a 6,625, o muy cerca.',
          hecho: 'Más agudo: una octava justa. Vibra el doble de deprisa, y las ondas van más apretadas.',
          pie: 'En blanco, la de antes. En su sitio caben ahora dos.',
          antes: 'Oír la de antes',
          ahora: 'Volver a la aguda'
        },
        hercios: {
          titulo: 'Cuenta las vibraciones',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de audio, a la izquierda del pupitre.',
          raton: 'Haz clic donde se cruzan la fila {fila} (oscilador 1) y la columna {columna} (frecuencímetro).',
          dedo: 'Toca donde se cruzan la fila {fila} (oscilador 1) y la columna {columna} (frecuencímetro): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'El frecuencímetro, en el panel 2, marca cerca de 0.500. Cuenta en miles: son 500 vibraciones por segundo, 500 hercios.',
          dato: 'El nombre es por Heinrich Hertz, el pionero de la radio.'
        },
        jugar: {
          titulo: 'Mueve la nota',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla otra vez la frecuencia del oscilador 1.',
          raton: 'Sube y baja la frecuencia. Mira la onda y el número: el frecuencímetro tarda un poco en contar.',
          dedo: 'Sube y baja la frecuencia. Mira la onda y el número: el frecuencímetro tarda un poco en contar.',
          hecho: 'Cada vez que el número se dobla, sube una octava. De 250 a 500 hay una; de 500 a 1000, otra.'
        }
      }
    },
    'hasta-donde-oyes': {
      titulo: 'Hasta dónde oyes',
      portada: 'El oído tiene un suelo y un techo. Vas a bajar una nota hasta que deje de serlo, y a subirla hasta que desaparezca.',
      montado: 'El oscilador 1 viene ya sonando. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Volumen a media altura, y no lo subas cuando dejes de oír: lo que venga después sonará muy fuerte.',
      fin: {
        titulo: 'Casi diez octavas',
        texto: 'De 20 a 20 000 hercios: eso es lo que oímos. Por debajo ya no hay notas, sino golpes; por arriba, nada. Y el Synthi pasa de los dos lados.'
      },
      pasos: {
        bajar: {
          titulo: 'Baja al sótano',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla en el panel 3: es la frecuencia del oscilador 1.',
          raton: 'Baja la frecuencia despacio hasta 3,3. El propio mando te dice los hercios. Fíjate en cuándo deja de oírse.',
          dedo: 'Baja la frecuencia despacio hasta 3,3. El propio mando te dice los hercios. Fíjate en cuándo deja de oírse.',
          hecho: 'Silencio, o casi, y el seno sigue ahí: vibra unas 12 veces por segundo. En un altavoz pequeño lo has perdido mucho antes, porque no llega tan abajo.',
          pie: 'Lo que oímos, en hercios. El punto blanco es tu nota: se ha salido por abajo.'
        },
        golpes: {
          titulo: 'Notas que son golpes',
          nombre: 'la sierra del oscilador 1',
          donde: 'Brilla el mando de la sierra, en el mismo oscilador 1. El seno lo he bajado yo.',
          raton: 'He bajado el seno. Sube la sierra hasta 7 o más, sin tocar la frecuencia.',
          dedo: 'He bajado el seno. Sube la sierra hasta 7 o más, sin tocar la frecuencia.',
          hecho: 'Golpes sueltos, unos 12 por segundo. La sierra da un salto en cada vuelta, y ese salto sí se oye.'
        },
        juntarse: {
          titulo: 'De golpes a nota',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla otra vez la frecuencia del oscilador 1.',
          raton: 'Sube la frecuencia muy despacio hasta 4,5 y busca dónde los golpes se vuelven nota.',
          dedo: 'Sube la frecuencia muy despacio hasta 4,5 y busca dónde los golpes se vuelven nota.',
          hecho: 'Ya no puedes contarlos: se han fundido en una nota muy grave. El cambio está hacia los 20 por segundo, cerca de 3,7.',
          pie: 'Ya está dentro, por muy poco.',
          antes: 'Oír los golpes',
          ahora: 'Volver a la nota'
        },
        subir: {
          titulo: 'Sube al tejado',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla la frecuencia del oscilador 1. He vuelto al seno, más flojo, y lo he puesto agudo.',
          raton: 'He vuelto al seno, más flojo y ya agudo. Sube despacio hasta que dejes de oírlo. Tienes que pasar de 9,3.',
          dedo: 'He vuelto al seno, más flojo y ya agudo. Sube despacio hasta que dejes de oírlo. Tienes que pasar de 9,3.',
          hecho: 'Más de diez mil hercios. Primero se queda en un hilo, y luego no está. ¿Aún lo oyes? Sigue: el tope pasa de 20 000.',
          pie: 'Aquí arriba, en muy poco sitio, caben miles de hercios.',
          dato: 'Con los años se pierde por arriba. Prueba con alguien de otra edad.'
        },
        jugar: {
          titulo: 'De arriba abajo',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla la frecuencia del oscilador 1.',
          raton: 'Baja sin prisa y busca dónde vuelve a aparecer. Mira los hercios que pone el mando.',
          dedo: 'Baja sin prisa y busca dónde vuelve a aparecer. Mira los hercios que pone el mando.',
          hecho: 'Ese es tu techo, o el de tu altavoz. Con otros auriculares puede salir otro.'
        }
      }
    },
    'fuerte-y-flojo': {
      titulo: 'Fuerte y flojo',
      portada: 'El doble de onda no suena el doble. El oído no mide como un voltímetro, y aquí lo vas a comprobar con el osciloscopio delante.',
      montado: 'El oscilador 1 viene ya sonando y conectado al osciloscopio. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura, y no lo toques mientras comparas.',
      fin: {
        titulo: 'El oído va a su manera',
        texto: 'Oye por proporciones, no por cantidades, y no oye igual los graves que los agudos. Por eso el volumen se mide en decibelios, y no en voltios.',
        dato: 'Una orquesta tocando fuerte da mil veces más sonido que tocando flojo. ¿A que no lo parece?'
      },
      pasos: {
        mirar: {
          titulo: 'Fíjate en lo alta que es',
          texto: 'Mira el osciloscopio y quédate con dos cosas: lo que mide la onda de arriba abajo, y lo fuerte que suena. Si luego, de cerca, lo pierdes de vista, aléjate un poco.'
        },
        mitad: {
          titulo: 'La mitad',
          nombre: 'el seno del oscilador 1',
          donde: 'Brilla en el oscilador 1: es el nivel del seno.',
          raton: 'Baja el seno de 9 a 7,5: la onda se queda en la mitad.',
          dedo: 'Toca el mando iluminado y bájalo de 9 a 7,5: la onda se queda en la mitad.',
          hecho: 'La mitad de alta. ¿Y suena la mitad? No: solo un poco más flojo. Compara las dos.',
          pie: 'En blanco, la de antes.',
          antes: 'Oír la entera',
          ahora: 'Volver a la mitad'
        },
        decima: {
          titulo: 'La décima parte',
          nombre: 'el seno del oscilador 1',
          donde: 'Brilla el mismo mando, el nivel del seno.',
          raton: 'Sigue bajando el seno, hasta 4,3.',
          dedo: 'Sigue bajando el seno, hasta 4,3.',
          hecho: 'Casi una raya: la onda es diez veces más baja que al principio. Y se sigue oyendo.',
          pie: 'La blanca es la del principio.',
          dato: 'El oído abarca muchísimo. Es como una báscula que pesara igual de bien una pulga que un elefante.',
          antes: 'Oír la entera',
          ahora: 'Volver a la décima'
        },
        mando: {
          titulo: 'Un mando con truco',
          nombre: 'el seno del oscilador 1',
          donde: 'Brilla el mismo mando, el nivel del seno.',
          raton: 'Sube el seno poco a poco, hasta 9, y mira la onda. Al principio casi no crece; al final, de golpe.',
          dedo: 'Sube el seno poco a poco, hasta 9, y mira la onda. Al principio casi no crece; al final, de golpe.',
          hecho: 'El ojo ve un estirón, pero el oído nota que sube parejo. El mando está hecho a la medida del oído.',
          pie: 'Lo que mide la onda según giras. A mitad del mando es la décima parte.'
        },
        grave: {
          titulo: 'Igual de alta, más grave',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla el mando negro del oscilador 1, el de la frecuencia. El nivel lo he dejado yo en 7.',
          raton: 'He dejado el nivel en 7, y ahí se queda. Baja la frecuencia de 6 a 4,7.',
          dedo: 'He dejado el nivel en 7, y ahí se queda. Baja la frecuencia de 6 a 4,7.',
          hecho: 'La onda mide lo mismo, y suena mucho más floja. Son unos 60 hercios: en un móvil, ni se oye.',
          antes: 'Oír la de antes',
          ahora: 'Volver a la grave'
        },
        agudo: {
          titulo: 'Igual de alta, más aguda',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla otra vez la frecuencia del oscilador 1. La he subido yo hasta 7,5.',
          raton: 'La he subido yo hasta 7,5. Sigue tú hasta 8,5, con cuidado: va a pinchar.',
          dedo: 'La he subido yo hasta 7,5. Sigue tú hasta 8,5, con cuidado: va a pinchar.',
          hecho: 'Mide lo mismo que la grave, y se clava en el oído. Son 4000 hercios, y es ahí donde más fino oímos.',
          antes: 'Oír la grave',
          ahora: 'Volver a la aguda'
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
    'el-timbre': {
      titulo: 'De qué está hecho el timbre',
      portada: '¿Por qué una sierra suena más rica que un seno? Vas a fabricar un timbre sumando senos, y a oír cómo se funden.',
      montado: 'Cuatro osciladores vienen ya afinados y con sus pines. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Una nota, muchas dentro',
        texto: 'El timbre es eso: qué armónicos hay y con cuánta fuerza. Puedes ponerlos uno a uno, o coger una onda que ya los traiga y quitarle con un filtro.',
        dato: 'Un truco del manual de 1972 para adivinarlo a ojo: cuantas más esquinas tiene la onda, más duro suena.'
      },
      pasos: {
        uno: {
          titulo: 'Un seno solo',
          texto: 'Suena el oscilador 1: un seno, a 250 hercios. Es un sonido pelado, casi sin carácter. Vamos a vestirlo.',
          pie: 'La onda y, al lado, lo que lleva dentro: una sola frecuencia.'
        },
        segundo: {
          titulo: 'Ponle otro encima',
          nombre: 'el seno del oscilador 2',
          donde: 'Brilla en el oscilador 2, debajo del 1: es el nivel del seno.',
          raton: 'El oscilador 2 está afinado al doble, a 500 hercios. Sube su seno hasta 7,5.',
          dedo: 'El oscilador 2 está afinado al doble, a 500 hercios. Toca su seno y súbelo hasta 7,5.',
          hecho: 'La nota es la misma, un poco más clara. Y la onda ya no es redonda: es la suma de las dos.',
          pie: 'Dos senos sumados. El segundo, más flojo.',
          antes: 'Oír uno solo',
          ahora: 'Volver a los dos'
        },
        cuatro: {
          titulo: 'Y otros dos',
          nombre: ['el seno del oscilador 3', 'el seno del oscilador 4'],
          donde: ['Brilla en el oscilador 3: es el nivel del seno.', 'Brilla ahora en el oscilador 4: es el nivel del seno.'],
          raton: ['El 3 vibra tres veces más deprisa que el 1. Sube su seno hasta 6,7.', 'Y el 4, cuatro veces más. Sube su seno hasta 6.'],
          dedo: ['El 3 vibra tres veces más deprisa que el 1. Sube su seno hasta 6,7.', 'Y el 4, cuatro veces más. Sube su seno hasta 6.'],
          hecho: '¿Cuántas notas oyes? Hay cuatro, y parece una sola, más rica. Se funden porque van justo al doble, al triple y al cuádruple: son los armónicos.',
          pie: 'Cuatro armónicos, cada uno más flojo que el anterior.',
          antes: 'Oír el primero solo',
          ahora: 'Volver a los cuatro'
        },
        fuera: {
          titulo: 'Saca uno de su sitio',
          nombre: 'la frecuencia del oscilador 3',
          donde: 'Brilla el mando negro del oscilador 3, el de la frecuencia.',
          raton: 'Sube un poco la frecuencia del oscilador 3: de 6,991 a 7,1.',
          dedo: 'Sube un poco la frecuencia del oscilador 3: de 6,991 a 7,1.',
          hecho: 'Se ha roto el hechizo: ahora asoma otra nota, que no pega. Ya no va al triple, y el oído la aparta.',
          pie: 'En blanco, el que se ha salido de la fila.',
          antes: 'Oírlo en su sitio',
          ahora: 'Volver a sacarlo'
        },
        sierra: {
          titulo: 'Todos de una vez',
          nombre: 'la sierra del oscilador 1',
          donde: 'Brilla el mando de la sierra, en el oscilador 1. Los cuatro senos los he bajado yo.',
          raton: 'He bajado los cuatro senos. Sube la sierra del oscilador 1 hasta 7 o más.',
          dedo: 'He bajado los cuatro senos. Sube la sierra del oscilador 1 hasta 7 o más.',
          hecho: 'Una sola onda, y dentro van todos: los cuatro de antes y muchos más. Por eso suena tan rica.',
          pie: 'La fila sigue y sigue, mucho más allá del décimo.',
          antes: 'Oír los senos',
          ahora: 'Volver a la sierra'
        }
      }
    },
    'torcer-la-onda': {
      titulo: 'Torcer la onda',
      portada: 'Cada oscilador tiene dos mandos que deforman la onda: uno tuerce el seno y otro estrecha el pulso. La nota no cambia; el timbre, sí.',
      montado: 'El oscilador 1 viene ya sonando y conectado al osciloscopio. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Timbre sin filtros',
        texto: 'Torcer una onda es cambiarle los armónicos. En cuanto deja de ser simétrica aparecen los pares, y suena más áspera.',
        dato: 'El pulso también se puede estrechar solo, desde la matriz de control: con un oscilador lento, el timbre no para quieto.'
      },
      pasos: {
        simetria: {
          titulo: 'Tuerce el seno',
          nombre: 'la simetría del seno del oscilador 1',
          donde: 'Brilla en el oscilador 1: es SYMMETRY, la simetría del seno.',
          raton: 'SYMMETRY está en 5, justo en medio. Gírala hasta 6 y mira el osciloscopio.',
          dedo: 'SYMMETRY está en 5, justo en medio. Tócala, gírala hasta 6 y mira el osciloscopio.',
          hecho: 'Picos arriba y panzas abajo. Suena más zumbón y algo más flojo: el seno ya no está solo.',
          pie: 'Donde había una raya, ahora hay una fila.',
          antes: 'Oír el seno recto',
          ahora: 'Volver a torcerlo'
        },
        'al-reves': {
          titulo: 'Tuércelo al revés',
          nombre: 'la simetría del seno del oscilador 1',
          donde: 'Brilla el mismo mando, la simetría del seno.',
          raton: 'Gírala ahora al otro lado, hasta 4.',
          dedo: 'Gírala ahora al otro lado, hasta 4.',
          hecho: 'El dibujo está cabeza abajo, y suena igual. Compáralos: para el oído, son el mismo sonido.',
          pie: 'Boca abajo, pero con la misma fila al lado.',
          antes: 'Oír el de antes',
          ahora: 'Volver a este'
        },
        pulso: {
          titulo: 'Estrecha el pulso',
          nombre: 'la anchura del pulso del oscilador 1',
          donde: 'Brilla en el oscilador 1: es SHAPE, la anchura del pulso.',
          raton: 'He cambiado el seno por un pulso, con el mismo rato arriba que abajo. Baja su anchura, SHAPE, hasta 3,5.',
          dedo: 'He cambiado el seno por un pulso, con el mismo rato arriba que abajo. Baja su anchura, SHAPE, hasta 3,5.',
          hecho: 'Antes sonaba hueco y ahora suena nasal. Han entrado los armónicos pares, que no estaban.',
          pie: 'Más estrecho: están los pares, y otros se han quedado en nada.',
          antes: 'Oír el hueco',
          ahora: 'Volver al estrecho'
        },
        hilo: {
          titulo: 'Hasta que quede un hilo',
          nombre: 'la anchura del pulso del oscilador 1',
          donde: 'Brilla el mismo mando, la anchura del pulso.',
          raton: 'Sigue bajando, ahora muy despacio, hasta 2,7. Si llegas a 2,5 se calla.',
          dedo: 'Sigue bajando, ahora muy despacio, hasta 2,7. Si llegas a 2,5 se calla.',
          hecho: 'Un zumbido fino y flojo: apenas queda pulso. Un pelo más abajo desaparece del todo.',
          pie: 'Casi no hay onda, y todos los armónicos suenan casi igual.',
          antes: 'Oír el de antes',
          ahora: 'Volver al hilo'
        },
        jugar: {
          titulo: 'De un lado a otro',
          nombre: 'la anchura del pulso del oscilador 1',
          donde: 'Brilla el mismo mando, la anchura del pulso.',
          raton: 'Pasea la anchura entre 3 y 8, despacio, escuchando cómo cambia.',
          dedo: 'Pasea la anchura entre 3 y 8, despacio, escuchando cómo cambia.',
          hecho: 'En medio, hueco; a los lados, nasal, y en las puntas, un hilo. Todo eso, con un solo mando.'
        }
      }
    },
    'dos-osciladores': {
      titulo: 'Dos osciladores',
      portada: 'Dos notas casi iguales tiemblan. Ese temblor sirve para afinar de oído: cuando se para, están en su sitio. Vas a buscar el unísono, la octava y la quinta.',
      montado: 'Dos osciladores vienen ya con sus pines, y uno suena. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Afinar es parar el temblor',
        texto: 'Dos notas encajan cuando sus vibraciones van a pasos sencillos: una por una, dos por una, tres por cada dos. Si algo tiembla, falta poco.',
        dato: 'Dos osciladores sueltos nunca se quedan clavados del todo. El manual del Synthi lo avisa: siempre habrá batidos.'
      },
      pasos: {
        segundo: {
          titulo: 'Suma el segundo',
          nombre: 'el triángulo del oscilador 2',
          donde: 'Brilla en el oscilador 2: es el mando del triángulo.',
          raton: 'Suena el oscilador 1. El 2 está casi a la misma altura. Sube su triángulo hasta 7,6.',
          dedo: 'Suena el oscilador 1. El 2 está casi a la misma altura. Toca su triángulo y súbelo hasta 7,6.',
          hecho: 'Tiembla, ocho o nueve veces por segundo. Son los batidos: a ratos las dos ondas se ayudan, y a ratos se anulan.',
          pie: 'La suma de las dos: se hincha y se deshincha.',
          antes: 'Oír uno solo',
          ahora: 'Volver a los dos'
        },
        unisono: {
          titulo: 'Para el temblor',
          nombre: 'la frecuencia del oscilador 2',
          donde: 'Brilla el mando negro del oscilador 2, el de la frecuencia.',
          raton: 'Baja la frecuencia muy despacio, de 6,03 a 6. El temblor se irá frenando.',
          dedo: 'Baja la frecuencia muy despacio, de 6,03 a 6. El temblor se irá frenando.',
          hecho: 'Ya casi no late: están al unísono. Si se para del todo, puede quedarse fuerte o casi en nada, según dónde pille a las dos ondas.',
          antes: 'Oírlo temblar',
          ahora: 'Volver al unísono'
        },
        octava: {
          titulo: 'La octava',
          nombre: 'la frecuencia del oscilador 2',
          donde: 'Brilla otra vez la frecuencia del oscilador 2. Ahora suenan dos sierras, y la segunda la he subido yo.',
          raton: 'He puesto dos sierras, y la segunda, casi una octava más arriba. Súbela de 6,6 a 6,625, hasta que se quede quieta.',
          dedo: 'He puesto dos sierras, y la segunda, casi una octava más arriba. Súbela de 6,6 a 6,625, hasta que se quede quieta.',
          hecho: 'Quieta. Dos vibraciones por cada una: una octava. Encajan tanto que casi parece una sola nota.',
          pie: 'Por cada vuelta de la blanca, dos de la otra. Siempre vuelven a coincidir.',
          antes: 'Oírla desafinada',
          ahora: 'Volver a la octava'
        },
        quinta: {
          titulo: 'La quinta',
          nombre: 'la frecuencia del oscilador 2',
          donde: 'Brilla el mismo mando, la frecuencia del oscilador 2. La he bajado yo hasta 6,4.',
          raton: 'La he bajado hasta 6,4. Sigue muy despacio hasta 6,366: el batido es fino, escucha los agudos.',
          dedo: 'La he bajado hasta 6,4. Sigue muy despacio hasta 6,366: el batido es fino, escucha los agudos.',
          hecho: 'Tres vibraciones por cada dos: una quinta, como de do a sol. Se oyen dos notas, y se llevan muy bien.',
          pie: 'Dos vueltas de la blanca, tres de la otra, y vuelta a empezar.',
          antes: 'Oírla desafinada',
          ahora: 'Volver a la quinta'
        },
        jugar: {
          titulo: 'Busca más sitios',
          nombre: 'la frecuencia del oscilador 2',
          donde: 'Brilla el mismo mando, la frecuencia del oscilador 2.',
          raton: 'Baja despacio y busca dónde se vuelve a calmar. Hay uno en 6,26 y otro en 6,2.',
          dedo: 'Baja despacio y busca dónde se vuelve a calmar. Hay uno en 6,26 y otro en 6,2.',
          hecho: 'En 6,26 está la cuarta; en 6,2, la tercera. Entre medias, todo tiembla.'
        }
      }
    },
    'el-ruido': {
      titulo: 'El ruido',
      portada: 'Un sonido sin nota, porque las tiene todas a la vez. De ahí salen el viento, el mar y media batería.',
      montado: 'El ruido 1 y el canal 1 vienen ya subidos. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato más bien bajo.',
      fin: {
        titulo: 'Todo a la vez',
        texto: 'Una nota es una vibración que se repite; el ruido, una que no se repite nunca. Lo siguiente es darle nota con un filtro: está en «Ruido afinado».',
        dato: 'En los Synthi de 1972 había que esperar: el ruido tardaba de 10 a 30 segundos en calentarse.'
      },
      pasos: {
        pin: {
          titulo: 'Haz que se oiga',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de audio, a la izquierda del pupitre.',
          raton: 'Haz clic donde se cruzan la fila {fila} (ruido 1) y la columna {columna} (canal de salida 1).',
          dedo: 'Toca donde se cruzan la fila {fila} (ruido 1) y la columna {columna} (canal 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'Ruido. Intenta cantarlo: no hay por dónde cogerlo, no tiene nota.',
          dato: 'En el Synthi de Cuenca sale de un transistor puesto del revés. Lo que en otros aparatos es un defecto, aquí se amplifica.'
        },
        mirar: {
          titulo: 'Nunca se repite',
          texto: 'Mira el osciloscopio. Una nota dibuja siempre lo mismo; esto no para de cambiar. Ahora está en medio, con todas las alturas por igual: ruido blanco.',
          pie: 'La onda y, al lado, lo que lleva: de todo, y parejo.',
          dato: 'Se llama blanco por la luz: si juntas todos los colores, sale blanca.'
        },
        oscuro: {
          titulo: 'Oscurécelo',
          nombre: 'el color del ruido 1',
          donde: 'Brilla debajo de los osciladores, en el panel 3: es Colour, el color del ruido 1.',
          raton: 'Gira Colour a la izquierda, hasta el tope: casi todo el cambio está al final.',
          dedo: 'Toca Colour y gíralo a la izquierda, hasta el tope: casi todo el cambio está al final.',
          hecho: 'Un rugido, como una cascada lejana. Le faltan los agudos.',
          pie: 'Lo agudo, a la derecha, se queda en poco.',
          antes: 'Oír el blanco',
          ahora: 'Volver al oscuro'
        },
        claro: {
          titulo: 'Acláralo',
          nombre: 'el color del ruido 1',
          donde: 'Brilla el mismo mando, el color del ruido 1.',
          raton: 'Gira Colour a la derecha, hasta el otro tope.',
          dedo: 'Gira Colour a la derecha, hasta el otro tope.',
          hecho: 'Un siseo, como el vapor o una ese muy larga. Ahora le faltan los graves.',
          pie: 'Ahora lo que falta está a la izquierda, en lo grave.',
          antes: 'Oír el blanco',
          ahora: 'Volver al claro'
        },
        olas: {
          titulo: 'Haz olas',
          nombre: 'el nivel del ruido 1',
          donde: 'Brilla Level, el nivel del ruido 1. El color lo he puesto yo otra vez oscuro.',
          raton: 'Lo he vuelto a oscurecer. Baja Level hasta 5 y súbelo otra vez, muy despacio.',
          dedo: 'Lo he vuelto a oscurecer. Baja Level hasta 5 y súbelo otra vez, muy despacio.',
          hecho: 'El mar, con un solo mando. Un oscilador lento puede hacerlo por ti mientras descansas.'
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
    'quitar-graves': {
      titulo: 'Quitar graves',
      portada: 'El filtro paso alto se lleva lo grave y deja lo agudo. Y con uno de cada, seguidos, te quedas con lo de en medio.',
      montado: 'El oscilador 1 viene ya con su sierra, y el canal 1, encendido. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Una rendija para el sonido',
        texto: 'Uno quita por abajo y otro por arriba: lo que queda es una banda. Falta el otro mando de los filtros, Response, que hace algo muy distinto. Está en «La resonancia».'
      },
      pasos: {
        filtro: {
          titulo: 'El filtro paso alto',
          texto: 'Hay cuatro, a la derecha de los paso bajo: este es el 1. Lo tengo con la frecuencia muy abajo, así que todavía lo deja pasar todo.',
          pie: 'Las rayas, los armónicos de una sierra. La curva, lo que el filtro deja pasar.'
        },
        pines: {
          titulo: 'Pasa la sierra por él',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de audio, a la izquierda del pupitre.', 'Brilla otra vez en la matriz de audio, más abajo: es la fila del filtro.'],
          raton: ['Primero, la entrada. Haz clic donde se cruzan la fila {fila} (oscilador 1, seno y sierra) y la columna {columna} (filtro paso alto 1).', 'Y ahora, la salida: la fila {fila} (filtro paso alto 1) con la columna {columna} (canal de salida 1).'],
          dedo: ['Primero, la entrada. Toca donde se cruzan la fila {fila} (oscilador 1) y la columna {columna} (paso alto 1): el primer toque lo señala y el segundo pone el pin.', 'Y ahora, la salida: la fila {fila} (paso alto 1) con la columna {columna} (canal 1).'],
          hecho: 'La sierra, entera. El filtro está puesto, pero no quita nada todavía.'
        },
        subir: {
          titulo: 'Llévate los graves',
          nombre: 'la frecuencia del filtro paso alto 1',
          donde: 'Brilla arriba, en el panel 1: es la frecuencia del paso alto 1, el quinto filtro de la fila.',
          raton: 'Aquí, la frecuencia dice desde dónde deja pasar. Súbela despacio, de 2 a un poco más de 5: hasta el 4 no se nota.',
          dedo: 'Aquí, la frecuencia dice desde dónde deja pasar. Toca el mando y súbelo despacio, de 2 a un poco más de 5: hasta el 4 no se nota.',
          hecho: 'Se ha quedado delgado, como por un altavoz pequeño. Y fíjate: la nota es la misma, aunque el filtro casi se ha llevado su primer armónico, el que le da nombre.',
          pie: 'La primera raya ya no está, y sigues oyendo la nota: el oído la deduce de las demás.',
          antes: 'Oírlo entero',
          ahora: 'Volver a quitarlos'
        },
        encadenar: {
          titulo: 'Un filtro detrás de otro',
          nombre: ['el pin que sobra, fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de audio: es el pin que va del filtro al canal.', 'Brilla en la misma fila, a la izquierda.', 'Brilla en la matriz de audio, en la fila del otro filtro.'],
          raton: ['Primero suelta la salida: haz clic en el pin de la fila {fila}, columna {columna}, para quitarlo.', 'Ahora mete el paso alto en el paso bajo: fila {fila} (paso alto 1), columna {columna} (paso bajo 1).', 'Y saca el paso bajo al canal: fila {fila} (paso bajo 1), columna {columna} (canal de salida 1).'],
          dedo: ['Primero suelta la salida: toca dos veces el pin de la fila {fila}, columna {columna}, para quitarlo.', 'Ahora mete el paso alto en el paso bajo: fila {fila} (paso alto 1), columna {columna} (paso bajo 1).', 'Y saca el paso bajo al canal: fila {fila} (paso bajo 1), columna {columna} (canal 1).'],
          hecho: 'Suena igual que antes: el segundo filtro está abierto del todo. Pero ahora la sierra pasa por los dos.'
        },
        banda: {
          titulo: 'Quédate con lo de en medio',
          nombre: 'la frecuencia del filtro paso bajo 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es la frecuencia del paso bajo 1.',
          raton: 'Baja la frecuencia del paso bajo, de 10 a un poco más de 5. Por debajo de 7 empieza a notarse.',
          dedo: 'Toca el mando y baja la frecuencia del paso bajo, de 10 a un poco más de 5. Por debajo de 7 empieza a notarse.',
          hecho: 'Ni graves ni agudos: solo una rendija. Suena lejos, y más flojo: queda menos sonido.',
          pie: 'Un filtro recorta por la izquierda y el otro por la derecha.',
          dato: 'El manual avisa: si todo el sonido cae donde el filtro no deja pasar, no oirás nada. Pasa a menudo, y no es una avería.',
          antes: 'Oírlo abierto',
          ahora: 'Volver a la rendija'
        },
        jugar: {
          titulo: 'Abre la rendija',
          nombre: 'la frecuencia del filtro paso alto 1',
          donde: 'Es la frecuencia del paso alto 1, la de antes.',
          raton: 'Mueve el borde de abajo: baja y sube la frecuencia del paso alto. Al bajar vuelve el cuerpo; al subir, la rendija se cierra.',
          dedo: 'Mueve el borde de abajo: baja y sube la frecuencia del paso alto. Al bajar vuelve el cuerpo; al subir, la rendija se cierra.',
          hecho: 'Con dos mandos eliges dónde empieza y dónde acaba lo que se oye.'
        }
      }
    },
    resonancia: {
      titulo: 'La resonancia',
      portada: 'Los filtros tienen otro mando, Response, que levanta lo que está justo en el corte. Y si te pasas, el filtro canta solo.',
      montado: 'Una sierra grave pasa ya por el filtro 1 y sale por el canal 1. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Ocho osciladores más',
        texto: 'Un filtro quita, realza y, si quieres, suena. Los ocho del Synthi saben hacerlo. Justo antes de que cante es cuando mejor separa un sonido: lo aprovecha «Buscar los armónicos».'
      },
      pasos: {
        realzar: {
          titulo: 'Sube Response',
          nombre: 'Response del filtro 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es Response, debajo de la frecuencia del filtro 1.',
          raton: 'Sube Response despacio, de 0 a casi 3, y escucha qué asoma. Para antes de llegar al 3.',
          dedo: 'Toca el mando y sube Response despacio, de 0 a casi 3, y escucha qué asoma. Para antes de llegar al 3.',
          hecho: 'Asoma un silbido por encima de la nota: es el armónico que cae justo en el corte. Lo demás ha bajado.',
          pie: 'La curva ya no es una cuesta: tiene un pico en el corte, y a su lado todo queda más bajo.',
          antes: 'Oírlo sin Response',
          ahora: 'Volver a subirlo'
        },
        barrer: {
          titulo: 'Pasea el pico',
          nombre: 'la frecuencia del filtro 1',
          donde: 'Brilla el mando de encima, la frecuencia del filtro 1.',
          raton: 'Mueve la frecuencia arriba y abajo, entre 4 y 6. Ahora no solo abre y cierra: lleva el pico de un sitio a otro.',
          dedo: 'Mueve la frecuencia arriba y abajo, entre 4 y 6. Ahora no solo abre y cierra: lleva el pico de un sitio a otro.',
          hecho: 'Ese «uau» es el sonido de sintetizador por excelencia: un filtro que se mueve con la resonancia subida.'
        },
        'canta-solo': {
          titulo: 'Quítale la sierra',
          nombre: ['el pin que sobra, fila {fila}, columna {columna}', 'Response del filtro 1'],
          donde: ['Brilla en la matriz de audio: es el pin que mete la sierra en el filtro.', 'Vuelve al filtro 1: brilla Response.'],
          raton: ['He dejado la frecuencia del filtro en 4. Ahora quita el pin de la fila {fila}, columna {columna}, y al filtro no le entrará nada.', 'Silencio, claro. Ahora sube Response hasta el 5: pasado el 3, escucha.'],
          dedo: ['He dejado la frecuencia del filtro en 4. Ahora toca dos veces el pin de la fila {fila}, columna {columna}, para quitarlo: al filtro no le entrará nada.', 'Silencio, claro. Ahora sube Response hasta el 5: pasado el 3, escucha.'],
          hecho: 'No entra nada, y suena. El filtro se realimenta tanto que oscila solo.',
          pie: 'Lo que canta es un seno: un solo armónico.',
          dato: 'Según el manual, el seno de los filtros paso bajo es más puro que el de los osciladores 1 a 6.'
        },
        'pin-teclado': {
          titulo: 'Dale el teclado',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en el pupitre, a la derecha: es la matriz de control.',
          raton: 'La frecuencia del filtro es ahora su nota. Que la mande el teclado: haz clic donde se cruzan la fila {fila} (teclado de arriba, altura) y la columna {columna} (frecuencia del filtro paso bajo 1).',
          dedo: 'La frecuencia del filtro es ahora su nota. Que la mande el teclado: toca donde se cruzan la fila {fila} (teclado de arriba, altura) y la columna {columna} (frecuencia del filtro 1). El primer toque lo señala y el segundo pone el pin.',
          hecho: 'Ha saltado a la nota que guardaba el teclado: el filtro ya le hace caso.'
        },
        tocar: {
          titulo: 'Toca el filtro',
          nombre: 'el teclado de arriba',
          donde: 'Brilla el teclado de arriba, delante del Synthi.',
          raton: 'Toca cuatro teclas distintas, las que quieras.',
          dedo: 'Toca cuatro teclas distintas, las que quieras.',
          hecho: 'Una melodía sin ningún oscilador: la toca un filtro. Y afinada, octava por octava.'
        }
      }
    },
    'buscar-armonicos': {
      titulo: 'Buscar los armónicos',
      portada: 'Una nota lleva muchas dentro. Con la resonancia a punto, el filtro es una lupa: la vas a pasar por una sierra y a oír sus armónicos de uno en uno.',
      montado: 'Una sierra grave, y floja, entra ya en el filtro 1, y del filtro sale al canal 1. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Si puedes, ponte auriculares: se oye mucho mejor.',
      fin: {
        titulo: 'Has abierto una nota',
        texto: 'Todos los armónicos en la sierra; solo los impares en el pulso. Lo que en «Las cuatro ondas» eran rayas de un dibujo, ahora lo has oído. Prueba con cualquier otro sonido.',
        dato: 'Hermann von Helmholtz ya lo hacía en el siglo XIX, sin electricidad: con recipientes huecos, cada uno afinado a una sola nota.'
      },
      pasos: {
        afilar: {
          titulo: 'Afila el filtro',
          nombre: 'Response del filtro 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es Response, en el filtro 1.',
          raton: 'Sube Response hasta el 3: lo más que se puede sin que el filtro cante solo.',
          dedo: 'Toca el mando y sube Response hasta el 3: lo más que se puede sin que el filtro cante solo.',
          hecho: 'El filtro está puesto en el primer armónico, el de la nota, y casi no deja oír otra cosa. La sierra ya parece un seno.',
          pie: 'El filtro solo agranda una raya: ahora, la primera.'
        },
        barrer: {
          titulo: 'Sube despacio',
          nombre: 'la frecuencia del filtro 1',
          donde: 'Brilla la frecuencia del filtro 1, el mando de encima.',
          raton: 'Sube la frecuencia muy despacio, de 3,75 a 5, y escucha.',
          dedo: 'Sube la frecuencia muy despacio, de 3,75 a 5, y escucha.',
          hecho: 'No sube liso: van saliendo notas sueltas, una tras otra, como en una corneta. Son los armónicos.',
          dato: 'De uno al siguiente hay una octava, una quinta, una cuarta, una tercera… Cada vez más juntos.'
        },
        quinto: {
          titulo: 'Quédate en el quinto',
          nombre: 'la frecuencia del filtro 1',
          donde: 'Es el mismo mando, la frecuencia del filtro 1.',
          raton: 'Busca el quinto: está en 4,72. Muévelo muy poco, hasta donde más suene.',
          dedo: 'Busca el quinto: está en 4,72. Muévelo muy poco, hasta donde más suene.',
          hecho: 'Ese es: dos octavas y una tercera por encima de la nota. Compáralo con la sierra sin afilar: el quinto está ahí, pero no lo distingues.',
          pie: 'La quinta raya, por encima de todas las demás.',
          antes: 'Oírlo sin afilar',
          ahora: 'Volver al quinto'
        },
        pulso: {
          titulo: 'Cambia de onda',
          nombre: ['el nivel de la sierra del oscilador 1', 'el nivel del pulso del oscilador 1'],
          donde: ['Brilla en el oscilador 1, en el panel 3: es la sierra.', 'Brilla otro mando del oscilador 1: el pulso.'],
          raton: ['Baja la sierra hasta cero.', 'Y sube el pulso hasta 6.'],
          dedo: ['Baja la sierra hasta cero.', 'Y sube el pulso hasta 6.'],
          hecho: 'El quinto sigue sonando: el pulso también lo tiene. ¿Y el cuarto?'
        },
        cuarto: {
          titulo: 'Busca el cuarto',
          nombre: 'la frecuencia del filtro 1',
          donde: 'Vuelve al filtro 1: brilla su frecuencia.',
          raton: 'El cuarto está en 4,58. Baja hasta ahí, poco a poco.',
          dedo: 'El cuarto está en 4,58. Baja hasta ahí, poco a poco.',
          hecho: 'Ahí no hay nada: solo se oye de fondo la nota. A un pulso como este le faltan todos los pares.',
          pie: 'El filtro señala un hueco: el pulso solo tiene la primera raya, la tercera, la quinta…',
          antes: 'Oír el quinto',
          ahora: 'Volver al hueco'
        }
      }
    },
    'ruido-afinado': {
      titulo: 'Ruido afinado',
      portada: 'El ruido no tiene nota. Pero un filtro a punto de cantar se la da: sale algo entre el viento y un silbido, y se puede tocar.',
      montado: 'El ruido 1 y el filtro 1 vienen ya subidos, y el canal 1, encendido. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Entre el ruido y la nota',
        texto: 'Con un solo mando has ido del viento al silbido. El manual habla de cantar entre dientes, de locomotoras de vapor y de vendavales: todos salen de aquí.',
        dato: 'Y propone algo más: que las notas resbalen de una a otra. Lo tienes en «Deslizar las notas».'
      },
      pasos: {
        pines: {
          titulo: 'El ruido, al filtro',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de audio, a la izquierda del pupitre.', 'Brilla otra vez en la matriz de audio: es la fila del filtro.'],
          raton: ['Haz clic donde se cruzan la fila {fila} (ruido 1) y la columna {columna} (filtro paso bajo 1).', 'Y del filtro al canal: fila {fila} (filtro paso bajo 1), columna {columna} (canal de salida 1).'],
          dedo: ['Toca donde se cruzan la fila {fila} (ruido 1) y la columna {columna} (filtro 1): el primer toque lo señala y el segundo pone el pin.', 'Y del filtro al canal: fila {fila} (filtro 1), columna {columna} (canal 1).'],
          hecho: 'Un ruido oscuro, sin nota: el filtro ya le ha quitado los agudos.'
        },
        viento: {
          titulo: 'Haz viento',
          nombre: 'la frecuencia del filtro 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es la frecuencia del filtro 1.',
          raton: 'Sube y baja la frecuencia despacio, entre 4 y 6.',
          dedo: 'Sube y baja la frecuencia despacio, entre 4 y 6.',
          hecho: 'Viento, u olas. Se oye subir y bajar, pero no podrías cantarlo: no hay nota.',
          pie: 'El ruido lo tiene todo, muy junto. El filtro solo le quita lo de arriba.'
        },
        silbar: {
          titulo: 'Al borde de cantar',
          nombre: 'Response del filtro 1',
          donde: 'Brilla Response, debajo de la frecuencia del filtro 1.',
          raton: 'He dejado la frecuencia en 4. Sube Response despacio hasta un poco más de 3, y párate en cuanto oigas asomar una nota.',
          dedo: 'He dejado la frecuencia en 4. Toca Response y súbelo despacio hasta un poco más de 3. Párate en cuanto oigas asomar una nota.',
          hecho: 'Ya hay nota, con aire alrededor, como quien silba flojo. Un poco más, y el filtro cantaría solo.',
          pie: 'Del ruido solo queda lo que cae en el pico.',
          antes: 'Oírlo sin Response',
          ahora: 'Volver a silbar'
        },
        'pin-teclado': {
          titulo: 'Que lo mande el teclado',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en el pupitre, a la derecha: es la matriz de control.',
          raton: 'Haz clic donde se cruzan la fila {fila} (teclado de arriba, altura) y la columna {columna} (frecuencia del filtro paso bajo 1).',
          dedo: 'Toca donde se cruzan la fila {fila} (teclado de arriba, altura) y la columna {columna} (frecuencia del filtro 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'El silbido ha saltado a la nota que guardaba el teclado.'
        },
        tocar: {
          titulo: 'Toca con aire',
          nombre: 'el teclado de arriba',
          donde: 'Brilla el teclado de arriba, delante del Synthi.',
          raton: 'Toca cuatro teclas distintas, sin prisa.',
          dedo: 'Toca cuatro teclas distintas, sin prisa.',
          hecho: 'Una melodía hecha de ruido. Está afinada, pero tiembla un poco, como todo lo que se sopla.'
        },
        jugar: {
          titulo: 'Más aire, más nota',
          nombre: 'Response del filtro 1',
          donde: 'Vuelve al filtro 1: brilla Response.',
          raton: 'Mueve Response alrededor del 3. Por debajo, más aire; por encima, más nota.',
          dedo: 'Mueve Response alrededor del 3. Por debajo, más aire; por encima, más nota.',
          hecho: 'Entre un viento y un silbido hay menos de una división del mando. Ahí está todo el juego.'
        }
      }
    },
    'banco-de-octavas': {
      titulo: 'El banco de octavas',
      portada: 'Ocho filtros en uno, cada uno con su trozo del sonido y su mando. No barre como los otros: da color. Y con una sola banda, una sierra casi dice una vocal.',
      montado: 'El oscilador 1 viene ya con una sierra grave, y el canal 1, encendido. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Un color que no se mueve',
        texto: 'Los otros filtros los puede mover un teclado o un oscilador; este, solo tu mano. Por eso sirve para lo contrario: dar a todo lo que pasa un mismo color, como la caja de un violín.',
        dato: 'El manual le ve otro uso: arreglar una mala señal. Un zumbido que no se mueve se quita bajando su octava.'
      },
      pasos: {
        banco: {
          titulo: 'Ocho mandos, ocho octavas',
          texto: 'Está en el panel 2. Cada mando es una octava, de lo más grave a lo más agudo. Están los ocho a tope, así que ahora mismo pasa todo.',
          pie: 'Una columna por mando: lo que deja pasar de cada octava.'
        },
        pines: {
          titulo: 'Pasa la sierra por él',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de audio, a la izquierda del pupitre.', 'Brilla otra vez en la matriz de audio: es la fila del banco.'],
          raton: ['Haz clic donde se cruzan la fila {fila} (oscilador 1, seno y sierra) y la columna {columna} (banco de octavas).', 'Y del banco al canal: fila {fila} (banco de octavas), columna {columna} (canal de salida 1).'],
          dedo: ['Toca donde se cruzan la fila {fila} (oscilador 1) y la columna {columna} (banco de octavas): el primer toque lo señala y el segundo pone el pin.', 'Y del banco al canal: fila {fila} (banco de octavas), columna {columna} (canal 1).'],
          hecho: 'La sierra, casi como es, y más fuerte: el banco la sube, porque luego se le va a quitar mucho.'
        },
        'sin-graves': {
          titulo: 'Fuera las tres primeras',
          nombre: ['el primer mando del banco', 'el segundo mando del banco', 'el tercer mando del banco'],
          donde: ['Brilla en el panel 2, en el banco de octavas: es el primer mando.', 'El de al lado, el segundo.', 'Y el tercero.'],
          raton: ['Baja a cero el primer mando. No notarás casi nada: por ahí no hay nota tan grave.', 'Ahora el segundo: ahí está la nota.', 'Y el tercero, su octava.'],
          dedo: ['Toca el primer mando y bájalo a cero. No notarás casi nada: por ahí no hay nota tan grave.', 'Ahora el segundo: ahí está la nota.', 'Y el tercero, su octava.'],
          hecho: 'La sierra ha perdido el cuerpo. La nota sigue siendo la misma.',
          pie: 'Las tres octavas graves, cerradas.',
          antes: 'Oírlo entero',
          ahora: 'Volver a quitarlas'
        },
        'una-sola': {
          titulo: 'Deja solo una',
          nombre: ['el cuarto mando del banco', 'el sexto mando del banco', 'el séptimo mando del banco', 'el octavo mando del banco'],
          donde: ['Brilla en el banco de octavas: es el cuarto.', 'Brilla el sexto: el quinto se queda como está.', 'Brilla el séptimo.', 'Y el último.'],
          raton: ['Baja a cero el cuarto.', 'Sáltate el quinto y baja el sexto.', 'Baja el séptimo.', 'Y el octavo.'],
          dedo: ['Baja a cero el cuarto.', 'Sáltate el quinto y baja el sexto.', 'Baja el séptimo.', 'Y el octavo.'],
          hecho: 'Solo queda la quinta octava. ¿No suena casi a una «a»? Al hablar pasa algo así: la garganta hace una nota, y la boca deja pasar unos trozos más que otros.',
          pie: 'Una sola octava abierta, la quinta.',
          antes: 'Oírlo con más',
          ahora: 'Volver a una sola'
        },
        'mover-la-nota': {
          titulo: 'Cambia de nota',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla en el panel 3, en el oscilador 1: su mando negro, el de la frecuencia.',
          raton: 'Mueve la frecuencia del oscilador arriba y abajo, y fíjate en qué cambia y qué no.',
          dedo: 'Toca el mando y mueve la frecuencia del oscilador arriba y abajo. Fíjate en qué cambia y qué no.',
          hecho: 'Cambia la nota, pero la «boca» es la misma: lo que el banco deja pasar no se mueve con ella.'
        },
        'otra-vocal': {
          titulo: 'Otra vocal',
          nombre: ['el quinto mando del banco', 'el tercer mando del banco'],
          donde: ['Vuelve al banco de octavas, en el panel 2: brilla el quinto.', 'Y ahora, el tercero.'],
          raton: ['Cierra la quinta octava.', 'Y abre la tercera hasta arriba.'],
          dedo: ['Cierra la quinta octava.', 'Y abre la tercera hasta arriba.'],
          hecho: 'Más cerrada y oscura: casi una «u». Compáralas, y prueba con otras octavas, o con dos a la vez.',
          pie: 'Ahora, solo la tercera.',
          antes: 'Oír la de antes',
          ahora: 'Volver a esta'
        }
      }
    },
    'de-un-pitido-a-una-nota': {
      titulo: 'De un pitido a una nota',
      portada: 'Un oscilador encendido no toca notas: pita, y no para nunca. Una envolvente le da un principio y un final.',
      montado: 'El oscilador 1 va directo al canal 1 y ya suena. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Eso es una envolvente',
        texto: 'Es una mano en el volumen: lo abre cuando se lo mandas y lo cierra después. El Synthi 100 tiene tres. Cómo abre y cómo cierra lo deciden cuatro mandos: «Ataque, caída, sostenido y extinción».'
      },
      pasos: {
        pitido: {
          titulo: 'Un sonido sin final',
          texto: 'Suena siempre igual: ni empieza ni acaba. Lo va a arreglar la envolvente 1, que brilla: el sonido pasa por dentro, y ella le sube y le baja el volumen.',
          pie: 'Debajo, lo que se tiene pulsado. Encima, el volumen: sube, baja un poco, se queda y se apaga.',
          dato: 'Peter Grogono lo contaba así en 1972: la música está hecha casi por completo de sonidos que empiezan y acaban.'
        },
        desviar: {
          titulo: 'Que pase por la envolvente',
          nombre: ['el pin que sobra, fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de audio, a la izquierda del pupitre.', 'Brilla otro agujero de la misma matriz.', 'Y queda uno, el de salida.'],
          raton: [
            'Quita el pin que lleva el oscilador al canal: haz clic en él (fila {fila}, columna {columna}).',
            'Mete el oscilador en la envolvente: haz clic donde se cruzan la fila {fila} (oscilador 1) y la columna {columna} (envolvente 1).',
            'Y sácala por el canal 1: fila {fila} (envolvente 1), columna {columna} (canal 1).'
          ],
          dedo: [
            'Quita el pin que lleva el oscilador al canal: toca dos veces el de la fila {fila}, columna {columna}.',
            'Mete el oscilador en la envolvente: toca donde se cruzan la fila {fila} (oscilador 1) y la columna {columna} (envolvente 1). El primer toque lo señala y el segundo pone el pin.',
            'Y sácala por el canal 1: fila {fila} (envolvente 1), columna {columna} (canal 1).'
          ],
          hecho: 'Silencio. El oscilador sigue pitando, pero la envolvente está cerrada y no lo deja pasar.'
        },
        pulsar: {
          titulo: 'Ábrela a mano',
          nombre: 'el pulsador de la envolvente 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.',
          raton: 'Pulsa tres veces el botón negro. Unas, un instante; otras, mantenlo.',
          dedo: 'Pulsa tres veces el botón negro. Unas, un instante; otras, mantenlo.',
          hecho: 'Ya son notas: duran lo que dura tu dedo. El piloto rojo se enciende mientras la envolvente está abierta.',
          pie: 'Suena lo que pulsas, ni más ni menos.'
        },
        apagarse: {
          titulo: 'Que no se corte',
          nombre: ['Release de la envolvente 1', 'el pulsador de la envolvente 1'],
          donde: ['Brilla en la envolvente 1: es Release, lo que tarda en apagarse.', 'Brilla otra vez el pulsador negro.'],
          raton: ['Sube Release de 4 a casi 7.', 'Pulsa el botón, suéltalo y escucha cómo acaba.'],
          dedo: ['Toca el mando y sube Release de 4 a casi 7.', 'Pulsa el botón, suéltalo y escucha cómo acaba.'],
          hecho: 'Ahora la nota se va apagando después de soltar, como una campana o como en una sala grande.',
          pie: 'En blanco, lo que suena después de soltar.'
        },
        'otra-altura': {
          titulo: 'La misma, en otra nota',
          nombre: ['la frecuencia del oscilador 1', 'el pulsador de la envolvente 1'],
          donde: ['Brilla en el panel 3, arriba: es la frecuencia del oscilador 1.', 'Vuelve al panel 1, al pulsador negro.'],
          raton: ['Cambia la nota: sube o baja un buen trozo la frecuencia. Aún no la oirás.', 'Y ahora pulsa dos veces.'],
          dedo: ['Cambia la nota: toca el mando y sube o baja un buen trozo la frecuencia. Aún no la oirás.', 'Y ahora pulsa dos veces.'],
          hecho: 'La envolvente no sabe de notas: hace lo mismo con cualquier sonido que pase por ella.'
        }
      }
    },
    'los-cuatro-tiempos': {
      titulo: 'Ataque, caída, sostenido y extinción',
      portada: 'Con el mismo sonido y cuatro mandos vas a hacer un golpe, una cuerda pulsada, un soplo y un arco. Lo que cambia es solo cómo empieza y cómo acaba.',
      montado: 'Una sierra pasa por la envolvente 1, cerrada: no suena hasta que pulses. Lo tuyo se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Cuatro instrumentos, un oscilador',
        texto: 'Reconocemos un instrumento sobre todo por cómo empieza y cómo se apaga. Queda un quinto mando, Delay, el tiempo de antes: «El retardo».'
      },
      pasos: {
        cuatro: {
          titulo: 'Los cuatro mandos',
          texto: 'Attack, lo que tarda en subir. Decay, en bajar. Sustain, dónde se queda mientras pulsas. Release, lo que tarda en apagarse.',
          pie: 'Sube, cae, se queda mientras se pulsa y, al soltar, se apaga.'
        },
        golpe: {
          titulo: 'Un golpe',
          nombre: ['Sustain de la envolvente 1', 'el pulsador de la envolvente 1'],
          donde: ['Brilla en el panel 1, arriba a la izquierda: es Sustain, de la envolvente 1.', 'Brilla el pulsador negro de la envolvente 1, el que pone GATE.'],
          raton: ['Está a 10: mientras pulsas, suena entero. Bájalo a 0, que no se quede en ningún sitio.', 'Mantén pulsado el botón negro un segundo entero.'],
          dedo: ['Está a 10: mientras pulsas, suena entero. Toca el mando y bájalo a 0, que no se quede en ningún sitio.', 'Mantén pulsado el botón negro un segundo entero.'],
          hecho: 'Un golpe corto, y silencio, aunque sigas pulsando. Sube de golpe, cae, y no tiene dónde quedarse.',
          pie: 'En blanco, la caída. Se acaba mucho antes de soltar.'
        },
        cuerda: {
          titulo: 'Una cuerda pulsada',
          nombre: ['Decay de la envolvente 1', 'el pulsador de la envolvente 1'],
          donde: ['Brilla Decay, lo que tarda en caer.', 'Brilla otra vez el pulsador negro.'],
          raton: ['Alarga la caída: sube Decay de 5 a 7.', 'Mantén pulsado el botón un segundo, o más.'],
          dedo: ['Alarga la caída: toca Decay y súbelo de 5 a 7.', 'Mantén pulsado el botón un segundo, o más.'],
          hecho: 'Una cuerda de guitarra o de clave: se ataca de golpe y se va apagando ella sola.',
          pie: 'El mismo golpe, con la caída más larga.',
          dato: 'De 5 a 7 parece poco, pero cada raya multiplica el tiempo casi por tres.'
        },
        sostener: {
          titulo: 'Que se quede',
          nombre: ['Sustain de la envolvente 1', 'el pulsador de la envolvente 1'],
          donde: ['Brilla otra vez Sustain.', 'Brilla el pulsador negro.'],
          raton: ['He acortado un poco la caída. Sube ahora Sustain a casi 6, para que tenga dónde quedarse.', 'Mantén pulsado un segundo y medio, y suelta.'],
          dedo: ['He acortado un poco la caída. Toca Sustain y súbelo a casi 6, para que tenga dónde quedarse.', 'Mantén pulsado un segundo y medio, y suelta.'],
          hecho: 'Ataca fuerte, baja y se queda más flojo, hasta que sueltas. Eso ya no lo hace una cuerda pulsada: alguien sigue empujando.',
          pie: 'En blanco, lo que se sostiene: dura lo que se pulse.',
          dato: 'Casi todo el recorrido de Sustain está entre 4 y 6: por debajo apenas se oye, y desde poco más de 6 no baja nada.'
        },
        soplo: {
          titulo: 'Un soplo',
          nombre: ['Attack de la envolvente 1', 'el pulsador de la envolvente 1'],
          donde: ['Brilla Attack, lo que tarda en subir.', 'Brilla el pulsador negro.'],
          raton: ['Hasta ahora todo empezaba de golpe. Sube Attack de 0 a 6.', 'Mantén pulsado un segundo.'],
          dedo: ['Hasta ahora todo empezaba de golpe. Toca Attack y súbelo de 0 a 6.', 'Mantén pulsado un segundo.'],
          hecho: 'Ya no hay golpe: llega, como el aire que tarda en llenar un tubo.',
          pie: 'En blanco, el ataque: una cuesta donde antes había una pared.',
          antes: 'Con el ataque de antes',
          ahora: 'Volver al soplo'
        },
        arco: {
          titulo: 'Un arco',
          nombre: ['Attack de la envolvente 1', 'Release de la envolvente 1', 'el pulsador de la envolvente 1'],
          donde: ['Brilla otra vez Attack.', 'Brilla Release, lo que tarda en apagarse al soltar.', 'Brilla el pulsador negro.'],
          raton: ['Un ataque más perezoso: sube Attack a 6 y medio, o un poco más.', 'Y que no se corte al soltar: sube Release de 3 a casi 7.', 'Mantén pulsado un segundo y medio, suelta y espera.'],
          dedo: ['Un ataque más perezoso: toca Attack y súbelo a 6 y medio, o un poco más.', 'Y que no se corte al soltar: sube Release de 3 a casi 7.', 'Mantén pulsado un segundo y medio, suelta y espera.'],
          hecho: 'Crece y se va despacio, como con un arco. ¿Y la cuerda pulsada?',
          pie: 'En blanco, la extinción: lo que suena después de soltar.',
          antes: 'Volver a la cuerda pulsada',
          ahora: 'Volver al arco'
        }
      }
    },
    'el-retardo': {
      titulo: 'El retardo',
      portada: 'Una envolvente puede esperar antes de empezar. Con tres que esperan distinto, un solo disparo toca tres notas seguidas.',
      montado: 'Tres osciladores (do, sol y do agudo), cada uno por su envolvente. El oscilador 10, muy lento, dispara la primera. Lo tuyo se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Una orden, tres respuestas',
        texto: 'Así se hacen los sonidos que entran por turnos: un golpe y detrás su cola, o un arpegio entero con un solo dedo. Las envolventes todavía saben otra cosa: «La que se repite sola».'
      },
      pasos: {
        llamador: {
          titulo: 'Quien llama a la puerta',
          texto: 'Lo que se repite es la envolvente 1. No la pulsa nadie: la dispara el oscilador 10, tan lento que no se oye. Da un voltaje durante algo más de un segundo, lo quita otro tanto, y vuelta a empezar.'
        },
        'a-la-vez': {
          titulo: 'Llama también a la segunda',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, a la derecha del pupitre.',
          raton: 'Haz clic donde se cruzan la fila {fila} (oscilador 10, pulso) y la columna {columna} (disparo de la envolvente 2).',
          dedo: 'Toca donde se cruzan la fila {fila} (oscilador 10, pulso) y la columna {columna} (disparo de la envolvente 2): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'Do y sol a la vez: las dos envolventes reciben la misma orden y salen juntas.',
          pie: 'Debajo, las llamadas del oscilador 10. Encima, las dos envolventes.'
        },
        detras: {
          titulo: 'Que la segunda espere',
          nombre: 'Delay de la envolvente 2',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es Delay, de la envolvente 2.',
          raton: 'Sube Delay despacio hasta algo más de 0,8. Hasta 0,6 no notarás nada: el mando empieza ahí.',
          dedo: 'Toca Delay y súbelo despacio hasta algo más de 0,8. Hasta 0,6 no notarás nada: el mando empieza ahí.',
          hecho: 'Ahora el sol entra detrás del do. La orden les llega a la vez, pero la segunda cuenta antes de empezar.',
          pie: 'La segunda sale más tarde, y por lo demás es igual.',
          antes: 'Las dos a la vez',
          ahora: 'Una detrás de otra',
          dato: 'Cada raya de Delay es algo más de segundo y medio. A 10 esperaría quince segundos.'
        },
        'la-tercera': {
          titulo: 'Y una tercera',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'Delay de la envolvente 3'],
          donde: ['Brilla en la matriz de control.', 'Brilla en el panel 1: es Delay, de la envolvente 3.'],
          raton: ['Dale la misma orden a la envolvente 3: fila {fila} (oscilador 10, pulso), columna {columna} (disparo de la 3).', 'Que espere el doble: sube su Delay hasta poco más de 1.'],
          dedo: ['Dale la misma orden a la envolvente 3: toca donde se cruzan la fila {fila} (oscilador 10, pulso) y la columna {columna} (disparo de la 3).', 'Que espere el doble: toca su Delay y súbelo hasta poco más de 1.'],
          hecho: 'Do, sol, do: un arpegio con un solo disparo.',
          pie: 'Tres envolventes, tres esperas.'
        },
        demasiado: {
          titulo: 'Si espera demasiado',
          nombre: 'Delay de la envolvente 2',
          donde: 'Brilla otra vez el Delay de la envolvente 2, la del sol.',
          raton: 'Súbelo a 2 o más.',
          dedo: 'Toca el mando y súbelo a 2 o más.',
          hecho: 'El sol ha desaparecido. Cuando acaba de esperar, la orden ya se ha ido, y no empieza.',
          pie: 'La segunda sigue esperando cuando se acaba la llamada.',
          antes: 'Con la espera corta',
          ahora: 'Volver a la larga',
          dato: 'El manual de uso lo avisa: el disparo ha de durar más que el Delay.'
        }
      }
    },
    'la-que-se-repite': {
      titulo: 'La que se repite sola',
      portada: 'Cada envolvente tiene un selector con cinco maneras de obedecer. Una de ellas no espera a nadie.',
      montado: 'El teclado de arriba manda ya la altura del oscilador 1 y dispara la envolvente 1. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Cinco maneras de obedecer',
        texto: 'Gated hace caso a lo que dura la tecla; Triggered, solo a que la has bajado; Free Run, a nadie. Una envolvente que se repite sola es también un motor para mover otras cosas: «Mover otra cosa con ella».'
      },
      pasos: {
        gated: {
          titulo: 'Gated: lo que dure la tecla',
          nombre: 'el teclado de arriba',
          donde: 'Brilla el teclado de arriba, delante del Synthi.',
          raton: 'El selector está en Gated, la de siempre. Mantén una tecla un segundo entero y suéltala.',
          dedo: 'El selector está en Gated, la de siempre. Mantén una tecla un segundo entero y suéltala.',
          hecho: 'La nota se sostiene mientras la tienes. Una tecla corta es una nota corta.',
          pie: 'Una tecla corta y una larga: dos notas distintas.'
        },
        triggered: {
          titulo: 'Triggered: siempre igual',
          nombre: ['el selector de la envolvente 1', 'el teclado de arriba'],
          donde: ['Brilla en el panel 1, arriba a la izquierda: es el selector de la envolvente 1.', 'Brilla el teclado de arriba.'],
          raton: ['El selector no se arrastra: haz clic en él por el lado de Triggered y salta hasta ahí.', 'Vuelve al teclado y mantén otra vez una tecla un segundo.'],
          dedo: ['El selector no se arrastra: tócalo por el lado de Triggered y salta hasta ahí.', 'Vuelve al teclado y mantén otra vez una tecla un segundo.'],
          hecho: 'Se acaba enseguida, aunque sigas en la tecla. Solo cuenta que la has bajado: hace su recorrido entero, una vez.',
          pie: 'Dure lo que dure la tecla, la nota es la misma.',
          dato: 'El pulsador negro se salta el selector: con él siempre suena lo que tengas pulsado. Por eso aquí tocas teclas.'
        },
        libre: {
          titulo: 'Free Run: no espera a nadie',
          nombre: 'el selector de la envolvente 1',
          donde: 'Brilla otra vez el selector.',
          raton: 'Haz clic en él por el lado de Free Run, y no toques nada más.',
          dedo: 'Tócalo por el lado de Free Run, y nada más.',
          hecho: 'Se dispara ella sola: cuando acaba, vuelve a empezar.',
          pie: 'Sin teclas: un recorrido detrás de otro.'
        },
        deprisa: {
          titulo: 'Más deprisa',
          nombre: ['Decay de la envolvente 1', 'Release de la envolvente 1'],
          donde: ['Brilla Decay, en la misma envolvente.', 'Brilla Release, a su lado.'],
          raton: ['El compás lo ponen sus tiempos. Baja Decay de 5 a 3.', 'Y Release, de 4 y medio a 3.'],
          dedo: ['El compás lo ponen sus tiempos. Toca Decay y bájalo de 5 a 3.', 'Y Release, de 4 y medio a 3.'],
          hecho: 'Un redoble, unas seis veces por segundo. Cuanto más cortos los tiempos, más corre.',
          pie: 'Los mismos recorridos, apretados.',
          antes: 'Oírla despacio',
          ahora: 'Volver al redoble',
          dato: 'Con los cuatro tiempos a cero da más de cien vueltas por segundo: el manual de uso la usa entonces como un oscilador más.'
        },
        rafagas: {
          titulo: 'Gated F/R: a ráfagas',
          nombre: ['el selector de la envolvente 1', 'el teclado de arriba'],
          donde: ['Brilla el selector.', 'Brilla el teclado de arriba.'],
          raton: ['Haz clic en él por el lado de Gated F/R, el primero: son las dos cosas a la vez.', 'En el teclado, mantén una tecla un segundo, y prueba otras.'],
          dedo: ['Tócalo por el lado de Gated F/R, el primero: son las dos cosas a la vez.', 'En el teclado, mantén una tecla un segundo, y prueba otras.'],
          hecho: 'Redobla mientras tienes la tecla, y al soltar se calla. Cada tecla es una ráfaga.',
          pie: 'Se repite, pero solo mientras se pulsa.'
        },
        hold: {
          titulo: 'Hold: se queda',
          nombre: ['el selector de la envolvente 1', 'el teclado de arriba'],
          donde: ['Brilla el selector.', 'Brilla el teclado de arriba.'],
          raton: ['Haz clic en él por el lado de Hold, el último.', 'En el teclado, toca una tecla y suéltala.'],
          dedo: ['Tócalo por el lado de Hold, el último.', 'En el teclado, toca una tecla y suéltala.'],
          hecho: 'Has soltado y sigue sonando. Puedes tocar otras: cambia la nota, pero no se calla.',
          pie: 'En blanco, lo que se queda sonando después de soltar.'
        },
        callarla: {
          titulo: 'Y para callarla',
          nombre: 'el selector de la envolvente 1',
          donde: 'Brilla el selector.',
          raton: 'Hold solo se apaga moviendo el selector. Vuelve a Gated, arriba del todo.',
          dedo: 'Hold solo se apaga moviendo el selector. Tócalo arriba del todo, en Gated.',
          hecho: 'Se apaga. Hold sirve para dejar un sonido puesto y tener las manos libres.'
        }
      }
    },
    'mover-otra-cosa': {
      titulo: 'Mover otra cosa con ella',
      portada: 'Una envolvente no solo mueve el volumen. Su forma sale también como un voltaje, y con un pin mueve lo que quieras.',
      montado: 'Una sierra pasa por el filtro 1, casi cerrado. La envolvente 1 se repite sola, sin conectar a nada. Lo tuyo se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Un voltaje con forma',
        texto: 'Sube, cae, se queda y se apaga: esa forma le sirve al volumen, al filtro, a la altura o a lo que tenga una columna en la matriz de control. Y al revés también: «Mandar en la envolvente».'
      },
      pasos: {
        verla: {
          titulo: 'Mírala',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'Envelope Level de la envolvente 1'],
          donde: ['Brilla en la matriz de control, a la derecha del pupitre.', 'Brilla en el panel 1, arriba a la izquierda: es Envelope Level, de la envolvente 1.'],
          raton: ['Llévala al osciloscopio: fila {fila} (envolvente 1), columna {columna} (osciloscopio).', 'Es cuánto voltaje da. Súbelo de 0 a 2 y medio.'],
          dedo: ['Llévala al osciloscopio: toca donde se cruzan la fila {fila} (envolvente 1) y la columna {columna} (osciloscopio).', 'Es cuánto voltaje da. Toca el mando y súbelo de 0 a 2 y medio.'],
          hecho: 'En el osciloscopio, en el panel 2, un punto cruza la pantalla y sube y baja: es la envolvente. El sonido sigue igual: aún no manda en nadie.',
          pie: 'Lo que dibuja el punto: una vuelta detrás de otra.'
        },
        'al-filtro': {
          titulo: 'Al filtro',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control.',
          raton: 'Haz clic donde se cruzan la fila {fila} (envolvente 1) y la columna {columna} (frecuencia del filtro 1).',
          dedo: 'Toca donde se cruzan la fila {fila} (envolvente 1) y la columna {columna} (frecuencia del filtro 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'El filtro se abre y se cierra solo: un «uau» cada vez que la envolvente da una vuelta.',
          pie: 'La envolvente empuja el corte hacia la derecha, y luego lo suelta.',
          antes: 'Sin la envolvente',
          ahora: 'Con la envolvente'
        },
        'del-reves': {
          titulo: 'Del revés',
          nombre: 'Envelope Level de la envolvente 1',
          donde: 'Brilla otra vez Envelope Level, en el panel 1.',
          raton: 'He dejado el filtro más abierto. El mando tiene el cero en medio: bájalo al otro lado, a menos 2 y pico.',
          dedo: 'He dejado el filtro más abierto. El mando tiene el cero en medio: tócalo y bájalo al otro lado, a menos 2 y pico.',
          hecho: 'Ahora está abierto y la envolvente lo cierra. La misma forma, boca abajo.',
          pie: 'Lo que antes subía, ahora baja.',
          antes: 'Del derecho',
          ahora: 'Del revés'
        },
        'a-la-altura': {
          titulo: 'A la altura',
          nombre: ['el pin que sobra, fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control: el pin del filtro.', 'Brilla otro agujero de la misma fila.'],
          raton: ['He puesto Envelope Level a 1, del derecho. Quita el pin del filtro (fila {fila}, columna {columna}).', 'Y ponlo en la columna {columna}, la frecuencia del oscilador 1, en la misma fila {fila}.'],
          dedo: ['He puesto Envelope Level a 1, del derecho. Toca dos veces el pin del filtro (fila {fila}, columna {columna}) para quitarlo.', 'Y ponlo en la columna {columna}, la frecuencia del oscilador 1, en la misma fila {fila}.'],
          hecho: 'La nota salta dos octavas y se deja caer. Con el volumen, el filtro o la altura, el gesto es el mismo.',
          pie: 'La altura sigue esta forma.'
        },
        jugar: {
          titulo: 'Juega con la fuerza',
          nombre: 'Envelope Level de la envolvente 1',
          donde: 'Brilla Envelope Level.',
          raton: 'Mueve el mando a un lado y a otro del cero, y escucha. Cerca del cero, la nota apenas tiembla; lejos, se dispara.',
          dedo: 'Toca el mando y muévelo a un lado y a otro del cero, y escucha. Cerca del cero, la nota apenas tiembla; lejos, se dispara.',
          hecho: 'Un poquito, a gran velocidad, es el golpe de un tambor; mucho y despacio, una sirena.'
        }
      }
    },
    'mandar-en-la-envolvente': {
      titulo: 'Mandar en la envolvente',
      portada: 'Los tiempos de la envolvente también se pueden mover con un voltaje. Vas a conseguir que las notas graves duren más que las agudas, como en un piano.',
      montado: 'El teclado de arriba toca ya el oscilador 1 y dispara la envolvente 1, un golpe corto. Lo tuyo se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Cada nota, su envolvente',
        texto: 'En casi todos los sintetizadores de entonces, un pasaje entero sonaba con la misma envolvente. Aquí la puede cambiar cada nota, tu mano o el azar.'
      },
      pasos: {
        iguales: {
          titulo: 'Todas igual de cortas',
          nombre: ['la tecla más grave del teclado de arriba', 'un do agudo del mismo teclado'],
          donde: ['Brilla una tecla del teclado de arriba, delante del Synthi.', 'Brilla otra, cuatro octavas más arriba.'],
          raton: ['Toca la más grave y mantenla un segundo.', 'Y ahora el do agudo que brilla, también un segundo.'],
          dedo: ['Toca la más grave y mantenla un segundo.', 'Y ahora el do agudo que brilla, también un segundo.'],
          hecho: 'Las dos duran lo mismo. En un piano, la grave seguiría sonando mucho después de apagarse la aguda.',
          pie: 'La grave y la aguda, idénticas.'
        },
        'mas-voltios': {
          titulo: 'La altura, a la caída',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'la tecla más grave', 'el do agudo'],
          donde: ['Brilla en la matriz de control, a la derecha del pupitre.', 'Brilla la tecla más grave del teclado de arriba.', 'Brilla el do agudo.'],
          raton: ['Que la altura mande también en Decay: fila {fila} (teclado de arriba, altura), columna {columna} (Decay de la envolvente 1).', 'En el teclado, toca la grave, un segundo.', 'Y la aguda. Tenla dos segundos.'],
          dedo: ['Que la altura mande también en Decay: toca donde se cruzan la fila {fila} (teclado de arriba, altura) y la columna {columna} (Decay de la envolvente 1).', 'En el teclado, toca la grave, un segundo.', 'Y la aguda. Tenla dos segundos.'],
          hecho: 'Cambia, pero al revés que en un piano: la aguda dura muchísimo más. Cuanto más aguda, más voltios, y más voltios es más tiempo.',
          pie: 'La grave, corta; la aguda, larga.'
        },
        invertor: {
          titulo: 'Hay que darle la vuelta',
          nombre: ['el pin que sobra, fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla el pin de antes, en la matriz de control.', 'Brilla otro agujero de la misma fila.', 'Brilla el último, en la fila del Invertor.'],
          raton: [
            'Quita ese pin: haz clic en él (fila {fila}, columna {columna}).',
            'Lleva la altura al Invertor, que le da la vuelta a un voltaje: fila {fila}, columna {columna}.',
            'Y del Invertor a Decay: fila {fila}, columna {columna}.'
          ],
          dedo: [
            'Quita ese pin: toca dos veces el de la fila {fila}, columna {columna}.',
            'Lleva la altura al Invertor, que le da la vuelta a un voltaje: fila {fila}, columna {columna}.',
            'Y del Invertor a Decay: fila {fila}, columna {columna}.'
          ],
          hecho: 'El camino está hecho, pero el Invertor tiene su mando a 0: todavía no deja pasar nada.'
        },
        'como-un-piano': {
          titulo: 'Como en un piano',
          nombre: ['Gain del Invertor', 'la tecla más grave', 'el do agudo'],
          donde: ['Brilla en el panel 4, arriba a la derecha: es Gain, del Invertor.', 'Brilla la tecla más grave del teclado de arriba.', 'Brilla el do agudo.'],
          raton: ['He alargado Decay a 7 y medio. Baja Gain de 0 a menos 2: a este lado del cero da la vuelta.', 'En el teclado, toca la grave y tenla dos segundos.', 'Y la aguda.'],
          dedo: ['He alargado Decay a 7 y medio. Toca Gain y bájalo de 0 a menos 2: a este lado del cero da la vuelta.', 'En el teclado, toca la grave y tenla dos segundos.', 'Y la aguda.'],
          hecho: 'Ahora sí: la grave se queda resonando y la aguda se apaga enseguida. Prueba las de en medio: cada una, su tiempo.',
          pie: 'La grave, larga; la aguda, corta.'
        },
        joystick: {
          titulo: 'Con la mano',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el joystick de la izquierda'],
          donde: ['Brilla en la matriz de control.', 'Brilla la columna de al lado.', 'Y otra más.', 'Brilla en el panel 7, abajo a la derecha: es el joystick de la izquierda.'],
          raton: [
            'He quitado el pin del Invertor y la envolvente se repite sola. Pon la fila {fila} (joystick izquierdo, vertical) en la columna {columna}: Attack.',
            'La misma fila {fila}, en la columna {columna}: Decay.',
            'Y en la {columna}: Release. Son tres tiempos con una sola mano (fila {fila}).',
            'Arrastra la palanca arriba y abajo, despacio.'
          ],
          dedo: [
            'He quitado el pin del Invertor y la envolvente se repite sola. Pon la fila {fila} (joystick izquierdo, vertical) en la columna {columna}: Attack.',
            'La misma fila {fila}, en la columna {columna}: Decay.',
            'Y en la {columna}: Release. Son tres tiempos con una sola mano (fila {fila}).',
            'Lleva la palanca arriba y abajo, despacio.'
          ],
          hecho: 'Hacia abajo corre y hacia arriba se alarga: la envolvente entera, más deprisa o más despacio, sin perder su forma.',
          dato: 'Es un experimento del manual de uso, que propone el joystick para mover todos los tiempos a la vez.'
        }
      }
    },
    'mando-que-se-mueve-solo': {
      titulo: 'Un mando que se mueve solo',
      portada: 'Casi todos los mandos del Synthi se pueden mover sin tocarlos: con un voltaje. Aquí, un oscilador muy lento va a abrir y cerrar un filtro por ti.',
      montado: 'El oscilador 1 viene ya sonando, a través del filtro paso bajo 1, por el canal 1. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Control por voltaje',
        texto: 'Eso es todo el secreto: el voltaje que sale de un aparato mueve el mando de otro. Se suma a lo que diga tu mano, y tú decides cuánto. Con el mismo pin en otra columna, movería otra cosa.',
        dato: 'Los mandos que se dejan mover así tienen su columna en la matriz de control, la de la derecha.'
      },
      pasos: {
        'a-mano': {
          titulo: 'Primero, a mano',
          nombre: 'la frecuencia del filtro 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es la frecuencia del filtro paso bajo 1.',
          raton: 'Mueve la frecuencia del filtro 1, arriba y abajo, y escucha.',
          dedo: 'Mueve la frecuencia del filtro 1, arriba y abajo, y escucha. Toca el mando para encenderlo y arrástralo.',
          hecho: 'Hacia arriba, el sonido se aclara; hacia abajo, se apaga. Pero hace falta una mano para moverlo.',
          pie: 'Lo que deja pasar el filtro: los armónicos graves, y los agudos cada vez menos.'
        },
        ver: {
          titulo: 'Un voltaje que sube y baja',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el triángulo del oscilador 10'],
          donde: ['Brilla en la matriz de control, a la derecha del pupitre.', 'Brilla en el oscilador 10: es el mando de su triángulo.'],
          raton: ['El oscilador 10 está en LO, el margen lento. Llévalo al osciloscopio: fila {fila} (oscilador 10, triángulo), columna {columna} (osciloscopio).', 'Sube su triángulo hasta 7.'],
          dedo: ['El oscilador 10 está en LO, el margen lento. Llévalo al osciloscopio: toca donde se cruzan la fila {fila} (oscilador 10, triángulo) y la columna {columna} (osciloscopio).', 'Sube su triángulo hasta 7: toca el mando y arrástralo recto hacia arriba.'],
          hecho: 'Al osciloscopio ya le llega. El sonido sigue igual. Ahora vamos a verlo.'
        },
        mirarlo: {
          titulo: 'Así es el voltaje',
          texto: 'En la pantalla, un punto cruza de lado a lado y, mientras, sube y baja en línea recta: es el triángulo del oscilador 10. No se oye, porque va demasiado lento y aún no manda en nadie. Vamos a dárselo al filtro.'
        },
        'al-filtro': {
          titulo: 'Que lo mueva él',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, en la misma fila que el de antes.',
          raton: 'He dejado la frecuencia del filtro en 5. Haz clic donde se cruzan la fila {fila} (oscilador 10) y la columna {columna} (frecuencia del filtro 1).',
          dedo: 'He dejado la frecuencia del filtro en 5. Toca donde se cruzan la fila {fila} (oscilador 10) y la columna {columna} (frecuencia del filtro 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'El sonido se aclara y se apaga solo, al paso del punto de la pantalla. Y el mando del filtro no gira: se mueve por dentro.',
          pie: 'La frecuencia del filtro: quieta y, después, subiendo y bajando.',
          antes: 'Oír el filtro quieto',
          ahora: 'Volver a moverlo'
        },
        cuanto: {
          titulo: 'Cuánto lo mueve',
          nombre: 'el triángulo del oscilador 10',
          donde: 'Vuelve al triángulo del oscilador 10: dice cuánto voltaje da.',
          raton: 'Sube el triángulo del oscilador 10 de 7 a casi 9.',
          dedo: 'Sube el triángulo del oscilador 10 de 7 a casi 9.',
          hecho: 'Va igual de despacio, pero llega más lejos por los dos lados: más claro arriba y más apagado abajo.',
          pie: 'La frecuencia del filtro: el mismo vaivén, más grande.',
          antes: 'Oír con 7',
          ahora: 'Volver a casi 9'
        },
        'se-suma': {
          titulo: 'Tu mano también cuenta',
          nombre: 'la frecuencia del filtro 1',
          donde: 'Otra vez en el panel 1: la frecuencia del filtro 1.',
          raton: 'Mueve otra vez la frecuencia del filtro 1, sin quitar el pin. Prueba abajo, hacia 3 y medio.',
          dedo: 'Mueve otra vez la frecuencia del filtro 1, sin quitar el pin. Prueba abajo, hacia 3 y medio.',
          hecho: 'Las dos cosas se suman: el mando dice alrededor de dónde, y el voltaje, cuánto se aparta. Hacia 3 y medio, el sonido desaparece y vuelve solo. Hacia 7 casi no se nota: el filtro está siempre abierto.'
        },
        'a-saltos': {
          titulo: 'Se oye lo que se ve',
          nombre: ['el triángulo del oscilador 10', 'el pulso del oscilador 10'],
          donde: ['Brilla en el oscilador 10: es el mando del triángulo.', 'Brilla en el oscilador 10: es el mando del pulso, que sale por la misma fila.'],
          raton: ['He vuelto a dejar el filtro en 5. Baja el triángulo del oscilador 10 a cero.', 'Y sube su pulso hasta 8 y medio.'],
          dedo: ['He vuelto a dejar el filtro en 5. Baja el triángulo del oscilador 10 a cero.', 'Y sube su pulso hasta 8 y medio.'],
          hecho: 'En la pantalla, el punto salta entre dos alturas; en el sonido, el filtro salta entre dos sitios, claro y apagado. La forma del voltaje es la del movimiento.',
          antes: 'Oír el triángulo',
          ahora: 'Volver al pulso'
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
    },
    tremolo: {
      titulo: 'Trémolo',
      portada: 'El vibrato mueve la altura de una nota; el trémolo, su volumen. En el Synthi, el mismo oscilador lento hace los dos.',
      montado: 'El oscilador 1 viene ya sonando por el canal 1, y el 10, lento, en LO. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Volumen o altura',
        texto: 'Si se mueve el volumen, es un trémolo; si se mueve la altura, un vibrato. El oscilador lento es el mismo: solo cambia la columna del pin.',
        dato: 'Los nombres se confunden a menudo. Peter Grogono ya lo avisaba en su manual de 1972: el «trémolo de dedos» de los violinistas mueve la altura, y el de arco, el volumen.'
      },
      pasos: {
        pin: {
          titulo: 'Al volumen del canal',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, a la derecha del pupitre.',
          raton: 'Haz clic donde se cruzan la fila {fila} (oscilador 10, seno) y la columna {columna} (volumen del canal 1).',
          dedo: 'Toca donde se cruzan la fila {fila} (oscilador 10, seno) y la columna {columna} (volumen del canal 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'El oscilador 10 ya manda en el volumen del canal 1. Aún no se nota, porque su seno está a cero.'
        },
        tremolo: {
          titulo: 'Un trémolo',
          nombre: 'el seno del oscilador 10',
          donde: 'Brilla en el oscilador 10: es el mando de su seno. Dice cuánto manda.',
          raton: 'Sube el seno del oscilador 10 hasta 6.',
          dedo: 'Sube el seno del oscilador 10 hasta 6. Toca el mando para encenderlo y arrástralo recto hacia arriba.',
          hecho: 'El sonido palpita: más fuerte y más flojo, unas seis veces por segundo. La nota es siempre la misma.',
          pie: 'El sonido: quieto y, después, más fuerte y más flojo.',
          dato: 'El manual de 1972 dice que un trémolo, como un vibrato, va de cinco a diez veces por segundo.',
          antes: 'Oír sin trémolo',
          ahora: 'Volver al trémolo'
        },
        despacio: {
          titulo: 'Más despacio',
          nombre: 'la frecuencia del oscilador 10',
          donde: 'Sigue en el oscilador 10. Ahora brilla el mando negro, el de la frecuencia.',
          raton: 'Baja la frecuencia del oscilador 10, de 8 hasta 6 y medio. Es un mando de diez vueltas: para ir más deprisa, hacia la derecha.',
          dedo: 'Baja la frecuencia del oscilador 10, de 8 hasta 6 y medio. Toca el mando, arrástralo hacia abajo y, para ir más deprisa, hacia la derecha.',
          hecho: 'Ahora da tiempo a oírlo: el sonido crece y se va, más o menos una vez por segundo. Es como mover el volumen con la mano, sin cansarse.',
          pie: 'El mismo vaivén, más lento.'
        },
        'a-golpes': {
          titulo: 'A golpes',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pulso del oscilador 10'],
          donde: ['Brilla en la matriz de control, justo al lado del otro.', 'Brilla en el oscilador 10: es el mando de su pulso.'],
          raton: ['He bajado su seno a cero y le he dado algo de prisa. El pulso sale por otra fila: haz clic en la fila {fila} (oscilador 10, pulso), columna {columna} (volumen del canal 1).', 'Sube el pulso del oscilador 10 hasta 7.'],
          dedo: ['He bajado su seno a cero y le he dado algo de prisa. El pulso sale por otra fila: toca donde se cruzan la fila {fila} (oscilador 10, pulso) y la columna {columna} (volumen del canal 1).', 'Sube el pulso del oscilador 10 hasta 7.'],
          hecho: 'Fuerte, flojo, fuerte, flojo: dos veces por segundo y sin nada en medio. El seno iba y venía; el pulso salta.',
          pie: 'El volumen, a saltos.'
        },
        vibrato: {
          titulo: 'Y ahora, un vibrato',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control: es el primer pin que pusiste.', 'Brilla en la misma fila de la matriz de control.'],
          raton: ['He quitado el pulso y he dejado el seno en 2 y medio, deprisa otra vez. Quita su pin del volumen: haz clic en él, en la fila {fila}, columna {columna}.', 'Ponlo en la misma fila {fila}, en la columna {columna}: la frecuencia del oscilador 1.'],
          dedo: ['He quitado el pulso y he dejado el seno en 2 y medio, deprisa otra vez. Quita su pin del volumen, en la fila {fila}, columna {columna}: un toque lo señala y otro lo quita.', 'Ponlo en la misma fila {fila}, en la columna {columna}: la frecuencia del oscilador 1. Un toque lo señala y otro lo pone.'],
          hecho: 'El mismo oscilador, y otra cosa: ahora el volumen está quieto y lo que tiembla es la altura. Eso es un vibrato.',
          pie: 'La altura de la nota: quieta y, después, temblando.',
          antes: 'Oír sin vibrato',
          ahora: 'Volver al vibrato'
        }
      }
    },
    joystick: {
      titulo: 'El joystick',
      portada: 'Una sola mano puede mover dos cosas a la vez. Con la palanca del Synthi vas a llevar la altura de una nota y lo clara que suena.',
      montado: 'El oscilador 1 viene ya sonando, a través del filtro paso bajo 1. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Dos voltajes en una mano',
        texto: 'Cada dirección de la palanca es un voltaje, y cada uno va adonde diga su pin. Si algo se mueve demasiado, o casi nada, se arregla con su Range.',
        dato: 'El manual de uso le da dos oficios: tocar con él, moviéndolo, o dejarlo quieto en un sitio, sumando siempre lo mismo.'
      },
      pasos: {
        'dos-voltajes': {
          titulo: 'Una palanca, dos voltajes',
          texto: 'Lo que brilla es el joystick de la izquierda. De abajo arriba da un voltaje, y de lado a lado, otro. En el centro, cero. A su izquierda, sus dos Range dicen cuánto da cada uno.',
          dato: 'Hasta 8 voltios para cada lado, dice el manual de uso.'
        },
        'pin-altura': {
          titulo: 'A la altura',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, a la derecha del pupitre.',
          raton: 'Haz clic donde se cruzan la fila {fila} (joystick izquierdo, vertical) y la columna {columna} (frecuencia del oscilador 1).',
          dedo: 'Toca donde se cruzan la fila {fila} (joystick izquierdo, vertical) y la columna {columna} (frecuencia del oscilador 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'Suena igual que antes. Está bien: la palanca está en el centro, y ahí da cero voltios.'
        },
        demasiado: {
          titulo: 'Muévela solo un poco',
          nombre: 'el joystick de la izquierda',
          donde: 'Brilla en el pupitre, a la derecha: es el joystick de la izquierda.',
          raton: 'Arrastra la palanca un poco hacia arriba y un poco hacia abajo.',
          dedo: 'Pon el dedo en la palanca y llévala un poco hacia arriba y un poco hacia abajo.',
          hecho: 'La nota sale disparada: con moverla un quinto, sube octava y media. Así no hay quien toque. El Range está al máximo.'
        },
        margen: {
          titulo: 'Menos margen',
          nombre: ['el Range vertical del joystick', 'el joystick de la izquierda'],
          donde: ['Brilla a la izquierda del joystick: es el de arriba, su Range vertical.', 'Brilla en el pupitre, a la derecha: es el joystick de la izquierda.'],
          raton: ['He devuelto la palanca al centro. Baja su Range vertical, de 10 a 1 y medio.', 'Y ahora mueve la palanca de abajo arriba, entera.'],
          dedo: ['He devuelto la palanca al centro. Baja su Range vertical, de 10 a 1 y medio: toca el mando y arrástralo hacia abajo.', 'Y ahora lleva la palanca de abajo arriba, entera.'],
          hecho: 'Ahora sí: del centro a la punta hay poco más de una octava, y se puede buscar una nota.',
          pie: 'La altura, con la palanca arriba y abajo: ya no se escapa.'
        },
        filtro: {
          titulo: 'Y de lado, el filtro',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el joystick de la izquierda'],
          donde: ['Brilla en la matriz de control.', 'Brilla en el pupitre, a la derecha: es el joystick de la izquierda.'],
          raton: ['La palanca, otra vez en el centro. Haz clic donde se cruzan la fila {fila} (joystick izquierdo, horizontal) y la columna {columna} (frecuencia del filtro 1).', 'Mueve la palanca de izquierda a derecha.'],
          dedo: ['La palanca, otra vez en el centro. Toca donde se cruzan la fila {fila} (joystick izquierdo, horizontal) y la columna {columna} (frecuencia del filtro 1).', 'Lleva la palanca de izquierda a derecha.'],
          hecho: 'A la derecha, el sonido se aclara; a la izquierda, se apaga. Y si no la subes ni la bajas, la nota es la misma.'
        },
        'en-diagonal': {
          titulo: 'Las dos cosas a la vez',
          nombre: ['el joystick, de abajo arriba', 'el joystick, de lado a lado'],
          donde: ['Brilla en el pupitre, a la derecha: es el joystick de la izquierda.', 'Brilla en el pupitre, a la derecha: es el joystick de la izquierda.'],
          raton: ['La palanca, en el centro. Llévala en diagonal, de abajo a la izquierda a arriba a la derecha. Y luego, en círculos.', 'Llévala también hacia los lados.'],
          dedo: ['La palanca, en el centro. Llévala en diagonal, de abajo a la izquierda a arriba a la derecha. Y luego, en círculos.', 'Llévala también hacia los lados.'],
          hecho: 'Hacia arriba a la derecha, aguda y clara; hacia abajo a la izquierda, grave y apagada. Las otras dos esquinas son otros dos sonidos.',
          antes: 'Oír el centro',
          ahora: 'Volver a la esquina'
        }
      }
    },
    azar: {
      titulo: 'El azar',
      portada: 'El Synthi tiene un aparato que decide solo. Vas a dejarle la altura de una nota y a decirle cuánto puede saltar y con qué prisa.',
      montado: 'El oscilador 1 viene ya sonando, sin moverse. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Tú pones los márgenes',
        texto: 'Con Voltage 1 dices hasta dónde llega; con Mean, con qué prisa, y con Variance, lo irregular que es. Lo que sale dentro de eso no lo decide nadie, y no se repite.',
        dato: 'El manual de uso avisa: da melodías sin fin, pero no se le puede pedir que toque solo las notas de una tonalidad.'
      },
      pasos: {
        'que-es': {
          titulo: 'Un voltaje que salta',
          texto: 'Lo que brilla es el generador de azar. Cada poco cambia de voltaje, de golpe, y nadie sabe a cuál irá. Mean y Variance dicen cuándo salta; Voltage 1 y Voltage 2, cuánto.',
          dato: 'Como mucho, dice el manual de uso, dos voltios y medio hacia arriba o hacia abajo.'
        },
        'a-la-altura': {
          titulo: 'Una melodía de nadie',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'Voltage 1, del generador de azar'],
          donde: ['Brilla en la matriz de control, a la derecha del pupitre.', 'Brilla en el panel 3: es Voltage 1, del generador de azar.'],
          raton: ['Haz clic donde se cruzan la fila {fila} (azar, voltaje 1) y la columna {columna} (frecuencia del oscilador 1).', 'La nota no se mueve: Voltage 1 está a cero. Súbelo hasta 7.'],
          dedo: ['Toca donde se cruzan la fila {fila} (azar, voltaje 1) y la columna {columna} (frecuencia del oscilador 1): el primer toque lo señala y el segundo pone el pin.', 'La nota no se mueve: Voltage 1 está a cero. Tócalo y arrástralo hacia arriba, hasta 7.'],
          hecho: 'Dos notas por segundo, a compás, y cada una donde quiere. De la más grave a la más aguda hay poco más de una octava.',
          pie: 'La altura de la nota, a saltos.'
        },
        'a-tope': {
          titulo: 'Saltos de gigante',
          nombre: 'Voltage 1, del generador de azar',
          donde: 'Brilla en el panel 3: es Voltage 1, del generador de azar.',
          raton: 'Sube Voltage 1 del todo.',
          dedo: 'Toca Voltage 1 y arrástralo hacia arriba, hasta el final.',
          hecho: 'El mismo compás, pero ahora con hasta cinco octavas, de lo muy grave a lo muy agudo.',
          pie: 'La altura: igual de seguido, más lejos.',
          antes: 'Oír los de antes',
          ahora: 'Volver a los grandes'
        },
        mean: {
          titulo: 'Mean, la prisa',
          nombre: 'Mean, del generador de azar',
          donde: 'Brilla en el panel 3: es Mean, del generador de azar.',
          raton: 'He vuelto a dejar Voltage 1 en 7. Sube Mean, de 0 a 2.',
          dedo: 'He vuelto a dejar Voltage 1 en 7. Toca Mean y arrástralo hacia arriba, de 0 a 2.',
          hecho: 'De dos notas por segundo a unas diez: ya no es una melodía, es un burbujeo.',
          pie: 'La altura de la nota: mismos saltos, más seguidos.',
          antes: 'Oírlo despacio',
          ahora: 'Volver a la prisa'
        },
        variance: {
          titulo: 'Variance, a trompicones',
          nombre: 'Variance, del generador de azar',
          donde: 'Brilla en el panel 3: es Variance, del generador de azar.',
          raton: 'He dejado Mean en 1: unas cinco notas por segundo, todas iguales de largas. Sube Variance, de −5 a 3.',
          dedo: 'He dejado Mean en 1: unas cinco notas por segundo, todas iguales de largas. Toca Variance y arrástralo hacia arriba, de −5 a 3.',
          hecho: 'Se acabó el compás: notas que se quedan un rato, y de pronto un puñado muy deprisa. Ahora también el tiempo es azar.',
          pie: 'La altura de la nota: cada una dura lo que quiere.',
          antes: 'Oírlo a compás',
          ahora: 'Volver a los trompicones'
        },
        temblor: {
          titulo: 'Un poco de vida',
          nombre: 'Voltage 1, del generador de azar',
          donde: 'Brilla en el panel 3: es Voltage 1, del generador de azar.',
          raton: 'He puesto Mean más rápido y Variance bajo. Baja Voltage 1, de 7 a 2.',
          dedo: 'He puesto Mean más rápido y Variance bajo. Toca Voltage 1 y arrástralo hacia abajo, de 7 a 2.',
          hecho: 'Ya no salta: tiembla, menos de un semitono en total, y nunca igual. Compáralo con la nota quieta.',
          pie: 'La altura de la nota: los mismos saltos, diminutos.',
          dato: 'Para esto lo recomienda el manual de uso: variaciones minúsculas, como las de un vibrato «natural».',
          antes: 'Oír la nota quieta',
          ahora: 'Volver al temblor'
        }
      }
    },
    'teclado-altura': {
      titulo: 'El teclado manda la altura',
      portada: 'Los teclados del Synthi no suenan: dan órdenes. La primera es la altura. Con un pin, cada tecla le dirá a un oscilador qué nota dar.',
      montado: 'El oscilador 1 viene ya sonando por el canal 1, sin parar. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura. Si tienes un teclado MIDI, también vale.',
      fin: {
        titulo: 'Ya tocas el Synthi',
        texto: 'Una tecla no hace un sonido: le dice a otro qué nota dar. Aquí la nota no para nunca, porque aún nadie la hace empezar y acabar. Eso es lo siguiente: «Que cada nota empiece y acabe».'
      },
      pasos: {
        ir: {
          titulo: 'Vete al teclado',
          nombre: 'el teclado',
          donde: 'Son los dos teclados que brillan delante del Synthi. Uno encima del otro, y cada uno va por su lado.',
          raton: 'Haz doble clic en los teclados para verlos de cerca.',
          dedo: 'Da un doble toque en los teclados para verlos de cerca.',
          hecho: 'Dos teclados de cinco octavas, el de arriba y el de abajo. Vas a usar el de arriba.'
        },
        nada: {
          titulo: 'Toca y no pasa nada',
          nombre: 'el teclado de arriba',
          donde: 'Brilla el teclado de arriba.',
          raton: 'Toca dos teclas del teclado de arriba y escucha la nota que ya está sonando.',
          dedo: 'Toca dos teclas del teclado de arriba y escucha la nota que ya está sonando.',
          hecho: 'La nota ni se inmuta. El teclado ha dado su orden, pero no hay ningún pin que la lleve a nadie.'
        },
        'pin-altura': {
          titulo: 'Conecta la altura',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en el pupitre, a la derecha: es la matriz de control, la de las órdenes.',
          raton: 'Haz clic donde se cruzan la fila {fila} (teclado de arriba, altura) y la columna {columna} (frecuencia del oscilador 1).',
          dedo: 'Toca donde se cruzan la fila {fila} (teclado de arriba, altura) y la columna {columna} (frecuencia del 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'La nota ha saltado a la última tecla que tocaste: el teclado se acuerda de ella.',
          dato: 'De cada teclado salen tres órdenes, y cada una tiene su fila en la matriz: la altura, la fuerza y el disparo.'
        },
        melodia: {
          titulo: 'Toca una melodía',
          nombre: 'el teclado de arriba',
          donde: 'Brilla otra vez el teclado de arriba.',
          raton: 'Toca cuatro teclas distintas, las que quieras.',
          dedo: 'Toca cuatro teclas distintas, las que quieras.',
          hecho: 'Cada tecla, su nota. Al soltarla, la nota se queda hasta la siguiente. Y si tocas dos a la vez, manda la más aguda.',
          pie: 'La altura: un escalón por cada tecla.'
        },
        transportar: {
          titulo: 'Todo más grave o más agudo',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Vuelve al oscilador 1, arriba. Brilla su mando negro, el de la frecuencia.',
          raton: 'Mueve la frecuencia, arriba o abajo. Hacia la derecha va más deprisa. Luego vuelve al teclado y toca.',
          dedo: 'Mueve la frecuencia: un toque para encender el mando y luego arriba o abajo. Hacia la derecha va más deprisa. Luego vuelve al teclado y toca.',
          hecho: 'Se suman los dos: el mando pone el punto de partida y el teclado, los pasos. Así se lleva la misma melodía a otro tono.'
        }
      }
    },
    'teclado-disparo': {
      titulo: 'Que cada nota empiece y acabe',
      portada: 'Una nota no es solo su altura: también empieza y acaba. De eso se encarga una envolvente, y el teclado le dice cuándo.',
      montado: 'El oscilador 1 ya obedece al teclado y pasa por la envolvente 1, que está cerrada: no se oye nada. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Altura y disparo',
        texto: 'Dos órdenes distintas, cada una con su pin: una dice qué nota y la otra, cuándo. Puedes mandarlas a sitios distintos, o usar solo una. Falta la tercera: la fuerza.'
      },
      pasos: {
        'a-mano': {
          titulo: 'Dispárala a mano',
          nombre: 'el pulsador de la envolvente 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es el pulsador de la envolvente 1.',
          raton: 'Pulsa dos veces el botón de la envolvente 1. Mantenlo un momento cada vez.',
          dedo: 'Pulsa dos veces el botón de la envolvente 1. Mantenlo un momento cada vez.',
          hecho: 'La envolvente es una puerta: se abre mientras pulsas y se cierra al soltar. Ahora, que la abra el teclado.'
        },
        'pin-disparo': {
          titulo: 'Conecta el disparo',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, a la derecha del pupitre.',
          raton: 'Haz clic donde se cruzan la fila {fila} (teclado de arriba, disparo) y la columna {columna} (disparo de la envolvente 1).',
          dedo: 'Toca donde se cruzan la fila {fila} (teclado de arriba, disparo) y la columna {columna} (envolvente 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'Ya está el camino. Pero si tocas ahora una tecla, seguirá sin sonar: falta decir cuánto voltaje manda.'
        },
        cuanto: {
          titulo: 'Dale fuerza al disparo',
          nombre: 'Env. Control del teclado de arriba',
          donde: 'Brilla en el panel 4, arriba a la derecha: son los mandos de los teclados.',
          raton: 'Es Env. Control: el voltaje que da cada tecla mientras está bajada. Está a 0. Súbelo hasta 5: hacia arriba y hacia la derecha.',
          dedo: 'Es Env. Control: el voltaje que da cada tecla mientras está bajada. Está a 0. Toca el mando y súbelo hasta 5: hacia arriba y hacia la derecha.',
          hecho: 'A 5, el máximo. La envolvente solo distingue si llega o no: con 2 ya se dispara y suena igual.',
          dato: 'El manual de uso del Synthi 100 pide lo mismo: para disparar una envolvente, a más 5.'
        },
        tocar: {
          titulo: 'Ahora sí, toca',
          nombre: 'el teclado de arriba',
          donde: 'Brilla el teclado de arriba.',
          raton: 'Toca tres teclas distintas. Mantén alguna un rato.',
          dedo: 'Toca tres teclas distintas. Mantén alguna un rato.',
          hecho: 'Cada nota empieza al bajar la tecla y acaba al soltarla. Dos pines: uno lleva la altura y el otro, el disparo.',
          pie: 'Arriba, la altura. Debajo, lo que suena: se corta al soltar.'
        },
        cola: {
          titulo: 'Déjales una cola',
          nombre: ['Release de la envolvente 1', 'el teclado de arriba'],
          donde: ['Brilla en la envolvente 1, en el panel 1: es Release, lo que tarda en cerrarse.', 'Brilla el teclado de arriba.'],
          raton: ['Sube Release hasta 6 y medio: es lo que tarda en apagarse la nota al soltar la tecla.', 'Toca dos teclas, cortas, y escucha cómo acaban.'],
          dedo: ['Sube Release hasta 6 y medio: es lo que tarda en apagarse la nota al soltar la tecla.', 'Toca dos teclas, cortas, y escucha cómo acaban.'],
          hecho: 'Las notas se apagan poco a poco, y sin cambiar de altura. Para eso se acuerda el teclado de la última tecla: si no, la cola desafinaría.',
          pie: 'Lo que suena ya no se corta: se va apagando.',
          dato: 'El disparo, en cambio, no tiene memoria. El manual lo explica: con ella no se podrían tocar notas sueltas.'
        }
      }
    },
    'teclado-pulsacion': {
      titulo: 'Flojo y fuerte',
      portada: 'La tercera orden del teclado es la fuerza con que tocas. Puede ir al volumen, como en un piano, o a donde quieras: por ejemplo, a un filtro.',
      montado: 'Una sierra ya obedece al teclado de arriba: altura y disparo. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura: habrá notas mucho más fuertes que otras.',
      fin: {
        titulo: 'Tres órdenes por tecla',
        texto: 'Altura, disparo y fuerza: cada una sale por su fila y va adonde pongas su pin. Lo mismo que has hecho con el volumen y el filtro se hace con cualquier columna de la matriz de control.'
      },
      pasos: {
        iguales: {
          titulo: 'Da igual cómo toques',
          nombre: ['una tecla, floja', 'una tecla, fuerte'],
          donde: ['Brilla el teclado de arriba, por la parte de atrás de las teclas.', 'Brilla el teclado de arriba, por el borde de las teclas.'],
          raton: ['En la pantalla, la fuerza depende de dónde toques la tecla: arriba, floja; abajo, fuerte. Toca una muy arriba, donde brilla.', 'Ahora fuerte: toca la misma tecla abajo, cerca del borde, donde brilla.'],
          dedo: ['En la pantalla, la fuerza depende de dónde toques la tecla: arriba, floja; abajo, fuerte. Toca una muy arriba, donde brilla.', 'Ahora fuerte: toca la misma tecla abajo, cerca del borde, donde brilla.'],
          hecho: 'Suenan igual de fuerte. El teclado sabe con qué fuerza has tocado, pero no se lo está diciendo a nadie.'
        },
        'pin-volumen': {
          titulo: 'La fuerza, al volumen',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, a la derecha del pupitre.',
          raton: 'Haz clic donde se cruzan la fila {fila} (teclado de arriba, fuerza) y la columna {columna} (volumen del canal 1).',
          dedo: 'Toca donde se cruzan la fila {fila} (teclado de arriba, fuerza) y la columna {columna} (volumen del canal 1): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'La fuerza ya llega al volumen del canal 1. Falta decir cuánto manda.'
        },
        cuanto: {
          titulo: 'Cuánto manda',
          nombre: 'Key Velocity del teclado de arriba',
          donde: 'Brilla en el panel 4, arriba a la derecha, entre los mandos de los teclados.',
          raton: 'Es Key Velocity: cuánto se nota la fuerza. En 0, nada. Súbelo hasta 2.',
          dedo: 'Es Key Velocity: cuánto se nota la fuerza. En 0, nada. Toca el mando y súbelo hasta 2.',
          hecho: 'Con más de 2 la diferencia sería aún mayor, y las notas flojas casi no se oirían.'
        },
        distintas: {
          titulo: 'Ahora sí se nota',
          nombre: ['una tecla, floja', 'una tecla, fuerte'],
          donde: ['Brilla el teclado de arriba, por la parte de atrás de las teclas.', 'Brilla el teclado de arriba, por el borde de las teclas.'],
          raton: ['Toca floja: una tecla muy arriba, donde brilla.', 'Y fuerte: la misma tecla, cerca del borde.'],
          dedo: ['Toca floja: una tecla muy arriba, donde brilla.', 'Y fuerte: la misma tecla, cerca del borde.'],
          hecho: 'Floja, casi un susurro; fuerte, llena. Prueba también a media altura de la tecla.'
        },
        'al-reves': {
          titulo: 'Y al revés',
          nombre: ['Key Velocity del teclado de arriba', 'una tecla, floja', 'una tecla, fuerte'],
          donde: ['Vuelve a los mandos de los teclados, en el panel 4.', 'Brilla el teclado de arriba, por la parte de atrás de las teclas.', 'Brilla el teclado de arriba, por el borde de las teclas.'],
          raton: ['Este mando también baja de 0. Llévalo hasta 2 por debajo de cero.', 'Toca floja: una tecla muy arriba.', 'Y fuerte: la misma tecla, cerca del borde.'],
          dedo: ['Este mando también baja de 0. Llévalo hasta 2 por debajo de cero.', 'Toca floja: una tecla muy arriba.', 'Y fuerte: la misma tecla, cerca del borde.'],
          hecho: 'Cuanto más flojo tocas, más suena. En un piano es imposible; aquí es girar un mando al otro lado.'
        },
        'al-filtro': {
          titulo: 'Cámbiala de sitio',
          nombre: ['quitar el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'Key Velocity del teclado de arriba'],
          donde: ['Brilla en la matriz de control: es el pin que pusiste antes.', 'Brilla en la misma fila de la matriz de control, en otra columna.', 'Vuelve a los mandos de los teclados, en el panel 4.'],
          raton: ['Quita el pin del volumen: haz clic en él, en la fila {fila}, columna {columna}.', 'Ponlo en el filtro: fila {fila} (fuerza) y columna {columna} (frecuencia del filtro paso bajo 1).', 'Vuelve a subir Key Velocity hasta 2, por encima de cero.'],
          dedo: ['Quita el pin del volumen, en la fila {fila}, columna {columna}: un toque lo señala y otro lo quita.', 'Ponlo en el filtro: fila {fila} (fuerza) y columna {columna} (frecuencia del filtro paso bajo 1). Un toque lo señala y otro lo pone.', 'Vuelve a subir Key Velocity hasta 2, por encima de cero.'],
          hecho: 'La misma orden, a otro sitio: ahora la fuerza mueve un filtro, que he cerrado un poco.',
          dato: 'El manual de uso ya lo proponía: la fuerza sirve para mucho más que el volumen, como los filtros o la reverberación.'
        },
        brillo: {
          titulo: 'Oscura y brillante',
          nombre: ['una tecla, floja', 'una tecla, fuerte'],
          donde: ['Brilla el teclado de arriba, por la parte de atrás de las teclas.', 'Brilla el teclado de arriba, por el borde de las teclas.'],
          raton: ['Toca floja: una tecla muy arriba.', 'Y fuerte: la misma tecla, cerca del borde.'],
          dedo: ['Toca floja: una tecla muy arriba.', 'Y fuerte: la misma tecla, cerca del borde.'],
          hecho: 'Floja suena oscura; fuerte, brillante. Ya no cambia solo el volumen: cambia el timbre, como en muchos instrumentos de verdad.'
        }
      }
    },
    'teclado-ligar': {
      titulo: 'Ligar o atacar',
      portada: 'Si bajas una tecla sin soltar la anterior, ¿vuelve a empezar la nota o sigue la que había? En el Synthi lo decide una palanca.',
      montado: 'El teclado de arriba ya manda la altura y el disparo. El sonido ataca fuerte y luego baja. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Mientras dure el tutorial, cada tecla de la pantalla se queda bajada hasta que toques la siguiente.',
      fin: {
        titulo: 'Tú eliges',
        texto: 'Con la palanca arriba, las notas ligadas salen de un solo ataque; abajo, cada una tiene el suyo. Para tocar así en la pantalla fuera del tutorial, elige el modo Legato del teclado.'
      },
      pasos: {
        ligar: {
          titulo: 'Liga cuatro notas',
          nombre: 'cuatro teclas ligadas',
          donde: 'Brilla el teclado de arriba.',
          raton: 'Toca cuatro teclas distintas, una detrás de otra. Cada una se queda bajada hasta la siguiente.',
          dedo: 'Toca cuatro teclas distintas, una detrás de otra. Cada una se queda bajada hasta la siguiente.',
          hecho: 'Solo la primera nota tiene ataque. Las demás cambian de altura, pero siguen dentro de la misma nota, más flojas.',
          pie: 'Arriba, la altura. Debajo, lo que suena: un solo ataque.'
        },
        palanca: {
          titulo: 'Baja la palanca',
          nombre: 'la palanca del teclado de arriba',
          donde: 'Brilla en el panel 4, arriba a la derecha: es la palanca del teclado de arriba.',
          raton: 'Haz clic en la palanca para bajarla. Pasa de «Key Release» a «Key Release or New Pitch»: disparar también con cada nota nueva.',
          dedo: 'Toca la palanca para bajarla. Pasa de «Key Release» a «Key Release or New Pitch»: disparar también con cada nota nueva.',
          hecho: 'Ahora el teclado dispara cada vez que cambia la altura, aunque no hayas soltado la tecla de antes.'
        },
        atacar: {
          titulo: 'Tócalas otra vez',
          nombre: 'cuatro teclas ligadas',
          donde: 'Brilla el teclado de arriba.',
          raton: 'Toca otra vez cuatro teclas distintas, igual que antes.',
          dedo: 'Toca otra vez cuatro teclas distintas, igual que antes.',
          hecho: 'Las mismas teclas, y cada nota vuelve a atacar.',
          pie: 'Un ataque por cada nota.'
        }
      }
    },
    'deslizar-notas': {
      titulo: 'De una nota a otra, resbalando',
      portada: 'Un teclado salta de una nota a la siguiente. Si pones algo que lo frene en medio, la altura resbala, como el dedo por la cuerda de un violín.',
      montado: 'El oscilador 1 suena sin parar y obedece al teclado de arriba. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Órdenes que se pueden cambiar por el camino',
        texto: 'La orden del teclado ha pasado por un aparato antes de llegar al oscilador. Hay tres como este en el panel 4, y frenan cualquier orden, no solo la altura.'
      },
      pasos: {
        saltar: {
          titulo: 'Un salto',
          nombre: 'dos teclas lejanas',
          donde: 'Brilla el teclado de arriba.',
          raton: 'Toca dos teclas lejanas, una grave y una aguda.',
          dedo: 'Toca dos teclas lejanas, una grave y una aguda.',
          hecho: 'La nota salta de golpe. El oscilador hace lo que le dicen, en el momento.',
          pie: 'La altura, a saltos.'
        },
        'en-medio': {
          titulo: 'Pon el freno en medio',
          nombre: ['quitar el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control: es el pin que une el teclado y el oscilador.', 'Brilla en la misma fila de la matriz de control, en otra columna.', 'Brilla más allá, en otra fila de la matriz de control.'],
          raton: ['Quita el pin que une el teclado y el oscilador: haz clic en él, en la fila {fila}, columna {columna}.', 'El teclado, al limitador: haz clic en la fila {fila} (altura) y la columna {columna} (Slew Limiter 1).', 'Y el limitador, al oscilador: haz clic en la fila {fila} (Slew Limiter 1) y la columna {columna} (frecuencia del oscilador 1).'],
          dedo: ['Quita el pin que une el teclado y el oscilador, en la fila {fila}, columna {columna}: un toque lo señala y otro lo quita.', 'El teclado, al limitador: fila {fila} (altura) y columna {columna} (Slew Limiter 1). Un toque lo señala y otro lo pone.', 'Y el limitador, al oscilador: fila {fila} (Slew Limiter 1) y columna {columna} (frecuencia del 1).'],
          hecho: 'El mismo camino, con una parada: teclado, limitador y oscilador. Aún suena como antes, porque el freno está a 0.'
        },
        frenar: {
          titulo: 'Frénalo',
          nombre: 'el mando del Slew Limiter 1',
          donde: 'Brilla en el panel 4, arriba a la derecha: es el Slew Limiter 1.',
          raton: 'Súbelo hasta 9, o muy poco más. Por debajo de 8 apenas se nota, y pasado 9 y medio la nota casi no se mueve.',
          dedo: 'Toca el mando y súbelo hasta 9, o muy poco más. Por debajo de 8 apenas se nota, y pasado 9 y medio la nota casi no se mueve.',
          hecho: 'El limitador ya no deja que la orden cambie de golpe: tiene que ir por el camino.'
        },
        resbalar: {
          titulo: 'Y ahora resbala',
          nombre: 'dos teclas lejanas',
          donde: 'Brilla el teclado de arriba.',
          raton: 'Toca otra vez una tecla grave y una aguda.',
          dedo: 'Toca otra vez una tecla grave y una aguda.',
          hecho: 'La nota recorre todo lo que hay entre las dos. Con teclas vecinas se nota poco; cuanto más lejos, más largo es el viaje.',
          pie: 'La altura, resbalando.'
        }
      }
    },
    'dos-teclados': {
      titulo: 'Dos teclados, dos voces',
      portada: 'Los dos teclados son independientes: cada uno puede llevar su propio sonido. Vas a montar el de abajo para tocar a dos voces.',
      montado: 'El de arriba ya tiene su voz, un seno. Al de abajo le espera otra, con triángulo, a falta de sus pines. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Mientras dure el tutorial, cada tecla de la pantalla se queda bajada hasta que toques otra del mismo teclado: así suenan los dos a la vez.',
      fin: {
        titulo: 'Música a dos voces',
        texto: 'Cada teclado, con su oscilador, su envolvente y su canal. Las teclas de la pantalla vuelven a soltarse solas al salir; para tocar así, elige el modo Legato del teclado.',
        dato: 'Es el montaje que el manual de uso del Synthi 100 da para empezar con los teclados. Allí lleva también la fuerza al volumen.'
      },
      pasos: {
        arriba: {
          titulo: 'La voz de arriba',
          nombre: 'el teclado de arriba',
          donde: 'Brilla el teclado de arriba.',
          raton: 'Toca dos teclas del teclado de arriba.',
          dedo: 'Toca dos teclas del teclado de arriba.',
          hecho: 'Un seno, suave. Sale del oscilador 1, por la envolvente 1 y el canal 1.'
        },
        pines: {
          titulo: 'Conecta el de abajo',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control, a la derecha del pupitre.', 'Sigue en la matriz de control, en otra fila.'],
          raton: ['La altura: haz clic en la fila {fila} (teclado de abajo, altura) y la columna {columna} (frecuencia del oscilador 2).', 'El disparo: haz clic en la fila {fila} (teclado de abajo, disparo) y la columna {columna} (disparo de la envolvente 2).'],
          dedo: ['La altura: fila {fila} (teclado de abajo, altura) y columna {columna} (oscilador 2). Un toque lo señala y otro lo pone.', 'El disparo: fila {fila} (teclado de abajo, disparo) y columna {columna} (envolvente 2). Un toque lo señala y otro lo pone.'],
          hecho: 'Altura y disparo, igual que arriba, pero al oscilador 2 y a la envolvente 2.'
        },
        cuanto: {
          titulo: 'Dale fuerza al disparo',
          nombre: 'Env. Control del teclado de abajo',
          donde: 'Brilla en el panel 4, arriba a la derecha, entre los mandos del teclado de abajo.',
          raton: 'Sube Env. Control del teclado de abajo hasta 5. Cada teclado tiene los suyos.',
          dedo: 'Toca Env. Control del teclado de abajo y súbelo hasta 5. Cada teclado tiene los suyos.',
          hecho: 'Ya puede disparar su envolvente.'
        },
        abajo: {
          titulo: 'La voz de abajo',
          nombre: 'el teclado de abajo',
          donde: 'Ahora brilla el teclado de abajo.',
          raton: 'Toca dos teclas del teclado de abajo.',
          dedo: 'Toca dos teclas del teclado de abajo.',
          hecho: 'Un triángulo, con un poco más de brillo. La tecla se queda bajada: así puedes ponerle otra voz encima.'
        },
        juntos: {
          titulo: 'Los dos a la vez',
          nombre: 'los dos teclados a la vez',
          donde: 'Brilla el teclado de arriba.',
          raton: 'Deja una tecla bajada en el teclado de abajo y toca tres distintas en el de arriba.',
          dedo: 'Deja una tecla bajada en el teclado de abajo y toca tres distintas en el de arriba.',
          hecho: 'Una nota larga abajo y una melodía encima. Cambia la de abajo cuando quieras: cada mano va por su lado.'
        }
      }
    },
    'la-salida': {
      titulo: 'La salida',
      portada: 'Ponte auriculares, o usa dos altavoces. Cada canal de salida tiene su volumen, su filtro y su sitio, entre la izquierda y la derecha.',
      montado: 'El oscilador 1 va al canal 1, con el volumen a cero. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'En el altavoz de un móvil casi no se nota de qué lado viene el sonido. Lo demás sí se oye.',
      fin: {
        titulo: 'Un sitio para cada sonido',
        texto: 'Level dice cuánto; Filter, si oscuro o fino; y Pan, dónde. Con ocho canales puedes poner ocho sonidos, cada uno en su sitio.',
        dato: 'En el Synthi, los canales 1 a 4 se reparten entre dos altavoces y los 5 a 8 entre otros dos. Aquí, si no lo cambias en Ajustes, van todos a los mismos dos.'
      },
      pasos: {
        nivel: {
          titulo: 'Cuánto suena',
          nombre: 'el volumen del canal 1',
          donde: 'Brilla en el pupitre, a la derecha: es el deslizador del canal de salida 1.',
          raton: 'Sube el volumen del canal 1 hasta 6.',
          dedo: 'Sube el volumen del canal 1 hasta 6: toca el mando y arrástralo recto hacia arriba.',
          hecho: 'Es una nota grave y áspera, y suena igual por los dos lados: por eso parece que viene del medio.'
        },
        izquierda: {
          titulo: 'A la izquierda',
          nombre: 'el Pan del canal 1',
          donde: 'Brilla en el pupitre, a la derecha, encima del volumen del canal 1: es Pan.',
          raton: 'Gira Pan del todo a la izquierda: arrástralo hacia abajo, hasta el tope.',
          dedo: 'Gira Pan del todo a la izquierda: toca el mando y arrástralo hacia abajo, hasta el tope.',
          hecho: 'El sonido se ha ido a la izquierda. Por la derecha ya no sale casi nada.',
          antes: 'Oír en el medio',
          ahora: 'Volver a la izquierda'
        },
        derecha: {
          titulo: 'A la derecha',
          nombre: 'el Pan del canal 1',
          donde: 'Brilla en el pupitre, a la derecha, encima del volumen del canal 1: es Pan.',
          raton: 'Ahora, despacio, hasta el otro lado: arrastra Pan hacia arriba, hasta el tope.',
          dedo: 'Ahora, despacio, hasta el otro lado: arrastra Pan hacia arriba, hasta el tope. Puedes hacerlo en varias veces.',
          hecho: 'Ha cruzado de un lado al otro. La nota es la misma: solo cambia de sitio.',
          antes: 'Oír a la izquierda',
          ahora: 'Volver a la derecha'
        },
        filtro: {
          titulo: 'Oscuro o fino',
          nombre: 'el Filter del canal 1',
          donde: 'Brilla en el pupitre, a la derecha, encima de Pan: es Filter.',
          raton: 'El sonido, otra vez en el medio. Arrastra Filter hacia abajo, hasta low, y escucha. Luego, hacia arriba, hasta high.',
          dedo: 'El sonido, otra vez en el medio. Arrastra Filter hacia abajo, hasta low, y escucha. Luego, hacia arriba, hasta high.',
          hecho: 'En high, fino y más flojo: se han ido los graves. En low, oscuro: se van los agudos. En el centro, tal cual.',
          antes: 'Oír en low',
          ahora: 'Volver a high'
        },
        'canal-2': {
          titulo: 'Otro sonido, otro canal',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el volumen del canal 2'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla en el pupitre, a la derecha: es el deslizador del canal de salida 2.'],
          raton: ['He dejado Filter en el centro. Haz clic donde se cruzan la fila {fila} (oscilador 2, triángulo) y la columna {columna} (canal 2).', 'Sube el volumen del canal 2 hasta 6.'],
          dedo: ['He dejado Filter en el centro. Toca donde se cruzan la fila {fila} (oscilador 2, triángulo) y la columna {columna} (canal 2).', 'Sube el volumen del canal 2 hasta 6.'],
          hecho: 'Ahora son dos sonidos, uno grave y otro más agudo y liso. Como salen los dos del medio, casi parecen uno.'
        },
        repartir: {
          titulo: 'Cada uno en su lado',
          nombre: ['el Pan del canal 1', 'el Pan del canal 2'],
          donde: ['Brilla en el pupitre, a la derecha: es el Pan del canal 1.', 'Brilla en el pupitre, a la derecha: es el Pan del canal 2.'],
          raton: ['Pan del canal 1, del todo a la izquierda.', 'Y Pan del canal 2, del todo a la derecha.'],
          dedo: ['Pan del canal 1, del todo a la izquierda.', 'Y Pan del canal 2, del todo a la derecha.'],
          hecho: 'El grave, a la izquierda, y el agudo, a la derecha: ahora se distinguen sin esfuerzo, y ninguno ha cambiado.',
          antes: 'Oír los dos en el medio',
          ahora: 'Volver a repartirlos'
        }
      }
    },
    'reverberacion-de-muelle': {
      titulo: 'La reverberación de muelle',
      portada: 'El Synthi de Cuenca lleva dentro dos muelles de verdad: el sonido los recorre y vuelve con una cola detrás, como en una sala grande.',
      montado: 'El oscilador 1 pasa por la envolvente 1, que lo deja en un golpe corto. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'La cola es floja: mejor con auriculares o altavoces.',
      fin: {
        titulo: 'Lo último de la cadena',
        texto: 'Si quieres oír la cola entera, los muelles van al final, justo antes del canal de salida. Antes de otra cosa también sirven: no para dar espacio, sino para cambiar el timbre.',
        dato: 'Los dos muelles no son iguales: por uno, el sonido tarda 35 milésimas de segundo en llegar, y por el otro, 40. La cola más larga dura 2,4 segundos.'
      },
      pasos: {
        seco: {
          titulo: 'Un golpe seco',
          nombre: 'el pulsador de la envolvente 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.',
          raton: 'Pulsa dos veces el botón negro, con una pausa en medio.',
          dedo: 'Pulsa dos veces el botón negro, con una pausa en medio.',
          hecho: 'Un golpe, y silencio enseguida. Quédate con ese silencio: es lo que van a llenar los muelles.'
        },
        desviar: {
          titulo: 'Que pase por los muelles',
          nombre: ['el pin que sobra, fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla otro agujero de la misma matriz.', 'Y queda uno, el de salida.'],
          raton: [
            'Quita el pin que lleva la envolvente al canal: haz clic en él (fila {fila}, columna {columna}).',
            'Mete la envolvente en la reverberación: haz clic donde se cruzan la fila {fila} (envolvente 1) y la columna {columna} (reverberación).',
            'Y sácala por el canal 1: fila {fila} (reverberación), columna {columna} (canal 1).'
          ],
          dedo: [
            'Quita el pin que lleva la envolvente al canal: tócalo (fila {fila}, columna {columna}).',
            'Mete la envolvente en la reverberación: toca donde se cruzan la fila {fila} (envolvente 1) y la columna {columna} (reverberación).',
            'Y sácala por el canal 1: fila {fila} (reverberación), columna {columna} (canal 1).'
          ],
          hecho: 'El golpe ya entra en los muelles y vuelve por la matriz. Todavía no se oye nada: falta abrirles la salida.'
        },
        level: {
          titulo: 'Level: cuánto sale',
          nombre: ['Level, de la reverberación', 'el pulsador de la envolvente 1'],
          donde: ['Brilla abajo del todo del panel 1: es Level, de Reverberation.', 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.'],
          raton: ['Sube Level hasta 7: arrástralo hacia arriba.', 'Y pulsa el botón negro.'],
          dedo: ['Sube Level hasta 7: toca el mando y arrástralo hacia arriba.', 'Y pulsa el botón negro.'],
          hecho: 'El golpe vuelve, tan seco como antes: con Mix a 0 pasa solo el sonido directo, sin muelles.'
        },
        mix: {
          titulo: 'Mix: cuánto muelle',
          nombre: ['Mix, de la reverberación', 'el pulsador de la envolvente 1'],
          donde: ['Brilla abajo del todo del panel 1: es Mix, de Reverberation.', 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.'],
          raton: ['Sube Mix hasta la mitad, 5.', 'Pulsa dos veces el botón negro, y espera cada vez a que se apague.'],
          dedo: ['Sube Mix hasta la mitad, 5.', 'Pulsa dos veces el botón negro, y espera cada vez a que se apague.'],
          hecho: 'El mismo golpe, y ahora con una cola que tarda más de un segundo en apagarse. En medio suenan las dos cosas: el golpe y los muelles.'
        },
        'solo-muelles': {
          titulo: 'Solo los muelles',
          nombre: ['Mix, de la reverberación', 'el pulsador de la envolvente 1'],
          donde: ['Brilla abajo del todo del panel 1: es Mix, de Reverberation.', 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.'],
          raton: ['Sube Mix hasta el tope, 10.', 'Y pulsa dos veces el botón negro.'],
          dedo: ['Sube Mix hasta el tope, 10.', 'Y pulsa dos veces el botón negro.'],
          hecho: 'Ya no queda sonido directo: solo lo que devuelven los muelles, más lejano. Cambia con el botón de abajo y vuelve a pulsar GATE.',
          antes: 'Quitar los muelles',
          ahora: 'Volver a los muelles'
        },
        antes: {
          titulo: '¿Y si van antes?',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pulsador de la envolvente 1'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.'],
          raton: [
            'He dejado Mix en 5 y he cambiado el orden: el oscilador va primero a los muelles. Llévalos tú a la envolvente: fila {fila} (reverberación), columna {columna} (envolvente 1).',
            'Y pulsa dos veces el botón negro.'
          ],
          dedo: [
            'He dejado Mix en 5 y he cambiado el orden: el oscilador va primero a los muelles. Llévalos tú a la envolvente: fila {fila} (reverberación), columna {columna} (envolvente 1).',
            'Y pulsa dos veces el botón negro.'
          ],
          hecho: 'Los muelles están puestos, pero la cola ha desaparecido: la envolvente viene detrás, y al cerrarse la corta.'
        },
        'al-final': {
          titulo: 'Otra vez al final',
          nombre: 'el pulsador de la envolvente 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.',
          raton: 'He puesto los pines como estaban: primero la envolvente y después los muelles. Pulsa dos veces el botón negro.',
          dedo: 'He puesto los pines como estaban: primero la envolvente y después los muelles. Pulsa dos veces el botón negro.',
          hecho: 'Vuelve la cola. Los mandos son los mismos: solo ha cambiado el orden.'
        }
      }
    },
    'el-eco': {
      titulo: 'El eco',
      portada: 'Los muelles dejan una cola. El eco, una sola repetición, limpia; pero si la haces entrar otra vez, se repite y se repite.',
      montado: 'El oscilador 1 pasa por la envolvente 1, que lo deja en un golpe corto. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Volumen bajo: al final hay un silbido.',
      fin: {
        titulo: 'Entre el eco y el silbido',
        texto: 'Lo más vivo de Feedback está cerca del final: a 7, el golpe se apaga en segundo y medio; a 9, tarda más de nueve. Desde 9,5, más o menos, ya no se apaga. Sube despacio, y con la mano en el mando.',
        dato: 'El manual de uso da medio segundo como el retardo más largo, y llama «interesante» a esa oscilación. El retardo y el Mix también se pueden mover por voltaje.'
      },
      pasos: {
        seco: {
          titulo: 'El golpe, solo',
          nombre: 'el pulsador de la envolvente 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.',
          raton: 'Pulsa dos veces el botón negro, con una pausa en medio.',
          dedo: 'Pulsa dos veces el botón negro, con una pausa en medio.',
          hecho: 'Un golpe corto y nada más. Es el que vamos a repetir.'
        },
        desviar: {
          titulo: 'Que pase por el eco',
          nombre: ['el pin que sobra, fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pulsador de la envolvente 1'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla otro agujero de la misma matriz.', 'Y queda uno, el de salida.', 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.'],
          raton: [
            'Quita el pin que lleva la envolvente al canal: haz clic en él (fila {fila}, columna {columna}).',
            'Mete la envolvente en el eco: haz clic donde se cruzan la fila {fila} (envolvente 1) y la columna {columna} (eco).',
            'Y sácala por el canal 1: fila {fila} (eco), columna {columna} (canal 1).',
            'Pulsa el botón negro.'
          ],
          dedo: [
            'Quita el pin que lleva la envolvente al canal: tócalo (fila {fila}, columna {columna}).',
            'Mete la envolvente en el eco: toca donde se cruzan la fila {fila} (envolvente 1) y la columna {columna} (eco).',
            'Y sácala por el canal 1: fila {fila} (eco), columna {columna} (canal 1).',
            'Pulsa el botón negro.'
          ],
          hecho: 'Suena igual que antes. El golpe ya pasa por el eco, pero con Mix a 0 no se añade ninguna repetición.'
        },
        mix: {
          titulo: 'Mix: la repetición',
          nombre: ['Mix, del eco', 'el pulsador de la envolvente 1'],
          donde: ['Brilla abajo, en el panel 1: es Mix, de Echo A.D.L.', 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.'],
          raton: ['Sube Mix hasta el tope, 10: arrástralo hacia arriba.', 'Pulsa dos veces el botón negro, y espera cada vez a la repetición.'],
          dedo: ['Sube Mix hasta el tope, 10: toca el mando y arrástralo hacia arriba.', 'Pulsa dos veces el botón negro, y espera cada vez a la repetición.'],
          hecho: 'Medio segundo después, el golpe vuelve una vez, algo más flojo. El de verdad sigue sonando igual: Mix no lo quita, solo añade la repetición.'
        },
        delay: {
          titulo: 'Delay: cuánto tarda',
          nombre: ['Delay, del eco', 'el pulsador de la envolvente 1'],
          donde: ['Brilla abajo, en el panel 1: es Delay, de Echo A.D.L.', 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.'],
          raton: ['Baja Delay de 10 a 7.', 'Y pulsa dos veces el botón negro.'],
          dedo: ['Baja Delay de 10 a 7.', 'Y pulsa dos veces el botón negro.'],
          hecho: 'La repetición llega tan pronto que se pega al golpe: ya no se oyen dos. Cambia con el botón de abajo y vuelve a pulsar GATE.',
          antes: 'Separarla',
          ahora: 'Volver a pegarla'
        },
        feedback: {
          titulo: 'Feedback: que se repita',
          nombre: ['Feedback, del eco', 'el pulsador de la envolvente 1'],
          donde: ['Brilla abajo, en el panel 1: es Feedback, de Echo A.D.L.', 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.'],
          raton: ['He dejado Delay en 9. Sube Feedback hasta 7,5.', 'Pulsa el botón negro y espera a que se apague.'],
          dedo: ['He dejado Delay en 9. Sube Feedback hasta 7,5.', 'Pulsa el botón negro y espera a que se apague.'],
          hecho: 'Ahora son varias, unas cuatro por segundo, y cada una más floja: lo que sale del eco vuelve a entrar en él.'
        },
        'sin-fin': {
          titulo: 'Hasta que no para',
          nombre: 'Feedback, del eco',
          donde: 'Brilla abajo, en el panel 1: es Feedback, de Echo A.D.L.',
          raton: 'Va a silbar: por si acaso, he bajado Level a 3. Sube Feedback hasta el tope, 10, y espera sin pulsar nada.',
          dedo: 'Va a silbar: por si acaso, he bajado Level a 3. Sube Feedback hasta el tope, 10, y espera sin pulsar nada.',
          hecho: 'En unos segundos crece un silbido agudo, y no se apaga. Cada vuelta sale más fuerte que la anterior, hasta que el circuito no da más. Para pararlo, sigue.'
        },
        volver: {
          titulo: 'Cómo se vuelve',
          nombre: ['Feedback, del eco', 'el pulsador de la envolvente 1'],
          donde: ['Brilla abajo, en el panel 1: es Feedback, de Echo A.D.L.', 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.'],
          raton: ['Baja Feedback del todo, a 0.', 'Y pulsa el botón negro.'],
          dedo: ['Baja Feedback del todo, a 0.', 'Y pulsa el botón negro.'],
          hecho: 'El silbido se calla en menos de medio segundo, y el golpe vuelve a tener una sola repetición. Si algún día se te dispara, ya sabes qué mando bajar.'
        }
      }
    },
    'el-sonido-que-gira': {
      titulo: 'El sonido que gira',
      portada: 'Ponte auriculares, o usa dos altavoces. Vas a hacer que un sonido se pasee solo, de un lado a otro, sin tocar Pan.',
      montado: 'El oscilador 1 sale por el canal 1, todo a la izquierda. El canal 2 espera, todo a la derecha. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'En el altavoz de un móvil casi no se nota de qué lado viene el sonido.',
      fin: {
        titulo: 'Dos volúmenes, un paseo',
        texto: 'Ningún voltaje puede mover Pan, pero sí el volumen de cada canal. Si uno sube mientras el otro baja, el oído pone el sonido en un sitio, y ese sitio se mueve.',
        dato: 'Peter Grogono lo explicaba en 1972 para los Synthi pequeños: a mano, con los mandos de Pan; solo, con la envolvente.'
      },
      pasos: {
        'dos-lados': {
          titulo: 'El mismo, por los dos lados',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de sonido, en el pupitre, a la izquierda.',
          raton: 'Ahora suena solo a la izquierda. Llévalo también al canal 2: haz clic donde se cruzan la fila {fila} (oscilador 1, sierra) y la columna {columna} (canal 2).',
          dedo: 'Ahora suena solo a la izquierda. Llévalo también al canal 2: toca donde se cruzan la fila {fila} (oscilador 1, sierra) y la columna {columna} (canal 2).',
          hecho: 'El mismo sonido sale igual de fuerte por los dos lados, y parece que viene del medio.'
        },
        'un-lado': {
          titulo: 'Un lado sube y baja',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el seno del oscilador 10'],
          donde: ['Brilla en la matriz de control, a la derecha del pupitre.', 'Brilla en el oscilador 10: es el mando de su seno.'],
          raton: ['Que el oscilador 10, el lento, mande en el volumen del canal 1: fila {fila} (oscilador 10, seno), columna {columna}.', 'Sube el seno del oscilador 10 hasta 6 y medio.'],
          dedo: ['Que el oscilador 10, el lento, mande en el volumen del canal 1: fila {fila} (oscilador 10, seno), columna {columna}.', 'Sube el seno del oscilador 10 hasta 6 y medio.'],
          hecho: 'La izquierda crece y se va; la derecha está quieta. El sonido ya se mueve, pero cojea: falta el otro lado.',
          pie: 'El volumen de la izquierda.'
        },
        'del-reves': {
          titulo: 'Y el otro, al revés',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'Gain del Invertor'],
          donde: ['Brilla en la misma fila de la matriz de control.', 'Brilla en la fila del Invertor, en la matriz de control.', 'Brilla en el panel 4, arriba a la derecha: es Gain, del Invertor.'],
          raton: ['Lleva el oscilador 10 también al Invertor: fila {fila}, columna {columna}.', 'Y el Invertor, al volumen del canal 2: fila {fila}, columna {columna}.', 'Baja Gain de 0 a menos 5, hasta el tope: ahí le da la vuelta al voltaje.'],
          dedo: ['Lleva el oscilador 10 también al Invertor: fila {fila}, columna {columna}.', 'Y el Invertor, al volumen del canal 2: fila {fila}, columna {columna}.', 'Toca Gain y bájalo de 0 a menos 5, hasta el tope: ahí le da la vuelta al voltaje.'],
          hecho: 'Cuando un lado sube, el otro baja: el sonido va y viene. Sin la vuelta, suben y bajan juntos, y no se mueve del medio.',
          antes: 'Oír sin la vuelta',
          ahora: 'Volver al paseo'
        },
        despacio: {
          titulo: 'Despacio',
          nombre: 'la frecuencia del oscilador 10',
          donde: 'Brilla en el oscilador 10: es el mando negro, el de la frecuencia.',
          raton: 'Baja la frecuencia del oscilador 10, de 6 a casi 5.',
          dedo: 'Baja la frecuencia del oscilador 10, de 6 a casi 5. Toca el mando y arrástralo hacia abajo.',
          hecho: 'Tarda unos cinco segundos en ir y volver: da tiempo a seguirlo. En el medio suena algo más flojo que a los lados.'
        },
        deprisa: {
          titulo: 'Deprisa',
          nombre: 'la frecuencia del oscilador 10',
          donde: 'Es el mismo mando negro del oscilador 10.',
          raton: 'La he vuelto a dejar en 6. Súbela hasta 7 y medio.',
          dedo: 'La he vuelto a dejar en 6. Súbela hasta 7 y medio; puedes hacerlo en varias veces.',
          hecho: 'Tres o cuatro idas y vueltas por segundo: más que pasearse, el sonido tiembla entre los dos lados.'
        },
        'un-viaje': {
          titulo: 'Un solo viaje',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pulsador de la envolvente 1'],
          donde: ['Brilla en la matriz de control, en la fila de la envolvente 1.', 'Brilla en la misma fila.', 'Brilla en la envolvente 1: es su pulsador, GATE.'],
          raton: ['He quitado el oscilador 10. Que mande la envolvente 1 en el volumen del canal 1: fila {fila}, columna {columna}.', 'Y también en el Invertor: fila {fila}, columna {columna}.', 'Mantén apretado GATE tres segundos y suéltalo.'],
          dedo: ['He quitado el oscilador 10. Que mande la envolvente 1 en el volumen del canal 1: fila {fila}, columna {columna}.', 'Y también en el Invertor: fila {fila}, columna {columna}.', 'Mantén el dedo en GATE tres segundos y suéltalo.'],
          hecho: 'Sale del medio, se va a la izquierda y se queda allí mientras aprietas. Al soltar, vuelve al medio.'
        }
      }
    },
    'tu-voz-en-el-synthi': {
      titulo: 'Tu voz en el Synthi',
      portada: 'Ponte auriculares: con altavoces, el micrófono se oye a sí mismo y puede pitar. Vas a pasar tu voz por un filtro y por un modulador de anillo.',
      montado: 'La entrada 1 está cerrada, y lo demás, preparado sin conectar. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Se te pedirá permiso para usar el micrófono. Tu voz no se envía a ninguna parte, y solo se graba si pones tú la grabadora.',
      fin: {
        titulo: 'Un sonido más',
        texto: 'Para el Synthi, tu voz es un sonido como el de un oscilador: va por la matriz a donde le pongas el pin. Prueba con el eco o con la reverberación, y siempre con auriculares.',
        dato: 'El manual de uso cuenta ocho entradas. Son para señales más fuertes que la de un micrófono, que necesitaba un amplificador aparte. Aquí se conecta sin más.'
      },
      pasos: {
        pin: {
          titulo: 'Conecta el micrófono',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de sonido, en el pupitre, a la izquierda.',
          raton: 'Haz clic donde se cruzan la fila {fila} (entrada 1) y la columna {columna} (canal 1). Si te preguntan por el micrófono, di que sí.',
          dedo: 'Toca donde se cruzan la fila {fila} (entrada 1) y la columna {columna} (canal 1). Si te preguntan por el micrófono, di que sí.',
          hecho: 'El pin está, pero la entrada sigue cerrada: con Level a 0 no se oye nada.'
        },
        abrir: {
          titulo: 'Abre la entrada, hablando',
          nombre: 'el mando 1 de Input Amplifier Level',
          donde: 'Brilla en el panel 2: es el mando 1 de Input Amplifier Level.',
          raton: 'Habla sin parar y sube el mando despacio, hasta 8. Si empieza a pitar, bájalo.',
          dedo: 'Habla sin parar y sube el mando despacio, hasta 8. Si empieza a pitar, bájalo.',
          hecho: 'Esa voz es la tuya, y sale del Synthi. Si te oyes poco, sube un poco más: cada punto se nota.'
        },
        'al-filtro': {
          titulo: 'Tu voz, al filtro',
          nombre: ['el pin que sobra, fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla otro agujero de la misma matriz.', 'Y queda uno, el de salida.'],
          raton: [
            'Quita el pin que lleva tu voz al canal: haz clic en él (fila {fila}, columna {columna}).',
            'Métela en el filtro: haz clic donde se cruzan la fila {fila} (entrada 1) y la columna {columna} (filtro 1).',
            'Y sácala por el canal 1: fila {fila} (filtro 1), columna {columna} (canal 1).'
          ],
          dedo: [
            'Quita el pin que lleva tu voz al canal: tócalo (fila {fila}, columna {columna}).',
            'Métela en el filtro: toca donde se cruzan la fila {fila} (entrada 1) y la columna {columna} (filtro 1).',
            'Y sácala por el canal 1: fila {fila} (filtro 1), columna {columna} (canal 1).'
          ],
          hecho: 'Di algo: suena igual que antes. El filtro está abierto del todo y lo deja pasar todo.'
        },
        tapar: {
          titulo: 'Una voz tapada',
          nombre: 'la frecuencia del filtro 1',
          donde: 'Brilla la frecuencia del filtro 1, en el panel 1, arriba a la izquierda.',
          raton: 'He dejado la frecuencia en 6. Bájala hasta 4,5 mientras hablas.',
          dedo: 'He dejado la frecuencia en 6. Bájala hasta 4,5 mientras hablas.',
          hecho: 'Más floja y apagada, como si hablaras con la mano en la boca: el filtro le quita lo agudo. Compara con el botón de abajo, sin dejar de hablar.',
          antes: 'Destaparla',
          ahora: 'Volver a taparla'
        },
        'al-anillo': {
          titulo: 'Tu voz, por el anillo',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla otro agujero de la misma matriz.', 'Y queda uno, el de salida.'],
          raton: [
            'He quitado los pines del filtro. Mete tu voz en el anillo: haz clic en la fila {fila} (entrada 1), columna {columna} (anillo 1, A).',
            'Y en su otra entrada, un oscilador: fila {fila} (oscilador 1), columna {columna} (anillo 1, B).',
            'Sácalo por el canal 1: fila {fila} (anillo 1), columna {columna} (canal 1).'
          ],
          dedo: [
            'He quitado los pines del filtro. Mete tu voz en el anillo: toca la fila {fila} (entrada 1), columna {columna} (anillo 1, A).',
            'Y en su otra entrada, un oscilador: fila {fila} (oscilador 1), columna {columna} (anillo 1, B).',
            'Sácalo por el canal 1: fila {fila} (anillo 1), columna {columna} (canal 1).'
          ],
          hecho: 'Habla: una voz de robot, algo más floja. Y si te callas, se calla. El anillo multiplica tu voz por el oscilador, y sin una de las dos cosas no sale nada.'
        },
        subir: {
          titulo: 'Más arriba',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla la frecuencia del oscilador 1, en el panel de los osciladores.',
          raton: 'Sube la frecuencia del oscilador 1 de 5 a 6, hablando o cantando una nota.',
          dedo: 'Sube la frecuencia del oscilador 1 de 5 a 6, hablando o cantando una nota.',
          hecho: 'Cada parte de tu voz se rompe en dos, una más aguda y otra más grave. Cuanto más alto va el oscilador, más se separan, y menos se parece a ti.',
          antes: 'Bajar a 5',
          ahora: 'Volver a 6'
        },
        cerrar: {
          titulo: 'Cierra la entrada',
          nombre: 'el mando 1 de Input Amplifier Level',
          donde: 'Brilla en el panel 2: es el mando 1 de Input Amplifier Level.',
          raton: 'Baja el mando del todo, a 0.',
          dedo: 'Baja el mando del todo, a 0.',
          hecho: 'Silencio, aunque hables. Si algún día algo empieza a pitar, este es el mando que hay que bajar.'
        }
      }
    },
    'la-voz-manda': {
      titulo: 'La voz manda',
      portada: 'Ponte auriculares: con altavoces, el micrófono oye también al Synthi, y se lía. Vas a abrir un filtro sin tocarlo, solo hablando.',
      montado: 'Un oscilador zumba detrás de un filtro casi cerrado: no se oye. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Se te pedirá permiso para usar el micrófono. Tu voz no se envía a ninguna parte, y solo se graba si pones tú la grabadora.',
      fin: {
        titulo: 'Un sonido que manda',
        texto: 'El seguidor saca un voltaje de lo fuerte que suena algo, y ese voltaje va a donde quieras. Prueba a llevarlo también a la frecuencia del oscilador: el zumbido subirá cuando hables.',
        dato: 'El manual de uso lo piensa para tocar en directo: una flauta, por el micrófono, puede llevar un filtro con su propio volumen.'
      },
      pasos: {
        escuchar: {
          titulo: 'Tu voz, al seguidor',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de sonido, en el pupitre, a la izquierda.',
          raton: 'Haz clic donde se cruzan la fila {fila} (entrada 1) y la columna {columna} (seguidor 1). Si te preguntan por el micrófono, di que sí.',
          dedo: 'Toca donde se cruzan la fila {fila} (entrada 1) y la columna {columna} (seguidor 1). Si te preguntan por el micrófono, di que sí.',
          hecho: 'Hablas y no se oye nada: tu voz no sale por ningún sitio. El seguidor de envolvente solo mide lo fuerte que hablas, y lo convierte en un voltaje.'
        },
        'al-mando': {
          titulo: 'El voltaje, al filtro',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, en el pupitre, a la derecha.',
          raton: 'Haz clic donde se cruzan la fila {fila} (seguidor 1) y la columna {columna} (frecuencia del filtro 1).',
          dedo: 'Toca donde se cruzan la fila {fila} (seguidor 1) y la columna {columna} (frecuencia del filtro 1).',
          hecho: 'Todavía nada, aunque hables. El camino está, pero el mando del seguidor, Range, está en 5, y ahí no deja pasar ningún voltaje.'
        },
        mandar: {
          titulo: 'Habla, y se abre',
          nombre: 'el Range del seguidor 1',
          donde: 'Brilla en el panel 4: es el mando Range del seguidor de envolvente 1 (Envelope Follower 1).',
          raton: 'Sube Range de 5 a 8, hablando.',
          dedo: 'Sube Range de 5 a 8, hablando.',
          hecho: 'Hablas y zumba; callas y se calla. Lo que oyes es el oscilador: tu voz solo abre el filtro. Prueba ahora muy flojo y luego fuerte: cuanto más fuerte hablas, más se abre.',
          antes: 'Volver a 5',
          ahora: 'Ponerlo en 8'
        },
        tope: {
          titulo: 'Demasiado fino de oído',
          nombre: 'el Range del seguidor 1',
          donde: 'Brilla en el panel 4: es el mando Range del seguidor de envolvente 1 (Envelope Follower 1).',
          raton: 'Sube Range del todo, a 10, y habla flojo.',
          dedo: 'Sube Range del todo, a 10, y habla flojo.',
          hecho: 'Ahora hasta un susurro lo abre casi entero, y entre flojo y fuerte apenas cambia. Puede que ni al callar se cierre: le basta con el ruido de tu habitación.',
          antes: 'Volver a 8',
          ahora: 'Ponerlo en 10'
        },
        'al-reves': {
          titulo: 'Del revés',
          nombre: 'el Range del seguidor 1',
          donde: 'Brilla en el panel 4: es el mando Range del seguidor de envolvente 1 (Envelope Follower 1).',
          raton: 'He abierto a medias el filtro y he dejado Range en 5: el zumbido suena solo. Baja Range a 3, y habla.',
          dedo: 'He abierto a medias el filtro y he dejado Range en 5: el zumbido suena solo. Baja Range a 3, y habla.',
          hecho: 'Al hablar, el zumbido se aparta; al callar, vuelve. Por debajo de 5, el voltaje sale del revés y cierra el filtro. En la radio se hace algo parecido: la música baja cuando alguien habla.',
          antes: 'Volver a 5',
          ahora: 'Ponerlo en 3'
        },
        'la-tuya': {
          titulo: 'Tu voz se abre la puerta',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de sonido, en el pupitre, a la izquierda.',
          raton: 'He quitado el oscilador y he vuelto a poner Range en 8. Con los auriculares puestos, mete tu voz en el filtro: haz clic en la fila {fila} (entrada 1), columna {columna} (filtro 1).',
          dedo: 'He quitado el oscilador y he vuelto a poner Range en 8. Con los auriculares puestos, mete tu voz en el filtro: toca la fila {fila} (entrada 1), columna {columna} (filtro 1).',
          hecho: 'Esta sí es tu voz, y ella misma abre el filtro. Fuerte, suena clara; floja, más apagada y mucho más lejos. Y al callar se cierra, y se lleva el ruido de fondo. Compara con el filtro abierto.',
          antes: 'Filtro abierto',
          ahora: 'Que lo abra la voz'
        }
      }
    },
    'canta-la-nota': {
      titulo: 'Canta la nota',
      portada: 'Ponte auriculares, o el micrófono oirá también al Synthi. Tú cantas, y un oscilador canta tu nota.',
      montado: 'Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Se te pedirá permiso para el micrófono. Tu voz no sale de aquí.',
      fin: {
        titulo: 'Una melodía hecha voltaje',
        texto: 'El conversor saca la altura; el seguidor, la fuerza. Con los dos, tu voz toca el Synthi entero. Prueba también con un silbido, y a llevar la altura a otros osciladores a la vez.',
        dato: 'El manual de uso cuenta un mando que, por debajo de 5, daba la vuelta a la melodía. Es el de un Synthi anterior: el de Cuenca va de nada, en 0, a la nota justa, en 10.'
      },
      pasos: {
        escuchar: {
          titulo: 'Tu voz, al conversor',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de sonido, en el pupitre, a la izquierda.',
          raton: 'Haz clic donde se cruzan la fila {fila} (entrada 1) y la columna {columna} (conversor de altura). Si te preguntan por el micrófono, di que sí.',
          dedo: 'Toca donde se cruzan la fila {fila} (entrada 1) y la columna {columna} (conversor de altura). Si te preguntan por el micrófono, di que sí.',
          hecho: 'Cantas y el oscilador sigue en su nota. El conversor ya te oye: busca la nota que cantas y la convierte en un voltaje, más alto cuanto más aguda. Falta llevarlo a algún sitio.'
        },
        cantar: {
          titulo: 'La nota, al oscilador',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, en el pupitre, a la derecha.',
          raton: 'Haz clic donde se cruzan la fila {fila} (conversor de altura) y la columna {columna} (frecuencia del oscilador 1). Y canta con una «u», notas largas.',
          dedo: 'Toca donde se cruzan la fila {fila} (conversor de altura) y la columna {columna} (frecuencia del oscilador 1). Y canta con una «u», notas largas.',
          hecho: 'El oscilador canta tu nota; al callar, se queda cerca de la última. A una voz muy grave la sigue una octava más arriba. ¿Salta en silencio? Baja un poco la entrada 1, en el panel 2.',
          antes: 'Sin seguirte',
          ahora: 'Que te siga'
        },
        encoger: {
          titulo: 'La melodía, encogida',
          nombre: 'el Range del conversor de altura',
          donde: 'Brilla en el panel 4: es el mando Range del conversor de altura a voltaje (Pitch to Voltage Converter).',
          raton: 'Baja Range de 10 a 5, y canta una nota grave y otra aguda.',
          dedo: 'Baja Range de 10 a 5, y canta una nota grave y otra aguda.',
          hecho: 'Te sigue, pero a pasos más cortos: si subes una octava, él sube media. En 10 va contigo, octava por octava; en 0 ni se mueve.',
          antes: 'Volver a 10',
          ahora: 'Ponerlo en 5'
        },
        'a-duo': {
          titulo: 'A dos voces',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla el mando negro del oscilador 1, el de la frecuencia.',
          raton: 'He vuelto a poner Range en 10. Sube la frecuencia del oscilador 1 hasta 7, y sigue cantando.',
          dedo: 'He vuelto a poner Range en 10. Sube la frecuencia del oscilador 1 hasta 7, y sigue cantando.',
          hecho: 'Ahora canta más agudo que tú, y siempre a la misma distancia: hacéis un dúo. Mueve despacio ese mando y busca una distancia que te guste.',
          antes: 'Al unísono',
          ahora: 'A dos voces'
        },
        callar: {
          titulo: 'Y se calla contigo',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, en el pupitre, a la derecha.',
          raton: 'He vuelto al unísono, he cerrado el filtro y he llevado tu voz también al seguidor de envolvente. Haz clic en la fila {fila} (seguidor 1), columna {columna} (frecuencia del filtro 1), y canta.',
          dedo: 'He vuelto al unísono, he cerrado el filtro y he llevado tu voz también al seguidor de envolvente. Toca la fila {fila} (seguidor 1), columna {columna} (frecuencia del filtro 1), y canta.',
          hecho: 'Cantas y canta; callas y se calla. El conversor le dice qué nota, y el seguidor, cuándo y con cuánta fuerza. El manual los junta así, con la misma voz para los dos.',
          antes: 'Siempre abierto',
          ahora: 'Que calle contigo'
        }
      }
    },
    'grabadora-de-gestos': {
      titulo: 'Una grabadora de gestos',
      portada: 'El secuenciador parece una grabadora, pero no graba sonidos: graba movimientos. Mueve un joystick, y él lo repetirá solo.',
      montado: 'El joystick izquierdo va al secuenciador, y su pista A, a la altura. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Grabó tu mano',
        texto: 'No ha grabado ningún sonido, sino los voltios del joystick, paso a paso. Por eso lo mismo sirve para una altura que para un filtro. Tiene seis pistas como esta, de la A a la F, y cuatro llaves para dar órdenes de sí o no.',
        dato: 'El manual de uso lo compara con un magnetófono de seis pistas, con memoria digital en vez de cinta.'
      },
      pasos: {
        secuenciador: {
          titulo: 'El secuenciador',
          texto: 'Lo que brilla es el secuenciador. Arriba, una fila de palancas dice qué se graba; debajo, los botones lo ponen en marcha y lo paran. A sus lados están los dos joysticks.',
          dato: 'Su memoria tiene 1024 pasos, del 0 al 1023.'
        },
        palanca: {
          titulo: 'Prepárate para grabar',
          nombre: 'la palanca A/B + Key 1',
          donde: 'Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es la primera palanca, A/B + Key 1.',
          raton: 'Baja la primera palanca, A/B + Key 1: haz clic en ella. Abajo graba; arriba protege lo grabado.',
          dedo: 'Baja la primera palanca, A/B + Key 1: tócala. Abajo graba; arriba protege lo grabado.',
          hecho: 'La pista A grabará en cuanto el secuenciador eche a andar.'
        },
        gesto: {
          titulo: 'Graba un gesto',
          nombre: ['Run Forward', 'el joystick de la izquierda', 'Stop'],
          donde: ['Brilla en la fila de botones del secuenciador: es Run Forward.', 'Brilla el joystick de la izquierda, junto al secuenciador.', 'Brilla en la fila de botones del secuenciador: es Stop.'],
          raton: ['Pulsa Run Forward: empieza a grabar.', 'Está grabando. Arrastra el joystick hacia arriba y hacia abajo, despacio, unos segundos. Solo cuenta de la mitad hacia arriba.', 'Para la grabación: pulsa Stop.'],
          dedo: ['Pulsa Run Forward: empieza a grabar.', 'Está grabando. Arrastra el joystick con el dedo hacia arriba y hacia abajo, despacio, unos segundos. Solo cuenta de la mitad hacia arriba.', 'Para la grabación: pulsa Stop.'],
          hecho: 'Has grabado cómo se movía tu mano. Lo que oías ya pasaba por el secuenciador, en escalones de unas catorce veces por segundo.',
          pie: 'La línea es tu mano; las barras, lo que se queda en cada paso.'
        },
        repite: {
          titulo: 'Que lo repita él',
          nombre: ['la palanca A/B + Key 1', 'Reset Sequence', 'Run Forward'],
          donde: ['Brilla la primera palanca del secuenciador.', 'Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Sube la palanca A/B + Key 1: así lo grabado queda a salvo.', 'Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward, para oírlo.'],
          dedo: ['Sube la palanca A/B + Key 1: así lo grabado queda a salvo.', 'Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward, para oírlo.'],
          hecho: 'El joystick está quieto y el sonido se mueve: es tu gesto, igual que lo hiciste. Cuando se acaba lo grabado, vuelve al zumbido.',
          pie: 'Los mismos pasos, sin tu mano.'
        },
        'al-filtro': {
          titulo: 'Mándalo a otro sitio',
          nombre: ['quitar el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control: es el pin de la pista A a la altura.', 'Brilla en la misma fila de la matriz de control, en otra columna.'],
          raton: ['Quita el pin de la altura: haz clic en él, en la fila {fila}, columna {columna}.', 'Ponlo en el filtro: fila {fila} (pista A) y columna {columna} (frecuencia del filtro paso bajo 1).'],
          dedo: ['Quita el pin de la altura, en la fila {fila}, columna {columna}: un toque lo señala y otro lo quita.', 'Ponlo en el filtro: fila {fila} (pista A) y columna {columna} (frecuencia del filtro paso bajo 1). Un toque lo señala y otro lo pone.'],
          hecho: 'La grabación es la misma, pero ahora manda en un filtro, que he cerrado bastante.'
        },
        'otra-vez': {
          titulo: 'El mismo gesto, otro sonido',
          nombre: ['Reset Sequence', 'Run Forward'],
          donde: ['Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward.'],
          dedo: ['Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward.'],
          hecho: 'La nota ya no sube: se aclara y se oscurece, con el mismo movimiento de tu mano.'
        }
      }
    },
    'reloj-del-secuenciador': {
      titulo: 'El reloj',
      portada: 'El secuenciador no corre solo: necesita que alguien le marque los pasos. Ese alguien es un reloj, y hay que conectarlo como todo lo demás.',
      montado: 'En la memoria hay grabada una escala, de do a do, una y otra vez. Manda en el oscilador 1. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Tú llevas el reloj',
        texto: 'Un pulso del reloj, un paso. Lo grabado no cambia si vas deprisa, despacio, hacia atrás o a mano: solo cambia cuándo se lee. Y como el reloj entra por la matriz, podría ser otro: un oscilador, por ejemplo.'
      },
      pasos: {
        'sin-reloj': {
          titulo: 'No arranca',
          nombre: 'Run Forward',
          donde: 'Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es el botón Run Forward.',
          raton: 'Pulsa Run Forward, para que corra hacia delante.',
          dedo: 'Pulsa Run Forward, para que corra hacia delante.',
          hecho: 'No pasa nada: la nota sigue igual. El secuenciador quiere correr, pero nadie le marca los pasos.',
          dato: 'El manual de uso lo avisa: o se le conecta un reloj, o no ocurrirá nada.'
        },
        'pin-reloj': {
          titulo: 'Conecta el reloj',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de sonido, en el pupitre, a la izquierda.',
          raton: 'El secuenciador trae su propio reloj, sin conectar. Haz clic donde se cruzan la fila {fila} (salida del reloj) y la columna {columna} (entrada del reloj).',
          dedo: 'El secuenciador trae su propio reloj, sin conectar. Toca donde se cruzan la fila {fila} (salida del reloj) y la columna {columna} (entrada del reloj): el primer toque lo señala y el segundo pone el pin.',
          hecho: '¡Ya corre! Sube la escala a unas cuatro notas por segundo, y vuelve a empezar.',
          pie: 'Cada barra es un paso de la memoria: cuanto más alta, más aguda la nota.'
        },
        velocidad: {
          titulo: 'Más deprisa',
          nombre: 'Clock Rate',
          donde: 'Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es Clock Rate, el mando de abajo.',
          raton: 'Sube Clock Rate, de 6 a 7 y medio.',
          dedo: 'Toca Clock Rate y súbelo, de 6 a 7 y medio.',
          hecho: 'Más del doble de rápido, y la escala no se ha vuelto más aguda. En una cinta, sí: lo que se acelera, sube.'
        },
        parar: {
          titulo: 'Párala',
          nombre: 'Stop',
          donde: 'Brilla en la fila de botones del secuenciador: es Stop.',
          raton: 'Pulsa Stop.',
          dedo: 'Pulsa Stop.',
          hecho: 'Se queda quieta en la nota por la que iba, y la nota sigue sonando. El número del panel 4 dice en qué paso está.'
        },
        'a-mano': {
          titulo: 'Paso a paso',
          nombre: ['Step Forward', 'Step Reverse'],
          donde: ['Brilla en la fila de botones del secuenciador: es Step Forward.', 'Brilla en la fila de botones del secuenciador: es Step Reverse.'],
          raton: ['Pulsa tres veces Step Forward.', 'Y dos veces Step Reverse.'],
          dedo: ['Pulsa tres veces Step Forward.', 'Y dos veces Step Reverse.'],
          hecho: 'Una nota adelante cada vez, o una atrás. Aquí el reloj no pinta nada: los pasos los das tú.'
        },
        'al-reves': {
          titulo: 'Al revés',
          nombre: 'Run Reverse',
          donde: 'Brilla en la fila de botones del secuenciador: es Run Reverse.',
          raton: 'Pulsa Run Reverse.',
          dedo: 'Pulsa Run Reverse.',
          hecho: 'La escala baja: lee la memoria hacia atrás. Al llegar al paso 0 se para, y en el panel 4 pone «ofof»: por ahí no hay más memoria.',
          pie: 'La misma memoria, leída al revés.'
        },
        'al-principio': {
          titulo: 'Vuelve a empezar',
          nombre: ['Run Forward', 'Reset Sequence'],
          donde: ['Brilla en la fila de botones del secuenciador: es Run Forward.', 'Brilla en la fila de botones del secuenciador: es Reset Sequence.'],
          raton: ['Pulsa Run Forward: sale de ahí y vuelve a subir.', 'Pulsa dos veces Reset Sequence, sin pararla, cuando lleve unas notas.'],
          dedo: ['Pulsa Run Forward: sale de ahí y vuelve a subir.', 'Pulsa dos veces Reset Sequence, sin pararla, cuando lleve unas notas.'],
          hecho: 'Cada vez vuelve al paso 0 y sigue corriendo. Haciéndolo a compás, se repite siempre el mismo trozo.'
        }
      }
    },
    'graba-una-melodia': {
      titulo: 'Graba una melodía',
      portada: 'Tocas algo en el teclado y el Synthi lo repite. Es el montaje típico que explica el manual de uso, y lo vas a conectar tú: cuatro pines y una palanca.',
      montado: 'El oscilador 1 pasa por la envolvente 1, y está todo afinado. El teclado no llega a ningún sitio: aún no suena nada. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Una melodía en la memoria',
        texto: 'El teclado ya no manda en el oscilador: manda en el secuenciador, y el secuenciador en el oscilador. La pista A guarda la altura y la llave 1, cuándo se pulsa cada tecla. Si te equivocas al tocar, vuelve a bajar la palanca y graba encima.',
        dato: 'Afinar esto era pesado, y el manual no lo esconde: «tedioso pero inevitable». Aquí te lo has encontrado hecho.'
      },
      pasos: {
        entrar: {
          titulo: 'Del teclado al secuenciador',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control, a la derecha del pupitre.', 'Brilla cerca, dos columnas a la derecha.'],
          raton: ['La altura, a las pistas. Haz clic donde se cruzan la fila {fila} (teclado de arriba, altura) y la columna {columna} (entrada de las pistas A, C y E).', 'Y el disparo, a las llaves. Haz clic donde se cruzan la fila {fila} (teclado de arriba, disparo) y la columna {columna} (entrada de las llaves).'],
          dedo: ['La altura, a las pistas. Toca donde se cruzan la fila {fila} (teclado de arriba, altura) y la columna {columna} (entrada de las pistas A, C y E): el primer toque lo señala y el segundo pone el pin.', 'Y el disparo, a las llaves. Toca donde se cruzan la fila {fila} (teclado de arriba, disparo) y la columna {columna} (entrada de las llaves): el primer toque lo señala y el segundo pone el pin.'],
          hecho: 'El teclado ya le cuenta al secuenciador qué tecla tocas y cuánto rato.'
        },
        salir: {
          titulo: 'Del secuenciador al sonido',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control, más arriba.', 'Brilla en la matriz de control, a la izquierda.'],
          raton: ['La pista A dirá la nota. Haz clic donde se cruzan la fila {fila} (pista A) y la columna {columna} (frecuencia del oscilador 1).', 'La llave 1 dirá cuándo suena. Haz clic donde se cruzan la fila {fila} (llave 1) y la columna {columna} (disparo de la envolvente 1).'],
          dedo: ['La pista A dirá la nota. Toca donde se cruzan la fila {fila} (pista A) y la columna {columna} (frecuencia del oscilador 1): el primer toque lo señala y el segundo pone el pin.', 'La llave 1 dirá cuándo suena. Toca donde se cruzan la fila {fila} (llave 1) y la columna {columna} (disparo de la envolvente 1): el primer toque lo señala y el segundo pone el pin.'],
          hecho: 'El camino está completo: teclado, secuenciador, oscilador y envolvente.'
        },
        llave: {
          titulo: 'Que la llave llegue',
          nombre: 'Key 1, en el panel 4',
          donde: 'Brilla en el panel 4: es Key 1, de las salidas del secuenciador.',
          raton: 'Es lo fuerte que sale la llave 1. En 0 no abre la envolvente: súbelo hasta 5.',
          dedo: 'Es lo fuerte que sale la llave 1. En 0 no abre la envolvente: toca el mando y súbelo hasta 5.',
          hecho: 'Con 5 voltios, la envolvente se dará por enterada.'
        },
        palanca: {
          titulo: 'Prepárate para grabar',
          nombre: 'la palanca A/B + Key 1',
          donde: 'Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es la primera palanca, A/B + Key 1.',
          raton: 'Baja la primera palanca, A/B + Key 1: haz clic en ella. Graba a la vez la altura y la llave.',
          dedo: 'Baja la primera palanca, A/B + Key 1: tócala. Graba a la vez la altura y la llave.',
          hecho: 'Todo listo. En cuanto corra, grabará.'
        },
        tocar: {
          titulo: 'Toca',
          nombre: ['Run Forward', 'el teclado de arriba', 'Stop'],
          donde: ['Brilla en la fila de botones del secuenciador: es Run Forward.', 'Brilla el teclado de arriba.', 'Brilla en la fila de botones del secuenciador: es Stop.'],
          raton: ['Pulsa Run Forward: empieza a grabar.', 'Está grabando. Toca una melodía, al menos cuatro notas, sin prisa: hay para más de un minuto.', 'Cuando acabes, pulsa Stop.'],
          dedo: ['Pulsa Run Forward: empieza a grabar.', 'Está grabando. Toca una melodía, al menos cuatro notas, sin prisa: hay para más de un minuto.', 'Cuando acabes, pulsa Stop.'],
          hecho: 'Ya lo tienes. Lo que oías al tocar era el secuenciador, que repite cada nota en el acto.',
          pie: 'Arriba, la pista A: la altura. Abajo, lo que suena mientras la llave 1 está cerrada.'
        },
        escuchar: {
          titulo: 'Y ahora, él solo',
          nombre: ['la palanca A/B + Key 1', 'Reset Sequence', 'Run Forward'],
          donde: ['Brilla la primera palanca del secuenciador.', 'Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Sube la palanca A/B + Key 1: así lo grabado queda a salvo.', 'Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward, para oírlo.'],
          dedo: ['Sube la palanca A/B + Key 1: así lo grabado queda a salvo.', 'Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward, para oírlo.'],
          hecho: 'Tu melodía, con las mismas notas y los mismos silencios: también el del principio, si tardaste en empezar.'
        },
        despacio: {
          titulo: 'A otra velocidad',
          nombre: ['Clock Rate', 'Reset Sequence', 'Run Forward'],
          donde: ['Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es Clock Rate, el mando de abajo.', 'Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Baja Clock Rate, de 8 a 7.', 'Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward.'],
          dedo: ['Toca Clock Rate y bájalo, de 8 a 7.', 'Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward.'],
          hecho: 'Casi la mitad de rápido, y afinada igual. Prueba también con Run Reverse: la melodía, del final al principio.'
        }
      }
    },
    'escribir-sin-tocar': {
      titulo: 'Escribir sin tocar',
      portada: 'No hace falta tocar bien para tener una melodía. Se puede escribir nota a nota, con toda la calma, y oírla después a compás. Vas a escribir el principio del «Campanero».',
      montado: 'El teclado va a la pista A, y la pista A, al oscilador 1, que suena todo el rato. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Una melodía escrita',
        texto: 'Tocar en directo y escribir paso a paso llenan la misma memoria: se pueden mezclar. Con el reloj ya corriendo o sin él, un paso es un paso.',
        dato: 'El manual de uso lo presume: si no quieres tocar la secuencia en directo, puedes meterla tan despacio y con tanto cuidado como quieras.'
      },
      pasos: {
        palanca: {
          titulo: 'Prepárate para escribir',
          nombre: 'la palanca A/B + Key 1',
          donde: 'Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es la primera palanca, A/B + Key 1.',
          raton: 'Baja la primera palanca, A/B + Key 1: haz clic en ella.',
          dedo: 'Baja la primera palanca, A/B + Key 1: tócala.',
          hecho: 'Con la palanca abajo, cada paso que des se graba. También los que des a mano.'
        },
        primera: {
          titulo: 'La primera nota',
          nombre: 'un do y Step Forward',
          donde: 'Es un do del teclado de arriba. Brillan por turno la tecla y el botón Step Forward.',
          raton: 'Toca la tecla que brilla, un do. Después, pulsa Step Forward.',
          dedo: 'Toca la tecla que brilla, un do. Después, pulsa Step Forward.',
          hecho: 'Escrita: el do está en el paso 1. Ya puedes tardar lo que quieras.'
        },
        'tres-mas': {
          titulo: 'Re, mi, do',
          nombre: 're, mi y do, con Step Forward',
          donde: 'Sigue la luz. Brillan por turno la tecla y el botón Step Forward.',
          raton: 'Igual con re, mi y do: la tecla que brilla y, después, Step Forward.',
          dedo: 'Igual con re, mi y do: la tecla que brilla y, después, Step Forward.',
          hecho: 'Do, re, mi, do. Cuatro notas, cuatro pasos.',
          pie: 'Lo que hay en la memoria: una barra por paso.'
        },
        larga: {
          titulo: 'Una nota larga',
          nombre: 'mi, fa y sol, con Step Forward',
          donde: 'Sigue la luz. Brillan por turno la tecla y el botón Step Forward.',
          raton: 'Ahora mi, fa y sol, cada una con su Step Forward. En el sol, pulsa Step Forward dos veces, sin tocar otra tecla.',
          dedo: 'Ahora mi, fa y sol, cada una con su Step Forward. En el sol, pulsa Step Forward dos veces, sin tocar otra tecla.',
          hecho: 'El sol ocupa dos pasos: durará el doble. Así se escriben las notas largas.',
          pie: 'Ocho pasos. Los dos últimos son la misma nota.'
        },
        escuchar: {
          titulo: 'Óyela a compás',
          nombre: ['la palanca A/B + Key 1', 'Reset Sequence', 'Run Forward'],
          donde: ['Brilla la primera palanca del secuenciador.', 'Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Sube la palanca A/B + Key 1: así lo grabado queda a salvo.', 'Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward, para oírlo.'],
          dedo: ['Sube la palanca A/B + Key 1: así lo grabado queda a salvo.', 'Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward, para oírlo.'],
          hecho: 'Lo que has escrito a ratos sale a compás, tres notas por segundo. Al acabarse cae a una nota grave: el resto de la memoria está en blanco.',
          pie: 'Ocho pasos escritos; después, nada.'
        },
        canon: {
          titulo: 'Dale aire',
          nombre: 'Clock Rate',
          donde: 'Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es Clock Rate, el mando de abajo.',
          raton: 'Sube Clock Rate hasta 7 y vuelve a oírla con Reset Sequence.',
          dedo: 'Toca Clock Rate, súbelo hasta 7 y vuelve a oírla con Reset Sequence.',
          hecho: 'Casi ocho notas por segundo. Pocos la tocarían así de igual, y tú la has escrito sin prisa.'
        }
      }
    },
    'atrapa-el-azar': {
      titulo: 'Atrapa el azar',
      portada: 'El azar nunca dice dos veces lo mismo. Pero si lo grabas, lo que salió por casualidad se queda, y se repite cuanto quieras.',
      montado: 'El secuenciador manda en el oscilador 1, con su reloj conectado. El joystick de la izquierda está arriba, para que el azar no baje de cero. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'El azar, congelado',
        texto: 'Mientras grababas decidía el azar; al repetirlo, ya no decide nadie. Graba otra vez y saldrá otra cosa; quédate con la que te guste.',
        dato: 'El manual de uso lo dice así: la secuencia hecha al azar se queda «congelada» en la memoria. Con eso, añade, cambia la filosofía del asunto.'
      },
      pasos: {
        'pin-azar': {
          titulo: 'El azar, a la entrada',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, a la derecha del pupitre.',
          raton: 'Haz clic donde se cruzan la fila {fila} (azar, voltaje 1) y la columna {columna} (entrada de las pistas A, C y E).',
          dedo: 'Toca donde se cruzan la fila {fila} (azar, voltaje 1) y la columna {columna} (entrada de las pistas A, C y E): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'El azar ya llega al secuenciador, pero no se oye: aún no graba ni corre.'
        },
        atrapar: {
          titulo: 'Atrápalo',
          nombre: ['la palanca A/B + Key 1', 'Run Forward', 'unos segundos de azar', 'Stop'],
          donde: ['Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es la primera palanca, A/B + Key 1.', 'Brilla en la fila de botones del secuenciador: es Run Forward.', 'Brilla el contador, en el panel 4.', 'Brilla en la fila de botones del secuenciador: es Stop.'],
          raton: ['Baja la primera palanca, A/B + Key 1.', 'Pulsa Run Forward.', 'No toques nada: está grabando lo que sale. Espera unos segundos.', 'Ya hay bastante. Pulsa Stop.'],
          dedo: ['Baja la primera palanca, A/B + Key 1.', 'Pulsa Run Forward.', 'No toques nada: está grabando lo que sale. Espera unos segundos.', 'Ya hay bastante. Pulsa Stop.'],
          hecho: 'Unas tres notas nuevas por segundo, a saltos y sin orden. Quizá te haya gustado alguna.',
          pie: 'Cada paso guarda lo que el azar decía en ese momento.'
        },
        repetir: {
          titulo: '¿Otra vez lo mismo?',
          nombre: ['la palanca A/B + Key 1', 'Reset Sequence', 'Run Forward'],
          donde: ['Brilla la primera palanca del secuenciador.', 'Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Sube la palanca A/B + Key 1: así lo grabado queda a salvo.', 'Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward, para oírlo.'],
          dedo: ['Sube la palanca A/B + Key 1: así lo grabado queda a salvo.', 'Pulsa Reset Sequence, para volver al principio.', 'Y Run Forward, para oírlo.'],
          hecho: 'Suena algo que parece igual de casual. ¿Es lo mismo de antes? Fíjate en cómo empieza.'
        },
        'otra-vez': {
          titulo: 'Compruébalo',
          nombre: ['Reset Sequence', 'Run Forward'],
          donde: ['Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Pulsa Reset Sequence otra vez.', 'Y Run Forward.'],
          dedo: ['Pulsa Reset Sequence otra vez.', 'Y Run Forward.'],
          hecho: 'Nota por nota, lo mismo. Ya no es azar: es una melodía tuya, aunque no la haya escrito nadie.',
          pie: 'La misma secuencia, cada vez que la pidas.'
        },
        'del-reves': {
          titulo: 'Y del revés',
          nombre: 'Run Reverse',
          donde: 'Brilla en la fila de botones del secuenciador: es Run Reverse.',
          raton: 'Pulsa Run Reverse mientras corre.',
          dedo: 'Pulsa Run Reverse mientras corre.',
          hecho: 'Ahora la oyes hacia atrás, por donde ha venido. Si se acaba, en el panel 4 pone «ofof»: vuelve con Run Forward.',
          pie: 'De derecha a izquierda.'
        }
      }
    },
    'corregir-un-paso': {
      titulo: 'Corregir un paso',
      portada: 'Una nota de la melodía está mal. No hay que empezar de nuevo: se busca su paso, se cambia, y las demás ni se enteran.',
      montado: 'En la memoria está el «Campanero», con una nota equivocada. El teclado de arriba ya está conectado para grabar. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Una nota, y solo una',
        texto: 'Encontrar el paso, ponerse justo antes, bajar la palanca, dar la nota buena y avanzar uno. Vale igual para un filtro o para una llave. Y acuérdate de subir la palanca: mientras esté abajo, cada paso que des se graba.',
        dato: 'El manual de uso presume de ello: los errores se pueden señalar y quitar, o cambiar, «sin la menor molestia» para lo que está bien.'
      },
      pasos: {
        oir: {
          titulo: 'Busca el fallo de oído',
          nombre: ['Reset Sequence', 'Run Forward'],
          donde: ['Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Pulsa Reset Sequence, para ponerla al principio.', 'Y Run Forward. Escucha hasta que algo te chirríe.'],
          dedo: ['Pulsa Reset Sequence, para ponerla al principio.', 'Y Run Forward. Escucha hasta que algo te chirríe.'],
          hecho: 'La canción es do, re, mi, do, dos veces. Pero la segunda vez, en lugar de mi, suena un fa sostenido: es la séptima nota.',
          pie: 'Cada barra es un paso. La séptima se pasa de alta.'
        },
        buscar: {
          titulo: 'Encuentra el paso',
          nombre: ['Stop', 'Reset Sequence', 'Step Forward, hasta el paso 7'],
          donde: ['Brilla en la fila de botones del secuenciador: es Stop.', 'Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Step Forward.'],
          raton: ['Pulsa Stop.', 'Pulsa Reset Sequence: el contador del panel 4 vuelve a 0.', 'Ahora pulsa Step Forward, una nota cada vez, hasta que oigas la mala. El contador dirá 7.'],
          dedo: ['Pulsa Stop.', 'Pulsa Reset Sequence: el contador del panel 4 vuelve a 0.', 'Ahora pulsa Step Forward, una nota cada vez, hasta que oigas la mala. El contador dirá 7.'],
          hecho: 'Ahí está: paso 7. Se queda sonando, y no hay prisa.',
          pie: 'La barra blanca es el paso 7, donde estás parado.'
        },
        'uno-atras': {
          titulo: 'Ponte justo antes',
          nombre: 'Step Reverse',
          donde: 'Brilla en la fila de botones del secuenciador: es Step Reverse.',
          raton: 'Pulsa una vez Step Reverse: el contador dirá 6.',
          dedo: 'Pulsa una vez Step Reverse: el contador dirá 6.',
          hecho: 'El secuenciador graba en el paso al que llega, no en el que está. Por eso hay que entrar en el 7 desde el 6.'
        },
        corregir: {
          titulo: 'Escribe la buena',
          nombre: ['la palanca A/B + Key 1', 'un mi y Step Forward'],
          donde: ['Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es la primera palanca, A/B + Key 1.', 'Es un mi del teclado de arriba. Brillan por turno la tecla y el botón Step Forward.'],
          raton: ['Baja la primera palanca, A/B + Key 1: haz clic en ella.', 'Toca la tecla que brilla, un mi. Después, pulsa Step Forward una vez.'],
          dedo: ['Baja la primera palanca, A/B + Key 1: tócala.', 'Toca la tecla que brilla, un mi. Después, pulsa Step Forward una vez.'],
          hecho: 'El paso 7 ya es un mi, encima de lo que había. Los demás no se han tocado.',
          pie: 'La misma memoria: solo ha cambiado una barra.'
        },
        escuchar: {
          titulo: 'Óyela entera',
          nombre: ['la palanca A/B + Key 1', 'Reset Sequence', 'Run Forward'],
          donde: ['Brilla la primera palanca del secuenciador.', 'Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Antes de nada, sube la palanca A/B + Key 1. Si no, al correr grabaría ese mi en todos los pasos.', 'Pulsa Reset Sequence.', 'Y Run Forward.'],
          dedo: ['Antes de nada, sube la palanca A/B + Key 1. Si no, al correr grabaría ese mi en todos los pasos.', 'Pulsa Reset Sequence.', 'Y Run Forward.'],
          hecho: 'Do, re, mi, do, las dos veces. Nadie diría que ahí hubo un error.'
        }
      }
    },
    'otra-capa': {
      titulo: 'Otra capa encima',
      portada: 'El secuenciador tiene seis pistas. Mientras suena lo grabado en una, puedes grabar otra cosa en otra. Aquí, la mano que abre un filtro.',
      montado: 'En la pista A hay un bajo que da vueltas, por un filtro casi cerrado. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Dos manos que no tienes',
        texto: 'La pista A lleva las notas y la B, el filtro. Aún quedan cuatro: puedes grabar en ellas lo fuerte que suena, otra voz o lo que admita un pin. Una palanca abajo graba; arriba, solo toca.',
        dato: 'El manual de uso lo cuenta así: al añadir voces nuevas sigues oyendo todo lo grabado antes.'
      },
      pasos: {
        oir: {
          titulo: 'Lo que ya hay',
          nombre: ['Reset Sequence', 'Run Forward'],
          donde: ['Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Pulsa Reset Sequence.', 'Y Run Forward, para oír el bajo.'],
          dedo: ['Pulsa Reset Sequence.', 'Y Run Forward, para oír el bajo.'],
          hecho: 'Ocho notas que dan vueltas, y suenan apagadas: el filtro está casi cerrado.'
        },
        pines: {
          titulo: 'Un camino para la mano',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control, a la derecha del pupitre.', 'Brilla en la matriz de control, más arriba.'],
          raton: ['El joystick de la izquierda, a la entrada de la pista B. Haz clic donde se cruzan la fila {fila} (joystick izquierdo, vertical) y la columna {columna} (entrada de las pistas B, D y F).', 'Y la pista B, al filtro. Haz clic donde se cruzan la fila {fila} (pista B) y la columna {columna} (frecuencia del filtro pasabajos 1).'],
          dedo: ['El joystick de la izquierda, a la entrada de la pista B. Toca donde se cruzan la fila {fila} (joystick izquierdo, vertical) y la columna {columna} (entrada de las pistas B, D y F): el primer toque lo señala y el segundo pone el pin.', 'Y la pista B, al filtro. Toca donde se cruzan la fila {fila} (pista B) y la columna {columna} (frecuencia del filtro pasabajos 1): el primer toque lo señala y el segundo pone el pin.'],
          hecho: 'Todavía suena igual: la pista B está en blanco.'
        },
        palanca: {
          titulo: 'Prepara solo la pista B',
          nombre: ['Stop', 'la palanca B'],
          donde: ['Brilla en la fila de botones del secuenciador: es Stop.', 'Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es la segunda palanca, B.'],
          raton: ['Pulsa Stop.', 'Baja la segunda palanca, B: haz clic en ella. La primera se queda arriba.'],
          dedo: ['Pulsa Stop.', 'Baja la segunda palanca, B: tócala. La primera se queda arriba.'],
          hecho: 'La B grabará y la A no. El bajo está a salvo.'
        },
        mover: {
          titulo: 'Graba el filtro',
          nombre: ['Reset Sequence', 'Run Forward', 'el joystick de la izquierda', 'Stop'],
          donde: ['Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.', 'Brilla en el pupitre: es el joystick de la izquierda.', 'Brilla en la fila de botones del secuenciador: es Stop.'],
          raton: ['Pulsa Reset Sequence.', 'Y Run Forward: suena el bajo y ya está grabando.', 'Arrastra el joystick hacia arriba y hacia abajo, despacio, al aire del bajo. Al menos cinco segundos.', 'Cuando te guste, pulsa Stop.'],
          dedo: ['Pulsa Reset Sequence.', 'Y Run Forward: suena el bajo y ya está grabando.', 'Pon el dedo en el joystick y muévelo hacia arriba y hacia abajo, despacio, al aire del bajo. Al menos cinco segundos.', 'Cuando te guste, pulsa Stop.'],
          hecho: 'Grabado, sin tocar ni una nota del bajo.',
          pie: 'Las barras, la pista A. La línea, la B: tu mano.'
        },
        juntas: {
          titulo: 'Las dos a la vez',
          nombre: ['la palanca B', 'Reset Sequence', 'Run Forward'],
          donde: ['Brilla la segunda palanca del secuenciador.', 'Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Sube la palanca B, para no grabar encima.', 'Pulsa Reset Sequence.', 'Y Run Forward. Suelta el joystick: ya no hace falta.'],
          dedo: ['Sube la palanca B, para no grabar encima.', 'Pulsa Reset Sequence.', 'Y Run Forward. Suelta el joystick: ya no hace falta.'],
          hecho: 'El filtro se abre y se cierra él solo, igual que lo hiciste tú, y siempre en las mismas notas.'
        },
        despacio: {
          titulo: 'Más despacio',
          nombre: ['Clock Rate', 'Reset Sequence'],
          donde: ['Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es Clock Rate, el mando de abajo.', 'Brilla en la fila de botones del secuenciador: es Reset Sequence.'],
          raton: ['Baja Clock Rate, de 8 a 7.', 'Y pulsa Reset Sequence, para oírlo desde el principio.'],
          dedo: ['Toca Clock Rate y bájalo, de 8 a 7.', 'Y pulsa Reset Sequence, para oírlo desde el principio.'],
          hecho: 'Casi la mitad de rápido, y las dos pistas siguen juntas: las lleva el mismo reloj.'
        }
      }
    },
    'que-se-repita-sola': {
      titulo: 'Que se repita sola',
      portada: 'Para volver a oír algo hay que pulsar Reset Sequence. Pero se puede poner una marca al final, y que lo pulse él solo.',
      montado: 'En la memoria hay ocho notas. El joystick de la izquierda, arriba del todo, da los voltios para poner la marca. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Una vuelta sin fin',
        texto: 'La cuarta llave no manda en ningún sonido: es una marca en la memoria. Aquí la has llevado a Reset. A la entrada de Stop, la secuencia se pararía sola; a la de Run Reverse, daría la vuelta.',
        dato: 'El manual de uso la llama la pista de control de sobra: con ella se programa la secuencia para que vuelva atrás y se repita.'
      },
      pasos: {
        oir: {
          titulo: 'Ocho notas y se acabó',
          nombre: ['Reset Sequence', 'Run Forward'],
          donde: ['Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Pulsa Reset Sequence.', 'Y Run Forward.'],
          dedo: ['Pulsa Reset Sequence.', 'Y Run Forward.'],
          hecho: 'Suena una vez y cae a una nota grave: detrás no hay nada escrito.',
          pie: 'Ocho pasos, y el resto en blanco.'
        },
        'pin-vuelta': {
          titulo: 'Que la llave pulse Reset',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'Key 4, en el panel 4'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla en el panel 4: es Key 4, de las salidas del secuenciador.'],
          raton: ['Haz clic donde se cruzan la fila {fila} (llave 4) y la columna {columna} (entrada de Reset).', 'Es lo fuerte que sale la llave. En 0 no pulsa nada: súbelo hasta 5.'],
          dedo: ['Toca donde se cruzan la fila {fila} (llave 4) y la columna {columna} (entrada de Reset): el primer toque lo señala y el segundo pone el pin.', 'Es lo fuerte que sale la llave. En 0 no pulsa nada: toca el mando y súbelo hasta 5.'],
          hecho: 'Cuando la lectura pase por un paso marcado, saldrán 5 voltios y será como pulsar Reset Sequence. Falta la marca.'
        },
        buscar: {
          titulo: 'Ve a la última nota',
          nombre: ['Stop', 'Reset Sequence', 'Step Forward, hasta el paso 7'],
          donde: ['Brilla en la fila de botones del secuenciador: es Stop.', 'Brilla en la fila de botones del secuenciador: es Reset Sequence.', 'Brilla en la fila de botones del secuenciador: es Step Forward.'],
          raton: ['Pulsa Stop.', 'Pulsa Reset Sequence.', 'Y Step Forward siete veces, hasta que el contador del panel 4 diga 7.'],
          dedo: ['Pulsa Stop.', 'Pulsa Reset Sequence.', 'Y Step Forward siete veces, hasta que el contador del panel 4 diga 7.'],
          hecho: 'La última nota está en el paso 7, porque la primera está en el 0. La marca va en el siguiente.'
        },
        marcar: {
          titulo: 'Pon la marca',
          nombre: ['la palanca Key 4', 'Step Forward'],
          donde: ['Brilla en el pupitre, a la derecha del todo, entre los dos joysticks: es la palanca Key 4.', 'Brilla en la fila de botones del secuenciador: es Step Forward.'],
          raton: ['Baja la palanca Key 4: haz clic en ella. Solo graba la llave, no las notas.', 'Y pulsa Step Forward una sola vez.'],
          dedo: ['Baja la palanca Key 4: tócala. Solo graba la llave, no las notas.', 'Y pulsa Step Forward una sola vez.'],
          hecho: 'Fíjate en el contador: en vez de 8, dice 0. Ha escrito la marca y, en el acto, la marca lo ha mandado al principio.'
        },
        girar: {
          titulo: 'Y a dar vueltas',
          nombre: ['la palanca Key 4', 'Run Forward'],
          donde: ['Brilla la palanca Key 4 del secuenciador.', 'Brilla en la fila de botones del secuenciador: es Run Forward.'],
          raton: ['Sube la palanca Key 4: si no, marcaría todos los pasos.', 'Y pulsa Run Forward.'],
          dedo: ['Sube la palanca Key 4: si no, marcaría todos los pasos.', 'Y pulsa Run Forward.'],
          hecho: 'Al acabar la última nota vuelve a la primera, sin perder el compás. Y así hasta que la pares.',
          pie: 'Del paso 8, de vuelta al 0.'
        },
        jugar: {
          titulo: 'Tócala mientras gira',
          nombre: 'la frecuencia del oscilador 1',
          donde: 'Brilla en el panel 3: es la frecuencia del oscilador 1.',
          raton: 'Mueve la frecuencia del oscilador 1 mientras suena.',
          dedo: 'Toca la frecuencia del oscilador 1 y muévela mientras suena.',
          hecho: 'La melodía entera sube o baja, y no deja de girar. Ya tienes las dos manos libres.'
        }
      }
    },
    'relojes-raros': {
      titulo: 'Relojes raros',
      portada: 'El reloj entra por la matriz. Por eso, cualquier cosa que dé pulsos puede llevar el compás: un oscilador, dos a la vez o el azar.',
      montado: 'En la memoria hay una escala que se repite. Los osciladores 2 y 3 van muy lentos, y aún no están conectados. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'El compás es un cable más',
        texto: 'La memoria guarda qué suena; el reloj decide cuándo. Si cambias el reloj, la misma escala corre, cojea o tropieza. El disparo de un teclado también vale, por el mismo camino que el azar: un paso por cada tecla.',
        dato: 'El manual de uso pone un límite: con un oscilador de fuera, por debajo de 50 pulsos por segundo.'
      },
      pasos: {
        quitar: {
          titulo: 'Sin reloj',
          nombre: ['Run Forward', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la fila de botones del secuenciador: es Run Forward.', 'Brilla en la matriz de sonido, en el pupitre, a la izquierda.'],
          raton: ['Pulsa Run Forward y deja que suba un poco.', 'Quita el pin del reloj: haz clic donde se cruzan la fila {fila} (salida del reloj) y la columna {columna} (entrada del reloj).'],
          dedo: ['Pulsa Run Forward y deja que suba un poco.', 'Quita el pin del reloj: toca donde se cruzan la fila {fila} (salida del reloj) y la columna {columna} (entrada del reloj). El primer toque lo señala y el segundo lo quita.'],
          hecho: 'Se ha quedado clavada en una nota. Quiere correr, pero ya nadie le marca los pasos.'
        },
        oscilador: {
          titulo: 'Un oscilador de reloj',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la misma columna de la matriz de sonido.',
          raton: 'Haz clic donde se cruzan la fila {fila} (oscilador 2, triángulo y pulso) y la columna {columna} (entrada del reloj).',
          dedo: 'Toca donde se cruzan la fila {fila} (oscilador 2, triángulo y pulso) y la columna {columna} (entrada del reloj): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'Vuelve a correr, a algo menos de cuatro notas por segundo. Por cada vuelta del oscilador 2, un paso.'
        },
        acelerar: {
          titulo: 'Más deprisa',
          nombre: 'la frecuencia del oscilador 2',
          donde: 'Brilla en el panel 3: es la frecuencia del oscilador 2.',
          raton: 'Sube la frecuencia del oscilador 2, de 7 y medio a algo más de 8.',
          dedo: 'Toca la frecuencia del oscilador 2 y súbela, de 7 y medio a algo más de 8.',
          hecho: 'Unas ocho notas por segundo. Aquí Clock Rate no pinta nada: es el mando del otro reloj, y lo has desconectado.'
        },
        dos: {
          titulo: 'Dos relojes a la vez',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la misma columna de la matriz de sonido.',
          raton: 'Añade el oscilador 3, que va casi a la misma velocidad. Haz clic donde se cruzan la fila {fila} (oscilador 3, triángulo y pulso) y la columna {columna} (entrada del reloj).',
          dedo: 'Añade el oscilador 3, que va casi a la misma velocidad. Toca donde se cruzan la fila {fila} (oscilador 3, triángulo y pulso) y la columna {columna} (entrada del reloj): el primer toque lo señala y el segundo pone el pin.',
          hecho: 'Cojea, y siempre del mismo modo. Solo da un paso cuando los dos pulsos coinciden y, como van a distinta velocidad, unas veces tardan más en juntarse.'
        },
        azar: {
          titulo: 'Que lo lleve el azar',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control, a la derecha del pupitre.', 'Brilla en la matriz de sonido, en el pupitre, a la izquierda.'],
          raton: ['He quitado los osciladores. El azar sale por la matriz de control y el reloj entra por la de sonido, así que pasará por el canal 2. Haz clic donde se cruzan la fila {fila} (azar, disparo) y la columna {columna} (canal de salida 2).', 'Y del canal 2, al reloj. Haz clic donde se cruzan la fila {fila} (canal de salida 2) y la columna {columna} (entrada del reloj).'],
          dedo: ['He quitado los osciladores. El azar sale por la matriz de control y el reloj entra por la de sonido, así que pasará por el canal 2. Toca donde se cruzan la fila {fila} (azar, disparo) y la columna {columna} (canal de salida 2): el primer toque lo señala y el segundo pone el pin.', 'Y del canal 2, al reloj. Toca donde se cruzan la fila {fila} (canal de salida 2) y la columna {columna} (entrada del reloj): el primer toque lo señala y el segundo pone el pin.'],
          hecho: 'La misma escala, a trompicones: carreras, parones y vuelta a empezar. Las notas no cambian; cuándo llegan, lo decide el azar.'
        },
        jugar: {
          titulo: 'Nervioso o tranquilo',
          nombre: 'Mean, del generador de azar',
          donde: 'Brilla en el panel 3: es Mean, del generador de azar.',
          raton: 'Mueve Mean hacia un lado y hacia el otro.',
          dedo: 'Toca Mean y muévelo hacia un lado y hacia el otro.',
          hecho: 'Hacia la derecha se atropella; hacia la izquierda se lo piensa. Lo desigual que va lo decide el mando de al lado, Variance.',
          dato: 'El manual de uso lo mide: Mean va de un paso cada cinco segundos a veinte por segundo.'
        }
      }
    },
    'octava-afinada': {
      titulo: 'Afinar la octava',
      portada: 'En el Synthi, una octava mide lo que tú digas. Hay un mando que estira o encoge el teclado entero, y se afina de oído, como un órgano: por batidos.',
      montado: 'Suenan dos osciladores: el 1 sigue al teclado y el 2 se queda quieto en un do. El teclado viene desafinado. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura. Con auriculares se oye mejor.',
      fin: {
        titulo: 'Has afinado un teclado',
        texto: 'Dos notas casi iguales baten: la mezcla sube y baja de volumen. Cuanto más despacio, más cerca estás; cuando para, están afinadas. Con dos teclados hay que ponerlos además de acuerdo: es el tutorial siguiente.'
      },
      pasos: {
        desafinado: {
          titulo: 'Algo no va',
          nombre: 'el do del medio, en el teclado de arriba',
          donde: 'Brilla una tecla del teclado de arriba: el do del medio.',
          raton: 'Toca la tecla que brilla, el do del medio. Debería dar la misma nota que el oscilador que está quieto.',
          dedo: 'Toca la tecla que brilla, el do del medio. Debería dar la misma nota que el oscilador que está quieto.',
          hecho: 'Suenan dos notas, y no son la misma: la del teclado se queda casi un tono corta. A sus octavas les falta un poco.'
        },
        afinar: {
          titulo: 'Afina con Pitch',
          nombre: 'Pitch del teclado de arriba',
          donde: 'Brilla en el panel 4, arriba a la derecha: es Pitch, el mando de diez vueltas del teclado de arriba.',
          raton: 'Sube Pitch despacio, hacia 9. Al acercarte, el sonido ondulará cada vez más lento. Para cuando se quede quieto. Hacia la izquierda va más fino.',
          dedo: 'Toca Pitch y súbelo despacio, hacia 9. Al acercarte, el sonido ondulará cada vez más lento. Para cuando se quede quieto. Hacia la izquierda va más fino.',
          hecho: 'Se han fundido en una sola nota. Con Pitch en 9, cada octava del teclado es una octava de verdad.',
          dato: 'El manual de uso lo dice igual: la afinación buena cae alrededor del 9.'
        },
        comprobar: {
          titulo: 'Comprueba los do',
          nombre: ['el do más grave', 'un do agudo'],
          donde: ['Brilla la primera tecla del teclado de arriba.', 'Brilla otro do, hacia la derecha.'],
          raton: ['Toca el do más grave, la primera tecla.', 'Y ahora el do que brilla, cuatro octavas más arriba.'],
          dedo: ['Toca el do más grave, la primera tecla.', 'Y ahora el do que brilla, cuatro octavas más arriba.'],
          hecho: 'Los dos encajan con el do que sigue sonando. Al mover Pitch, la tecla más grave no cambia: todo se estira desde ella.',
          dato: 'Es que ahí el teclado da cero voltios, y en la tecla más aguda, cinco: uno por octava.'
        },
        cuartos: {
          titulo: 'Y ahora, desafina a gusto',
          nombre: ['Pitch del teclado de arriba', 'el teclado de arriba'],
          donde: ['Vuelve a Pitch, en el panel 4.', 'Brilla el teclado de arriba.'],
          raton: ['He callado el oscilador quieto. Baja Pitch a la mitad: 4 y medio.', 'Toca tres teclas vecinas, blancas y negras.'],
          dedo: ['He callado el oscilador quieto. Baja Pitch a la mitad: 4 y medio.', 'Toca tres teclas vecinas, blancas y negras.'],
          hecho: 'Entre tecla y tecla hay ahora un cuarto de tono, la mitad de lo normal. El teclado entero abarca dos octavas y media.'
        }
      }
    },
    'teclados-de-acuerdo': {
      titulo: 'Los dos teclados, de acuerdo',
      portada: 'Para tocar a dos voces, los dos teclados han de estar afinados entre sí. Son dos ajustes: que empiecen en la misma nota y que sus octavas midan lo mismo.',
      montado: 'El teclado de arriba está afinado y manda en el oscilador 1. El de abajo manda en el 2, y no está bien. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura. Con auriculares se oye mejor.',
      fin: {
        titulo: 'De acuerdo de punta a punta',
        texto: 'Primero, las teclas graves, con la frecuencia del oscilador; después, las agudas, con Pitch. En ese orden, porque Pitch no mueve la tecla más grave.'
      },
      pasos: {
        graves: {
          titulo: 'La misma tecla en los dos',
          nombre: ['el do más grave de arriba', 'el do más grave de abajo'],
          donde: ['Brilla la primera tecla del teclado de arriba.', 'Brilla la primera tecla del teclado de abajo.'],
          raton: ['Toca la tecla más grave del teclado de arriba.', 'Toca la misma en el de abajo.'],
          dedo: ['Toca la tecla más grave del teclado de arriba.', 'Toca la misma en el de abajo.'],
          hecho: 'La misma tecla y dos notas distintas, a más de medio tono. Aquí el mando Pitch no puede hacer nada: se arregla en el oscilador.'
        },
        unisono: {
          titulo: 'Iguala los graves',
          nombre: 'la frecuencia del oscilador 2',
          donde: 'Brilla en el panel 3: es el mando negro del oscilador 2, el de la frecuencia.',
          raton: 'Baja un poquito la frecuencia del oscilador 2, hasta 5,42, y para cuando el sonido deje de ondular. Hacia la izquierda va más fino.',
          dedo: 'Toca la frecuencia del oscilador 2 y bájala un poquito, hasta 5,42. Para cuando el sonido deje de ondular. Hacia la izquierda va más fino.',
          hecho: 'Los dos graves son ya la misma nota.'
        },
        agudos: {
          titulo: 'Ahora, los agudos',
          nombre: ['un do agudo, arriba', 'el mismo do, abajo'],
          donde: ['Brilla un do agudo del teclado de arriba.', 'Brilla el mismo do, en el teclado de abajo.'],
          raton: ['Toca el do que brilla, tres octavas más arriba.', 'Toca el mismo en el teclado de abajo.'],
          dedo: ['Toca el do que brilla, tres octavas más arriba.', 'Toca el mismo en el teclado de abajo.'],
          hecho: 'Otra vez dos notas. Empiezan igual, pero las octavas de abajo se quedan cortas y el error crece al subir.'
        },
        pitch: {
          titulo: 'Iguala las octavas',
          nombre: 'Pitch del teclado de abajo',
          donde: 'Brilla en el panel 4, arriba a la derecha: es Pitch, el del teclado de abajo.',
          raton: 'Sube Pitch del teclado de abajo muy despacio, casi hasta 9, y para cuando deje de ondular. Hacia la izquierda va más fino.',
          dedo: 'Toca Pitch del teclado de abajo y súbelo muy despacio, casi hasta 9. Para cuando deje de ondular. Hacia la izquierda va más fino.',
          hecho: 'Los agudos también coinciden. No es el 9 justo: dos osciladores nunca son iguales del todo, y se afina de oído.',
          dato: 'En el taller se hacía parecido: con el voltímetro se ajustaba un voltio por octava, y el final, por batidos.'
        },
        comprobar: {
          titulo: 'Comprueba en medio',
          nombre: ['el do del medio, arriba', 'el do del medio, abajo'],
          donde: ['Brilla el do del medio del teclado de arriba.', 'Brilla el mismo do, en el teclado de abajo.'],
          raton: ['Toca el do del medio en el teclado de arriba.', 'Y el mismo en el de abajo.'],
          dedo: ['Toca el do del medio en el teclado de arriba.', 'Y el mismo en el de abajo.'],
          hecho: 'Una sola nota. Afinados abajo y arriba, el medio cae solo. Ya puedes tocar a dos voces.'
        }
      }
    },
    'secuenciador-afinado': {
      titulo: 'Afinar el secuenciador',
      portada: 'El secuenciador guarda números, y solo tiene 256. Para que se entienda con el teclado hay que afinarlo: que la nota no baile, y que las octavas sean octavas.',
      montado: 'El teclado de arriba pasa por la pista A, que está grabando: así se oye lo que hace la memoria. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Afinado para grabar',
        texto: 'Primero Pitch, hasta que ninguna nota baile. Después Voltage A, hasta que las octavas sean octavas. En ese orden: si vuelves a tocar Pitch, hay que repetir lo otro. Cada pista tiene su mando, y se afina igual.',
        dato: 'El manual de uso no lo disimula: ajustarlo es «tedioso pero inevitable», porque el secuenciador ha de poder grabar cambios continuos, y no solo notas sueltas.'
      },
      pasos: {
        quieta: {
          titulo: 'Una nota que se porta bien',
          nombre: ['Run Forward', 'el do del medio, en el teclado de arriba'],
          donde: ['Brilla en la fila de botones del secuenciador: es Run Forward.', 'Brilla una tecla del teclado de arriba: el do del medio.'],
          raton: ['Pulsa Run Forward: empieza a grabar.', 'Toca la tecla que brilla, el do del medio.'],
          dedo: ['Pulsa Run Forward: empieza a grabar.', 'Toca la tecla que brilla, el do del medio.'],
          hecho: 'Suena un do, y suena quieto. La tecla da un voltaje, el secuenciador lo apunta y lo que oyes es lo apuntado.'
        },
        baila: {
          titulo: 'Y una que baila',
          nombre: 'un re grave, en el teclado de arriba',
          donde: 'Brilla una tecla del teclado de arriba: un re grave.',
          raton: 'Ahora toca el re que brilla y escucha un rato.',
          dedo: 'Ahora toca el re que brilla y escucha un rato.',
          hecho: 'No se está quieto: salta entre dos alturas. Su voltaje cae justo entre dos números de la memoria, y unas veces apunta uno y otras veces el otro.',
          pie: 'La misma tecla, apuntada paso a paso: dos números que se turnan.'
        },
        pitch: {
          titulo: 'Que no baile',
          nombre: 'Pitch del teclado de arriba',
          donde: 'Brilla en el panel 4, arriba a la derecha: es Pitch, el mando de diez vueltas del teclado de arriba.',
          raton: 'Baja Pitch muy poco, de 9 a 8,89. El re se aquieta antes de llegar, pero sigue: a las notas agudas les falta un poco más. Hacia la izquierda va más fino.',
          dedo: 'Toca Pitch y bájalo muy poco, de 9 a 8,89. El re se aquieta antes de llegar, pero sigue: a las notas agudas les falta un poco más. Hacia la izquierda va más fino.',
          hecho: 'Quieto. Ahora cada semitono mide tres números justos, así que ninguna tecla cae en medio.',
          pie: 'El mismo re: siempre el mismo número.'
        },
        'todo-el-teclado': {
          titulo: 'Míralo en todo el teclado',
          nombre: 'el teclado de arriba',
          donde: 'Brilla el teclado de arriba.',
          raton: 'Toca cuatro teclas distintas, graves y agudas, y escucha un poco cada una.',
          dedo: 'Toca cuatro teclas distintas, graves y agudas, y escucha un poco cada una.',
          hecho: 'Ninguna baila. Si alguna lo hiciera, habría que volver a Pitch.',
          dato: 'El manual de uso pide comprobarlo así, por todo el teclado.'
        },
        corta: {
          titulo: 'Pero las octavas se quedan cortas',
          nombre: 'el do del medio, en el teclado de arriba',
          donde: 'Brilla una tecla del teclado de arriba: el do del medio.',
          raton: 'He puesto el oscilador 2 quieto en un do. Toca el do del medio, que debería ser el mismo.',
          dedo: 'He puesto el oscilador 2 quieto en un do. Toca el do del medio, que debería ser el mismo.',
          hecho: 'Suenan dos notas, y no son la misma: a la del teclado le falta más de un semitono. El secuenciador apunta bien, pero lo que devuelve se queda corto.'
        },
        nivel: {
          titulo: 'Afina con Voltage A',
          nombre: 'Voltage A, en el panel 4',
          donde: 'Brilla en el panel 4: es Voltage A, de las salidas del secuenciador.',
          raton: 'Sube Voltage A despacio, hacia 9,11. El sonido ondulará cada vez más lento: para cuando se quede quieto.',
          dedo: 'Toca Voltage A y súbelo despacio, hacia 9,11. El sonido ondulará cada vez más lento: para cuando se quede quieto.',
          hecho: 'Se han fundido en una sola nota. Pitch decide lo que se apunta; Voltage A, lo grande que sale.'
        },
        comprobar: {
          titulo: 'Comprueba los do',
          nombre: ['el do más grave', 'un do agudo'],
          donde: ['Brilla la primera tecla del teclado de arriba.', 'Brilla otro do, hacia la derecha.'],
          raton: ['Toca el do más grave, la primera tecla.', 'Y ahora el do que brilla, cuatro octavas más arriba.'],
          dedo: ['Toca el do más grave, la primera tecla.', 'Y ahora el do que brilla, cuatro octavas más arriba.'],
          hecho: 'Los dos encajan con el do que sigue sonando. Lo que grabes ahora saldrá afinado.'
        }
      }
    },
    'viento-y-mar': {
      titulo: 'Viento y mar',
      portada: 'No es un ejercicio, sino un sitio: una orilla hecha solo de ruido, que se mueve sola y nunca se repite. Con auriculares, mejor.',
      montado: 'Los volúmenes vienen puestos, y ningún pin: no suena nada. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Ahora, tu orilla',
        texto: 'Déjalo sonar. ¿Tormenta? Sube la frecuencia de los osciladores 10 y 11, a 5 y 5,3, y un poco la de los dos filtros. ¿Calma? Bájalas todas un poco, y el Level del filtro 2. Cuando te guste, «Guardar este sonido».'
      },
      pasos: {
        rumor: {
          titulo: 'El rumor',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla otra vez en la matriz de sonido: es la fila del filtro.'],
          raton: ['El mar es ruido, sin nota: por ahí se empieza. Haz clic en la fila {fila} (ruido 1), columna {columna} (filtro paso bajo 1).', 'Y del filtro, afuera: fila {fila} (filtro paso bajo 1), columna {columna} (canal de salida 1).'],
          dedo: ['El mar es ruido, sin nota: por ahí se empieza. Toca la fila {fila} (ruido 1), columna {columna} (filtro 1): el primer toque lo señala y el segundo pone el pin.', 'Y del filtro, afuera: fila {fila} (filtro 1), columna {columna} (canal de salida 1).'],
          hecho: 'El mar, de lejos. El filtro le quita lo agudo, y lo que queda es ese rumor sordo. Pero está quieto, y el mar no se está quieto.'
        },
        ola: {
          titulo: 'La ola',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, en el pupitre, a la derecha.',
          raton: 'Falta que vaya y venga. Haz clic en la fila {fila} (oscilador 10, muy lento), columna {columna} (frecuencia del filtro paso bajo 1).',
          dedo: 'Falta que vaya y venga. Toca la fila {fila} (oscilador 10, muy lento), columna {columna} (frecuencia del filtro 1).',
          hecho: 'Espera unos segundos: viene una ola. El oscilador abre el filtro y lo cierra, y con él sube y baja el mar. Una cada diez segundos, y todas iguales.'
        },
        desiguales: {
          titulo: 'Ninguna como otra',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, en el pupitre, a la derecha.',
          raton: 'Olas iguales suenan a máquina. Pon encima otro vaivén, a otro paso: haz clic en la fila {fila} (oscilador 11), columna {columna} (frecuencia del filtro paso bajo 1).',
          dedo: 'Olas iguales suenan a máquina. Pon encima otro vaivén, a otro paso: toca la fila {fila} (oscilador 11), columna {columna} (frecuencia del filtro 1).',
          hecho: 'Cuando los dos empujan a la vez, viene una grande; cuando se llevan la contraria, el mar se calma. Con dos vaivenes sencillos, ya no hay dos olas iguales.'
        },
        silbido: {
          titulo: 'El viento, enfrente',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'Response del filtro 2'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla otra vez en la matriz de sonido: es la fila del filtro 2.', 'Brilla en el panel 1: es Response, del filtro paso bajo 2.'],
          raton: ['El mar ya se mueve solo. Ahora, el viento: haz clic en la fila {fila} (ruido 2), columna {columna} (filtro paso bajo 2).', 'Y al otro lado: fila {fila} (filtro paso bajo 2), columna {columna} (canal de salida 2).', 'Aún se confunde con el mar. Para que silbe, sube Response del filtro 2 a algo más de 3, sin pasar de 3 y medio.'],
          dedo: ['El mar ya se mueve solo. Ahora, el viento: toca la fila {fila} (ruido 2), columna {columna} (filtro 2).', 'Y al otro lado: fila {fila} (filtro 2), columna {columna} (canal de salida 2).', 'Aún se confunde con el mar. Para que silbe, toca Response del filtro 2 y súbelo a algo más de 3, sin pasar de 3 y medio.'],
          hecho: 'Silba, con aire alrededor, y ya no se confunde con el mar. Es otro ruido como el primero, pero Response realza una franja estrecha, y ahí asoma una nota.',
          antes: 'Sin silbido',
          ahora: 'Con silbido'
        },
        rachas: {
          titulo: 'Las rachas',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control, en el pupitre, a la derecha.', 'Brilla otra vez en la matriz de control: es la fila del Slew Limiter 1.'],
          raton: ['El viento no va y viene como las olas: cambia cuando quiere. Eso es cosa del azar. Haz clic en la fila {fila} (azar, voltaje 1), columna {columna} (Slew Limiter 1).', 'El Slew frena los saltos del azar. Llévalo al silbido: fila {fila} (Slew Limiter 1), columna {columna} (frecuencia del filtro paso bajo 2).'],
          dedo: ['El viento no va y viene como las olas: cambia cuando quiere. Eso es cosa del azar. Toca la fila {fila} (azar, voltaje 1), columna {columna} (Slew Limiter 1).', 'El Slew frena los saltos del azar. Llévalo al silbido: fila {fila} (Slew Limiter 1), columna {columna} (frecuencia del filtro 2).'],
          hecho: 'El silbido sube y baja sin repetirse, resbalando de una altura a otra. El mar tiene su paso; el viento, ninguno. Y ya nadie toca nada: suena solo.'
        },
        acercarse: {
          titulo: 'Acércate a la orilla',
          nombre: 'la frecuencia del filtro 1',
          donde: 'Brilla en el panel 1, arriba a la izquierda: es la frecuencia del filtro paso bajo 1.',
          raton: 'Ya está todo; ahora se toca. Sube despacio la frecuencia del filtro 1, de 4,5 a 5,5, y quédate donde te guste.',
          dedo: 'Ya está todo; ahora se toca. Toca la frecuencia del filtro 1 y súbela despacio, de 4,5 a 5,5. Quédate donde te guste.',
          hecho: 'De lejos solo llega lo grave; de cerca se oye romper la espuma. Con un mando has caminado hasta la orilla.'
        }
      }
    },
    'campana-y-gong': {
      titulo: 'Campana y gong',
      portada: 'Una campana que nadie toca. Suena cuando quiere, en una sala que le contesta, y de vez en cuando cae un gong. Con auriculares, mejor.',
      montado: 'Los mandos vienen puestos, y ningún pin: no suena nada. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Ahora, tu campana',
        texto: 'Déjala sonar. ¿Otro metal? Mueve la frecuencia del oscilador 2. ¿Más calma? Baja un poco Mean, en el azar, hasta 0; más abajo, los golpes caen a compás. ¿Sin gong? Baja Voltage 2 a 8. Cuando te guste, «Guardar este sonido».'
      },
      pasos: {
        golpe: {
          titulo: 'Un golpe',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pulsador de la envolvente 1'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla otra vez en la matriz de sonido: es la fila de la envolvente.', 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.'],
          raton: ['Una campana empieza por el golpe. Haz clic en la fila {fila} (oscilador 1), columna {columna} (envolvente 1).', 'Y de la envolvente, afuera: fila {fila} (envolvente 1), columna {columna} (canal de salida 1).', 'La envolvente es quien golpea. Pulsa el botón negro y suéltalo.'],
          dedo: ['Una campana empieza por el golpe. Toca la fila {fila} (oscilador 1), columna {columna} (envolvente 1): el primer toque lo señala y el segundo pone el pin.', 'Y de la envolvente, afuera: fila {fila} (envolvente 1), columna {columna} (canal de salida 1).', 'La envolvente es quien golpea. Pulsa el botón negro y suéltalo.'],
          hecho: 'Suena de golpe y se va apagando, como algo que se golpea y se deja vibrar. Pero es una nota sola, lisa: le falta el metal.'
        },
        metal: {
          titulo: 'El metal',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pulsador de la envolvente 1'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla al lado, en la matriz de sonido.', 'Brilla otra vez en la matriz de sonido: es la fila del anillo.', 'Brilla en el panel 1, arriba a la izquierda: es el pulsador negro, el que pone GATE, de la envolvente 1.'],
          raton: ['Una campana da varias notas a la vez, que no casan. Las hace el modulador de anillo, con dos osciladores: haz clic en la fila {fila} (oscilador 1), columna {columna} (anillo 1, una entrada).', 'El otro: fila {fila} (oscilador 2), columna {columna} (anillo 1, la otra entrada).', 'Que se golpee con la nota: fila {fila} (anillo 1), columna {columna} (envolvente 1).', 'Vuelve a pulsar el botón negro.'],
          dedo: ['Una campana da varias notas a la vez, que no casan. Las hace el modulador de anillo, con dos osciladores: toca la fila {fila} (oscilador 1), columna {columna} (anillo 1, una entrada).', 'El otro: fila {fila} (oscilador 2), columna {columna} (anillo 1, la otra entrada).', 'Que se golpee con la nota: fila {fila} (anillo 1), columna {columna} (envolvente 1).', 'Vuelve a pulsar el botón negro.'],
          hecho: 'Ahora es una campana. El anillo suma y resta los dos osciladores: da una nota grave y otra aguda, y la primera se queda en medio.'
        },
        campanero: {
          titulo: 'Un campanero al azar',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control, en el pupitre, a la derecha.', 'Brilla otra vez en la matriz de control: es la fila de la envolvente 3.', 'Brilla otra vez en la matriz de control, en una fila del azar.'],
          raton: ['Que toque ella sola, y cuando quiera. Haz clic en la fila {fila} (azar, disparo), columna {columna} (disparo de la envolvente 3).', 'Esa envolvente no suena: es el mazo. Fila {fila} (envolvente 3), columna {columna} (disparo de la envolvente 1).', 'Y que cada golpe caiga en otro sitio: fila {fila} (azar, voltaje 1), columna {columna} (frecuencia del oscilador 2).'],
          dedo: ['Que toque ella sola, y cuando quiera. Toca la fila {fila} (azar, disparo), columna {columna} (disparo de la envolvente 3).', 'Esa envolvente no suena: es el mazo. Fila {fila} (envolvente 3), columna {columna} (disparo de la envolvente 1).', 'Y que cada golpe caiga en otro sitio: fila {fila} (azar, voltaje 1), columna {columna} (frecuencia del oscilador 2).'],
          hecho: 'Ya puedes soltarla. Unos golpes vienen juntos y otros se hacen esperar unos segundos, y cada uno trae otro metal: el azar mueve un oscilador y el otro no.'
        },
        sala: {
          titulo: 'La sala',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla otra vez en la matriz de sonido: es la fila de la reverberación.'],
          raton: ['Una campana necesita dónde sonar. Haz clic en la fila {fila} (envolvente 1), columna {columna} (reverberación).', 'Y que conteste por el otro lado: fila {fila} (reverberación), columna {columna} (canal de salida 2).'],
          dedo: ['Una campana necesita dónde sonar. Toca la fila {fila} (envolvente 1), columna {columna} (reverberación).', 'Y que conteste por el otro lado: fila {fila} (reverberación), columna {columna} (canal de salida 2).'],
          hecho: 'La campana está a la izquierda, y la sala le contesta por la derecha. Ya no es un aparato: es un sitio.'
        },
        gong: {
          titulo: 'Y un gong',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla al lado, en la matriz de sonido.', 'Brilla otra vez en la matriz de sonido: es la fila del anillo 2.', 'Brilla otra vez en la matriz de sonido: es la fila de la envolvente 2.', 'Brilla en la matriz de control, en el pupitre, a la derecha.'],
          raton: ['Falta algo grave y raro de oír. Se hace como la campana, más abajo: haz clic en la fila {fila} (oscilador 3), columna {columna} (anillo 2, una entrada).', 'Fila {fila} (oscilador 4), columna {columna} (anillo 2, la otra entrada).', 'Fila {fila} (anillo 2), columna {columna} (envolvente 2).', 'Fila {fila} (envolvente 2), columna {columna} (canal de salida 2).', 'Y quién lo toca, otra vez el azar: fila {fila} (azar, voltaje 2), columna {columna} (disparo de la envolvente 2).'],
          dedo: ['Falta algo grave y raro de oír. Se hace como la campana, más abajo: toca la fila {fila} (oscilador 3), columna {columna} (anillo 2, una entrada).', 'Fila {fila} (oscilador 4), columna {columna} (anillo 2, la otra entrada).', 'Fila {fila} (anillo 2), columna {columna} (envolvente 2).', 'Fila {fila} (envolvente 2), columna {columna} (canal de salida 2).', 'Y quién lo toca, otra vez el azar: fila {fila} (azar, voltaje 2), columna {columna} (disparo de la envolvente 2).'],
          hecho: 'Ten paciencia: solo cae cuando el azar llega casi a su tope. Puede ser enseguida o hacerse esperar. Grave, lento, por la derecha: cuando llega, se nota.'
        },
        fundir: {
          titulo: 'De campana a gong',
          nombre: 'la frecuencia del oscilador 2',
          donde: 'Brilla en el panel del oscilador 2: es Frequency.',
          raton: 'Ya está todo; ahora se toca. Baja despacio la frecuencia del oscilador 2, de 6,5 a algo menos de 5, y escucha varios golpes por el camino.',
          dedo: 'Ya está todo; ahora se toca. Toca la frecuencia del oscilador 2 y bájala despacio, de 6,5 a algo menos de 5. Escucha varios golpes por el camino.',
          hecho: 'Las notas de la campana se han ido juntando, y juntas suenan a gong. Con un solo mando has cambiado el metal.'
        }
      }
    },
    'un-bajo-que-se-contesta': {
      titulo: 'Un bajo que se contesta',
      portada: 'Un bajo dice tres notas a un lado, y otro le contesta enfrente. Toca solo, y no hay nada grabado. Es muy grave: con auriculares se oye mucho mejor.',
      montado: 'Los mandos vienen puestos, y ningún pin: no suena nada. Lo que tengas puesto se guarda y vuelve al salir.',
      aviso: 'Ten el volumen de tu aparato a media altura.',
      fin: {
        titulo: 'Ahora, tu conversación',
        texto: 'Déjalos hablar. ¿Frases de dos notas? Baja SHAPE, del oscilador 10, de 3,4 a 3,1: poquísimo, que es muy fino. ¿Otro salto entre las notas? Mueve el nivel del pulso del oscilador 11: en 3 es más corto, y en 6 pasa de la octava. Cuando te guste, «Guardar este sonido».'
      },
      pasos: {
        frase: {
          titulo: 'Tres notas y un silencio',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla otra vez en la matriz de sonido.', 'Brilla en la matriz de control, en el pupitre, a la derecha.'],
          raton: ['Primero, quien habla: un oscilador grave. Haz clic en la fila {fila} (oscilador 1), columna {columna} (envolvente 1).', 'Y de la envolvente, afuera: fila {fila} (envolvente 1), columna {columna} (canal de salida 1).', 'Falta quien le dé la palabra: fila {fila} (oscilador 10), columna {columna} (disparo de la envolvente 1).'],
          dedo: ['Primero, quien habla: un oscilador grave. Toca la fila {fila} (oscilador 1), columna {columna} (envolvente 1): el primer toque lo señala y el segundo pone el pin.', 'Y de la envolvente, afuera: fila {fila} (envolvente 1), columna {columna} (canal de salida 1).', 'Falta quien le dé la palabra: fila {fila} (oscilador 10), columna {columna} (disparo de la envolvente 1).'],
          hecho: 'Tres notas graves, un silencio, y vuelta a empezar. El oscilador 10 no se oye, de lento que va: mientras su pulso está arriba, la envolvente repite la nota; cuando baja, se calla.'
        },
        notas: {
          titulo: 'Dos alturas',
          nombre: 'el pin de la fila {fila}, columna {columna}',
          donde: 'Brilla en la matriz de control, en el pupitre, a la derecha.',
          raton: 'Siempre la misma nota cansa. Haz clic en la fila {fila} (oscilador 11), columna {columna} (frecuencia del oscilador 1).',
          dedo: 'Siempre la misma nota cansa. Toca la fila {fila} (oscilador 11), columna {columna} (frecuencia del oscilador 1).',
          hecho: 'Otro pulso sube y baja la nota, a su aire: no espera al primero. Por eso el dibujo cambia de una frase a otra, y a veces una nota cambia a medio sonar.'
        },
        eco: {
          titulo: 'El eco, enfrente',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla otra vez en la matriz de sonido.'],
          raton: ['Ahora, el segundo músico: será el eco. Haz clic en la fila {fila} (envolvente 1), columna {columna} (eco).', 'Y que salga por el otro lado: fila {fila} (eco), columna {columna} (canal de salida 2).'],
          dedo: ['Ahora, el segundo músico: será el eco. Toca la fila {fila} (envolvente 1), columna {columna} (eco).', 'Y que salga por el otro lado: fila {fila} (eco), columna {columna} (canal de salida 2).'],
          hecho: 'A la derecha la frase suena dos veces: a la vez que la izquierda, y medio segundo después, más floja. Todavía no contesta: habla encima.'
        },
        turnos: {
          titulo: 'Que espere su turno',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de control, en el pupitre, a la derecha.', 'Brilla otra vez en la matriz de control.'],
          raton: ['Quien da la palabra a uno puede quitársela al otro. Haz clic en la fila {fila} (oscilador 10), columna {columna} (Inversor).', 'El Inversor le da la vuelta: fila {fila} (Inversor), columna {columna} (nivel del canal de salida 2).'],
          dedo: ['Quien da la palabra a uno puede quitársela al otro. Toca la fila {fila} (oscilador 10), columna {columna} (Inversor).', 'El Inversor le da la vuelta: fila {fila} (Inversor), columna {columna} (nivel del canal de salida 2).'],
          hecho: 'Ahora sí: mientras habla la izquierda, la derecha se calla; cuando termina, contesta, y bien fuerte. El mismo pulso, del derecho y del revés, reparte los turnos.'
        },
        'otra-voz': {
          titulo: 'Otra voz',
          nombre: ['el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}', 'el pin de la fila {fila}, columna {columna}'],
          donde: ['Brilla en la matriz de sonido, en el pupitre, a la izquierda.', 'Brilla otra vez en la matriz de sonido.', 'Brilla al lado, en la matriz de sonido.', 'Brilla otra vez en la matriz de sonido: es la fila del anillo.'],
          raton: ['Contesta con la misma voz, como un loro. Vamos a cambiársela: quita el pin de la fila {fila} (eco), columna {columna} (canal de salida 2), con un clic.', 'El eco, al modulador de anillo: fila {fila} (eco), columna {columna} (anillo 1, una entrada).', 'Y el mismo eco por la otra: fila {fila} (eco), columna {columna} (anillo 1, la otra entrada).', 'Y del anillo, afuera: fila {fila} (anillo 1), columna {columna} (canal de salida 2).'],
          dedo: ['Contesta con la misma voz, como un loro. Vamos a cambiársela: quita el pin de la fila {fila} (eco), columna {columna} (canal de salida 2): un toque lo señala y otro lo quita.', 'El eco, al modulador de anillo: fila {fila} (eco), columna {columna} (anillo 1, una entrada).', 'Y el mismo eco por la otra: fila {fila} (eco), columna {columna} (anillo 1, la otra entrada).', 'Y del anillo, afuera: fila {fila} (anillo 1), columna {columna} (canal de salida 2).'],
          hecho: 'Ya son dos. El anillo multiplica el eco por sí mismo, y eso lo sube una octava: contesta lo mismo, pero con otra voz.'
        },
        insistir: {
          titulo: 'Que insista',
          nombre: 'Feedback, del eco',
          donde: 'Brilla abajo, en el panel 1: es Feedback, de Echo A.D.L.',
          raton: 'El silencio aún se hace largo. Sube Feedback hasta 8,5: lo que sale del eco volverá a entrar en él.',
          dedo: 'El silencio aún se hace largo. Sube Feedback hasta 8,5: lo que sale del eco volverá a entrar en él.',
          hecho: 'La derecha contesta tres veces, cada una más floja, como quien se aleja. Y cuando acaba, la izquierda vuelve a preguntar.'
        }
      }
    }
  }
};
