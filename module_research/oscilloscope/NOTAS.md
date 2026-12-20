# Osciloscopio Gould OS300 — notas de investigación

> Panel 2. Investigado el 20-dic-2026 para sustituir los mandos provisionales
> (TIME, AMP, LEVEL, Y-T/X-Y) por los del aparato y reconstruir su
> funcionamiento. Fuente: su manual de servicio (Fig. 4, amplificador Y;
> Fig. 5, disparo y base de tiempos; listas de componentes), en el repo privado
> `SynthiGME-investigacion`, donde están también las fotos del aparato de frente
> (`fotos/gould_os300/`).
>
> **Estado: hecho el 20-dic-2026**, como dice «Diseño». Lo que quedó fuera, al
> final.

Valores: **(M)** lo dice el manual, **(C)** calculado con el esquema y sus
valores, **(E)** estimado.

## Qué aparato es

Osciloscopio comercial de 20 MHz, pantalla de 10 × 8 cm, dos canales iguales y
un solo haz que se reparte entre los dos.

## Vertical

- VOLTS/CM: 2 mV a 10 V en 1-2-5, **12 posiciones** (M). VAR SENS: a tope a la
  derecha = CAL; a la izquierda reduce la ganancia más de 2,5 veces (M).
- Entrada de 1 MΩ ‖ 28 pF (M). AC: C105 0,1 µF con 1 MΩ, corte 1,6 Hz (C). GND
  pone a masa el amplificador, no la entrada. DC, directo.
- INV invierte CH2, pero **no** el disparo tomado de CH2 (el conmutador S301 va
  después de la toma) (M).
- Posición: se suma después de la toma de disparo, así que mover el trazo no
  cambia el disparo. Recorrido ±10 cm (C, aprox.: R365 4k7 a +11 V, R368/369 7k5,
  señal de 65 mV/cm por lado sobre R366/367 3k3).
- MODE: X-Y, CH1, Dual, CH2, Add (M).
  - **Dual**: alternado (un canal por barrido) de 0,5 µs a 0,2 ms/cm; troceado a
    500 kHz (los dos a la vez) de 0,5 ms a 0,2 s/cm (M).
  - **Add**: suma las señales *y las posiciones* (las corrientes de posición
    entran antes de los diodos del conmutador) (C).
  - **X-Y**: CH1 = X, CH2 = Y; el haz, siempre encendido; la posición de CH1 no
    hace nada, la X se mueve con ◄►; ×10 no hace nada (M).

## Base de tiempos

- TIME/CM: 0,2 s a 0,5 µs en 1-2-5, **18 posiciones** (M). VAR SWEEP: a tope a la
  derecha = CAL; a la izquierda, unas 3 veces más lento (M).
- Longitud del barrido: **11,7 cm** (C: rampa de 140 V por lado a 12 V/cm). Se
  ven 10; el resto cae fuera por la derecha.
- La rampa va de 0 a 3,57 V (C: R521 1k, R519 3k9 a −11 V, Vbe de TR503).
- Espera (hold-off): R518 22k con C502 1000 pF, más C501 0,22 µF de 0,5 ms/cm
  para abajo. Se carga a ~3,0 V y descarga hacia −11 V: 0,24·RC →
  **5,3 µs** en los rangos rápidos y **1,2 ms** en los lentos (C).
- MAG ×10 amplía alrededor del centro de la pantalla: la traza mide 117 cm y se
  recorre con ◄► (M). Recorrido de ◄► ±7 cm antes de ampliar (E: lo justo para
  llegar a los dos extremos).

## Disparo

Schmitt → biestable → rampa → fin de rampa → reposición → espera → armado.

- **Fuente** (S502 «CH1», S503 «CH2»; cableado leído en la Fig. 5):

  | CH1 | CH2 | Fuente |
  |---|---|---|
  | fuera o dentro | fuera | CH1 |
  | fuera | dentro | CH2 |
  | dentro | dentro | EXT (nada enchufado en el Synthi: sin señal) |

- **Acoplo** (S504 «AC», S505 «DC»): AC dentro mete C603/C604 (2,2 µF con 10k:
  7,2 Hz) (C). AC fuera, directo. El botón DC **solo** no está en el camino de la
  señal: nada más cuenta junto con AC, y entonces es **TV**.
- **TV**: separador de sincronismos. Amplifica las puntas positivas contra un
  detector de pico (R613 68k, C608 sin valor en la lista); de 100 µs/cm para abajo
  C609 0,1 µF integra los impulsos (~0,27 ms, C) para quedarse con el cuadro.
- **LEVEL**: alcance **±3,6 cm** (C: mando R270 4k7, R605/607 2k2, R604 4k7,
  0,59 mA de cola, 130 mV/cm diferenciales). En los extremos la señal no llega y
  corre libre.
- Histéresis del Schmitt: **1,7 mm** en total (C: R623 270k); cuadra con los 2 mm
  de sensibilidad de la especificación (M).
- Pendiente: fuera = +, dentro = −.
- **BRIGHT LINE**: fuera = ON. Sin flancos durante **50 ms** (M: 20 Hz; C: C618
  0,047 µF con R627 680k + R626 1M da de 33 a 80 ms) la base de tiempos corre libre al
  acabar cada espera. Con OFF (dentro) y sin disparo no hay trazo.
- La toma es posterior al preamplificador: VOLTS/CM y VAR SENS sí cambian el
  disparo.

## Otros

INTENSITY lleva el interruptor (0 = apagado, con el LED POWER ON). TRACE ROTATE y
BAL son ajustes de destornillador; CAL 1 V y los BNC no se usan en el Synthi: se
quedan dibujados. Si los botones se enclavan entre sí no lo dice el manual; en la
web, cada uno por su cuenta.

## En el Synthi

- Serigrafía: panel 5, columnas 57 «Y1» y 58 «Y2 [X]»; panel 6, 63 y 64 con los
  mismos nombres (las mismas entradas, duplicadas).
- **Y2 [X] → CH1 (X)** y **Y1 → CH2 (Y)**: es lo único que cuadra la [X] de la
  matriz con los rótulos «CH1 (X)» y «CH2 (Y)» del Gould. No lo confirma ningún
  plano: que en la config sea fácil de cruzar.
- La columna es un nudo pasivo contra 1 MΩ, no un sumador: con
  G = 100k/R de cada pin, `V = Σ(Vi·Gi) / (ΣGi + 0,1)`. Un pin enseña el voltaje
  de la fuente; dos, la media ponderada. Sustituye al `inputSensitivity` 0,027.
- 1,0 digital = 4 V.

## Mandos: medidas para la web

Vistos de frente en las fotos. Caquis, con faldón estriado y tapa lisa más clara.
Los de VOLTS/CM, TIME/CM y MODE llevan aleta a los dos lados; la que apunta tiene
una marca clara. Los botones, grises y cuadrados: **dentro = más hundidos**. El
deslizante, cursor estriado que corre por una ranura con un testigo blanco.

- VOLTS/CM: 12 posiciones cada 30°, de −165° (10 V) a +165° (2 mV).
- TIME/CM: 18 posiciones cada 15°, de −127,5° (0,2 s) a +127,5° (0,5 µs): **la
  escala del dibujo hay que regularizarla**; en la foto de frente se lee entera.
- Trig Level lleva ▶ y ◀ junto a − y +; en el dibujo del fondo falta la segunda.
- Centros en px del panel: los de `design/panels/Panel2/generar_panel2.py`
  (`osciloscopio()`), igualando la altura de las parejas.

## Diseño

- **Worklet** (`worklets/scopeCapture.worklet.js`, procesador `scope-capture`):
  toda la electrónica. Guarda las señales en cm en un anillo, va ~9 muestras por
  detrás (sinc de 16 puntos con ventana de Blackman) y lleva la máquina de barrido
  en **tiempo continuo**: ARMADO → BARRIDO → ESPERA. Los cruces del disparo se
  afinan por bisección sobre la señal interpolada, o el trazo tiembla en rangos
  rápidos.
  - Puntos: con más de 100 muestras/cm, mínimo y máximo por 1/100 cm; con menos
    de 40, interpolados cada 1/40 cm, sin bajar de 1/16 de muestra.
  - A 0,5 µs/cm hay decenas de miles de barridos por segundo: todos cuentan para el
    estado, pero se dibujan pocos (6) por fotograma, repartidos **por canal** (en
    alternado, si no, saldría siempre el mismo).
  - Con ×10, solo la parte que se ve.
  - X-Y: entre 1 y 8 puntos por muestra según la distancia.
  - Manda a ~60 Hz los trazos (x, y en cm, canal) y solo si hay algo.
- **Pantalla** (`ui/oscilloscopeDisplay.js`): solo el tubo. Lienzo transparente
  sobre la retícula (10 × 8 divisiones de 17,1 px, centro 251,0; 131,8),
  persistencia de ~90 ms, halo con dos trazos (sin `shadowBlur`), más tenue donde
  el haz corre más, INTENSITY y FOCUS. Sin nada que dibujar, sin
  `requestAnimationFrame`. Sin señal o antes de arrancar el audio, una función
  pura da las líneas quietas, que responden a los mandos.
- **Mandos vivos** (23): posiciones ×2, ◄►, VAR SENS ×2, TRIG LEVEL, VAR SWEEP,
  INTENSITY, FOCUS; selectores MODE, VOLTS/CM ×2, TIME/CM; botones INV, BRIGHT
  LINE, CH1, CH2, AC, DC, ±, MAG; deslizantes AC/Gnd/DC ×2. Más el LED.
- **De fábrica**: VOLTS/CM 2 V, Dual, Y1 (CH2) a +2 cm y Y2 (CH1) a −2 cm,
  2 ms/cm, VAR en CAL, disparo por CH2, DC, +, Bright Line ON, ×1, entradas en DC,
  LEVEL y FOCUS al centro.

## Lo que no está

- **Dibujados, sin función**. Ninguno es imposible; no se han hecho:
  - Trace Rotate y los dos Bal: ajustes de destornillador, para enderezar la línea
    y para que no salte al cambiar VOLTS/CM. En un aparato ajustado no se tocan.
  - BNC de CH1 y CH2: entradas para un cable. La señal de las matrices ya llega a
    esos canales.
  - Ext Trig: los botones lo eligen (CH1 y CH2 metidos), pero no hay nada enchufado
    y el disparo espera. Se podría dar a elegir qué señal entra.
  - Cal 1V: salida de una cuadrada de 1 V y ~1 kHz para comprobar las escalas. Haría
    falta poder llevarla con un cable a CH1 o CH2.
- **Estimado (E)**, por afinar si algún día se tiene el aparato delante: el
  recorrido de ◄►, los detalles del separador de TV, la persistencia y el
  desenfoque.
- **Enclavamiento de los botones**: el manual no dice que unos suelten a otros; en
  la web son independientes.
- **De qué columna a qué canal** (Y1 → CH2, Y2 [X] → CH1) lo dicen los rótulos, no
  un plano. Se cruza en `inputs`, en `oscilloscope.config.js`.
- **De lejos, el haz no se mueve**: la vista general enseña una foto del panel. Por
  hacer, con todo lo demás que se mueve: `design/zoom-general/ESTUDIO.md`, último
  encargo.
- **Las páginas usadas del manual** (PDF 6-16 y 24-31) están leídas a vista pero sin
  transcribir aún en `SynthiGME-investigacion` (`transcripciones/`).

## Comprobado en el navegador (20-dic)

Con osciladores del panel 3 y pines grises: un seno de 261 Hz, 1,9 cm de período a
2 ms/cm y 3,7 V de pico (4 V menos lo que se lleva el divisor de 100k contra 1 MΩ);
la cuadrada con su caída en AC a pocos hercios; disparo por bajada con nivel; X-Y;
×10. El worklet gasta entre el 0,3 y el 2,5 % de un núcleo; lo peor,
Dual alternado a 0,2 ms/cm.
