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
