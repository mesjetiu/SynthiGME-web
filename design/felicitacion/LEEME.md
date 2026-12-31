# La felicitación de 2027

«We Wish You a Merry Christmas», en bucle, montada en marcha en el Synthi 100: empieza una mano con un oscilador y acaba con los doce,
sesenta pines y las dos manos. Unos 84 segundos.

| Fichero | Qué es |
|---|---|
| `partitura.mjs` | **La pieza**: forma y armonía (arriba del todo), lo grabado en el secuenciador, lo que está puesto antes y cada suceso con su instante (`SUCESOS`) |
| `guion.mjs` | Lo que se dice (`VOZ`), el cartel y la cámara plano a plano (`CAMARA`), sobre el mismo tiempo. `guion.md` sale de ahí |
| `toma.sh` | **Filmarla entera**, con una orden: `filmar.mjs` la filma de la pantalla y `ajustar.py` casa la imagen con el sonido |
| `camara.mjs` | La cámara, los rótulos y las luces, dentro de la página |
| `tocar.mjs` | La toca en la aplicación, en tiempo real, y graba los ocho canales y la mezcla: `node design/felicitacion/tocar.mjs <carpeta> [negra final]` |
| `medir.py` | Nivel de cada voz por tramos, anchura, brillo y qué queda en un móvil (mono, sin nada por debajo de 300 Hz); con un segundo argumento, el `.wav` |
| `afinar.mjs` | Nota por nota contra lo escrito: afinación y entrada de cada voz |

## Filmar

```sh
design/felicitacion/toma.sh <carpeta>                                              # en este ordenador, si tiene pantalla de 1920×1080 a 60 Hz
design/felicitacion/toma.sh <carpeta> --en <destino de ssh> --usuario <el suyo>    # en otro: sube, filma, trae y ajusta. Unos 5 minutos
```

Deja `imagen.mp4`, `sonido.wav` y `toma.json`: lo que pide «Montar». El ordenador que filma ha de tener la sesión gráfica (X) abierta, y nadie
debe tocarlo mientras. Lo demás que se elige:

- `--version 3` (de fábrica): `CAMARA_3`, los 15 planos quietos de la 2, y de uno a otro la cámara se desplaza en unos 2 s, en línea recta y sin un corte.
  `--version 2`: la cámara quieta, `CAMARA_2`; 15 planos por corte y solo dos viajes, lentos, hacia el instrumento entero. `--version 1`:
  la primera, `CAMARA`, de 50 planos y siempre en marcha, que mareaba. La música, la voz y lo que se toca son lo mismo en las tres.
- `--rotulos mezcla` (de fábrica): unos primeros planos con el dibujo de la aplicación y otros solo con el nombre y la cifra; lo dice cada plano, con
  `dibujo` y el módulo que lo lleva, en `CAMARA`. `--rotulos dibujo`: todos con dibujo. `--rotulos valor`: ninguno.
- `--hasta <negra>`: solo el principio, para probar.
- **Antes de filmar**, sin pantalla: `filmar.mjs mirar <carpeta> 0,5,12`, los planos parados; `filmar.mjs ensayo <carpeta> 0 88 1`, la película
  entera a pasos, una foto por segundo, y al final dice (`mal`) si dos rótulos se pisan o bajan a los subtítulos.
- La cámara, en `CAMARA` (`guion.mjs`); los rótulos y las luces, en `camara.mjs`.

- El tiempo va en **negras**; el 0 es la marcha del secuenciador. `segundos(b)` las pasa a segundos desde la primera campana, que suena unos
  0,3 s después de llamar a `tocar()`.
- Hasta el 0 manda el reloj; después, el contador del secuenciador: si el ordenador va justo, las manos esperan a la máquina y no se separan.
- Un suceso es `nota` (`lado`, `n`, `d`), `pin` (con `color` si no es el de siempre), `quita`, `mando` (`de`, `a`, `dura`) o `boton`.
- En `CAMARA`, `b` es cuándo la cámara **ya ha llegado**. Los nombres son los de los mandos y los pines.
- El nivel está puesto para no recortar en la aplicación (pico por debajo de −1 dBFS); el volumen final se da al mezclar.

## La melodía

Popular inglesa, sin autor conocido. Comprobada nota por nota en dos sitios que coinciden: el MIDI de
[flutetunes.com](https://www.flutetunes.com/tunes.php?id=276) y la notación ABC de
[haolingsheng.com](https://www.haolingsheng.com/gepu/violin/we-wish-you-a-merry-christmas.html). La armonía, el bajo, el discanto y las campanas
son de esta versión.

## Cómo está hecho

- **Afinación exacta.** El secuenciador guarda 256 peldaños en 7 V, y un semitono no cae en un peldaño. Con el mando de la pista a 9,107 en vez
  de 9, un semitono son tres peldaños justos.
- **Más de tres envolventes.** Los canales de salida dan 9 dB por voltio: una pista del secuenciador al nivel de un canal es una envolvente
  dibujada paso a paso. Así van el arpegio y las escobillas; el bajo y el discanto, con su llave.
- **La campana.** Dos senos a 0,88 y 1,88 veces la nota, en anillo: la diferencia da la nota y la suma, su parcial 2,76, el de una barra de metal.
- **El giro.** Un oscilador lento al nivel de un canal y, por el inversor, al del otro. En mono no se hunde.
- **El corte.** La nota que queda sola es quinta de do y tercera de mi bemol: por ahí se cambia de tono.

## Montar

Hace falta `node`, `ffmpeg` (con libass) y un entorno de Python, solo la primera vez:

```sh
python3 -m venv $E && $E/bin/pip install piper-tts scipy pillow fonttools
# la voz provisional, de huggingface.co/rhasspy/piper-voices (es/es_ES/sharvard/medium): el .onnx y el .onnx.json
$E/bin/python design/felicitacion/voz.py es_ES-sharvard-medium.onnx <voces>        # un audio por frase; falla si alguna no cabe
$E/bin/python design/felicitacion/montar.py --toma <toma> --voz <voces> --salida felicitacion.mp4
```

La última orden lo hace todo: mezcla, subtítulos, cartel, 1080p60 y la versión de WhatsApp. Con `--rapido`, para mirar.

- **La mezcla**: `--mezcla esteroides` (la de siempre si no se dice nada) o `media`, a medio camino de la primera que se hizo. La voz va comprimida
  en serie y centrada; la música baja lo justo en cada banda, y sobre todo entre 850 y 4600 Hz y en el centro, para que en el peor trozo de 0,4 s
  la voz le saque 15 dB en un móvil en mono y 18 entre 1 y 4 kHz (la primera sacaba de mediana 7 y 5, y en algún trozo quedaba por debajo).
  `--solo-sonido` saca solo la mezcla y su tabla; con `--pistas`, además la voz y la música por separado.
- **Los cortes y el plano pequeño**: si la toma es de la versión 2, cada corte se funde 0,25 s con el último fotograma del plano anterior, y en la
  esquina va el instrumento entero, en pequeño, con lo que se ve marcado (`ENTERO`, en `guion.mjs`, dice dónde; los rótulos lo esquivan). Si es de la 3, no hay
  fundidos: el marco se mueve con la cámara (la misma cuenta que `recto`, en `camara.mjs`; si se cambia una, la otra), y al ir al entero se apaga.
- **Cambiar solo el sonido** de un vídeo ya montado, y de su versión de WhatsApp, sin recomprimir la imagen: la misma orden con `--cambia-sonido`
  (y `--mezcla media`, por ejemplo). Si el vídeo y la mezcla no duran lo mismo, lo dice y no toca ninguno.
- **El final**: el cartel entra por partes, «Feliz 2027», quién lo hace y la aplicación, y se queda hasta el segundo 90 (`COLA`). La música de la
  toma acaba bajo la última frase, así que el último acorde deja una sala que se apaga sola (`resuena()`, `SALA`), y no un silencio.
- **La voz buena** es Kore (Gemini TTS): `GEMINI_API_KEY=… python voz_kore.py gemini-3.8-flash-tts <voces>`, en un entorno con `numpy` y
  `faster-whisper`. Una petición por lectura entera, con caché; `--otra=9,18` repite esas frases y `<voces>/elegidas.json` elige toma a mano.
  Lo que Whisper oye sale al lado de cada frase: se lee entero. En otro idioma, el JSON lleva además `"idioma": "en"` y `"estilo": "…"`.
- **Otra voz**: otra carpeta con `01.wav`, `02.wav`…, en el orden de `VOZ`.
- **Las palabras** (voz, subtítulos y cartel) están en `guion.mjs`, y solo ahí. **Otro idioma**: un JSON,
  `{"voz": [las 22 frases], "lectura": {"cómo se escribe": "cómo se dice"}, "cartel": {"texto": "…", "pie": ["…", "…"], "app": ["…", "…"]}}`, que se da a `voz.py`
  de tercer argumento y a `montar.py` con `--textos`.
- **La toma**: `imagen.mp4`, `sonido.wav` y `toma.json`, con `cero` (segundo de la primera campana) y, si hace falta, `arriba` (números de las
  frases cuyo subtítulo va arriba). Los subtítulos ocupan desde el píxel 900 de 1080: ahí no debe caer ningún rótulo.
