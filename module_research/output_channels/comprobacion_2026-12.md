# Los canales de salida, comprobados (diciembre de 2026)

De la columna de la matriz a los altavoces. Las páginas son las del PDF, en el repo de los manuales; todo lo citado está allí afinado a vista.

- **C1** y **W1** de D100-08 (PDF 37, 87 y 88): VCA, filtro y salida. **D100-20** C1 y W1 (PDF 50 y 99): panorama. **D100-13** C1 y W1 (PDF 42 y 94): medidores.
- **MT**: el texto del manual técnico de 1982. **HB**: Handbook. **BEL**: el manual de Belgrado, otra máquina; solo donde se dice.
- 1 unidad digital son 4 V. El circuito, resuelto aparte y comparado con lo que suena: `node design/salidas/circuito.mjs`.

## De cada cosa

| Qué | El de verdad | De dónde sale | Qué hacía aquí | Ahora |
|---|---|---|---|---|
| **Fader** | Es una tensión, de −12 a 0 V; no lleva audio | W1 | igual | igual |
| **Curva del VCA** | 9 dB por voltio: 36K/1K delante de un chip de 3 mV/dB | C1 y la hoja del CEM 3330 | 10 | ***9*** |
| **Tensión de control positiva** | Sigue la misma recta hasta el tope de IC 9, unos +9 V | C1 | se aplastaba desde 0 V y no pasaba de +3 | ***recta*** |
| **Fader abajo** | −108 dB, y una tensión positiva por la matriz lo abre. No hay corte | C1, W1 | cortaba, dijera lo que dijera la matriz | ***abre*** |
| **Rapidez del control** | 4,8 kHz (100K con 330p): con un control de audio hay modulación de amplitud | C1; HB 54 la cuenta como uso | 5 ms: no la había | ***33 µs*** |
| **Ganancia a tope de fader** | La que pone el ajuste de fábrica: 0,90 si se hizo a 50 Hz, 1,10 si a 1 kHz | MT, ajuste de D100-08, y C1 | 1 | ***0,9*** |
| **Vuelta a la matriz** | Detrás del VCA; delante del filtro y del interruptor; con su continua | W1 | igual | igual |
| **Filtro** | Dos RC en T (2K7, 47n) y un mando de 10K con el cursor **a masa**: a la izquierda paso bajo, a la derecha paso alto | C1, W1, y la placa 32/13 de EMS, que es la misma | otro circuito: a la derecha **subía** los agudos y dejaba los graves | ***rehecho***, abajo |
| **Interruptor** | Pone a masa el nudo de después del filtro | W1 | igual | igual |
| **Acoplos** | C10 delante del filtro y C14 a la salida: pocos hercios | C1 | uno solo, a 1 Hz | ***los dos*** |
| **Topes** | IC 5, unos ±10,5 V; IC 6 y los del panorama, unos ±10 V | C1; las cifras, de las hojas de los integrados | bien puestos, con una ganancia de 0,58 que no era | ***los del integrado tal cual*** |
| **Panorama** | Cada lado, 10K + medio mando de 10K a 33K: ×1,1 en su extremo, ×0,825 en los dos en el centro | D100-20 | igual potencia: 1 y 0,71 | ***la de la placa*** |
| **Medidor, Signal** | Un condensador y un diodo apoyan la onda en 0 V, y la aguja da la media. A fondo, un seno de 2,7 V p-p. La continua no la mueve | D100-13; la carga, de la sensibilidad que da BEL | media rectificada, a fondo 4 V; se movía con la continua | ***el de la placa*** |
| **Medidor, Control** | A fondo, ±2,5 V: la escala de ±5 no son voltios, son medios voltios | D100-13 (4K7 y 1 mA); BEL dice lo mismo | ±4 V, y el tooltip decía otra cosa | ***±2,5 V*** |

El filtro, en dB, de IC 5 a IC 6 (el worklet se aparta menos de 0,1 hasta 2,5 kHz; en el paso bajo extremo, −2,9 a 10 kHz, donde ya van −30):

| Mando | 50 Hz | 200 | 700 | 1 k | 2,5 k | 10 k |
|---|---|---|---|---|---|---|
| −5 | 3,8 | 3,4 | −0,3 | −2,6 | −11 | −31 |
| 0 | 2,2 | 2,0 | 0,9 | 0,4 | −0,6 | −1,8 |
| +5 | −24 | −12 | −4,1 | −2,8 | −1,4 | −1,1 |

## Una salida enchufada en sí misma

R5 dejó dicho que con un pin verde no debía clavarse, porque de la matriz a IC 5 la ganancia sería 0,58. **No lo es**: ese número salía de suponer la célula del VCA a
ganancia fija, y la pone el ajuste (*FADER CAL*). Con 0,9 y el pin verde (×1,47) el lazo da 1,32: a tope de fader **se clava en continua y se calla también en el de
verdad**. Bajándolo 2,4 dB (a 9,7 con la respuesta del aparato, a 7,5 con la lineal de Ajustes) o con un pin blanco, no.

## Lo que se ha quitado

- La casilla «Debug: filter bypass» de Ajustes y de Electron, y toda la ruta de rodeo del filtro: en los canales la casilla «Filter bypass» solo escribía en la consola. Se queda
  para los ruidos, donde sí cuenta (R7 decidirá).
- `outputRouter.js` (los dos): no los usaba nadie.
- Cambiar la respuesta del fader en Ajustes ya no espera a que se mueva el fader.

## Lo que cuesta

Por canal, un worklet donde había dos, o tres con control. En total, al arrancar: 13 worklets donde había 21, y 48 ganancias y 4 `WaveShaper` menos. En un PC, 2,6 µs por canal y bloque
(hay 2.667), frente a 1,5 antes sin control y 12 con él. Un canal sin nada enchufado no calcula. Todos juntos, y con el procesador frenado, en `../../design/coste/LEEME.md`.

## Lo que no consta o no se ha puesto

- A qué frecuencia se hizo el ajuste. Se ha tomado la baja, 50 Hz: da 0,9.
- Los dos hilos de la salida de grupo salen al revés que los de la individual (D100-20). Aquí **no** se invierte: solo se notaría mezclando las dos fuera.
- El plano no dice qué aparato es el medidor. Sus 1.100 Ω salen de la sensibilidad de BEL.
- La carga del fader sobre su suma (1,3 dB a medio recorrido), el acoplo del panorama (0,6 Hz) y lo que se cuela del control al audio.
- `voltimetro_notebooklm.txt`, de aquí al lado, es anterior y se equivoca en las escalas: manda esta hoja.

## Para los siguientes

- **R2, los formadores**: el VCA es esta misma placa. Lo que vale: 9 dB por voltio sin codo, el control a 4,8 kHz, sin inversión de polaridad e IC 5 a ±10,5 V. Lo que no: el nivel es
  LOG, y no lleva filtro ni C10; IC 6 sí, con su ×2. `Tope` y la cuenta del control, en `outputChannel.worklet.js`, sirven tal cual.
- **R4b, los canales sin programa nativo**: cada canal da `outputNode` (la salida individual, acoplada, ±1) y `postVcaNode` (con su continua); los grupos, `stereoBuses.A` y `.B`, `outputL` y `outputR`, ya
  recortados. Son las 8 + 4 salidas del aparato. `forcePhysicalChannels` solo rehace `channelGains`: el worklet del canal no se toca.
- **R9, los voltímetros**: hechos aquí, con su placa. Queda el resto de R9.

## Con qué se ha comprobado

`tests/worklets/outputChannel.worklet` (el worklet contra el circuito), `tests/core/engine`, `tests/ui/voltmeter`, y en Chromium `tests/audio/integration/outputChannel`. Con la
aplicación entera, y antes contra después: `node design/salidas/medir.mjs docs`.
