# Revisión de la primera visita (20-dic-2026)

Lo que se encuentra quien abre la web por primera vez, en cualquier aparato, antes de
compartirla con personas ajenas. El sonido y los módulos del Synthi quedan fuera.

**Estado:** los arreglos están **publicados** desde el 20-dic-2026. El splash nuevo, también;
quedan lo de «Por decidir» y las dos propuestas de «El splash».

## Qué se ha probado y qué no

| | Cómo | Vale como |
|---|---|---|
| Chromium (Chrome, Edge) en Linux | de verdad, sin pantalla ni tarjeta gráfica | probado |
| Firefox en Linux | de verdad; sin tarjeta de sonido, así que su audio no arranca aquí | probado, salvo el audio |
| Android (vertical y horizontal) | Chromium con medidas y tacto de un Pixel 7 | emulado |
| iPhone, iPad, Safari | el WebKit de Playwright | **aproximación: no es Safari** |
| Windows, macOS, iOS y Android reales | — | **sin probar en esta revisión** |

Sin probar tampoco: instalar la PWA en cada sistema, la pregunta de MIDI en pantalla (sin
ventana no se ve; se ha medido que la petición se hacía) y el audio de Safari, que es el más
quisquilloso con el primer gesto.

Se repite con `design/primera-visita/` (`primera_visita.mjs`, `red.mjs`, `restaurar.mjs`, `audio_y_gesto.mjs`,
`sesion_anterior.mjs`, `splash.mjs`, `escena_lista.mjs`), contra una carpeta compilada o contra la dirección publicada.

## Impedía compartirlo — arreglado

1. **En iPhone/Safari (WebKit), a quien acaba de llegar le salía «Hay una nueva versión
   disponible».** El service worker recién instalado se tomaba por una actualización.
2. **La página se recargaba sola a mitad de la primera carga**, en todos los navegadores, y
   bajaba y montaba todo dos veces. Misma causa.
3. **Chrome y Firefox pedían permiso para usar dispositivos MIDI nada más entrar.** Ahora se
   pide al abrir Ajustes › MIDI o con MIDI Learn. A quien ya lo usaba le arranca solo.
4. **Si la carga se quedaba a medias, el splash decía «Cargando» para siempre.** Ahora avisa a
   los 15 s y, si algo falla o el navegador es muy antiguo, lo dice y ofrece reintentar
   (`arranque.js`, en los siete idiomas).
5. **Si los módulos de audio no cargaban, el Synthi se quedaba mudo sin decir nada.** Ahora avisa.
6. **Se perdía lo hecho al cerrar.** El autoguardado y la restauración venían apagados, aunque el
   README los prometía. Encendidos por decisión de Carlos: cada 30 s, al salir y al
   pasar a segundo plano (en el móvil no llega el aviso de cierre). Al volver, pregunta. Quien los
   hubiera apagado a mano los conserva apagados.

## También arreglado

- **La pregunta de restaurar la sesión no salía hasta mover un mando**: esperaba al audio, y el
  audio espera al primer gesto.
- **El audio solo despertaba al mover un mando.** Ahora, con cualquier toque o tecla.
- **Dos preguntas a la vez se pisaban** y la primera se quedaba sin respuesta.
- **Service worker:** guarda de antemano los módulos de audio; no instala versiones a medias; no
  mezcla ficheros de la versión anterior (los diez minutos de caché de GitHub Pages); no da
  `index.html` en lugar de un script que falta; no borra cachés de otras páginas del dominio.
- **Al compartir el enlace** no salía ni descripción ni imagen: ya están.
- **README:** quitada la descarga de una versión de escritorio que **no está publicada** (no hay
  ninguna release en GitHub); añadidos los primeros pasos y cómo dar la opinión.
- Textos de error que solo estaban en español.

## Por decidir

1. **Volver a encender los reportes anónimos, o no.** Decidido por Carlos el 20-dic-2026: **no se
   pregunta** mientras la web se compile sin dirección de envío (desde el 10-dic-2026; preguntaba
   y no mandaba nada). Si se vuelve a poner, antes hay que corregir lo que se promete: dice que no
   recoge «detalles de uso» y manda el tiempo de sesión, la resolución de pantalla, el idioma y la
   frecuencia de muestreo, con un identificador fijo; y no dice que va a un servicio de Google con
   avisos por Telegram. Tampoco sale ya la casilla de Ajustes.
2. **Nadie explica cómo empezar — hecho (23-dic-2026).** Una nota al entrar ofrece hacer sonar el Synthi en tres minutos,
   y los tutoriales están lo primero en ☰ (`TUTORIALES.md`, `design/menu-rapido/LEEME.md`). Cómo estaba: se ve el mueble entero, un clic no hace nada, y el Synthi nace
   mudo: hay que subir un oscilador, poner un pin, encender un canal y subir su fader. Los patches de
   ejemplo que se propusieron entonces, **hechos** (24-dic-2026): catorce, en ☰ → Sonidos de ejemplo.
3. **Sala — hecho.** El diálogo dice, antes de entrar, que los servidores públicos ven la dirección
   IP y una clave sacada del nombre, y que quien sepa el nombre puede entrar.
4. **Dar la opinión — hecho.** Exigía cuenta de GitHub o de Telegram: ahora hay un botón de correo
   en Ajustes › Acerca de, con la versión y el navegador ya escritos y la dirección a la vista.

## El splash — rehecho el 20-dic-2026

**Lo que se ve, nuevo el 25-dic-2026** (lo de abajo, cuándo se quita, sigue igual). El Synthi a línea, en el mismo sitio y con la misma perspectiva que la escena de detrás: cada pieza y cada panel se
encienden cuando su textura está hecha (`listas`, en `carga()`), y una línea dice qué está haciendo. No hay pasos inventados.
- El dibujo sale de la geometría del mueble (`utils/dibujoCarga.js`) y va escrito en `index.html`, para que se vea antes de que llegue ningún módulo; lo pone `dibujo_carga.mjs` y lo vigila un test. El
  encuadre es el de abrir, hecho en CSS. En el modo Ventanas y en la vista plana el sitio no es exacto.
- «Cargando el programa» lo pone `arranque.js` al leerse el HTML. A los 6 s sin avanzar dice que tarda; un panel que no llega se marca en rojo; y si salta el tope, sale un aviso.
- Sin WebGL todo se enciende al final: los paneles ya están montados en la página.
- Lo que cuesta, con `escena_lista.mjs`, tres vueltas alternando antes y ahora: PC, 4,2-4,8 s antes y 4,2-4,3 s ahora; PC lento, 15,6-15,8 s y 15,8-16,1 s; móvil lento, 23,3-23,8 s y 23,8-23,9 s. En los
  frenados sale alrededor de un 1 % más, unas dos décimas: es lo que cuesta pintarlo.
- Mirado con `carga_momentos.mjs` en Chromium, Firefox (sin WebGL) y WebKit, y en el escritorio. En Android, sin probar.

Era un temporizador: esperaba al arranque de `app.js` y como mínimo 2 s, sin mirar si la escena
estaba pintada. Sobraba en un equipo rápido y faltaba en uno lento, y detrás se veía montarse todo.

**Ahora** (`ui/pantallaCarga.js`, con su test):
- Se quita cuando la escena está entera: sala, mueble, las fotos de los siete paneles, los mandos en
  relieve del 7 y lo que se mueve solo, todo en la tarjeta y en pantalla (`carga()` de
  `vistaHibrida.js`). Sin tiempo mínimo, con un fundido de 0,25 s.
- Tope: 12 s **sin avanzar nada** (no en total), y entonces se enseña lo que haya y queda en el
  registro. Sin WebGL, o en el modo de ventanas, se quita al acabar el arranque; si el arranque
  falla, también.
- Solo el icono, el nombre y una barra con lo cargado de verdad. Aparecen a partir de medio segundo:
  antes, solo el negro. Instalada en un móvil salen desde el principio, porque el sistema ya ha
  puesto el icono sobre negro.
- La pregunta de restaurar la sesión sale al quitarse. `arranque.js` sigue avisando a los 15 s si la
  aplicación no arranca; una vez arrancada, manda el tope.
- Escritorio: la misma. Sin probar en esta tanda.

Comprobado también (`tiras.mjs` hace las viñetas de antes y ahora): la sesión se restaura igual; una
imagen que falla no retrasa nada y una que se queda colgada la resuelve el tope. El WebKit y los
móviles son emulados; el iPad emulado tarda 27 s en tener la escena entera, y antes tardaba 29. El
Firefox de aquí no tiene WebGL: solo se ha visto el camino sin él.

Medido con `splash.mjs` en Chromium **sin tarjeta gráfica** (con ella irá más deprisa; no se sabe cuánto):

| | Antes: se iba | Antes: dejaba de cambiar | Ahora: se va | Detrás, después |
|---|---|---|---|---|
| PC | 3,0 s | 4,8 s | 5,2 s | no cambia nada |
| PC cuatro veces más lento | 3,8 s | 16,8 s | 17,6 s | no cambia nada |
| Móvil seis veces más lento | 5,5 s | 7,8 s (*) | 25,7 s | no cambia nada |

(*) A simple vista: las fotos de los paneles seguían haciéndose hasta pasados los 20 s.

**El precio:** en un equipo muy lento se espera más delante de la barra.

**En qué se va ese tiempo.** Casi todo, en fotografiar los siete paneles, uno a uno (0,4 s cada uno en
el PC, unos 2 s en el lento), repartido entre muchas cosas: no hay un culpable. Probado con
`escena_lista.mjs` (una vuelta por caso; PC, PC lento, móvil lento):

| | PC | PC lento | Móvil lento |
|---|---|---|---|
| Como está | 5,1 s | 18,1 s | 27,3 s |
| Sin pintar los paneles de detrás mientras carga | 5,5 s | 17,1 s | 24,8 s |
| Cada foto de una vez, no por franjas | 6,4 s | 21,9 s | 32,3 s |
| Fotos a la mitad de resolución | 4,1 s | 13,2 s | 18,9 s |

**Puesto el 24-dic-2026: la primera foto a la mitad de resolución, y la buena después, en reposo.** Medido
con `escena_lista.mjs`, dos vueltas, contra lo publicado antes:

| | PC | PC lento | Móvil lento |
|---|---|---|---|
| Antes | 5,2 s | 18,0 s | 27,1 s |
| Ahora | 3,9 s | 14,4 s | 21,6 s |
| Las siete buenas, sin tocar nada | 8,0 s | 24,3 s | 35,9 s |

De lejos no se nota: la primera foto da 760 px por panel, y en una pantalla 4K el más grande ocupa 744.
Comparadas en un móvil, un PC y una 4K, no se distinguen. Solo si se acerca uno enseguida, y solo mientras la
vista se mueve, se ve algo más blando; al parar se ve el panel de verdad, no la foto.

No se ha puesto lo de no pintar los paneles de detrás mientras carga: ahorra en un aparato lento, pero en un
PC se pierde. Y queda descartado, salvo que Carlos lo pida:
- Llevar ya hechas las fotos de los paneles como salen de fábrica, y hacer las de verdad después. Es
   lo que quitaría casi toda la espera, pero es una obra: hay que generarlas al compilar, pesan en la
   descarga y no valen para quien tenga los paneles de otra manera.

**Para el envoltorio de Capacitor** (rama `capacitor-android`, que lleva su propio trabajo):
- Quitar la pantalla de ejemplo de Capacitor y poner el icono sobre negro.
- `@capacitor/splash-screen` con `launchAutoHide: false`, y `SplashScreen.hide()` cuando la web avise:
  suceso `synth:escenaLista` en `document`, o `window.synthEscenaLista` si ya ha pasado (los dos
  llevan el motivo: `lista`, `sin-escena`, `atasco` o `error`). Sale cuando la pantalla de la web ya
  se ha quitado: así la nativa la tapa entera y no se ven dos.
- Con un tope propio: si `app.js` no llega a cargar no hay aviso, y `arranque.js` tiene que poder
  decirlo. A los 15 s, quitarla de todas formas.

## Solo sería mejor

- Aceptar una versión nueva recarga también las demás pestañas abiertas (con el autoguardado ya
  no se pierde lo hecho).
- Un módulo de audio que ni llega ni falla (red colgada) no avisa.
- Los interruptores de los canales de salida no tienen nombre para los lectores de pantalla.
- «Acerca de» habla del origen del proyecto, no de qué se puede hacer con él.
- El gesto «atrás» cierra la aplicación instalada en Android (`TODO.md`).
- Ajustes › Interfaz marca «Ventanas» como recomendado, y lo que viene puesto es «General con zoom».

## Medidas

| | Antes | Ahora |
|---|---|---|
| Peticiones en la primera visita (Chromium) | 157 | 128 |
| Splash fuera, red buena | 3,0 s | 3,1 s |
| Aplicación lista con 1,6 Mb/s | 3,1 s | 3,1 s |
| Aplicación lista con 400 kb/s (con sonido) | 10,6 s (15,9 s) | 10,7 s (15,8 s) |
| Sin red tras una sola visita | abre, con sonido | abre, con sonido |

Primera visita: unos 1,3 MB por la red. Consola sin errores propios en la versión arreglada.
