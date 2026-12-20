# Revisión de la primera visita (20-dic-2026)

Lo que se encuentra quien abre la web por primera vez, en cualquier aparato, antes de
compartirla con personas ajenas. El sonido y los módulos del Synthi quedan fuera.

**Estado:** los arreglos están **publicados** desde el 20-dic-2026. Queda el splash, aprobado por
Carlos y por hacer, y lo de «Por decidir».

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
`sesion_anterior.mjs`), contra una carpeta compilada o contra la dirección publicada.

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
2. **Nadie explica cómo empezar.** Se ve el mueble entero, un clic no hace nada, y el Synthi nace
   mudo: hay que subir un oscilador, poner un pin, encender un canal y subir su fader. Propuesta:
   un aviso corto la primera vez («doble clic para acercarte») y dos o tres patches de ejemplo.
3. **Sala — hecho.** El diálogo dice, antes de entrar, que los servidores públicos ven la dirección
   IP y una clave sacada del nombre, y que quien sepa el nombre puede entrar.
4. **Dar la opinión** exige cuenta de GitHub o de Telegram. Hay un botón de correo preparado en
   Ajustes › Acerca de, pero no sale hasta que Carlos decida qué dirección se enseña (`CORREO`, en
   `settingsModal.js`).

## El splash — aprobado por Carlos el 20-dic-2026, por hacer

**Es un temporizador.** Espera a que termine el arranque de `app.js` y como mínimo 2 s
(`SPLASH_MIN_DISPLAY_MS`); no mira si la escena está pintada. Medido con
`design/primera-visita/splash.mjs` en Chromium sin tarjeta gráfica (con ella irá más deprisa, en el
mismo orden):

| | Aplicación montada | Empieza a irse | Fuera | La pantalla deja de cambiar |
|---|---|---|---|---|
| PC | 0,7 s | 2,1 s | 3,0 s | 4,7 s |
| PC cuatro veces más lento | 2,6 s | 2,7 s | 3,8 s | 16 s |
| Móvil seis veces más lento | 3,8 s | 3,9 s | 5,4 s | 11 s o más |

Sobra 1,4 s en el rápido y falta en el lento. Detrás se ve, por este orden: el mueble sobre negro,
la sala, los paneles cambiando de brillo al pasar de HTML a WebGL y, al final, los mandos del
panel 7 en relieve. El «2026» está escrito a mano en `index.html`, y la versión lleva la fecha de
compilación.

**Propuesta:**
- Que se vaya cuando la escena esté entera: sala y mueble en la tarjeta (`cargarFondos` de
  `vistaHibrida.js`), las instantáneas de los siete paneles y el relieve del panel 7. Sin mínimo, con
  un tope por si algo falla (entonces se enseña lo que haya), sin WebGL al acabar el arranque, y con
  un fundido corto.
- Si todo está listo enseguida, que ni aparezca.
- Enseñar solo el icono, el nombre y una barra que avance con lo cargado de verdad. Fuera el año y
  la versión, que ya está en «Acerca de».
- **Capacitor y PWA instalada:** Android pone siempre su propia pantalla de arranque, y no se puede
  quitar. Que la nuestra sea igual (icono sobre negro) para que no parezcan dos; en Capacitor, mejor
  dejar la nativa hasta que la escena esté lista (`@capacitor/splash-screen`) y no enseñar la nuestra.
  El envoltorio de prueba lleva aún la de ejemplo de Capacitor.
- **Escritorio:** la misma que la web.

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
