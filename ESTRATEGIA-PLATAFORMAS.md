# Estrategia de plataformas (9-dic-2026)

> **Documento de estudio, no de decisiones tomadas.** Recoge un análisis hecho
> a petición del autor: qué hacer con las tres líneas posibles del proyecto
> (el quark de SuperCollider, esta versión web y una futura versión
> «profesional» nativa o plugin), qué se reaprovecha de lo que ya existe y cómo
> conectar varias tablets en red. **Nada de lo que aquí se propone está
> aprobado ni empezado.** Se escribió para retomarlo en otra conversación.

## La pregunta

1. ¿Se abandona la versión de SuperCollider, o merece mantenerla e incluso
   llevarle los criterios más elaborados de la web?
2. ¿Qué haría una empresa de audio con este instrumento (plugin, aplicación
   nativa en Mac, Windows y Linux), y qué de lo ya hecho se reaprovecha
   —código, lógica, mecanismos— de modo que al cambiar una versión cambie la
   otra en consonancia?
3. ¿Cómo tener varias tablets, cada una con un panel, comunicadas en red,
   centralizada o distribuidamente, como ya hacía en parte la versión de
   SuperCollider? En la web no se había encontrado la manera.

## Recomendación en una frase

**No hacer un tercer sintetizador: un solo motor de sonido con varias
carcasas**, y SuperCollider como *cliente* del instrumento, no como motor.

## Lo que hay hoy (medido el 9-dic-2026)

### Versión web (este repo)

| Capa (`src/assets/js/`) | Líneas | Ficheros | Qué es |
|---|---:|---:|---|
| `ui/` | 29.353 | 46 | Interfaz: mandos, matrices, ventanas |
| `worklets/` | 5.463 | 19 | DSP propio (AudioWorklet) |
| `utils/` | 5.463 | 20 | |
| `modules/` | 5.206 | 16 | Módulos: enganchan worklets y nodos |
| `i18n/` | 4.536 | 9 | |
| `core/` | 4.298 | 5 | Motor, matriz, grabación |
| `osc/` | 4.259 | 16 | Mapa de direcciones y sincronización |
| `configs/` | 3.672 | 19 | Calibraciones: voltajes, resistencias, curvas |
| `panelBlueprints/` | 2.374 | 7 | Coordenadas de los paneles |
| `navigation/` | 2.077 | 1 | |
| `state/` | 2.018 | 7 | Patches y sesión |
| `midi/` | 1.497 | 3 | |

- En total, unas 66.000 líneas de JavaScript. Tests: 4.778 unitarios y 218 de
  audio en navegador real (cifras de `AUDITORIA-2026-09.md`).
- **El audio no es solo worklets.** Buena parte de la máquina está montada
  con nodos nativos de Web Audio: 110 `createGain` (la matriz, las mezclas),
  24 `createOscillator`, 9 `createBiquadFilter`, 6 + 6 de
  `ChannelSplitter`/`ChannelMerger`, y uno o dos de `WaveShaper`, `Delay`,
  `Convolver`, `StereoPanner`, `DynamicsCompressor`. **Esa parte no existe
  fuera de un navegador**: es lo que no se puede llevar a un plugin tal cual.
- OSC solo funciona en Electron (UDP multicast 224.0.1.1:57121). En el
  navegador, `oscBridge.isAvailable()` devuelve `false`. La sincronización
  inicial («Fase 2» de `OSC.md`: pedir el estado completo a otra instancia)
  está planificada y sin hacer.
- Electron ya tiene audio multicanal en Linux, sin programa nativo (`MULTICHANNEL.md`).

### Versión de SuperCollider (repo `SynthiGME`, el quark original)

- 11.500 líneas en 64 clases. Es el Trabajo de Fin de Máster de 2019/2020.
- Último trabajo propio: diciembre de 2024. En enero de 2026, solo el cambio
  de OSC (multicast y clave de grupo) para entenderse con la web, en la rama
  `develop`.
- Lo que tenía y la web no: **varias máquinas en red, lo que se hace en una
  va a las demás**, todas suenan o solo una genera el sonido de la sala.

## Qué haría una empresa de audio

### 1. Un motor único, sin interfaz

Un núcleo de DSP en **C++** (portable, sin dependencias de ventana ni de
navegador), con una interfaz mínima: «procesa N muestras con este estado».

- Se compila a **WebAssembly** y corre dentro de un único AudioWorklet: es la
  web de siempre, servida desde GitHub Pages.
- Se compila a **nativo** para el plugin y la aplicación.
- Web y plugin suenan igual **por construcción**: lo que se cambia en uno
  queda cambiado en el otro, sin «llevar a mano» nada.

Lo que hay que reescribir es, sobre todo, la parte hecha con nodos del
navegador (matriz, mezclas, buses). Los worklets se portan: el algoritmo ya
está decidido y probado.

**Ganancia de fidelidad.** En Web Audio, cualquier bucle de realimentación en
el grafo lleva como mínimo un bloque de 128 muestras de retardo (unos 2,7 ms a
48 kHz); es una limitación de la plataforma. Un motor propio que procese la
matriz entera muestra a muestra lo baja a una muestra. *No se ha medido cómo
afecta hoy esto a los patches con realimentación por la matriz; es lo primero
que habría que comprobar.*

**Rendimiento en móvil.** WebAssembly suele ir mejor que JavaScript en
worklets, y el rendimiento en móvil es una preocupación documentada
(`MOBILE-RESEARCH.md`). *Es una expectativa, no una medida.*

**Alternativas al C++ que se consideraron**, por si se quiere reabrir:

- **Faust**: genera C++, WebAssembly e incluso UGens de SuperCollider. Muy
  bueno para módulos sueltos (oscilador, filtro, modulador de anillo); menos
  cómodo para la máquina entera, con su matriz de 60×60 reconfigurable y la
  suspensión de módulos inactivos.
- **Cmajor**: lenguaje de DSP pensado justo para esto (interfaz web, salida a
  plugin y a WebAssembly). Encaja, pero es un lenguaje minoritario: riesgo de
  depender de él a largo plazo. *No se verificó su estado actual.*
- **Rust**: tan válido como C++ para el núcleo; el ecosistema de plugins es
  más joven.

### 2. La interfaz actual, dentro del plugin

No reescribir la interfaz con controles nativos. Es la parte más cara del
proyecto (29.000 líneas y ocho fondos vectoriales recién terminados) y los
marcos de plugins ya admiten interfaces web embebidas (WebView): **JUCE 8** lo
soporta oficialmente e **iPlug2** también.

- Punto a vigilar: el WebView en Linux (WebKitGTK) suele ser el eslabón
  débil. *Conocimiento general, no verificado para este caso.*
- El osciloscopio y los voltímetros necesitan un canal de datos del hilo de
  audio a la interfaz; es un problema resuelto en esos marcos.

### 3. Formatos y lo que gana el músico

- **VST3, AU y CLAP**, más **aplicación propia** en Mac, Windows y Linux.
  iPad (AUv3) después.
- Lo que aporta frente a la web: el Synthi **guardado dentro del proyecto del
  DAW** (recuperación total), automatización de mandos, las 8 salidas y las 8
  entradas como buses del DAW, MIDI con precisión de muestra y render fuera
  de tiempo real.
- Detalle de diseño: las dos matrices suman 7.200 pines; no se exponen como
  parámetros automatizables. Automatizables, los mandos (unos cientos); las
  matrices van en el estado.

### 4. Licencias

- **JUCE**: doble licencia, AGPLv3 o comercial. Según su foro, el nivel
  gratuito («Starter») llega hasta 20.000 $ de ingresos al año, y el
  siguiente («Indie») hasta 300.000 $. *Son datos de hilos del foro, algunos
  archivados: confirmar en el contrato de licencia vigente antes de decidir.*
- **CLAP**: MIT, compatible con la GPL de este proyecto. Con `clap-wrapper` se obtienen VST3 y
  otros formatos a partir del CLAP. Hay proyectos que compilan un mismo
  plugin CLAP en C++ a nativo y a WebAssembly (WebCLAP).
- **VST3**: una fuente indica que su SDK pasó a licencia MIT. *No verificado.*
- **iPlug2**: licencia permisiva. *No confirmada en esta búsqueda.*

## Qué se reaprovecha

| Lo que ya existe | Destino |
|---|---|
| Calibraciones y decisiones (`configs/`, `module_research/`) | Datos neutrales (JSON) que leen todas las versiones |
| Mapa de direcciones OSC (`osc/oscAddressMap.js`, `OSC.md`) | **Nombre único de cada parámetro**: OSC, automatización del DAW, red de tablets y patches |
| Formato de patch v2 (`state/`) | El mismo fichero en todas las versiones: patches intercambiables |
| Fondos vectoriales y `panelBlueprints/` | Tal cual |
| Interfaz (`ui/`, `navigation/`, `i18n/`) | Tal cual, dentro de un WebView |
| Worklets | Se portan a C++; el algoritmo ya está decidido |
| 218 tests de audio | **El listón**: el motor nuevo debe dar la misma salida |
| Electron (multicanal, OSC por UDP) | Lo va sustituyendo la aplicación nativa |

El primer paso, sin proyecto nuevo, es **hacer explícito el contrato**: la
descripción de la máquina como datos (lista de parámetros con identificador,
rango, curva, valor por defecto y dirección OSC; fuentes y destinos de las
matrices; formato de patch). Casi todo existe ya, repartido entre
`oscAddressMap`, `configs/` y los blueprints.

## Las tablets en red

> **20-dic-2026:** el diseño vigente es `SALA-DISTRIBUIDA.md`: WebRTC, pero con
> un estado compartido propio, no sobre los mensajes OSC. Lo que sigue queda como
> estudio previo.

### El obstáculo

Una página servida por `https` (GitHub Pages) no podía abrir una conexión
`ws://` con otro equipo de la red local: el navegador lo bloquea como
contenido mixto. Y un navegador no tiene sockets UDP, así que no habla OSC
directamente. `OSC-BROWSER-RESEARCH.md` ya analizó el puente WebSocket↔UDP
(opción A, sin implementar) y descartó WebRTC por no hablar con SuperCollider.

### Tres salidas

**A. WebRTC con Trystero** — la recomendada para empezar.

- Sin servidor propio y **funciona desde la web publicada**. Cada tablet
  entra en una «sala» por nombre; los datos viajan directos entre equipos.
- Internet solo hace falta para encontrarse (la señalización usa redes
  públicas: Nostr por defecto, o MQTT, BitTorrent…; también admite un relé
  propio). Los datos de la aplicación no pasan por esas redes.
- El descarte de WebRTC en `OSC-BROWSER-RESEARCH.md` era correcto *para
  hablar con SuperCollider*; para tablets entre sí es lo adecuado, y la
  versión de escritorio puede hacer de pasarela a OSC/UDP.

**B. `ws://` local con permiso, en Chrome reciente.**

- Chrome incorporó el permiso «Local Network Access» (aviso al usuario desde
  Chrome 142). Con él, una conexión `ws://` desde `https` a una IP privada,
  a `localhost` o a un nombre `.local` queda exenta del bloqueo de contenido
  mixto. *La versión exacta en que llegó a WebSocket no quedó confirmada (una
  fuente de terceros dice Chrome 147).*
- Solo Chromium. **No vale en Safari de iPad.**

**C. El equipo que suena sirve la interfaz.**

- La aplicación (Electron hoy, nativa mañana) lleva un servidor http + ws
  embebido; las tablets la abren por un QR. **Sin internet.**
- Por `http` plano no hay contexto seguro, así que en la tablet no hay
  AudioWorklet: las tablets serían **solo mandos**. Es justo el caso de
  concierto (una máquina genera el sonido de la sala).

### Diseño propuesto

- Una **capa de sincronización independiente del transporte**, sobre el mapa
  de direcciones que ya existe y con el mismo mecanismo anti-bucle
  (`source === 'osc'` no se reenvía). Transportes enchufables: UDP (Electron,
  ya hecho), WebRTC (A), WebSocket (B y C).
- **Estado completo al entrar**: quien llega tarde recibe el patch entero de
  quien ya está (la «Fase 2» pendiente), usando la serialización de patches
  que ya existe.
- Un modo **«esta tablet es el panel N»**, apoyado en la navegación por
  paneles que la web ya tiene.
- Con la versión nativa, el mismo protocolo: **el plugin o la aplicación es
  el motor de sonido y las tablets con la web son sus paneles.**

### Límite conocido

Si todas las máquinas suenan a la vez, no sonarán idénticas: fases de los
osciladores libres, ruido y voltaje aleatorio son propios de cada instancia.
Pasaba igual en SuperCollider. Para concierto: un motor y los demás, mandos.

## SuperCollider

- **No mantenerlo como sintetizador.** Sería un tercer motor que igualar a
  mano para siempre. Queda congelado como lo que es: el TFM y el origen del
  proyecto, con valor histórico.
- **Sí conservarlo como cliente.** Lo que SuperCollider hace mejor que nadie
  es programar música: patrones, live coding, automatización. Una clase
  pequeña que maneje el Synthi por OSC con el mismo mapa de direcciones. La
  compatibilidad de red ya está hecha desde enero de 2026.
- No llevar allí las mejoras de DSP.

### Un quark nuevo sobre este código (idea del autor, 30-dic-2026; sin encargar)

Que SuperCollider abra este Synthi y lo maneje como objetos, un módulo por objeto, sin reescribir nada. Tiene sentido, en dos pasos que comparten las clases:

1. **De mando, por OSC.** Cada objeto (`osciladores[0].frecuencia = 5`, un pin entre dos módulos) manda el mensaje que ya existe en `OSC.md`. El sonido sigue saliendo del Synthi. Vale con la aplicación de escritorio de hoy; la web en un navegador no recibe OSC y haría falta un puente. Falta que el Synthi diga su estado al conectarse («Sincronización inicial» de `OSC.md`, fase 2): sin eso los objetos no saben cómo están los mandos.
2. **El motor dentro de SuperCollider.** `motor/` compilado como una UGen: el sonido de los módulos sale por los buses del servidor y lo de SuperCollider entra en el Synthi. Es lo que cambia de verdad, y espera al motor entero. El motor calcula de 128 en 128 y SuperCollider, de fábrica, de 64 en 64: se pone el servidor a 128 o se guarda un bloque. Los módulos sueltos, como UGens, también salen de ahí.

Las clases salen de la lista de parámetros («Qué se reaprovecha»), no escritas una a una. **Pure Data**: lo mismo con otra envoltura; y si se hace el plugin, [vstplugin](https://github.com/Spacechild1/vstplugin) ya abre plugins VST en los dos programas.

El nombre: quitar «web» cuando el motor nuevo salga, y de una vez. El repo del quark ya se llama `SynthiGME`, así que antes hay que cambiar ese, y la dirección de la página cambia con el repo: quien la tenga instalada o guardada se quedaría en la vieja si no se deja un aviso allí.

## Orden propuesto

1. **Red de tablets en la web** (salida A). Pequeño, cumple el objetivo más
   deseado y fija el protocolo que usará todo lo demás.
2. **Prueba del motor**: un oscilador y la matriz en C++ → WebAssembly,
   medidos contra lo actual (misma salida, consumo en móvil, realimentación).
   Decide si el camino vale **antes** de comprometerse.
3. Si sale bien, **migrar módulo a módulo** con los tests de audio como red;
   la web sigue publicada todo el tiempo. Los módulos que faltan (eco, slew
   limiters, envelope followers, segunda reverb; ver `QUE-FALTA.md`) se
   escribirían ya en el motor nuevo, para no hacerlos dos veces.
4. **Carcasa nativa**: aplicación y plugin con la misma interfaz.

Relación con `HOJA-DE-RUTA.md`: esto no sustituye su orden (visual, prueba
guiada, módulos, release 0.9). El punto 3 de arriba sí interfiere con
«módulos que faltan»: si se va a hacer el motor nuevo, conviene decidirlo
antes de escribir esos módulos en JavaScript.

## Decidido (10-dic-2026)

- **Todo será siempre libre y abierto**, también la versión nativa y el
  plugin. El proyecto está financiado con fondos públicos a través de la
  universidad y su primera finalidad es que cualquiera pueda usarlo,
  aprender con él y experimentar. La versión «profesional» es la misma
  herramienta para quien quiera ir más allá (integrarla en su estudio,
  automatizarla, hacer música con ella en un DAW).
- **Licencia: GPL-3.0-or-later** desde el 10-dic-2026 (antes MIT), como el
  quark original, que ya era GPLv3. Garantiza que ninguna versión
  distribuida por terceros pueda cerrarse.
- Consecuencia para el paso 4: cualquiera de los marcos sirve. CLAP
  (MIT) e iPlug2 (permisiva) se pueden incluir en un proyecto GPL, y JUCE
  en su modalidad AGPLv3 es compatible con GPLv3. Queda por elegir el marco,
  no la licencia. Excepción a estudiar: la App Store de Apple choca con la
  GPL (caso VLC); para un AUv3 de iPad, el autor podría añadir una excepción
  expresa.

## Qué más hay publicado (30-dic-2026)

Leído en sus páginas y en la prensa; **ninguno se ha oído ni probado**.

- **[Centum](https://aletebon.com/en/centum/)**, de una sola persona, salido el 4-dic-2026: el primer plugin que hemos encontrado inspirado en el **Synthi 100**. AU y VST3 en Mac, VST3 en Windows, y aplicación suelta; 49 $ de salida, luego 79. Doce osciladores, ocho filtros, dos matrices de 60 × 60, secuenciador de 256, ocho salidas, hasta cuatro voces, MPE y 358 sonidos (versión 1.3.0). Según su página, las matrices son una reconstrucción a partir de fuentes disponibles, y no dice reproducir ninguna máquina concreta. No menciona ni web ni Linux; código, cerrado mientras no se vea otra cosa.
- **[Synthi V](https://www.arturia.com/products/software-instruments/synthi-v/overview)** (Arturia): el Synthi AKS, el de maleta. **[XILS 4](https://www.musicradar.com/reviews/tech/xils-lab-xils-4-synthesizer-606015)**: dos VCS3 y el secuenciador 256. **[synthi-js](https://alexnisnevich.github.io/synthi-js/)**: el Synthi A, en el navegador.
- Del Synthi 100 en el navegador, o hecho a partir de una máquina concreta, no hemos encontrado ninguno, en tres búsquedas; no es una prueba de que no exista.

**Lo que el plan del motor (`MOTOR-NATIVO.md`) deja por resolver para un plugin**: el motor en C++ vale tal cual, pero lo que monta el grafo (patches, matriz, Dormancy) sigue en JavaScript, en la ventana. Un DAW cierra la ventana y sigue sonando, abre proyectos sin enseñarla y puede tener varias copias. Eso se estudia antes de empezar el plugin, no después.

## La interfaz actual en navegadores distintos (11-dic-2026)

> Estudio, sin decidir. Se retoma en otra conversación.

### Lo observado

En Chrome y Chromium, el zoom y el arrastre de paneles van muy fluidos. En
Firefox, en el ordenador y en la tablet Android del autor, y también en
Samsung Internet en esa misma tablet, van «a saltitos»: la animación avanza a
la misma velocidad, pero con menos fotogramas.

### Por qué (análisis del código, sin medir aún en la tablet)

La escena tiene unos 45.000 nodos DOM, 26.000 de ellos SVG, y 8.442 pines de
matriz (`TODO.md`, auditoría de julio de 2026). Cada motor resuelve el zoom de
una forma distinta:

- **Chromium** escala la textura ya rasterizada mientras dura el gesto: va
  fluido pero se ve borroso. Por eso existe el «sharp mode», que vuelve a
  rasterizar al soltar (`viewportNavigation.js`, comentario sobre
  `transform:scale()`).
- **Firefox** vuelve a rasterizar los vectores en cada fotograma: siempre se
  ve nítido (el código ya lo detecta y no le aplica el sharp mode), pero con
  26.000 nodos SVG no llega a 60 fotogramas por segundo. La animación va por
  tiempo, no por fotogramas, y de ahí los «saltitos» a velocidad constante.
- **Samsung Internet no encaja en esta explicación**: es Chromium por dentro.
  Hipótesis sin comprobar: una versión de Chromium más antigua o la
  rasterización por GPU desactivada. Hay que medirlo.

### Medido en la tablet (11-dic-2026)

Galaxy Tab S10 Ultra, Android 17, pantalla en modo «Estándar» (60 Hz). Las
tres PWA instaladas y al día: Chrome 158, Samsung Internet 31 y Firefox 150.
En la vista general el zoom y el desplazamiento están bloqueados por diseño
(`viewportNavigation.js`), así que lo que se mueve de verdad son las ventanas
PiP. Se midió el gesto de dos dedos (agrandar y encoger la PiP) y el de un
dedo (moverla y traerla de vuelta), cada uno de 1,5 s con gestos táctiles
reales, contando los fotogramas que llegan a la pantalla. Hay 8 a 12 medidas
por casilla; el método y las herramientas están en `scripts/perf/android/`.

| Navegador | PiP | Zoom (2 dedos) | Arrastre (1 dedo) |
|---|---|---|---|
| Chrome 158 | Panel 2 | 57–58 fps | 55–58 fps |
| Chrome 158 | Panel 5 (matriz) | 57–58 fps | 56–58 fps |
| Samsung Internet 31 | Panel 2 | 54–56 fps | 54–56 fps |
| Samsung Internet 31 | Panel 5 (matriz) | 55–56 fps | 55–58 fps |
| Firefox 150 | Panel 2 | 12–13 fps | 15 fps |
| Firefox 150 | Panel 5 (matriz) | 13–15 fps | 12–15 fps |

Lo que dice:

- **Firefox va a una cuarta parte**: 12–15 fps frente a 55–58, con huecos de
  hasta 150 ms entre fotogramas. Eso son los «saltitos».
- **Le cuesta igual mover la ventana que hacer zoom, y le cuesta igual con
  cualquier panel.** Los dos gestos solo cambian `transform` en la PiP. Chrome
  lo resuelve en el compositor sin repintar; Firefox, por lo visto, rehace la
  lista de dibujo de la página entera en cada fotograma. Si es así, el coste
  depende del total de nodos y no del panel que se mueve, y por eso reducir
  nodos es lo que le ayudaría. Confirmado en escritorio: ver «Medido en
  escritorio» más abajo.
- **Samsung Internet va fluido**, a 2–3 fps de Chrome. El autor lo vio en
  directo mientras se medía y lo confirma: va igual que Chrome. El salto que
  recordaba queda descartado.
- **El techo es la pantalla**: con «Fluidez de movimiento» en «Adaptable», la
  tablet llega a 120 Hz y Chrome podría pasar de 60.
- Detalle aparte: en reposo, Chrome presenta unos 11 fotogramas por segundo sin
  que nada se mueva, y Firefox unos 3. Algo de la interfaz se repinta solo; es
  gasto de batería que convendría localizar.

### Medido en escritorio: el coste es sobre todo la página entera (11-dic-2026)

Linux (GNOME en Wayland, gráfica integrada AMD Renoir, pantalla a 60 Hz),
ventana de 1600×1000. Firefox 162 frente a Chromium 158, los dos del sistema.
Con la PiP abierta, arrastre de la ventana (1,5 s de ida y 1,5 s de vuelta,
559 px) y zoom con Ctrl+rueda (acercar a ×2,2 y volver, 1,5 s cada uno). El
gesto se genera dentro de la página a 125 Hz y por reloj, como los gestos
táctiles de la tablet, y se comprueba en cada medida que la PiP se ha movido y
cambiado de tamaño. 6 medidas por casilla; se da la mediana. Herramienta y
datos en `scripts/perf/escritorio/`.

Es el experimento del paso 1 de la propuesta de abajo: medir con la página tal
cual («normal») y con la vista principal oculta con `visibility: hidden`,
dejando visible solo la capa de las PiP («aislado»).

| Navegador | PiP | Arrastre normal | Arrastre aislado | Zoom normal | Zoom aislado |
|---|---|---|---|---|---|
| Firefox 162 | Panel 2 | 24 fps | **58 fps** | 24 fps | **48 fps** |
| Firefox 162 | Panel 5 (matriz) | 25 fps | **40 fps** | 24 fps | **33 fps** |
| Chromium 158 | Panel 2 | 60 fps | 60 fps | 60 fps | 60 fps |
| Chromium 158 | Panel 5 (matriz) | 56 fps | 56 fps | 50 fps | 60 fps |

Lo que dice:

- **Se reproduce en escritorio**: Firefox va a 24–25 fps en los dos gestos y
  con los dos paneles, frente a 50–60 de Chromium. Es el mismo dibujo que en la
  tablet (allí 12–15 frente a 55–58), con más margen porque el ordenador es más
  potente.
- **Confirmado: la mayor parte del coste es la página entera.** Con solo
  ocultar lo que hay detrás, el arrastre del panel 2 pasa de 24 a 58 fps y su
  zoom de 24 a 48. La PiP se mueve con `transform`, pero Firefox repinta la
  escena completa en cada fotograma. El paso 2 de la propuesta (aislar la PiP
  durante el gesto) es el camino.
- **Pero la matriz pesa por sí misma.** Aislada, la PiP del panel 5 se queda
  en 40 fps al arrastrar y 33 al hacer zoom. Ese resto es el paso 3 (matrices
  a bitmap), y en Firefox es necesario, no opcional.
- **También en Chromium la matriz da tirones** al arrastrar: huecos de 80–100
  ms (uno o dos por gesto, con la página aislada o no), que no salen con el
  panel 2. Probablemente al empezar el arrastre (la capa de vista previa de la
  PiP); está por localizar.
- **Firefox no llega a 60 ni en reposo**: sin PiP y sin tocar nada,
  `requestAnimationFrame` late a unos 50 por segundo (Chromium, 60). Cuadra con
  los repintados en reposo vistos en la tablet: algo de la interfaz trabaja
  sin parar.
- Lección de método: la entrada por WebDriver no sirve para medir esto, porque
  espera a que el navegador procese cada movimiento y el gesto se alarga justo
  en el navegador lento. Y en el modo sin marco la cabecera de la PiP está
  oculta: el arrastre se hace con el botón central sobre el contenido.

### Dónde se va el tiempo en Firefox (11-dic-2026)

Perfil de Firefox (su perfilador integrado, `PERFIL_FIREFOX=` en el medidor) y
una tanda de variantes con CSS inyectado (`MODOS=` en el medidor), todo en el
mismo equipo que «Medido en escritorio». Las cifras absolutas de esta tanda
salen algo más bajas que las de arriba (el equipo estaba más cargado); lo que
cuenta es la comparación entre variantes, medidas seguidas.

**Lo que dice el perfil.** Al arrastrar la PiP, el 86 % del hilo de la página
se va en pintar: unos 40 ms por fotograma, la mitad construyendo la lista de
dibujo desde la raíz de la página y casi un tercio pasándola a WebRender. Es
la página entera en cada fotograma. Con la lista de dibujo conservada
desactivada (`layout.display-list.retain=false`) o con el límite de
reconstrucción parcial subido, da lo mismo: en este caso Firefox no
aprovecha el pintado parcial, y por ahí no hay atajo.

**El repintado en reposo era el indicador de grabación.** Oculto con
`opacity: 0`, tenía dos animaciones infinitas, una de ellas sobre un
`box-shadow`, que obligaban a pintar la escena unas 5 veces por segundo sin
tocar nada (los 11 fotogramas por segundo en reposo de Chrome en la tablet,
los 45–50 de `requestAnimationFrame` de Firefox). **Arreglado**: las
animaciones solo corren grabando y el indicador oculto queda fuera del pintado
(test `tests/ui/recordingOverlayReposo.test.js`). Firefox en reposo pasa a 60.

**Qué parte de la página pesa.** Arrastre y zoom de la PiP del panel 2,
mediana de 4 medidas:

| Qué se quita de la vista principal | Arrastre | Zoom |
|---|---|---|
| nada | 22 fps | 21 fps |
| la sombra y la transición de la PiP al moverla | 21 | 20 |
| el canvas de fondo, el panel 3, el de salida o los paneles 1, 2 y 4 (uno a uno) | 19–23 | 19–22 |
| los fondos SVG, o los módulos (uno a uno) | 21–22 | 20 |
| el modo de rendimiento de la app (`render-performance`) | 21 | 20 |
| `contain` en cada panel o en cada matriz | 20–21 | 20 |
| **todo menos las dos matrices** | 21 | 22 |
| los pines sin puntear (`display: none`) | 30 | 32 |
| las matrices enteras (`display: none`) | 37 | 37 |
| **las matrices y los fondos SVG de los paneles** (`display: none`) | **50** | **46** |
| todo (aislado) | 48 | 41 |

Lo que dice:

- **Las matrices son el grueso**: con solo ellas a la vista va tan lento como
  con todo. Son el 58 % de los nodos de la página (17.264 de unos 30.000):
  cada pin es un `<button>` nativo con borde redondo, más su celda.
- **Matrices y fondos SVG juntos son todo el problema**: sin ellos se llega
  al nivel de «sin nada detrás». Los fondos van como SVG dentro del HTML
  (`injectInlinePanelSvgBackground`), unos 6.000 nodos; los de las matrices
  (paneles 5 y 6) son unos 2.100 nodos cada uno y casi sin texto.
- `visibility: hidden` engaña: los nodos ocultos así se siguen recorriendo, y
  ocultar los fondos o los módulos no daba nada. Quitarlos (`display: none`)
  es lo que estima lo que se ganaría de verdad.
- Ocultar durante el gesto lo que está a la vista (el paso 2 de antes) no es
  aceptable: se vería desaparecer la página. Lo que funciona es que la página
  pese menos siempre.

### Si se empaqueta, ¿se asegura el motor de Chrome?

| Plataforma | Envoltorio | Motor | ¿Experiencia de Chrome? |
|---|---|---|---|
| Escritorio | Electron (ya existe) | Chromium incluido | Sí, siempre |
| Android | Capacitor (`MOBILE-RESEARCH.md`) | Android System WebView, Chromium actualizado por la Play Store | Prácticamente sí |
| iPad / iPhone | Capacitor | WKWebView (WebKit) | **No**: iOS no permite otro motor, ni siquiera a Chrome |

Distribución: el instalador de escritorio y el APK de Android pueden salir de
las Releases de GitHub (el APK se instala con el aviso de «origen
desconocido»). La Play Store cuesta 25 $ una sola vez; la App Store, 99 $ al
año y exige un Mac, y además choca con la GPL (ver «Decidido»).

### Propuesta

1. **Empaquetar sin abandonar la web.** La web sigue siendo la puerta (probar
   con un clic, enlazar en clase, la parte pedagógica). Electron y el APK de
   Capacitor son la experiencia asegurada para quien toca en serio. El coste
   es bajo porque el código es el mismo, y encaja con el motor nativo de este
   documento, que iría dentro de los mismos envoltorios.
2. **Sin coste, ya:** en Android, la PWA instalada desde Chrome ya corre en
   Chromium. En la web se puede recomendar Chromium con un aviso discreto en
   Firefox.
3. **Bajar el techo de nodos**, que mejora todos los motores y es lo único que
   abre el iPad (WebKit). Salió en la auditoría de julio de 2026:
   - descartar del pintado los paneles fuera de pantalla a zoom alto
     (alrededor del 85 % de la escena con foco en un panel);
   - matrices de pines prerrasterizadas, como se hizo con los mandos
     (aquello quitó unos 17.000 nodos);
   - **idea nueva:** durante el gesto, mostrar una imagen fija (bitmap) de los
     paneles y volver a los vectores al soltar. Es hacer a mano lo que
     Chromium hace solo, en Firefox y en WebKit, sin perder el trabajo
     vectorial, que sigue siendo lo que se ve en reposo.

### Propuesta para que vaya bien en cualquier navegador (11-dic-2026)

Principio: **durante un gesto, el navegador solo debe mover píxeles, nunca
rehacer la página**. Chromium lo consigue solo; en Firefox y en WebKit (iPad)
hay que dárselo hecho. Plan por orden, cada paso medido con la batería de
`scripts/perf/android/` en los tres motores:

1. **Diagnóstico (media jornada).** Perfil de Firefox mientras se arrastra una
   PiP, que en escritorio Linux reproduce el problema. Y un experimento que lo
   zanja sin perfilador: ocultar con `visibility: hidden` todos los paneles
   menos la PiP mientras dura el gesto. Si Firefox sube a 50–60 fps, el coste
   es la página entera y el camino está claro. Si no sube, el coste está en
   el propio panel (sus SVG) o en el JS del gesto, y el plan cambia.
   **Hecho el experimento en escritorio (11-dic-2026): el arrastre sube de 24
   a 58 fps con el panel 2 y de 25 a 40 con la matriz.** La mayor parte del
   coste es la página entera, y la matriz pesa además por sí misma; ver
   «Medido en escritorio».
   Perfil y variantes hechos: ver «Dónde se va el tiempo en Firefox».
2. **Quitar el repintado en reposo. Hecho (11-dic-2026):** era el indicador
   de grabación; Firefox en reposo pasa a 60 fps.
3. **Matrices ligeras (lo estructural, lo que más pesa).** La rejilla de pines
   sin puntear, pintada de una vez (canvas o imagen); DOM solo para los pines
   puestos, y la detección del toque, el tooltip y el teclado por
   coordenadas, como ya se hizo con los mandos (aquello quitó unos 17.000
   nodos). Estimado en escritorio: de 22 a 30–37 fps arrastrando una PiP, y
   la PiP de la propia matriz deja de pesar. Ayuda a todos los motores,
   también al iPad.
4. **Fondos de panel como imagen, no como SVG dentro del HTML.** Un `<img>` (o
   fondo CSS) con el SVG se rasteriza aparte y sigue siendo vectorial al hacer
   zoom. El obstáculo son los rótulos: en una imagen no se pueden usar las
   fuentes de la página, así que hay que pasar el texto a trazos o incrustar
   la fuente. Por los fondos de las matrices (paneles 5 y 6, casi sin texto)
   es por donde empezar. Con el paso 3: estimado 46–50 fps, el nivel de «sin
   nada detrás».
5. **Que no se vuelva a perder.** `npm run perf:ui` hoy solo usa Chromium:
   añadir Firefox y WebKit (Playwright los trae) y fijar un mínimo por
   motor, con un test que avise si un cambio lo baja. Enlaza con la tarea del
   `TODO.md` «Añadir batería equivalente manual para Firefox/Linux y comparar
   contra Chromium».

Objetivo propuesto: **Firefox a 45 fps o más** en el zoom y el arrastre de
PiP en la tablet, sin perder nitidez en reposo. Empaquetar (Electron,
Capacitor) sigue siendo la forma de garantizar la experiencia; esto es para
que la web no se quede atrás.

### Plan de trabajo: Firefox fluido (12-dic-2026)

Carlos, 12-dic-2026, tras probar el mueble en la tablet: en Chrome va muy bien,
y en Firefox sigue yendo a saltos. Se pone en marcha la propuesta de arriba,
pasos 3, 4 y 5. Lo hace una conversación aparte, en `casa`, sin tablet: se
mide con Chromium y Firefox de Playwright (sin pantalla, o en ventana con
Xvfb), con `scripts/perf/comparar-vistas.mjs` y la batería de
`scripts/perf/escritorio/`.

0. **Línea base.** Medir antes de tocar nada, en las dos vistas (mueble y
   plana) y en los dos navegadores: arrastre y zoom de la PiP del panel 2 y de
   la matriz (panel 5), y reposo. La medida de escritorio usa el Firefox del
   sistema, que en `casa` no hay: adaptarla al de Playwright si hace falta.
1. **Matrices ligeras** (`src/assets/js/ui/largeMatrix.js`). La rejilla de
   pines vacíos se pinta una sola vez: mejor un SVG como imagen, que sigue
   nítido al hacer zoom, que un canvas. Solo los pines puestos son elementos.
   El toque, el arrastre, el tooltip (`matrixTooltip.js`), el menú de color
   (`pinColorMenu.js`), el resaltado de flujo, el glow, los pines inactivos,
   el teclado y la sincronización por OSC pasan a funcionar por coordenadas,
   como se hizo con los mandos. La API pública no cambia. Criterio: todo lo
   que hoy hace la matriz sigue funcionando, con tests que lo fijen, y la
   imagen de `visual:compare` no cambia. La geometría sí cambiará, porque
   desaparecen los nodos: actualizar esa referencia explicando por qué.
2. **Medir.** Estimado en escritorio, arrastrando una PiP: de 22 a entre 30 y
   37 fps en Firefox. Si no se llega, averiguar por qué antes de seguir.
3. **Fondos de panel como imagen**, empezando por los de las matrices (5 y
   6). Los rótulos van a trazos con `design/panels/piezas_svg.py`, como en el
   mueble. Después, el resto de paneles si compensa. Estimado, con el paso 1:
   entre 46 y 50 fps.
4. **Que no se pierda.** Pasar Firefox a la medida automática y fijar un
   mínimo por navegador con margen para el ruido; cubre la tarea de `TODO.md`
   sobre Firefox/Linux.
5. **Entrega.** Un commit por idea, en una rama. Con todo en verde y medido,
   `main` en fast-forward y push, para que Carlos lo pruebe en la tablet desde
   GitHub Pages: el proyecto no tiene usuarios a los que perjudicar (Carlos,
   12-dic-2026). Medidas antes y después aquí, en esta sección.

Objetivo: **Firefox a 45 fps o más** al arrastrar y hacer zoom en la PiP, sin
perder nitidez en reposo ni nada de lo que hoy hace la matriz.

#### Resultado (12-dic-2026)

Hecho: pasos 0 a 4 (rama `firefox-fluido`). Medido en `casa`, sin pantalla
(Xvfb) y **sin GPU**: los dos navegadores pintan por software, así que las
cifras sirven para comparar entre sí, antes y después, no con la tablet.
Firefox 144 y Chromium 156 de Playwright, ventana de 1600×1000.

- **Matriz ligera** (paso 1): la rejilla de pines vacíos es una imagen SVG
  (una para cerca y otra para lejos) y solo los pines en uso, o los que se
  tocan, el foco, el tooltip o el resaltado, son botones. Todo lo demás, por
  coordenadas. La página pasa de 29.457 a 12.199 nodos.
- **Fondos de las matrices como imagen** (paso 3): `panel5_bg.svg` y
  `panel6_bg.svg` van en una `<img>` (4.322 elementos menos), con el título
  a trazos. La página queda en 7.879 nodos. Los demás fondos siguen en línea:
  quitarlos del todo (`MODOS=svg-en-linea-fuera`) solo da 1–2 fps en el
  mueble, y no compensa ahora.
- **Medida automática** (paso 4): `npm run perf:ui -- ambos --comprobar`
  mide Chromium y Firefox, con las PiP del panel 1 y de la matriz, y falla si
  algún escenario baja del mínimo de su navegador (`scripts/perf/minimos.mjs`).

PiP arrastrada y con zoom (`scripts/perf/escritorio/medir-pip.mjs`, mediana
de 3 pasadas, fps arrastre / zoom, página entera). CSV: `resultados-2026-12-12-antes`,
`-matriz` y `-fondos`.

| Navegador | Vista | PiP | Antes | Matriz ligera | + fondos imagen |
|---|---|---|---|---|---|
| Firefox | plana | panel 2 | 14,8 / 13,1 | 38,8 / 31,3 | 38,1 / 33,0 |
| Firefox | plana | panel 5 | 15,3 / 14,3 | 38,8 / 31,7 | **54,1 / 41,5** |
| Firefox | mueble | panel 2 | 9,7 / 10,6 | 14,6 / 13,9 | 15,9 / 16,1 |
| Firefox | mueble | panel 5 | 9,5 / 10,1 | 15,0 / 11,7 | 16,9 / 18,1 |
| Chromium | plana | panel 2 | 58,8 / 46,5 | 59,7 / 54,6 | 57,9 / 55,4 |
| Chromium | plana | panel 5 | 55,0 / 47,2 | 58,8 / 44,0 | 58,8 / 59,5 |
| Chromium | mueble | panel 2 | 34,9 / 34,2 | 31,1 / 22,9 | 35,2 / 35,5 |
| Chromium | mueble | panel 5 | 32,1 / 37,1 | 29,1 / 27,5 | 34,9 / 39,1 |

La bajada de Chromium en mueble con la matriz ligera era ruido: repetido
alternando el código de antes y el nuevo (dos veces cada uno), los dos dan
~35 de arrastre y ~35–38 de zoom.

Solo la capa de las PiP (`aislado`), panel 5, Firefox: plana de 26,1 / 19,9 a
58,7 / 58,0; mueble de 18,5 / 19,1 a 45,7 / 45,9.

Con los escenarios de `comparar-vistas.mjs` (rueda dentro de la PiP, sin
pantalla), Firefox ya estaba a 60 en reposo y pasa en la PiP de la matriz de
33,3 a 60,1 (plana) y de 38,7 a 59,8 (mueble); en la del panel 1, de 29,1 a
59,2 y de 28,6 a 57,3. Chromium, a 59–60 antes y después.

**Lo que queda.** En la vista plana, la PiP de la matriz llega al objetivo
al arrastrar (54) y se acerca en el zoom (41,5); la del panel 2 se queda en
38 / 33. En la de **mueble**, Firefox apenas se mueve con la página entera
(16–18), aunque la capa de las PiP sola ya va a 46: el peso está en el resto
de la vista. Quitando los módulos (`MODOS=modulos-fuera`) sube a ~24, y
quitando también todo lo demás (`aislado`), a ~40. Es lo siguiente que hay
que estudiar, con el perfilador (`PERFIL_FIREFOX`), antes de tocar nada; sin
GPU puede pesar más de lo que pesará en la tablet, que es donde hay que
juzgarlo.

#### La vista de mueble en Firefox (12-dic-2026)

Misma máquina y método que el «Resultado» (Xvfb, sin GPU, Firefox 144 de
Playwright), `VISTA=mueble WEB=src`, mediana de 2 pasadas (4 gestos), fps
arrastre / zoom. CSV: `resultados-2026-12-12-mueble-variantes.csv`.

Lo que pinta la vista de mueble además de los paneles: las tres piezas del
mueble (`<img>` de SVG), y la perspectiva del pupitre: los paneles 5, 6 y de
salida, la pieza del pupitre y el reposabrazos llevan cada uno
`perspective() rotateX()` (o `translate3d`), con `backface-visibility: hidden`.
La PiP desplegada desde el mueble mide 920 px (en la plana, unos 370), con
el marco de madera y una sombra de 50 px de desenfoque.

| Qué se quita de la vista de mueble | Panel 2 | Panel 5 |
|---|---|---|
| nada | 17,4 / 16,6 | 18,6 / 17,1 |
| todo (`aislado`, solo la capa de las PiP) | 40,1 / 31,0 | 45,3 / 41,6 |
| la perspectiva 3D (`mueble-sin-3d`: todo plano) | **26,2 / 24,7** | **27,2 / 28,6** |
| los paneles del pupitre (5, 6 y salida) | 26,4 / 23,1 | 25,8 / 25,4 |
| los paneles del armario (1 a 4) | 20,5 / 20,3 | 20,9 / 23,6 |
| los módulos (`modulos-fuera`) | 24,7 / 22,3 | 25,2 / 26,4 |
| las tres piezas del mueble | 17,8 / 17,6 | 18,2 / 20,2 |
| `backface-visibility` | 17,4 / 16,6 | 17,6 / 19,1 |
| la perspectiva 3D y los módulos | 31,2 / 28,5 | — |
| la sombra del marco y la opacidad 0,95 de la PiP al arrastrarla | 21,5 / 17,5 | — |
| nada, pero el pupitre con `will-change: transform` | 17,4 / 15,6 | — |
| nada, pero los paneles del pupitre con `contain: strict` | 17,5 / 16,8 | — |
| los filtros SVG (los interruptores) | 21,8 / 19,5 | — |
| los filtros SVG y el `drop-shadow` de las agujas | 22,1 / 19,8 | — |
| la perspectiva 3D y los filtros | 27,5 / 24,5 | — |
| solo la opacidad 0,95 de la PiP al arrastrarla | 18,4 / 16,8 | — |
| solo la sombra del marco de la PiP | 20,6 / 18,3 | — |

- **Lo que más pesa es la perspectiva del pupitre**: dejarla plana sube de
  17 a 26–28 fps, lo mismo que quitar los tres paneles del pupitre. Los
  paneles del armario, de frente, pesan mucho menos (+3).
- Las piezas del mueble y `backface-visibility` no pesan nada.
- Quitar los módulos da casi lo mismo que quitar el 3D, y la vista plana con
  la página entera va a 38–54: lo que se repinta en el pupitre son sus
  módulos y matrices en perspectiva.
- `will-change` y `contain` en el pupitre no cambian nada: no es que
  Firefox no sepa aislarlo, es que lo vuelve a pintar igual.
- La sombra grande del marco (50 px de desenfoque, sobre 976 px) y la
  opacidad 0,95 mientras se arrastra cuestan ~4 fps al arrastrar.
  (Segunda tanda: `resultados-2026-12-12-mueble-variantes-2.csv`.)

**Lo que dice el perfil** (`PERFIL_FIREFOX`, arrastre de la PiP del panel 2,
página tal cual frente a pupitre plano). Con el 3D, el hilo de la página solo
trabaja un tercio del gesto (unos 18 ms por fotograma, la mitad construyendo
la lista de dibujo) y el `Renderer` de WebRender otro tercio, pero solo llegan
a pantalla 9 fotogramas en 1,7 s (`CONTENT_FRAME_TIME` ×9); sin el 3D, 42. Y
en los dos casos WebRender procesa **unos 85 grafos de filtro SVG por
fotograma** (`SVGFEGraph`): los evalúa de nuevo cada vez.

De dónde salen: cada interruptor (`toggle-switch.svg`, insertado en línea por
`loadSvgInline` en `panelAssembler.js`, `outputChannel.js` y
`sgmeOscillator.js`) lleva dos filtros de sombra (`feGaussianBlur` +
`feOffset` + `feMerge`, uno en el cuerpo hexagonal y otro en la palanca). Los
ocho canales de salida, que van en el pupitre, tienen el suyo, y las agujas
de sus voltímetros un `filter: drop-shadow`.

**Conclusión.** En Firefox, lo que está bajo una transformación 3D
(`perspective() rotateX()`) no se queda pintado: al mover o hacer zoom en una
PiP que lo tapa (desde el mueble se abre a 920 px, centrada, encima del
pupitre), se vuelve a rasterizar entero en cada fotograma, filtros incluidos.
Por eso:

- quitar el 3D da +10 fps, y quitar además los filtros ya no da nada (27,5
  frente a 26–28): los filtros solo cuestan dentro del pupitre;
- quitar los filtros con el 3D puesto da +5 (de 17 a 22): la mitad de lo que
  cuesta el pupitre son las sombras de los interruptores de salida;
- en la vista plana los filtros no pesan (42 frente a 39–42, ruido:
  `resultados-2026-12-12-plana-filtros.csv`);
- `will-change` y `contain` no lo evitan;
- la sombra del marco de la PiP y su opacidad al arrastrar suman otros 3–4
  fps, en las dos vistas.

**Arreglos posibles, por orden** (ninguno hecho aún):

1. **Interruptores sin filtros vivos**: el cuerpo hexagonal, que no se mueve,
   como imagen (`<img>` del SVG con su sombra, que el navegador rasteriza una
   vez, como ya se hace con los mandos en `rasterImageBySrc` de
   `svgInlineLoader.js` y con los fondos de las matrices); la palanca, otra
   imagen con su sombra, volteada con la misma transformación que hoy. La
   API de los tres módulos que los usan (subir y bajar la palanca) no cambia.
   Estimado en el mueble: de 17 a 22 fps al arrastrar. En la plana, nada; en
   Chromium, a comprobar que no empeora. Quita además los nodos del SVG en línea de cada
   interruptor.
2. **Sombra del marco de la PiP más barata** (la de 50 px de desenfoque) o sin
   opacidad al arrastrar: +3–4 fps en las dos vistas. Cambia algo lo que se
   ve: lo decide Carlos.
3. **El pupitre en sí**: con lo anterior, quedarían ~22 de los ~27 que da el
   pupitre plano. Lo que falta es el raster del resto del pupitre (módulos y
   matrices) bajo la perspectiva, y no hay propiedad CSS que lo evite. La
   salida que se dejó prevista en `module_research/mueble/estudio.md`
   («Pupitre como imagen») es la única que lo quitaría del todo, y es mucho
   más trabajo. Antes, juzgarlo en la tablet: sin GPU, este raster por
   software pesa más de lo que pesará allí.

CSV de la investigación: `resultados-2026-12-12-mueble-variantes.csv`,
`-mueble-variantes-2`, `-mueble-filtros`, `-mueble-filtros-2` y
`-plana-filtros`.

#### Arreglo 1 hecho: interruptores sin filtros vivos (12-dic-2026)

Aprobado por Carlos y hecho en la rama `interruptores-sin-filtros`. Cada
interruptor (canales de salida, rango de los osciladores, secuenciador) ya
no inserta `toggle-switch.svg` en línea: son dos `<img>`, la tuerca
(`toggle-switch-base.svg`) y la palanca (`toggle-switch-lever.svg`), cada
una con su sombra dentro del SVG, que el navegador rasteriza una vez
(`ui/toggleSwitchGraphic.js`). Las dos piezas salen de
`design/knobs/toggle-switch.svg` con `scripts/tools/split-toggle-svg.mjs`, y
un test comprueba que están al día. La palanca abajo se voltea en CSS
alrededor del centro de la imagen (y = 100 del viewBox), que es lo mismo que
el `translate(0,200) scale(1,-1)` de antes, sombra incluida. La API de los
módulos no cambia. `visual:compare`: la imagen solo cambia en el suavizado
de algunos bordes (0,5 % de píxeles en los paneles 3 y de salida); la
geometría, porque el `<svg>` pasa a ser dos `<img>`. Referencia actualizada.

Misma máquina y método (Xvfb, **sin GPU**: sirve para comparar antes y
después, no con la tablet), `WEB=src`, `MODOS=normal`, mediana de 3 pasadas,
fps arrastre / zoom de la página entera. CSV:
`resultados-2026-12-12-interruptores-antes`, `-despues` y `-fuera`.

| Navegador | Vista | PiP | Antes | Después |
|---|---|---|---|---|
| Firefox | mueble | panel 2 | 15,7 / 15,3 | **19,5 / 17,3** |
| Firefox | mueble | panel 5 | 16,6 / 17,5 | **19,0 / 18,9** |
| Firefox | plana | panel 2 | 37,6 / 31,9 | 35,1 / 30,8 |
| Firefox | plana | panel 5 | 56,9 / 44,9 | 55,1 / 47,4 |
| Chromium | mueble | panel 2 | 34,3 / 34,4 | 34,2 / 33,7 |
| Chromium | mueble | panel 5 | 34,4 / 37,1 | 35,9 / 38,8 |
| Chromium | plana | panel 2 | 59,4 / 58,2 | 59,7 / 53,1 |
| Chromium | plana | panel 5 | 59,7 / 58,7 | 60,0 / 58,2 |

- **Firefox en el mueble gana 2–4 fps** (de 16–17 a 19), algo menos que los
  +5 que daba anular los filtros con CSS (`sin-filtros-svg`, de 17,4 a
  21,8). En la vista plana y en Chromium, lo mismo que antes dentro del
  ruido de esta máquina (±2–3; el zoom de Chromium plana, panel 2, sube y
  baja de una pasada a otra).
- **Los interruptores ya no pesan**: quitarlos del todo
  (`MODOS=interruptores-fuera`, Firefox, mueble, panel 2) da 17,5 / 16,6,
  frente a 18,4 / 17,6 con ellos en la misma tanda. Lo que queda hasta los
  ~27 del pupitre plano es el raster del resto del pupitre bajo la
  perspectiva (arreglo 3) y la sombra del marco de la PiP (arreglo 2).
- Cada interruptor pasa de un SVG en línea de 106 elementos (con dos
  `<filter>`) a dos `<img>`.

`npm run perf:ui -- ambos --comprobar` sobre `docs/` compilado: todo por
encima del mínimo. Firefox: arrastre / zoom de la PiP del panel 1, 53,8 /
13,4; del panel 5, 54,4 / 14,7 (los anotados en `minimos.mjs` eran 52,5 /
11–12,7 y 51–53 / 11,3–12,8). Chromium, tres pasadas: panel 1, 47,6–50,1 /
14,1–19,5; panel 5, 56,7–59,1 / 39,6–42,2. El zoom del panel 5 queda por
debajo de los 46–48 anotados, pero la web de antes, medida dos veces a
continuación en la misma máquina, da lo mismo (57,7 / 39,6–42,2): es el
ruido de hoy, no el cambio.

**Qué probar en la tablet**: en Firefox, la vista de mueble, arrastrando y
haciendo zoom en una PiP encima del pupitre; y que los interruptores (rango
de los osciladores, power de los canales de salida, secuenciador) se vean
igual, suban y bajen la palanca y tengan su sombra en las dos posiciones.

#### Decidido: el pupitre como imagen, con la textura de las fotos (12-dic-2026)

Carlos, 12-dic-2026, tras el arreglo 1: se hace el **arreglo 3, el pupitre
como imagen**, cueste lo que cueste, y con una apuesta propia: **sacarlo de
las fotos del pupitre real**. La resolución no tiene que ser grande; lo que
importa es que la textura sea más realista. Se toma de una foto o de varias
(`module_research/mueble/fotos/`, y las de los paneles aumentados, de donde
pueden salir incluso los **marcos reales** de cada panel), con los retoques
fotográficos que hagan falta, del conjunto y de cada marco. «Probablemente
mejore todo»: se prueba y se mide. El arreglo 2 (sombra del marco de la PiP)
también puede servir; lo decide quien lo haga, según lo que quede tras el 3.

Lo que hay que respetar al hacerlo:

- **El mueble se mira, no se maneja** (`module_research/mueble/estudio.md`,
  «Decidido»): los paneles del pupitre (5, 6 y salida) muestran su **estado
  real** (pines puestos, mandos, interruptores) aunque no respondan. La
  imagen del pupitre tiene que seguir enseñándolo: o el estado se pinta
  encima de la imagen, o la imagen entera se rehace cuando cambia (un solo
  bitmap bajo la perspectiva, que Firefox rasteriza una vez, en vez de miles
  de nodos).
- Tocar un panel lo despliega delante, como ahora: la PiP sigue siendo el
  panel vivo de siempre.
- **Solo de foto los marcos y lo que rodea a los paneles** (madera, cuero,
  separadores…). Las **placas** siguen siendo las vectoriales, normalizadas
  «como los planos del constructor» (Carlos, 12-dic-2026: sacarlas de foto
  no merece la pena, haría falta otra tanda de fotografías).
- **Qué foto para qué**: las del conjunto (`00_conjunto.jpg` y demás), para
  saber dónde va cada panel y las proporciones y distancias entre ellos; las
  de cerca de cada panel, para sacar su marco. Con los retoques que hagan
  falta (perspectiva, enderezado, luz) para que encajen en el mueble, y que
  dé sensación de realismo tanto en el conjunto como panel a panel.
- Medir antes y después como en el arreglo 1 (`medir-pip.mjs`, las dos
  vistas y los dos navegadores, y `perf:ui -- ambos --comprobar`); un cambio
  que empeore Chrome no va a `main`.

#### Arreglo 3, primera parte: los paneles del pupitre como imagen (13-dic-2026)

Antes de la textura de las fotos, lo que quita el coste: el pupitre deja de
tener paneles vivos pintándose bajo la perspectiva. La pieza del pupitre pasa
de `<img>` a un `<canvas>` (`ui/pupitreLienzo.js`) con el fondo del pupitre y,
en cada hueco, la **instantánea** del panel (5, 6 y salida) con su estado
real. El panel vivo sigue en su sitio, porque es el que recibe el toque que lo
despliega, pero con la clase `en-lienzo` no se pinta (`content-visibility:
hidden` y fondo transparente).

- **La instantánea** (`utils/instantaneaPanel.js`): el navegador no sabe
  «fotografiar» un trozo de la página, así que se clona el panel, sus
  imágenes pasan a `data:` URL y va dentro de un `<foreignObject>` con la
  hoja de estilos de la web (fuentes e imágenes también en línea), que se
  carga como imagen SVG y se pasa a mapa de bits. Sale **idéntica** al panel
  vivo en Chromium y en Firefox (`design/mueble/prueba_instantanea.mjs`), en
  unos 100–200 ms por panel la primera vez; los recursos quedan en caché.
  Las rejillas de las matrices son imágenes `blob:` que la web regenera y
  revoca: esas se copian de la imagen ya cargada, sin volver a pedirlas.
  `img.decode()` no sirve: Firefox lo aborta con estas SVG grandes; se carga
  con `load`/`error`. En Chromium el lienzo queda «sucio» (no se puede
  exportar), lo que da igual porque solo se enseña.
- **El estado, siempre el real**: un `MutationObserver` por panel marca la
  instantánea como vieja ante cualquier cambio dentro (mandos, pines,
  interruptores, un patch, MIDI, OSC) y se rehace a los 120 ms, como mucho
  una vez cada 400 ms por panel, para que un LED que parpadea no la rehaga
  sin parar. Mientras se rehace se ve la anterior.
- **Desplegar y guardar**: un panel desplegado no se pinta en el lienzo (se
  ve su hueco). Al volver se ve vivo hasta tener la instantánea nueva, que
  se hace en el momento. Si la instantánea falla, el panel se queda vivo y
  se dice en la consola: se ve como antes, no se rompe nada.
- Comprobación en los dos navegadores: `design/mueble/comprobar_lienzo.mjs`
  (los tres paneles en el lienzo al cargar; vivo recién guardado y en el
  lienzo poco después; sin errores). Tests: `tests/ui/pupitreLienzo.test.js`
  y `tests/utils/instantaneaPanel.test.js`.

**Medido** (`medir-pip.mjs`, vista de mueble, `WEB=src`, `MODOS=normal`, 3
pasadas, mediana; fps arrastre / zoom de la PiP). «Antes» es `main` sin el
cambio, en una copia aparte, medido justo antes en la misma máquina.

Con GPU (un portátil con Radeon Vega integrada, ventanas reales; CSV
`resultados-2026-12-13-pupitre-antes-gpu` y `-despues-gpu`):

| Navegador | PiP | Antes | Después |
|---|---|---|---|
| Firefox 162 | panel 2 | 59,9 / 48,1 | 60,3 / **55,9** |
| Firefox 162 | panel 5 | 60,0 / 57,4 | 60,1 / 57,2 |
| Chromium 158 | panel 2 | 60 / 57,9 | 60 / 59,5 |
| Chromium 158 | panel 5 | 60 / 60 | 60 / 60 |

Con GPU casi todo está ya en el techo de la pantalla (60 Hz); lo que se
mueve es el zoom de Firefox sobre el panel 2, de 48 a 56. Chromium no
empeora.

Sin GPU (Firefox con `FIREFOX_PREFS='gfx.webrender.software=true'`, que pinta
por software como en el servidor del 12-dic; CSV `-pupitre-antes-sw` y
`-pupitre-lienzo3d-sw`) la mejora era pequeña: panel 2, de 20,8 / 22 a
24 / 24,6; panel 5, de 22,9 / 27,4 a 25,9 / 30. Quitando cosas (panel 2):

| Qué se quita (con el lienzo ya puesto) | fps |
|---|---|
| nada | 23,5 / 24,3 |
| todo lo de detrás (`aislado`, el techo) | 33,8 / 30 |
| la perspectiva 3D (`mueble-sin-3d`) | 32 / 30 |
| el lienzo (`mueble-lienzo-fuera`) | 25,9 / 26,7 |
| todo el 3D menos el lienzo (`mueble-solo-lienzo-3d`) | 24,1 / 23,8 |
| el 3D de los paneles ocultos (`mueble-ocultos-planos`) | 24,1 / 24,3 |
| los paneles del armario | 29,4 / 27,7 |
| las sombras de la PiP | 37,3 / 25,8 |

**El coste no era lo que se pinta bajo la perspectiva, sino la perspectiva
misma**: con el lienzo como única pieza en 3D, Firefox va igual de lento,
porque vuelve a componer en cada fotograma ese mapa de bits con su
perspectiva. Plano, se queda pintado. Así que la perspectiva se pinta en el
lienzo, una vez: el pupitre plano en un lienzo oculto y, en el visible, fila a
fila de la pantalla, cada una agrandada en horizontal lo que le toca (girar
sobre el eje horizontal lleva cada fila a una fila; `muebleGeometry`:
`filaDelPupitre`, `escalaDeFila`, con tests de que es la misma cuenta que la
del navegador). Lo demás tampoco lleva 3D: el reposabrazos, que es un plano
vertical traído hacia delante, es una escala plana
(`transformReposabrazosPlano`), y los paneles ya pintados en el lienzo (y los
huecos de los desplegados) van invisibles y planos en la caja de su
trapecio, que es la misma que daba el 3D, así que el toque y la animación de
desplegar no cambian. Solo un panel vivo (recién guardado, o si falla su
instantánea) lleva su perspectiva, el momento que tarda en tener la nueva.

Dos detalles de la proyección:

- **A la resolución de la pantalla**: el lienzo visible se pinta a los
  píxeles con que se ve (zoom de la vista general por la densidad de la
  pantalla, hasta la del plano), desde la reducción del plano a la mitad, a
  la cuarta parte… que le corresponde. Encoger de una vez se salta filas y la
  rejilla de pines hace muaré. La web no avisa del final de un zoom: el
  lienzo mira su escala cuatro veces por segundo y vuelve a proyectar cuando
  ha cambiado y está quieta.
- Las rejillas de las matrices son SVG en `blob:`: se piden tal cual. Copiar
  la imagen cargada sale a su «tamaño natural», que en un SVG sin medidas es
  diminuto, y los pines se vuelven manchas. Solo si la `blob:` ya está
  revocada se copia, al doble del tamaño con que se ve.

**Resultado** (misma máquina y método; CSV `-pupitre-plano-sw` y
`-pupitre-plano-gpu`):

| Firefox 162 por software | Antes | Lienzo en 3D | Lienzo plano |
|---|---|---|---|
| panel 2 | 20,8 / 22 | 24 / 24,6 | **31,4 / 29,5** |
| panel 5 | 22,9 / 27,4 | 25,9 / 30 | **38,9 / 41,4** |

Un 50–70 % más, y en el techo que daba quitar todo lo de detrás
(`aislado`, 33,8 / 30). Con GPU: Firefox 60,3 / 57,9 y 59,9 / 56,3;
Chromium, 60 en todo (no empeora). Lo que queda por encima es la PiP misma
(sus sombras: arreglo 2) y los paneles del armario, de frente.

#### Arreglo 3, segunda parte: madera y cuero de foto (13-dic-2026)

La madera (tapa, costados, separadores) y el cuero (pupitre y reposabrazos)
son ya texturas sacadas de las fotos, dentro de los SVG del mueble como
patrones con la imagen en `data:`; los paneles siguen vectoriales. Cómo se
sacan, en `module_research/mueble/estudio.md`, «Texturas de foto». No cuesta
nada al arrastrar ni al hacer zoom en una PiP: los SVG se pintan una vez y
quedan como imagen (CSV `-pupitre-texturas-sw`, Firefox por software, y
`-pupitre-texturas-chromium`):

| Con las texturas | Firefox por software | Chromium |
|---|---|---|
| panel 2 | 31,1 / 25,8–30 | 60 / 52–60 |
| panel 5 | 37–39 / 35–42 | 60 / 60 |

Lo mismo que sin ellas (el zoom de Chromium sobre el panel 2 baja igual en la
primera repetición, antes y ahora).

El velo de la luz del armario (una capa translúcida sobre los paneles 1–4,
`module_research/mueble/estudio.md`, «La luz del armario») tampoco cuesta: en
la misma tanda, Firefox por software da lo mismo con él que sin él
(`mueble-sin-luz`; CSV `-pupitre-luz-sw`): panel 2, 18–19,5 / 23,5–24,4 con
velo y 18–19 / 22,6–23,3 sin él; panel 5, 22–23,5 / 28–28,7 y 21 / 25,5–26.
Ojo al comparar con las tablas de arriba: esa tarde la máquina daba menos que
por la mañana (la versión de las texturas, medida otra vez a la vez que esta,
también bajó a 18–21 / 23–24 y 22–24 / 29), así que solo valen las
comparaciones dentro de una misma tanda.

Sigue: los marcos de cada panel desde las fotos de cerca, si hacen falta.

## Decisiones pendientes (del autor)

- **Si se empaqueta para Android** (Capacitor, APK en GitHub) y si se
  recomienda Chromium en la web. Ver «La interfaz actual en navegadores
  distintos».
- **Si se quita la PWA** (idea del autor, 20-dic-2026; pospuesta hasta probar el
  APK y los instaladores de escritorio). La web quedaría más sencilla: al entrar,
  siempre la última versión, y quien quiera instalar, la aplicación. Lo valorado:
  - Se pierde abrir la web sin internet, y que lo instalado se actualice casi
    solo: las aplicaciones tendrían que avisar de que hay versión nueva.
  - iPad y iPhone: la web es su única vía, porque Capacitor queda fuera ahí.
    Conservar el icono en la pantalla de inicio y abrir sin barras
    (`apple-mobile-web-app-capable`), que no necesita service worker.
  - No basta con borrar `sw.js`: quien lo tenga seguiría con su copia vieja. Hay
    que publicar uno que borre la caché y se desinstale, y dejarlo tiempo.
  - GitHub Pages deja guardar cada fichero 10 minutos (`max-age=600`): sin service
    worker se mezclarían versiones si los nombres no llevan la suya.
- **Si se hace la prueba del motor** (paso 2) y cuándo.
- **Qué se hace con el quark**: congelarlo y escribir el cliente OSC, o
  dejarlo como está.

## Lo que no se verificó

Para no dar por hecho lo que solo es probable:

- Cómo resuelve hoy el motor web los bucles de realimentación por la matriz
  y cuánto se oye el retardo de bloque.
- Que WebAssembly rinda mejor que los worklets actuales en móvil.
- El comportamiento del WebView en Linux con esta interfaz.
- Las cifras de licencia de JUCE contra el contrato vigente.
- La versión de Chrome con «Local Network Access» para WebSocket.
- La licencia actual del SDK de VST3 y la de iPlug2.
- El estado de Cmajor.

## Fuentes

- [Local Network Access (Chrome)](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access)
- [Trystero](https://github.com/dmotz/trystero)
- [Límites de ingresos de los niveles de JUCE (foro)](https://forum.juce.com/t/revenue-limits-for-juce-tiers/61058)
- [JUCE 8 disponible (foro)](https://forum.juce.com/t/juce-8-is-available-now/61809)
- [signalsmith-clap-cpp: CLAP en C++ a WebAssembly y a VST3](https://github.com/geraintluff/signalsmith-clap-cpp)
- [WebCLAP](https://github.com/WebCLAP)
- [iPlug2](https://iplug2.github.io)

Documentos de este repo en los que se apoya: `OSC.md`,
`OSC-BROWSER-RESEARCH.md`, `MOBILE-RESEARCH.md`, `ARCHITECTURE.md`
(secciones 3.8, 4, 8 y 9), `AUDITORIA-2026-09.md`, `HOJA-DE-RUTA.md`,
`QUE-FALTA.md`.
