/**
 * Multicanal: las tarjetas virtuales del Synthi, en Linux con PipeWire.
 *
 * Chromium saca los canales que diga el servidor de sonido, y el de fábrica dice dos. Así que la
 * aplicación arranca el suyo: otro `pipewire-pulse` (el mismo programa que ya lleva el sistema, con
 * otra configuración) que dice ocho y pone las tarjetas del Synthi. Es un cliente más del PipeWire
 * del usuario: su sonido no se toca, y al cerrarlo desaparece todo.
 *
 * Chromium se conecta una sola vez, al arrancar. Por eso entrar en este modo pide volver a abrir la
 * aplicación, y por eso se apunta en un fichero: lo que guarda la página no se puede leer tan pronto.
 *
 * A dónde va cada toma lo lleva patchbay.cjs.
 *
 * @see /MULTICANAL-WEB.md
 */

const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { Patchbay } = require('./patchbay.cjs');

const OCHO = 'front-left,front-right,front-center,lfe,rear-left,rear-right,side-left,side-right';
const numeradas = (prefijo, n) => Array.from({ length: n }, (_, i) => `${prefijo}${i + 1}`);

// El nombre es el que ve el usuario y por el que la página las encuentra.
const SALIDAS = [
  { nombre: 'SynthiGME Out 1-8', tomas: numeradas('Out_', 8) },
  { nombre: 'SynthiGME Pan+Send', tomas: ['Pan_1-4_L', 'Pan_1-4_R', 'Pan_5-8_L', 'Pan_5-8_R', ...numeradas('Send_', 4)] }
];
// Chromium captura de dos en dos, a 16 bits y sin cuadrar unos pares con otros. Estas las deja
// PipeWire en una tubería. Van en tres, de ocho, de cuatro y de dos: si se llena, la tubería se corta por un
// múltiplo de 4096 bytes, y así nunca parte una muestra por la mitad ni baila los canales.
// El micrófono entra solo por los primeros amplificadores: lo enlaza patchbay.cjs o, si no se puede, el sistema.
const ENTRADAS = [
  { nombre: 'SynthiGME Input', tomas: numeradas('input_amp_', 8), tuberia: 'entradas' },
  { nombre: 'SynthiGME Return', tomas: numeradas('Return_', 4), tuberia: 'retornos', suelta: true },
  { nombre: 'SynthiGME Mic', tomas: numeradas('Mic_', 2), tuberia: 'micros', suelta: true }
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

function cargarEntrada({ nombre, tomas, tuberia, suelta }, carpeta, sueltas) {
  return `  { name = libpipewire-module-pipe-tunnel args = {
      tunnel.mode = capture
      pipe.filename = ${JSON.stringify(path.join(carpeta, tuberia))}
      audio.format = F32LE audio.rate = 48000 audio.channels = ${tomas.length}
      audio.position = [ ${tomas.map((_, i) => `AUX${i}`).join(' ')} ]
      stream.props = {
        node.name = ${nodo(nombre)} node.description = "${nombre}" node.group = synthigme${suelta || sueltas ? ' node.autoconnect = false' : ''}
        node.channel-names = "[ ${tomas.join(', ')} ]"
      }
  } }`;
}

/**
 * La configuración de nuestro servidor de sonido, que vive en `carpeta`.
 * @param {boolean} [sueltas] que el sistema no enlace ninguna entrada: ya se hará
 */
function configuracion(carpeta, sueltas = false) {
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
${ENTRADAS.map(e => cargarEntrada(e, carpeta, sueltas)).join('\n')}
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

/** Las tomas para patchbay.cjs, con el nombre de su puerto y su sitio de serie en la tarjeta por defecto. */
const TOMAS = [
  ...POR_ORDEN.map((puerto, orden) => ({ toma: puerto.split(':monitor_')[1], puerto, sale: true, orden })),
  ...ENTRADAS.flatMap(({ nombre, tomas, suelta }) => tomas.map((toma, i) => ({ toma, puerto: `${nodo(nombre)}:input_${toma}`, sale: false, orden: suelta ? -1 : i })))
];

/**
 * Las mismas, cuando quien suena es el motor en C++ (motor.cjs): son de su programa, todas de un solo nodo, y las salidas llevan
 * espacios (nativo/tomas.h).
 */
const TOMAS_DEL_MOTOR = TOMAS.map(t => ({ ...t, puerto: `SynthiGME:${t.sale ? t.toma.replace(/_/g, ' ') : t.toma}` }));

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
   * @param {Function} [opciones.alCaer] - Si el servidor se para antes de tiempo
   * @param {Function} [opciones.alCambiarCables] - Con el estado de los cables (patchbay.cjs)
   * @param {Function} [opciones.alFaltar] - Con el motor en C++: por qué no se pueden unir sus tomas
   * @param {Function} [opciones.alTarjeta] - Con el motor en C++: se ha ido la tarjeta por la que sonaban, o ha vuelto (patchbay.cjs)
   * @param {Function} [opciones.esNuestro] - ¿Es de la aplicación este proceso?
   */
  constructor({ fichero, alCaer = () => {}, alCambiarCables = () => {}, alFaltar = () => {}, alTarjeta = () => {}, esNuestro }) {
    Object.assign(this, { fichero, alCaer, alCambiarCables, alFaltar, alTarjeta, esNuestro });
    this.servidor = null;
    /** @type {Patchbay|null} */
    this.cables = null;
    this.programa = this._buscarPrograma();
  }

  /** El `pipewire-pulse` del sistema, si el sonido lo lleva PipeWire. */
  _buscarPrograma() {
    if (process.platform !== 'linux') return null;
    this.sitio = process.env.PIPEWIRE_RUNTIME_DIR || process.env.XDG_RUNTIME_DIR;
    if (!this.sitio || !fs.existsSync(path.join(this.sitio, 'pipewire-0'))) return null;
    return this._programa('pipewire-pulse');
  }

  _programa(nombre) {
    return [...(process.env.PATH || '').split(':'), '/usr/bin'].map(dir => path.join(dir, nombre)).find(ruta => fs.existsSync(ruta)) ?? null;
  }

  _leer() {
    try {
      return JSON.parse(fs.readFileSync(this.fichero, 'utf8'));
    } catch {
      return {}; // no hay fichero: nunca se ha pedido
    }
  }

  /** `posible`: aquí se puede. `activo`: en marcha. */
  estado() {
    return { posible: !!this.programa, activo: !!this.servidor };
  }

  /** Sin perder lo demás: a dónde va cada toma se recuerda aunque se deje el modo. */
  _apuntar(cambios) {
    fs.writeFileSync(this.fichero, JSON.stringify({ ...this._leer(), ...cambios }));
  }

  pedir(activo) {
    this._apuntar({ activo });
  }

  /** Arrancó y no sirvió: la próxima vez, en estéreo, hasta que se vuelva a pedir. */
  fallo(motivo) {
    console.error('[Multicanal]', motivo);
    this.pedir(false);
  }

  /**
   * Si se pidió, arranca el servidor y le dice a Chromium que use ese. Hay que llamarlo antes de
   * que Electron esté listo, y por eso espera parado: suele ser menos de una décima.
   */
  arrancar() {
    if (!this._leer().activo || !this.programa) return false;
    try {
      const carpeta = fs.mkdtempSync(path.join(this.sitio, 'synthigme-'));
      const enchufe = path.join(carpeta, 'pulse');
      const conCables = !!this._programa('pw-dump');
      fs.writeFileSync(path.join(carpeta, 'pulse.conf'), configuracion(carpeta, conCables));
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
        this._soltarCables();
        this.alCaer();
      });
      this.servidor = servidor;
      this.carpeta = carpeta;
      process.env.PULSE_SERVER = `unix:${enchufe}`;
      if (conCables) this.cables = this._llevarCables({ tomas: TOMAS });
      else this.enlazarConLaTarjeta().catch(err => console.error('[Multicanal] Sin enlazar con la tarjeta:', err.message));
      return true;
    } catch (err) {
      this.fallo(err.message);
      return false;
    }
  }

  /**
   * Sin `pw-dump` no hay cables que llevar. Enlaza las primeras salidas con las tomas que tenga la tarjeta por defecto, para que se oiga sin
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

  /**
   * Las tomas del motor en C++, que nacen y se van con la aplicación abierta. Aquí no hay servidor: solo se lleva a dónde van, con
   * lo mismo que se recuerda de las otras, y en estéreo no queda nada en marcha.
   */
  tomasDelMotor(puestas) {
    if (!puestas) {
      if (!this.cables) return;
      this._soltarCables();
      this.alCambiarCables({ vivo: false });
    } else if (!this._programa('pw-dump')) {
      this.alFaltar('falta el programa pw-dump, de PipeWire');
    } else if (!this.cables) {
      this.cables = this._llevarCables({ tomas: TOMAS_DEL_MOTOR, vanYVienen: true, alFaltar: this.alFaltar, alTarjeta: this.alTarjeta });
    }
  }

  _llevarCables(opciones) {
    // Con SYNTHIGME_CABLES=<fichero>, ahí queda cada cable que se pone o se quita, con su hora
    const fichero = process.env.SYNTHIGME_CABLES;
    const cables = new Patchbay({
      registro: fichero ? (linea) => fs.appendFileSync(fichero, `${new Date().toISOString().slice(11, 23)}  ${linea}\n`) : null,
      elegidos: this._leer().cables, esNuestro: this.esNuestro, alCambiar: this.alCambiarCables,
      guardar: (elegidos) => this._apuntar({ cables: elegidos }), ...opciones
    });
    cables.arrancar();
    return cables;
  }

  _soltarCables() {
    this.cables?.parar();
    this.cables = null;
  }

  parar() {
    const { servidor } = this;
    // Antes que el servidor: lo que se suelte al cerrarlo no es que alguien lo haya quitado
    this._soltarCables();
    this.servidor = null;
    servidor?.stdin.end();
  }
}

module.exports = { Multicanal, configuracion, TOMAS, TOMAS_DEL_MOTOR };
