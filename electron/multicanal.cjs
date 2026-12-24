/**
 * Multicanal sin programa nativo: las tarjetas virtuales del Synthi, en Linux con PipeWire.
 *
 * Chromium saca los canales que diga el servidor de sonido, y el de fábrica dice dos. Así que la
 * aplicación arranca el suyo: otro `pipewire-pulse` (el mismo programa que ya lleva el sistema, con
 * otra configuración) que dice ocho y pone las tarjetas del Synthi. Es un cliente más del PipeWire
 * del usuario: su sonido no se toca, y al cerrarlo desaparece todo.
 *
 * Chromium se conecta una sola vez, al arrancar. Por eso entrar en este modo pide volver a abrir la
 * aplicación, y por eso se apunta en un fichero: lo que guarda la página no se puede leer tan pronto.
 *
 * @see /MULTICANAL-WEB.md
 */

const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const OCHO = 'front-left,front-right,front-center,lfe,rear-left,rear-right,side-left,side-right';
const numeradas = (prefijo, n) => Array.from({ length: n }, (_, i) => `${prefijo}${i + 1}`);

// El nombre es el que ve el usuario y por el que la página las encuentra; las tomas, las del
// programa nativo más los envíos y los retornos, que allí no tenían.
const SALIDAS = [
  { nombre: 'SynthiGME Out 1-8', tomas: numeradas('Out_', 8) },
  { nombre: 'SynthiGME Pan+Send', tomas: ['Pan_1-4_L', 'Pan_1-4_R', 'Pan_5-8_L', 'Pan_5-8_R', ...numeradas('Send_', 4)] }
];
// Chromium captura de dos en dos, a 16 bits y sin cuadrar unos pares con otros. Estas las deja
// PipeWire en una tubería. Van en dos, de ocho y de cuatro: si se llena, la tubería se corta por un
// múltiplo de 4096 bytes, y así nunca parte una muestra por la mitad ni baila los canales.
// Como en el programa nativo, el micrófono entra solo por los primeros amplificadores.
const ENTRADAS = [
  { nombre: 'SynthiGME Input', tomas: numeradas('input_amp_', 8), tuberia: 'entradas' },
  { nombre: 'SynthiGME Return', tomas: numeradas('Return_', 4), tuberia: 'retornos', suelta: true }
];

const nodo = (nombre) => nombre.replace(/[ +]/g, '-');

function cargarSalida({ nombre, tomas }) {
  // node.group: todas con el mismo reloj. priority.session: que no pasen a ser las del sistema.
  const propiedades = `node.description="${nombre}" node.group=synthigme priority.session=1 `
    + `node.channel-names="[ ${tomas.join(', ')} ]"`;
  const args = [
    'module-null-sink',
    `sink_name=${nodo(nombre)}`,
    `channels=${tomas.length}`,
    `channel_map=${OCHO}`,
    `sink_properties='${propiedades}'`
  ].join(' ');
  return `  { cmd = "load-module" args = ${JSON.stringify(args)} }`;
}

function cargarEntrada({ nombre, tomas, tuberia, suelta }, carpeta) {
  return `  { name = libpipewire-module-pipe-tunnel args = {
      tunnel.mode = capture
      pipe.filename = ${JSON.stringify(path.join(carpeta, tuberia))}
      audio.format = F32LE audio.rate = 48000 audio.channels = ${tomas.length}
      audio.position = [ ${tomas.map((_, i) => `AUX${i}`).join(' ')} ]
      stream.props = {
        node.name = ${nodo(nombre)} node.description = "${nombre}" node.group = synthigme${suelta ? ' node.autoconnect = false' : ''}
        node.channel-names = "[ ${tomas.join(', ')} ]"
      }
  } }`;
}

/** La configuración de nuestro servidor de sonido, que vive en `carpeta`. */
function configuracion(carpeta) {
  return `context.properties = { }
context.spa-libs = {
  audio.convert.* = audioconvert/libspa-audioconvert
  support.* = support/libspa-support
}
context.modules = [
  { name = libpipewire-module-rt args = { nice.level = -11 } flags = [ ifexists nofail ] }
  { name = libpipewire-module-protocol-native }
  { name = libpipewire-module-client-node }
  { name = libpipewire-module-adapter }
  { name = libpipewire-module-metadata }
  { name = libpipewire-module-protocol-pulse args = { } }
${ENTRADAS.map(e => cargarEntrada(e, carpeta)).join('\n')}
]
pulse.cmd = [
${SALIDAS.map(cargarSalida).join('\n')}
]
stream.properties = { }
pulse.properties = {
  server.address = [ ${JSON.stringify(`unix:${path.join(carpeta, 'pulse')}`)} ]
  pulse.default.position = [ FL FR FC LFE RL RR SL SR ]
}
pulse.rules = [ ]
`;
}

/** Las salidas, en el orden en que van a la tarjeta del sistema: mezclas, canales y envíos. */
const [CANALES, MEZCLAS] = SALIDAS.map(({ nombre, tomas }) => tomas.map(toma => `${nodo(nombre)}:monitor_${toma}`));
const POR_ORDEN = [...MEZCLAS.slice(0, 4), ...CANALES, ...MEZCLAS.slice(4)];

// Nuestro servidor vive lo que viva la aplicación, aunque a ella la maten: cuando se cierra la
// tubería, se para y se limpia.
const VIGILANTE = `
exec 3<&0
"$1" -c "$2/pulse.conf" & servidor=$!
{ cat <&3 >/dev/null; kill $servidor; } &
wait $servidor
rm -rf "$2"
`;

const ESPERA_MS = 3000;
const dormir = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

class Multicanal {
  /**
   * @param {Object} opciones
   * @param {string} opciones.fichero - Donde se apunta si se quiere este modo
   * @param {string} opciones.version - La de la aplicación
   * @param {Function} [opciones.alCaer] - Si el servidor se para antes de tiempo
   */
  constructor({ fichero, version, alCaer = () => {} }) {
    this.fichero = fichero;
    this.version = version;
    this.alCaer = alCaer;
    this.servidor = null;
    this.programa = this._buscarPrograma();
  }

  /** El `pipewire-pulse` del sistema, si el sonido lo lleva PipeWire. */
  _buscarPrograma() {
    if (process.platform !== 'linux') return null;
    this.sitio = process.env.PIPEWIRE_RUNTIME_DIR || process.env.XDG_RUNTIME_DIR;
    if (!this.sitio || !fs.existsSync(path.join(this.sitio, 'pipewire-0'))) return null;
    return [...(process.env.PATH || '').split(':'), '/usr/bin']
      .map(dir => path.join(dir, 'pipewire-pulse'))
      .find(ruta => fs.existsSync(ruta)) ?? null;
  }

  _leer() {
    try {
      return JSON.parse(fs.readFileSync(this.fichero, 'utf8'));
    } catch {
      return {}; // no hay fichero: nunca se ha pedido
    }
  }

  _apuntar(datos) {
    fs.writeFileSync(this.fichero, JSON.stringify(datos));
  }

  /** `posible`: aquí se puede y no ha fallado con esta versión. `activo`: en marcha. */
  estado() {
    return { posible: !!this.programa && this._leer().fallo !== this.version, activo: !!this.servidor };
  }

  pedir(activo) {
    this._apuntar({ activo });
  }

  /** Arrancó y no sirvió: que no se vuelva a intentar hasta la próxima versión. */
  fallo(motivo) {
    console.error('[Multicanal]', motivo);
    this._apuntar({ activo: false, fallo: this.version });
  }

  /**
   * Si se pidió, arranca el servidor y le dice a Chromium que use ese. Hay que llamarlo antes de
   * que Electron esté listo, y por eso espera parado: suele ser menos de una décima.
   */
  arrancar() {
    if (!this._leer().activo || !this.estado().posible) return false;
    try {
      const carpeta = fs.mkdtempSync(path.join(this.sitio, 'synthigme-'));
      const enchufe = path.join(carpeta, 'pulse');
      fs.writeFileSync(path.join(carpeta, 'pulse.conf'), configuracion(carpeta));
      // El AppImage pone por delante sus bibliotecas, y ese programa es del sistema
      const { LD_LIBRARY_PATH, ...env } = process.env;
      const servidor = spawn('/bin/sh', ['-c', VIGILANTE, 'sh', this.programa, carpeta],
        { env, detached: true, stdio: ['pipe', 'ignore', 'inherit'] });
      servidor.on('error', (err) => console.error('[Multicanal]', err.message));
      for (let ms = 0; !fs.existsSync(enchufe); ms += 20) {
        if (ms >= ESPERA_MS) {
          servidor.stdin.end();
          throw new Error('pipewire-pulse no ha contestado');
        }
        dormir(20);
      }
      servidor.on('exit', () => {
        if (!this.servidor) return;
        this.servidor = null;
        this.alCaer();
      });
      this.servidor = servidor;
      this.carpeta = carpeta;
      process.env.PULSE_SERVER = `unix:${enchufe}`;
      return true;
    } catch (err) {
      this.fallo(err.message);
      return false;
    }
  }

  /**
   * Enlaza las primeras salidas con las tomas que tenga la tarjeta por defecto, para que se oiga sin
   * más: en estéreo, Pan 1-4. A partir de ahí manda quien lo use, desde qpwgraph.
   */
  async enlazarConLaTarjeta() {
    const orden = (programa, ...args) => new Promise((resolve, reject) => {
      const { LD_LIBRARY_PATH, ...env } = process.env;
      execFile(programa, args, { env }, (err, dicho) => err ? reject(err) : resolve(dicho));
    });
    const defecto = await orden('pw-metadata', '-n', 'default', '0', 'default.audio.sink');
    const tarjeta = defecto.match(/"name":\s*"([^"]+)"/)?.[1];
    if (!tarjeta || SALIDAS.some(s => nodo(s.nombre) === tarjeta)) return;
    // Las tomas tardan un momento en salir
    for (let vez = 0; !(await orden('pw-link', '-o')).includes(POR_ORDEN.at(-1)); vez++) {
      if (vez === 20) throw new Error('no salen las tomas');
      await new Promise(r => setTimeout(r, 100));
    }
    const tomas = (await orden('pw-link', '-i')).split('\n').filter(t => t.startsWith(`${tarjeta}:`));
    for (const [i, toma] of tomas.slice(0, POR_ORDEN.length).entries()) await orden('pw-link', POR_ORDEN[i], toma);
  }

  /** Las tuberías de las entradas, para entradas.cjs. */
  tuberias() {
    return ENTRADAS.map(({ tomas, tuberia }) => ({ ruta: path.join(this.carpeta, tuberia), canales: tomas.length }));
  }

  parar() {
    const { servidor } = this;
    this.servidor = null;
    servidor?.stdin.end();
  }
}

module.exports = { Multicanal, configuracion };
