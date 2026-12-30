# Caza de fallos, diciembre de 2026: el motor de sonido

Área: los worklets, `modules/`, `core/engine.js` y el gestor de dormancy. Cada
fallo lleva un test que fallaba antes del arreglo. **Nada de esto se ha oído**:
está medido, pero la máquina donde se hizo no tiene tarjeta de sonido. La última
sección dice qué conviene escuchar.

## Arreglado

| Qué pasaba | Causa | Test |
|---|---|---|
| El filtro de tono de un canal no volvía a plano al ponerlo en 0 de golpe | `setOutputFilter` se saltaba el valor 0 | `core/engineSalida` |
| Un CV en el nivel de un canal lo dejaba casi mudo | el dial se convertía a voltios con 20·log10 en vez de 10 dB/V, y el nivel se aplicaba dos veces al despertar | `core/engineSalida` |
| Un CV de más de 0 V subía 17,5 dB por voltio | pendiente 2 en la saturación del VCA; ahora 1, como el resto de la curva | `worklets/vcaProcessor` |
| Con FM muy fuerte el oscilador daba picos enormes | incremento de fase sin techo | `worklets/synthOscillatorLimites` |
| Al despertar, un oscilador barría desde su nota anterior | suavizado sin reiniciar | ídem |
| Bajar Decay o Release en marcha disparaba el volumen (hasta ×315) | el contador de la fase no se reescalaba | `worklets/envelopeShaperEnMarcha` |
| Envolventes: el Gated no abortaba en Delay, el Hold se quedaba al cambiar de modo, el botón GATE podía perderse, y Sustain y niveles daban escalones | — | ídem |
| El conversor de altura a voltaje temblaba ±32 cents a 440 Hz | medía en muestras enteras; ahora interpola el cruce y promedia periodos | `worklets/pitchToVoltageConverter` |
| Un amplificador de entrada usado solo en el Panel 6 se quedaba mudo | dormancy solo miraba el Panel 5 | `core/dormancyManager` |
| El joystick daba ±4 V en vez de ±8, y si se movía antes del audio nacía en el centro | 1 en digital son 4 V | `modules/joystick` |
| La aguja del voltímetro se quedaba clavada al quitar el pin | el worklet no mandaba lecturas sin entrada | `worklets/dormirYDespertar` |
| Reverb y eco soltaban la cola antigua al volver a conectarlos | dormían sin vaciarse | ídem |
| El Mix de la reverb iba a escalones | sin suavizar | ídem |
| Los filtros dormidos calculaban igual | ponían ceros al final | ídem |
| Osciladores sin pines y secuenciador, despiertos sin necesidad | se creaban después de apuntarse como dormidos | `panelRouting`, `modules/sequencer` |
| El secuenciador desafinaba lo grabado (saltos de 0,11 V, más de un semitono), y teclas y reloj salían a 20 V | escribía voltios donde va la escala 1 = 4 V | `worklets/sequencerVoltajes` |
| Secuenciador: entradas a 4 V en vez de 1; Test O/P se iba con cualquier botón; tras «ofof» no se podía seguir; un mando encendía la salida tras el Master Reset; con el reloj rápido se perdían pasos | contra el Handbook, págs. 76-78 | ídem |
| Los filtros con resonancia sacaban notas ajenas (aliasing a −16…−30 dB) | se diezmaba sin filtrar | `worklets/synthiFilterAliasing` |

## Cambia cómo suenan patches ya hechos

- Las **secuencias grabadas antes** suenan a otra altura: hay que regrabarlas.
- Un **joystick** modula el doble con el mismo rango.
- Los canales con **CV en el nivel** suenan más fuerte (antes, casi mudos), y con CV
  por encima de 0 V, menos.

## Visto y no tocado

- Reverb: con el Mix a tope, un tono sostenido que caiga en una resonancia del
  muelle sale hasta cinco veces más fuerte que la entrada. Es de la estructura del
  modelo; bajarlo cambia su carácter.
- Pitch-to-voltage: al bajar a una nota fuera de rango retiene la lectura de la
  transición (fijado con un test).
- Envolvente en Triggered: un segundo disparo durante Attack o Decay no cuenta.
- Paso alto a 5 kHz con resonancia: queda aliasing a unos −45 dB. Quitarlo pide
  calcular a 4×, el doble de procesador.

## Qué escuchar

1. Un canal de salida con un LFO o una envolvente en su nivel.
2. Una secuencia grabada desde el teclado, afinada con Pitch Spread y Voltage A.
3. Un filtro con la resonancia a 5 o más y un seno agudo, barriendo.
4. Una envolvente mientras se mueven Decay y Release.

## Para el changelog

- Corregido: un voltaje de control en el nivel de un canal de salida ya no lo deja casi mudo, y sube 10 dB por voltio.
- Corregido: el secuenciador reproduce afinado lo que graba, y sus entradas, Test O/P y el desbordamiento hacen lo que dice el Handbook. Las secuencias guardadas antes hay que regrabarlas.
- Corregido: los filtros con resonancia alta ya no sacan notas ajenas.
- Corregido: mover los tiempos de una envolvente en marcha ya no dispara el volumen.
- Corregido: el conversor de altura a voltaje sigue la nota sin temblar.
- Corregido: los joysticks dan los ±8 V del original.
- Corregido: reverb y eco ya no sueltan la cola antigua al volver a conectarlos, y el Mix de la reverb gira sin escalones.
- Corregido: los amplificadores de entrada suenan también cuando solo se usan en la matriz de control.
- Corregido: la aguja de los voltímetros vuelve a cero al desconectar el canal.
- Mejorado: los módulos sin conectar gastan menos procesador.

# Segundo repaso, 29 y 30 de diciembre

Desde el 23 el código del sonido cambió en unas 12.000 líneas para gastar menos. `tests/worklets/batalla.test.js` golpea
once worklets: mandos en sus extremos y a saltos, entradas vacías, enormes, NaN e infinitas, mensajes a destiempo, dormir y
despertar, a 44100, 48000 y 96000 y con bloques de 128, 256 y 512. Con `SEMILLAS=25`, la batalla larga. **Nada de esto se ha oído.**

## Arreglado

| Qué pasaba | Causa | Se repite |
|---|---|---|
| Picos por encima del tope del circuito: ruido blanco de 8 V de pico por el paso alto (Response 5) daba 16 V, y de 12 V, 22 V, donde el operacional topa a 10,5 | la esquina redondeada de `Tope` se calcula con lo que salta la señal en una muestra, y con más de cien voltios la cuenta se sale. Estaba en siete worklets | sí, en patches con ruido muy fuerte; con senos y cuadradas, no |
| El conversor de altura a voltaje, sordo para siempre tras una muestra rota | era el único que no se limpiaba | solo si algo le manda un NaN |
| La aguja de un canal, clavada tras una muestra rota | la medida salía NaN, y la aguja va suavizada | ídem |
| El eco, dando vueltas sin fin si el retardo no es un número | el bucle del reloj solo acababa con un número | no se ha visto: el navegador no debería dejarlo pasar |

El tope nuevo está puesto también en los worklets congelados de `tests/worklets/referencia/`, y con él dan lo mismo que
los de ahora, muestra a muestra: solo cambia lo que pasaba del techo.

## Apuntado, sin tocar

**Una envolvente en Free Run se para del todo si algo lento le mueve el Sustain.** Pasos: Free Run, Delay 0, Attack 0 a 5, Decay
y Release 3, Sustain 0, y un seno o una cuadrada de ±4 V, de 0,7 a 2,9 Hz, en la entrada de su Sustain del panel 6. Se para en
menos de segundo y medio (con Attack 7, casi siempre en unos segundos); de 5 Hz para arriba, no se ha parado en 40 s. Vuelve al cambiar de modo o al tocar GATE.

Por qué: una tensión positiva deja el umbral de IC18 por debajo de cero, así que la curva llega al reposo con la puerta
abierta; entonces la línea sube y se gasta el flanco. Cuando la tensión baja, IC18 cierra la puerta, pero la línea ya está
alta y no hay flanco nuevo: ni Delay ni ataque. Está en `logica()` de `envelopeShaper.worklet.js`, y viene de antes de
la aceleración: el worklet congelado hace lo mismo.

**Mirado en el plano (30-dic-2026): el Delay se arma por flanco, así que no es un fallo y no se toca.** D100-17 C1, página 47 del PDF
del manual técnico de 1982, a vista sobre el escaneo; se lee sin dudas:

- El biestable del Delay es medio IC7, un 4013. La línea de puerta entra directa en su **reloj** (pata 3); D está fija a +12 V y S a 0 V. Un 4013
  solo copia D cuando el reloj **sube** ([hoja de TI](https://www.ti.com/lit/gpn/cd4013b)): con la línea quieta arriba no pasa nada. No hay otro camino que lo arme.
- Lo que hace IC18 al cerrar es mandar un pulso (C14, R58) a la pata 10, el R del **otro** biestable, el de puerta. Ni baja la línea ni toca el del Delay.
- La línea la sube IC19 cuando la envolvente está en reposo, y solo la baja que la envolvente suba. Para subir hace falta otro flanco: de ahí el paro.

Por el plano, la máquina de Cuenca se quedaría parada igual. En ella no se ha probado.

Cómo se sale, en el modelo: con el selector, y también **con un toque del botón GATE**, que levanta la envolvente y al caer da el flanco (en
Gated F/R, además, soltando la puerta). Quitar el pin no basta, y con el pin puesto se vuelve a parar. Con Delay a 1,5 no se paró en los 10 s mirados
(senos de 0,3 y 1 Hz). Lo fija un test en `tests/worklets/envelopeShaper.worklet.test.js`.

## Mirado y sin fallos

- Leídos enteros: canal de salida, cruce, oscilador, filtros, envolvente, anillo, muelle, eco, altura a voltaje, azar y ruido;
  del secuenciador, el seguidor y el slew, lo cambiado; `core/reparto.js`, `core/lazos.js` y `core/origen.js`.
- De entradas buenas no sale nunca un NaN en ninguno, así que los tres últimos arreglos de arriba son por si acaso.
- El tono y el nivel no cambian con la frecuencia de muestreo. La reverberación, a 44100, da 0,5 dB menos con un seno de
  330 Hz: sus muelles van a 11025 Hz y el seno cae en otro punto de su peine. No se toca.

## Sin repasar

- El cruce está leído, pero no entra en la batalla: tiene su propio test. Tampoco el seguidor ni el slew.
- Los números diminutos que no acaban de apagarse: solo mirados leyendo, sin medir lo que cuestan.
- Si Firefox y WebKit cambian un NaN por el valor de fábrica en los parámetros, como manda la norma.

# El motor y el arranque, 30 de diciembre

Repasado función a función lo cambiado desde el 23 en `core/engine.js` y `audioSetup.js`. Cada fallo tiene un test que fallaba antes; los marcados
con ● se repiten además en Chromium con `llave.mjs`. Ninguno sale tocando con calma: hace falta coincidir con algo que está al llegar.

## Arreglado

| Qué pasaba | Causa | Cuándo |
|---|---|---|
| ● Se silencia y suena, o se quita el silencio y calla | la subida de la llave va pedida para tres décimas después, y se llevaba por delante lo del altavoz | en las tres décimas de después de girarla |
| ● Dos o tres micrófonos abiertos a la vez, sumados | los que esperaban al anterior no lo soltaban al llegar | recorriendo la lista de Ajustes deprisa |
| El micrófono, sumado a las entradas multicanal | llegaba cuando ya se había mirado si estaba | escritorio, al abrir con pines de entrada |
| Selector en estéreo y las 16 salidas puestas, o dos veces abiertas | abrir y cerrar no se esperaban; ahora van por turno | escritorio, cambiando de idea mientras se abren |
| Silencio al dejar las 16 salidas | los altavoces elegidos ya no estaban, y el fallo solo iba al registro. Ahora, los de por defecto, y se dice | escritorio |
| El motor, en marcha con el motor quitado | al llegar los worklets se reanudaba sin volver a mirar | quitándolo en Ajustes mientras carga la página |
| Motor puesto más tarde y worklets que fallan: mudo, sin aviso, y sin rehacer el patch al llegar | solo se vigilaba el primer arranque | sin red y sin copia guardada |
| Quedaba el patch de antes, y los mandos sin suavizar hasta el siguiente | uno que esperaba a que bajara el volumen iba detrás del que no tenía que esperar | cargar, silenciar y cargar otro en una décima; solo en los tests |
| Volumen a cero hasta tocar el altavoz o cargar otro | lo bajaba uno y no lo subía nadie | el sistema para el motor a mitad de cargar, y se carga otro; solo en los tests |
| Ganancias viejas colgando de cada canal | al cambiar de número de canales se soltaban de un solo lado (`core/reparto.js`) | cada cambio; no se oye |

## Mirado y sin fallos

- Los mandos de los canales y de los osciladores: a mano, suaves; al abrir un patch, en su valor; dormido el canal, de golpe; y lo movido antes de llegar los worklets se recoge al nacer.
- La llave: dos vueltas seguidas, apagar mientras arranca, y encender mientras se para. El cambio de tarjeta con los mismos canales o con otros, y las conexiones de los envíos, que se conservan.
- La descarga de los worklets, con sus reintentos.

## Sin comprobar

Lo del escritorio con 16 salidas, solo con dobles, no con sus tarjetas. Y nada de esto se ha oído.

# Los módulos (`modules/`), 30 de diciembre

Repasado `git diff e04c0f20 -- src/assets/js/modules`, los 23 ficheros. **Nada de esto se ha oído.**

## Arreglado

**Un mando movido con su módulo dormido se oía llegar al poner el pin.** Pasos: ruido 1 al canal, Level a 10; quitar el pin; bajar Level a 4; volver a
poner el pin. El ruido entraba 20,9 dB por encima y seguía 13 dB por encima de 15 a 40 ms después. Al despertar, los mandos iban con el suavizado de la mano, desde el
valor con que se durmió el módulo. En los osciladores y el canal de salida ya estaba arreglado; faltaba en los demás. En las ganancias del navegador tampoco valía bajarlas a cero con una rampa al dormir: sin pines
nadie tira del nodo, y no corre hasta que vuelve.

Ahora van de golpe (`sinSuavizar`, en `utils/deGolpe.js`), que es lo que hacía ya un segundo pin en un módulo despierto. Lo fija `tests/worklets/despertarDeGolpe.test.js`: quince
fuentes, y sin el arreglo fallan las quince. En el navegador, `design/coste/despertar_mandos.mjs`:

| Bajado sin pines; lo que se aparta de lo que queda (la peor de cuatro), Chromium | Antes, 3-15 ms | Antes, 15-40 ms | Ahora, 3-15 ms | Ahora, 15-40 ms |
|---|---|---|---|---|
| Nivel del ruido, el paso bajo, el anillo, la reverberación, el eco | +17 a +24 dB | +13 a +14 dB | hasta +2,6 dB | hasta +1,4 dB |
| Corte del paso bajo | +17,8 dB | +16,4 dB | por debajo | por debajo |
| Nivel de una entrada y de un retorno | +19 dB | +7 a +8 dB | 0 | 0 |
| Joystick, posición y rango | 10,5 y 1,9 V | 8,0 y 0,3 V | 0 | 0 |
| Invertor, offset y ganancia | 10,6 y 4,2 V | 3,7 y 1,3 V | 0 | 0 |

- Ahora algunos entran por debajo (el paso bajo, hasta 15 dB; el banco, 18; el color del ruido, 5), nunca por encima. En los dos primeros despierta a la vez el oscilador que los alimenta; no se ha mirado si es solo eso.
- El conversor de altura, los slews, los seguidores y el azar, solo en Node: en el guion, el conversor sale a cero porque no le entra nada.
- Las cuatro ganancias del navegador (entradas, retornos y envíos, joystick, invertor) se callan además de golpe al dormir: si no, el valor de antes se colaba el fotograma que tarda en despertar el módulo.

- Un botón del secuenciador apretado antes de que carguen los worklets se perdía sin decirlo (30-dic-2026; `design/mono/boton_pronto.mjs`): ahora espera y se cumple al llegar.

## Mirado y sin fallos

- Los nombres y los rangos de cada mando, contra los parámetros y los mensajes de su worklet. Lo puesto antes de que haya sonido llega al nacer el nodo.
- Sesenta montajes al azar, cada uno en tres órdenes (mandos y luego pines; pines, quitarlos, mandos y pines; todo mezclado y con el sonido andando): los mismos valores finales y los mismos módulos despiertos.
- Los `stop()` de los módulos no los llama hoy nadie: el sonido no se cierra nunca con la página abierta. El de los amplificadores de entrada no suelta sus nodos; si algún día se llama, hay que arreglarlo.

## Sin comprobar

- Firefox (el guion no acabó: una vez por tiempo y otra porque se cerró el navegador) y WebKit, y el sonido de verdad en un altavoz.
