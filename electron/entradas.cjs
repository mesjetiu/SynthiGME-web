/**
 * Proceso auxiliar: lee las tuberías donde nuestro servidor de sonido deja las entradas del Synthi
 * (multicanal.cjs) y se las manda a la página por un puerto que acaba en el hilo de audio. Va
 * aparte para que nada de lo que haga la aplicación lo entretenga.
 */

const fs = require('fs');
const net = require('net');

/** Tira lo que hubiera en la tubería: es viejo, y solo añadiría retraso. */
function vaciar(fd) {
  const basura = Buffer.alloc(65536);
  try {
    while (fs.readSync(fd, basura) > 0);
  } catch (err) {
    if (err.code !== 'EAGAIN') throw err;
  }
}

function leer(ruta, canales, puerto) {
  // También para escribir, aunque no se escriba: si no, al pararse el servidor llega el fin
  const fd = fs.openSync(ruta, fs.constants.O_RDWR | fs.constants.O_NONBLOCK);
  vaciar(fd);
  const cuadro = 4 * canales;
  let resto = Buffer.alloc(0);
  new net.Socket({ fd, readable: true, writable: false }).on('data', (trozo) => {
    const junto = resto.length ? Buffer.concat([resto, trozo]) : trozo;
    const entero = junto.length - junto.length % cuadro;
    resto = Buffer.from(junto.subarray(entero));
    if (entero) puerto.postMessage(new Float32Array(Uint8Array.from(junto.subarray(0, entero)).buffer));
  });
}

process.parentPort.on('message', ({ data, ports }) => {
  data.forEach(({ ruta, canales }, i) => leer(ruta, canales, ports[i]));
});
