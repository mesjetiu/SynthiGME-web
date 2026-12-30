/**
 * El puente con el programa que suena (nativo/): lo arranca, le pasa las órdenes por su entrada
 * estándar y se entera de cómo le va por lo que contesta. Solo en Linux, y solo si el programa está.
 *
 * No se enciende solo: lo pide la página (sonidoNativo.js). Cuando se queda sin programa sin haberlo
 * pedido, lo dice una vez, por `alCaer`, con el motivo: también si no ha llegado a arrancar.
 *
 * @see /nativo/LEEME.md
 */

const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');

const NOMBRE = 'synthigme-sonido';
/** Lo que se espera a que diga `listo`: abrir la tarjeta es cosa de décimas. */
const PLAZO_MS = 5000;
/** Lo que se le deja para irse por las buenas. */
const GRACIA_MS = 1000;

/** Se espera parado: solo al salir de la aplicación, cuando ya no hay bucle que valga. */
const dormir = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** ¿Sigue en marcha? El que ha muerto y nadie ha recogido todavía sale como «Z». */
function enMarcha(pid) {
  try {
    return !/\) [ZX] /.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf8'));
  } catch {
    return false;
  }
}

class SonidoNativo {
  /**
   * @param {Object} [opciones]
   * @param {(motivo: string) => void} [opciones.alCaer] - Ya no hay programa, y nadie lo ha parado
   * @param {Object} [opciones.env] - El entorno de antes de que el multicanal cambie PULSE_SERVER
   */
  constructor({ alCaer = () => {}, env = process.env, recursos = process.resourcesPath, plataforma = process.platform,
    spawn = childProcess.spawn, plazo = PLAZO_MS, gracia = GRACIA_MS } = {}) {
    // El AppImage pone por delante sus bibliotecas, y el programa usa las del sistema
    const { LD_LIBRARY_PATH, ...limpio } = env;
    Object.assign(this, { alCaer, env: limpio, spawn, plazo, gracia, de: ['--bloque', '128'], despedida: 'fin\n' });
    this.opciones = (env.SYNTHIGME_SONIDO_OPCIONES ?? '').split(/\s+/).filter(Boolean);
    this.programa = plataforma === 'linux'
      ? [env.SYNTHIGME_SONIDO, recursos && path.join(recursos, 'nativo', NOMBRE)].find(f => f && fs.existsSync(f)) ?? null
      : null;
    /** El que está en marcha o arrancando: { proceso, listo, promesa, responder } */
    this.actual = null;
  }

  estado() {
    return { posible: !!this.programa };
  }

  /** Contesta si ha quedado en marcha. Si no, el motivo ha ido por `alCaer`, salvo que se haya parado a petición. */
  encender() {
    if (this.actual) return this.actual.promesa;
    const este = { listo: false };
    este.promesa = new Promise(resolve => { este.responder = resolve; });
    this.actual = este;
    if (!this.programa) {
      this._caer(este, 'no está el programa');
      return este.promesa;
    }
    try {
      este.proceso = this.spawn(this.programa, [...this.de, ...this.opciones],
        { env: this.env, stdio: ['pipe', 'pipe', 'inherit'] });
    } catch (err) {
      this._caer(este, err.message);
      return este.promesa;
    }
    const { proceso } = este;
    este.plazo = setTimeout(() => this._caer(este, 'no ha contestado a tiempo'), this.plazo);

    // Si no se puede ni ejecutar, no hay más sucesos que este
    proceso.on('error', (err) => {
      este.ido = proceso.pid === undefined;
      this._caer(este, err.message);
    });
    proceso.on('exit', () => {
      este.ido = true;
      clearTimeout(este.verdugo);
    });
    // `close` y no `exit`: entonces ya se ha leído todo lo que dijo, y ahí va el motivo
    proceso.on('close', (codigo, senal) =>
      this._caer(este, este.cortada ?? `se ha cerrado solo (${senal ?? `código ${codigo}`})`));
    // Se le escribe y no hay nadie (EPIPE). Se le remata, y al cerrarse se dice, por si dejó dicho algo mejor
    proceso.stdin.on('error', (err) => {
      if (this.actual !== este) return;
      este.cortada = `no recibe las órdenes (${err.code ?? err.message})`;
      if (!este.ido) proceso.kill('SIGKILL');
    });
    let resto = '';
    proceso.stdout.setEncoding('utf8');
    proceso.stdout.on('data', (trozo) => {
      const lineas = (resto + trozo).split('\n');
      resto = lineas.pop();
      for (const linea of lineas) if (linea.trim()) this._oir(este, linea);
      this._alAcabarTrozo();
    });
    return este.promesa;
  }

  _oir(este, linea) {
    let dicho;
    try {
      dicho = JSON.parse(linea);
    } catch {
      console.error('[Sonido] No se entiende:', linea);
      return;
    }
    if (dicho.aviso) console.error('[Sonido]', dicho.aviso);
    if (dicho.error) this._caer(este, dicho.error);
    if (dicho.listo && this.actual === este && !este.listo) {
      clearTimeout(este.plazo);
      este.listo = true;
      this._alEmpezar(este, dicho.listo);
      este.responder(true);
    } else if (this.actual === este) this._otraCosa(dicho);
  }

  // Lo que cambia con el grafo dentro (motor.cjs)
  _alEmpezar() { this.ordenar('motor synthi'); }
  _otraCosa() {}
  _alAcabarTrozo() {}

  /** Una orden de las de nativo/LEEME.md. Sin programa en marcha no va a ninguna parte. */
  ordenar(linea) {
    if (!this.actual?.listo) return;
    if (!/^[\w. -]+$/.test(linea)) {
      console.error('[Sonido] Orden rara:', linea);
      return;
    }
    this.actual.proceso.stdin.write(`${linea}\n`);
  }

  _caer(este, motivo) {
    if (this.actual !== este) return;
    console.error('[Sonido]', motivo);
    this._soltar(este);
    this.alCaer(motivo);
  }

  /** Se le dice que acabe, y al que no se va se le mata. */
  _soltar(este) {
    this.actual = null;
    clearTimeout(este.plazo);
    este.responder(false);
    if (!este.proceso || este.ido) return;
    este.verdugo = setTimeout(() => este.proceso.kill('SIGKILL'), this.gracia);
    if (este.proceso.stdin.writable) este.proceso.stdin.end(this.despedida);
  }

  parar() {
    if (this.actual) this._soltar(this.actual);
  }

  /** Al salir de la aplicación, que ya no da tiempo a nada: no se sigue hasta que se ha ido. */
  pararYa() {
    const { proceso } = this.actual ?? {};
    this.parar();
    if (!proceso?.pid) return;
    for (let ms = 0; enMarcha(proceso.pid); ms += 10) {
      if (ms >= this.gracia) {
        proceso.kill('SIGKILL');
        return;
      }
      dormir(10);
    }
  }

  /**
   * Con la página se va quien soltaría las teclas: al recargarse o caerse, se para. Con `did-navigate`, que llega
   * cuando ya es otra: una recarga que se cancela no lo toca.
   */
  seguirA(webContents) {
    webContents.on('did-navigate', () => this.parar());
    webContents.on('render-process-gone', () => this.parar());
  }
}

module.exports = { SonidoNativo };
