# Probar con tarjetas de sonido de verdad

En un Windows con una tarjeta de 4 entradas y 4 salidas y un cable virtual de 16 canales (VB-Cable), manejado a distancia.

- **`picos.ps1 [segundos]`**: lo más fuerte que ha pasado por cada canal de cada tarjeta, salidas y entradas. Funciona por ssh, sin ventanas. En Windows la tarjeta de 4 sale como tres salidas
  (1-2, 3-4 y 1-4) y tres entradas: los cuatro canales a la vez solo los da la 1-4.
- **El cable de 16 canales** sirve para ver 16 salidas sin que suene nada: lo que entra por «CABLE In 16ch» sale por «CABLE Output».
- **Antes de nada, mirar si alguien lo está usando**: si `picos.ps1` da señal en la salida, alguien está tocando, aunque los altavoces estén apagados (con cascos). Entonces, ni ventanas, ni carga, ni reiniciar.
  Lo que se lanza en el escritorio con una tarea programada abre una ventana un instante y le quita el teclado a lo que haya delante.
