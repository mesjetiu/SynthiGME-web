# El menú rápido (23-dic-2026)

Lo pidió Carlos: «ya no es un menú rápido en realidad, es algo larguísimo que no se entiende». Eran catorce botones
redondos **solo con icono**, en una fila que en el móvil apaisado cruzaba la pantalla y de pie hacía tres filas. Cómo era,
en `antes/`; cómo es, en `despues/`.

## Cómo es

- **Siempre a la vista, solo lo que se usa tocando:** silencio y ☰. Deshacer y rehacer salen junto a ellos en cuanto hay
  algo que deshacer; antes, no están.
- **☰ abre un panel con nombres**, en grupos de tres como mucho.
- **Al elegir algo, el panel se quita.** Se queda abierto en lo que se enciende y se apaga (fijar la vista, OSC) y en los
  paneles flotantes, que tienen su propia página dentro.
- **Tocar fuera lo cierra, y ese toque no llega al Synthi:** no mueve un mando ni pone un pin. También lo cierran Escape y,
  en el móvil, «atrás».
- **Primera visita:** una nota que cuelga de ☰ ofrece hacer sonar el Synthi en tres minutos (`tutoriales/invitacion.js`).

## Dónde está cada cosa

| Botón | Grupo | Atajo | Además |
|---|---|---|---|
| Silencio | a la vista | M | |
| Deshacer, rehacer | a la vista, si hay qué | Ctrl+Z, Ctrl+U | |
| Aprender | el primero, en naranja | | la invitación, `?tutorial` |
| Ajustes | arriba | S | |
| Encender o apagar, sala a oscuras, luz de los paneles | arriba, bajo Aprender | E, O, L | la llave y la palanca del panel D |
| Patches, grabar, empezar de cero | Tu sonido | P, R, Shift+I | |
| Teclados, paneles flotantes, pantalla completa | En pantalla | 8; 1 a 7, 9 y 0; F | menú contextual de cada panel |
| Sin desplazar, sin zoom | Fijar la vista (o la ventana, si hay una con el foco) | | |
| Sala, OSC (solo escritorio) | Conectar | | |

Todo está también en el menú de escritorio (`tests/electron/menuFrenteALaWeb.test.js`).

## Por qué así

- **Nombres, no más iconos.** En el móvil no hay ratón que los explique, y la mano, la lupa o las dos personas no se adivinan.
- **Un panel, no una lista larga:** en 764 × 324 caben cuatro columnas sin desplazar nada (tres, antes de la llave y las luces); una lista de doce no.
- **Aprender, el primero y en el color de los tutoriales.** Es lo que necesita quien no conoce el instrumento.
- **«Empezar de cero», no «Reiniciar synth»:** dice lo que pasa. Sigue preguntando antes.
- **Los atajos se ven solo con ratón**, y son los que haya puestos en Ajustes, no los de fábrica.
- **La invitación sale hasta que se responde**, no solo la primera vez: quien se va sin verla la necesita igual. Espera a la
  pregunta de recuperar la sesión, no sale con `?tutorial` y no sale a quien ya ha empezado un tutorial.

## Cómo se comprueba

    node design/menu-rapido/ver.mjs <carpeta> [movil|pie|pc] [idioma] [../../docs]
    node design/menu-rapido/invitacion.mjs [../../docs]

Mira que todo quepa sin desplazar, que los botones se acierten con el dedo, que el toque de fuera no toque nada y que la
invitación no vuelva. Pasado en el móvil apaisado en los siete idiomas, de pie en español, alemán y francés, y en ordenador
en español y checo, en Chromium. **Falta verlo en un móvil de verdad.** La aplicación de escritorio no se ha abierto: solo sus tests.

## Deshacerlo

Va en commits aparte: uno el menú y otro la invitación. `git revert` de cualquiera de los dos, y volver a compilar.
