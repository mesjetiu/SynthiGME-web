# Sala distribuida: varios aparatos, un solo Synthi

Diseño acordado con el autor el 20-dic-2026. Sustituye, para la web, a la
propuesta de «Las tablets en red» de `ESTRATEGIA-PLATAFORMAS.md`, que partía de
los mensajes OSC. **Estado: diseño escrito; sin código todavía.**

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

- Si Chrome aplica ya a WebRTC su
  [permiso de red local](https://developer.chrome.com/blog/local-network-access).
  En 2025 no lo hacía, pero había intención de añadirlo.
- Cómo se portan Firefox y Safari en la misma red. Hay
  [un fallo antiguo de Firefox](https://bugzilla.mozilla.org/show_bug.cgi?id=1698141)
  con las direcciones locales ocultas (mDNS).
- El retardo real, y cuántos aparatos aguanta la malla (se piensa en 2 a 6).
- Las Wi-Fi que aíslan a sus clientes: ahí no habrá conexión directa. Debe
  decirse en pantalla, no quedarse «conectando».

## En concierto

Aunque el estado sea idéntico, las máquinas **no suenan idénticas**: fases
libres, ruido y voltaje aleatorio son de cada una. Así que suena una, y esa
marca también el paso del secuenciador, las agujas y las luces que enseñan las
demás. Las otras pueden ir en «solo mandos», con el motor de audio parado.

**Sin internet**: el ordenador que suena sirve la página y hace de centro por
WebSocket, con un router propio. Deja de haber malla, pero si ese ordenador cae
tampoco hay sonido. Por `http` plano no hay AudioWorklet en las tablets, que
serían solo mandos.

## Fases

1. **Lo mínimo que se toca**: sala por nombre, estado completo al entrar, y
   osciladores y matrices en vivo. Publicado en la web para probarlo con un
   móvil y una tablet.
2. **Todos los módulos**, con los eventos (teclas, secuenciador).
3. **«Esta tablet es el panel N»** y «solo mandos»; entrar por QR.
4. **Concierto**: quien suena manda luces, agujas y paso; modo sin internet.

Hecho de la fase 1 = en dos navegadores de verdad los osciladores y los pines se
siguen, quien entra tarde ve lo mismo, y el banco de pruebas con mensajes
perdidos, repetidos y desordenados converge siempre.
