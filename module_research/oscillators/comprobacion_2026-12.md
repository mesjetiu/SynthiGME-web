# Los osciladores, comprobados cosa por cosa (diciembre de 2026)

Qué hace el de verdad, de qué página sale y qué hace el nuestro. Las páginas son las del PDF, en el repo de los manuales; los dos planos están afinados a vista.

- **C1**: plano D100-02 C1, el circuito (PDF 31). **W**: D100-02 W, los mandos (PDF 83). **MT**: texto del manual técnico de 1982 (PDF 3 a 5). En electrónica mandan estos.
- **CEM**: hoja de datos del CEM 3340, el chip que lleva. **HB**: Handbook, secc. 2 (PDF 22 a 25), el uso.
- **BEL**: manual del estudio de Radio Belgrado, otra máquina y con otro oscilador. De ahí venía casi todo lo que ha salido mal.
- **Veredicto**: *bien* ya estaba; ***arreglado*** se ha corregido ahora; *a nuestra manera* es distinto a sabiendas; *no consta*, los papeles no lo dicen.

Los números están en `utils/osciladorD100.js` (mandos) y `worklets/synthOscillator.worklet.js` (ondas). 1 unidad digital = 4 V.

## Frecuencia

| Qué | De dónde | El nuestro | Veredicto |
|---|---|---|---|
| Los doce son iguales | la misma placa, PC-02, en las doce ranuras (PDF 27) | sí | bien |
| El mando va de −12 a +12 V, diez vueltas, por 150K: 16 octavas, 1,6 por unidad | W; C1, R22 | sí | ***arreglado***: eran 10,5 octavas, a 0,95 unidades por octava (BEL) |
| Con el mando a 6 y en HI, 250 Hz | MT, PDF 5, corregido a mano sobre «mid-way» y 261 Hz | sí | ***arreglado***: daba 261 en 5. Con los valores del plano, a media vuelta no pasa de unos 206 |
| 1 V por un pin de 100K, una octava, en todo el recorrido | MT; CEM: error típico 0,05 % | exacta | ***arreglado***: fuera de ±2,5 V se torcía con un coeficiente inventado |
| LO cambia el condensador (1 a 10 nF) **y** la resistencia del ajuste (150K a 680K) | C1, C8/C9, R20/R21 | sí: de un ciclo cada 12 s a 57 Hz | ***arreglado***: era HI entre 10 |
| Suelo: con la suma a cero o por debajo ya no baja más. 0,8 Hz en HI, 0,08 en LO | CEM y C1 (cuenta abajo) | sí, y es de la suma: con el mando al mínimo, la tensión de la matriz lo levanta desde donde esté | ***arreglado***: el suelo se ponía al mando, antes de sumar |
| Techo del chip: 570 µA típicos, 71 kHz en HI y 7,1 en LO | CEM | LO sí; en HI manda la mitad de la frecuencia de muestreo | a nuestra manera: por encima no hay nada que oír |
| La tensión de control llega hasta unos 8,7 kHz | C1, C6 y R17 | sí | ***arreglado***: la frenaba un «deslizamiento térmico» de 5 y 20 ms |
| Recorte de la tensión de control | no hay ninguno en C1 | no hay | ***arreglado***: había un polinomio que no hacía nada en lo normal y cambiaba de signo muy arriba |
| Deriva con la temperatura | CEM: compensado, ±50 ppm típicos | ninguna | ***arreglado***: el interruptor de Ajustes no hacía nada, y se ha quitado. Las derivas de que se hablaba son de BEL |

Recorrido del mando, en Hz (sin tensión de fuera; en cursiva, por debajo del suelo):

| | 0 | 3 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|
| HI | *0,32* | 8,97 | 82,5 | 250 | 758 | 2297 | 6964 | 21112 |
| LO | *0,0009* | *0,024* | 0,22 | 0,68 | 2,05 | 6,2 | 18,9 | 57 |

La cuenta: `f = 3·I / (2·Vcc·C)`, con `I_REF` = 12 V / 1M5 = 8 µA y C = 1 nF, da 1000 Hz; el suelo es eso por `e^(−22·R17/R10)`, 1K82 y 5K62: 0,8 Hz. De
0,8 a 250 Hz hay 8,28 octavas; 1,6 las pone el mando (de 5 a 6) y el resto, 6,68 V, el ajuste VR3 por R20. En LO, el mismo ajuste por R21 da 1,47 V.

## Las ondas

| Qué | De dónde | El nuestro | Veredicto |
|---|---|---|---|
| Salida A, seno y sierra; salida B, pulso y triángulo; las dos con ganancia 1 | C1, IC 6 y 7, R28 y R32, las dos de 100K | sí | bien; la R32 de «300K» del código no existe |
| Niveles: seno 7,2 Vpp, sierra 8, triángulo 9,7, pulso 8,2 | cuentas sobre C1 y CEM | sí | ***arreglado***: eran 8, 6,2, 8,1 y 8,1. R42, del triángulo, está borrosa en el plano: se lee 24K |
| Los cuatro mandos de nivel son logarítmicos | W | sí, con la curva de los demás de la casa (a la mitad, un 9 %) | ***arreglado***: eran lineales. La curva exacta del potenciómetro no consta |
| Sumar ondas a tope no satura: 8,1 y 8,9 V de pico, y los sumadores llegan a unos 10 | C1 | no satura | bien: la «intermodulación» que se pensaba añadir no existe en esta máquina |
| El triángulo y el pulso se restan en parte; seno y sierra, también con su signo | C1: IC 7 da la vuelta una vez, IC 6 dos | sí | ***arreglado*** |
| La sierra sube | C1, CEM | sí | bien |
| La caída de la sierra coincide con el valle del seno | C1, CEM; en el dibujo de HB 22, con el pico | con el valle: en electrónica manda C1 | ***arreglado***: con el pico |

## Forma del seno

| Qué | De dónde | El nuestro | Veredicto |
|---|---|---|---|
| El triángulo sobreexcita un CA3080, que lo redondea: un seno con 1,35 % de distorsión | C1, IC 11 | sí | ***arreglado***: mezclaba un coseno puro y una curva a ojo |
| A los lados se deforma y se apaga; en los topes queda casi nada, y continua (±4 V) | C1; HB 22, fig. 3 | 6 mVpp en los topes; a 2,5 y 7,5, 0,8 Vpp | ***arreglado***: dejaba 0,5 Vpp |
| A la derecha, picos estrechos hacia arriba | HB 22, fig. 3 | sí | bien |

Comprobado por otro camino, porque la solución de antes nunca convenció: `node design/osciladores/seno.mjs` resuelve el circuito pieza a pieza, sin nada del código de la aplicación,
y lo compara con lo que suena. Es la misma curva en todo el recorrido; lo que se separan, 0,28 V como mucho, lo pone R42, que está borrosa y corre el centro
de 4,8 a 5,1. En el de verdad el seno más limpio tampoco cae justo en 5: el manual manda buscarlo de oído. **Lo que los papeles no pueden decir** es si el de Cuenca se calla tanto en los topes.

## Ancho del pulso

| Qué | De dónde | El nuestro | Veredicto |
|---|---|---|---|
| Cuadrada en 5,5; a 2,5 y a 8,5 desaparece, y de ahí a los topes solo hay continua | C1, W; HB 25, fig. 5, «no AC output» | sí | ***arreglado***: cuadrada en 5 y siempre con onda |
| 1 V por la matriz, un cuarto de ciclo | C1, R2 y R4; CEM | sí | ***arreglado***: era la mitad |
| La modulación pasa hasta 159 Hz | C1, C15 y R2 | sí | ***arreglado***: hasta 5 |

## Sincronismo

| Qué | De dónde | El nuestro | Veredicto |
|---|---|---|---|
| Cuentan los flancos, los dos: un condensador de 1 nF detrás de un recortador | C1, IC 2, D1, D2, C3 | sí | ***arreglado***: cruces por cero hacia arriba |
| El flanco **da la vuelta** al triángulo, no lo lleva a cero; el de subida solo si está bajando, y al revés | CEM; HB 22 a 24 | sí | ***arreglado***: ponía la fase a cero |
| Una señal floja, o un seno lento, no sincronizan | C1, CEM: necesita 1 V de salto | sí | ***arreglado*** |

## Lo que no consta, o se ha estimado

- **La curva de los potenciómetros LOG**, y el recorrido muerto de sus topes.
- **R42**, borrosa: con otro valor cambiaría el nivel del triángulo, y nada más.
- **El ruido y la fuga de señal** entre las cuatro ondas con los niveles a cero. Hoy, silencio.
- El suavizado de los mandos (32 ms) es de la aplicación, para que girarlos con el ratón no haga escalones.

## Los patches guardados antes

Al cargarlos se convierten (formato 3): cada mando se mueve a donde da la misma altura, el mismo nivel y el mismo ciclo que daba. Lo que no se puede conservar es lo que
dependía de los fallos: los sincronismos suenan distintos y la modulación de ancho es el doble de honda. Un oscilador en LO que pasaba de 57 Hz queda en HI, a su altura.

## Con qué se ha comprobado

`tests/worklets/osciladorD100.test.js` (los números de esta hoja), `synthOscillator*`, `tests/integration/knobOscillator`, `tests/state/migrations`, y los de audio en navegador
(`synthOscillator`, `oscillatorToOutput`, `frequencyCV`, `pwm`). En la aplicación, con pines: 250,3 Hz a 6; con el ancho a 2, solo continua; un patch viejo convertido suena
a su altura de antes. **Sin comprobar contra un Synthi de verdad**: todo sale de los papeles.
