# Caza de fallos, diciembre de 2026: el estado y lo que mueve los mandos

Área: patches (guardar, cargar, deshacer, reiniciar), matrices y sus rutas, MIDI,
OSC y la sala. Cada fallo lleva un test que fallaba antes del arreglo.

## Arreglado

### El color del pin no cambiaba cuánto pasa por él
- **Qué pasaba.** Todos los pines sonaban como el blanco (×1), fueran del color que
  fueran: ni el rojo amplificaba ×37 ni el morado atenuaba a ×0,1. En el
  osciloscopio, cuya entrada divide por la carga de los pines, el trazo de un pin
  rojo salía 37 veces más pequeño de lo debido.
- **Causa.** Al sacar el ruteo de `app.js` (R7, marzo de 2026), los delegadores
  `_getPanel5PinGain` y `_getPanel6PinGain` dejaron de pasar el destino y el color.
- **Arreglo.** Pasarlos. Y el color por defecto de la matriz de control, que en un
  sitio seguía siendo el verde (×1,47), pasa a gris como en el menú y en
  `ARCHITECTURE.md`: solo lo usan los patches antiguos sin color apuntado, que con
  el verde se habrían desafinado al volver a contar el color.
- **Ojo:** los patches con pines de color suenan ahora distinto (como dice el menú).
- Test: `tests/pinesDeColor.test.js`.

### Pines: conexiones que se quedaban colgando, repetidas o mudas
Todo en `panelRouting.js`; test: `tests/conexionesDePines.test.js`.
- **Quitar un pin no lo soltaba de su fuente**: quedaba un filtro colgado por cada
  pin quitado, y cargar un patch o deshacer quita y repone todos.
- **Un pin repetido** (en un patch) dejaba la primera conexión sonando sin pin que la
  quitara.
- **Cambiar de color un pin de PWM** perdía la escala del ancho de pulso y lo dejaba
  modulando el doble.
- **Un pin puesto antes de que se descarguen los worklets** se quedaba dibujado y
  mudo. Ahora espera por ellos.
- **Con el DSP apagado** (el Synthi como mando OSC de otros equipos) poner un pin o
  cambiarle el color no se mandaba; quitarlo, sí.
- **Un oscilador creado con la simetría del seno a 0 nacía con 0,5** (`0 || 0.5`):
  al recuperar una sesión sonaba distinto de lo que marcaba el mando.
  Test: `tests/panelRouting.test.js`.

## Visto y no tocado

## Para el changelog

- El color de los pines vuelve a contar: cada uno deja pasar lo que dice el menú
  (el rojo ×37, el morado ×0,1…). El osciloscopio recupera su tamaño de trazo.
- Los pines puestos mientras la página aún está cargando el audio ya no se quedan mudos.
- Con el DSP apagado, los pines y sus colores también se mandan por OSC.
