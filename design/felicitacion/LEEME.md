# La felicitación de 2027

«We Wish You a Merry Christmas», en bucle, montada en marcha en el Synthi 100: empieza una mano con un oscilador y acaba con los doce,
sesenta pines y las dos manos. Unos 84 segundos.

| Fichero | Qué es |
|---|---|
| `partitura.mjs` | **La pieza**: forma y armonía (arriba del todo), lo grabado en el secuenciador, lo que está puesto antes y cada suceso con su instante (`SUCESOS`) |
| `guion.mjs` | Lo que se dice (`VOZ`), el cartel y la cámara plano a plano (`CAMARA`), sobre el mismo tiempo. `guion.md` sale de ahí |
| `tocar.mjs` | La toca en la aplicación, en tiempo real, y graba los ocho canales y la mezcla: `node design/felicitacion/tocar.mjs <carpeta> [negra final]` |
| `medir.py` | Nivel de cada voz por tramos, anchura, brillo y qué queda en un móvil (mono, sin nada por debajo de 300 Hz); con un segundo argumento, el `.wav` |
| `afinar.mjs` | Nota por nota contra lo escrito: afinación y entrada de cada voz |

## Para filmarla

```js
const { page } = await abrir({ almacen: AJUSTES });   // AJUSTES: los faders, como los del aparato. Sin esto se desborda todo
await preparar(page);                                  // de tocar.mjs: deja puesto lo de antes y define window.tocar
await page.evaluate(() => tocar(1e9, (suceso) => { /* se llama al empezar cada gesto: aquí, el destello o el cursor */ }));
```

- El tiempo va en **negras**; el 0 es la marcha del secuenciador. `segundos(b)` las pasa a segundos desde la primera campana, que suena unos
  0,3 s después de llamar a `tocar()`.
- Hasta el 0 manda el reloj; después, el contador del secuenciador: si el ordenador va justo, las manos esperan a la máquina y no se separan.
- Un suceso es `nota` (`lado`, `n`, `d`), `pin` (con `color` si no es el de siempre), `quita`, `mando` (`de`, `a`, `dura`) o `boton`.
- En `CAMARA`, `b` es cuándo la cámara **ya ha llegado**. Los nombres son los de los mandos y los pines.
- Los mandos se mueven sin avisar a la pantalla: comprobar que sale el rótulo con el valor.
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

- **Otra voz**: otra carpeta con `01.wav`, `02.wav`…, en el orden de `VOZ`.
- **Las palabras** (voz, subtítulos y cartel) están en `guion.mjs`, y solo ahí. **Otro idioma**: un JSON,
  `{"voz": [las 22 frases], "lectura": {"cómo se escribe": "cómo se dice"}, "cartel": {"texto": "…", "pie": ["…", "…"]}}`, que se da a `voz.py`
  de tercer argumento y a `montar.py` con `--textos`.
- **La toma**: `imagen.mp4`, `sonido.wav` y `toma.json`, con `cero` (segundo de la primera campana) y, si hace falta, `arriba` (números de las
  frases cuyo subtítulo va arriba). Los subtítulos ocupan desde el píxel 900 de 1080: ahí no debe caer ningún rótulo.
