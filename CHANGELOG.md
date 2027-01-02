# Changelog

Todos los cambios notables de este proyecto se documentan en este archivo.

El formato está basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/),
y este proyecto sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

### Añadido
- **Una demo nueva, «Una nave que no existe»** (☰ → Demos): tres minutos de música electroacústica sobre la tocata en re menor de Bach, sin la fuga. La pieza está escrita para que una iglesia llene sus silencios; aquí la nave la va haciendo la música, y luego se va. En ocho partes, que va diciendo qué se oye en cada una. Pide un aparato potente: en un móvil puede cortarse.
- **Una demo nueva, «Te llamo»** (☰ → Demos): tres minutos de música electroacústica sobre el coral «Ich ruf zu dir» de Bach. Sus tres voces son una voz que llama, agua y un corazón, y lo que cambia es la distancia que hay entre ellas; en ocho partes, que va diciendo qué se oye en cada una.
- **Una demo nueva, «Sobre un bajo de Bach»** (☰ → Demos): dos minutos y medio de música electroacústica sobre el tema de la Passacaglia en do menor, en ocho partes, que va diciendo qué se oye en cada una.
- **Que se vea de lejos lo que se toca**: con el Synthi entero en pantalla, cada mando que se mueve lleva alrededor una luz que no encoge con él, sigue encendida mientras se mueve y se apaga despacio; un pin que se pone es un fogonazo que se
  abre, y uno que se quita, un aro azul que se cierra. Lo mueva la mano, otro aparato de la sala, una demo o MIDI. Antes, en la vista general, no se veía nada. Al abrir un patch no se enciende. Para una pantalla grande hay una intensidad nueva, «Para
  el público», en ☰ → Ajustes → Pantalla → Brillo al mover algo, y en el menú del escritorio: más grande y más despacio. Es de cada aparato (`ui/luzEscenario.js`).
- **Qué dicen los rótulos de los mandos, o que no digan nada** (☰ → Ajustes → Pantalla → Rótulos de los mandos; en el escritorio, también en su menú): un interruptor general, «Mostrar rótulos», y cuatro sueltos: la posición del mando
  (0 a 10), voltajes y resistencias, frecuencias y ganancias, y el dibujo. De fábrica, todo puesto. Sin rótulos se toca a ciegas, como en el Synthi original: los mandos se encienden, giran y se apagan igual, también con el dedo. El
  rótulo de los pines obedece ahora a voltajes y ganancias, que antes no (`utils/tooltipUtils.js`).
- **Un dibujo de lo que hace el mando, en su rótulo** (el oscilador y el filtro paso bajo): al ponerse encima o tocarlo, la onda como queda con su nivel y su forma, y por detrás, tenue, a tope; y en Frequency y Response del
  paso bajo, lo que deja pasar, en hercios y decibelios, con el corte, cuánto se realza el borde y cuándo oscila solo. Se mueve con el mando, lo gire la mano o MIDI. Las curvas salen de las cuentas del sonido. Se quita en Ajustes →
  Pantalla → Rótulos de los mandos, y en el escritorio también en su menú (`ui/dibujosDeMandos.js`, `ui/rotuloDibujado.js`).
- **La forma de la envolvente, en el rótulo de sus mandos, y un punto que la recorre mientras suena** (las tres, en Delay, Attack, Decay, Sustain, Release y los dos niveles): cómo sube, baja y se apaga según su modo, con lo que dura
  cada tramo y resaltado el que se toca; en Envelope Level, la que sale a la matriz, también del revés, y en Signal Level, lo que deja pasar de la señal. Si da vueltas, cada cuánto. En los modos que se cierran solos Decay acaba antes de lo
  que marca su mando, y el dibujo lo dice. El punto va por donde va la envolvente ahora mismo; con el sonido parado, no está. Suena igual (`utils/envolventeD100.js`, `utils/mirilla.js`).
- **Las ocho bandas del banco de octavas y su suma, en el rótulo de sus mandos**: lo que deja pasar cada banda, tenue; las ocho juntas, en verde, con lo que se refuerzan y se quitan entre ellas; y en amarillo la del mando que se toca,
  con su frecuencia debajo. Con todos a cero, una línea abajo. Sale de los mismos números que los filtros que suenan (`utils/bancoD100.js`).
- **Lo que hacen los cables, en el rótulo de los filtros**: si un cable mueve el corte, además de lo que marca el mando se ve, en celeste y moviéndose, por dónde anda de verdad: la curva en el dibujo del paso bajo, o una franja si va
  deprisa, y un renglón con los hercios y los voltios (en el paso alto, solo el renglón). Sin cable, o con el sonido parado, lo de siempre. Suena igual, y sin rótulo a la vista no corre nada. Apagado de fábrica, porque en un móvil no está
  claro que no corte el sonido; se enciende en Ajustes → Pantalla → Rótulos de los mandos, «Lo que hacen los cables», y en el escritorio también en su menú (`ui/rotuloConCables.js`, `utils/loDeVerdad.js`). Se pinta unas veinte veces por segundo, no en cada fotograma, para no quitarle sitio al sonido.
- **Encender un grupo entero de la matriz** (paneles 5 y 6): tocar el rótulo que abarca varias columnas o filas («FILTERS», «(LOW PASS)», «OSCILLATOR 1») las deja encendidas todas, en una banda, y tocarlo otra vez las apaga.
  Con algo encendido en el otro eje, un solo recuadro señala el cruce entero. Antes ese rótulo no hacía nada (`ui/nivelesCabeceras.js`).
- **Dejar encendida una fila y una columna** en las matrices de los paneles 5 y 6: se toca su número o su rótulo en la cabecera y se queda iluminada hasta tocarla otra vez; con las dos, el cruce queda señalado, que es donde va el pin.
  Responde por pequeño que se vea el panel, igual que los pines (en la vista general, en perspectiva, no responden ni unos ni otras), y en su ventana suelta. Se apaga al cargar otro patch, al reiniciar y al empezar un tutorial (`ui/toqueCabeceras.js`).
- **El teclado superior, por un programa de sonido aparte** (en pruebas; solo la aplicación de escritorio en Linux, en Ajustes → Audio y en el menú Audio): busca que la nota salga antes al tocar. Apagado de fábrica. Suena con una voz fija, que no
  obedece a los mandos ni entra en la grabación. Si el programa se para, la opción se apaga, lo dice y el teclado vuelve al Synthi. El programa viene dentro del AppImage y del `.deb`, y pide un Linux con glibc 2.35 o posterior (Ubuntu 22.04, Debian 12); sin él la opción no aparece.
- **Responder antes al tocar** (solo la aplicación de escritorio en Linux, en Ajustes → Audio y en el menú Audio): abre la aplicación con bloques de sonido más cortos. Apagado de fábrica, porque con sonidos pesados puede haber algún corte.
  Vale al volver a abrir. Si se da `--audio-buffer-size` por la línea de órdenes, manda esa.
- **El aviso de que la aplicación de escritorio ya está abierta** (o de que otro programa usa su puerto) sale en el idioma puesto, y si no se sabe, en español. Antes, siempre en inglés.
- **La mejor latencia para cada aparato** (☰ → Ajustes → Audio → «Buscar la mejor para este aparato»; en el escritorio, también en el menú Audio): una prueba en silencio que busca el búfer de audio más corto
  que aguanta sin cortes, con módulos del Synthi trabajando. Enseña por dónde va, se puede cancelar, y al acabar propone: solo cambia si se acepta. En los navegadores que no dejan elegir la latencia o no dicen sus cortes, lo explica
  (`utils/pruebaLatencia.js`).
- **Esa prueba ya no da por bueno un sonido que se ha parado**: si la salida de audio se cae mientras mide, descarta ese búfer, y si se cae en todos lo dice, sin proponer nada. Antes lo proponía, porque un sonido parado no tiene cortes.
- **Esa prueba dice «ninguno» muchas menos veces**: si con toda su carga no vale ningún búfer, pasa otra vez con menos, que se parece más a lo que gastan los sonidos, y propone un escalón más que el que aguanta.
- **Latencia de salida**, en Ajustes → Audio: la que da el sonido en marcha, no la elegida, con el búfer real en ms y en muestras y la frecuencia de muestreo.
- **Obras** (☰ → Aprender, al final): patches con interés musical, montados paso a paso desde el Synthi vacío. La primera, **«Viento y mar»**: una orilla hecha solo de ruido, con olas desiguales a un lado y, al otro, un viento que
  silba a rachas; se mueve sola, y al acabar dice qué tocar para hacerla propia. La segunda, **«Campana y gong»**: una campana que toca sola, sin compás y cada vez con otro metal, en una sala que le contesta, y de vez en cuando un gong.
  La tercera, **«Un bajo que se contesta»**: un bajo dice tres notas a un lado y otro le contesta enfrente, una octava más arriba, sin nada grabado.
- **Tutorial «Canta la nota»** (☰ → Aprender): el conversor de altura a voltaje. Cantas, y un oscilador canta tu misma nota; con Range a la mitad, a pasos más cortos; más agudo que tú, a dos voces; y con el seguidor de envolvente,
  se calla cuando te callas.
- **Tutorial «La voz manda»** (☰ → Aprender): el seguidor de envolvente. Hablas, y un zumbido del Synthi se abre y se cierra con tu voz; del revés, se aparta cuando hablas; y al final, tu voz abre el filtro por el que pasa. Sin micrófono, los
  tutoriales que lo usan ya no cuentan que se oye tu voz al dar un paso por hecho.
- **Tutorial «Tu voz en el Synthi»** (☰ → Aprender): el micrófono por la entrada 1, la voz tapada por el filtro y hecha de robot por el modulador de anillo. Si no hay micrófono o se niega el permiso, el tutorial
  lo dice y tiene un botón para volver a pedirlo.
- **Tutorial «El sonido que gira»** (☰ → Aprender): un sonido que se pasea solo entre los dos altavoces, con un oscilador lento que sube el volumen de un canal mientras el Invertor baja el del otro; despacio, deprisa, y un solo viaje con la envolvente.
- **Tutorial «El eco»** (☰ → Aprender): un golpe seco que vuelve una vez, pegado o medio segundo después; varias veces, con Feedback; y el punto en que ya no se apaga y silba solo, y cómo se vuelve de ahí.
- **Tutorial «La reverberación de muelle»** (☰ → Aprender): un golpe seco que se manda a los muelles y vuelve con cola, el Mix y el Level, y qué pasa si los muelles van antes de la envolvente en vez de al final.
- **Tutorial «La salida»** (☰ → Aprender), que abre el curso «Espacio y sonido de fuera»: el volumen, el Pan y el Filter de un canal, y dos sonidos repartidos a izquierda y derecha.
- **Tutorial «El azar»** (☰ → Aprender): el generador de azar manda en la altura de una nota, de una melodía que no decide nadie a un temblor casi imperceptible.
- **Tutorial «El joystick»** (☰ → Aprender): la altura de una nota y lo clara que suena, con una sola mano, y para qué sirve el Range.
- **Dos tutoriales del control por voltaje** (☰ → Aprender): «Un mando que se mueve solo», donde un oscilador lento abre y cierra un filtro mientras se ve su voltaje en el osciloscopio, y «Trémolo», el mismo oscilador al
  volumen del canal y, al final, a la altura.
- **La pantalla de carga monta un patch**: cada panel, cuando está hecho de verdad, se enciende con lo que él es (los osciladores, sus ondas; el osciloscopio, una figura; las agujas, los pines, las correderas…) y manda
  su señal a la línea de debajo, que empieza plana y le suma un armónico por panel: la barra es la onda. Cambia cada vez. Con «reducir movimiento», lo mismo, quieto.
  Y desde el primer instante el aparato se calienta: mientras no llegan, los paneles se van dibujando a media luz, uno tras otro, al paso de lo que duró la última carga; al llegar, cada uno prende.
  También en un aparato lento, donde no se movía nada hasta que el programa acababa de arrancar.
- **Las demos, a mano**: en ☰ → Demos (y en Archivo, en el escritorio), y en una tercera pestaña de la ventana de Patches, con lo que dura cada una y un botón para copiar su enlace. Tocar una enciende el Synthi y la
  hace sonar. `?demo` a secas abre la lista. En ☰, Ajustes pasa al final de la tercera columna.
- **El minimapa**: al acercarse, el Synthi entero en pequeño abajo a la derecha, con un recuadro sobre lo que se ve en la pantalla; al pulsar en una parte, la vista va allí. En el móvil, más pequeño.
  Con «Sin desplazar» no sale. Arrastrando el recuadro, la vista va con él. En ☰ → Minimapa, o en Ajustes → Pantalla
  (también en el escritorio), se elige siempre a la vista, solo al moverse o quitado, y se recuerda. En un tutorial se aparta de lo que hay que tocar.
- **Las últimas órdenes**: otra pestaña en «Cómo está el Synthi», con lo último que se ha tocado: la hora, el mando por su nombre, cómo ha quedado y de dónde vino (a mano, MIDI, OSC, la sala, una sesión o un tutorial).
- **Cómo está el Synthi**: en ☰ → En pantalla (y en Ayuda, en el escritorio), una ventana con todos los módulos por paneles. De cada uno dice si duerme, si está en marcha o si no le entra señal, qué le entra y a dónde
  sale; al tocarlo, el Synthi va a él. Arriba, qué canales de salida están abiertos y conectados, o por qué no sale nada.
  La pestaña **Avisos** dice «Todo bien» o qué falla (el silencio general, el sonido parado, la tarjeta), y copia un informe sin nada personal para contar un fallo.
- **Los paneles, por su nombre**: sus ventanas, el menú «Paneles flotantes», el del escritorio, los avisos y los atajos de Ajustes dicen «3 · Osciladores» o «A · Salidas» en vez de «Panel 3», en los siete idiomas.
  El número va siempre delante; en una ventana pequeña donde no cabe el nombre, queda él solo.
- **Las cabeceras de las matrices, siempre a la vista de serie**: al acercarse a una matriz, los rótulos de filas y columnas se quedan en el borde. Se quitan en Ajustes → Pantalla, o en el menú de la matriz; quien las tuviera quitadas a mano las sigue teniendo así. Durante un tutorial se apartan, que taparían el pin que pide.
- **Sesiones**: graba lo que se toca, no el sonido (mandos, pines, teclas, joysticks, secuenciador, abrir un patch), y lo reproduce en el propio Synthi, que se mueve a la vista. En ☰ → Sesión: grabar, reproducir,
  pausar, volver al principio, guardar y abrir, también desde una ventana pequeña que dice por dónde va y cuánto queda y deja elegir la espera máxima. Irse sin guardarla pregunta. Abre también los `.seq` del SynthiGME de SuperCollider.
- **La aplicación de Android** (en pruebas, `capacitor/LEEME.md`): la web entera dentro de un APK, a pantalla completa y sin red. Los patches, las grabaciones y las asignaciones MIDI se
  guardan en Descargas y se comparten; «atrás» cierra lo último que se haya abierto (también una ventana o un tutorial) y, si no hay nada, la minimiza sin que deje de sonar. Pinta también junto a la cámara.
- **Modo concierto**: con el desplazamiento bloqueado («Sin desplazar»), en la vista o en la ventana de un panel, todo obedece al primer toque y con varios dedos a la vez. Los pines van a un toque, y
  el dedo quieto ya no abre menús.
- **Los selectores, por su rótulo**: tocar el nombre de una posición lleva el mando a ella. En Mode de las envolventes, Function y Range del frecuencímetro, los cuatro del osciloscopio (en los de
  escala, la cifra) y el Retrigger de los teclados. Y el botón derecho sobre un selector abre su menú sin girarlo.
- **La regleta, enchufada de verdad**: cada enchufe usado lleva su clavija y una etiqueta de cinta que dice a dónde va, con una luz que sigue al sonido. Tocar un enchufe abre su **caja de
  conexiones**: se une tocando un sitio o arrastrando el cable, y se quita tocándolo; con el botón derecho, desconectar, dejar como de serie o verlo en Ajustes. Son las mismas conexiones de
  Ajustes → Audio, y ahora se pueden deshacer.
  - **Con otros programas**, en la aplicación de Linux en multicanal: las tarjetas y los programas abiertos (Ardour, un navegador…) salen en la caja, y lo elegido vuelve al abrirlos otra vez.
- **MIC AMP**: los dos amplificadores de micrófono (plano D100-11 de 1982), cada uno a la entrada que se elija.
- **La llave**: el Synthi se abre apagado, como el de verdad, y lo primero es girarla. Brilla abajo a la derecha del armario y vale tocarla sin acercarse. Se encienden la luz de los paneles, las cifras y el
  osciloscopio, y el sonido entra sin golpe. Apagado se puede montar igual, no suena y no gasta batería; y al apagarlo no se pierde nada. También en ☰, en el menú de escritorio y con la `E`. Los tutoriales
  y los sonidos de ejemplo empiezan por ella. Para saltársela: Ajustes → General → «Encenderlo al abrir».
- **La sala, a oscuras** (☰, Ajustes → Pantalla → Luces, el menú de escritorio o la `O`): se quedan los paneles iluminados y algo de reflejo en el pupitre. Bajando además **PANEL LIGHTS**, la palanca del
  panel D (o la `L`), solo se ven los pilotos, las cifras, los voltímetros y el osciloscopio.
- **El teclado y la corriente, enchufados** en el panel D, con sus cables. Tocar la caja del teclado lleva a él.
- **Los enchufes son paneles**: las cuatro placas de conectores de debajo del armario son ahora los paneles A, B, C y D, y se tratan como los demás. Doble toque para acercarlos, su ventana, su
  tecla (de la A a la D), sus notas, los menús y la aplicación de escritorio. «Reiniciar enchufes» deja sus conexiones con la tarjeta como de serie. Y están redibujados contra las fotos del
  Synthi de Cuenca, con las cajas, los conectores y los rótulos en su sitio.
- **El Invertor/Buffer del panel 4** (planos D100-15 de 1982): suma un voltaje fijo (Offset) al que entra y lo saca igual, atenuado o del revés (Gain). Entrada en la
  columna 65 de la matriz de control y salida en la fila 122. Para tocar el teclado con la escala al revés, o corrida. Con OSC (`/invertor/gain`, `/invertor/offset`), patches y sala.
- **Demos** (en marcha): patches que se tocan solos, con los mandos moviéndose a la vista. La primera, «Del pulso a la nota», se abre con el enlace `?demo=del-pulso-a-la-nota`: la ventana de la sesión
  dice qué se está oyendo, se puede parar para seguir tocando desde ahí, y con deshacer vuelve lo que hubiera.
- **Sonidos de ejemplo** (☰ → Sonidos de ejemplo, o la ventana de Patches): catorce montajes de los dos manuales del Synthi 100, listos para abrir y tocar. Siete suenan solos, cinco
  son para el teclado y dos los toca el secuenciador. Cada uno dice qué se oye, qué tocar en él y de qué página sale, y tiene su enlace (`?sonido=campana`). Abrir uno no pierde lo
  que se estaba haciendo: con deshacer vuelve todo, también lo grabado en el secuenciador.
- **Una invitación al llegar por primera vez**: hacer sonar el Synthi en tres minutos, paso a paso. Se cierra y no vuelve.
- **El Gabinete de Cuenca** (☰ → Aprender): un tutorial con la historia del Gabinete de Música Electroacústica, el cierre, el rescate de la Universidad de Castilla-La Mancha, que hoy custodia el
  Synthi 100, y la restauración, con enlaces a la web de Fuzzy Gab. Acaba con una campana. También se dice en el primer tutorial, en «De Londres a Cuenca» y en Ajustes → Acerca de.
- **Seis tutoriales para conocer el Synthi** (☰ → Aprender, en español), con los que el primer curso queda completo: moverse por él; girar los mandos deprisa y fino, y devolverlos a su sitio; las dos
  matrices, la que suena y la que manda; los pines y sus colores; por qué no suena, siguiendo la señal hasta encontrar dos averías, y guardar un sonido y grabar lo que suena.
- **Tutoriales de los teclados** (☰ → Aprender, en español): ocho, en dos cursos nuevos. La altura, el disparo y la fuerza, cada una por su lado; ligar o atacar; resbalar de una
  nota a otra; los dos teclados a la vez; afinar la octava, y poner de acuerdo los dos. Se tocan con el ratón, los dedos o un teclado MIDI.
  - Con el móvil de pie, la tarjeta de un tutorial ya no sale recortada y lo de más abajo del Synthi (el teclado) puede subir por encima de ella.
- **Tutoriales de las ondas** (☰ → Aprender, en español): siete más. Qué es un sonido, hasta dónde llega el oído por abajo y por arriba, por qué el doble de onda no suena el doble, fabricar un timbre
  sumando senos, torcer una onda, afinar dos osciladores escuchando los batidos, y el ruido y su color.
- **Tutoriales de los filtros** (☰ → Aprender, en español): cinco más. Quitar graves y quedarse con una banda, la resonancia hasta que el filtro canta solo, buscar los armónicos de un sonido de uno en uno,
  ruido que se toca como una melodía, y el banco de octavas.
- **Tutoriales de las envolventes** (☰ → Aprender, en español): seis, en un curso nuevo. De un pitido a una nota; un golpe, una cuerda, un soplo y un arco con el mismo oscilador; tres notas con un solo
  disparo gracias al retardo; las cinco posiciones del selector; llevar la envolvente al filtro y a la altura; y que la altura cambie sus tiempos, para que las graves duren más, como en un piano.
- **Tutoriales del secuenciador** (☰ → Aprender, en español): diez. Grabar un gesto del joystick, manejar el reloj, grabar una melodía tocada en el teclado, escribirla nota a nota sin
  tocar a tiempo, atrapar una melodía que ha salido al azar, corregir una nota sin tocar las demás, grabar el filtro encima de la melodía, que se repita sola con la cuarta llave, llevar el
  compás con un oscilador o con el azar, y afinar el secuenciador.
- **El teclado doble, en su sitio**: está delante del mueble, bajo el reposabrazos y con sus patas, como en el Synthi 100 del GME de Cuenca.
  Se ve en perspectiva y se aplana al ampliar, a la vez que el pupitre. De lejos, un toque lo acerca; de cerca suena, también con acordes.
  Se puede sacar a su ventana, y al cerrarla vuelve a su sitio. Las teclas pulsadas se ven hundirse también de lejos.
- **El nombre del Gabinete**: el logo de Fuzzy Gab en los cajones de los altavoces, y la etiqueta del Gabinete en el teclado y en la regleta
  de conectores, donde las lleva el de verdad.

- **Todas las tomas del Synthi** (aplicación de escritorio, Linux con PipeWire): 16 salidas (los 8 canales, las 2 mezclas y los 4 envíos) y
  12 entradas (los 8 amplificadores y los 4 retornos), cada una con su nombre en qpwgraph. Eran 12 y 8, y los envíos y retornos compartían toma. Entrar y volver a salir tarda
  de 61 a 72 ms, y tardaba 185. Al activarlo, la aplicación se cierra y se vuelve a abrir. **Se quita el programa nativo** que daba las de antes, y con él su compilación
  y la fila «Buffer multicanal» de Ajustes.
- **Con una tarjeta de más de dos canales, cada uno sale por el suyo**, también en la web. Antes el navegador los mezclaba en dos.
- **Pines con un solo toque** (Ajustes → Manejo, y en el menú de escritorio): el dedo pone o quita el pin a la primera. De serie, como hasta ahora: el primer toque dice cuál es.
- **Los interruptores también se reinician y se asignan por MIDI**: HI/LO, voltímetros, Retrigger y las palancas del secuenciador. GATE y los botones del secuenciador, por MIDI. Con el botón
  derecho o una pulsación larga, como en las perillas.
- **OSC en lo que no lo tenía**: los ocho filtros, el banco de octavas y los voltímetros (`OSC.md`).
- **Los mandos, con el teclado**: Tab para llegar y las flechas para girarlos; la vista va detrás. Y con nombre para los lectores de pantalla.
- **Un paquete `.deb` para Ubuntu y Debian**, además del AppImage: se instala con `apt`, sale en el menú de aplicaciones y trae el permiso que piden los Ubuntu nuevos (AppArmor).

### Cambiado
- **Los tutoriales encienden los rótulos que necesitan**: con ellos quitados en Ajustes, «súbelo hasta 7,5» no se podía leer. Mientras dura el tutorial se ve la posición del mando y, si sus pasos hablan de hercios o de voltios, también
  esas cifras. Al salir, como estaban: lo guardado en Ajustes no se toca, y si se cambia allí a mitad, manda eso (`tutoriales/rotulos.js`).
- **El búfer de audio se llama así y se elige en milisegundos** (☰ → Ajustes → Audio; en el escritorio, también en el menú Audio): el mínimo del aparato, 20, 30, 40, 60, 80, 100, 150 o 200 ms. Antes eran cinco nombres y solo dos decían su cifra.
  Lo que se tuviera elegido sigue valiendo, y lo de fábrica no cambia. El navegador redondea lo que se le pide y no pasa de 8192 muestras (171 ms a 48 kHz): el valor real está en «Latencia de salida». Al cambiarlo, dice que se aplica al recargar
  la página o al volver a abrir la aplicación (`ui/audioSettingsModal.js`).
- **La luz de las cabeceras de las matrices, por niveles**: al pasar por un pin, en los rótulos se encienden su número, su entrada y el módulo entero al que pertenece («FILTERS», «OSCILLATOR 1»), cada uno en su casilla. Antes era una tira recta
  que cruzaba el nombre del módulo. En los dos paneles, con las cabeceras fijas y sin fijar (`ui/nivelesCabeceras.js`).
- **La vista ya no pinta un lienzo negro de más** en las pantallas táctiles y en el modo rendimiento: se llenaba en cada fotograma sin ningún fondo que poner. En rendimiento, la sala y los altavoces quedan un punto más nítidos; lo demás se ve igual.
- **Las teclas del Synthi suenan un poco antes** al tocarlas con el ratón o el dedo: unos 0,8 ms menos en el ordenador donde se ha medido. Antes de sonar se volvía a medir dónde está cada una de las 122 teclas; ahora solo si el teclado se ha movido
  (`ui/keyboardWindow.js`).
- **Suave, solo a la mano**: deshacer, rehacer, los pasos de los tutoriales y reiniciar un mando, un módulo o un panel ponen el valor al momento, en 10 ms o menos, y todos los mandos a la vez. Antes se deslizaban de 45 a 135 ms.
- **El primer sonido que se abre ya no entra a trozos** en los aparatos justos: el volumen, que se baja al cargar, espera a que el motor haya alcanzado su retraso (como mucho, 2,5 s). Donde no hay retraso entra casi igual que antes, y tocar una
  tecla o un mando lo devuelve en el acto. Solo en los navegadores de la familia de Chrome (`utils/ponerseAlDia.js`).
  Los que traen el secuenciador grabado, como «Ritmo» y «Secuencia», empiezan entonces por su primera nota: antes corrían mientras tanto y se la comían.
- **La primera tecla tras encender con una sesión recuperada ya no sale atascada**: con pines puestos, el Synthi no calienta los módulos al girar la llave.
- **Los mandos de los osciladores contestan antes**: al girar la frecuencia, la nota llega en unos 50 ms, igual subiendo que bajando (antes, más de 300, y más bajando), sin escalones. Los niveles y la forma del seno, también en 50.
- **Los demás mandos también contestan antes**: el filtro y el pan de las salidas llegan en unos 75 ms (antes, más de 900), y los niveles, los filtros, el banco, las entradas, los retornos y el margen del joystick, en menos de 100 (en Firefox, unos 50 ms más). Girar de golpe
  el filtro de una salida ya no da escalones. El número está en un solo sitio (`configs/suavizado.js`).
- **Y los que suavizaban por su cuenta**: el retardo, la mezcla y la realimentación del eco, el Slew Limiter y el seguidor de envolvente llegan en unos 70 ms (antes, 115). Los dos niveles de las envolventes, que iban a 23 y 46, van
  a lo mismo que los demás; su ataque no pasa por ahí.
- **En Firefox, apagar el Synthi con algo sonando ya no da un golpe**: el sonido se va en un cuarto de segundo, como en los demás navegadores.
- **En Firefox, silenciar o mover de golpe un mando (filtros, eco, muelle, margen del joystick) ya no da un chasquido**, y cargar un patch lo da mucho menor. A cambio, allí esos mandos responden unos 50 ms más tarde. Tampoco va ya a saltos la palanca del
  joystick, ni chascan el reparto de las entradas y de las pistas de la grabación.
- **Con las 16 salidas del escritorio, el sonido gasta casi una cuarta parte menos**, y suena igual: las conexiones de cada canal con las salidas por las que no sale ya no se calculan. En estéreo se nota poco (`core/reparto.js`).
- **Los pines van derechos a cada módulo**, sin un nodo de paso en medio, en el secuenciador, las envolventes, los filtros y los canales de salida. Suena igual.
- **El secuenciador gasta la cuarta parte y los filtros, una quinta parte menos**, sonando igual muestra a muestra: un test los compara con los de antes sin tolerancia.
- **Las envolventes gastan un tercio menos**, sonando igual muestra a muestra y con el piloto encendiéndose en el mismo instante: el mismo test las compara con las de antes.
- **Los zooms automáticos, más suaves** (doble toque, tutoriales, minimapa, regleta, teclado): una sola regla para todos, el tiempo según lo lejos que se vaya, y arrancada y frenada sin tirón. El mueble se aplana a la vez.
  Un dedo, la rueda o las flechas los paran donde estén. Con «reducir movimiento» en el sistema, sin viaje.
- **Un solo «×» para cerrar**: el mismo en todas las ventanas, en la misma esquina, con 44 px para el dedo y con nombre para los lectores de pantalla. En los tutoriales, «Salir» y «Ahora no» tienen forma de botón.
- **Los rótulos del panel 1, en su sitio**: cada uno centrado sobre su mando y todos a la misma altura (se iban hasta 1,3 px a la derecha), y los títulos, centrados en su barra negra. ECHO A.D.L. sigue a la
  derecha, como en el aparato.
- **Los textos de los paneles 3 y 4, en su sitio**: los rótulos, en el eje de su mando y, en el 4, todos a la misma altura (se llevaban hasta 2 px), y los títulos, en el centro de su barra negra.
- **Los ▼ del panel 4, sin tocar su rótulo**: los de los mandos con − y +, 1,5 px más abajo, como en el aparato. Las flechas de los dos ENVELOPE FOLLOWER, a la altura de las de los demás. En el panel 7, FILTER, a la misma altura que PAN.
- **Los menús de las notas llevan iconos**, como los de los paneles y los mandos. En Patches, «Sobrescribir» es un botón corriente (era el único azul), y los amarillos que quedaban sueltos en las ventanas son el de siempre.
- **La sala, con el móvil tumbado, cabe entera**: el nombre de la sala y el de este aparato, uno al lado del otro. Dentro, si hay más de lo que se ve, lo dice una flecha encima de los botones.
- **Las ventanas, de una sola familia**: las preguntas, la sala, la sesión, el registro OSC, Patches y los menús contextuales llevan el fondo, el borde y la letra de Ajustes y del menú ☰. En el móvil, las preguntas ya no llegan de borde a borde ni los avisos largos salen en una columna; y en Safari se lee el desplegable de la sesión.
- **La pantalla de carga enseña lo que carga**: el Synthi a línea, donde se enciende cada pieza y cada panel cuando ya está hecho, y debajo, lo que está haciendo en ese momento. Cae justo encima de la escena,
  así que al quitarse no salta. Si algo tarda o no llega, lo dice. En los siete idiomas.
- **Una nota sostenida puede bailar al grabarla en el secuenciador**, como avisa el Handbook (p. 78): si su voltaje cae entre dos de los 256 valores de la memoria, salta de uno a otro. Se quita como
  dice el libro, ajustando el Pitch del teclado (8,89). Antes se quedaba quieta siempre, y ese ajuste no se podía oír.
- **La aplicación de escritorio corre encerrada en el *sandbox* de Chromium**, como un navegador. Se había quitado por el programa nativo del multicanal, que ya no está.
- **El AppImage abre con doble clic en los Ubuntu nuevos**, sin instalar `libfuse2`.
- **Los documentos, al día**: `ARCHITECTURE.md` contra el código, y la hoja de ruta, los pendientes y el README con lo que hay hoy.
- **Agarrar y soltar un mando en el móvil, al momento**: antes, medio segundo cada vez. También con lo nítido aún llegando tras un zoom, que ya no vuelve a empezar.
- **Se abre antes**: una cuarta parte menos de espera en un PC y una quinta en un aparato lento. Las primeras fotos de los paneles van a media resolución, que de lejos no se nota, y las
  buenas se hacen enseguida, sin estorbar.
- **El sonido gasta la mitad de procesador**, y suena igual. Un patch normal cabe en un aparato seis veces más lento que un PC corriente, y con todo enchufado ya no hay cortes en el PC
  (`design/coste/LEEME.md`).
- **Los Ajustes, rehechos** (`design/ajustes/LEEME.md`): a pantalla completa en el móvil, de pie y tumbado, y sin perder el sitio al girarlo. Lo que ocupaba quince pantallas de bajar
  con el dedo son ahora dos. Secciones nuevas: Pantalla y Manejo. Lo que cada uno tenía puesto sigue igual.
  - **Las conexiones con la tarjeta**, cada una en su página, para las 16 salidas y las 12 entradas, y **se recuerdan para cada tarjeta**. Al pasar de una tarjeta mono a una estéreo, la
    derecha ya no se queda muda.
  - A mano, lo que solo estaba en otro menú: encender el MIDI y los rótulos fijos de las matrices.
  - Fuera lo que no hacía nada: el aviso de «todas las optimizaciones», la escala de renderizado y, en la web, OSC, que necesita la aplicación de escritorio.
  - «Volver a los de serie» respeta las asignaciones MIDI y los atajos.
  - El autoguardado de cada 10 minutos guarda; antes, con ese valor, no guardaba nunca.
- **El menú de la aplicación de escritorio, con el orden y los nombres de la web**: un menú Ajustes con las secciones de su ventana, y grabar y empezar de cero en Archivo.
  Cada cosa se llama igual en los dos sitios, en los siete idiomas. Pantalla completa, también con F11.
- **Electron 45** (era el 40), con el Chromium de diciembre. En Windows ya no hay versión de 32 bits, y en Mac hace falta macOS 13.
- **El menú rápido (☰), ordenado**: en vez de una fila de catorce iconos, un panel con nombres y en grupos, con los tutoriales lo primero.
  A la vista quedan solo el silencio y ☰, y deshacer y rehacer cuando hay algo que deshacer.
- **Se abre con todo a la vista**: el mueble hasta el suelo, con el teclado delante y un altavoz a cada lado. Antes se abría más cerca, cortado por
  el reposabrazos. El doble clic y el doble toque, estando ampliado, vuelven a esta vista. Con el móvil de pie, el mueble llena el ancho. En el modo
  Ventanas se ve como antes.
- **De pie o tumbado, como cada uno quiera**: ya no hay que poner el móvil en horizontal, ni sale el aviso, ni la aplicación instalada lo impone. Al girarlo se
  sigue en el panel que se estaba mirando, encajado a la pantalla; antes volvía a la vista general.
- **El teclado, redibujado** con las medidas y los colores del de Cuenca: caja negra, costados de madera rojiza, tapa de cuero, teclas de
  marfil y las placas EMS y SYNTHI 100 en el frente. Su ventana es algo más alta, porque ahora se ven también la tapa y el frente.
- **El color de los pines vuelve a contar**: cada uno deja pasar lo que dice el menú (el rojo ×37, el morado ×0,1…).
  **Los patches con pines de color suenan distinto que antes.**
- **La latencia elegida en Ajustes se aplica**, que no lo hacía. En el móvil, la de serie pasa a ser la estable: menos cortes, a cambio de algo más de retardo.
- **El secuenciador reproduce afinado lo que graba**, y sus entradas, Test O/P y el desbordamiento hacen lo que dice el Handbook.
  Las secuencias guardadas antes hay que volver a grabarlas.
- **El secuenciador, comprobado cosa por cosa contra el manual de 1982 y el Handbook** (`module_research/sequencer/comprobacion_2026-12.md`):
  - Las palancas de grabar van como en el de verdad: **abajo graba, arriba protege**. C+K2 ya no graba también D, ni E+K3, F.
  - Key 4 sale por la matriz de audio: con un pin a Reset, **la secuencia se repite**.
  - El reloj es una cuadrada y va de 0,1 a 50 Hz, no a 500: **el mismo número del mando va más despacio**. Stop Clock para también
    un reloj de fuera.
  - Los niveles de las pistas devuelven lo grabado a 9, y queda margen para afinar.
  - Al acabarse la memoria deja de grabar, y Reiniciar lo devuelve al 0 de verdad.
- **Los teclados dan de 0 a 5 V, con el 0 en la nota más grave**, como manda el manual de 1982. Antes la mitad grave era voltaje
  negativo y el secuenciador no podía grabarla. **Con los mismos mandos suena dos octavas y media más agudo.**
- **Los teclados, comprobados cosa por cosa contra el manual de 1982 y sus planos** (`module_research/keyboards/comprobacion_2026-12.md`):
  - La pulsación es bipolar: con Key Velocity a 5, de −5 V la tecla más lenta a +5 V la más rápida. Antes iba de 0 a +5.
  - Una tecla ligada que no redispara ya no cambia la pulsación: se queda la de la primera.
  - Soltar y pulsar muy deprisa, o deslizar el dedo, ya no se come ataques.
  - Se acabaron las notas colgadas: al desenchufar un teclado MIDI, borrar o cambiar su asignación, o mandar All Notes Off. Y dos dedos en la
    misma tecla son una sola: suena hasta que se levanta el último.
  - El modo Legato de los dedos liga de verdad: con el selector en Key Release, la envolvente no vuelve a empezar.
  - Y liga cada teclado por su lado: antes, tocar en uno soltaba la tecla del otro, y con el ratón no se podía tocar a dos voces.
  - Un clic en la rendija entre dos teclas blancas ya no se pierde.
  - Con el dedo o el ratón, la fuerza es dónde se toca la tecla: arriba, flojo; en el borde de delante, fuerte. Se nota con Key Velocity
    fuera del centro.
  - Las notas de fuera del teclado (61 teclas, del do 36 al 96) ya no suenan por MIDI ni por OSC: daban voltajes que el de verdad no puede dar.
  - Las notas que llegan por OSC bajan la tecla en la pantalla.
  - El selector Retrigger apunta arriba (Key Release) o abajo (Key Release or New Pitch), como dice la leyenda del panel; ni se veía a cuál. Los
    patches guardados no cambian.
  - Al redisparar, el disparo cae 20 ms y no 2, como en la única máquina de la que consta: el corte entre notas se nota más.
- **Los osciladores, rehechos sobre los planos del manual de 1982** (`module_research/oscillators/comprobacion_2026-12.md`):
  - El mando de frecuencia recorre 16 octavas y no 10,5: los 250 Hz están a 6, y antes los 261 a 5. En LO se llega a un ciclo cada 12 segundos, y hasta 57 Hz.
  - Los cuatro niveles son logarítmicos, como los del de verdad: a la mitad del mando suena mucho más bajo que antes.
  - Pulse Shape: la cuadrada está en 5,5, y cerca de los topes el pulso desaparece. Sine Shape: en los topes no queda casi nada.
  - La tensión de control llega al instante, sin deslizarse; y la modulación del ancho del pulso es rápida y el doble de honda.
  - El sincronismo da la vuelta a la onda en vez de llevarla a cero, y suena distinto.
  - **Los patches guardados antes se convierten al abrirlos**, y conservan altura, niveles y forma. Los que usan sincronismo o modulan el ancho del pulso
    suenan distintos. Un patch guardado con esta versión no se abre bien en una anterior.
- **Las matrices y los techos, según los planos de 1982** (`module_research/matrices/comprobacion_2026-12.md`):
  - Los pines ya no quitan agudos: un pin es una resistencia. Los de resistencia alta (cian y morado) suenan mucho más brillantes que antes, y el blanco y el gris, algo.
  - Varias señales a tope ya no salen rotas de un canal: el recorte está detrás del fader, y se limpia al bajarlo. **Todo suena unos 6,7 dB más bajo.**
  - Cada pin tiene su propio error de resistencia: con pines blancos los acordes de tres osciladores desafinan, y con grises no. La casilla de Ajustes actúa al momento.
  - Se quita de Ajustes la saturación suave, que no hacía nada.
- **Los canales de salida, rehechos sobre los planos de 1982** (`module_research/output_channels/comprobacion_2026-12.md`):
  - El filtro es el de verdad: a la izquierda quita agudos y a la derecha quita graves. Antes, a la derecha los subía, sin quitar nada.
  - Con el fader abajo, una tensión de control abre el canal: una envolvente puede llevar el volumen ella sola.
  - Con un oscilador en la columna de nivel hay modulación de amplitud.
  - El panorama sigue la ley de su placa: en el centro suena algo más fuerte que antes.
  - Los voltímetros marcan como los del aparato: Signal, a fondo con 2,7 V p-p, y sin moverse con la continua; Control, ±2,5 V a fondo.
  - Cambiar en Ajustes la respuesta de los faders se nota al momento.
  - Gasta menos: un solo procesador por canal.
- **Las envolventes, rehechas sobre los planos de 1982** (`module_research/envelope_shapers/comprobacion_2026-12.md`):
  - **Las entradas de tensión de Delay, Attack, Decay, Sustain y Release funcionan**: los pines se ponían y no hacían nada.
  - Las fases son curvas, como las de un condensador, y no rectas; y el sonido sube y baja en decibelios.
  - Los tiempos y el Sustain son los del circuito; el Delay va en línea recta, 1,66 s por división.
  - La envolvente que sale a la matriz llega a ±10,5 V, y antes a ±5.
  - El botón GATE va directo, sin Delay; el piloto se apaga al cerrarse la puerta; y un disparo más corto que el Delay no arranca en Triggered ni en Hold.
  - Se pueden disparar con un sonido sin que cada vuelta de la onda las redispare. Una tensión negativa ya no dispara.
  - En Free Run, Gated F/R y Triggered, el Sustain decide dónde empieza el Release.
  - Los rótulos de los mandos dicen los voltios y los tiempos que de verdad salen.
- **Los filtros, rehechos sobre los planos de 1982** (`module_research/filters/comprobacion_2026-12.md`):
  - El mando de frecuencia corre mucho más: 2,4 octavas por división, y antes 1,4. Trabaja del 2 al 7.
  - Una tensión de control mueve 1 octava por voltio, y antes casi 2: con el teclado, **oscilan afinados**.
  - El paso bajo oscila desde 3 de Response y el paso alto desde 6,4, los dos a 1 kHz con el mando a 5. Antes, los dos desde 5,5 y a 320 Hz.
  - Salen ×4,3, y oscilando a unos 7 V, siete veces más que antes. No dejan pasar la continua, y la señal sale invertida, como en la placa.
  - El paso alto lo es de verdad: antes era una resta. Los que no tienen resonancia gastan un tercio.
- **El banco de octavas, con los centros, la anchura y la ganancia de sus piezas** (`module_research/octave_filter_bank/comprobacion_2026-12.md`): bandas más
  estrechas, y con todo a tope ya no es plano.
- **Los moduladores de anillo, rehechos sobre el plano de 1982** (`module_research/ring_modulators/comprobacion_2026-12.md`):
  - Una tensión fija en una entrada ya no deja pasar la otra: solo cuenta lo que se mueve.
  - Las entradas llegan a ±10 V sin deformarse, y antes a 4. Salen ×4,3, con tope en 10,5 V.
  - Con notas agudas ya no aparecen notas ajenas.
- **La reverberación, rehecha sobre el plano de 1982** (`module_research/spring_reverb/comprobacion_2026-12.md`):
  - Los dos muelles van a la vez, y no uno detrás del otro, y suenan a muelle: lo agudo llega más tarde que lo grave.
  - Mix: hasta el 2, solo la directa; del 8 en adelante, solo los muelles. Una tensión de control la mueve bastante menos que antes.
  - Sale hasta casi seis veces más fuerte, con tope, e invertida, como en la placa.
- **El eco sale con la ganancia de su plano**, hasta ×9,8, y recorta donde sus operacionales.
- **Los ruidos, rehechos sobre el plano de 1982** (`module_research/noise/comprobacion_2026-12.md`): Colour a la derecha quita graves de verdad, y gire donde gire
  sale igual de fuerte. Se quita de Ajustes la casilla «Filter bypass», que ya no servía.
- **La tensión aleatoria, rehecha sobre el plano de 1982** (`module_research/random_voltage/comprobacion_2026-12.md`):
  - Mean llega a 53 cambios por segundo, y antes a 20. Con Variance, los hay mucho más largos y mucho más cortos.
  - Voltage 1 y 2 no saltan: resbalan unas milésimas.
  - El pulso de Key es más corto y más alto, y entre pulsos no descansa en 0, sino un poco del otro lado. Dispara las envolventes como dice el Handbook.
- **El convertidor de altura a tensión, rehecho sobre el plano de 1982** (`module_research/pitch_to_voltage_converter/comprobacion_2026-12.md`):
  - Se queda con la nota de abajo aunque el sonido tenga muchos armónicos, y sigue desde 100 Hz.
  - Range va de nada a una octava por octava, a 10, que es donde viene puesto. Ya no invierte ni dobla: el uno por uno estaba en 7.
  - 0 V son 320 Hz, y antes 440. En un salto resbala unas centésimas.
- **Las entradas, los envíos y los retornos ganan lo que dice su plano**, con tope en ±10,5 V (`module_research/treatment_sends/NOTAS.md`): con el mismo mando, un micrófono o un retorno
  entran 16 dB más fuertes, y un envío sale 3 dB más.
- Se quita de Ajustes la deriva térmica, que no hacía nada: los osciladores de esta máquina van compensados.
- **Los joysticks dan los ±8 V del original.**
- Los módulos sin conectar gastan menos procesador.

### Corregido
- **En prueba: de cerca y con una pieza sonando, la imagen ya no va a saltos**: con la vista ampliada, cada mando que movía una demo o una sesión, y su luz, volvían a pintar el panel entero, y en una tableta iba a tirones todo, también al desplazarse. Mientras suena, esos mandos se ven en una copia aparte. En las pruebas, «Te llamo» pasa en la tableta de 15 imágenes por segundo a 52, y desplazando la vista, de 32 a 60. Mientras suena, los mandos que mueve la pieza no se pueden coger de cerca; en pausa, sí (`ui/perillasDeCerca.js`).
- **Los mandos que se mueven solos empiezan antes y no frenan la imagen**: con una demo, MIDI u otro aparato de la sala moviendo muchos mandos a la vez, en la vista general tardaban un tercio de segundo en empezar a girar y la imagen iba a saltos, porque cada movimiento volvía a hacer la foto de su panel. Ahora el mando que gira se dibuja aparte, encima de la foto, y los faders y las perillas del panel 7 se mueven en su relieve. Trece mandos a la vez empiezan en unas 80 milésimas (de 70 a 100) en vez de en 350, y la tocata, en el ordenador de pruebas, pasa de 40 a 60 imágenes por segundo. Al parar se ve lo mismo que antes. Gasta 8 MB más de memoria gráfica (`ui/mandosQueGiran.js`, `utils/relievePanel7.js`).
- **De cerca y con una pieza sonando, la imagen iba a saltos en una tableta**: cada mando que se movía solo volvía a pintar medio panel, y cada rótulo que cambiaba, paneles enteros. La hoja de estilos ya no mira toda la página, que era parte de ello. Lo otro, repintar solo el mando, se publicó y se retiró el mismo día (2-ene-2027): dejaba paneles negros o a medio pintar un instante.
- **El destello de un pin que se pone o se quita, de cerca, ya no repinta el panel**: iba a saltos. Ahora es una pieza aparte, encima de la vista, que solo cambia de opacidad y de tamaño; se ve como antes, salvo un filo en el canto del pin. Si cambian muchos a la vez (un patch), o fuera de la vista general, sigue como estaba (`ui/destelloPin.js`).
- **Las notas de una demo, a su hora aunque el aparato vaya cargado**: las teclas rápidas de «Te llamo» salían desiguales en una tableta, porque la página las lanzaba entre dibujo y dibujo. Ahora las notas, los mandos y los pines de una sesión se entregan al sonido un segundo antes, con su hora; si se toca encima, manda la mano. Lo que se toca en directo, por MIDI, OSC o la sala va como antes. De paso, un teclado que despertaba a media pieza ya no corta la nota ni la deja colgada (`utils/aSuHora.js`, `sesion/reproductor.js`).
- **Con una ventana o una tarjeta delante, dos dedos ya no agrandan la página**: «¿Restaurar última sesión?», Ajustes, los diálogos, los tutoriales y la tarjeta de cada sonido. El gesto se lo llevaba el navegador, la página se
  quedaba agrandada y el sonido podía cortarse. A cambio, ahí no se puede agrandar la letra con los dedos. Si la página ya lo estaba, se puede volver (`navigation/paginaAgrandada.js`).
- **El rótulo de un mando ya no se queda atrás** si, estando a la vista, lo gira MIDI u otro mensaje: antes seguía diciendo el valor de antes. Y si no cabe ni encima ni debajo del mando, va a un lado.
- **La ventana suelta de las matrices ya no se frena con una fila o una columna encendidas** (paneles 5 y 6): al moverla casi se paraba, porque la forma de las luces obligaba al navegador a dibujar el panel entero de una manera mucho
  más lenta. Ahora se mueve casi como sin luces (`ui/nivelesCabeceras.js`).
- **Los pines ya no cambian de color bajo la luz de su fila o su columna** con los rótulos de la matriz fijos: el negro sigue negro. Y al acercarse, esos rótulos no quedan ni un momento debajo de los pines.
- **Al tocar un mando nada más acercarse a un panel, el resto del panel ya no se pone negro**: pasaba si el toque caía justo antes de acabar de dibujarse, y duraba hasta tocar fuera. El mueble quedaba por encima (`ui/vistaHibrida.js`).
- **Al poner un pin, el módulo suena ya, sin esperar a la pantalla**: el que estaba sin usar no despertaba hasta el fotograma siguiente, y con la pantalla cargada se quedaba mudo decenas de milisegundos (`core/dormancyManager.js`).
- **En Firefox, un mando movido con su módulo sin pines ya no se oye llegar al poner el pin**: entraba de 13 a 25 dB fuera de su sitio. Los osciladores tampoco suben ya desde el silencio al ponerles el primero.
- **Un botón del secuenciador apretado antes de que cargue el sonido ya no se pierde**: con la red lenta, quien pulsaba Run nada más entrar no conseguía nada, y nada se lo decía. Ahora se cumple en cuanto llega el sonido, y por su orden; si entretanto se abre un
  patch o una sala coloca la secuencia, manda eso.
- **Los tutoriales, al acabar**: si se acababa con algo de un paso anterior estropeado, «Reponerlo» lo ponía, pero el aviso se quedaba para siempre; y acabado uno, empezar otro desde el menú o abrir un sonido
  lo dejaba como a medias en vez de hecho.
- **Empezar un tutorial para la sesión que esté sonando**: una abierta de un `.seq` seguía moviendo mandos encima del tutorial.
- **A las agujas de los voltímetros del panel 4 les faltaba el último píxel de abajo** con el mueble a la vista, y aparecía al acercarse: el borde del cristal cae en medio píxel y, medido con el zoom, se redondeaba al de antes
  (`ui/capasVivas.js`).
- **Con las cookies bloqueadas, o sin sitio en el navegador, la aplicación funciona y lo dice**: con ellas bloqueadas no llegaba a abrirse; sin sitio, los interruptores de Ajustes no hacían nada, el autoguardado fallaba callando y un patch que no cabía se
  daba por guardado. Ahora cada ajuste hace efecto hasta que se cierra, y se avisa de que no se ha podido guardar (`utils/almacen.js`).
- **Un ajuste guardado que no se entiende vale lo de serie**: dejaba listas en blanco, interruptores al revés, el sonido apagado o salidas que no se podían grabar.
- **«Volver a los de serie» lo restaura todo**: al recargar volvía a guardarse lo último que había, y el modo de tocar el teclado se quedaba.
- **La sesión que se graba apunta bien el secuenciador al deshacer un sonido de ejemplo y al reiniciar**: al reproducirla se quedaba parado y vacío en lo primero, y seguía corriendo en lo segundo. Y guardar una sesión con otra ya grabada no da por guardada la nueva.
- **Una sesión que se reproduce ya no se para sola al tocar mucho encima**: al llegar a cincuenta gestos se callaba, a mitad. Además, pedir una sesión o una demo mientras se está poniendo la anterior la toca en cuanto acaba (antes no hacía nada), y una grabación olvidada más de un día se para y se puede abrir (antes se guardaba un fichero que luego se rechazaba).
- **Tocando juntos, un sonido que abre otro aparato entra al momento**, y lo mismo lo que deshace o reinicia: en los demás se deslizaba como si lo moviera una mano. Lo que otro mueve a mano sigue llegando suave (`sala/`).
- **Tocando juntos, un aparato que mande datos rotos ya no estropea la sala**: podía dejar a los demás sin poder tocar, o quitarles todos los pines.
- **Silenciar justo después de girar la llave ya vale.** En las tres primeras décimas el altavoz quedaba en silencio y el sonido entraba igual; y al revés, quitarle el silencio dejaba el Synthi callado (`core/engine.js`).
- **Recorrer deprisa la lista de micrófonos deja abierto solo el elegido**: el anterior se quedaba abierto debajo y se sumaba. Y en el escritorio, el micrófono que llega cuando ya están abiertas las entradas multicanal se suelta.
- **Escritorio, 16 salidas**: volver a estéreo mientras se están abriendo las quita de verdad, y si al volver los altavoces elegidos ya no están, suena por los de por defecto y lo dice; antes, silencio (`audioSetup.js`).
- **Quitar el motor en Ajustes mientras la página carga ya no lo deja en marcha**, y si se pone más tarde y sus módulos no se pueden descargar, también se avisa y el patch se rehace cuando llegan.
- **Un mando movido con su módulo sin pines ya no se oye llegar al poner el pin.** Un ruido que se dejaba fuerte, se desenchufaba y se bajaba entraba con un golpe, unos 20 dB por encima durante unas centésimas de
  segundo. Pasaba también con los filtros, el anillo, la reverberación, el eco, el banco de octavas, las entradas, los retornos, el azar, los joysticks, el Invertor, el conversor de altura, los slews y los seguidores.
- **Un pin puesto con la página escondida ya suena.** Con el Synthi en otra pestaña o minimizado, el que llegaba de fuera (otro aparato de la sala, OSC) dejaba dormidos los módulos que unía hasta volver a la ventana:
  se esperaba a un fotograma, y escondida no los hay (`core/dormancyManager.js`).
- **Un ruido muy fuerte por un filtro de paso alto, un anillo o el eco ya no da picos por encima de lo que da el circuito**: en una muestra suelta podían pasar del doble. Ahora ninguno pasa de su tope; lo que no llegaba a él suena igual.
- **El conversor de altura a voltaje no se queda sordo** si por la matriz le llega una muestra rota, ni la aguja de un canal de salida se queda clavada.
- **Abrir un sonido en Safari, el iPhone o el iPad ya no chasca de vez en cuando**: el volumen volvía de golpe porque su orden llegaba tarde. Ahora se pide con un poco de margen, y el sonido vuelve una décima después (`core/engine.js`). Medido en WebKit, no en un aparato de Apple.
- **En Firefox, arrastrar un mando ya no se queda corto.** Si llegaban varios movimientos del ratón en un fotograma solo contaba el último: con dos, el mando avanzaba la mitad.
- **En Firefox, cargar un patch casi nunca da ya un golpe de sonido** (de 16 de cada 60 cargas a 2, con el ordenador muy ocupado): el volumen caía y volvía con la hora atrasada. A cambio, el sonido vuelve una décima y media más tarde.
- **Los conmutadores cambian al momento.** El interruptor de un canal de salida pasaba por el suavizado de los mandos, que es para la mano: ahora corta y vuelve en un bloque (3 ms), sin chasquido. Y HI/LO, si el sonido se colaba
  entre sus órdenes, ya no desliza la nota.
- **Al cargar un patch ya no se oye un glissando.** El suavizado de los mandos, que es para la mano, corría también al cargar, y el sonido volvía con los valores aún de camino: la altura tardaba entre 0,3 y 0,5 s, y el
  filtro de cada salida, más de medio segundo. Ahora, al cargar un patch o un sonido de ejemplo, al reiniciar y al abrir la sesión anterior, todo está en su sitio cuando vuelve el sonido. A mano, por MIDI, por OSC y en la
  sala, igual que antes (`utils/deGolpe.js`).
- **Arrastrar la palanca de un joystick ya no chasquea** en Chrome, Edge, Safari ni en el escritorio: en uno de cada diez gestos, un instante, la tensión volvía a la del gesto anterior.
- **El primer sonido después de girar la llave ya no se atasca como antes**: la primera vez que suena cada módulo, el navegador tarda en calcularlo hasta el doble. Ahora, al encender, copias calladas de los módulos se usan unos dos segundos
  para que ese código esté ya a punto, y se cortan en el acto si alguien toca un mando o una tecla, abre algo o quita la llave. Es margen para el sonido, no un cambio que se oiga (`utils/calentar.js`).
- **Con los 16 canales, Pan y envíos podían quedarse callados** hasta cerrar la aplicación (escritorio, latencia «equilibrada»): las dos tarjetas no llegaban a ponerse de acuerdo. Ahora suenan siempre.
- **Con los 16 canales, las dos tarjetas suenan a la vez con todas las latencias**: con «segura» y «máxima», Out 1-8 iba 21 o 43 ms por delante de Pan y envíos. El búfer va en bloques enteros del sistema: «equilibrada» pasa allí de 10 a 21 ms; la más corta, igual. Y Ajustes, con los 16, enseña solo el búfer, porque lo demás no se puede saber desde dentro.
- **Los 16 canales del escritorio no se abrían con la latencia en «segura» o «máxima»**: el segundo contexto recibía los segundos como texto, y eso es un error.
- **Los nombres de las latencias decían milisegundos que no eran**: «equilibrada» ponía 25 y daba 10. Las tres que dependen del aparato van ahora sin cifra.
- **Mantener el dedo en una tecla ya no abre el menú del teclado**, tampoco en su ventana: la nota sigue el tiempo que sea. El menú sale en la madera y el cuero, con la pulsación larga (ahora también en el iPhone) o el botón derecho,
  y desde ahí se elige el MIDI Learn de cualquiera de los dos teclados.
- **En el móvil, el sonido con el secuenciador iba a saltos**: ahora se prepara con 100 ms de adelanto, en vez de 20. Quedan huecos sueltos, muchos menos; a cambio, el sonido tarda unos 80 ms más en responder al dedo (se elige en Ajustes → Audio).
- **El sonido gasta un poco menos**, un 4 % con el secuenciador en marcha: lo que no lleva ningún pin ya no se calcula. Suena igual.
- **El teclado bajo la mesa, también sin WebGL**: en los equipos sin aceleración gráfica quedaba su hueco vacío. Ahora se ve igual, en su sitio, y las teclas bajan.
- **Las ventanas de los paneles, con el dedo**: al pasar de dos dedos a uno, el que queda la sigue moviendo, sin salto; poner el segundo ya no la devuelve a donde estaba, y levantar los dos juntos ya no la cierra. Y los mandos de las orillas
  se tocan: los tapaban los bordes de estirarla, que ahora van por el marco.
- **Escape cierra el menú de una nota mientras se escribe en ella.** Se quedaba abierto, y encima de lo que se abriera después.
- **De dos dedos a uno**: al ampliar con dos dedos y levantar uno, la vista se sigue desplazando con el que queda.
- **Los carteles, con el dedo**: el de un interruptor, un selector, un botón o un voltímetro se queda unos segundos tras tocarlo, ya con el valor nuevo. Antes se iba al levantar el dedo.
- **Los interruptores de los voltímetros** mueven la palanca a la vez que los demás: antes cargaban su imagen en cada toque.
- **Las flechas de los diales, en su centro**: en los paneles 1, 2, 3, 4 y 7, el ▼ que señala el cero cae en el eje de su mando (126 de 198 estaban corridos, hasta 1,8 px), y las flechas de los lados son simétricas.
- **Los fondos, a la medida de sus controles**: la esfera de los ocho voltímetros ocupa justo la ventana de su aguja (iba 0,35 px a la derecha); la regleta de botones del osciloscopio y las franjas del secuenciador
  del panel 7, centradas y al mismo eje.
- **☰ con el móvil tumbado, en todos los idiomas**: en inglés, francés, alemán, portugués y checo no cabía y había que desplazarlo. Ahora va algo más apretado y se ve entero en los siete.
- **El círculo de los tutoriales** se quedaba apartado del mando si la tarjeta gráfica le quitaba el lienzo a la página (visto en una tablet).
- **El sonido gastaba sin que sonara nada**, y en un móvil llegaba a cortarse al tocar un mando: los módulos dormidos seguían en el recorrido que el navegador hace en cada bloque, y recién encendido no
  dormía casi ninguno hasta el primer pin. Ahora salen de él y vuelven al enchufarlos.
- **En el escritorio, cancelar el diálogo de guardar ya no cuenta como haber guardado**: una sesión cancelada se daba por guardada, y al cerrar se perdía sin preguntar.
- **Los botones de la barra ya no tapan «Cerrar»** en la lista de los tutoriales, en el móvil. Y las ventanas y los menús que salen al tocar no se meten debajo de la cámara, donde la pantalla la lleva dentro.
- **El sector negro de los diales del panel 3** es ahora parte del dial: al señalar un oscilador se aclara con él, y ya no asoma por debajo.
- **El recorrido de la señal, también de lejos**: al señalar un aparato o un pin se encienden en azul lo que le llega y en rojo adonde va, pero con el Synthi entero a la vista no se veía ninguno.
- **El pin verde decía «Atenuado»**, y es el que deja pasar algo más que el blanco. Y en alemán, italiano, portugués y checo, el rojo hablaba de un ámbito en vez del osciloscopio.
- **Poner un pin con dos toques seguidos lo ponía y lo quitaba**, en el móvil: el navegador contaba además un doble clic. Ahora los toques valen uno por uno.
- **El menú de colores de un pin, en el móvil**: salía a la vez que el del panel, y con el móvil tumbado se cortaba por abajo. Ahora sale solo, y ahí en dos columnas.
- **Grabar, en un navegador que no sabe comprimir el sonido**, daba un error. Ahora graba en WAV.
- **Un doble toque en la madera vuelve al Synthi entero**, como en un panel. Antes, de cerca, no hacía nada.
- **La aplicación de escritorio se cerraba sola a veces**, con «la página se ha caído», al abrir un patch o al salir una pregunta: el contador de los mandos de vuelta usaba una medida de CSS que
  Chromium no puede calcular en un panel escondido. Se ve igual, y ya no la usa.
- **En un ordenador sin tarjeta de sonido, con Firefox**, no se cargaba ningún sonido, ni la sesión anterior, ni empezaba ningún tutorial: todo esperaba a un audio que no iba a arrancar. Ahora
  el Synthi va, mudo, y dice que no encuentra por dónde sonar; al conectar unos altavoces o unos auriculares, avisa de que ya hay sonido.
- **En Firefox, el secuenciador se quedaba callado al darle el paso**: el reloj, la memoria y el teclado se unían en círculo, y Firefox calla un círculo si nada lo retrasa. Lo mismo
  pasaba con cualquier realimentación hecha con los pines. Los tutoriales del secuenciador ya se pueden terminar en Firefox.
- **En multicanal, después de medio minuto en silencio** los dos Pan y los envíos perdían el primer medio segundo al volver a sonar.
- **El multicanal, apagado y vuelto a encender sin cerrar**, no quedaba puesto para la próxima vez que se abriera la aplicación.
- **El AppImage no volvía a abrirse** al activar el multicanal: se cerraba y ahí se quedaba.
- **Un interruptor o un pin tocados justo después de un zoom** oyen el toque a la primera. A veces se perdía, y a veces ponía el pin sin enseñar antes qué une.
- **Cargar un patch o reiniciar daba un chasquido** más fuerte que lo que estaba sonando. Ahora el sonido baja unas centésimas mientras se cambia todo.
- **Un botón pulsado con el ratón nada más acabar un zoom ya no pierde el clic**: hacía falta pulsarlo otra vez.
- **Un pin que no se puede conectar ya no se queda dibujado**, y se dice por qué.
- **Una rampa que llega por OSC o MIDI es un solo paso de deshacer**: cada mensaje era uno, y en dos segundos se perdía el historial. Los interruptores movidos por MIDI y el HI/LO también se deshacen.
- **Grabar en WebM no se lleva las pistas de WAV**: se guardan para cuando se vuelva, y avisa de que solo graba dos.
- El menú de colores de los pines cambia de idioma con lo demás, y las matrices dicen en español las doce filas y columnas que salían en inglés.
Una caza de fallos por todo el instrumento, cada uno con su test (`design/caza-bugs-2026-12/`).

**Sonido**
- Un voltaje de control en el nivel de un canal de salida ya no lo deja casi mudo, y sube 10 dB por voltio.
- Los filtros con resonancia alta ya no sacan notas ajenas, y volver el tono de un canal a 0 lo deja plano.
- Realimentar el banco de octavas ya no deja mudo un canal hasta recargar la página.
- Los osciladores aguantan una modulación de frecuencia fuerte, y no hacen un barrido al volver a conectarlos.
- Mover los tiempos de una envolvente en marcha ya no dispara el volumen.
- El conversor de altura a voltaje sigue la nota sin temblar.
- La reverb y el eco no sueltan la cola antigua al volver a conectarlos, y el Mix de la reverb gira sin escalones.
- Los amplificadores de entrada suenan también cuando solo se usan en la matriz de control.
- La aguja de los voltímetros vuelve a cero al desconectar el canal.
- Los pines puestos mientras aún carga el audio ya no se quedan mudos.

**Audio y grabación**
- Si la red falla un momento al abrir, el sonido no se pierde: se reintenta solo, y si no se puede, se avisa.
- El sonido vuelve después de una llamada o de quitar los auriculares (iPhone y iPad).
- Se recuerdan el ruteo de las interfaces de más de dos canales y el modo multicanal.
- La entrada de micrófono suena a su nivel por muchos pines que se pongan, y si se rechaza el permiso se puede conceder después.
- El dispositivo de audio elegido se usa desde el principio; si no está, se avisa y se sigue con el del sistema.
- Las pistas individuales grabadas suenan como los altavoces, no se pierde el final, y cerrar grabando pregunta antes.
  El nombre del fichero lleva la hora local.

**Patches, mandos y OSC**
- Importar un patch funciona siempre, también en el móvil, y avisa si el archivo no vale. Cargar uno antiguo no deja restos del anterior.
- Deshacer ya no corta el sonido, y tras recuperar la última sesión no la borra.
- Recuperar la última sesión deja los osciladores como estaban; les cambiaba los niveles y las formas cada vez.
- Reiniciar y MIDI Learn funcionan en todos los módulos, y reiniciar se puede deshacer. «Borrar todas» las asignaciones MIDI las borra.
- OSC: no se pierden mensajes seguidos, los mandos de la pantalla siguen a lo que llega, los pines se quitan siempre, se entienden los
  bundles de SuperCollider y se aplican el prefijo y el modo elegidos en Ajustes. Con el DSP apagado también se mandan los pines.

**Interfaz**
- Toda la interfaz cambia de idioma al momento, y ya no se ven claves internas en lugar de textos.
- En el móvil se alcanza todo: la barra rápida se dobla en filas con el aparato de pie, y la ventana de Patches cabe entera (en apaisado no
  se podía cargar un patch).
- En la aplicación instalada en Android, «atrás» cierra lo que esté abierto y pide un segundo toque para salir.
- Escape cierra las ventanas de una en una, y los atajos de teclado no actúan por debajo de un diálogo.
- El clic derecho en el marco de un panel flotante abre su menú, y las notas nuevas no nacen fuera del panel.
- «Buscar actualizaciones» espera a que la nueva versión termine de bajar.

**Escritorio**
- Cerrar con la X guarda la sesión; abrirla dos veces trae la ventana que ya estaba; los enlaces van al navegador; si algo falla, lo dice.
- «Importar» las asignaciones MIDI desde el menú no hacía nada, y borrarlas todas no preguntaba.

---

## [0.10.0] - 2026-12-20

La primera visita, repasada de principio a fin: la carga, la sesión que se recupera y
los avisos cuando algo falla (`REVISION-PRIMERA-VISITA-2026-12.md`). Y el menú de la
aplicación de escritorio, al día con la web.

### Cambiado
- **Pantalla de carga nueva**: se quita cuando la escena está entera, no a un tiempo fijo, y detrás ya
  no se ve montarse nada. Solo el icono, el nombre y una barra con lo cargado; sin año ni versión.
- El autoguardado y la pregunta de restaurar la última sesión vienen encendidos de fábrica;
  también se guarda al pasar la página a segundo plano.
- El permiso de MIDI se pide al abrir Ajustes › MIDI o con MIDI Learn, no al entrar.
- Ni se pregunta por los reportes anónimos ni sale su casilla en Ajustes si la versión no tiene
  adónde enviarlos.
- El audio despierta con cualquier toque o tecla, no solo al mover un mando.
- **Escritorio, el menú entero al día con la web**: todo lo de la barra rápida, los atajos y Ajustes está en el menú de la aplicación. Nuevo: un menú Sala (entrar, salir, ser el máster y su candado), otro de Edición (deshacer, rehacer, reiniciar), y el modo de trabajo, la vista de mueble o plana, la inclinación del pupitre, la luz del armario, los candados de la vista general, las cabeceras fijas, el autoguardado, el flujo de señal, el resplandor, la latencia y el modo de OSC. Se ven los atajos de teclado, también los que se cambien. Lo que se mueve en un sitio se ve al momento en el otro, en los siete idiomas.

### Añadido
- Aviso, con «Reintentar», si la página tarda o no consigue cargar; y si el sonido no arranca.
- Descripción e imagen al compartir el enlace.
- Ajustes › Acerca de: botón para escribir un correo, con la versión y el navegador ya puestos.
- La sala avisa, antes de entrar, de qué ven los servidores con los que los aparatos se encuentran.

### Corregido
- En la primera visita la página se recargaba sola y podía anunciar una versión nueva.
- Dos preguntas a la vez se pisaban.
- La pregunta de restaurar la sesión no salía hasta mover un mando.
- La aplicación instalada podía mezclar ficheros de dos versiones al actualizarse.
- **Escritorio, las matrices no se veían en la vista general**: la seguridad de la aplicación bloqueaba su imagen al pintarla en WebGL, y salían sin agujeros, o con un trozo suelto.
- **Escritorio, opciones del menú que no hacían nada o hacían otra cosa**: «Impedir suspensión» no cambiaba nada; «Enviar a SuperCollider» se marcaba sin empezar a enviar; los candados no servían en el modo zoom ni se enteraban de lo que pasaba en la web; reiniciar el sintetizador no preguntaba; «Teclados» salía siempre en inglés; y en algunos textos faltaba el «&».

---

## [0.9.0] - 2026-12-20

El Synthi 100 entero en su mueble, con la sala del GME detrás y el pupitre en
perspectiva; varios aparatos tocando juntos un mismo Synthi; y con sonido los
módulos que faltaban: eco, banco de octavas, slew limiters, envelope followers,
envíos y retornos externos, frecuencímetro y el osciloscopio Gould.

### Cambiado
- **El mueble, los costados rematados como los de verdad**: la esquina de delante va redondeada, la punta cae a plomo y acaba antes que el cuero, y el reposabrazos es redondo por los extremos. Antes la madera parecía cortada a escuadra.
- **Joysticks, a su tamaño**: las cazoletas del panel 7 miden lo que las del Synthi 100 (77 px del panel, medido en las fotos), en vez de 124. Van más sensibles: el mismo movimiento del dedo da más recorrido.
- **Panel 4, las perillas al tamaño de las del panel 2**: son la misma pieza y en la web eran un tercio más pequeñas. Los slew limiters y Option 1 suben 10 px, a donde apunta su serigrafía.
- **El osciloscopio del panel 2 es el Gould OS300, con sus mandos**: en lugar de TIME, AMP, LEVEL y el conmutador X-Y, los 23 del aparato, en su sitio: VOLTS/CM y posición por canal, TIME/CM, VAR, MODE (X-Y, CH1, Dual, CH2, Add), AC·Gnd·DC, disparo (fuente, flanco, nivel, AC, TV), Bright Line, ×10, INTENSITY y FOCUS. Se comporta como dicen su manual de servicio y su esquema, y mide: la retícula está en voltios y segundos de verdad. Las entradas cargan los pines con 1 MΩ, así que dos fuentes en la misma columna se promedian. Las direcciones OSC `/oscilloscope/…` son nuevas, una por mando.
- **El pupitre, a 67° por defecto** (era 40°), con el mueble encajado: es la vista con la que se abre. En un móvil apaisado el mueble se ve un 18 % más grande. Quien haya elegido otra inclinación en Ajustes conserva la suya.
- **Modo zoom, el doble clic y el doble toque, estando ampliado, vuelven siempre a la vista de abrir**, en cualquier panel y se haya ampliado como se haya ampliado. Antes solo volvían en el panel al que se había ido con otro doble clic (en los demás, acercaban ese), y a una escala algo distinta de la de abrir.
- **Un solo modo de renderizado**: fuera de Ajustes la opción «Modo de renderizado» (automático, calidad, rendimiento). Van siempre todos los efectos, y en los equipos sin tarjeta gráfica, o con una muy antigua, los más caros se quitan solos, como hacía el automático. En un móvil el modo rendimiento no se distinguía del otro y llegaba a ir peor.
- **Modo zoom, la vista general en WebGL**: mientras se mueve o se amplía, el mueble y los paneles se pintan como texturas en un solo lienzo, y los paneles de verdad aparecen encima al parar, solo los que se ven de cerca. Ni al moverse ni de lejos se ve el resaltado del flujo de señal. Sin WebGL se sigue como antes, y `?hibrida=0` lo desactiva. Con `?contador=1` sale un contador de fotogramas para medir en un móvil.
- **Modo zoom al tacto, los mandos se encienden antes de moverse**: en la vista general, el primer toque en una perilla, un deslizador o un joystick solo lo enciende, con su brillo y su cartelito. Encendido, arrastrar desde él lo mueve; arrastrar desde cualquier otro sitio, también desde un pin o un botón, mueve la vista. Se apaga al tocar otra cosa, al mover la vista o a los 5 s. El ratón, el lápiz, las ventanas flotantes y el modo Ventanas siguen igual.
- **Input Amplifiers, Level logarítmico**: los ocho mandos llevan la curva del plano (D100-12 W1/1, potenciómetros 10K LOG), como los retornos externos, que usan la misma placa. Con el mando a 10 la señal pasa tal cual, como antes; a 5 son −21 dB, donde antes eran −6. El valor guardado en los patches es ahora la posición del mando, de 0 a 10: los patches anteriores abren con las entradas casi cerradas.
- **Licencia**: el proyecto pasa de MIT a **GPL-3.0-or-later**, la misma familia que el quark original de SuperCollider (GPLv3). Garantiza que cualquier versión modificada que se distribuya siga siendo libre. Lo publicado hasta ahora conserva la licencia MIT con la que salió.

### Añadido
- **El secuenciador, con lo grabado en los patches**: guardar un patch guarda también los 1024 pasos, y al abrir la página con la sesión anterior siguen ahí. Antes la grabación se perdía al recargar. Los patches de antes se abren igual, y no borran lo que haya grabado. Deshacer no toca la grabación; reiniciar el Synthi entero la borra, y reiniciar solo el secuenciador o su panel, no.
- **Tocar juntos**: varios aparatos en la misma Wi-Fi tocan un solo Synthi. En la barra rápida, el botón de las dos personas: se escribe el mismo nombre de sala en todos y, al entrar, reciben el Synthi del primero. Se comparte todo lo que se toca, con su sonido: los mandos de todos los módulos, los pines, las teclas, los Gate, los botones del secuenciador y lo que graba. El secuenciador es uno solo y lo lleva un aparato, el máster: de entrada el primero, y cualquiera puede pasar a serlo desde el diálogo de la sala, donde se ve quién es; en el suyo, el botón de la sala lleva una estrella. El máster puede echar un candado para que nadie lo coja sin querer, y si se va o se cae sigue otro desde el último paso. La tecla que aprieta otro se ve en el teclado con otro tono. El silencio y el panel que se mira son de cada uno. El botón dice cuántos hay, y si no se consigue la conexión directa, se avisa. Deshacer quita solo lo propio. Sin entrar en una sala no se contacta con nadie. Detalles en `SALA-DISTRIBUIDA.md`.
- **El panel 7, con los mandos en relieve**: con el pupitre en perspectiva, las perillas, los joysticks, los deslizadores, las teclas, las palancas y el Clock Rate sobresalen del panel, con las alturas medidas en las fotos y enseñando su valor. Al ampliar, vuelven a su sitio según se aplana. En el modo zoom; el modo Ventanas y sin WebGL siguen igual.
- **Vista general, todo lo que se mueve se ve moverse también de lejos**: el trazo del osciloscopio, las agujas de los voltímetros, las cifras del frecuencímetro y del secuenciador y las luces de las envolventes, al mínimo zoom y con la vista en marcha. Antes se ponían al día cada diez segundos, y el trazo no se movía. Las perillas, los deslizadores y los pines que cambian por un patch, MIDI u OSC se ponen al día solos, también con el pupitre en perspectiva. También sin WebGL.
- **La sala detrás del mueble**: en vez del fondo negro, la pared de paneles claros y la moqueta gris de la sala del GME de Cuenca, sacadas de fotos, con la luz y la sombra del mueble. Se mueve con la perspectiva, como si uno se desplazara delante del instrumento. A los lados, los dos altavoces Genelec 1024B sobre sus cajones negros; alejando del todo se ven enteros. También en el modo Ventanas y sin WebGL.
- **El mueble, hasta el suelo**: bajo el reposabrazos está ahora su pie, como en el Synthi 100 del GME de Cuenca: marco negro, madera corrida con dos tiradores y ruedas. Al abrir, el mueble se ve igual de grande que antes; el pie aparece al bajar o al alejar, que ahora se puede alejar más que la vista de abrir, hasta que cabe entero y centrado. También en el modo Ventanas y sin WebGL.
- **Ajustes, la inclinación del pupitre por defecto, indicada**: al lado del deslizador se lee siempre cuál es (67°), se haya movido o no. Es más o menos como se ve el pupitre desde los 3,55 m a los que está puesta la perspectiva.
- **Modo zoom, el pupitre se ve desde donde se mira**: al mover el mueble a un lado u otro, la perspectiva cambia con él, como si uno se desplazara delante del instrumento: lo que queda en el centro se ve recto y lo demás fuga hacia ahí. Solo mientras el pupitre está en perspectiva; al ampliar sigue quedando plano.
- **Modo zoom, un candado para la vista general** en la barra rápida: con él echado, la vista no se desplaza ni se amplía, los mandos obedecen al primer toque y se pueden mover varios a la vez. No se recuerda al volver a abrir.
- **Frecuencímetro (manual técnico, sección 17; planos D100-18 C1 y D100-23 W1)**: el «FREQUENCY - COUNTER - TIMER» del panel 2 ya mide. Su entrada es la columna 56 de la matriz de audio, como dice la serigrafía. Es un contador de verdad, no un análisis: cuenta los pasos por el umbral del convertidor lineal/TTL del plano (hacen falta más de 1,16 V) durante 0,01, 0,1, 1 o 10 s, y enseña la lectura en las ocho cifras rojas, en kHz. También mide el periodo en µs (PERIOD), cuenta pulsos (UNIT COUNTER) y hace su autoprueba (OSC FREQUENCY). FREQUENCY RATIO y TIME INTERVAL esperan a la segunda entrada, que no está conectada, como el aparato real. Mandos en patches, OSC (`/freqMeter/function`, `/freqMeter/range`) y tooltips con la unidad y la resolución; duerme si no hay pin en su columna.
- **Vista de mueble**: la vista general es ahora el Synthi 100 entero en su mueble. Lleva la tapa, los costados de madera, los separadores, la regleta de conectores (de momento decorado) y el pupitre en perspectiva con los paneles 5, 6 y 7 y el reposabrazos. En el mueble los paneles solo se miran. Tocarlos los despliega delante, a buen tamaño, con su marco y su título (los del pupitre se levantan desde la inclinación), y ahí se trabaja como en cualquier panel flotante. Un doble toque en el fondo del panel, o su ×, lo vuelve a guardar; el toque simple queda para resaltar el flujo de señal. En Ajustes → Interfaz se elige entre el mueble y la vista plana de antes, y la inclinación del pupitre (40° por defecto). El mueble es vectorial y sale de un generador con una tabla de proporciones. Todos los paneles flotantes llevan ahora marco de madera. Medido en Chromium y Firefox, no va peor que la vista plana.
- **Vista de mueble, más fluida**: el pupitre (paneles 5, 6 y 7) se pinta como una sola imagen con la perspectiva ya calculada, con el estado real de cada panel, que se rehace al cambiar. En Firefox sin aceleración, mover o hacer zoom en un panel desplegado va un 50–70 % más fluido.
- **Mueble con madera y cuero de verdad**: la madera del armario y el cuero del pupitre y del reposabrazos salen de fotos del Synthi 100 del GME; los paneles siguen dibujados como los planos.
- **El pupitre, con sus medidas**: las matrices 5 y 6 son más grandes que los paneles de arriba, el cuero entre ellas más estrecho que un panel, y el panel 7 va pegado al 6, sin listón de madera; ya no siguen las columnas del armario (medido en las fotos).
- **Luz y regleta del mueble**: la cara del armario (paneles 1–4, madera y regleta) recibe menos luz que el pupitre, como en las fotos; se regula en Ajustes → Interfaz → «Luz del armario» (70 % por defecto). La regleta de conectores va hundida, con sus propios separadores, en perspectiva con el pupitre, y los separadores de arriba acaban en el riel.
- **Envíos y retornos externos (planos D100-10 y D100-12)**: los cuatro Send Level y los cuatro Return Level del panel 2 ya suenan. Sacados del plano: mando 10K logarítmico y etapas en continua; con el mando al tope, ganancia 1, como el resto de la máquina. En la matriz de audio, donde dice la serigrafía: envíos en las columnas 44-47 y retornos en las filas 83-86. El equipo externo son los canales físicos: en Ajustes de Audio hay cuatro filas más en la salida (Send 1-4, a cualquier canal, también a los 12 de Linux multicanal) y cuatro columnas más en las entradas (Ret1-4). Por defecto no hay nada ruteado: el envío no sale y el retorno está en silencio, sin pedir el micrófono. El envío pasa la continua, como el real («control signals may also be sent»). Con OSC (`/send/{n}/level`, `/return/{n}/level`), patches, tooltips y reposo automático.
- **Slew limiters (plano D100-06) y envelope followers (plano D100-14)**: los cinco mandos de abajo del panel 4 ya suenan. Los tres slew limiters son limitadores de pendiente de verdad, sacados del plano componente a componente: la salida va hacia la entrada en rampa recta (~92 V/s con el mando a 0, una octava en 11 ms), la pendiente baja lineal con el mando y, pasado ~9,5, la salida se congela; un CV en SLEW CONTROL la frena o la acelera. Los dos envelope followers son un rectificador logarítmico con 1N4148 y un paso bajo de dos polos: ~0,9 V por cada 6 dB de la entrada (el Handbook dice «approx. 1 volt/6dB»), con el mando Range bipolar de cero central. En las matrices, donde dice la serigrafía: entradas de los followers en las columnas 48-49 del panel 5; en el panel 6, salidas de los followers en las filas 92-93 y de los slews en las 94-96, entrada de los slews en las columnas 54-56 y SLEW CONTROL en las 57-59. Con OSC (`/slew/{n}/rate`, `/follower/{n}/range`), patches, tooltips y reposo automático.
- **Echo A.D.L. (plano D100-09)**: el eco del panel 1 ya suena. Es una línea de retardo analógica de cubos (BBD SAD 4096) con su reloj controlado por voltaje, de ~28 ms a ~571 ms, sacada del plano componente a componente: filtros de 3 polos a 5,5 kHz con su pico, realimentación que autooscila cerca del tope (como cuenta el Handbook), Mix por un OTA 3080 que suma el eco a la directa sin quitarla, y el carácter del BBD (cuanto más largo el eco, más oscuro, con alias e imágenes del muestreo; mover el Delay cambia la afinación de lo que suena dentro). En las matrices, donde dice la serigrafía: entrada en la columna 2 y salida en la fila 125 del panel 5; CV de Mix y de Delay en las columnas 2 y 3 del panel 6. Con OSC (`/echo/...`), patches, tooltips y reposo automático.
- **Octave Filter Bank (PC-22)**: Banco de 8 filtros paso-banda en paralelo (63, 125, 250, 500, 1k, 2k, 4k, 8k Hz), 12 dB/oct, Q=√2. Potenciómetros 10K logarítmicos por banda. Entrada audio Panel 5 col 23, salida fila 109. Sin CV (control manual exclusivo). Bypass automático por banda cuando el dial está al máximo (respuesta plana +10 dB, ahorro de CPU). Valor inicial 10 (bypass activo = señal plana). Tooltips con frecuencia central y nivel en dB. Dormancy automática. 58 tests.

### Corregido
- **El secuenciador graba voltajes y atiende a la matriz**: en el navegador solo le llegaba la entrada de reloj. Las de tensión y llave (panel 6, columnas 60 a 62) grababan siempre cero, y las de Reset, Forward, Reverse y Stop (panel 5, columnas 52 a 55) no hacían nada.
- **Los canales de salida, al cargar un patch**, se encienden y se apagan de verdad: se movía la palanca, pero el sonido seguía como estuviera.
- **Las llaves del secuenciador (Key 1-4)** volvían a −5 al cargar un patch o deshacer si se habían guardado en 0. Y los mandos de su panel girados antes de arrancar el audio ya cuentan.
- **El banco de octavas del panel 2** se guarda en los patches, se deshace y se reinicia.
- **El joystick por MIDI**: mover un solo eje ya no estropea el otro.
- **Una nota tocada justo después de llegar otra por OSC** ya no se pierde.
- **Deshacer varias veces seguidas**: el segundo deshacer no avanzaba, o iba y venía, y se perdía rehacer. Ahora recorre todos los pasos.
- **El rango HI/LO de un oscilador**, al cargar un patch o deshacer que solo lo cambiaba a él, movía la palanca pero no la frecuencia que sonaba.
- **Quitar un pin nada más ponerlo** podía dejarlo sonando sin pin.
- **El osciloscopio, sin señal, ya no gasta nada al abrir**: hasta que se ponía el primer pin dibujaba sus líneas en reposo en todos los fotogramas.
- **Volver del modo Ventanas al modo zoom**: un panel que hubiera cambiado justo antes de pasar al modo Ventanas podía verse, a la vuelta, como estaba antes del cambio, hasta que se moviera la vista.
- **Modo zoom, arrastres seguidos**: al arrastrar la vista poco después de soltarla, el primer movimiento tardaba, porque la tarjeta gráfica aún estaba repintando los paneles. Al desplazar ya no se tira lo pintado, así que no hay nada que repintar. El contador (`?contador=1`) dice además en qué fotograma cae el peor y cuánto tarda la vista en salir detrás del dedo, y ya no para la página él mismo.
- **Modo zoom, zooms seguidos**: un zoom que empieza poco después de otro responde al momento. Antes podía esperar casi medio segundo, porque la tarjeta gráfica estaba repintando los paneles al tamaño nuevo. Ahora lo nítido llega algo después (un segundo, más o menos), por bandas cortas, y si se toca un mando, en el acto. Los mandos responden también mientras el panel aún no está nítido. El contador (`?contador=1`) dice además cuánto tarda la vista en salir con dos dedos y en cuántas tandas llegó lo nítido.
- **Modo zoom, arrastrar después de tocar un mando**: con un mando encendido, o recién movido, la vista arranca y sigue sin pararse, se arrastre desde donde se arrastre. Había dos estorbos. Uno, la foto del panel que se rehace al cambiar un mando: caía de golpe en mitad del arrastre; ahora pesa mucho menos, se dibuja por franjas y espera a que no haya dedos. El otro, el latido del brillo, que en modo calidad repintaba el panel entero en cada fotograma; ahora late en una capa aparte. Se ve igual.
- **Modo zoom, alejar después de mover un mando**: iba a tirones de hasta medio segundo, porque su panel se quedaba entero en pantalla a la resolución del zoom de antes. Ahora, mientras dura el zoom, de ese panel solo va en vivo el trozo que ha cambiado.
- **Modo zoom, cabeceras fijas de las matrices**: se ven también mientras se arrastra o se amplía, no solo al soltar. Y ya no se queda una columna o una fila de rótulos pegada en mitad de la matriz después de poner un pin con la vista ampliada, ni siquiera al quitar las cabeceras. Arrastrar justo después de encenderlas, o de poner un pin, va igual de fluido.
- **Modo zoom, mover la vista justo después de mover un mando**: la imagen del panel se pone al día nada más soltarlo, rehaciendo solo el trozo que ha cambiado. Antes se rehacía entera, pasado más de un segundo, y si justo entonces se arrastraba, la vista tardaba en arrancar. El contador (`?contador=1`) dice cuánto tarda.
- **Modo zoom, lo nítido tras ampliar, donde toca**: la primera banda empezaba más abajo de lo que se ve, así que el borde de arriba llegaba el último y hasta entonces no respondía a los toques.
- **Modo zoom en modo rendimiento, sin saltos tras mover un mando**: si se arrastraba la vista justo después de girar uno, iba a tirones durante todo el arrastre, porque su panel se repintaba entero en cada fotograma. Ahora se mueve como en modo calidad. El contador (`?contador=1`) dice además qué versión se está probando y cuánto de cada parón no es de ningún script.
- **Modo rendimiento, el mando encendido se distingue**: perillas, deslizadores, joysticks y pines llevan el mismo brillo que en modo calidad, pero quieto. Antes no llevaban ninguno. El contador (`?contador=1`) dice además qué tarea ocupó cada parón.
- **Matrices, más baratas de pintar**: los 1.400 rótulos y números del fondo de cada una van en un solo trazado en vez de letra a letra. Se ven igual, y la tarjeta gráfica tarda menos de la mitad.
- **Modo zoom en modo rendimiento**: arrastrar la vista desde un mando ya no da un tirón al empezar. Al posar el dedo se repintaba la vista entera.
- **Arrastrar desde un pin ya no abre su menú de colores** si la página va a tirones: la pulsación larga espera a saber si el dedo se ha movido. Lo mismo con el menú del panel.
- **Interruptores del secuenciador**: vuelven a cambiar de estado al tocarlos.
- **Pellizco de la vista general**: ya amplía con los dedos juntos. Antes no hacía nada mientras estuvieran a menos de 180 px, y en un móvil apaisado eso era medio pellizco.
- **Entrada multicanal (Linux + PipeWire), la matriz funciona**: en Ajustes de Audio se podía marcar a qué Input Amplifier iba cada puerto, pero el motor no hacía caso y entraban siempre uno a uno. Ahora se aplica al momento y al arrancar, con varios puertos sumados si se quiere. Además, pinchar un Input Amplifier en ese modo ya no le suma el micrófono del sistema.
- **Vista de mueble, sin parpadeo**: al girar una perilla, el pupitre ya no salta entre la imagen y el panel vivo mientras se rehace; se queda la imagen anterior hasta tener la nueva.
- **Vista de mueble, valores reales**: los sliders del panel 7 salen en el mueble en su posición real, no a mitad de recorrido.
- **Resaltado del flujo de señal en táctil y en las ventanas flotantes**: tocar un módulo o una perilla dentro de un panel flotante vuelve a encender lo que tiene conectado, también en el mueble; en modo rendimiento el resaltado lleva un contorno de color bien visible.
- **Vista de mueble, el resaltado late también en el pupitre**: en los paneles 5, 6 y 7 del mueble el halo de lo conectado sale al momento y late como en el panel vivo (lo que envía y recibe alterna cian y magenta), en vez de quedarse fijo. Encenderlo o apagarlo ya no rehace la imagen del pupitre.
- **Interfaz en reposo**: el indicador de grabación, oculto mientras no se graba, ya no obliga a repintar la página. Sus dos animaciones infinitas seguían corriendo con él invisible y la escena entera se volvía a pintar unas 5 veces por segundo sin tocar nada: en Firefox, la interfaz quieta no llegaba a 60 fps, y en todos los navegadores era batería gastada. Ahora solo se anima grabando.
- **Osciloscopio**: el trazo ya no se queda dibujado al reiniciar o aplicar un patch sin conexiones al osciloscopio. Un frame de captura en vuelo llegaba después del aviso «sin señal» y se quedaba porque el worklet ya estaba dormido; ahora el módulo limpia el display al dormirse y descarta los frames que lleguen dormido.
- **Matrices al toque, en tablet y móvil**: tocar un nodo vuelve a responder como antes. Desde que los pines vacíos son una imagen, solo los pines puestos eran botones, y Chrome lleva el toque al botón más cercano bajo el dedo: tocar junto a un pin conectado enseñaba el tooltip de ese vecino, y el segundo toque lo desconectaba. Ahora el pin lo deciden las coordenadas del dedo, con la celda entera, como cuando cada pin era un botón: el primer toque enseña el tooltip y el segundo, en la misma celda, conecta.
- **Perillas, la etiqueta de velocidad («1.1x») ya no se queda fija en pantalla**: al tacto, el último movimiento del dedo y el soltar llegan en el mismo fotograma, y la etiqueta que se pintaba en ese fotograma volvía a encenderse con el arrastre ya terminado. Ahora solo se pinta durante el arrastre, que termina también al perder la captura del puntero o si la perilla sale de la página (al cerrar o guardar su ventana flotante con el dedo puesto).
- **Menús en móvil**: el menú contextual de los paneles y el desplegable de paneles flotantes de la barra ya no se salen de la pantalla. Se limitan a la altura de la ventana y hacen scroll; el contextual, que al no caber abajo se abría hacia arriba hasta quedar con las primeras opciones fuera de la pantalla, ahora se pega al borde con un margen.

---

## [0.8.0] - 2026-03-16

### Añadido
- **Digital Sequencer 1000**: Secuenciador completo con memoria de 1024 eventos × 8 canales, FSM de transporte, clock interno 0.1–500 Hz, grabación selectiva con overdubbing, DAC 8-bit, display LED 7 segmentos, Schmitt trigger para clock externo vía matriz, 27 direcciones OSC, tooltips técnicos. Display decimal/hex configurable en Ajustes
- **Pitch to Voltage Converter (PVC)**: Detección de frecuencia por cruces por cero, conversión logarítmica 1V/Oct, track & hold, knob Range vernier piecewise de 3 segmentos. Entrada audio Panel 5, salida CV Panel 6. OSC `/pvc/range`
- **Envelope Shapers (×3)**: Generador ADSR+Delay CEM 3310 con 5 modos (Gated F/R, Free Run, Gated, Triggered, Hold), FSM de 6 fases, tiempos 1ms–20s, botón GATE + LED, señal VCA + envolvente CV ±5V. Retrigger durante release, tooltips con ΣCV e indicador de inactividad por modo
- **Ring Modulator (×3)**: Multiplicador activo sin transformador (chip 4214AP), soft-clip tanh, breakthrough −64 dB, curva LOG base 100
- **Spring Reverb**: 2 allpass + feedback loop (RT60=2.4s) + damping LPF + soft clip, mix lineal 0-10
- **Filtros LP/HP del Panel 1 (×8)**: Ladder CEM3320 con integrador TPT (Zavalishin), saturación OTA por etapa, 2× oversampling, autooscilación real en LP y HP
- **Voltímetros de Output Channels (×8)**: Aguja SVG analógica con dos modos (Signal AC / Control DC), metering zero-node integrado en worklet sin AnalyserNode, balística rápida, tooltips con Vp-p/dBm/dBFS
- **Módulo de teclado dual**: Pitch 1V/Oct, velocity ±5V proporcional, gate sin memoria. High-note priority, retrigger configurable (ON/KBD). Ventana PiP flotante con SVG, modos Normal/Latch/Legato, glissando, MIDI Learn por dispositivo+canal
- **Random Control Voltage Generator**: Reloj 0.2–20 Hz con jitter, 2 salidas DC ±2.5V (LOG), pulso Key ±5V bipolar
- **Panel 4 completo**: Blueprints de 7 columnas con PVC, Envelope Followers, Keyboards, Sequencer Output Range, Invertor/Buffer, Slew Limiters
- **MIDI Learn universal**: Mapeo CC/Note/PitchBend para cualquier control, persistencia, exportar/importar JSON, pestaña en Ajustes
- **Modo de renderizado (GPU/CPU)**: Detección automática de GPU, 3 modos (Auto/Calidad/Rendimiento), ~60 selectores CSS optimizados para rendimiento
- **Instrumentación de rendimiento UI**: Monitor runtime `?perf=1`, script `npm run perf:ui` con Chromium + CDP
- **Notas post-it en paneles**: Arrastrables, editables, texto enriquecido, copiar/pegar entre paneles, 6 colores, persistencia
- **Panel 4 blueprint v2**: Estructura visual completa con voltímetros, display Sequencer Event Time y 7 columnas de Keyboard/Sequencer Output Range
- **Undo/Redo global**: Snapshots (hasta 50 estados), Ctrl+Z/Ctrl+U
- **Selector rotativo (RotarySwitch)**: Componente UI fiel al hardware para switches de 2 posiciones
- **Easter egg**: Desintegración visual + pieza electroacústica al completar secuencia en joystick

### Cambiado
- **Valores hardcodeados extraídos a config**: 6 módulos (sequencer, keyboard, envelope shaper, random CV, ring modulator, spring reverb) reciben parámetros vía `processorOptions`
- **Sequencer clock vía matriz**: El reloj solo genera pulso; requiere patch fila 88 → col 51 como en el hardware real
- **Filtros LP/HP: integrador TPT**: Reescrito DSP con pre-warping Zavalishin, saturación OTA CEM3320, HP por sustracción binomial
- **Paneles flotantes (PiP) rediseñados**: Sin marco, preview estructural durante interacción, zoom unificado (pinch/resize/Ctrl±), re-rasterización nítida tras zoom, paneo y zoom coalescidos a 1 rAF/frame, contención CSS, presupuesto will-change dinámico en Firefox
- **Canvas principal fijo en overview**: Detach/return por doble clic, atajos 1-7/0/9/8, resize proporcional, PiP siempre parcialmente visible, zoom out sin tope
- **Tooltips unificados**: Todos los controles usan tooltip estilizado `knob-tooltip` con nombre del control como prefijo. API genérica `attachControlTooltip()`
- **Panel 3 y knobs rasterizados**: Fondos WebP, knobs/vernier/toggles/rotary como PNG pre-rasterizado, ~17k nodos DOM eliminados
- **Output Channel sliders**: `shellWidth` independiente, layout vertical corregido
- **knobColors en blueprints**: Colores originales declarados en paneles 2, 3 y 7
- **MODULE-CREATION-GUIDE.md ampliada**: Patrones de Sequencer y Keyboard, ~23 archivos checklist

### Corregido
- **Osciladores: zipper noise en Firefox**: Suavizado one-pole IIR per-sample en todos los AudioParam (cutoff 5Hz, τ≈32ms)
- **Voltímetros: audio se cortaba al mover knobs**: Eliminados AnalyserNode y lecturas síncronas; metering zero-node vía postMessage desde worklet
- **Envelope Shaper**: KEY CV conectado al trigger real, retrigger durante release (CEM 3310), ruteo P5/P6 completo, selector mode en arco 10–2 o'clock, keepalive permanente sin dormancy
- **Secuenciador**: 6 bugs de comunicación worklet/UI, clock rate vernier real, tooltips conectados con valores escalados, reinicio contextual completo, display y callbacks por orden de inicialización, Schmitt trigger con blanking contra ringing
- **Teclados**: Escalado pitch/velocity/gate corregido (÷DIGITAL_TO_VOLTAGE), retrigger según manual, notas SVG despachadas, glissando con interpolación
- **Random CV**: Escalado de salidas V1/V2 y Key corregido (÷DIGITAL_TO_VOLTAGE), pulso key espurio al despertar de dormancy
- **knobTypes Panel 3**: Noise Colour y Random CV Voltage/Key con tipo correcto (normal/bipolar)
- **PiP**: Matrices al tamaño correcto tras fullscreen, toggles SVG estables, pinch-zoom tablet sin saltos, zoom out restaurado, offset libre
- **Vernier**: Eliminado "0" fantasma en vernier-ring.png
- **Rendimiento Firefox**: Eliminado `cancelScheduledValues` innecesario, will-change dinámico en knobs, scheduling condicional en setFrequency

### Mejorado
- **Rendimiento de knobs en Firefox**: Eliminado layout thrashing, badge lazy, tooltip ruta rápida textContent
- **Rendimiento de audio en Firefox**: setTargetAtTime sin cancel previo, scheduling condicional por salto relativo
- **Modo rendimiento CSS ampliado**: Animaciones, box-shadow, transitions, backdrop-filter desactivados; Firefox auto-detectado
- **Tipografía histórica**: Microgramma web real en Panel 3, scripts de knobs con fuentes locales explícitas
- **4393 tests** (config, worklet, módulo, OSC, blueprint, dormancy, tooltip, UI, audio, integración)

### Añadido
- **Knob Vernier multivuelta (Spectrol)**: Dial de frecuencia del oscilador reemplazado por SVG realista del Spectrol Model 15 con 10 vueltas completas (3600°), disco negro giratorio, anillo plateado fijo con reflejos cónicos, hexágono central, ventana con contador digital (0-10) que indica la vuelta actual, y palanca de freno. Clase `VernierKnob` hereda toda la interacción de `Knob` (drag, tooltips, precisión progresiva, serialización).
- **Knobs SVG del Synthi 100 original**: Anillo/escala como SVG inline (cargado con `svgInlineLoader.js`, IDs únicos por instancia). Centro de color como div `.knob-center` separado fuera de `.knob-inner` para que NO gire; color vía CSS `--knob-center-color`. Colores del original: azul, verde, blanco, negro, rojo, amarillo. Rango de giro 300°. Diseño CSS anterior conservado como fallback.
- **Selector de estilo de knobs en Ajustes**: Opción en Interfaz para alternar entre knobs SVG auténticos del Synthi 100 (por defecto) y knobs CSS simplificados. Persistencia en localStorage.
- **PWM CV desde matriz de audio (Panel 5)**: Columnas 59-64 permiten modular el ancho de pulso de los osciladores 1-6 desde cualquier fuente de audio. Routing completo: source → filtro RC → GainNode → pulseWidth AudioParam. Escala PWM derivada del config de pulseWidth (max−min)/2, tooltips con KNOB_POT_MAX_VOLTAGE, i18n (7 idiomas), glow de flujo de señal y sincronización OSC incluidos. 7 tests Playwright de audio + 5 blueprint + 2 tooltip + 1 signal flow.
- **Easter egg**: Desintegración visual del Synthi (knobs, sliders, módulos, paneles flotan, giran, explotan y se recomponen con paleta sombría-colorida) + pieza electroacústica "Studie II" (35s, 6 secciones) al completar secuencia de 8 taps alternados en frames de joystick (L,R,L,R…). Cuenta atrás 3-2-1 en los últimos taps. Backdrop estático + overlay animado (dos capas). Sonido siempre activo (ENFORCE_CLEAN_CHECK=false, infraestructura isDirty preservada). Chiptune 8-bit como pieza alternativa. 98 tests.
- **Undo/Redo global**: Deshacer/rehacer basado en snapshots (hasta 50 estados). Botones en quickbar, Ctrl+Z / Ctrl+U. Se limpia al cargar patch o resetear.
- **Confirmación de reinicio opcional**: Checkbox "No volver a preguntar" en el diálogo de reinicio. Opción en Ajustes > General para reactivar/desactivar la confirmación. Se sincroniza con la casilla del diálogo.
- **Menú contextual jerárquico**: Clic derecho (o long press en móvil) con opciones por elemento: extraer/devolver panel, reiniciar panel, módulo o control concreto. Valores por defecto leídos de configs de módulos (fuente única de verdad).
- **Manejo global de errores**: Captura con `window.onerror`, `unhandledrejection` y `processorerror` en AudioWorklets. Try/catch en worklets críticos con silencio limpio. Toast unificado con niveles de severidad reemplazando 3 sistemas independientes.
- **Telemetría anónima opt-in**: Cola de eventos con flush periódico, cola offline, sendBeacon. Backend Google Apps Script → Sheets + alertas Telegram. Consentimiento en primer inicio, toggle en Ajustes y menú Electron.
- **Opciones de interacción táctil**: Pan con un dedo (ON por defecto) y controles multitáctil (OFF por defecto, evita cambios accidentales durante zoom/pan).
- **Rasterización adaptativa**: Re-rasterización del DOM al hacer zoom para nitidez a resolución real. Desactivada por defecto.
- **Panel 1 blueprint v2**: 16 módulos placeholder (filtros, envelopes, ring modulators, reverb, echo) con 57 knobs y ajuste fino de layout. 68 tests.
- **Panel 2 blueprint v2**: Oscilloscope funcional, Input Amplifier Level funcional (8 canales) y 3 módulos placeholder. Textos ocultos con CSS (ya en imagen de fondo). Knobs y toggle del osciloscopio integrados en sistema de estado: persistencia entre sesiones, guardado/carga en patches y reinicio a valores iniciales (global, panel, módulo y control individual). 36 tests.
- **Panel 7 joysticks y sequencer**: Joysticks Left/Right con 2 knobs y pad circular. Sequencer con 8 switches, 8 botones y knob Clock Rate. Ajuste fino independiente por lado.
- **Entrada multicanal PipeWire 8ch**: 8 canales independientes directo a Input Amplifiers, con activación conjunta y comunicación lock-free via SharedArrayBuffer.
- **Respuesta lineal de faders**: Opción para control de ganancia lineal en Output Channels. CV externo sigue con curva logarítmica 10 dB/V del VCA CEM 3330.
- **Noise Generator mejorado**: Filtro COLOUR auténtico (1er orden, 6 dB/oct, circuito RC del Synthi 100 Cuenca). Filter bypass en posición neutral. Tooltips con tipo de filtro, fc, Vp-p y dB.
- **Electron: confirmación al salir**: Diálogo traducido en Archivo > Salir, Alt+F4 y botón X. 46 tests de contratos Electron-menú.
- **Botones de reset para matrices de entrada**: Estéreo y multicanal con "Restaurar por defecto".
- **Tests de precisión V/oct**: 13 tests de integración para modulación FM 1V/octava.
- **Resaltado de flujo de señal**: Hover/tap sobre módulo o pin muestra orígenes (cyan) y destinos (magenta) con glow animado. Funciona sin tecla modificadora por defecto. Pines muestran flujo independientemente de si están activos. Activar/desactivar en Ajustes > Interfaz (opción de tecla modificadora subordinada e indentada). 86 tests.
- **Notas post-it en paneles**: Notas arrastrables y editables sobre cualquier panel (canvas y PiP) y en el viewport (espacio libre entre paneles). Arrastre desde la zona de texto (además del header); doble clic o menú contextual para editar texto. Notas visibles al sobresalir de cualquier panel (incluido panel 7); panel elevado durante arrastre para no quedar bajo paneles adyacentes. Menú contextual en viewport para crear/pegar notas. Arrastre limitado para que la barra de título nunca salga del panel. Texto enriquecido (negrita/cursiva con Ctrl+B/I). Alineación izquierda/centrado/derecha en menú contextual. Menú contextual propio (cortar/copiar/pegar texto, formato, alineación, editar). Copiar/cortar/pegar notas entre paneles. Botones A+/A- para tamaño de fuente (rango 4–72px) con auto-repeat al mantener pulsado. 6 colores seleccionables. Resize hasta 50×36px. Persistencia en localStorage y patches. Eventos aislados (no traspasan al panel). 100 tests.

### Cambiado
- **Fondo del Synthi aclarado a blanco mate** (`--synthi-bg-color: #e8e4e0`).
- **Reorganización de Ajustes y menú Electron**: Pestañas reducidas de 7 a 6 ("Visualización" → "Interfaz", "Grabación" fusionada en "Audio"). Nuevo menú "Preferencias" en Electron. "Restaurar ajustes" sustituye a "Reiniciar sintetizador" en Avanzado.
- **Panel 3: fondo SVG con textos Microgramma y dibujos de osciladores** en sustitución del JPG provisional.
- **Color de fondo unificado en todos los paneles**: Variable CSS `--synthi-bg-color: #b9afa6` (tomado de foto del Synthi real). Se aplica a paneles 1-7; las imágenes de fondo se superponen y las transparencias muestran este color.
- **"Input Amplifiers" → "Input Amplifier Level"**: Nombre corregido en toda la app según Synthi 100.
- **Output Channel: filtro RC auténtico (1er orden, 6 dB/oct)**: Escala -5 a +5. Circuito RC pasivo del Synthi 100 Cuenca: pot 10K LIN + 2× 0.047µF, transición continua LP↔plano↔HP.
- **Panel 7 Blueprint refactorizado**: Separación blueprint/config completa. Layout dos filas, offsets por módulo, ajuste fino real en knobs y switches verticales.
- **Paneles 1 y 2: ajuste fino de layout**: Soporte real de offsets, knobGap, knobSize, knobInnerPct y offsets por módulo en blueprints. Panel 2 refactorizado: todos los módulos con tamaño fijo en px (`size: { width, height }`), eliminados `flex`, `auto` y tamaños relativos para control preciso del layout.
- **Salida multicanal expandida a 12 canales**: Pan 1-4 L/R, Pan 5-8 L/R (buses estéreo) y Out 1-8. Ruteo unificado con envío a múltiples canales simultáneos. Modo de salida separado del dispositivo con radio buttons.
- **Electron: atajos de recarga bloqueados**: F5, Ctrl+R, Ctrl+Shift+R deshabilitados para evitar reinicios accidentales.
- **Electron: Buscar actualizaciones abre GitHub Releases** en navegador externo.
- **UI: selector de resolución oculto**. La app siempre inicia en 1x.

### Cambiado (herramientas)
- **Script de optimización SVG generalizado**: `optimize-panel-svg.mjs` → `optimize-svg.mjs`. Preserva IDs referenciados (`url(#)`, `href`, `xlink:href`). Eliminación de imágenes opcional (`--keep-images`). Salida por defecto = mismo archivo (in-place). Corregidas regex para elementos sodipodi self-closing y atributos con dígitos (`sodipodi:r1`, `arg2`, etc.). Remapeo automático de fuentes Inkscape→web (`Microgramma D Extended` → `Microgramma Extended`); los SVGs de `design/` mantienen el nombre de sistema para Inkscape.
- **SVGs optimizados**: knob.svg −53%, knob-0-center.svg −53%, panel_3.svg −55%. Centro de color (`<circle id="knob-center-color">`) y gradiente de brillo integrados en los SVG de diseño y optimizados. Tamaño de fuente de knobs ampliado a ~22px.
- **Colores de centro de knobs centralizados**: `configs/knobColors.js` como fuente única de verdad. Color aplicado vía CSS `--knob-center-color` en div `.knob-center` no-rotatorio. Eliminados archivos `centro-knob-*.svg` individuales por color.

### Corregido
- **Knobs bipolares (knob-0-center) mostraban valor incorrecto**: El SVG bipolar tiene rotación interna de 150° que no se compensaba en CSS. Añadido `angleOffset` en Knob (−150° para bipolares) para que la escala −5/+5 muestre el valor correcto.
- **Fuente Microgramma en móvil**: El SVG de panel 3 usaba `font-family:'Microgramma D Extended'` (nombre PostScript local) y se cargaba como `background-image` (aislado del DOM). En móvil la fuente no existe y no heredaba los `@font-face` WOFF2. Corregido: renombrado a `'Microgramma Extended'` (204 ocurrencias) e inyección inline del SVG en el DOM. Ajustado también `font-weight: 600` → `700` en 8 selectores CSS con `--font-synthi`.
- **Knobs SVG: centrado preciso del anillo**: La rotación del grupo SVG se delega a CSS (`transform-origin: 50% 50%`) eliminando el pivot descentrado de Inkscape. SVG sin transform en el grupo principal; ángulos CSS 150°–450°.
- **Viewport no restauraba posición/zoom entre sesiones**: El handler de estabilización de `visualViewport` reseteaba incondicionalmente a vista general durante los primeros 4s de carga, machacando el estado restaurado de localStorage. Ahora respeta `userHasAdjustedView`. Guardado periódico con debounce (2s) además de `beforeunload`/`visibilitychange`.
- **Glow condicional en todos los controles**: Flash de glow solo cuando el valor cambia realmente (knobs, pads, pines, toggles, sliders, switches). Evita flash masivo innecesario al resetear con valores ya en su estado por defecto. Mejora rendimiento con matrices grandes.
- **Joystick pads no se reiniciaban desde quickbar**: El handle visual del pad no se actualizaba al reiniciar el sintetizador desde el botón de quickbar o atajo de teclado, aunque el estado de audio sí se reseteaba.
- **DSP on/off: patch sin sonido tras off→load→on**: Al encender DSP siempre se re-aplica el patch actual.
- **Joystick pad**: Arrastre llegaba solo a ~0.8. Inoperable en PiP tablet. Halo activo añadido.
- **Output Channel DC blocker**: Reposicionado a salida de altavoces (fc=1Hz). Re-entry DC-transparente para CV.
- **PiP: múltiples correcciones**: Resize, filtrado de eventos, paneo táctil unificado, viewport restaurado al cargar patch, controles bloqueaban gestos táctiles, centrado al abrir, paneles recortados.
- **Doble click/tap en controles no activa zoom de panel**: Lista de selectores interactivos corregida. Validación de proximidad: dos clics en zonas distintas del panel ya no se interpretan como doble clic (distancia máxima 50px).
- **Tooltips**: Superpuestos en táctil (exclusión mutua). Calibración V/oct en knobs de nivel. Frecuencia muestra voltaje 0-10V del potenciómetro. Shape muestra voltaje (0-10V) y duty cycle con indicador `+ CV` cuando hay modulación conectada. Sin activación accidental durante pan/zoom. Tooltip de pines no desaparece mientras el ratón sigue encima (auto-hide solo en táctil).
- **Menú contextual**: Knobs bloqueaban click derecho. Detección de controles individuales. Output channel individual. Interpolación de nombres. Cierre en móvil/Escape. Safari iOS.
- **Reinicio global: valores por defecto leídos de configs** (eliminados valores hardcoded incorrectos).
- **OSC**: Frecuencia mapeaba 0-100 en lugar de 0-10. Mensajes propios filtrados por IP local.
- **Electron: menú sin comunicación con la app**: Bridge añadido al inicio. Sincronización bidireccional (7 problemas). Cadenas traducidas.
- **Patch load: módulos dormant no restauraban nivel**: Forzada actualización síncrona de dormancy.
- **Stereo buses multicanal**: Reconexión tras forcePhysicalChannels. Routing persistente. Aislamiento estéreo/multicanal.
- **Re-entry de Output Channels**: DC blocker 1er orden (fc=0.01Hz) elimina drift sub-Hz. Ganancia unitaria corregida.
- **Notas en viewport sin menú contextual**: El bloqueador global capturaba el evento antes de llegar al handler de la nota.
- **Notas recortadas al sobresalir del panel**: `overflow: hidden` en paneles y PiP impedía ver la parte que sobresalía; cambiado a `overflow: visible`.
- **Copiar/pegar notas no preservaba tamaño**: Se leía `style.minHeight` (vacío) en vez de dimensiones computed, y notas de viewport (px) se interpretaban como porcentaje al pegar en panel. Corregido con detección de contexto (viewport/panel) y conversión de unidades.
- **Grabación: canales POST-switch** respetan estado on/off.
- **Output Channels: switches apagados por defecto**.
- **Dormancy: Output Channel despierta con Voltage Input** (Panel 6).
- **Canvas: límite de paneo** máximo 25% viewport vacío. Bloqueo táctil consistente.
- **Créditos actualizados** en Ajustes.
- **Compatibilidad localStorage Node.js 25+**: Mock global reutilizable para tests.

### Eliminado
- **Menú Electron: "Bloquear paneo" y "Bloquear zoom"**: Sin efecto en desktop.

## [0.5.0] - 2026-02-03

### Añadido
- **Precisión progresiva en knobs**: Control de velocidad mediante desplazamiento horizontal (izquierda = 0.1x preciso, derecha = 10x rápido). Factor continuo calculado con `Math.pow(10, normalizedDx)` desde -1 a +1. Funciona en táctil y desktop, compatible con modificadores Shift/Ctrl.
- **Audio multicanal lock-free**: 8 canales independientes via PipeWire nativo en Electron/Linux. Comunicación SharedArrayBuffer entre AudioWorklet y C++ elimina clicks durante interacción con UI.
- **Soporte multiidioma expandido**: Cinco nuevos idiomas además de español e inglés (Français, Deutsch, Italiano, Português, Čeština). Sistema i18n completo con fallback a inglés para traducciones incompletas.
- **Rampas suaves para controles manuales**: Knobs y sliders usan `setTargetAtTime` para evitar "zipper noise". Configurable por módulo en `oscillator.config.js` y `outputChannel.config.js`. CV de matriz y OSC siguen siendo instantáneos para modulación precisa.
- **VCA CEM 3330 en Output Channels**: Emulación del VCA de la versión Cuenca/Datanomics 1982. Curva logarítmica 10 dB/V, corte mecánico en posición 0 (ignora CV externo), saturación suave para CV > 0V. Filtro anti-click τ=5ms limita modulación a <32 Hz (comportamiento fidedigno al hardware, sin selector "Fast Response"). CV de matriz (columnas 42-49) se procesa correctamente a través del modelo VCA.

### Arreglado
- **Modal de ajustes en móvil**: Dropdown desplegable para selección de pestañas, scroll vertical funcional y altura adaptada a viewport dinámico (85dvh).
- **Output Channel: sincronización de power switch al inicio**: El estado del switch on/off de cada canal se sincroniza correctamente con el engine al arrancar. Antes, canales con switch desactivado se comportaban como activos hasta interactuar con ellos.
- **Matriz de audio: clamp de filtro RC**: Se limitan las frecuencias de corte de pines a 24 kHz para evitar warnings de Web Audio al crear filtros de pin con $f_c$ muy alto.
- **ConfirmDialog accesible**: Se elimina `aria-hidden` antes de hacer focus en el botón de confirmar, evitando el warning de accesibilidad.

## [0.4.0] - 2026-01-30

### Añadido
- **Soporte OSC (Open Sound Control)**: Servidor integrado en Electron para comunicación con SuperCollider, Max/MSP, etc. Ventana de log en tiempo real, configuración en Ajustes.
- **Sincronización OSC de osciladores**: Los 12 osciladores envían/reciben mensajes OSC (frequency, levels, shapes, switch HI/LO). Control remoto peer-to-peer.
- **Aplicación de escritorio Electron**: Empaquetado para Linux (AppImage) y Windows (NSIS + portable). Menú nativo, iconos, persistencia y nombre "SynthiGME" en mezcladores.
- **Emulación de voltajes Synthi 100**: 8 tipos de pines con resistencias y ganancias según Datanomics 1982. Menú contextual para tipo de pin y tooltips técnicos.
- **Emulación DSP analógica**: Thermal Slew, saturación ±12V, filtrado RC por pin, soft clipping CV y modelo CEM 3340 (1V/Oct).
- **Paneles flotantes (PiP)**: Extraer paneles a ventanas independientes con persistencia de estado.
- **Tests de audio (Playwright)**: Suite DSP en Chromium headless. Comando `test:all` con resumen estructurado.
- **Hard sync en matriz**: Columnas 24-35 exponen sincronización de los 12 osciladores.
- **Sistema de dormancy**: Suspensión automática DSP en módulos inactivos (~95% ahorro CPU).
- **Tooltips informativos**: Knobs (Hz, V, %, CV) y pines de matriz (ruta, resistencia, ganancia).

### Cambiado
- **Patches v2**: Formato simplificado con valores UI (0-1). Más compacto y resiliente.
- **Osciladores multi-waveform**: Único worklet genera 4 formas de onda (~70% menos nodos). Fase unificada.
- **Seno híbrido**: Precisión digital + modelado analógico, sin "kinks".
- **Voltajes calibrados**: Según Manual Datanomics 1982 (Sine 8V, Saw 6.2V, Tri/Pulse 8.1V).
- **Modal de ajustes rediseñado**: Layout de dos columnas con sidebar, iconos SVG y responsive.

### Arreglado
- **AudioWorklet→AudioParam**: Condicionales bloqueaban señal. Operaciones aritméticas puras.
- **Calibración 1V/Oct**: Factor corregido (1200→4800). +1V = ×2 frecuencia.
- **Cachés Electron**: Limpieza automática de code/HTTP cache. Service Worker deshabilitado.
- **Carga worklets móvil**: Race condition corregida con reintentos.

## [0.3.0] - 2026-01-11

### Añadido
- **Stereo buses (Pan 1-4 y Pan 5-8)**: Dos buses estéreo con control de panning que mezclan los 8 canales de salida en dos grupos de 4.
- **Filtro bipolar LP/HP** en cada canal de salida: Control único que actúa como low-pass (izquierda), bypass (centro) o high-pass (derecha).
- **Botón On/Off** en cada canal de salida para silenciar individualmente.
- **8 Input Amplifiers como fuentes CV** en matriz de control (filas 67-74).
- **8 Output Buses como fuentes** en matriz de audio (filas 75-82) y control.
- **Osciloscopio en matriz de control** (columnas 64-65) para visualizar señales de modulación.
- **Pistas de grabación aumentadas a 12**: Configuración de grabación WAV ahora permite hasta 12 pistas.
- **Tooltips en pines de matriz**: Desktop (hover) y móvil (toque) muestran "Origen → Destino". Labels localizables vía i18n.
- **Visualización de pines inactivos**: Pines sin source o destination aparecen atenuados (20% opacidad). Configurable en Ajustes → Visualización.
- **Infraestructura de tests mejorada**: Mocks de AudioContext para tests unitarios. Suite expandida a 355+ casos.

### Cambiado
- **Idioma de fallback i18n**: Cambiado de español a inglés para traducciones faltantes.
- **Mute separado de CV**: Nodo de mute independiente del nodo de CV para evitar bypass involuntario.

### Corregido
- **Pan modificaba volumen**: Corregido bug donde ajustar el pan alteraba el nivel de salida.
- **Atajos de teclado con controles enfocados**: Ahora funcionan correctamente cuando un control tiene foco.

## [0.2.0] - 2026-01-09

### Añadido
- **Matriz de control (Panel 6) operativa**: Modulación de frecuencia de osciladores desde la matriz.
- **Sistema exponencial V/Oct** para modulación de frecuencia: 1V por octava, rangos ±5 octavas.
- **Mantener pantalla encendida** (Screen Wake Lock API) con toggle en Ajustes → General, activado por defecto.
- **Diálogo de entrada de texto** (`InputDialog`) reemplazando `prompt()` nativo con soporte i18n.

### Cambiado
- SVGs de paneles 5 y 6 re-optimizados: Reducción ~74% (221KB → 58KB, 233KB → 61KB).
- Traducciones en caliente: Cambiar idioma actualiza inmediatamente sin recargar.

### Corregido
- Escala de renderizado (1×-4×) ahora se aplica correctamente al iniciar.
- Flujo de actualización mejorado: Instalación bajo demanda de nuevas versiones.

## [0.1.0] - 2026-01-08

### Añadido
- **Sistema de grabación de audio**: Exportación WAV multitrack (1-8 pistas) con matriz de ruteo configurable.
- **Sistema completo de atajos de teclado**: `M` (mute), `R` (grabar), `P` (patches), `S` (ajustes), `F` (fullscreen), `Shift+I` (reset), `0-7` (navegación). Personalizable con persistencia.
- **Diálogo de confirmación reutilizable** (`ConfirmDialog`) con opción "no volver a preguntar".
- **Sistema completo de patches**: Guardar, cargar, renombrar, eliminar, exportar/importar `.sgme.json`.
- **Autoguardado configurable** (desactivado, 30s, 1m, 5m, 10m) con restauración opcional al inicio.
- **8 Input Amplifiers**: Canales de entrada con control de ganancia individual.
- **PWA instalable** con soporte offline, manifest, service worker versionado y aviso de actualización.
- Panel con 8 salidas (output channels) con volumen y enlace a ambos canales stereo.
- Matriz grande de pines 63×67, optimizada para zoom y paneo.
- Sistema de AudioWorklets para síntesis con fase coherente y anti-aliasing PolyBLEP.

### Cambiado
- Gestos táctiles mejorados: Pan con dos dedos simultáneo a zoom.
- Vista inicial ajustada para mostrar todo el sintetizador.

## [0.0.1] - 2025-12-01
### Añadido
- Prueba de concepto mínima (interfaz + sonido).
- Primera publicación experimental con interfaz Web Audio funcional y build automatizada hacia `docs/` (modo PWA).
