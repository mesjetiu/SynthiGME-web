# Los sonidos de ejemplo, medidos

El catálogo está en `src/assets/js/sonidos/catalogo.js`; aquí, con qué se comprueba que cada uno suena y no recorta.

    node design/sonidos/medir.mjs                  # todos, 8 segundos de cada uno
    node design/sonidos/medir.mjs campana --segundos 12

De cada uno dice el pico y el nivel medio de los dos altavoces, cómo va cada cuarto de segundo, los tonos más fuertes en dos momentos y la tensión de pico de cada módulo (lo que
llega a 10,5 V está topando). Usa el motor de prueba (`tests/mocks/motorDeAudio.js`): sin navegador y sin tarjeta.

Y en el navegador, por el camino de cualquiera (la lista y un clic), que además comprueba que deshacer devuelve lo que había, con lo grabado:

    node design/sonidos/ver.mjs [id…] [--fotos carpeta] [--movil | --tumbado]
    node design/sonidos/ver.mjs --web ../../docs   # la web compilada, antes de subirla

Al añadir uno: pico por debajo de 0,9, y un volumen parecido al de los demás (entre −15 y −25 dB de media). `tests/sonidos/catalogo.test.js` vigila lo primero en todos.
Los pines blancos llevan su ±10 %, así que el nivel cambia un poco según el pin.
