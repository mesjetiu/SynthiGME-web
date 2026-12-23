# Qué le falta al instrumento

> Reflexión escrita el 21-sep-2026, después de la auditoría
> de septiembre (`AUDITORIA-2026-09.md`) y de una lectura de la especificación
> original de EMS de 1971 (`module_research/manual_ems_1971/`).
>
> **Actualizado el 21-sep-2026 por la tarde** con el `Synthi 100 Technical
> Manual` (105 páginas, serie de planos D100 — la misma que citan nuestros
> configs), que apareció en el grupo de Telegram «Synthi documentación» junto
> con otros 14 documentos, entre ellos 63 páginas de esquemas de 1977. Están en
> el servidor, fuera de este repo por ser obra con derechos: ver
> `module_research/README.md`, que lleva el índice de secciones del manual.
>
> **Jerarquía de fuentes.** Manda el manual técnico D100. El folleto de EMS de
> 1971 describe la misma arquitectura con **otra electrónica**: vale para
> entender la intención de cada módulo, **no para fijar valores** — ya indujo
> tres recomendaciones erróneas.
>
> **Esto no es una lista de tareas.** `TODO.md` ya es eso. Esto es un intento de
> responder a otra pregunta, que es distinta: *¿qué le falta a esta emulación
> para ser el Synthi 100 entero?* Unas cosas están verificadas en el código,
> otras son hipótesis razonadas y se señalan como tales.

---

## Lo primero: el instrumento ya es un instrumento

Conviene decirlo antes que nada, porque el resto del documento es una lista de
ausencias y da una impresión injusta. Lo que hay hoy suena y se toca: doce
osciladores con sus dos salidas, ocho filtros, tres moduladores de anillo, tres
generadores de envolvente, dos generadores de ruido, reverberación de muelle,
eco A.D.L., banco de filtros de octava, convertidor de altura a voltaje, dos
seguidores de envolvente, tres limitadores de pendiente, voltaje aleatorio,
dos teclados, dos joysticks, el secuenciador digital 1000, ocho amplificadores
de entrada, ocho canales de salida con sus voltímetros, osciloscopio, y las dos
matrices de 60 × 60 que es lo que convierte todo eso en un Synthi y no en una
colección de módulos.

Se puede componer con esto. Lo que sigue es lo que aún no.

---

## 1. Módulos que faltan enteros

### 1.1 El Echo A.D.L. — hecho (18-dic-2026)

Era el agujero más visible: cuatro mandos dibujados y ni una fila ni una columna
en las matrices. Ya suena, sacado del plano D100-09 componente a componente
(`module_research/echo/NOTAS.md`): BBD de 4096 celdas con su reloj de 4046
(~28 a ~571 ms), filtros de tres polos con su pico, realimentación que
autooscila cerca del tope, Mix por OTA 3080 que solo dosifica el eco, y alias e
imágenes del muestreo cuando el reloj baja. En las matrices, donde dice la
serigrafía: entrada en la columna 2 y salida en la fila 125 del panel 5; CV de
Mix y de Delay en las columnas 2 y 3 del panel 6.

Queda por confirmar contra la máquina de Cuenca lo que el plano deja abierto:
el nivel exacto al que recorta el BBD (estimado) y que un CV positivo en el
nodo de Mix **reste** eco, que es lo que dice el plano.

### 1.2 ~~La segunda unidad de reverberación~~ — descartada

**La máquina de Cuenca no tiene segunda reverb** (confirmado con quien la
conoce, 18-dic), y la serigrafía de las matrices tampoco le da fila ni columna.
No se implementa. Queda el razonamiento de antes, como historia de por qué se
pensó que sí:

Las fuentes genéricas hablan de **dos**: la
especificación de 1971 («Two Voltage Controlled Reverberation Units»), la hoja
de cableado de 1977 («MODULE WIRING **REVERB DRIVE 1&2**») y el plano de
cableado D100-16 W del manual de 1982. Y el propio `reverberation.config.js` lo
reconoce por escrito, así que fue una decisión consciente en su día.

Como es **la misma placa dos veces**, implementarla es instanciar el módulo otra
vez: no hay circuito nuevo que estudiar. Detalle completo, con los cuatro parámetros de
fábrica y el contraste contra nuestro DSP, en
`module_research/spring_reverb/NOTAS.md`.

Lo interesante de tener dos es poder encadenarlas o realimentar una en la otra.

### 1.3 Los tres slew limiters — hechos (18-dic-2026)

Sacados del plano D100-06 componente a componente
(`module_research/slew_limiters/NOTAS.md`). Son limitadores de pendiente de
verdad, no un paso bajo: comparador en lazo abierto, OTA 3080 e integrador, así
que la salida va hacia la entrada en **rampa recta** y luego la sigue con
ganancia 1. Con el mando a 0, ~92 V/s (una octava en 11 ms); la pendiente baja
lineal con el mando y, pasado ~9,5, la salida se congela. El CV de SLEW CONTROL
suma: positivo frena, negativo acelera. En la matriz de control: entrada en las
columnas 54-56, SLEW CONTROL en las 57-59 y salida en las filas 94-96.

El gesto que el folleto de 1971 ponía de ejemplo ya se puede hacer: el teclado
por un slew hacia el oscilador, y la velocidad de pulsación a su SLEW CONTROL;
el glissando entre dos notas depende de la fuerza con la que se toca.

Queda por confirmar contra la máquina de Cuenca **el extremo del mando**: el
plano congela la salida a 10, y el Handbook (máquina anterior) habla de
3 s/octava a 10 y aún más lento con CV. Las dos cosas cuadran con el mismo
circuito si el cursor se queda ~40 mV por debajo de 11,4 V (ver las NOTAS).

### 1.4 Los dos envelope followers — hechos (18-dic-2026)

Sacados del plano D100-14 (`module_research/envelope_followers/NOTAS.md`):
rectificador logarítmico de onda completa con 1N4148 y un diferencial con dos
polos (~33 y ~41 Hz) que responde en unos 10 ms. Dan **~0,9 V por cada 6 dB**
de la entrada con el mando a 10, y el Handbook dice «up to approx. 1 volt/6dB».
Mando bipolar: a 5 no dan nada; de 5 a 0, lo mismo invertido. Entrada en las
columnas 48-49 del panel 5 y salida en las filas 92-93 del panel 6.

Son muy sensibles: cubren de ~1 mV a ~1 V, y una señal a plena escala los
satura. Para seguir dinámicas fuertes, mejor un pin de más resistencia.

Son la puerta de entrada del audio al dominio del control: una señal de audio
ya puede modular algo en función de su propia amplitud.

### 1.5 ~~Los envíos y retornos externos~~ — hechos (18-dic-2026)

Cuatro y cuatro, como decía el folleto y confirma el D100 (planos D100-10 y
D100-12). Los ocho mandos del panel 2 ya suenan: envíos en las columnas 44-47
de audio y retornos en las filas 83-86. El «equipo externo» son los canales
físicos, elegidos en Ajustes de Audio (filas Send 1-4 en la salida, columnas
Ret1-4 en las entradas); sin ruteo, el envío no sale y el retorno está en
silencio. Detalle en `module_research/treatment_sends/NOTAS.md`.

Queda abierto lo que se apuntaba aquí: que el «equipo externo» pueda ser
también un `AudioWorklet` del usuario u otra pestaña. Es el punto por donde la
máquina histórica se abre a lo que hoy se puede hacer.

### 1.6 ~~El frecuencímetro~~ — hecho (18-dic-2026)

Era el último módulo con nombre que no funcionaba. «FREQUENCY - COUNTER -
TIMER» del panel 2: cuenta de verdad los pasos por el umbral de lo que llega a
la columna 56 de audio, con el convertidor lineal/TTL del plano D100-18 C1. El
aparato no es el Dawe del folleto de 1971, sino un contador con el integrado
Intersil ICM7216, y de su hoja de datos sale lo que hace cada posición de
FUNCTION y RANGE. FREQUENCY RATIO y TIME INTERVAL esperan a una entrada B (el
BNC «RATIO INPUT») que la web no tiene, y se comportan como el aparato con ella
al aire. Detalle en `module_research/frequency_meter/NOTAS.md`.

### 1.7 Los enchufes y los cables — para más adelante

El Synthi no se conecta solo con pines: tiene enchufes a la vista, y en la web son
decorado. Idea de Carlos (20-dic-2026), **aplazada por él**: que se puedan enchufar y
**dibujar cables** entre ellos, en todo el instrumento y no solo en el osciloscopio.

Lo que hay, y lo que se ganaría:

- **Osciloscopio (Gould OS300), en su frontal**: Ext Trig (disparar con una tercera
  señal: hoy sus botones funcionan, pero sin cable el disparo espera), las entradas CH1 y
  CH2, y la salida Cal 1V (cuadrada de 1 V y ~1 kHz).
- **Frecuencímetro**: RATIO INPUT, sin la que FREQUENCY RATIO y TIME INTERVAL no miden.
- **Regleta de conectores**, bajo los paneles 1 a 4: entradas, salidas individuales, envíos
  y retornos. Es la «regleta funcional» de `module_research/mueble/estudio.md`.

Propuesta, sin decidir: tocar un enchufe, elegir con qué se une y que el cable quede
dibujado encima del mueble, también de lejos; tocarlo otra vez lo quita; se guarda en el
patch. **Un solo sistema para todos los enchufes**, no un menú para cada uno. Por pensar
antes: qué enchufes hay de verdad en cada panel (manuales y fotos), qué une cada cable en
el motor de audio y cómo se dibuja en el lienzo de la vista general.

### 1.8 El Invertor/Buffer — falta

En el panel 4, encima de Key 4: dos mandos dibujados, **Gain** (de −5 a +5) y **Offset**, que
no hacen nada. En el de verdad es un módulo aparte, con su entrada y su salida en la matriz
de control (plano D100-15 W1/2 del manual de 1982): da la vuelta a un voltaje, lo atenúa y le
suma otro fijo. El Handbook lo presenta con los teclados (PDF 60) porque es lo que se usa para
invertir la altura o correrla. El código del teclado llevaba un `pitchOffset` y un `invert`
que eran suyos; se quitaron el 23-dic-2026. Es el eslabón R10 de `CADENA-2026-12.md`.

---

## 2. Los huecos de las matrices

Esto no lo había mirado nadie y creo que es la pista más útil de todo el
documento. Conté qué filas y columnas de los dos blueprints no tienen nada
asignado. El resultado encaja con los módulos que faltan de una manera que no
parece casual.

**Verificado** (salido de contar el código):

| Matriz | Huecos |
|---|---|
| Audio (panel 5) | filas ~~83-86~~; columnas ~~2~~, ~~44-47~~, ~~48-49~~, ~~56~~ |
| Control (panel 6) | filas ~~92-96~~; columnas ~~2, 3~~, ~~54-59~~ |

**Cerrado contra la serigrafía (18-dic)**: la columna 2 de audio y las columnas
2 y 3 de control son del **eco**, no de una segunda reverb. Lo dicen los rótulos
de las matrices (ECHO A D L sobre esas columnas; MIX y DELAY en control) y la
fila «ECHO / A. D. L.», que es la 125 de audio. La reverb 2 tendría que estar en
otro sitio, y no lo está: la máquina de Cuenca no tiene segunda reverb (ver 1.2).

**Cerrado también contra la serigrafía (18-dic)**: las filas 92-96 de control
son los dos envelope followers (92-93) y los tres slew limiters (94-96); las
columnas 54-59 de control, la entrada (54-56) y el SLEW CONTROL (57-59) de los
slews; y las columnas 48-49 de audio, las entradas de los followers.

**Cerrado contra el D100 y la serigrafía (18-dic)**: las filas 83-86 de audio
son los cuatro retornos externos y las columnas 44-47, los cuatro envíos (los
dos ya implementados). Y la **columna 56 de audio**, el último hueco, es la
entrada del **frecuencímetro** («FREQUENCY METER» en la serigrafía), también
implementado: ya no queda ninguna fila ni columna rotulada sin módulo.

**Hipótesis** (razonadas, sin confirmar contra manual ni contra la máquina real):

- ~~Filas 92-96 de control = los tres slew limiters y los dos envelope
  followers~~: **confirmado** (ver arriba).
- ~~Filas 83-86 de audio = los cuatro retornos de tratamiento externo~~:
  **confirmado** (ver arriba).
- ~~Columna 2 de audio = entrada de la reverb 2~~: **desmentido**, es la del eco
  (ver arriba).
- ~~Columnas 44-47 de audio = los cuatro envíos externos~~: **confirmado**.

Si estas hipótesis se confirman, el mapa de lo que falta deja de ser una lista
de deseos y pasa a ser un plano con coordenadas. **Merece la pena dedicar una
sesión a cerrar ese inventario contra los manuales**, que es trabajo de archivo,
no de programación, y se puede hacer una vez y para siempre.

---

## 3. Lo que está pero podría ser más fiel

Aquí no falta nada: funciona. La pregunta es si se parece bastante. Todo esto
sale de contrastar el código con la especificación de **1971**, que no es la de
esta máquina: son **preguntas para el manual de 1982**, no conclusiones.

> **Dos avisos ya cobrados.** Al escribir la primera versión de este documento
> se propuso, desde el folleto de 1971, cambiar los voltios por octava y la
> frecuencia base del banco de octavas. **Las dos propuestas eran erróneas**: el
> material de 1982 que ya estaba en `module_research/` dice 1 V/oct (extracto
> del convertidor de altura a voltaje) y 63 Hz con pendiente de 12 dB/oct y
> ganancia de 10 dB (extracto del banco de octavas). O sea, lo que tenemos
> implementado. Sirva de recordatorio de lo fácil que es equivocarse con la
> fuente equivocada.

- **Pendiente de los filtros**: «12 dB for first octave and 18 dB per octave
  thereafter». No es una pendiente constante: arranca suave y se endurece.
  Nosotros hacemos 24 dB/oct planos. Esto es carácter sonoro puro. **Pero los
  filtros de Cuenca son CEM 3320**, así que la curva de 1971 puede no aplicar:
  a verificar en el manual del 82.
- ~~**Rango de los joysticks**~~: el folleto de 1971 dice ±2 V, pero el Handbook
  del Synthi 100 dice ±8 V por eje, que es lo que damos (desde el 22-dic-2026 de
  verdad: antes salía la mitad).
- ~~**El secuenciador**~~: comprobado entero contra el manual de 1982 y el
  Handbook (23-dic-2026), `module_research/sequencer/comprobacion_2026-12.md`.
  Queda sin saber, porque no lo dicen los papeles, el tope exacto del reloj y si
  Master Reset borra lo grabado.
- ~~**Los teclados**~~: comprobados contra el manual de 1982 y sus planos
  (23-dic-2026), `module_research/keyboards/comprobacion_2026-12.md`. No consta
  cuánto cae el disparo al redisparar, que es cosa de su programa.
- **Q del banco de filtros de octava**: el folleto de 1971 los llama
  «resonating filters», y el extracto de 1982 habla de «característica de filtro
  de peine» y de un «ligero efecto de resonancia» en ajustes altos. Las dos
  fuentes apuntan a un Q mayor que el √2 que usamos. Es lo único de ese módulo
  que sigue abierto; lo demás está confirmado correcto.
- ~~Tres generadores de ruido~~. **Falso para esta máquina**: el manual técnico
  titula su sección 9 «**Dual** Noise Generators». Dos, como tenemos. Tercera
  recomendación errónea salida del folleto de 1971.
- **Damping de la reverb**: **resuelto con el plano D100-16 C1**. La electrónica
  corta en **12,4 kHz** (C8 330 pF ∥ R23 39 K), no en los 4.500 Hz que usamos
  nosotros; nuestro valor modela la pérdida mecánica del muelle, que es otra
  cosa y no está en el esquema. Sigue siendo decisión de oído, pero hay tres
  veces más margen del que creíamos. Y **falta un paso alto**: el muelle se
  excita a través de una red que corta hacia los 48 Hz. Detalle y esquema en
  `module_research/spring_reverb/`.
- **Simetría del seno**: **resuelto con el plano D100-02 C1** (dic-2026). El seno se
  hace ahora como en el circuito, y al deformarlo salen los armónicos pares.

Y de la propia casa: los **pines con diodos y condensadores** del manual de
Belgrado, que convierten la matriz de un conmutador en un procesador: de toda la
lista, lo que más «suena a Synthi». La **intermodulación entre ondas del mismo
oscilador**, que estaba aquí a su lado, queda descartada: con los valores del
plano, los sumadores (IC 6 e IC 7) no llegan a saturar
(`module_research/oscillators/comprobacion_2026-12.md`).

---

## 4. Lo que no es el instrumento, sino la plataforma

No es menos importante; es de otra naturaleza.

- **Móvil**: no se conceden los permisos de micrófono en Chrome Android, y no se
  pueden importar patches. Si lo fundamental es que funcione en el navegador
  —y lo es—, estos dos son topes duros, no molestias.
- **Rendimiento**: ~45.000 nodos DOM, ~26.000 SVG, 8.442 pines, 33 FPS en
  reposo en la línea base. Es un techo estructural: no se arregla con trucos,
  se arregla decidiendo si el zoom global continuo sigue siendo la forma
  correcta de navegar por una máquina de este tamaño. Está todo medido y
  razonado en `TODO.md` y en `ARCHITECTURE.md` §3.1.3.
- **Patches**: verificar que guardan absolutamente todo, y poder sobrescribir.
- **Integración continua**: hoy las pruebas solo corren si alguien las corre.

---

## 5. Si tuviera que ordenarlo

Mi lectura, sabiendo que la decisión no es mía:

1. ~~**El eco.**~~ Hecho (18-dic-2026).
2. **El móvil.** Micrófono y patches en Android. Es donde más gente va a abrir
   esto y ahora mismo llegan a una pared.
3. **Cerrar el inventario de las matrices** contra el manual de 1982. Es barato,
   se hace una vez, y convierte todo el punto 1 y el 2 de este documento en un
   plan con coordenadas en vez de en una intuición. Es también la ocasión de
   resolver de una vez las preguntas del punto 3.
4. ~~**Los slew limiters y los envelope followers.**~~ Hechos (18-dic-2026).
5. **La fidelidad analógica**: pendiente real de los filtros,
   pines con diodos. No es urgente para nadie, pero es lo que separa una
   emulación correcta de una emulación viva, y es donde este proyecto tiene algo
   que decir que no tienen otros.

~~Los envíos externos~~ (hechos el 18-dic-2026; la segunda reverb queda
descartada: esta máquina no la tiene). ~~El frecuencímetro~~, hecho también el
18-dic-2026.

---

## Fuentes

- **Manual técnico Datanomics 1982** — la fuente que manda para esta máquina.
  **No está en abierto**: el 21-sep-2026 se buscó en Elektrotanya (403),
  Scribd, Audiofanzine, Archive.org y varios foros, sin resultado. Lo que hay
  en el repo son extractos suyos, vía NotebookLM, en
  `module_research/{envelope_shapers,octave_filter_bank,output_channels,pitch_to_voltage_converter,sequencer}/`.
- `module_research/manual_ems_1971/` — especificación original de EMS (1971),
  páginas escaneadas y notas con el contraste contra nuestra implementación.
  **Fuente secundaria**: misma arquitectura, otra electrónica.
- `module_research/spring_reverb/NOTAS.md` — la reverberación en detalle.
- `AUDITORIA-2026-09.md` — estado verificado del código y prioridades.
- `TODO.md` — la lista de tareas propiamente dicha.
