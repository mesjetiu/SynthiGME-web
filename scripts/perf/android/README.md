# Fluidez de la interfaz en Android, navegador por navegador

Mide cuántos fotogramas por segundo llegan **de verdad a la pantalla** mientras se pellizca y se
arrastra una ventana PiP, en cualquier navegador (Chrome, Samsung Internet, Firefox…), sin tocar
el código de la web ni depender de las herramientas de depuración de cada navegador.

- **Gestos reales**: la herramienta `uinput` de Android (de serie, se usa desde `adb shell`)
  registra una pantalla táctil virtual; `gestos.py` genera pellizcos de dos dedos, arrastres y
  dobles toques a 125 Hz. Escribir directamente en `/dev/input` no se puede (SELinux).
- **Medida común**: `dumpsys SurfaceFlinger --timestats` cuenta, capa por capa, los fotogramas que
  presenta cada aplicación. La capa con más fotogramas es la del contenido web.

Resultados del 11-dic-2026: `resultados-2026-12-11.csv`; análisis en
`ESTRATEGIA-PLATAFORMAS.md` («La interfaz actual en navegadores distintos»).

## Cómo se usa

1. La web abierta en el navegador, en vista general, con la pantalla en apaisado.
2. Generar los gestos con coordenadas de esa pantalla (en píxeles reales, como en una captura
   `adb exec-out screencap -p`). Pon los dedos en zonas sin mandos ni pines: un dedo sobre un pin
   puede cambiar el patch.

       ./gestos.py g/abrir_pip.jsonl doble 818 342          # doble toque: abre la PiP del panel
       ./gestos.py g/p_abrir.jsonl  pinza 1075 340 610 1400 1500   # cx cy d0 d1 ms
       ./gestos.py g/p_cerrar.jsonl pinza 1075 340 1400 610 1500
       ./gestos.py g/p_mover.jsonl  arrastre 770 340 1670 940 1500  # x0 y0 x1 y1 ms
       ./gestos.py g/p_volver.jsonl arrastre 1670 940 770 340 1500

   Para otra pantalla: `ANCHO=… ALTO=…` (medidas en apaisado). El reparto de ejes supone
   `ROTATION_90`; compruébalo con `settings put system pointer_location 1` y una captura.
3. Subirlos con el medidor y abrir la PiP:

       adb shell mkdir -p /data/local/tmp/fluidez
       adb push g/. medir-en-aparato.sh /data/local/tmp/fluidez/
       adb shell uinput /data/local/tmp/fluidez/abrir_pip.jsonl

4. Medir: `./ronda.sh chrome 3`. Saca los fotogramas en la ventana de 1,3 s de cada gesto y el
   hueco máximo entre dos.
5. Al acabar: `adb shell dumpsys SurfaceFlinger --timestats -disable` y cerrar las PiP (doble
   toque dentro de cada una, en zona lisa). Chrome las recuerda al volver a abrir la web.

## Ojo al leer los números

- El techo lo pone la pantalla: en modo «Estándar» (`settings get secure refresh_rate_mode` = 0)
  va a 60 Hz. En «Adaptable», Chrome podría pasar de 60.
- Los fotogramas presentados cuentan **todo** lo que cambia en la capa. En reposo, Chrome presenta
  unos 11 por segundo y Firefox unos 3 (algo de la interfaz se repinta solo); durante el gesto esa
  parte es despreciable.
- Para una PWA de Firefox: `am start -a mozilla.components.feature.pwa.VIEW_PWA -d <url> -p
  org.mozilla.firefox`. Las de Chrome y Samsung son paquetes WebAPK propios (`pm list packages |
  grep webapk`) y se lanzan con `monkey -p <paquete> -c android.intent.category.LAUNCHER 1`.
