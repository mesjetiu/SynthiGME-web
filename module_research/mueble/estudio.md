# El mueble del Synthi 100 en la interfaz — estudio (12-dic-2026)

Carlos, 12-dic-2026, al pasar el álbum de fotos del Synthi del GME: la interfaz
de los paneles está bien, pero la vista general debería ser **el instrumento
entero con su mueble**; los paneles de abajo, **en perspectiva**, como el
pupitre que son, y **verticales al abrirse como PiP** para trabajar con ellos.
Y que las propias PiP lleven marco. Lo deja como estudio.

Estado: **estudio y maqueta**. La app no se ha tocado.

- Maqueta: `design/mueble/maqueta/index.html` (servirla con cualquier servidor
  estático desde esa carpeta). Las capturas de los paneles las saca
  `design/mueble/capturar_paneles.js` de la web compilada (`docs/`).
- Fotos de referencia, reducidas a 1600 px: `fotos/` (19, del álbum «Synthi 100
  paneles»). Los originales a 4000 px, fuera del repo.
- Capturas de la maqueta: `maqueta/`.

## Qué es el mueble (lo que dicen las fotos)

![conjunto](fotos/00_conjunto.jpg)

De arriba abajo:

1. **Tapa** de madera, fina (unos 3–4 cm), rojiza oscura (teca o similar,
   barnizada). Encima, en el GME, el osciloscopio Gould y una caja suelta: no
   son del mueble.
2. **Armario de los cuatro paneles verticales** (1 a 4). Los costados son
   madera maciza con el canto redondeado, que baja curvándose hasta el
   pupitre (`fotos/03`, `fotos/07`). Cada panel va metido en un marco negro:
   una franja negra arriba y un **riel negro** abajo. Entre panel y panel, un
   **separador madera – canal de aluminio negro – madera**, con tornillos en
   el canal. Los paneles quedan un poco hundidos respecto a la madera.
3. **Regleta de conectores**, en un hueco oscuro bajo el riel, con placas
   crema y rótulos como los de los paneles. Debajo de cada panel:
   - bajo el 1: **PAN OUTPUTS** (canales 1–4 y 5–8, izquierda y derecha: 4
     XLR) e **INDIVIDUAL CHANNEL OUTPUTS** (8 XLR) (`fotos/12`, `fotos/17`);
   - bajo el 2: **EXTERNAL TREATMENT DEVICES**, *send to device* 1–4 y
     *return from device* 1–4 (`fotos/08`, `fotos/15`);
   - bajo el 3: **INPUT AMPLIFIERS** 1–8 y **MIC AMP** 1–2 (`fotos/05`,
     `fotos/06`);
   - bajo el 4: **OPTION** 1–2, **CONTROL PATCHBOARD** (inputs y outputs, dos
     peines), **DOUBLE KEYBOARD** (conector de la caja de teclados), **PANEL
     LIGHTS** y **MAINS** (power con llave, fusible 5 A, supply)
     (`fotos/13`, `fotos/18`).
   Los separadores de madera del armario siguen bajando por la regleta.
4. **Pupitre**, inclinado hacia quien toca: **matriz de audio (5)**, una zona
   de **cuero negro** con una **bandeja** (canal hondo) al fondo, **matriz de
   control (6)** y el **panel 7** a la derecha, separado por otro listón. Los
   costados de madera bajan por los lados.
5. **Reposabrazos** negro acolchado de lado a lado, y debajo el **cajón del
   teclado doble** (se ven las teclas al pie de `fotos/00`).

Medidas que da EMS (folleto de 1977, `1977_synthi_100_sch`, pág. 5 del PDF, en
el repo hermano): **79 in de largo × 37½ in de fondo; 33 in de alto el mueble y
30 in del suelo a su base** (200,7 × 95,3 × 83,8 cm; 76,2 cm de pie). La
nominación de Engineers Australia (2016, el de Melbourne) redondea a «2 m de
largo, 1 m de fondo y más de 1,5 m de alto» (con el pie).

### Proporciones estimadas (en px de la web: un panel = 760)

Medidas sobre `fotos/00`, que está hecha de frente pero de cerca: valen para
la maqueta, **no para el dibujo definitivo**.

| Pieza | Estimado | Nota |
|---|---|---|
| Costado (cara frontal) | 57 | 7–8 % del panel |
| Separador entre paneles | 80 (22 + 36 + 22) | entre el 9 % y el 12 % según el lado de la foto: perspectiva |
| Tapa | 34 | |
| Franja negra sobre los paneles / riel bajo ellos | 46 / 44 | |
| Regleta de conectores (alto visible) | 176 | |
| Ancho total | 3394 | 4 × 760 + 3 × 80 + 2 × 57 |

Si los 3394 px son las 79 in, un panel mediría unos 45 cm. **A confirmar
midiendo el mueble** (ver «Lo que hay que medir»).

## La propuesta

### 1. Vista general = el mueble entero

La vista principal deja de ser la rejilla 4 × 2 sobre negro y pasa a ser el
instrumento: tapa, costados, separadores, regleta, pupitre y reposabrazos.
Los paneles de arriba se ven de frente y se trabaja con ellos como ahora
(zoom, arrastre, mandos). La rejilla plana actual **se queda como opción**
(«Vista: mueble / plana»), para quien prefiera trabajar así y para equipos
justos.

### 2. El pupitre en perspectiva

Todo el pupitre es **un solo plano** inclinado (un único punto de fuga, como
la foto), no cada panel por su cuenta: así las matrices, el cuero y el 7
casan en sus bordes. En la maqueta, `rotateX` del pupitre entero con
`perspective` de 6000 px desde el borde de arriba; el borde de delante se
ensancha un 13 % y los costados de madera se abren como en la foto.

La inclinación es la decisión de diseño importante. La maqueta trae un mando
para probarla:

| Inclinación | Cómo se ve |
|---|---|
| 58° | ![58°](maqueta/58grados.jpg) Se parece a la foto; las matrices quedan como textura, no se leen. |
| 30° | ![30°](maqueta/30grados.jpg) Perspectiva clara y las matrices aún se leen. |

Propuesta: **entre 35° y 45°** por defecto. Se lee que es un pupitre, se
distinguen los pines puestos y la vista general cabe en una pantalla apaisada
(`maqueta/movil_45grados.jpg`, a 915 × 412).

### 3. Los paneles del pupitre se levantan

Trabajar con una matriz en perspectiva es incómodo (los pines quedan
achatados y el toque pierde precisión), así que el pupitre **enseña** y la PiP
**trabaja**, como propone Carlos:

- **Primero (fase 1): tocar un panel del pupitre lo abre en PiP, vertical.** La
  maqueta lo anima saliendo del sitio del panel, tumbado, hasta ponerse de
  frente (`maqueta/pip_panel5.jpg`). Encaja con `pipManager.js`, que ya sabe
  abrir y cerrar paneles en PiP.
- **Después (opcional): el zoom levanta el panel.** Al acercarse a un panel
  del pupitre, la inclinación baja con el zoom hasta 0° y el panel acaba de
  frente llenando la pantalla, como quien se inclina sobre la mesa. Es lo más
  natural pero también lo más delicado con el zoom actual
  (`viewportNavigation.js`), y por eso va después.

El panel 7 es el caso dudoso: joysticks y faders se tocan mucho. Puede que
convenga dejarlo manejable en perspectiva a poca inclinación, o abrirlo en
PiP como los otros. Se decide probando.

### 4. Las PiP con marco

Cada PiP lleva el borde del armario: **costados de madera y canal negro**, con
el título del panel en la franja de arriba (Microgramma, como los rótulos). Se
ve en `maqueta/pip_panel5.jpg`. Es barato: unos pocos elementos con
degradados, sin imágenes; no toca el contenido del panel.

### 5. La regleta, funcional (fase posterior)

La regleta no es decorado: dice exactamente lo que la web ya tiene o le falta.
Propuesta para más adelante, cada placa como puerta a su ajuste:

| Placa | En la web |
|---|---|
| INPUT AMPLIFIERS 1–8 | el enrutado de las 8 entradas (`MULTICHANNEL.md`) |
| INDIVIDUAL CHANNEL OUTPUTS 1–8 y PAN OUTPUTS | el enrutado de las salidas (8 individuales + 4 de pan = las 12 de la web) |
| EXTERNAL TREATMENT DEVICES | envíos y retornos externos, hoy sin sonido (`QUE-FALTA.md`) |
| DOUBLE KEYBOARD | abre la ventana de los teclados |
| MAINS · POWER | encender y apagar el audio (lo que hoy hace el botón del altavoz) |

Y el cajón del teclado, bajo el reposabrazos, con `keyboards.svg`, abriendo
la ventana de teclados al tocarlo.

## Dibujo: vectorial, «como los planos»

Mismo criterio que los paneles (`feedback` de Carlos del 9-dic: normalizar como
lo dibujaría el constructor, sin las derivas de la foto):

- Un generador, `design/mueble/generar_mueble.py`, con las piezas de
  `design/panels/piezas_svg.py` (tornillos, rótulos), que saque los SVG del
  armario, la regleta, el pupitre y las piezas del marco de las PiP.
- Madera **vectorial**: color plano con unas vetas en degradado, sin filtros
  (`feTurbulence` y compañía se re-rasterizan en cada zoom y cuestan).
- Rótulos de la regleta en Microgramma **a trazos**, para que el SVG pueda ir
  como imagen y no dentro del HTML (ver rendimiento).
- Medidas: las del mueble real, no las de la foto (ver abajo).

## Rendimiento: puede ayudar en vez de pesar

Lo medido el 11-dic (`ESTRATEGIA-PLATAFORMAS.md`, «Dónde se va el tiempo en
Firefox») manda aquí: **las matrices son el grueso de la página** (17.264 de
unos 30.000 nodos) y con los fondos SVG en línea son todo el problema de
Firefox.

- **Hecho a lo bruto** (el pupitre como transformación 3D de los paneles vivos,
  con todos sus nodos) en Chromium va bien —una capa compuesta, se pinta una
  vez— pero en Firefox no quita nada y puede sumar. Hay que medirlo con la
  batería de `scripts/perf/` (`perf:ui` y `android/`) en los tres motores antes de darlo por bueno.
- **Hecho bien, ayuda.** Si el pupitre enseña los paneles 5 y 6 como imagen
  (un canvas con la rejilla y los pines puestos, que es justo el paso 3 del
  plan, «matrices ligeras») y la matriz viva solo existe cuando se levanta en
  PiP, la vista general pierde los nodos de las dos matrices: en la tabla del
  11-dic, quitar las matrices sube el arrastre de 22 a 37 fps en Firefox. El
  mueble y las matrices ligeras son el mismo trabajo visto desde dos lados.
- El mueble en sí, como `<img>` de SVG (paso 4 del plan), no suma nodos.

## Plan por fases

0. **Estudio y maqueta** (esto). Decide Carlos lo de abajo.
1. **Mueble vectorial y vista de mueble**, opcional en Ajustes al principio:
   armario, regleta (decorado), pupitre en perspectiva con los paneles vivos,
   tocar → PiP vertical, y marco en todas las PiP. Geometría en un módulo puro
   (como `utils/panel7Geometry.js`) con sus tests; referencia visual nueva en
   `visual:compare`; rendimiento medido antes y después en los tres motores.
2. **Pupitre como imagen**, junto con las matrices ligeras: el pupitre deja de
   tener nodos de matriz. Cuando esté medido y vaya al menos como la vista
   plana, la vista de mueble pasa a ser la de por defecto.
3. **Regleta y cajón funcionales** (tabla del punto 5) y, si se quiere, el zoom
   que levanta los paneles.

## Lo que hay que medir en el mueble

Para dibujarlo «como los planos» basta una cinta métrica y el nivel del móvil.
En cm, con un decimal si se puede:

1. Ancho total del mueble (comprobar las 79 in = 200,7 cm).
2. Placa de un panel de arriba: ancho y alto (¿son cuadrados?).
3. Costado: ancho de la cara frontal y grosor de la tapa.
4. Separador entre dos paneles: madera, canal negro, madera.
5. Franja negra sobre los paneles y riel negro bajo ellos.
6. Regleta: alto del hueco, alto de una placa crema y su distancia al riel.
7. Pupitre: fondo (de la regleta al reposabrazos) y **ángulo** (nivel del
   móvil apoyado en una matriz); también el ángulo de los paneles de arriba.
8. Placas de las matrices y del 7: ancho y alto; zona de cuero: ancho, y fondo
   de la bandeja.
9. Reposabrazos: alto y fondo.
10. Una foto **de frente y desde lejos** (2–3 m, zoom del móvil al máximo),
    para que la perspectiva no deforme las proporciones.

## Decidido (Carlos, 12-dic-2026, tras ver la maqueta)

«Me gusta mucho cómo queda… Adelante con esta transformación.»

1. **La vista general es el mueble entero.** La vista plana de ahora queda
   como opción en Ajustes, que no le estorba a nadie.
2. **La inclinación del pupitre se cambia en Ajustes**, con un valor por
   defecto (propuesta: 40°).
3. **El mueble solo se mira; no se maneja.** Se ve todo demasiado pequeño para
   tocar mandos, así que **ningún panel es manejable en la vista del mueble**,
   tampoco los de arriba (1–4): los mandos y los pines se ven, con su estado
   real, pero no responden.
4. **Tocar o hacer clic en un panel lo despliega delante**, ya con un tamaño
   cómodo, con la animación de la maqueta (los del pupitre se levantan desde
   la inclinación) y con su **marco y su título**. Ahí se trabaja: mandos,
   arrastrar la ventana, zoom… como las PiP de ahora.
5. **Un toque simple sobre el panel desplegado lo vuelve a guardar** en el
   mueble. Cuidado al implementarlo: tiene que ser un toque **fuera de los
   mandos y los pines** y **sin arrastre**; tocar un mando, arrastrar la
   ventana o hacer zoom nunca cierra. La × de la barra también cierra.
6. **La regleta funcionará más adelante**, pensada sobre todo para el motor en
   C++: traer y devolver sonido de otras partes del sistema y conectar y
   desconectar ahí mismo, con **JACK o PipeWire en Linux**. De momento,
   decorado.
7. **La base sigue siendo la PWA**, la puerta didáctica que cualquiera puede
   abrir; Capacitor y los empaquetados, después (ver
   `ESTRATEGIA-PLATAFORMAS.md`).

Sigue pendiente: medir el mueble real (lista de arriba). Hasta entonces se
dibuja con las proporciones estimadas, en un generador donde cambiarlas sea
tocar una tabla.
