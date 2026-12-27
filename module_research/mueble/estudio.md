# El mueble del Synthi 100 en la interfaz — estudio (12-dic-2026)

Carlos, 12-dic-2026, al pasar el álbum de fotos del Synthi del GME: la interfaz
de los paneles está bien, pero la vista general debería ser **el instrumento
entero con su mueble**; los paneles de abajo, **en perspectiva**, como el
pupitre que son, y **verticales al abrirse como PiP** para trabajar con ellos.
Y que las propias PiP lleven marco. Lo deja como estudio.

Estado: **fase 1 hecha en la rama `mueble`** (12-dic-2026), pendiente de que
Carlos la pruebe en la tablet antes de llevarla a `main`. Lo hecho, las
decisiones y las medidas, en «Hecho» al final.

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
   control (6)** y el **panel 7** a la derecha, pegado al 6 con una junta
   fina (no lleva listón: ver «El pupitre no va en columnas»). Los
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

### El pupitre no va en columnas (13-dic-2026)

Carlos, al ver el mueble: «los paneles 5, 6 y 7 no han de estar alineados
con los superiores a modo de columnas; 5 y 6 son más grandes que los 1, 2…, y
el espacio entre 5 y 6 es menor que un panel». Medido en `fotos/00` y en la
frontal de 2019 (`IMG_20191218_191629`, tomada desde la izquierda), en el
borde de atrás del pupitre, comparando con los paneles de arriba que caen
encima:

| En la foto | `fotos/00` | frontal de 2019 |
|---|---|---|
| matriz 6 / panel de arriba | 386 / 340 = 1,135 | 391 / 350 = 1,117 |
| cuero entre 5 y 6 / panel | 285 / 331 = 0,86 | 304 / 355 = 0,86 |
| panel 7 / panel de arriba | 362 / 374 = 0,97 | — |
| entre el 6 y el 7 | 2–3 px: una junta, **sin madera** | |

El borde de atrás del pupitre está más hondo que los paneles (bajo la
regleta) y en la foto se ve algo más pequeño: el costado derecho del
pupitre cae 38 px más adentro que el del armario. Corregido eso (un 6,5 %,
con el punto de fuga de las verticales del pupitre, x ≈ 900), y ajustada la
perspectiva de la foto con los bordes de los cuatro paneles de arriba, sale:
matriz ≈ 900–910, cuero ≈ 695–700, panel 7 ≈ 805–815, junta ≈ 7. Con matrices
iguales, eso llena el ancho de dentro del armario con un 1–2 % de sobra, que
es el error de medir así. En `proporciones.json`: **matriz 890, cuero 692,
junta 8, panel 7 800** (suman los 3280 de dentro).

- Las matrices son casi cuadradas (`fotos/16`, desde encima: 1040 de ancho y
  unos 1030 hasta los tornillos de abajo). Van cuadradas, de 890.
- El panel 7 es tan alto como las matrices (sus bordes de arriba y de abajo
  siguen la misma línea en `fotos/00`) y más estrecho: más alto que ancho. En
  la web es cuadrado, así que va de 800 abajo, y arriba sigue su placa lisa
  (90 px, color de los paneles), como el margen alto de la placa real
  (`fotos/11`).
- Los paneles de la página siguen siendo de 760: en el mueble se escalan a su
  hueco (`transformPupitre(x, y, escala)` mientras están vivos; el lienzo pinta
  la instantánea al tamaño del hueco).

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
  *Cambiado el 13-dic-2026 (ver «Texturas de foto»): la madera y el cuero, de
  foto; los paneles siguen vectoriales.*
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
   Carlos, 12-dic-2026: se hace, y con la textura del pupitre real sacada de
   las fotos (madera, cuero y marcos de cada panel), retocadas lo necesario.
   Plan y condiciones en `ESTRATEGIA-PLATAFORMAS.md`, «Decidido: el pupitre
   como imagen».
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
   **Cambiado (Carlos, 13-dic-2026):** el toque simple no guarda; guardan el
   doble toque (o doble clic) en el fondo y la ×. El toque simple es para
   resaltar el flujo de señal del módulo o de la perilla que se toca.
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

## Hecho (12-dic-2026, rama `mueble`)

La fase 1 del plan, con lo decidido arriba: la vista general es el mueble
entero, y la vista plana de antes queda en Ajustes.

### Qué hay

| Pieza | Dónde |
|---|---|
| Proporciones (la tabla que se cambia al medir) | `design/mueble/proporciones.json` |
| Generador del mueble vectorial | `design/mueble/generar_mueble.py` → `src/assets/panels/mueble_{armario,pupitre,reposabrazos}.svg` y `utils/muebleProporciones.js` |
| Geometría (pura): huecos, perspectiva de un solo plano, hoja de estilos, tamaño al desplegar | `src/assets/js/utils/muebleGeometry.js` |
| Ajustes persistidos (vista e inclinación) y sus eventos | `src/assets/js/utils/muebleState.js` |
| Regla del toque simple | `src/assets/js/utils/toqueSimple.js` |
| La vista: piezas, colocación, tocar para desplegar | `src/assets/js/ui/muebleView.js` |
| PiP desplegada: marco, título, levantarse, doble toque para guardar | `src/assets/js/ui/pipManager.js` |
| El pupitre como imagen (instantáneas en perspectiva) | `src/assets/js/ui/pupitreLienzo.js`, `src/assets/js/utils/instantaneaPanel.js` |
| El resaltado del flujo de señal sobre el pupitre (capas que laten) | `src/assets/js/ui/pupitreHalo.js` |
| Ajustes → Interfaz → «Vista general» (mueble o plana, inclinación 0–70°) | `src/assets/js/ui/settingsModal.js` |
| Capturas para juzgarlo | `design/mueble/capturar_vista.mjs` |
| Medida plana frente a mueble | `scripts/perf/comparar-vistas.mjs` |

Tests: `tests/utils/muebleGeometry.test.js` (proporciones, dónde va cada
panel y que la perspectiva sea **la misma cuenta que hace el navegador** con
la matriz CSS, a 20°, 40° y 65°), `toqueSimple.test.js`, `muebleState.test.js`
y `tests/ui/pipToqueGuardar.test.js` (en JSDOM: el toque simple no guarda,
ni en el fondo ni en un mando; el doble clic en el fondo y la ×, sí).
El pupitre: `tests/ui/pupitreLienzo.test.js` y `tests/ui/pupitreHalo.test.js`
(el resaltado no rehace la instantánea, va en sus capas, en su sitio aunque el
panel esté estirado, y en modo rendimiento con el contorno).
`visual:compare` captura ahora los paneles en la vista plana (siguen idénticos
a la referencia) y además `mueble.png` / `mueble.geom.json`, el mueble entero
a 40°, cuya caja proyectada de cada panel coincide con la que calcula
`muebleGeometry` al centésimo de px.

### Cómo está hecho

- **Una sola hoja de estilos generada** (`#muebleEstilo`) coloca los paneles
  en posición absoluta sobre las tres imágenes del mueble. Las imágenes son
  `<img>`: el mueble suma 4 nodos a la página.
- **Un único plano**: cada pieza del pupitre (los tres paneles y la imagen del
  pupitre) lleva `perspective(6000px) rotateX(α)` con el origen en el mismo
  punto del mueble (el centro del borde de atrás del pupitre), expresado en
  sus coordenadas. Por eso casan sin juntas y fugan al mismo punto. El
  reposabrazos cuelga del borde de delante con un `translate3d`. Lo que se
  ensancha el borde de delante se compensa con un margen a cada lado.
- **No se maneja**: en la vista de mueble, todo lo de dentro de los paneles
  tiene `pointer-events: none`. El panel recibe el toque entero. Clic derecho
  y pulsación larga siguen abriendo el menú del panel. El doble clic de zoom
  de la vista general no actúa en el mueble.
- **Desplegar**: la PiP se abre centrada y a la mayor escala que cabe con su
  marco (hasta ×1,4), sin recordar el tamaño de la vez anterior. Los paneles
  del pupitre se levantan desde la inclinación (giro con perspectiva de 1,6×
  su ancho) mientras crecen hacia delante.
- **El marco** (costados de madera, canal negro y barra con el título y la ×)
  se pinta fuera de la caja de la PiP, así que no cambia ninguna cuenta de
  tamaño ni de zoom. Va en todas las PiP, también en la vista plana. La barra
  sirve también para arrastrar la ventana.
- **Tocar para guardar**: bajar y subir el dedo en menos de 450 ms, sin
  moverse más de 8 px, con un solo dedo y el botón principal, y sin empezar
  sobre un mando, un pin, la matriz, un tirador, el marco o un borde de
  redimensionar. La rueda o un segundo dedo lo anulan. Solo en la vista de
  mueble: en la plana sigue el doble toque de siempre.
- **Varias a la vez**: se pueden desplegar varios paneles. No se oscurece el
  fondo, porque eso impediría tocar otro panel del mueble con uno abierto.

### Qué se ve en el hueco mientras el panel está fuera

**El hueco oscuro del propio mueble, con el título del panel tenue.** No se
pone una imagen del panel. El hueco ya está dibujado en el SVG del mueble (los
paneles van encima), así que no cuesta nada: ni nodos ni una captura que
hacer. Además deja claro a la vista que ese panel está fuera, y no puede
quedarse desfasado respecto al panel vivo, cosa que sí pasaría con una
instantánea. Tocar el hueco devuelve el panel, igual que tocar la PiP.

### Rendimiento

Antes (la web sin el mueble) y después, en la misma máquina (sin GPU, Chromium
headless, `npm run perf:ui`, ventana de 1600×1000), en fps:

| Escena | Antes | Plana | Mueble |
|---|---|---|---|
| Reposo 3 s | 59,9 | 59,9 | 60,3 |
| Desplazar la vista general | 59,8 | 59,5 | 59,0 |
| Zoom de la vista general | 60,4 | 60,7 | 60,3 |
| Desplazar dentro de la PiP del panel 1 | 58,2 | 57,0 | 48,8 |
| Zoom dentro de la PiP del panel 1 | 27,9 | 31,6 | 24,4 |

Nodos: 29 453 antes, 29 457 ahora (las tres imágenes y la hoja de estilos).

La bajada dentro de la PiP no la causa el mueble, sino el tamaño de la PiP.
La del mueble se abre a 920 px y la de la plana a 373, que es seis veces menos
superficie que pintar. `perf:ui` hace **una sola pasada**, y la primera pinta
la PiP por primera vez. Con tres pasadas seguidas, la plana, la del mueble y
la del mueble encogida a 373 px dan las tres 60 fps desde la segunda (1.ª:
56 / 49 / 58). El zoom de la PiP varía mucho de una pasada a otra: entre
«antes» y «plana» no cambia el código y sale 27,9 frente a 31,6.

`scripts/perf/comparar-vistas.mjs`: misma batería en las dos vistas, con la
mediana de tres pasadas en las PiP. Headless y sin GPU, los dos navegadores
pintan por software: vale para comparar las dos vistas entre sí, no para
comparar un navegador con otro.

| Navegador | Vista | Reposo | Vista general: desplazar | Vista general: zoom | PiP panel 1 | PiP panel 5 (matriz) |
|---|---|---|---|---|---|---|
| Chromium | plana | 60,2 | 59,9 | 59,6 | 57,8 | 55,4 |
| Chromium | mueble | 60,3 | 60,2 | 60,2 | 58,1 | 56,9 |
| Firefox 144 | plana | 59,7 | 56,2 | 59,6 | 30,4 | 38,1 |
| Firefox 144 | mueble | 60,1 | 56,0 | 59,8 | 32,3 | 47,5 |

**Conclusión: la vista de mueble no va peor que la plana en nada medido, así
que los paneles del pupitre se quedan vivos** (no hace falta pasarlos a imagen
ni a canvas, la salida que se dejó prevista). En Firefox, la PiP de la matriz
va incluso mejor desde el mueble. Lo que no se ha podido medir aquí es la
tablet de verdad: las prueba Carlos.

**Firefox con la página entera (12-dic-2026, tras las matrices ligeras).**
En la vista de mueble, arrastrar o hacer zoom en una PiP va a 16–18 fps en
Firefox sin GPU, frente a 38–54 en la plana. La causa es la perspectiva del
pupitre: Firefox vuelve a rasterizar en cada fotograma todo lo que está bajo
`perspective() rotateX()`, incluidos los filtros de sombra de los
interruptores de los canales de salida. Medidas y arreglos posibles en
`ESTRATEGIA-PLATAFORMAS.md`, «La vista de mueble en Firefox».

**El pupitre como imagen (13-dic-2026).** Hecho: los paneles 5, 6 y 7 se ven
como instantáneas (con su estado real, que se rehacen al cambiar) en un
lienzo plano con la perspectiva ya pintada, fila a fila; en la vista de
mueble no queda nada en 3D. Firefox por software pasa de 21–23 a 31–39 fps
al arrastrar una PiP. Cómo y por qué, y las medidas, en
`ESTRATEGIA-PLATAFORMAS.md`, «Arreglo 3, primera parte».

**Texturas de foto (13-dic-2026).** Lo decidido el 12-dic: los paneles,
vectoriales y normalizados; la madera, el cuero y el entorno, de las fotos.
`design/mueble/texturas.py` las saca de las fotos del instrumento (la carpeta
va en la variable `SYNTHI_FOTOS`; las fotos no están en el repo) y deja en
`design/mueble/texturas/` tres JPEG pequeños que se repiten sin costura:

- **Madera**: de la tapa (vista de frente, enfocada y con luz pareja), que es
  la única tabla de la que sale una veta limpia. Los costados de la foto
  tienen el canto redondeado y bandas de luz que, repetidas, se ven como
  rayas. La vertical es la misma tapa girada, en tres trozos lado a lado
  (uno sí y otro no, volteado) para que no se note la repetición.
- **Cuero**: del pupitre, sólo la franja nítida (arriba brilla y abajo está
  desenfocado; repetidos, salían bandas lisas).
- En cada una: recorte, escala a 2 px de textura por px de la web, la luz
  aplanada (dividida por su desenfoque grande) y los bordes fundidos con un
  cruce que conserva la varianza, para que la costura no se vea más lisa.

`generar_mueble.py` las mete en los SVG como `<pattern>` con la imagen en
`data:` (un SVG cargado como `<img>` no puede pedir ficheros de fuera), con
cinco variantes desplazadas para que dos tablas vecinas no repitan la misma
veta, y encima el sombreado vectorial de siempre (canto oscuro y brillo del
barniz en la madera, el bulto del acolchado en el reposabrazos). Las vetas
dibujadas desaparecen. Cada SVG lleva sólo las definiciones que usa; los
tres juntos pasan de 262 KB a 319 KB (el del armario ya pesaba por los
rótulos a trazos de la regleta) y se pintan una vez.

**Tonos: la placa como blanco (13-dic-2026).** Carlos: el color de la
madera no estaba en proporción con lo demás. Medido en `fotos/00`, con la
placa de los paneles como blanco: cada material, canal a canal y en luz
lineal, pasado a la placa de la web (#e8e4e0). La luz de la foto viene del
techo: el pupitre, que mira arriba, recibe 1,85 veces la de la cara del
armario. Por eso lo vertical se mide contra un panel de arriba y lo del
pupitre contra la placa de una matriz.

| Material | Foto, en la escala de la web | La web antes | Ahora |
|---|---|---|---|
| Madera (separadores / tapa) | 98, 60, 48 / 112, 81, 75 | 126, 87, 73 | 99–102, 63–67, 52–57 |
| Cuero del pupitre | 46, 47, 47 (neutro) | 43, 40, 38 | 46, 46, 46 |
| Negros (riel, canal) | 42, 44, 47 | 24–32, tirando a marrón | 38–40, neutros |
| Placas de la regleta | 106, 100, 98 (en sombra) | 233, 228, 216 | 97, 95, 90 |
| Reposabrazos | ~ 90 (vinilo con brillo) | 38, 35, 33 | 67 |

`texturas.py` lleva cada textura a su color medio (`MADERA`, `CUERO`) y el
generador pone la sombra de la regleta y los negros neutros.

**La luz del armario (13-dic-2026).** En la foto, la luz del techo le da al
pupitre 1,85 veces la que le da a la cara del armario (un 54 %). Carlos eligió
un término medio, el 70 %, y que se pueda cambiar: Ajustes → Interfaz → «Luz
del armario» (del 40 al 100 %). Es un velo negro sobre la caja del armario,
encima de los paneles 1–4 (sin tocar sus dibujos; desplegados se ven igual):
la luz es lineal y el navegador mezcla en sRGB, así que el velo es
1 − luz^(1/2,2) (`veloDeLuz`). Con el 70 %, la placa de los paneles queda en
~ 197 frente a los 232 del pupitre.

**La regleta, hundida (13-dic-2026).** Carlos: los bordes de los paneles 1–4
no bajan hasta el pupitre; acaban antes de los conectores, y la regleta va más
adentro con sus propios bordes (`fotos/00`). Ahora los separadores de arriba
acaban en el riel, que pasa por delante de costado a costado, y la regleta,
con sus separadores, es un plano hundido `regletaFondo` = 195 px (~ 11,5 cm):
en `fotos/00` el borde de atrás del pupitre, a esa altura, se ve un 6,5 % más
pequeño que la cara de los paneles, y con la cámara a ~ 1,66 m (un panel de
~ 45 cm ocupa 340 px de 1600 con un objetivo de ~ 65°) eso son 11–12 cm. Con
la cámara de la web (perspectiva de 6000 px desde el centro del borde de
atrás del pupitre) ese plano se encoge en P / (P + d) = 0,969 hacia ese punto:
el generador lo dibuja así, con el techo del hueco (la cara de abajo del
riel) y la cara de dentro de los costados fugando al mismo punto. Aproximado,
como se pidió: el pupitre sigue empezando en la cara del armario.

**Parpadeo, valores reales y resaltado (13-dic-2026).** Tres cosas que Carlos
vio usándolo en la tablet:

- *Al girar una perilla parpadeaba el pupitre.* El pupitre pinta una
  instantánea de cada panel, y un panel con cambios pendientes se enseñaba
  vivo hasta tener la nueva. Con módulos conectados que destellan en el
  pupitre, o con un panel que cambia seguido, saltaba cada pocos cientos de ms
  entre el panel vivo (con su transformación 3D, otra nitidez) y la imagen.
  Ahora la instantánea anterior se queda hasta tener la nueva; solo se ve vivo
  sin ninguna (al arrancar o al volver de la PiP). Reproducido con
  `design/mueble/reproducir_parpadeo.mjs`, que guarda fotogramas mientras se
  gira una perilla dentro de una PiP y apunta qué cambia en los paneles del
  pupitre. Ojo al medir con Playwright: sus capturas ocultan el cursor de los
  `<input>` metiéndoles un estilo, y eso es una mutación que rehace la
  instantánea (`caret: 'initial'` lo evita).
- *Los sliders del panel 7 salían a mitad de recorrido en el mueble.*
  `cloneNode` copia los atributos, no el valor actual de un `<input>`: la
  instantánea enseñaba el valor de partida. Ahora el estado de los controles
  pasa al clon antes de serializarlo (`copiarEstadoDeControles`).
- *El resaltado del flujo de señal no se veía al tocar.* Las PiP cortan la
  propagación del `click` (desde febrero, para que no llegue a la vista de
  detrás) y el resaltador lo escuchaba en `document`: dentro de una PiP solo
  quedaba el hover, que en táctil no existe, y en el mueble todo se maneja en
  PiP. Ahora escucha el `click` en captura; tocar o empezar a girar una
  perilla resalta su módulo; y el ratón que simula el navegador tras un toque
  no cuenta como hover (encendía y el click apagaba). Además, en modo
  rendimiento el resaltado se quedaba en un borde de 1 px: lleva un contorno
  de 3 px. En el mueble se ve en los paneles del armario (vivos) y en el
  pupitre (en la instantánea, sin la pulsación). Comprobado con
  `design/mueble/probar_resaltado.mjs`, con ratón y con un táctil emulado.

**El halo late también en el pupitre (13-dic-2026).** Hasta ahora el
resaltado entraba en la instantánea del panel: salía fijo, tarde (lo que tarda
en rehacerse) y cada toque costaba una instantánea nueva. Ahora la instantánea
se hace sin las clases `signal-flow-*` y un cambio que solo es de esas clases
no la rehace. El halo va en tres lienzos finos encima del pupitre
(`ui/pupitreHalo.js`), pintados con la misma perspectiva fila a fila y solo en
las filas que ocupa. Cada uno late con una animación de opacidad en CSS, que
no vuelve a pintar nada:
- el fijo, con lo que envía o recibe y los pines, late como el módulo vivo;
- los otros dos llevan lo que envía y recibe a la vez, en cian y en magenta,
  y se alternan como `signal-flow-both`.

En modo rendimiento no late y lleva el contorno grueso del panel vivo. Vacíos,
no se componen ni ocupan memoria. La posición sale del panel vivo, que en el
pupitre solo lleva una escala en 2D: exacta aunque esté estirado a su hueco. En
Firefox y Chromium, 60 fps en reposo con el halo latiendo y sin él. Comprobado
con `design/mueble/probar_halo.mjs`. Ojo: sin pantalla, la web detecta GPU por
software y se pone sola en modo rendimiento; el script fuerza el normal.

### Lo que queda

- **Medir el mueble real** (lista de arriba) y pasar las medidas a
  `proporciones.json`. Se regenera con el generador y los tests comprueban que
  la web y los SVG casan.
- **Probarlo en la tablet** y decidir si pasa a `main`. Si en la tablet
  sigue parpadeando el armario (paneles vivos) al girar, mirar la memoria de
  la GPU: en escritorio no se reproduce.
- En el móvil apaisado, los botones de la barra rápida tapan un poco la
  esquina de arriba a la derecha de la tapa. Es cosmético.
- Fase 2: las **matrices ligeras**. Si un día hacen falta, el pupitre como
  imagen.
- Fase 3: la **regleta funcional**, con el motor en C++ (JACK o PipeWire), y
  el cajón del teclado.
- En Electron, la vista general en el menú (ahora solo está en Ajustes).

## Siguiente (pedido por Carlos, 19-dic-2026)

Tras probar el modo zoom en la tablet. Por orden:

1. **La perspectiva, desde donde se mira.** *Hecho el 19-dic-2026: ver «Desde donde se mira», abajo.* Entonces el punto de vista está siempre en el centro del mueble
   (`origen.x` de `calcularMueble`, `utils/muebleGeometry.js`). Quiere que al ir hacia la izquierda o la
   derecha cambie, «como si mi punto de vista cambiara», y ver los paneles del pupitre con la perspectiva
   que les toca desde ahí. De ese origen dependen también los toques (`proyectarPupitre` y su inversa), el
   reposabrazos, los lienzos del modo Ventanas y la escena WebGL (`utils/escenaMueble.js`, `uOrigen`). En la
   tarjeta es cambiar un número por fotograma; en lo que sigue en HTML, no: no puede costar fluidez.
2. **El mueble, entero hacia abajo**: lo que hay por debajo del pupitre, según las fotos (`fotos/`).
3. **Un fondo real**: la sala de las fotos detrás del mueble, con los retoques que hagan falta.

El teclado, más adelante: «luego después hablaremos del teclado, pero por ahora no».

## Desde donde se mira (19-dic-2026): hecho

Quien mira está frente al centro de la ventana. En el modo zoom, al llevar el mueble hacia un lado, el
punto de fuga del pupitre va con él: lo que queda enfrente se ve recto y lo demás fuga hacia ahí.

### La cuenta

El armario es el plano de la imagen, así que moverse de lado no lo cambia: solo cambia `origen.x`
(`calcularMueble({ mira })`), y con él el pupitre y el reposabrazos. La x de quien mira es la del mueble que
cae en el centro de la ventana (`miraDeLaVista`). Sin exagerarla: es la perspectiva que toca.

| Quién | Desde dónde mira |
|---|---|
| El lienzo WebGL | `setPuntoDeVista`, en cada fotograma (`uOrigen`: un número) |
| Un panel del pupitre vivo durante el gesto, o las piezas mientras cargan | Lo mismo, en el mismo fotograma, en el estilo del elemento (`ui/posturaViva.js`) |
| La hoja del mueble, con las cajas que reciben los toques | Se pone al día al parar |
| El punto bajo el dedo, mientras se aplana | `desplazamientoAnclado`: el desplazamiento y el punto de vista dependen uno del otro |
| Modo Ventanas, y sin WebGL | El centro, como siempre: la vista no se mueve, o la perspectiva va ya pintada en un lienzo 2D |

Con la híbrida, el paso a plano de lo que siga vivo ya no es una animación del compositor: desde dónde se
mira cambia con el gesto y no se sabe de antemano. Lo inclina la página en cada fotograma, a la vez que el
lienzo.

### Cuánto se nota

En el móvil de Carlos (764×324), con todo a la vista, se puede ir 659 px del mueble a cada lado (la mitad
del mueble son 1697). El borde de delante del pupitre se corre unos 11 px de pantalla respecto al armario.
Al ampliar hasta ×1,3 se puede ir más lejos; desde ahí va plano y no hay perspectiva que cambiar. Si se
quisiera más marcado, lo natural es acercar a quien mira (`perspectiva`, 6000 px en
`design/mueble/proporciones.json`, unos 3,5 m; las fotos están hechas a 1,7 m), que cambia también la vista
del centro.

### Comprobado y medido

`design/mueble/probar_mirada.mjs`, con dedos emulados: las cajas de los toques caen donde se ven los
paneles (a 0,00 px), y un panel vivo mientras se aleja, también. Durante el arrastre, ninguna foto ni
textura. Con la CPU frenada ×4, el arrastre cuesta en la página lo mismo que antes (alrededor de 1 ms por
fotograma); la parada, 8 ms más, una vez, por la hoja. **En el móvil, probado por Carlos el 19-dic-2026**:
«Está bien la perspectiva, sí, y el movimiento es fluido y va bien. Y la distancia correcta». Sin números del
contador. La distancia (`perspectiva`, 6000 px) se queda.

### Queda

- La regleta hundida va dibujada desde el centro dentro del fondo del armario: no se corre con la vista. Le
  tocarían unos 3 px en el móvil. Para moverla haría falta una textura aparte.

## Hasta el suelo y con la sala detrás (19-dic-2026): maquetas, y lo que eligió Carlos

Maquetas en `maqueta/pie_*.jpg`; las hace `design/mueble/maqueta_pie_y_fondo.py` sobre una captura de la web
y con su misma cámara. En la aplicación no hay nada todavía.

### Qué hay bajo el reposabrazos, y de dónde se sabe

| Dato | Fuente |
|---|---|
| Del suelo a la base del mueble, 76,2 cm (30 in): 1289 px | folleto de 1977, pág. 5 del PDF, y `1977_synthi_100_sheet` |
| El pie va sobre ruedas, aunque había otros por encargo, también más altos | Handbook, pág. 13 |
| Cuenca, de fuera a dentro: costado negro, hueco negro, madera, tira negra y otra vez madera, hasta el teclado, que tapa el centro | `fotos/00`, abajo a los lados, aclarando las sombras |
| El costado del pie forrado de negro y metido respecto al frente (un 22 % del fondo) | foto de perfil del de Belgrado: tesis de F. Morgan, pág. 254 del PDF |
| Otro pie de EMS: dos montantes con zapata hacia delante, un estante, divisoria en medio y faldón, todo de madera | nominación de Engineers Australia, fig. 18 (pág. 26) |

Medidos por separado, los montantes de los dos pies caen a la misma distancia del centro (de ~1490 a ~1640 px):
el ancho es de fiar. **No se ve en ninguna foto de Cuenca**: el centro del frente (detrás del teclado), la base,
las ruedas y el encuentro de la pared con el suelo. En la maqueta, el centro sigue liso en madera, la base es
negra y no hay rodapié.

### La sala

- **Pared**: paneles lisos casi blancos con una junta de perfil cada 1,1 m (1881 px, contando con que está un
  poco más atrás que el mueble). El perfil de la junta, de `fotos/04`; su sitio, de `fotos/00`.
- **Suelo**: moqueta gris oscura (`fotos/16`, a la izquierda; también `fotos/11`).
- Nada de lo que hay encima de la tapa, ni personas, ni etiquetas: solo dos trozos lisos y la junta.
- Con la cámara de la web, la pared se ve a 0,85 y por eso se correría al revés que el pupitre, un 15 % de lo
  que se mueva quien mira.

### Decidido por Carlos (19-dic-2026, tras ver las maquetas)

Por este orden, una cosa cada vez:

1. **La inclinación por defecto, 67°** (era 40°): la que se vería de verdad desde los 3,55 m de la `perspectiva`.
   Y esa vista, con el mueble encajado, es la que sale al abrir y a la que se vuelve con el doble clic cuando se está
   ampliado («se debe contraer a esta visión óptima»).
2. **El pie, el de Cuenca.** Dice que «tiene puertas que se abren»: las tiras negras de `fotos/00` pueden ser
   sus bordes. Eso llena el centro, que no se ve en las fotos; cuántas puertas y dónde, sigue sin saberse. Al
   abrir, el mueble se sigue viendo como sin pie, y el pie aparece al bajar o al alejar más (de las tres opciones
   de encaje, la que casa con el punto 1; no lo ha dicho expresamente).
3. **La sala, iluminada**, como en la foto. El brillo, de momento, le da igual: «esto ya lo podemos hablar más tarde».
4. **Altavoces Genelec a los lados**, «quizás mirando de frente». Mirar si salen en alguna foto; en las 19 del
   repo no se ha reconocido ninguno. Primero, maqueta. Una foto de catálogo no vale: el repo es público y tiene
   derechos; dibujarlos, o una foto suya.
5. **Para un segundo momento, y opcional: el armazón entero, de foto.** En vez de dibujarlo con texturas, una
   imagen de todo lo que rodea los paneles (marcos, separadores, regleta, pupitre), sacada de las fotos y con la
   perspectiva y la lente corregidas: la general de base y, encima, las de cerca, donde se ve el marco de cada
   panel. Los paneles siguen siendo los vectoriales. «Hasta que no estemos seguros si nos guste, no podemos
   dejarlo como tal»: maqueta antes, y que se pueda volver atrás.

### La inclinación ideal (pedida el 19-dic-2026)

Carlos: calcular la ideal, «proporcional a la altura de la persona que mira», y que la de por defecto esté
indicada en Ajustes.

El pupitre de verdad está casi tumbado: unos 11° con la horizontal, medidos en el perfil del de Belgrado (entre
8° y 15°, porque la foto está algo girada). Su borde de atrás queda a 97 cm del suelo. La cámara de la web mira a la
altura de ese borde, así que los grados de Ajustes no son los del mueble: son los que hacen que el pupitre ocupe
lo mismo que le ocuparía a una persona. Con los ojos 11 cm por debajo de la coronilla:

| Distancia a los paneles | sentado | 1,60 m | 1,70 m | 1,75 m | 1,80 m | 1,90 m |
|---|---|---|---|---|---|---|
| 1,70 m (tocando de pie) | 66° | 51° | 44° | **41°** | 36° | 25° |
| 2,00 m | 69° | 58° | 54° | 51° | 49° | 44° |
| 3,55 m (la `perspectiva` de la web) | 75° | 70° | 69° | 68° | 67° | 65° |

- Los 40° son los de alguien de 1,75 m trabajando de pie en él. *Carlos eligió 67° al ver las cuatro (arriba).*
- La perspectiva de la web es la de alguien más lejos (3,55 m), y desde ahí el pupitre se vería a unos 68°, con
  las matrices muy achatadas. Las dos cosas a la vez no son una foto exacta: es a propósito, para que se lea.
- Importa tanto la distancia como la altura, y el dato del pupitre es aproximado: no hay que leerlo al grado.
- Con más inclinación el mueble es más bajo y cabe más grande: a 60°, un 16 % en el móvil de Carlos.

**Hecho**: sigue siendo ajustable, y en Ajustes pone al lado «(por defecto, 67°)».
`tests/ui/inclinacionPorDefecto.test.js`. Un mando por estatura en vez de por grados se puede sacar de esta
tabla; solo si lo pide.

### La vista óptima: hecha (19-dic-2026)

Desde el 20-dic-2026 se abre con todo a la vista: «La vista de abrir, con todo», más abajo. Lo demás sigue igual.

- `inclinacion.porDefecto` = 67 en `proporciones.json`. Quien tenga otra guardada en el navegador la conserva.
- La vista de abrir y la del doble clic salen de la misma función, `vistaDeEncaje` (`viewportNavigation.js`). Antes
  no eran la misma: la de abrir ajusta la escala a la rejilla de píxeles y la del doble clic no lo hacía (0,4583 y
  0,4559 a 1900×1010).
- Con todo a la vista, el doble clic acerca el panel; ampliado (más de ×1,12 la de abrir, el mismo umbral al que
  vuelve la perspectiva), siempre vuelve. Antes, con un pellizco, o en otro panel, acercaba en vez de volver.
- En el móvil (764×324) el mueble pasa de 0,156 a 0,183, un 18 % más, y ahora lo limita el ancho. En un escritorio
  (1900×1010) ya lo limitaba casi el ancho, y al acercarse más el borde de delante queda un 4 % más pequeño.
- En el móvil, el botón del volumen pisa la esquina de la placa EMS del panel 4, que no tiene mandos.
- `tests/ui/vistaOptima.test.js` (falla con la navegación de antes) y, con dedos emulados, `probar_mirada.mjs`.
- Al coincidir las dos vistas salió un fallo que ya estaba: una instantánea que acababa en el modo Ventanas no se
  subía al volver si la vista no se movía, y el panel se veía viejo. Corregido en `vistaHibrida.js`, con su test.
- Los «MAL» sueltos de «foto panel-output» en los guiones eran de Playwright, que al capturar toca los
  deslizadores para esconder el cursor de texto: las capturas van ahora con `caret: 'initial'`.

### Maqueta del pie y la sala a 67° (19-dic-2026): aprobada por Carlos

`maqueta/pie_y_sala_67.jpg`. Se rehace con `design/mueble/capturar_para_maqueta.mjs` y `maqueta_pie_y_fondo.py`.

- **Las puertas, supuestas**: dos, de las tiras negras al centro, donde se juntan; sin tirador. Lo que hay para
  suponerlo: en `fotos/00`, aclarada, entre la tira negra y la madera de dentro hay una raya oscura, como una junta.
  Cuántas son, por dónde abren y si llevan tirador no se ve en ninguna foto.
- Al abrir, el mueble se ve igual de grande que sin pie. Como a 67° en el móvil lo limita el ancho, sobra un poco de
  alto y el pie ya asoma unos píxeles.
- La cara del pie, al 22 % del fondo como antes: con 67° son 408 px por detrás del borde de delante (eran 351).
- Bajando, los dos botones quedan encima de los deslizadores del panel 7.
- Sin decidir: qué hacen el pie y la sala cuando, al ampliar, el mueble se pone plano.

**Aprobada** («Me parece bien la maqueta», 19-dic-2026): el pie con las dos puertas, la sala iluminada, y al abrir
el mueble igual de grande que sin pie. Lo siguiente es meterlo en la aplicación: primero el pie y luego la sala.

### Fotos de Cuenca en internet (19-dic-2026): el pie de frente y los Genelec

Pedidas por Carlos. Son de terceros: aquí, solo las direcciones y lo que se lee en ellas; **no se copian al repo
ni se usan de textura**.

| Qué se ve | Dónde |
|---|---|
| **El mueble entero de frente, sin teclado delante**: la mejor del pie | noticia de 2020 en `fuzzygab.uclm.es/el-gabinete-de-musica-electroacustica-de-cuenca-renace-y-afronta-el-futuro-con-optimismo-2/`; la misma foto, con más detalle, en el cartel de `fuzzygab.uclm.es/synthposium-13-14-noviembre/` |
| De frente con el teclado, y un altavoz a la derecha | `matrixsynth.com/2019/12/the-datanomics-synthi-100.html` |
| El pie de lado, con la rueda | `informacioncuenca.com/la-uclm-restaura-en-synthi-100-el-sintetizador-del-gabinete-de-musica-electroacustica-de-cuenca` |
| El teclado de tres cuartos, con el costado entero y las patas | `liberaldecastilla.com/wp-content/uploads/2019/12/j-sanz.jpg` |
| Un altavoz entero a la izquierda del mueble | `fuzzygab.uclm.es/1561/` (2021) |

**El pie corrige la maqueta aprobada.** Las tiras negras no son bordes de puerta: son **dos tiradores** verticales,
en relieve y de puntas redondeadas, uno cerca de cada extremo. La madera va de lado a lado, con la veta vertical,
dentro de un marco negro; **no se ve ninguna junta en el centro**, aunque la foto es pequeña. Cómo se abre no se sabe, y Carlos
tampoco lo recuerda (dentro se guardaban libros y manuales): se dibuja como en la foto, sin junta, y **no hay que
volver a preguntárselo**. Debajo, ruedas.

Medidas sobre la foto frontal, en partes del ancho del pie (aproximadas: ±1 %):

| | Parte del ancho del pie |
|---|---|
| Ancho de la madera | 0,89 |
| Alto de la madera | 0,26 |
| Largo de cada tirador | 0,20 |
| Grueso de cada tirador | 0,01 |
| Del borde de la madera al centro del tirador | 0,04 |
| Franja negra bajo la madera | 0,055 |
| Rueda que asoma | 0,03 |

**Los altavoces son Genelec 1024B** (Triamp). Lo dice quien restauró el Synthi, que habla de un sistema
cuadrafónico (matrixsynth), y la forma coincide con la foto de la ficha de Genelec
(`genelec.com/previous-models/1024b`, hechos de 1985 a 1990). De su ficha: 900 × 495 × 464 mm (alto,
ancho y fondo), grave de 385 mm, medio de 80, agudo de 28, y roble teñido de negro.

- Frente: abajo, el grave de cono gris con dos bocas redondas en las esquinas; encima, un tejadillo a dos aguas; y
  arriba, el medio y el agudo en una cara que se estrecha, con un corte en diagonal a cada lado.
- Están de pie sobre cajones negros, uno a cada lado del mueble en fotos distintas (2019 y 2021). El cajón llega
  más arriba que el reposabrazos, y en la de 2019 el altavoz queda casi pegado al mueble.
- Se dibujan: ni la foto de Genelec ni las de prensa valen para el repo.

## El pie, en la aplicación (20-dic-2026): hecho

El mueble llega hasta el suelo. Al abrir se ve igual que antes; el pie aparece al bajar o al alejar más.

### Qué hay

- **Una pieza más, `mueble_pie.svg`** (3280 × 1289, 17 KB), que sale de `proporciones.json` (`pie`) con
  `generar_mueble.py`, como las otras. Es el frente de la foto del cartel: marco negro con un escalón en los
  montantes, madera corrida de veta vertical en hojas de chapa de tonos algo distintos, hundida y en sombra por
  arriba, dos tiradores negros, franja negra abajo y dos ruedas. Sin junta en el centro.
- **Medidas.** El alto es el de la ficha: 30 in del suelo al reposabrazos (1289 px, a 3394 px los 79 in). Lo demás,
  las partes de la foto (tabla de arriba), que un test compara con la pieza con ±0,01 del ancho. La madera sale de
  2920 × 853; cada tirador, de 656 × 33, con el centro a 131 del borde de la madera.
- **Dónde está.** Es un plano vertical, metido bajo el pupitre un 22 % del fondo (`metido`), como en la maqueta:
  `zPie = zFrente − 0,22 · (zFrente + fondo)`. Cuelga del reposabrazos, con su misma cuenta y otra profundidad
  (`cajaColgada(mueble, 'reposabrazos' | 'pie')` en `muebleGeometry.js`), así que con el pupitre a 67° sube con él
  y, al aplanarse, baja con él. Al mover la mirada se desplaza menos que el reposabrazos, por estar más lejos.
- **El mueble dice dos altos**: `altoTotal`, sin pie, que es lo que se encaja, y `altoConPie`, hasta el suelo
  (`suelo` es su altura en el mundo). A 67°: 1614 y 2967 px; plano: 2102 y 3309.

### Cómo se pinta

- **En el lienzo**, es la primera pieza de la escena (`escenaMueble.js`): va debajo de todo, y el reposabrazos le
  tapa el borde de arriba. Un rectángulo con su caja ya escalada, sin 3D. Su textura se carga la última y a
  **media resolución** (`ESCALA_FONDO` en `vistaHibrida.js`: 1640 × 645, 4 MB en vez de 17): es grande, lisa y casi
  siempre está fuera de la ventana. De cerca lo pinta el SVG.
- **En HTML** (de cerca, sin WebGL con `?hibrida=0`, y mientras cargan las texturas), un `<img class="mueble-pieza
  mueble-pie">` con `translate` y `scale`, el primero del contenedor. Su caja casa con la del lienzo (test).
- **En el modo Ventanas** es lo mismo: el mueble no se aplana y el pie se ve al alejar o al arrastrar.

### La navegación: «la mínima» ya no es «la del encaje»

- `escalaDeAjuste()` es la del encaje, sin pie (`metrics.fit*`), como antes. De ella siguen saliendo
  `escalaDeEncaje()`, la vista de abrir y del doble clic, los umbrales del aplanado (1,3 y 1,12), la resolución de
  la imagen y el tamaño con que nacen las ventanas.
- `getMinScale()` baja hasta que cabe el mueble con su pie (`metrics.entero*`, con el mismo margen de 0,95). Desde
  que están los Genelec, hasta que caben también ellos (su apartado): las mínimas de la tabla son las de antes.

  | Ventana | Encaje | Mínima |
  |---|---|---|
  | Móvil apaisado, 764 × 324 | 0,183 | 0,104 |
  | Tableta, 1280 × 800 | 0,307 | 0,256 |
  | Escritorio, 1900 × 1010 | 0,456 | 0,323 |

- Los topes del desplazamiento salen de `altoConPie` (`metrics.contentHeight`): en la vista de abrir se baja hasta
  dejar el suelo a tres cuartos de la ventana.
- **Más lejos que la vista de abrir, el margen para moverlo se va cerrando** (`clampOffsets`): en la mínima no
  queda ninguno y el mueble está centrado con su pie. Sin eso, al alejar desde el centro de la ventana el pie
  asomaba por abajo aunque cupiera.
- En una ventana de pie (más alta que ancha) manda el ancho: el pie se ve ya al abrir, en el hueco de debajo, y al
  alejar más solo entran los altavoces.
- Los guiones de `design/` que contaban «veces el encaje» con `__synthNavState.getMinScale()` usan ahora
  `escalaDeAjuste()`.

### Al aplanarse el mueble

Nada especial: el pie sigue colgado del reposabrazos y baja con él, con su misma animación; el suelo queda más
abajo (`suelo` depende de la inclinación). La sala hace lo mismo (apartado siguiente).

### Comprobado

- Tests: `tests/utils/muebleGeometry.test.js` (medidas, la foto, la cuenta a 0°, 40° y 67°),
  `tests/utils/escenaMueble.test.js`, `tests/ui/vistaHibrida.test.js`, `tests/ui/posturaViva.test.js` y
  `tests/ui/pieDelMueble.test.js` (la navegación de verdad sobre jsdom: abrir igual que sin pie, alejar hasta que
  cabe entero y centrado, volver, bajar hasta el suelo, el margen que se cierra y el umbral del aplanado).
- A ojo: `node design/mueble/capturar_pie.mjs <carpeta>` saca abrir, bajar, alejar y aplanado en móvil, tableta y
  escritorio (`BUSQUEDA='?hibrida=0'`, `MODO=pip`). Y `node design/mueble/ver_pieza.mjs <svg> <png>` pasa una
  pieza a PNG.
- `src/pruebas/techo/escena.json` no cambia: esa prueba no lleva el pie.
- En verde: `npm test` (5817) y los siete guiones del encargo. En `probar_mirada`, el pellizco de alejar acaba
  ahora a 0,92 veces la vista de abrir: antes paraba solo en ella, y más lejos el mueble termina centrado.
- **Fluidez**: `probar_contador` da lo mismo con el pie que sin él, en el Chromium de pruebas (que pinta por
  software): 18 y 19 fps en el recorrido automático, 29 y 27 con dos dedos. Es una pieza más en el lienzo, con una
  textura de 4 MB. **En el móvil no está medido**: falta pasar `?contador=1` en el aparato.

## La sala, en la aplicación (20-dic-2026): hecha

La pared y la moqueta de la maqueta aprobada, detrás del mueble: en el modo zoom, en el modo Ventanas y sin WebGL.
En la vista plana (sin mueble) el fondo sigue negro.

### Qué hay

- **Cinco imágenes, 92 KB en total** (`src/assets/panels/sala_*`), que saca `design/mueble/sala.py` de las fotos del
  repo y de `proporciones.json` (`sala`):

  | Imagen | Qué es |
  |---|---|
  | `sala_pared.jpg` (2048 × 256, mosaico) | de junta a junta (1881 px), con el perfil de la junta de `fotos/04` en el centro |
  | `sala_moqueta.jpg` (512 × 512, mosaico) | la moqueta de `fotos/16`, 768 px de lado |
  | `sala_luz.png` (512 × 256) | en la pared: menos luz abajo y a los lados, y la sombra del mueble |
  | `sala_suelo.png` (4 × 512) | en el suelo, según lo lejos que esté: el rincón con la pared, y más claro hacia quien mira |
  | `sala_sombra.png` (128 × 128) | la sombra del mueble en el suelo: una mancha de bordes blandos |

- **El grano es ruido de fase aleatoria**: con el espectro del recorte de la foto y las fases al azar. Da la misma
  textura, casa por los cuatro lados y no se ve el dibujo repetido, como sí se veía en la moqueta de la maqueta.
- **Dónde va cada cosa** lo dice `cajasDeLaSala` (`muebleGeometry.js`). La pared es un plano vertical a 1050 px por
  detrás de los paneles, y el suelo, el único horizontal, a la altura `suelo`. Un test comprueba que el pie se apoya
  en él: ni flota ni se hunde.

### Cómo se pinta

- **En el lienzo**: cinco rectángulos más, debajo de todo. El sombreador ya no sabe solo de «de frente» e
  «inclinado»: cada plano son cuatro números (`planos` en `escenaMueble.js`, `uPlano` en `pintorMueble.js`), y el
  suelo es otro. Los mosaicos se repiten (`REPEAT`), con lados potencia de dos por WebGL 1. Unos 5 MB en la tarjeta. Se cargan
  antes que las piezas del mueble, porque en el lienzo no hay otro fondo; si fallan, se ve todo lo demás y sale el error.
- **En HTML** (modo Ventanas y `?hibrida=0`): dos cajas, `.mueble-sala-pared` y `.mueble-sala-suelo`, con las mismas
  imágenes de fondo. El suelo va simplificado: la moqueta sin perspectiva y su luz en un degradado por filas. Con la
  híbrida no se pintan: el lienzo está siempre debajo, también de cerca.
- **Al mover la vista de lado**, la pared se corre al revés que el pupitre, un 15 % de lo que se mueve quien mira.
- **Al aplanarse el mueble**, la pared no se mueve y el suelo baja con el pie, con su misma animación (lo propuesto).
- **La navegación no cambia**: se aleja y se desplaza lo mismo que antes. La sala se pinta 12000 px a cada lado, de
  sobra hasta para una ventana de 4:1 o un móvil de pie.

### Comprobado

- En verde: `npm test` y los siete guiones del encargo. Los tests de la sala, en `tests/utils/escenaMueble.test.js` (el
  pie apoyado, las juntas en su sitio, lo mismo en HTML que en el lienzo, ninguna rendija) y `tests/ui/vistaHibrida.test.js`.
- **Solo se pinta lo que asoma** (`sinLoTapado`, en `escenaMueble.js`): se deja sin pintar la columna que tapan el
  armario, el pupitre y el pie. Pintada entera, `probar_contador` bajaba de 18-19 fps a 9 en el Chromium de pruebas
  (que pinta por software); así se queda en 15. Las capturas son las mismas, píxel a píxel.
- Probado y quitado, porque no ganaba nada: sin filtro anisótropo en la pared y las sombras, y sin mezclar en lo opaco.
- **En el móvil no está medido.** Si allí se notara, lo siguiente es quitar la segunda pasada de la pared (la de la luz),
  mezclándola con el mosaico en el sombreador.

### Visto en las fotos de internet, y no puesto

En las de 2019 y 2021 la pared lleva también una junta horizontal por encima del mueble y la moqueta es de un gris más claro, con
luz de día. La sala va como en la maqueta que Carlos dio por buena.

## Los Genelec, en la aplicación (20-dic-2026): hechos

Dos Genelec 1024B sobre sus cajones negros, uno a cada lado. Maqueta en `maqueta/genelec_lados.jpg`
(`design/mueble/maqueta_genelec.py`): A, de frente y pegados al mueble; B, girados 25° hacia quien toca. **Carlos eligió la B.**

- **Una imagen de 29 KB** (`sala_genelec.webp`, 1024 × 2048) que dibuja `design/mueble/genelec.py` en 3D, con la cámara de
  la web y las medidas de la ficha (900 × 495 × 464 mm, sobre cajones de 880 mm). Lleva sus sombras, la de la pared y la
  del suelo. Es el de la derecha; el de la izquierda es el mismo, del revés.
- **Cómo se pinta**: una lámina de frente por altavoz (`cajasDeLosGenelec`), entre la sala y el mueble. En el lienzo son dos
  rectángulos más; en HTML, dos cajas. Al mover la vista de lado se corren con su profundidad, pero el dibujo no gira.
- **Al aplanarse el mueble**, bajan con el suelo.
- **La altura de los ojos** con la que están dibujados es la del pupitre a 67° (`sala.genelec.ojos`). Si esa
  inclinación cambiara, un test avisa de que hay que volver a pasar el generador.
- **Cuánto se ven**: al alejar del todo, los dos enteros, en cualquier ventana (pedido por Carlos el mismo día).
  `getMinScale()` baja hasta que cabe `cajaEntera` (`muebleGeometry.js`): el mueble hasta el suelo y los dos altavoces, que
  asoman 145 px por encima. La vista de abrir no cambia: ahí apenas asoman por los lados, aunque su sombra en la
  pared sí se ve. La mínima: móvil apaisado 0,099, tableta 0,202, escritorio 0,300.
- El altavoz de la foto de 2021 casa con el 1024B; el de la de 2019 parece otro modelo, más pequeño (en torno al 60 %).
- **Fluidez**: `probar_contador`, en el Chromium de pruebas (que pinta por software), da 14 fps; con la sala sola eran 15, y sin ella,
  18-19. **En el móvil no está medido**: falta pasar `?contador=1` en el aparato.
- La compilación solo dejaba fuera del CSS los SVG de `panels/`, y las imágenes de la sala la rompían. Arreglado, con un test
  que compila de verdad (`tests/tools/build.test.js`).

## El remate de los costados (20-dic-2026): hecho

Carlos, al verlo de cerca: «parece cortado, raro». Las tablas del reposabrazos eran dos rectángulos que acababan a
escuadra, a la altura del cuero. Mirado en las fotos de internet de 2019 (de frente y de lado) y en el cartel de 2024:

- la **esquina de arriba**, donde el canto inclinado se dobla hacia abajo, es redondeada, y el doblez coge la luz;
- de ahí **cae a plomo**, como el resto del mueble. En la foto de 2019 se ve metida hacia dentro según baja, pero es
  el gran angular: ahí también se cierran los lados del pie. En la frontal del cartel y en la de lado, no (lo corrigió
  Carlos, que vio raro el primer intento);
- acaba **antes que el cuero**, al 87 % de su alto, con el canto de abajo recto;
- el **cojín es redondo por los extremos**: corto por arriba y muy tendido por abajo, donde cuelga por debajo de la
  madera. Por el hueco de arriba se ve en sombra la cara de dentro del costado.

Está en `generar_mueble.py` (`PUNTA`, `punta()` y el recorte de las esquinas en `pupitre()`). Son los mismos dos SVG
de antes, con transparencia en las esquinas: ni una pieza ni un dibujo más.

## El panel 7 en relieve (20-dic-2026): hecho

Pedido: que en perspectiva el panel 7 «tenga sobresaliendo las perillas, los joysticks, etcétera, igual que se ve en
las fotos». Carlos vio la maqueta (la lámina, en `maqueta/panel7_relieve.jpg`), la aprobó tal como estaba («Adelante así») y
está en la aplicación, en el modo zoom con el lienzo WebGL. El modo Ventanas y el caso sin WebGL se quedan como estaban.

### Las alturas

Sacadas de `fotos/11` (desde arriba) y `fotos/00` (de frente, a la altura de quien toca) con
`design/mueble/medir_mandos_panel7.py`: se calibra la cámara de cada foto con el marco y los rótulos del panel, que se
conocen, y cada pieza se mide por dónde cae su cara de arriba. El marco casa a 1,0 px de la foto en la 11 y a 0,56 en
la 00. El resultado está en `design/mueble/mandos_panel7.json`, en px del panel (760):

| Mando | Altura | Forma |
|---|---|---|
| Perilla | 31 (30,4 y 33,1) | casi un cilindro: radio 17,5 abajo y 16 arriba |
| Clock Rate | 38 (35,5 y 42) | faldón cromado y dial de 9, y encima la perilla, radio 13 a 11,5 |
| Joystick | 35 | palo que se abre en un botón de radio 8,5, en una cazoleta de 77 de ancho |
| Tecla | 31 | zócalo negro de 11 y la tecla en tronco de pirámide |
| Deslizador | 14 | asa en trapecio, como su dibujo |
| Palanca | 16 | tuerca de 3 y palanca inclinada 3,4 |

### Cómo se pinta

Cada mando es una pieza hueca, de discos y cajas apilados, puesta sobre su dibujo. **Lo que se ve desde arriba lleva la
textura del propio panel, en su mismo sitio**; las paredes, un color. De ahí salen las dos cosas que se pedían:

- **Enseña su valor de ahora**: el capuchón es la imagen del panel, con su color, y la escala girada queda en la
  chapa, a su alrededor. Lo que se mueve de sitio (deslizadores, palancas, joysticks, teclas) se lee del panel en el
  momento de fotografiarlo, así que la forma y la imagen son siempre de entonces.
- **Vuelve a su sitio sin salto**: la altura de todo va multiplicada por lo que queda de perspectiva, y con 0 cada cara
  cae en su dibujo. Lo que no está dibujado de frente (el palo del joystick, las palancas, las sombras) se va con un
  fundido por debajo de 0,35, y las paredes se tiñen de lo que hay dibujado debajo por debajo de 0,2. Esto último no
  estaba en la maqueta: ahí la imagen en plano era idéntica porque con 0 no se pintaba nada, pero justo antes quedaba un
  cerco alrededor de las perillas y de las teclas, que desaparecía de golpe.

En perspectiva los mandos de delante tapan rótulos de los de detrás, como en el de verdad. No se manejan ahí, así que
no estorba: al ampliar, el pupitre se aplana.

### Cómo está hecho

- `utils/relievePanel7.js`, la forma: los triángulos de cada mando, de lejos a cerca. Guarda los de cada uno y solo rehace
  el que se ha movido (1 ms; todos, 13). Los perfiles salen de `mandos_panel7.json` con
  `design/mueble/generar_relieve.mjs` (`utils/perfilesMandos.js`). **Los sitios y el recorrido de los deslizadores no
  están copiados**: se calculan de `panel7.blueprint.js` con `utils/panel7Geometry.js` (`channelPlacement` y
  `joystickPlacement` hacen la cuenta de la hoja de estilos). Los del JSON, medidos, solo sirven para comprobarlos.
- `ui/pintorRelieve.js`, los sombreadores: un dibujo más detrás del rectángulo del panel 7. Cuánto sobresalen lo dice la
  escena (`relieve` en la pieza, y `alzado`). Si no compilara, se dice en el registro y los mandos se ven planos.
- **Forma y textura, del mismo momento**: `instantaneasPaneles.js` lee los mandos al copiar el panel (`leer`) y
  `vistaHibrida.js` sube las dos cosas juntas (`ponerMandos`). Si solo se rehace un trozo de la textura, cambian solo los mandos
  que caen en él. La maqueta no lo hacía, y tras mover un deslizador de cerca lo habría dejado donde estaba.
- **El panel vivo no lo tapa**: en cuanto el pupitre deja de estar plano, el panel 7 va en su textura aunque acabe de
  cambiar. Si se mueve un mando y se aleja en el acto, antes de que la textura se ponga al día (unas décimas), se ve un
  momento como estaba; al parar se rehace. Es a propósito: la alternativa era que el relieve apareciera de golpe.
- **En su ventana flotante** no está en la escena, y no se pinta. **Al perderse el contexto WebGL** se rehace todo: los
  mandos vuelven con la textura nueva.

### Comprobado

`design/mueble/probar_relieve.mjs`, en un Chromium como el móvil y como un ordenador: cada mando a menos de 0,1 px de donde lo
pone la web; a una diezmilésima de quedar plano, ni un píxel que cambie en más de 10 de 255; al alejar con un deslizador
recién movido, el panel nunca va vivo con el pupitre inclinado; en su ventana no se pintan; y tras perder el contexto
vuelven idénticos. La imagen en perspectiva es la de la maqueta aprobada. Con tests: `relievePanel7`, `pintorMueble`,
`escenaMueble` y `vistaHibrida`.

### Lo que cuesta

Un solo dibujo más por fotograma, 5.802 triángulos en un búfer que solo se rehace cuando se mueve un mando, sin búfer de
profundidad (van ordenados de lejos a cerca) y sin texturas nuevas. Plano, nada. Aquí, que pinta
por software, el fotograma del móvil pasa de 73 a 80 ms; el de ordenador varía más que eso de una medida a otra. Para una
tarjeta gráfica de móvil es poco, pero **no está medido en el aparato**: falta pasar `?contador=1`.

## El hueco de abajo (20-dic-2026): el logo, a los cajones; el hueco del mueble, para el teclado

**Decidido por Carlos, tras ver las maquetas:** en el hueco del mueble «no vamos a poner nada de Fuzzy Gab», porque ahí va el teclado
(apartado siguiente). El logo, en los cajones de los Genelec, «aprovechando las partes oscuras de abajo»: es la A. Las B, C y D,
descartadas. **Hecho** con el teclado: el logo y, debajo, el nombre del Gabinete (ver «Los rótulos», más abajo).

Carlos, en el móvil: abajo, en el mueble y en los cajones de los altavoces, «hay mucho hueco vacío»; propone poner el logo de
Fuzzy Gab «y cosas así». Cuatro maquetas sobre la web de verdad, en `design/mueble/maqueta-hueco-pie/index.html`. **En la web no
hay nada hecho.**

| | Qué es | Pegas |
|---|---|---|
| A | El logo en blanco, rotulado en los cajones, y debajo el nombre del Gabinete (variante: chapa blanca, con el logo en su color) | La puerta se queda lisa |
| B | Placa de aluminio con el logo, en la madera del pie | Parece la marca del fabricante; los cajones, lisos |
| C | Rótulo blanco de 83 × 23 cm, en el suelo y apoyado en el pie | Se lleva la mirada; tapa parte del pie |
| **D, la recomendada** | El logo en los cajones y, en la puerta, una placa solo con el nombre del Gabinete | La placa no está en el Synthi de verdad |

- **Nada de esto es del instrumento histórico.** Los cajones y el rótulo son de la sala; las placas de B y D van en el mueble.
- **Lo que hay en la sala de verdad** (foto de 2021, `fuzzygab.uclm.es/1561/`): tres rótulos blancos detrás del Synthi, de la
  facultad de Bellas Artes, la UCLM y FUZZYGAB.4. Y delante de la puerta, el teclado doble, que Carlos no quiere por ahora.
- **El logo** es «FUZZYGAB.4», negro sobre blanco. El de `uclm-fuzzygab.jpg` mide 300 px; el de las maquetas es el de su web
  (850 px, `fuzzygab.uclm.es/wp-content/uploads/2020/11/fuzzy.png`), que no se ha copiado suelto. **Para la web hay que pedirles el vectorial**, y en A y
  D, preguntarles si les parece bien en blanco.
- **No se ve al abrir**: la vista de entrada corta por el reposabrazos. Aparece al alejar o al bajar.
- **Si se hace**: la lámina del altavoz es una sola y la de la izquierda va del revés, así que el logo se leería al revés; y tiene
  0,56 px por px de la web, poco para las letras finas de cerca. Hace falta una imagen propia para el rotulado, distinta en cada lado. La placa puede ir en
  `mueble_pie.svg`: en el lienzo, a media resolución, basta con todo a la vista; de cerca la pinta el SVG.
- Se rehacen con `design/mueble/maqueta_hueco_pie.py` y `capturar_hueco_pie.mjs`.

## El teclado, en su sitio (20-dic-2026): hecho y publicado

Pedido por Carlos: el teclado doble, que hoy solo sale en su ventana flotante, va **fijo delante de la puerta del pie**, «a no ser que
se despliegue»; con perspectiva; «cuando se aplana todo, también se aplana el teclado»; «se interacciona con él igual que con el
resto». Lo más fiel posible: rehacer medidas y colores y **ponerle el pie, que no tiene**. Mirar todas las fotos, las de casa y las de internet.
Esto deja sin efecto los «el teclado, por ahora, no» de más arriba.

### Lo que había

- `ui/keyboardWindow.js`: ventana propia (no es una de las de `pipManager.js`), con su arrastre, su tamaño, su menú, las teclas con
  varios dedos y la nota retenida, y MIDI Learn. El sonido está en `modules/keyboard.js` y su worklet, y **no hay que tocarlo**. Su visibilidad se guarda
  en el navegador y en los patches (`keyboardVisible`).
- `assets/panels/keyboards.svg`, 968 × 338 mm, visto desde arriba. Las teclas llevan por nombre su nota (`upper-C4`,
  `lower-Cs3`…) y de ahí salen el toque, el MIDI y la sala: **los nombres se conservan**.

### En qué no se parece al de verdad

Leído a ojo en las fotos de 2019 (de frente) y 2021 (de tres cuartos) de la tabla de «Fotos de Cuenca en internet», y en `fotos/00`:

| | Dibujo de antes | El de Cuenca |
|---|---|---|
| Caja | Madera por todas partes | Negra; la madera, solo en los dos costados, rojiza y con el canto de delante en bisel |
| Frente | Una tabla de madera lisa | Negro, con dos placas blancas atornilladas: EMS a la izquierda y SYNTHI 100 a la derecha; una etiqueta de inventario en el centro |
| Detrás de las teclas | Tira negra | Tapa negra con grano de cuero, que se mete bajo el reposabrazos |
| Los dos teclados | En el mismo plano | Escalonados: el de arriba, más alto y más atrás |
| Teclas blancas | Blanco frío | Marfil |
| Pie | No tiene | Patas negras de tubo, a cada lado, hasta el suelo |

En la de 2019 ocupa de ancho alrededor del 58 % del reposabrazos (765 px de 1320, sin corregir la perspectiva). Con los 79 in del mueble serían unos 1160 mm,
más que los 968 del dibujo. **Era la perspectiva**: corregida, son 980 (ver «Medido», más abajo).

### Propuesta

- **Una pieza más de la escena**, delante del pie y debajo del reposabrazos: las teclas, en un plano casi horizontal (como el pupitre, con su
  propia inclinación); el frente con las placas, vertical; las patas, hasta el suelo, con su sombra en la moqueta. Detrás se sigue viendo la puerta.
- **Al ampliar**, el plano de las teclas gira hasta quedar de frente, con la misma animación que el pupitre (`inclinacion` y
  el aplanado de `muebleGeometry.js`), y el frente y las patas bajan con él.
- **Se maneja como un panel del pupitre**: en perspectiva, de lejos, el toque es para acercarse; plano, las teclas suenan.
  En el lienzo WebGL va en su textura; de cerca, su SVG vivo. Las teclas pulsadas (MIDI, sala) se tienen que ver hundirse también de lejos
  (`ui/capasVivas.js`).
- **Desplegado**, sale a su ventana como las demás, con su hueco: se ven la puerta y las patas. Al cerrarla, vuelve.
- **Al abrir la web no se ve**, como el pie: la vista de entrada no cambia salvo que Carlos lo pida.
- En la vista plana (sin mueble) no hay dónde ponerlo: ahí sigue solo en su ventana.

### Medido (20-dic-2026)

`design/mueble/medir_teclado.py` ajusta a la vez tres fotos (la de frente de matrixsynth, a su tamaño original de 4032 × 3024; la de tres cuartos de
liberaldecastilla, y la de prensa de 2021 por el otro lado) con las 36 teclas blancas de 23,5 mm como regla. En mm; el origen es el canto
delantero de las teclas de abajo, la altura sube y el fondo crece hacia quien toca.

| | |
|---|---|
| Ancho total | **980** (interior, 947) |
| Teclado de arriba | 115 más atrás y 52 más alto |
| Costado de madera | frente de −62 a +12; bisel hasta 95 hacia atrás y +77; canto plano hasta 307 hacia atrás |
| Placas | EMS, de −423 a −243; SYNTHI 100, de 165 a 422; las dos, de −13 a −63 |
| Patas | tubo de 28, ejes a ±460; abiertas en A, hasta 663 por debajo |
| Error medio | 4,4 px en la de frente y 1,7 en las otras dos; patas, 2,2 |

**Supuesto, no medido:** las blancas, de 150 mm a la vista. **Lo menos seguro:** la altura, unos 665 mm del suelo a las teclas; se acota a
que la caja quepa bajo el reposabrazos (762 mm). La ficha de 1977 no da ninguna medida del teclado, y el Handbook solo aconseja ponerlo en
ángulo recto, a la derecha. Ni los manuales ni las fotos de casa añaden nada a las de internet.

### La maqueta (20-dic-2026)

En `design/mueble/maqueta-teclado/` (`index.html`). Carlos, al verla: «¡Perfecto! Los logos del Gabinete, ponlos»: el del teclado y el de
la regleta de conectores, que es la misma etiqueta. El código de la maqueta ya no está: es el de la aplicación.

### Cómo está hecho

- **El dibujo**: `design/mueble/teclado.py` genera `assets/panels/keyboards.svg`, desplegado, de 980 × 481 mm, con los 122 nombres de
  tecla de siempre. Es el mismo para la ventana, el sitio en el mueble y la textura.
- **El volumen**: `utils/volumenTeclado.js`, sin DOM. Cada vértice tiene dos sitios, el de la perspectiva y el del plano, y va de uno a otro
  en línea recta según el coseno de la inclinación; en plano coincide punto por punto con el SVG. Se pinta de lejos a cerca, sin búfer de
  profundidad (`ui/pintorTeclado.js`), en el lienzo del mueble o, sin él (modo Ventanas, `?hibrida=0`), en uno propio.
- **El sitio**: `ui/tecladoEnMueble.js`. Hay un solo SVG vivo, que `ui/keyboardWindow.js` lleva y trae entre el mueble y su ventana: por eso
  el sonido, el MIDI y la sala no se han tocado.
- **Los toques**: de lejos, acercan. Plano y con 300 px de ancho o más, suena, y los dedos que empiezan en una tecla no mueven ni amplían la
  vista: se hacen acordes. Doble toque en la madera o el cuero, vuelta a la vista general. En el modo Ventanas, un toque lo saca.
- **Mantener una tecla no saca el menú**, ni en el mueble ni en la ventana, ni tampoco el botón derecho sobre ella (27-dic-2026); se saca desde el cuero o la madera, y ahí está el MIDI Learn de los dos teclados.
- **Las teclas pulsadas** se ven también de lejos y en perspectiva, con otro tono las de otro aparato de la sala.
- El teclado está 850 mm por delante y con 8° de caída. Más cerca de la puerta o más inclinado, el reposabrazos tapa el teclado de arriba.
- Los pies quedan más abajo que el mueble y cuentan en `altoConPie`: alejado del todo, todo se ve un 13 % más pequeño en el móvil
  (0,099 → 0,086) y un 5 % en 1600 × 900 (0,253 → 0,240). El encuadre de entrada no cambia:
  del teclado se ve el borde de arriba en el móvil apaisado, y casi todo en 1600 × 900.

### Los rótulos

- **Los cajones**: `design/mueble/rotulo_cajones.py <fuzzy.png>` hace `sala_rotulo_izq.webp` y `sala_rotulo_der.webp`, ya girados con su cajón (la
  lámina del altavoz se usa del revés a la izquierda, y el logo se leería al revés). Sale de un logo de 850 px: si algún día está el
  vectorial, basta con volver a pasarlo.
- **La etiqueta del Gabinete**, la misma en el frente del teclado y en la regleta de conectores, leída en las fotos de los jacks: 1983–2006. Las
  placas de la regleta llegan ahora hasta el riel, que es lo que deja sitio a la etiqueta.

### Comprobado

- `npm test`, 6100 en verde, y `design/mueble/probar_teclado.mjs`, en móvil apaisado, móvil de pie y ordenador, con la híbrida, sin ella y en el modo
  Ventanas. Los guiones de «Para seguir», también, salvo `probar_trozo` en el panel 2, que ya fallaba antes con las mismas cifras (10004
  valores, ninguno mucho). `probar_relieve` contaba el teclado como mandos: ahora los distingue.
- **La carga** (`escena_lista.mjs`, tres vueltas, lo publicado frente a esto): igual en un ordenador (5,1 s); con la CPU a un cuarto, de 17,3 a 17,7 s;
  como un móvil muy lento, de 25,6 a 26,5 s. Es lo que cuesta una textura más.
- Las capturas y el vídeo se hacen con `design/mueble/retratar_teclado.mjs <carpeta> <salida>`.
- **La fluidez, en el móvil de Carlos** (20-dic-2026, ya publicado; Mali-G57, 764 × 324 a 3×, 60 Hz, `?contador=1`): cinco gestos de ampliar, alejar y
  mover, entre ×0,8 y ×2,4, todos a 60 fps, peor fotograma 17 ms y ninguno largo (0 de 383). Igual que antes de los 67°, y ahora con el pie, la sala, los
  altavoces, el relieve y el teclado. Al parar, 2 paneles vivos en 268 ms. La vista sale de 22 a 37 ms tras moverse el dedo.

## La vista de abrir, con todo (20-dic-2026): hecha

Carlos, con una captura de su móvil alejado a mano: «quiero que al inicio ahora se vea así más o menos». Su captura, medida, está a 0,104: justo
la escala con la que cabe el mueble de arriba abajo, hasta donde apoya su pie. Esa es la regla (`cajaDeAbrir`, en `muebleGeometry.js`):

- **Apaisada**, el mueble hasta el suelo y los dos altavoces enteros. No cuentan las patas del teclado, que están más cerca y bajan más, ni lo que los
  altavoces asoman por encima: en el móvil se cortan un poco, como en su captura.
- **De pie**, el ancho del mueble: con los altavoces se quedaría en dos tercios.

  | Ventana | Antes | Ahora | Mínima |
  |---|---|---|---|
  | Móvil apaisado, 764 × 324 | 0,183 | 0,104 | 0,086 |
  | Tableta, 1280 × 800 | 0,307 | 0,202 | 0,202 |
  | Escritorio, 1900 × 1010 | 0,458 | 0,300 | 0,270 |
  | Móvil de pie, 360 × 764 | 0,086 | 0,086, centrado con su pie | 0,057 |

- **Después, el encuadre de Carlos** (el mismo día): lo dictó con el medidor del contador (`?contador=1`, línea «encuadre»), en su
  móvil a 764 × 360: de −231 a 2572 de alto y 5948 de ancho, en las medidas del mueble (el pie apoya en 2967). Es `ENCUADRE_DE_ABRIR`,
  centrado de lado y sin margen, y entra entero en cualquier ventana apaisada: en las menos apaisadas se ve más suelo y más pared,
  y siempre se leen los rótulos de los altavoces. A 764 × 360 sale a 0,128; a 764 × 324, 0,116; tableta, 0,215; escritorio, 0,319.
  De pie, lo de la tabla. Alejado, el margen de alto se cierra solo al 60 % (`CIERRE_MAXIMO`): lo pidió para poder correrlo un poco.
- **El doble clic y el doble toque vuelven a ella**: sigue saliendo de una sola función, `vistaDeAbrir` (antes, `vistaDeEncaje`).
- **«La del encaje» no cambia** (`escalaDeAjuste`, el mueble sin pie): de ella salen los umbrales del aplanado y del doble clic, la resolución de las
  imágenes y el tamaño de las ventanas. Así que al ampliar desde la de abrir se aplana a 2,3 veces en el móvil, a la misma escala que antes.
- **En el modo Ventanas y en la vista plana, lo de antes.** En Ventanas la vista está quieta: no se podría acercar, y los paneles se quedarían
  pequeños para tocarlos.
- El margen para mover la vista (`clampOffsets`) se cierra hacia el centro de la de abrir, y solo más lejos hacia el del todo: si no, al tocarla, daba
  un salto. De paso, de pie ya no lo da: antes, al primer toque, el mueble se iba a otro sitio.
- Tests: `pieDelMueble`, `vistaOptima` y `modoZoom`. Capturas, `design/mueble/capturar_pie.mjs`, que ahora saca también el móvil de pie.

## Para seguir (encargo, 19 y 20-dic-2026)

Lo encargado está hecho, publicado y medido en el móvil de Carlos: 60 fps.

Opcional y solo si lo pide, el armazón entero de foto.

- La fluidez en el móvil no puede empeorar: 60 fps, peor fotograma 17 ms, medido el 20-dic-2026 con todo puesto.
- Antes de publicar, en verde: `npm test`; en `design/zoom-general/`, `probar_hibrida`, `probar_contador`,
  `probar_mandos`, `probar_trozo` y `probar_toque`; en `design/cabeceras-matrices/`, `probar_cabeceras` y `probar_arrastre`; y
  `design/mueble/probar_mirada`, `probar_relieve` y `probar_teclado`. Luego, restaurar las capturas y `medidas.json` que cambien, y borrar las capturas
  nuevas que dejan sin versionar. Ya fallaban de antes `probar_trozo` en el panel 2, `design/mueble/probar_halo` y
  `design/zoom-general/probar_aplanado` (mide el HTML, no el lienzo).
- Las cifras, las agujas, las luces y el tubo ya no van en las texturas (`ui/capasVivas.js`): `probar_hibrida`,
  que fallaba por ellas en el panel 2, vuelve a pasar; `probar_trozo`, ahí, no del todo.
- `generar_mueble.py` necesita `fonttools`, `pillow` y `numpy`, y `sala.py`, los dos últimos (un entorno virtual fuera
  del repo vale). Después de tocar un generador, pasarlo: la pieza del pie se había publicado sin el último retoque.
- La web la ve gente: se publica con el visto bueno de Carlos. `npm run build:web:test`, commit de `docs/`, push y comprobar la versión en Pages. Sin
  releases.
- Se trabaja en un worktree propio desde `origin/main`.

### El atasco de la vuelta con doble toque (20-dic-2026; cazado el 21; el primer arreglo no basta)

En el móvil de Carlos, la vuelta a la vista de abrir (×1,8 → ×0,6) se atascaba a veces unos 430 ms «sin script». En lo
publicado, que vuelve a ×1,0, no le pasaba. Su pista: si tras acercarse tocaba un mando, la vuelta iba suave.

- **En casa no sale**: Chromium pinta allí sin tarjeta gráfica (SwiftShader y compositor por software). Las trazas de la
  rama y de main son iguales y al volver no se rasteriza nada (`design/zoom-general/medir_vuelta_doble_toque.mjs`).
- **En su móvil, manejado por adb, tampoco**: `design/zoom-general/trazar_movil.mjs` maneja su Chrome por la depuración
  remota (`adb forward tcp:9223 localabstract:chrome_devtools_remote`, con Chrome delante y la pantalla apaisada) y graba
  una traza de todo el navegador. Probé 24 vueltas: los paneles 1 a 4, con y sin mover un mando, y esperando entre 0,1 y 4 s
  antes de volver. Todas fueron a 60 fps y el peor fotograma tardó 33 ms. Con toques sintéticos y a 764 × 212, no se reproduce.
- **Con sus dedos sí sale (21-dic-2026).** `MANUAL=150 node design/zoom-general/trazar_movil.mjs …` graba la traza
  mientras él hace los dobles toques, y apunta todos los gestos del contador (que guarda solo 5) con una marca en la
  traza. Hubo que quitar de la traza `v8` y `devtools.timeline`: el hilo del audio (AudioWorklet) mete unos 30 000
  sucesos por segundo y llenaba el búfer de Chrome a los 28 s. De 7 vueltas, 2 se atascaron: la 1.ª, 914 ms, y la 2.ª,
  548 ms. Las otras 5 fueron a 60 fps. `design/zoom-general/atasco_traza.mjs` lo lee:
  - **Lo que atasca es pintar teselas en la tarjeta.** En el hueco, el hilo principal de la tarjeta (CrGpuMain) pasa
    750 a 850 ms en 45 a 53 `RasterDecoderImpl::DoEndRasterCHROMIUM::Flush`, unos 15 ms cada uno, y crea 37 a 44
    imágenes nuevas (`SharedImage` de 1152×288 o 2304×288: teselas de una capa del DOM). En las vueltas buenas crea
    una sola imagen, la de la pantalla. El guion de la página no hace nada en ese rato.
  - **No depende de la espera.** Las malas esperaron acercado 0,4 y 1,1 s; las buenas, de 0,4 a 4,6 s. Fueron las dos
    primeras vueltas de la pestaña: después Chrome ya tenía esas teselas hechas.
  - Lo que queda: saber **qué capa** es, la que a ×0,7 se ve y a ×1,0 no, o que cambia de escala de pintado. La
    sospecha está en las piezas del mueble, la sala o los altavoces si van en el DOM. Se puede mirar con el dominio
    `LayerTree` de la depuración remota en su móvil (capas, tamaño y nodo), en la vista de abrir. Después, o se
    pinta en el lienzo o se prepara de antemano, al cargar.
- **Las capas (21-dic-2026, en su móvil, 764×268).** `design/zoom-general/capas_movil.mjs` (dominio `LayerTree`) lista
  las capas del DOM que pinta Chrome. En la vista de abrir (×0,61) son las **piezas del mueble, `<img>` de unos
  10 000 × 3 000 px**: el pie (9840×3867, con `backface-visibility: hidden`), el armario, la luz, el pupitre (con
  transformación 3D, la perspectiva) y el reposabrazos, todas con `will-change: opacity`. Se pintan a escala 0,096–0,112.
  Acercado a un panel (×2,06), las mismas piezas pasan a escala 0,325: el armario cambia a `mueble-armario-plano`, el
  pupitre pierde la transformación 3D y aparecen el teclado (4972×3786) y los paneles 1 y 2. Al volver, el pie, el
  pupitre y el reposabrazos se pintan otra vez (`paintCount` sube). Sumadas a escala 0,325, esas piezas dan unos 15
  millones de píxeles: unas 50 teselas de 1152×288, justo las que pinta la tarjeta en las vueltas atascadas.
- Lo que queda probar: si el atasco es pintar de nuevo esas piezas al volver de plano a perspectiva, y por qué en lo
  publicado (vuelta a ×1,0) no pasa. Caminos: no cambiar la clase ni la transformación de las piezas en la vuelta,
  dejar fuera de su capa lo que no se ve, bajar la resolución de las `<img>` del mueble o pintarlas en el lienzo de la
  vista híbrida, como los paneles.
- **El diálogo que tapaba la pestaña nueva** es «¿Restaurar última sesión?» (app.js, `triggerRestoreLastState`):
  cada pestaña que abren los guiones es una sesión nueva. `trazar_movil.mjs` ahora lo aparta sin contestarlo
  (contestar tocaría sus ajustes) y abre la web sin el service worker, que si no sirve la versión de antes de
  compilar y saca el aviso «Hay una nueva versión».
- **Medido por adb, contando teselas (21-dic-2026).** Con toques sintéticos el fotograma no siempre se atasca,
  pero el trabajo de la tarjeta sí se ve: `design/zoom-general/teselas_vuelta.mjs` cuenta, en el segundo y medio
  tras cada marca `ida-N`/`vuelta-N` de `trazar_movil.mjs`, las imágenes nuevas y las pasadas de pintar teselas.
  En la rama, pestaña nueva, panel 2 y luego panel 1: la 1.ª vuelta creó 96 teselas (1152×256 y 2304×256) y pasó
  765 ms pintándolas (peor fotograma, 166 ms); la 2.ª, 68 teselas y 191 ms. En lo publicado (Pages, vuelta a
  ×1,0), 2 imágenes y 11 ms. Las teselas de 1152×256 son las de las capas grandes del DOM: las piezas.
- **Por qué.** Escondidas en la vista híbrida (`solo-lienzo`), las piezas van con opacidad 0 y `will-change:
  opacity`, a propósito: así la tarjeta guarda lo pintado y volver a enseñarlas tras desplazarse es gratis. Pero
  por lo mismo Chrome las sigue tratando como visibles y pinta lo que entra en la ventana, a la escala de pintado
  que llevaban de cerca. Al alejarse de ×2,1 a ×0,6 entra en la ventana unas 11 veces lo que se veía (el pie, el
  armario y el pupitre enteros), y todo eso se pinta a la escala de cerca: las ~90 teselas. A ×1,0, lo
  publicado, entra la tercera parte y sin el pie, y Chrome no llega a pintarlo a esa escala (2 teselas): el
  umbral exacto es cosa de su compositor y no lo he medido. Que fueran las primeras vueltas encaja: lo ya
  pintado se queda en la tarjeta y la vez siguiente hay menos que pintar.
- **El arreglo (21-dic-2026).** `ponerPiezas` (ui/vistaHibrida.js) tiene ahora `soltar`: al empezar un zoom, al
  pasar un desplazamiento a zoom y al parar lejos, `#viewportInner` lleva además `piezas-fuera`, y las piezas,
  `visibility: hidden` (main.css), fuera del pintado, como ya se hacía con los paneles (`en-lienzo`). Tras un
  zoom lo que tenía pintado no valía de todos modos. Desplazarse de cerca sigue igual, solo con opacidad. La caja
  del teclado se queda (recibe los toques); sus hijos, no. Test: «las piezas salen del pintado tras un zoom o de
  lejos» en tests/ui/vistaHibrida.test.js.
- **Medido el arreglo: no basta (21-dic-2026, 07:50).** Carlos, con sus dedos (versión 0.10.0-20261221.071426):
  «creo que lo ha hecho una sola vez», y las 5 vueltas que guarda el contador, a 60 fps. Por adb, pestaña nueva,
  paneles 2, 1, 3: las vueltas siguen creando 73, 65 y 89 teselas (1152×256 y 2304×256; 453, 140 y 482 ms de
  pintar), y ahora el atasco sale también con toques sintéticos: peor fotograma 515 y 415 ms. O sea, **las
  teselas no son (solo) las piezas escondidas**, o `piezas-fuera` no llega a tiempo. La hipótesis de arriba
  queda sin confirmar; el cambio se queda en la rama de momento (no estorba, el test lo fija), pero hay que
  decidir si se quita.
- **Lo siguiente:** saber de qué capa son las teselas. La traza actual no lo dice (los sucesos de pintar no
  llevan la capa). Caminos: grabar con la categoría `disabled-by-default-cc.debug` (y `cc.debug.display_items`),
  cuyos `RasterTask`/`TileManager` llevan el id de capa, y cruzarlo con `LayerTree` (capas_movil.mjs) en el
  mismo momento; o en la vuelta, con `LayerTree.enable`, ver qué capas cambian de `paintCount` y si las piezas
  tienen `piezas-fuera` puesto. Sospechosos además de las piezas: los paneles (`en-lienzo` con
  content-visibility), el teclado y su lienzo, el contador. Ahora se reproduce por adb: la receta es
  `PANEL=panel-2,panel-1,panel-3 MANDO=nunca ESPERA=1000 node design/zoom-general/trazar_movil.mjs '<web de
  prueba>?contador=1' <traza.json> 3` y luego `teselas_vuelta.mjs <traza.json>`.
- **La capa, por fin (21-dic-2026, mañana).** `design/zoom-general/capas_vuelta.mjs` graba en su móvil, por
  adb, una traza con `disabled-by-default-cc.debug`, cuyo `RasterTask` lleva el id de la capa, y apunta el
  árbol de capas (`LayerTree`) antes, durante y después de cada vuelta, con la escala y las clases de
  `#viewportInner` en cada fotograma. Se lee con `capas_vuelta_leer.mjs`. En la vuelta atascada, 154 de 163
  teselas eran de **una capa que nacía en ese momento**: la de una pieza del mueble (el armario plano,
  `<img>` de 10183×3180), pintada entera a escala de cerca. Y la escala de la vista seguía en ×2,06: lo que
  atasca ocurre **antes de que arranque la vuelta**, no durante.
- **Quién la enseña: el primer toque del doble toque.** `design/zoom-general/clases_vuelta.mjs` (en un
  Chromium de aquí, sirviendo `src/` sin compilar) apunta cada cambio de `solo-lienzo` con su pila. Al
  levantar el primer dedo, `arriba` (ui/vistaHibrida.js) lo tomaba por «un toque para usar un mando» y
  llamaba a `rematar()`: enseñaba de golpe lo nítido de cerca, paneles vivos y piezas del mueble en HTML.
  El segundo toque arrancaba la vuelta con la tarjeta pintando 50 a 150 teselas (medio segundo o más en su
  Mali-G57). Encaja con lo que vio Carlos: si antes había tocado un mando, lo nítido ya estaba y la vuelta
  iba suave; y solo en las primeras vueltas de la pestaña, porque luego esas teselas ya estaban hechas.
- **Y en main pasa lo mismo.** El mecanismo es idéntico. En local, la vuelta rápida pinta 44 teselas del
  armario en main y 88 en la rama. La medida de main de antes (2 teselas, 11 ms) **no valía**: los guiones
  se acercaban «mientras ×<1», y en main la vista de abrir es ×1,0, así que su «vuelta 1» fue una ida y su
  «vuelta 2» una vuelta ya reposada. Ahora se acercan hasta pasar de ×1,5 lo de antes (`trazar_movil.mjs`,
  `capas_vuelta.mjs`, `clases_vuelta.mjs`).
- **`piezas-fuera`, quitado.** La teoría de las piezas escondidas pintándose al alejarse era falsa: con la
  vista ya reposada, la vuelta no pinta piezas ni con `piezas-fuera` ni sin él (en local, 8 teselas, todas
  del contador). Y con `visibility: hidden` Chrome tira la capa de cada pieza y la rehace al enseñarla: lo
  nítido costaba el doble (88 teselas del armario frente a 44). Vuelven a ir solo con opacidad.
- **El arreglo.** (1) Tras levantar el dedo, `rematar` espera `DOBLE_TOQUE_MS` (300 ms, la ventana del
  doble toque de `setupPanelDoubleTapZoom`). Lo cancela otro dedo, y un gesto lo quita (`olvidarLoNitido`).
  Medido en su móvil (0.10.0-20261221.080110): la vuelta 1 pasó de 163 teselas a 4 (las del contador). Pero
  en las vueltas 2 y 3 seguía saliendo el armario plano (55 y 77 teselas): ya no por el remate, sino porque
  la **última tanda de lo nítido por bandas** (`ponerPiezas(true)`) salía entre los dos toques, ya que las
  tandas solo esperaban con el dedo puesto. (2) Así que `aplazarPorDedos`: ninguna tanda (`porTandas`,
  `deUnoEnUno`) sale con un dedo puesto ni en los 300 ms tras levantarlo. Tests: «el primer toque de un
  doble toque no remata lo nítido…» y «entre los dos toques de un doble toque no sale ninguna banda…» en
  tests/ui/vistaHibrida.test.js. Los dos fallan sin su cambio.
- **Medido el arreglo (2) en su móvil (21-dic-2026, 08:40, 0.10.0-20261221.081603, pestaña nueva, paneles 2, 1 y 3).**
  En las dos vueltas en las que el doble toque contó a la primera, 4 y 9 teselas y el peor fotograma de 33 ms
  (antes, 163 y 75 teselas y hasta 233 ms). En la tercera, el doble toque sintético se perdió: la vuelta
  no arrancó hasta el reintento, 2 s después, y entretanto salió lo nítido (el armario plano, 77 teselas,
  un fotograma de 282 ms con la vista aún de cerca). Sin un doble toque que cuente, eso es lo que tiene que
  pasar. Lo dudoso es que las piezas salieran a los 255 ms, antes de que acabara la ventana de 300 ms. O los
  toques sintéticos no llegaron a la página como toques (no movieron `ultimoToque`), o hay otro camino que
  no espera. Para salir de dudas, que Carlos lo pruebe con sus dedos en una pestaña nueva, con
  `MANUAL=150 node design/zoom-general/trazar_movil.mjs …`. Receta: `ESPERA=1000 node
  design/zoom-general/capas_vuelta.mjs '<web de prueba>?contador=1' <salida.json>` y
  `capas_vuelta_leer.mjs <salida.json> 2500`. Si se cae el forward de adb a media medida, rehacerlo y
  cerrar la pestaña que quede.
- **Antes de publicar (21-dic-2026, 09:00), la lista de «Para seguir».** `npm test` en verde, y bien
  `probar_hibrida`, `probar_contador`, `probar_mandos`, `probar_cabeceras`, `probar_arrastre`,
  `probar_relieve` y `probar_teclado` (necesita la carpeta de salida como argumento). `probar_trozo` falla en
  el panel 2, igual que antes (10004). **`probar_mirada` falla**: «ampliado con pellizco (×1,87), el doble
  toque vuelve a la vista de abrir (a 910,99 px, 0°)». El doble toque tras un pellizco no cuenta y la vista
  se queda donde estaba. Falla igual en cee20202, el commit anterior al arreglo del doble toque: viene de la
  vista de abrir, o del ajuste de este guion para ella. Hay que mirarlo antes de publicar, salvo que
  Carlos diga otra cosa.
- **Por qué fallaba `probar_mirada` (21-dic-2026, 10:00).** Era sobre todo del guion, y dejaba ver un fallo
  del gesto. En main pasa entero. Tres cosas:
  - **El guion no daba doble toque.** Cada toque por la depuración remota espera a que la página lo haya
    atendido, y aquí la tarjeta es la CPU (SwiftShader): tras cada toque, en la vista de abrir, el `Commit`
    del hilo principal espera ~230 ms a la tarjeta, que pinta la sala entera. El segundo toque salía a 300–350 ms
    del primero, en el límite de `DOUBLE_TAP_DELAY` (300). Por eso el caso «doble toque» pasaba unas veces sí y
    otras no. Desde el encaje (main) se pinta menos y cabe. En el móvil, con tarjeta, no pasa. Ahora el guion
    da a cada toque la hora del dedo (`timestamp` de `Input.dispatchTouchEvent`): dos toques en 150 ms.
  - **El punto de «fondo» caía en mandos.** Tras el pellizco (×1,87), el punto elegido caía sobre la matriz 6:
    el primer toque ponía un pin y el segundo caía en el pin. Antes, junto al botón de las cabeceras de las matrices
    (14 px), que Chrome se lleva por cercanía y encendía y apagaba. `fondo()` descarta ahora las matrices y las
    cabeceras, y exige 24 px libres de mandos alrededor.
  - **El gesto medía mal.** `setupPanelDoubleTapZoom` contaba el intervalo con `Date.now()` al atender el toque,
    no con la hora del toque. Si la página está ocupada tras el primero (lo que pinta al tocar, un móvil lento), un
    doble toque de verdad se pierde. Ahora usa `ev.timeStamp`, como ya hacía el teclado (`tecladoEnMueble.js`).
    Quizá sea también el doble toque sintético que se perdió en su móvil a las 08:40. El guion lo fija: tras el
    primer toque deja la página ocupada 350 ms, y con `Date.now()` fallan los dos casos. Test estático en
    tests/ui/doubleTapZoom.test.js.
  - Con eso, la lista de «Para seguir» en verde: `npm test` (6115), `probar_mirada` y los demás guiones, salvo
    `probar_trozo` en el panel 2, como siempre (10004).
- **Publicado (21-dic-2026, con el ok de Carlos):** la vista de abrir, el arreglo del atasco de la vuelta y el doble
  toque medido con la hora de cada toque, en Pages como 0.10.0-20261221.093634.
- **`probar_trozo` en el panel 2, arreglado (21-dic-2026).** Lo único que no casaba era el halo de los dos trazos
  verdes del osciloscopio (`.panel2-controls.gould`): en la textura, más ancho y más brillante que en una foto
  hecha en el momento.
  - **La causa: el tubo salía en la foto, y no tenía que salir.** El tubo se pinta aparte, en su capa
    (`ui/capasVivas.js`), y `quitarLoVivo` lo esconde en la copia que se fotografía. Pero `copiarLienzos`
    (`utils/instantaneaPanel.js`) cambiaba después ese `<canvas>` por una `<img>` con el estilo del lienzo
    **original**, no el de la copia, y el tubo volvía a verse. La foto llevaba la traza del momento en que se hizo,
    y la capa viva se pintaba encima: dos trazas, una sobre otra. De ahí el halo de más, y que el guion no casara
    (la foto primera y la de comprobar no pillan el tubo igual).
  - **Se veía**: al arrastrar o de lejos, los trazos salían más gordos que con la vista parada de cerca; y con señal,
    debajo de la traza viva quedaba la de la última foto, quieta.
  - **El arreglo**: `copiarLienzos` toma la clase y el estilo de la copia, y el lienzo que llega escondido no lo
    pasa a PNG (era, además, lo más caro de la foto del panel 2). Test en `tests/utils/instantaneaPanel.test.js`.
  - **Medido**: `probar_trozo` en verde en los siete paneles; en el panel 2, de 10004 valores a 0. `npm test`, 6116.
    Si las capas fallan (`fallo`), nada se esconde y la foto sigue llevando el tubo, como antes.
  - El guion dice ahora en qué pieza del panel está lo que no casa («10004 en div.panel2-controls.gould») y admite
    `PANELES=panel-2` para pasar solo algunos. **Publicado** el 21-dic-2026 como 0.10.0-20261221.095635.
- **El mando tocado justo después del zoom tarda en verse (pedido por Carlos, 21-dic-2026; hecho, abajo).** Tras
  un zoom (doble toque en un panel), si toca en seguida un mando, el mando queda elegido pero no se ve hasta
  «2 o 3 segundos» después, y parece que el toque no ha entrado. Pide que el mando tocado tenga prioridad:
  que se vea y se pueda mover ya, y que el resto se siga pintando de fondo.
  - **Por qué pasa** (`ui/vistaHibrida.js`). Al parar tras un zoom los paneles quedan «preparados»: con
    `en-pausa`, sin pintar; reciben el toque, pero lo que se ve es la textura del lienzo, que no lleva el
    resaltado. Lo nítido llega `NITIDO_MS` (700 ms) después, por bandas. Un toque lo adelanta, pero desde el
    arreglo del atasco espera la ventana del doble toque (`DOBLE_TOQUE_MS`, 300 ms) y entonces remata **todo
    de una vez** (`rematar`): los paneles que se ven y las piezas del mueble, a la escala de cerca. En su
    móvil eso eran de 50 a 150 teselas, de medio segundo a dos de tarjeta, y hasta que acaba no sale nada.
  - **Medido en casa** (`design/zoom-general/medir_toque_tras_zoom.mjs`, sin tarjeta, CPU ×4): el toque
    acaba a los 1095 ms; el mando lleva su resaltado a los 1142; el panel sigue escondido hasta los 1331 y
    queda vivo a los 1410. Aquí son 300 ms, porque pintar no cuesta; en el móvil, a eso se suma la tarjeta.
    Falta medirlo en su móvil (por adb, como el atasco).
  - **Se puede.** La pieza ya existe: `dejarSoloTrozo` (`utils/bandasPanel.js`) deja vivo un rectángulo
    del panel sobre la textura, y ya se usa con el mando que se acaba de mover al empezar un zoom. La idea:
    1. Al poner el dedo en un mando de un panel preparado, enseñar ya solo su rectángulo (el mando con su
       halo): una o dos teselas, no cien. El resaltado y el giro se ven en el fotograma siguiente.
    2. Lo demás, de fondo y **por bandas** (nunca el remate de golpe), cuando se suelte el mando; mientras
       se usa, la tarjeta es para él.
    3. Lo que cambie en otro sitio del panel por ese mando se suma al rectángulo (`inst.trozoCambiado`).
  - **Lo que hay que resolver**: el telón de las bandas es el lienzo puesto encima de lo vivo, y taparía el
    mando ya enseñado (o el lienzo deja un hueco ahí, o ese panel va sin telón); que el primer toque de un
    doble toque no pinte de más (el rectángulo de un mando es barato, pero hay que medirlo); y el tooltip,
    que está fuera del panel. Un giro sobre un mando sin elegir desplaza la vista: no es este caso.
  - **Para darlo por bueno**: del toque a verse el resaltado, menos de 100 ms en su móvil, y un guion que lo
    fije (del estilo de `probar_trozo`: tras el zoom, toque, y el mando vivo antes de la ventana del doble
    toque).
- **El mando tocado justo después del zoom: medido en su móvil y arreglado (21-dic-2026; sin publicar).**
  - **Cómo se mide** (`design/zoom-general/medir_toque_movil.mjs`). Su Chrome, por la depuración remota de adb.
    El zoom lo hace un doble toque por CDP; el toque en el mando y el arrastre para girarlo son de verdad
    (`adb shell input swipe`, que en este móvil tarda unos 60 a 75 ms en llegar: el guion lo mide en un ensayo y
    lo descuenta). Lo que tarda en **verse** cada cosa sale de la Event Timing API (`PerformanceObserver` de
    `event`): su `duration` va del suceso al fotograma ya presentado, lo mismo que mide el INP. Un vigía
    (`getevent`) para la medida y devuelve el móvil si su dueño lo toca. Guarda y repone el giro de la pantalla
    y la aplicación que estaba delante.
    - `adb shell screenrecord` no sirve en este móvil: no puede escribir el vídeo en ninguna carpeta («Permission
      denied»), y por la salida estándar deja un proceso que `shell` no puede matar (se va al reiniciar; no graba).
  - **Lo de antes** (0.10.0 de main, panel 3, doble toque de 600 ms; ms desde el suceso al fotograma):

    | dedo, tras quedar quieta la escala | el toque lo enciende | se ve encendido | al agarrarlo, se ve | al soltarlo, se ve |
    |---|---|---|---|---|
    | 149 ms | **no: se pierde** | — | — | — (todo vivo a los 2,9 s) |
    | 360 ms | sí | 56 | **1264** | 1080 |
    | 747 ms (con el telón) | sí | **304** | **1504** | 1304 |

  - **Eran tres cosas, no una.**
    1. **El toque se perdía.** Desde que la escala se queda quieta hasta que la vista se da por parada
       (`REPOSO_MS`, 220 ms) y prepara los paneles (en su móvil, unos 340 ms en total; con un dedo puesto, más,
       porque el dedo aplaza el paro), los paneles siguen con `en-lienzo` (`content-visibility: hidden`) y el
       toque se queda en el panel: no llega al mando, que ni se enciende. Es el «parece que no ha entrado», y
       lo que explica sus «2 o 3 segundos»: hay que volver a tocar.
    2. **Agarrar el mando lo pintaba todo.** Encendido se veía pronto (el halo y el cartelito van fuera del
       panel), pero al agarrarlo cambia su `will-change`, eso es un cambio del panel, y un cambio en un panel
       preparado remataba todo de una vez (`rematar`): 1,1 a 1,5 s de tarjeta sin verlo girar.
    3. **Con el telón puesto**, todo va detrás de las bandas: 300 ms para verlo encendido.
  - **Lo hecho** (`ui/vistaHibrida.js`, `utils/mandosAlTacto.js`).
    1. **El panel oye en cuanto cae el dedo.** La vista híbrida le dice a `mandosAlTacto` qué hay bajo un
       dedo cuando su panel no oye (`ponerOido`): si la vista lleva `QUIETA_MS` (40 ms) sin cambiar, el panel
       en el que cae se prepara ahí mismo, sin esperar al paro, y se mira qué mando hay debajo
       (`elementFromPoint`). Se mira otra vez al levantar el dedo, por si al caer aún se movía. Si era el
       principio de un gesto y la vista sigue, lo preparado vuelve al lienzo.
    2. **Vivo, solo el trozo que se toca** (`enseñarTrozo`). El mando que un toque enciende, el que se agarra
       (con el ratón, o con el dedo si ya está encendido) y lo que cambie en un panel preparado se enseñan en
       el acto en su rectángulo (`dejarSoloTrozo`: la caja del mando con 10 px de margen, más
       `inst.trozoCambiado`), y el panel sigue «por pintar». Solo si no se sabe dónde está lo cambiado se
       remata todo, como antes.
    3. **Un toque ya no remata nada.** Fuera el remate de los 300 ms tras un toque: lo nítido llega a su
       hora (`NITIDO_MS` desde lo último que se tocó), siempre por bandas.
    4. **El telón no tapa lo que se usa.** Con un mando encendido las bandas esperan (se mira cada
       `MANDO_MS`, 250 ms): bajo el telón no se le vería girar, y si su banda aún no ha salido, ni oiría el
       dedo. Si el telón ya estaba puesto, tocar un mando lo quita y las bandas vuelven a empezar luego.
       Cuando la textura del panel tiene ya el mando como ha quedado (el parche de `fotografiarTrozo`), el
       trozo vivo se retira y el panel vuelve a oír entero.
    5. Fuera del trozo, un panel recortado no recibe toques (el recorte también recorta dónde se toca): si
       un dedo cae ahí, se mira qué hay debajo sin el recorte y el trozo pasa a ser el de ese mando.
  - **Medido con el cambio** (su móvil, la misma medida; ms del suceso al fotograma):

    | dedo, tras quedar quieta la escala | el toque lo enciende | se ve encendido | al agarrarlo, se ve | al soltarlo, se ve |
    |---|---|---|---|---|
    | 37 ms (antes se perdía) | sí | 96 | 112 | 120 |
    | 298 y 336 ms | sí | 88 y 96 | 128 y 120 | 120 y 112 |
    | 679 ms | sí | 88 | 112 | 104 |
    | 1208 ms (con el telón) | sí | 536 | 560 | 104 |
    | 4138 ms (ya todo vivo) | sí | 64 | **520** | **576** |

    - Hasta que sale el telón (los primeros 700 ms, que es lo que pedía): encendido se ve en menos de 100 ms, y
      girar, en 112 a 128 (antes, 1264).
    - **Con el telón** mejora (agarrarlo, de 1504 a 560), pero no llega: las bandas a medias ocupan la tarjeta.
      Encenderlo no quita el telón (el halo y el cartelito van por encima; quitarlo ahí costaba 1040 ms);
      se quita al agarrarlo. Queda por hacer.
    - **Con todo ya vivo, agarrar un mando tarda 520 ms en verse**, y soltarlo, 576. No es de este cambio: es lo
      que cuesta el panel entero vivo cuando el mando cambia su `will-change` (se repinta la capa del panel). En
      su trozo, lo mismo cuesta 112. Queda por estudiar: es la espera que más se va a notar ahora.
    - Un dedo que cae **antes** de que la escala se quede quieta (−172 y −59 ms: el zoom aún frena) sigue sin
      encender nada: la vista se está moviendo. La cola del zoom es lenta y puede parecer acabado.
  - **Lo que cuesta**: con un mando encendido, lo nítido espera (se apaga solo a los 5 s de no usarlo, o al
    tocar otra cosa). Mientras, lo demás se ve con la textura, a 2 px por px de la web: tras un doble toque no
    se nota; con mucho zoom se vería algo blando hasta entonces. Si molesta, la salida es sacar las bandas a
    la vista, sin telón, empezando por la del mando.
  - **Hecho el 24-dic-2026** todo lo que aquí quedaba (agarrar y soltar, con el telón y sin él, y los interruptores y
    pines): `design/zoom-general/ESTUDIO.md`, «El mando, en su capa». Falta medirlo en su móvil.
  - Quedaba igual: un interruptor o un pin tocados antes de que la vista se dé por parada. Van con `click`,
    y el suceso se queda en el panel; el panel ya queda preparado, así que el segundo toque entra.
  - **Fijado**: `design/zoom-general/probar_toque.mjs` (zoom, toque a 30, 120, 450 y 1000 ms, giro, y que nada
    se pinte de golpe; con la web de antes fallan 11 comprobaciones, y avisa si ningún toque cae antes del
    paro) y los tests de `tests/ui/vistaHibrida.test.js` («lo que se toca justo después de un zoom…») y
    `tests/ui/mandosAlTacto.test.js` («Un panel que aún no oye…»).
