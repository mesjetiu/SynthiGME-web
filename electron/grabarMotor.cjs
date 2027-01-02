/**
 * Grabar con el motor en C++ (motor.cjs): el fichero lo escribe el programa mientras suena (nativo/grabar.h), y al parar sale el
 * diálogo de guardar de siempre y se lleva a donde se diga. La página solo dice cuántas pistas: dónde se escribe lo pone esto.
 *
 * Lo grabado no se borra nunca, salvo un fichero en el que no ha entrado nada: si algo va mal, o se cancela, se queda en la carpeta y se dice.
 *
 * @see /nativo/LEEME.md, «Grabar a fichero»
 */

const fs = require('fs');
const path = require('path');

const PISTAS = 16;
/** Lo que se espera al disco, ya pedido el diálogo, antes de decir que aún escribe */
const LENTO_MS = 3000;
const MOTIVOS = { 'No space left on device': 'no queda sitio en el disco', 'Permission denied': 'no hay permiso para escribir ahí', 'No such file or directory': 'la carpeta no existe', 'Read-only file system': 'ahí no se puede escribir', 'Input/output error': 'el disco falla' };
const enClaro = (x) => MOTIVOS[x] ?? x ?? 'no se sabe por qué';
const CODIGOS = { ENOSPC: 'No space left on device', EACCES: 'Permission denied', EPERM: 'Permission denied', ENOENT: 'No such file or directory', EROFS: 'Read-only file system', EIO: 'Input/output error' };
const delError = (e) => enClaro(CODIGOS[e.code] ?? e.message);

/** synthigme-AAAA-MM-DDTHH-MM-SS, en la hora del aparato: como lo llama la web (core/recordingEngine.js), con la hora de empezar */
const nombreDe = (d) => `synthigme-${new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;
/** Al llegar a 4 GB el programa sigue en «…-2.wav» */
const parteDe = (ruta, k) => (k === 1 ? ruta : ruta.replace(/(\.[^.]*)?$/, (ext) => `-${k}${ext}`));

class GrabarMotor {
  /**
   * @param {Object} opciones
   * @param {() => string} opciones.carpeta - dónde se escribe
   * @param {(orden: string) => void} opciones.mandar - al programa
   * @param {(dicho: { acabada: true, hay: boolean, cual: number }) => void} opciones.alAcabar - a la página (motor/ventana.js)
   * @param {(texto: string) => void} opciones.letrero
   * @param {(nombre: string) => Promise<string|null>} opciones.preguntar - el diálogo de guardar: la ruta, o null si se cancela
   */
  constructor({ carpeta, mandar, alAcabar, letrero, preguntar, ahora = () => new Date(), lento = LENTO_MS }) {
    Object.assign(this, { carpeta, mandar, alAcabar, letrero, preguntar, ahora, lento });
    this.actual = null;     // la que se está grabando o acabando de escribir
    this.porGuardar = [];   // las que nadie ha guardado todavía, en orden
  }

  /** `cual`, el número que le ha puesto la página: lo que se le diga de una no lo toma por otra */
  empezar(pistas, cual) {
    if (!Number.isInteger(pistas) || pistas < 1 || pistas > PISTAS) return this._noPuede('las pistas no están bien', cual);
    if (this.actual) return this._noPuede('la grabación anterior todavía se está escribiendo', cual);
    let carpeta, ruta;
    try { carpeta = this.carpeta(); } catch (e) { return this._noPuede(delError(e), cual); }
    const nombre = nombreDe(this.ahora());
    for (let k = 1; !ruta || fs.existsSync(ruta); k++) ruta = path.join(carpeta, `${nombre}${k > 1 ? ` (${k})` : ''}.wav`);
    const g = this.actual = { ruta, cual, hz: 48000, partes: 1, abierta: false, reclamada: false };
    g.fin = new Promise((r) => { g.acabar = r; });
    this.porGuardar.push(g);
    this.mandar(`! graba ${pistas} ${ruta}\n`);
  }

  _noPuede(motivo, cual) {
    this.letrero(`No se puede grabar: ${motivo}`);
    this.alAcabar({ acabada: true, hay: false, cual });
  }

  /** Lo que dice el programa (nativo/LEEME.md) */
  oir(graba, { porque, hz } = {}) {
    const g = this.actual;
    if (!g) return;
    if (graba === false) {
      this._quitar(g);
      this.actual = null;
      g.acabar(false);
      return this._noPuede(`${enClaro(porque)} (${path.dirname(g.ruta)})`, g.cual);
    }
    if (typeof graba === 'string') { g.abierta = true; g.hz = hz ?? g.hz; return; }
    if (graba.fin === undefined) {
      if (graba.faltan && !g.avisada) { g.avisada = true; this.letrero('El disco no da abasto, y a la grabación le faltan trozos: van en silencio'); }
      return;
    }
    g.partes = Math.max(1, graba.partes ?? 1);
    if (graba.mal) this.letrero(`La grabación se ha cortado: ${enClaro(graba.mal)}. Lo grabado hasta ahí está en ${g.ruta}`);
    else if (graba.faltan) this.letrero(`A la grabación le faltan ${(graba.faltan / g.hz).toFixed(1).replace('.', ',')} s, que van en silencio: el disco no daba abasto`);
    this._acabar(g, graba.muestras > 0);
  }

  /** El programa ya no está, por lo que sea. Lo escrito vale hasta su último cuarto de segundo. Da dónde está, si se grababa algo */
  cortar() {
    const g = this.actual;
    if (!g) return null;
    while (fs.existsSync(parteDe(g.ruta, g.partes + 1))) g.partes++;
    let hay = false;
    try { hay = fs.statSync(g.ruta).size > 44; } catch { /* no llegó a abrirse */ }
    this._acabar(g, hay);
    return hay ? g.ruta : null;
  }

  _acabar(g, hay) {
    this.actual = null;
    if (!hay) {
      this._quitar(g);
      if (g.abierta) try { if (fs.statSync(g.ruta).size <= 44) fs.unlinkSync(g.ruta); } catch (e) { console.error('[Motor] La grabación vacía:', e.message); }
    }
    g.acabar(hay);
    this.alAcabar({ acabada: true, hay, cual: g.cual });
  }

  _quitar(g) { this.porGuardar = this.porGuardar.filter(x => x !== g); }

  /** ¿Es esta descarga la de una grabación nuestra? La página no tiene el sonido: la suya es un WAV vacío, con el nombre de siempre */
  esSuya(tipo) { return /^audio\/(x-)?wav$/.test(tipo) && this.porGuardar.some(g => !g.reclamada); }

  /** Lo que se hace en vez de esa descarga. Da cómo ha acabado, como lo diría Electron */
  async guardar(nombre) {
    const g = this.porGuardar.find(x => !x.reclamada);
    g.reclamada = true;
    const reloj = setTimeout(() => this.letrero('El disco va despacio y la grabación aún se está escribiendo. En cuanto acabe se podrá guardar'), this.lento);
    const hay = await g.fin;
    clearTimeout(reloj);
    if (!hay) { this.letrero('No había nada grabado'); return 'cancelled'; }
    let destino = null;
    try {
      destino = await this.preguntar(nombre);
      if (destino) await this._llevar(g, destino);
    } catch (e) {
      console.error('[Motor] Al guardar la grabación:', e);
      this._quitar(g);
      this.letrero(`No se ha podido guardar ahí: ${delError(e)}. La grabación está en ${g.ruta}`);
      return 'interrupted';
    }
    this._quitar(g);
    if (destino) return 'completed';
    this.letrero(`La grabación no se ha borrado: está en ${g.ruta}`);
    return 'cancelled';
  }

  async _llevar(g, destino) {
    const conExtension = /\.wav$/i.test(destino) ? destino : `${destino}.wav`;
    for (let k = 1; k <= g.partes; k++) {
      const a = parteDe(conExtension, k);
      // Lo que ya hubiera ahí, solo si el diálogo ha preguntado por ello
      if (a !== destino && a !== parteDe(g.ruta, k) && fs.existsSync(a)) throw new Error(`ya hay un fichero que se llama ${path.basename(a)}`);
    }
    for (let k = g.partes; k >= 1; k--) await mover(parteDe(g.ruta, k), parteDe(conExtension, k));
  }

  /** Las que se han quedado sin guardar porque la página se ha ido: qué decir, o null. Se dice una vez */
  sinGuardar() {
    const rutas = this.porGuardar.map(g => g.ruta);
    this.porGuardar = [];
    return rutas.length ? `Lo que se estaba grabando no se ha perdido: está en ${rutas.join(' y en ')}` : null;
  }
}

/** A otro disco no se puede mover: se copia al lado, y hasta que está entero no se toca lo que hubiera ni se quita el de aquí */
async function mover(de, a) {
  if (de === a) return;
  try { await fs.promises.rename(de, a); } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    const medias = `${a}.a-medias`;
    try { await fs.promises.copyFile(de, medias, fs.constants.COPYFILE_EXCL); await fs.promises.rename(medias, a); } catch (mal) {
      if (mal.code !== 'EEXIST') await fs.promises.rm(medias, { force: true });
      throw mal;
    }
    await fs.promises.unlink(de);
  }
}

/** Lo que manda la página al programa, sin lo que escribe en el disco: eso solo lo pide este lado */
const sinRutas = (texto) => `${texto}\n`.split('\n').filter(l => !/^!\s*graba(?! no$)/.test(l)).join('\n').replace(/\n+$/, '\n');

module.exports = { GrabarMotor, sinRutas };
