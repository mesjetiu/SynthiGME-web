/**
 * Los bloques de sonido cortos (Ajustes → Audio): abrir Chromium con --audio-buffer-size=128. Las teclas responden
 * antes, y con sonidos pesados puede haber algún corte; por eso va apagado de fábrica. Solo en Linux.
 *
 * Chromium lee la opción al arrancar, antes de que haya página: se apunta en un fichero de la carpeta de datos, y un
 * cambio vale al volver a abrir.
 *
 * @see /design/tarjetas/LEEME.md
 */
const fs = require('fs');

const OPCION = 'audio-buffer-size';
const MUESTRAS = '128';

class BloquesCortos {
  /**
   * @param {Object} opciones
   * @param {string} opciones.fichero - Donde se apunta si se quieren
   * @param {string} [opciones.plataforma]
   */
  constructor({ fichero, plataforma = process.platform }) {
    this.fichero = fichero;
    this.posible = plataforma === 'linux';
  }

  /** Si están pedidos. Sin fichero, o con algo que no se entiende, no. */
  get activo() {
    try {
      return JSON.parse(fs.readFileSync(this.fichero, 'utf8'))?.activo === true;
    } catch (err) {
      if (err.code !== 'ENOENT') console.error('[Bloques cortos] No se entiende lo apuntado, y se abre sin ellos:', err.message);
      return false;
    }
  }

  estado() { return { posible: this.posible, activo: this.posible && this.activo }; }

  /** Lo apunta para la próxima vez. Contesta por qué no ha podido, o nada si ha ido bien. */
  poner(si) {
    try {
      if (!this.posible) throw new Error('solo en Linux');
      fs.writeFileSync(this.fichero, JSON.stringify({ activo: si === true }));
      return '';
    } catch (err) {
      console.error('[Bloques cortos] No se ha podido apuntar:', err);
      return err.message;
    }
  }

  /** Antes de que Electron esté listo. Lo que se haya dado por la línea de órdenes manda. */
  arrancar(lineaDeOrdenes) {
    if (!this.posible || lineaDeOrdenes.hasSwitch(OPCION) || !this.activo) return;
    lineaDeOrdenes.appendSwitch(OPCION, MUESTRAS);
  }
}

module.exports = { BloquesCortos };
