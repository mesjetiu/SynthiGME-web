# Sala distribuida: varios aparatos, un solo Synthi

Diseño acordado con el autor el 20-dic-2026. Sustituye, para la web, a la
propuesta de «Las tablets en red» de `ESTRATEGIA-PLATAFORMAS.md`, que partía de
los mensajes OSC. **Estado: fases 1 y 2 hechas** (todos los módulos, con teclas,
gates y botones). Lo que se decidió, midió y resultó distinto al construirlas, en
«Fase 1, como ha quedado» y «Fase 2, como ha quedado».

## Qué se quiere

Varios aparatos en la misma Wi-Fi comparten lo que se toca. Dos usos, que son
el mismo mecanismo:

- **Tocar juntos**: cada uno abre el panel que quiere y toca el mismo Synthi.
- **Un gran Synthi**: varias tablets, cada una con un panel fijo.

Todos pueden sonar; en concierto, todos en silencio menos uno.

## Decisiones

- **Pensar hacia delante.** La compatibilidad con SuperCollider no es un
  requisito: es *legacy*. El OSC se queda como está, en la app de escritorio, y
  no se construye sobre él.
- **Distribuido**: no hay aparato jefe. Cada uno lleva el estado completo y
  habla directamente con los demás (malla). Si uno cae, el resto sigue.
- **El protocolo no conoce el transporte.** Primero WebRTC; después, el mismo
  protocolo por WebSocket para el modo concierto sin internet.
- **El silencio y el panel que se mira son de cada aparato**: no viajan nunca.

## Por qué no se reutiliza la capa OSC

Leído en el código el 20-dic-2026; no reproducido en marcha:

1. Los `osc/*Sync.js` levantan `_ignoreOSCUpdates` al recibir y lo bajan con un
   `setTimeout` de 10 ms. Mientras está levantado, `_handleIncoming` **tira** lo
   que llegue a ese módulo. Si cae ahí el último valor de un giro, el mando se
   queda en otra posición.
2. Va por UDP multicast, sin confirmación ni corrección: lo perdido no se
   recupera y los aparatos quedan distintos sin saberlo.
3. Solo se envían cambios futuros: quien entra tarde no recibe el estado (la
   «Fase 2» de `OSC.md` no se hizo).

Y un navegador no tiene UDP. `OSC-BROWSER-RESEARCH.md` descartó WebRTC por no
hablar con SuperCollider; con la primera decisión de arriba, ese motivo cae.

## El modelo: un documento compartido

```
 ┌──────────┐        ┌──────────┐
 │ Móvil    │◄──────►│ Tablet 1 │
 │ completo │        │ completo │
 └────▲─────┘        └─────▲────┘
      │   (todos con todos)│
 ┌────▼─────┐        ┌─────▼────┐
 │ Tablet 2 │◄──────►│ Ordenador│
 │ completo │        │ completo │
 └──────────┘        └──────────┘
```

El estado es un mapa de **claves** (un mando, un conmutador, un pin) a valores
de interfaz, los mismos que guardan los patches: `serializeCurrentState` en
`stateSerializer.js` y los `serialize`/`deserialize` de cada módulo.

- **Cada clave lleva su versión**: contador lógico más identificador del aparato
  para desempatar. Gana la mayor. Así el orden de llegada y los duplicados dan
  igual y todos acaban en lo mismo. No usar la hora del reloj: los aparatos no
  la tienen igual.
- **Los pines, uno a uno**, con una marca al quitarlos; no la matriz entera, o
  dos personas pinchando a la vez se borrarían los pines.
- **Durante un arrastre** se envía el último valor varias veces por segundo,
  fundiendo los intermedios (punto de partida: 30–60 Hz, a medir). El valor
  final se envía siempre.
- **Al entrar** se recibe el estado completo de los que ya están. Lo que tuviera
  quien entra se sustituye. El primero que abre la sala aporta el suyo.
- **Cada pocos segundos** se intercambia un resumen del estado; si difiere, se
  piden las claves que falten. Es la red de seguridad que no había en OSC.
- **Cargar un patch, reiniciar, deshacer y rehacer** son muchos cambios de clave
  y viajan como tales.
- **Anti-bucle por origen**, no por tiempo: aplicar algo remoto no genera envío,
  y nunca se descarta nada recibido.
- **Lo que es gesto y no posición** (teclas, pulsadores del secuenciador, llave
  del voltaje aleatorio) va como evento aparte, sin fundir ni repetir. Si un
  aparato desaparece con una tecla pulsada, los demás la sueltan.

### Dos que tocan el mismo mando

Gana el último. Mientras alguien tiene un mando cogido, lo remoto no debe
arrancárselo del dedo: al soltar, se queda con la versión mayor.

## Transporte

**WebRTC, canales de datos.** Es lo único que conecta navegadores entre sí desde
una página `https` publicada, iPad incluido. Para encontrarse hace falta
internet; candidata, [Trystero](https://github.com/dmotz/trystero), que usa
redes públicas o un relé propio. Los mensajes del Synthi van directos entre
aparatos y no pasan por esa señalización.

Antes de adoptarla: versión vigente, licencia compatible con GPL-3.0-or-later,
tamaño, y que entre empaquetada en el build (nada de CDN). Cargarla solo al
entrar en una sala: quien no la use no debe pagarla ni contactar con nadie.

Interfaz mínima de un transporte: entrar, salir, enviar a uno o a todos, y
avisar de mensaje, llegada y marcha de un aparato. Uno en memoria, con pérdida,
desorden y retardo configurables, para las pruebas.

### Sin confirmar

- Si Chrome aplica a WebRTC (en las versiones probadas, aún no) su
  [permiso de red local](https://developer.chrome.com/blog/local-network-access).
  En 2025 no lo hacía, pero había intención de añadirlo.
- Cómo se portan Firefox y Safari en la misma red. Hay
  [un fallo antiguo de Firefox](https://bugzilla.mozilla.org/show_bug.cgi?id=1698141)
  con las direcciones locales ocultas (mDNS). Ver «Medido».
- Cuántos aparatos aguanta la malla (se piensa en 2 a 6; probados, 3).
- Las Wi-Fi que aíslan a sus clientes: ahí no habrá conexión directa. Debe
  decirse en pantalla, no quedarse «conectando».

## Fase 1, como ha quedado

| Fichero | Qué hace |
|---|---|
| `sala/documento.js` | claves con versión, resumen y comparación |
| `sala/sesion.js` | el protocolo; no sabe de transporte ni de osciladores |
| `sala/enlaceSynthi.js` | lee los mandos y los pines, y pone lo que llega |
| `sala/transporteWebrtc.js` | Trystero; se compila aparte |
| `sala/sala.js` | entrar, salir y los avisos |
| `ui/salaControl.js`, `ui/salaDialog.js` | botón de la barra y diálogo |

### Decisiones

- **De quién es el estado.** Cada documento tiene una raíz {peso, id}. Solo, pesa
  0; cuando dos se encuentran, el que lleva más tiempo en la sala asciende y su
  peso pasa a ser ese tiempo (una duración, no la hora). Entre raíces que ya
  pesan gana la mayor. Dos documentos de origen distinto nunca se mezclan: uno
  sustituye al otro. Por menos de 2 s de diferencia no hay «más antiguo»: lo
  decide el identificador, porque el retardo de la red engañaría.
- **Los cambios de aquí se descubren mirando**, no con avisos: cada 33 ms se lee
  la interfaz y se envía lo que difiere. Así entran el dedo, MIDI, los patches y
  deshacer sin tocar cada uno; los pasos intermedios se funden y el último no se
  pierde. Lo que llega se apunta como ya visto y no vuelve a salir.
- **Deshacer quita solo lo propio.** Los cambios ajenos se incorporan a las fotos
  del historial; si no, deshacer se llevaría lo que otro tocó entretanto. Al
  recibir el documento de otro, el historial empieza de cero.
- **El nombre de la sala es la llave**: quien lo sepa, entra. Por eso se propone
  uno con un número al azar. Se normaliza (mayúsculas, tildes, espacios).
- **No se entra sola al abrir la página**: recuerda el nombre, y se pulsa.

### Trystero, comprobado

Versión 0.27.0, licencia MIT (también la de sus dependencias), fijada y
empaquetada; su licencia va dentro del fichero compilado. 156 KB, 57 comprimidos
(gzip), aparte de `app.js`: sin entrar en una sala no se baja ni se contacta con
nadie (lo comprueba `design/sala/probar_sala.mjs`). Al entrar se contacta con:

- **relés públicos de Nostr** (cinco), para encontrarse: ven la dirección IP y
  un resumen (SHA-256) del nombre de la sala, que un nombre corriente no oculta
  a quien lo adivine; lo demás va cifrado, y lo que se toca no pasa por ellos;
- **STUN** de Google y Cloudflare, para averiguar la propia dirección.

Se pueden poner relés propios en `localStorage`, `synthigme-sala-reles`,
separados por comas. Lo que se toca va directo entre los aparatos, cifrado.

### Lo que el diseño daba por supuesto y no era así

- `onToggle` de las matrices es asíncrono. Un pin que se quita antes de acabar
  de conectarse quedaría sonando: lo que llega va en una fila por pin.
- `deserialize` no sirve para aplicar cambios sueltos: en las matrices quita y
  vuelve a conectar todos los pines. Para uno solo está `ponerPin`.
- `setValue` de un mando cuenta como gesto de quien está delante y entraría en
  su historial: ahora admite `{ avisar: false }`, que sí mueve el audio.
- El OSC de escritorio sale por los `onChange`, así que lo que llega por la sala
  también se manda por OSC si está activado. No se ha tocado.
- Un pin de una entrada externa puede pedir permiso de micrófono en cada
  aparato, como al cargar un patch.

### Medido (20-dic-2026)

En un mismo ordenador:

`node design/sala/probar_sala.mjs docs [chromium|firefox|mixto|aislado|publico]`,
con conexiones WebRTC reales:

- Chromium con Chromium, Firefox con Firefox y uno con otro: se encuentran en
  0,3 a 1 s y todo se sigue.
- Del mando de uno al del otro: mediana de 32 a 41 ms, máximo de 80 a 330. Casi
  todo es el muestreo y el dibujo, no la red.
- Leer todos los mandos y pines cuesta 0,06 ms cada vez, con 60 pines puestos.
- Con los relés públicos, igual. Uno de los cinco no contestaba y no se notó.
- Sin camino directo, el aviso sale a los 24 s, en uno de los dos; el otro acaba
  diciendo que no aparece nadie.
- Si un aparato desaparece sin despedirse, se nota a los 10 s como mucho.
- El protocolo converge con mensajes perdidos, repetidos y desordenados
  (`tests/sala/`).

Entre dos ordenadores de la misma red (Linux y Windows), con la web publicada:

- Chromium con Edge: se encuentran en 0,3 a 0,7 s; mediana de 13 a 24 ms, máximo
  de 50 a 98. Van directos por la red local, con 1 ms de ida y vuelta.
- El permiso de red local de Chrome no se aplica a WebRTC: consultado en las
  versiones probadas dice «prompt», y conecta sin preguntar. Navegadores sin
  ventana: falta verlo en uno normal.
- **Firefox (Linux) con Edge (Windows) no conecta**, 2 de 2. Dentro de un mismo
  ordenador Firefox y Chromium sí. Cuadra con el fallo de las direcciones ocultas
  (mDNS) de «Sin confirmar»; no se ha averiguado más.
- Tres a la vez (`design/sala/probar_tres.mjs`): tocando los tres acaban iguales,
  también en ese caso, porque el que ve a los otros dos les pasa lo que falta con
  el resumen (hasta 3 s de retraso). En pantalla solo se ve que falta uno en la
  lista: el aviso sale si no se conecta con nadie.

## Fase 2, como ha quedado

| Fichero | Qué hace |
|---|---|
| `sala/mandos.js` | la lista de todos los mandos: cómo se lee y se pone cada uno, si alguien lo tiene cogido y dónde está en un patch |
| `core/pulsados.js` | quién aprieta cada tecla, gate y botón, aquí o en otro aparato |

### Qué viaja

Con el valor que guardan los patches: osciladores, ruidos, voltaje aleatorio,
envolventes, filtros, anillos, reverberación, eco, osciloscopio, frecuencímetro,
banco de octavas, amplificadores de entrada, envíos y retornos, voltímetros, slew
limiters, seguidores, PVC, teclados, mandos y palancas del secuenciador,
joysticks, canales de salida y los pines. Son 294 valores, más los pines.

Como gesto: las teclas (en pantalla y por MIDI), los tres Gate y los botones del
secuenciador.

No viaja: el silencio general, la vista, ni los mandos que aún son decorado
(Invertor/Buffer, Option 1).

### Decisiones

- **Añadir un mando es una entrada en `mandos.js`**; el enlace y el protocolo no
  saben de módulos. Si falta en un aparato, se guarda y se pasa, sin aplicarlo.
- **Los gestos van aparte del documento**, numerados por cada aparato. Antes de
  mandar uno se envía lo que se haya movido: el mando girado justo antes del
  botón cuenta.
- **Se cuentan las manos**: una tecla apretada en dos aparatos suena una vez y
  calla al soltarse en los dos. Si uno sale o desaparece, se suelta lo suyo.
- **El «hola» lleva lo que se tiene pulsado.** Un «soltar» perdido se corrige en
  3 s como mucho, y quien llega oye lo que ya estaba sonando. Un botón perdido
  no se repite: tarde sería peor.
- **El protocolo es el 2.** Con un aparato sin actualizar no se comparte nada y
  se dice en pantalla.

### Lo que hay que saber

- **El secuenciador es de cada aparato**: sus mandos, palancas y botones se
  siguen, pero lo grabado, el paso y el reloj no se comparten. Dos que suenen a
  la vez se irán separando. Es de la fase 4.
- **La altura que el teclado retiene al soltar no viaja.** Con teclas apretadas no
  hay duda: manda la más aguda, llegue en el orden que llegue. Pero si dos
  aparatos sueltan casi a la vez, cada uno puede retener una altura distinta, y
  quien entra no recibe la retenida, hasta la siguiente nota. Por arreglar.
- Los gestos van directos: entre dos que no se ven, un tercero les pasa los
  mandos, pero no las teclas.
- Las notas, gates y botones que entran por OSC no pasan a la sala; los mandos,
  sí. Con sala y OSC a la vez entre los mismos aparatos, los botones llegarían
  dos veces.
- Solo un dedo de aquí puede arrancar el audio: si en un aparato no se ha tocado
  nada, lo que llega se ve pero no suena.

### Medido (20-dic-2026)

Con `design/sala/probar_sala.mjs`, en un mismo ordenador y sin tarjeta gráfica ni
de sonido; Chromium, Firefox y mezclados:

- Los 294 valores cambiados de golpe llegan todos, en 150 a 210 ms.
- De apretar una tecla, un gate o un botón a que el otro lo haga: de 1 a 61 ms.
- Leer todos los mandos y pines cuesta de 0,16 a 0,32 ms cada vez (0,06 en la
  fase 1): un 1 % del tiempo.
- Un mando solo, entre Chromium y Chromium: mediana de 21 ms. Con Firefox, de 68 a
  157, más que en la fase 1 (32 a 41); la máquina estaba cargada y Firefox dibuja
  ahí sin aceleración. No se ha averiguado cuánto es de la sala.
- Sin tocar nada, los dos quedan iguales y quietos: no hay eco.

Entre dos ordenadores de la misma red (Linux y Windows), con la web publicada:

- Chromium con Edge: los 294 valores, en 127 ms; los gestos, de 9 a 29 ms; un mando
  solo, mediana de 22 ms y máximo de 56.
- Con tres (Chromium, Firefox y Edge) se ven todos y acaban iguales. **Firefox
  conectó con Edge**, 1 de 1: en la fase 1 no lo hizo, 2 de 2. No se ha averiguado
  de qué depende.

### Sin comprobar

Móviles y tablets, Safari (iPhone y iPad) y una Wi-Fi que aísle de verdad a sus
clientes.

## En concierto

Aunque el estado sea idéntico, las máquinas **no suenan idénticas**: fases
libres, ruido y voltaje aleatorio son de cada una. Así que suena una, y esa
marca también el paso del secuenciador, las agujas y las luces que enseñan las
demás. Las otras pueden ir en «solo mandos», con el motor de audio parado.

**Sin internet**: el ordenador que suena sirve la página y hace de centro por
WebSocket, con un router propio. Deja de haber malla, pero si ese ordenador cae
tampoco hay sonido. Por `http` plano no hay AudioWorklet en las tablets, que
serían solo mandos.

## El secuenciador y el teclado, decidido el 20-dic-2026 (sin hacer)

**Un solo secuenciador, que lo lleva un aparato**, y los demás lo siguen. Su paso
puede depender de señales que son de cada máquina (reloj externo, arranque y
parada por la matriz) y lo que graba son voltajes de la suya: no hay forma de que
varios lleguen por su cuenta a lo mismo.

- **Lo lleva el máster, y siempre hay uno a la vista.** Quién suena no lo sabe nadie
  más que quien escucha, así que no se adivina: de entrada es el primero de la
  sala, y cualquiera puede hacerse máster en cualquier momento, sin permiso. La
  lista de aparatos dice quién es.
- El máster puede echar un candado para que nadie lo coja sin querer. Es contra
  descuidos, no contra nadie: quien toca es un grupo. Si el máster se va o se cae,
  con candado o sin él, pasa al más antiguo, y si vuelve no lo recupera solo.
- Ser máster no cambia quién suena: el silencio sigue siendo de cada aparato.
- Botones, mandos y palancas, desde cualquiera, como ahora; los ejecuta él.
- Él manda cada paso («voy por el 37») y lo que va grabando. Los demás no corren su
  reloj ni graban: ponen el contador y sacan ese paso de su copia de la memoria.
- La memoria (1024 pasos de 8 bytes, 8 KB) la tienen todos. Al entrar se recibe; si
  el que lo lleva cae, sigue otro desde el último paso.
- Antes: la memoria hoy no sale del worklet. Hace falta poder leerla y escribirla,
  y de paso guardarla en los patches, que ahora la pierden.
- Dos que suenen a la vez irían con el retardo de la red entre ellos. Afinarlo
  (relojes sincronizados) solo si se echa en falta.

**El teclado, como en la fase 2**: las teclas viajan y cada aparato calcula la
altura. Falta compartir la nota retenida, como un valor más del documento. Quien
toca se oye a sí mismo al momento si su aparato suena; si solo suena otro, con el
retardo de la red y del audio.

Orden: la nota retenida, la grabación en los patches y el secuenciador único.

## Fases

1. **Lo mínimo que se toca**: sala por nombre, estado completo al entrar, y
   osciladores y matrices en vivo. Publicado en la web para probarlo con un
   móvil y una tablet. Hecha.
2. **Todos los módulos**, con los eventos (teclas, secuenciador). Hecha.
3. **«Esta tablet es el panel N»** y «solo mandos»; entrar por QR.
4. **Concierto**: quien suena manda luces, agujas y paso; modo sin internet.

Hecho de la fase 1 = en dos navegadores de verdad los osciladores y los pines se
siguen, quien entra tarde ve lo mismo, y el banco de pruebas con mensajes
perdidos, repetidos y desordenados converge siempre.
