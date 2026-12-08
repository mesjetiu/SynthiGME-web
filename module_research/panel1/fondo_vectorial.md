# Panel 1: fondo vectorial (diciembre 2026)

Notas del paso 1.4 de la hoja de ruta (el último de los cuatro vectoriales).
Mismo método que el 7, el 2 y el 4 (`module_research/panel4/fondo_vectorial.md`).
**Hecho el 8-dic**: el dibujo lo genera `design/panels/Panel1/generar_panel1.py`
y la web lo usa en línea. Las medidas definitivas están en el generador; aquí,
cómo se sacaron y lo que se decidió.

Todas las medidas, en px del panel (760 = ancho de
`design/panels/Panel1/panel_1.jpg`, 2584 px: 3,4 px de foto por px).

## Qué pinta la web y qué no

Capturada la web sin fondo: pinta los **mandos** con su escala transparente,
el **selector de modo** de cada envolvente (capuchón amarillo con su ▲), los
**pulsadores de gate** y los **LEDs**. Todo tiene widget: no hacen falta
mandos inertes.

El fondo lleva: la placa «Electronic Music Studios (London) Ltd.», marcos,
barras de título, rótulos, ▼, flechas, los rótulos y puntos del selector de
modo, GATE, el símbolo de envolvente sobre ENVELOPE LEVEL, los −/+ y los
rótulos pequeños (LOW PASS/RESONATOR/OSC., Low pass / High pass, Osc., DRY,
REVERB, ECHO).

## Tipos de letra

| Dónde | Letra |
|---|---|
| Electronic Music Studios (London) Ltd. | Microgramma Medium (con minúsculas), engordada 0,5 |
| Barras (FILTER n, ENVELOPE SHAPER n, RING MODULATOR n, REVERBERATION 1, ECHO A.D.L.) | Microgramma Bold calada |
| Rótulos de los mandos | Microgramma Medium engordada 0,32, como el 2 y el 4 |
| ENVELOPE LEVEL, y DELAY y FEEDBACK del eco | Medium **sin engordar**: en la foto son más finos |
| Rótulos pequeños y los del selector de modo | Microgramma Medium (algo engordada los del selector, GATE y DRY/REVERB/ECHO) |

Las proporciones de la placa (o/x 1,41, E/cap 1,07) son las de la
Microgramma Extended; de grueso, la Medium (la Bold quedaba pesada al
mezclarla con la foto).

## La foto no está a escuadra

Está girada ~0,4° (la línea de arriba baja de 49,9 a 54,5 de izquierda a
derecha) y además algo deformada: no todas las líneas tienen la misma
pendiente (la de encima de la fila de abajo sube, las demás bajan; la vertical
derecha se inclina al revés que las otras). Los mandos del blueprint siguen la
foto (las cajas se midieron módulo a módulo).

**Decisión:** cada línea del marco va por **su recta ajustada** en la foto
(y = a + b·x, o x = a + b·y; mediana de franjas de 10 px, sin los puntos que
pisan una barra o un rótulo; desviación típica 0,02–0,25 px), y las esquinas
en sus cruces. Así cada rótulo y cada mando quedan a la distancia de su marco
que tienen en la foto. Con líneas a escuadra por la media (como el 4, donde
el trapecio era menor) la distancia barra–marco variaba hasta 2,3 px de un
lado al otro del panel. Las líneas miden ~1,05 px (no 2 como en el 4): van
a 1.

La placa de arriba está girada igual (pendiente 0,00625): se dibuja recta y
se lleva a la foto con esa pendiente; las palabras van cada una con su base
medida.

## Medidas

### Placa

Recuadro de 2 px: líneas en y 11,32 y 39,47 (en x 211), de x 24,75 a 397,4;
los dos extremos macizos (24,75–33,45 y 388,1–397,4). Palabras (x0–x1):
Electronic 44,18–129,76; Music 140,35–186,53; Studios 197,12–258,29;
(London) 268,0–340,94; Ltd. 349,47–379,18. Mayúscula de 7,6.

### Marcos (rectas ajustadas)

| Línea | Recta |
|---|---|
| arriba | y = 49,28 + 0,00706·x |
| filtros / envolventes | y = 338,01 + 0,00398·x |
| envolvente 1 / 2 | y = 440,25 + 0,00360·x |
| envolvente 2 / 3 | y = 543,17 + 0,00305·x |
| envolvente 3 / fila de abajo | y = 648,43 − 0,00233·x |
| abajo | y = 747,74 + 0,00251·x |
| izquierda | x = 7,38 − 0,00483·y |
| derecha | x = 753,82 + 0,00158·y |
| entre filtros (7) | x ≈ 100,5 / 193,9 / 287,3 / 381,1 / 474,7 / 567,3 / 660,7 − 0,003…0,007·y |
| fila de abajo (4) | x ≈ 115,5 / 222,2 / 325,9 / 475,3 ∓ 0,002…0,005·y |

### Barras

Detectadas como filas y columnas con más del 50 % de oscuro; las letras
caladas, como tinta clara dentro. Varias están gastadas (FILTER 2, 3, 5 y 6,
RING MODULATOR 3, REVERBERATION 1): el rótulo se toma de las limpias (FILTER 7
y 8) y se repite igual en todas. Las de los filtros miden 54,4 × 6,0; FILTER
va de +6,0 a +38,35 de su borde y la cifra empieza en +43,3. Las demás, con
sus palabras medidas una a una (en el generador).

### Rótulos de los mandos

Cada palabra con su tinta medida (medidor de umbral relativo: mediana de la
ventana − 55), a altura de mayúscula 3,9. FREQUENCY mide 54,4 en los ocho
filtros; RESPONSE 46,2; LEVEL 27,1.

### Adornos de los mandos

Dos tipos: **con flechas** (▼ y una flecha a cada lado: Frequency, Response,
Delay…Release, Envelope Level, y el Mix de la reverb y del eco; 36 mandos) y
**solo ▼** (Level de los filtros, Signal Level, los tres Level de los
moduladores, Level de la reverb, y Delay, Feedback y Level del eco; 18).

Plantillas promediadas de cada parte (▼, flecha izquierda, flecha derecha)
alineando todos los mandos del tipo por correlación (dos pasadas: contra el
primero y contra la mediana). Los desplazamientos de cada mando son de
≤ 1,1 px (los centros del blueprint ya se calibraron con el ▼). Se dibuja una
pieza y se pone con `<use>` en cada mando con su desplazamiento.

- **▼**: ajuste de un triángulo desenfocado a la plantilla: 7,1 de ancho, de
  −38,83 a −32,58, en x +0,06. El de los «solo ▼» sale igual (0,3 px más
  abajo: se pone la misma pieza con ese desfase).
- **Flechas**: el modelo del panel 4 (tallo Bézier cuadrático y punta cóncava),
  ajustado por Nelder-Mead a la plantilla con el fondo quitado (cierre gris,
  para que no pese la falda del mando). **No son las del 4**: casi rectas
  (pero curvas, la cola más empinada) y con la **punta corta**, ~3,7 px y
  ~0,9 de semiancho, no 8. Izquierda: cola (−35,77; 11,97), control
  (−33,68; 18,64), vértice (−28,06; 25,4), eje 53,1°; derecha: (35,62; 11,86),
  (33,48; 18,43), (27,58; 25,41), 128,4°. Tallo de 0,55 (el perfil del tallo
  tiene el 63 % del contraste de la punta: es más fino que el desenfoque).
- FILTER 5 tiene la serigrafía gastada (▼ casi borrado): su ▼ va donde el de
  sus vecinos.

### Envolventes

Medido en la 1 y puesto con `<use>` en las tres (centrado en el selector de
modo, o en el mando de Envelope Level):

- Modos: GATED (arriba) 44,0–60,5, base 361,5; FREE 21,0–33,5 / RUN
  21,0–29,5 (bases 365,8 y 369,5); TRIGGERED 72,9–102,7; GATED (izquierda)
  10,4–27,1 / F/R 10,4–20,5 (377,7 y 381,4); HOLD 84,4–98,3. Puntos de
  1,5 px junto a cada uno. Mayúscula de 2,3.
- GATE 73,5–84,7, base 435,2 (la E la tapa el pulsador, como en la foto).
- Símbolo de envolvente: ataque curvo de (604,9; 350,2) al pico
  (611,7; 343,05), caída a (614,1; 346,2), sostenido hasta (618,1; 347,1) y
  liberación a (620,3; 350,3); trazo de 0,55.
- − de 588,6 a 594,6 en y 429,2; + centrado en (635,2; 429,8), 5,6 de brazo.

### Fila de abajo

DRY 337,3–348,0 y REVERB 383,0–405,1 bajo el Mix de la reverb; DRY
551,6–562,3 y ECHO 596,6–611,6 bajo el del eco (base 740,6, mayúscula 2,3).
El − y el + del Delay del eco, a los lados de su ▼.

## Lo que no se dibuja

- El LED de cada envolvente y su bisel, el pulsador de gate y el ▲ del
  selector de modo: los pinta la web.
- El marco oscuro del mueble alrededor del panel (como en el 2 y el 4).

## Cómo se comprobó

Render con Chrome headless y las fuentes de la web, y mezcla foto/dibujo
zona a zona a 5×–10× (las flechas, a 10×). La referencia visual del panel 1
se regeneró; los demás paneles salen idénticos.
