# Tareas sueltas y fallos abiertos

Solo lo que sigue abierto, comprobado en el código el 24 de diciembre de 2026. Lo hecho está en `CHANGELOG.md` y en git.

- Qué le falta al **instrumento**: `QUE-FALTA.md`.
- Lo que se está haciendo, y lo que espera a que Carlos lo decida o lo pruebe: `CADENA-2.md`.
- Los ficheros que conviene partir: `REFACTORING.md`.

## Por ver en un aparato de verdad

Están hechos, pero solo se han probado desde un ordenador, y sin las manos.

- [ ] **En el móvil**: dar permiso al micrófono después de haberlo negado, importar un patch, y el gesto «atrás» (cierra lo abierto y
  avisa; el segundo sale). Los menús de los pines, enteros en la pantalla.
- [ ] **El `.deb`**, en un Ubuntu 23.10 o posterior: que se instale, abra con doble clic y no se queje del sandbox.
- [ ] **OSC entre dos ordenadores**, y perfeccionarlo con lo que salga.

## El escritorio en Windows

- [ ] **El instalador no pasa con el «Control inteligente de aplicaciones»** (Windows 11, instalaciones limpias): «Una directiva de Control de
  aplicaciones bloqueó este archivo», sin botón para seguir. El portátil abrió una vez en esa máquina y otra vez no: el sistema decide fichero a
  fichero. Lo arregla firmar los ejecutables: `design/electron/FIRMA-WINDOWS.md`.
- [ ] **El cortafuegos pregunta al encender OSC** la primera vez. Sin permiso no hay OSC con otros aparatos; la sala funciona igual, que no usa
  ese puerto.

## En Android, ruido al abrir y al cambiar de aplicación (20-dic-2026)

- [ ] Se oye ruido varios segundos. Coincide con que **el reloj del audio corre de 4 a
  5 veces más deprisa**, tras una ráfaga de cortes (underruns): de 7 a 19 s en el APK
  (cuatro medidas) y 30 s en Chrome (una), con la latencia de serie; luego se
  queda en 1. En 3 minutos cambiando de aplicación, el audio avanzó entre un 10 y un 37 % de más. Todo lo que cuenta tiempo de audio corre con él, también el secuenciador.
  - No es de Capacitor: pasa igual en Chrome, en el mismo móvil.
  - Elegir más latencia no lo arregla: con 0,1 s y con 0,2 s vuelve a salir. El
    navegador dice 5,3 ms de `baseLatency` con todas: parece que no hace caso.
  - Sin averiguar la causa. Para empezar: `capacitor/pruebas/movil.mjs reloj`, y si
    pasa en una página con un solo oscilador, sin el Synthi.

## El instrumento

- **Las columnas del osciloscopio en el panel de audio, sin comprobar cuál manda** (25-dic-2026). La hoja de montaje del *Handbook* pone el frecuencímetro en la 55, el osciloscopio en la 56 (Y1), la 57 (Y2)
  y la 58 (X), y otro Y1 en la 59 del panel de control. En `panel5.audio.blueprint.js` van en la 56, la 57 (Y) y la 58 (X), y un comentario del mismo fichero dice 58 y 59. El panel de Cuenca puede
  ser distinto del que cuenta el libro: mirar las fotos antes de tocar nada, y entonces corregir lo que falle, aunque solo sea el comentario.

- [ ] **El secuenciador que sigue a otro en la sala, tres fallos** (reproducidos el 1-ene-2027; en el motor en C++ ya no están): si llegan 21
  avisos de un paso a la vez, los da tan seguidos que de la fila 88 salen 2 pulsos; si el otro para con pasos por dar, los da de golpe (8 pasos,
  3 pulsos); y un «Master Reset» que espera turno saca lo grabado en el paso 0 en vez de callar.

- [ ] **El osciloscopio, seis fallos** (reproducidos el 1-ene-2027 con `WEB=1 node --test tests/motor/scopeCapture.test.js`; en el motor en C++ ya no están):
  - en los barridos lentos, un agudo sale bajo: 12.000 Hz, a 1,41 cm en vez de 2;
  - en los mismos, cada pico va a una x fija y no a la suya: hasta 0,024 cm;
  - con el disparo de TV la imagen baila, 0,7 cm en TV LINE y de 0,5 a 0,9 en TV FIELD, porque no mira entre muestra y muestra;
  - en X-Y el haz no tiene tope a lo ancho;
  - al encenderlo o despertarlo sale un trozo de la señal de antes, y con AC la altura entra torcida;
  - con continua en la entrada, al crearse se dispara con un flanco que no ha habido.
- [ ] **El frecuencímetro se queda corto en los agudos** (reproducido el 1-ene-2027 con `WEB=1 node --test tests/motor/frequencyMeter.test.js`; en el motor en C++ ya no está): solo mira las muestras, y el pico que cae entre dos se lo salta. Con un 30 % más del nivel que hace falta, 14.001 Hz se leen como 12.819 a 48.000, y 12.345 como 11.640 a 44.100; con un 5 % más, 8.000 se leen como 6.300 a 44.100. Además, su C1 corta menos de lo que dice el plano, y con ruido cuenta de más.

## La vista

El modo de serie dibuja la vista en un lienzo WebGL y va fluido. Esto es del modo de ventanas y de los equipos sin WebGL:

- [ ] **En WebKit sin WebGL, de pie (390×780), la vista volvía 1,5 px más abajo** tras acercar algo. El 30-dic-2026 no sale (`design/zoom-general/vuelta_general.mjs`): dos idas al panel 3 y dos al teclado, y a los 7,5 s vuelve al mismo sitio exacto, igual que en
  Chromium. Pero a los 1,5 s, WebKit seguía de camino en las dos del panel 3: lo del 26-dic pudo medirse antes de llegar, sin comprobar con el guion de entonces. Falta un iPhone de verdad.
- [ ] **¿Hace falta el *sharp mode*?** Existe porque Chrome estira lo ya dibujado y sale borroso; puede que lo cause el `will-change` permanente de
  `#viewportInner`. Medir con `npm run perf:ui` quitándolo al parar.
- [ ] **El zoom de las ventanas** es lo más lento que se ha medido (13,6 FPS en marzo). Mirar con `?perf=1` si se escribe algo más que `transform`.
- [ ] **Capas en las ventanas**: que una se pueda dejar siempre encima.
- [ ] **Las teclas `1`-`7` abren ventanas también en el modo zoom**, donde lo natural sería acercarse al panel.
- **La luz con la sala apagada.** Los paneles de abajo y los jacks del medio se quedan a oscuras: ha de poder iluminarse todo, con pocas opciones y que no estorben (quizá en el menú contextual de cada panel). Detrás de lo que ya está en marcha.
- **Los pines apenas se ven.** Sobre todo los grises del panel 6: más contraste, y los blancos, blancos de verdad. Opcional: en la vista de pupitre, en relieve, como el panel 7. Detrás de lo que ya está en marcha.

## Pruebas

- [ ] **`probar_vivo.mjs` sigue en «MAL» en el panel 4, ya no por las agujas.** Arregladas estas (30-dic-2026), lo que más se aparta de la foto con todo dentro está en (344, 310) px del panel, donde las cifras del secuenciador: 150 de 255, con el tope en 120. Sin mirar de cerca ni saber la causa.
- [ ] **`probar_vivo.mjs` no llega a probar la vista sin WebGL**: se para al empezarla, con «Cannot read properties of null (reading 'classList')». Pregunta por los paneles 1, 2 y 4 antes de que estén, y su espera no lo aguanta; sin comprobar.
