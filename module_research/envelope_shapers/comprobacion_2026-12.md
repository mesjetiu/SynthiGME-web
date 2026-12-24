# Las envolventes, comprobadas (diciembre de 2026)

Las tres del panel 1, circuito por circuito. Las páginas son las del PDF, en el repo de los manuales; todo lo citado está allí afinado a vista.

- **C1**, **L1** y **W1** de D100-17 (PDF 47, 72 y 98): el generador, su placa y su cableado. **D100-08** (PDF 37 y 88): su VCA, la misma placa que la de los canales.
- **CEM**: la hoja del CEM 3310 (PDF 20). **HB**: Handbook, sección 3 (PDF 35 a 41).
- 1 unidad digital son 4 V. El circuito, resuelto aparte desde las piezas y comparado con lo que suena: `node design/envolventes/circuito.mjs`.

## De cada cosa

| Qué | El de verdad | De dónde sale | Qué hacía aquí | Ahora |
|---|---|---|---|---|
| **Entradas de tensión de Delay, Attack, Decay, Sustain y Release** (15 columnas del panel 6) | Se suman a su mando, voltio a voltio | C1, W1 | **nada**: los pines iban a un nodo a cero | ***funcionan*** |
| **Puerta de control** | Abre a 1,23 V y cierra a 0,94. Solo positiva | C1: R7, R8, R74 | 1 V, y también con tensión negativa | ***la de la placa*** |
| **Disparo por señal** (panel 5) | 0,22 µF, rectificador de media onda y 4,7 µF: pide un seno de 1,9 V de pico, y tarda unas décimas en soltar. Una tensión quieta no dispara | C1 | la onda cruda contra 1 V: con un sonido grave disparaba a cada vuelta | ***el detector*** |
| **Delay** | **En línea recta**: 1,66 s por división, hasta 15 s; por debajo de 0,6, nada. El mando va de −12 a +12 V | C1: R17, C5; W1 | exponencial, de 1 ms a 20 s | ***recto*** |
| **Un disparo más corto que el Delay** | En Triggered y en Hold no hace nada: al acabar, el biestable copia la puerta | C1; lo dice HB 39 | arrancaba igual | ***no arranca*** |
| **Un disparo durante el Release** | Pasa por el Delay, y ataca desde donde esté | C1 | se saltaba el Delay | ***pasa*** |
| **Botón GATE** | Directo al chip: ni Delay ni selector, y dura lo que el dedo | C1, W1 | pasaba por todo, y en Hold se quedaba | ***directo*** |
| **Attack, Decay y Release** | De 0 a +12 V. Cada división, ×2,75; el tiempo se dobla cada 0,82 V. Decay y Release: 1/e en 1,35 ms a 0, 215 ms a 5 y 20 s a 9,5. Attack, hasta el pico, de 1,3 ms a 21 s | C1, L1 (C12), CEM | ×2,69 por división | ***los del circuito*** |
| **La forma** | Un condensador: el Attack va hacia 6,5 V y se corta en 5; Decay y Release bajan en curva | CEM, «True RC» | rectas | ***curvas*** |
| **Sustain** | 1,7 V de envolvente por división: desde 6,2 está en lo más alto. Una tensión positiva lo **baja** | C1: IC11, R44, R45; W1: el mando va a −12 V | del 0 al 100 % en todo el mando | ***el de la placa*** |
| **El pico** | IC 17 multiplica por 2,47 y topa a 10,5 V: la punta sale recortada | C1 | 5 V | ***10,5 V*** |
| **Envelope Level** | 10K lineal entre la envolvente y su contraria: de −10,5 a +10,5 V | C1, W1 | ±5 V | ***±10,5 V*** |
| **VCA** | 9 dB por voltio de envolvente: el sonido sube y baja en decibelios | D100-08 | multiplicaba por la envolvente, en línea recta | ***decibelios*** |
| **Ganancia del VCA** | La del ajuste de fábrica (sierra a tope, hasta justo antes de recortar): 2,5; y detrás, el mando y ×2 | MT, ajuste de D100-08 | como mucho 1,5 V de pico a la salida, dijera lo que dijera la entrada | ***la del ajuste*** |
| **Signal Level** | 10K logarítmico, detrás del VCA. Tope en 10 V | D100-08 W1/2 | logarítmico, sin tope | ***con tope*** |
| **Gated F/R, Free Run y Triggered** | Se sueltan solos cuando la caída baja a 1,65 veces el Sustain. El Sustain dice de dónde sale el Release | C1: IC 18 | el Sustain no contaba, ponía «inactivo» | ***cuenta*** |
| **Hold** | Se queda hasta que se mueve el selector | C1; HB 39 | igual | igual |
| **Piloto** | Cuelga de la puerta del chip: apagado en el Delay **y en el Release** | C1: TR2 | encendido en el Release | ***apagado*** |

Free Run con todo al mínimo da 113 ciclos por segundo. El Handbook dice 250, pero es de la máquina anterior, con cuatro tramos de 1 ms.

## Lo que se ha quitado

- Que el OSC encendiera el piloto a mano: lo enciende solo el circuito, también con el botón de otro aparato.
- `ui/envelopeShaper.js`: no lo usaba nadie.
- Los «(inactivo)» de los rótulos de Sustain y Release: ninguno lo es. Los rótulos dicen ahora los voltios del mando y el tiempo que de verdad sale (`utils/envolventeD100.js`).

## Lo que cuesta

En un PC, 4 µs por bloque en reposo y 13 repitiendo con señal; 31 con las ocho tomas enchufadas (hay 2.667). Todos juntos, y con el procesador frenado, en `../../design/coste/LEEME.md`.

## Lo que no consta o no se ha puesto

- **El Delay mínimo.** En el plano es la resta de dos topes de operacional y no se puede saber. HB dice 1 ms de cada tramo, pero también que el pulso de Key del generador aleatorio las dispara,
  y ese pulso dura 0,36 ms (`module_research/random_voltage/comprobacion_2026-12.md`). Se ha puesto 0,1 ms.
- **Los tres ajustes de la placa** (VR1, el sustain de los modos que se cierran solos; VR2, los tiempos; VR3, cuándo se da el ciclo por acabado): se han tomado a la mitad. VR2 mueve los tiempos un 12 % a cada lado.
- **El borne de R71**, que el plano no rotula. Se ha tomado 0 V: con otra cosa los modos que se cierran solos no se cerrarían.
- El acoplo del disparo por señal se ha calculado con un pin de 100K; con otro cambia de frecuencia, y aquí no.
- Con una tensión muy negativa en Sustain (más de 3,5 V con el mando a tope), los modos que se cierran solos se quedan abiertos. Sale del plano.
- **`ENVELOPESHAPERS_NOTEBOOKLM_MANUALES.txt` y `piloto led lógica.txt`**, de aquí al lado, son anteriores y se equivocan (tiempos, piloto, «<3 V»): manda esta hoja.

## Para los que siguen

- **El disparo y MIDI**: el botón GATE no se puede asignar a una nota, así que no se queda colgado al desenchufar. Las teclas sí, y eso ya se arregló en los teclados.
- **R6 a R10**: el diodo en paralelo con el operacional que suma mando y matriz corta por un lado a unos −0,5 V. Aquí está en Attack, Decay, Release y Sustain; mirar si lo hay en cada nudo de control.
- La curva de los tiempos del CEM 3310 es de 60 mV por década con la resistencia y el condensador de fuera; lo demás sale del divisor 12K/270.
