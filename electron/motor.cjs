/**
 * El motor de sonido en C++ (motor/), tocado desde la ventana: el programa que suena con `--grafo`, y la web con el
 * contexto de motor/contexto.js en el sitio del suyo. Escondido: solo con SYNTHIGME_MOTOR=1 en el entorno. Sin ella, nada
 * de esto se crea y la aplicación es la de siempre.
 *
 * @see /nativo/LEEME.md, «Con el grafo dentro»
 */

const fs = require('fs');
const path = require('path');
const { SonidoNativo } = require('./sonidoNativo.cjs');

const DE_LA_PAGINA = ['contexto.js', 'ventana.js'];
/** Donde la página lo pide, y antes que nada suyo. */
const RUTA = '/motor.js';
const ETIQUETA = `<head>\n  <script src=".${RUTA}"></script>`;

const pedido = (env = process.env) => env.SYNTHIGME_MOTOR === '1';

class Motor extends SonidoNativo {
  /**
   * @param {Object} opciones - las de SonidoNativo, y:
   * @param {(dichos: Object[]) => void} opciones.alDecir - lo que ha contestado el programa, junto: horas, avisos, los que faltan
   * @param {(puestas: boolean) => void} [opciones.alTomas] - el programa ha puesto las dieciséis salidas, o ya no están: también si se ha parado
   * @param {(graba: any, dicho: Object) => void} [opciones.alGrabar] - cómo va la grabación (grabarMotor.cjs): no es cosa de la página
   * @param {() => void} [opciones.alSoltar] - ya no hay programa, antes de decir por qué
   */
  constructor({ alDecir = () => {}, alTomas = () => {}, alGrabar = () => {}, alSoltar = () => {}, carpeta = path.join(__dirname, '../motor'), ...opciones } = {}) {
    super(opciones);
    Object.assign(this, { alDecir, alTomas, alGrabar, alSoltar, carpeta, de: ['--grafo', '--bloque', '256'], despedida: '! fin\n', motivo: null });
    this.juntos = [];
    this.dado = null;
  }

  /**
   * Un programa recién nacido para la página que se abre: lo que ha dicho de la tarjeta, o { error }. El de la página
   * anterior no vale, que sus piezas siguen dentro: se espera a que se vaya, y con él su tarjeta.
   */
  async paraLaPagina() {
    if (this.actual && this.actual === this.dado) this.parar();
    if (!this.actual) await this.ultimo;
    const bien = this.encender(), este = this.dado = this.actual;
    return await bien ? este.dicho : { error: this.motivo ?? 'se ha parado' };
  }

  encender() {
    if (!this.actual) this.motivo = null;
    const bien = super.encender(), { proceso } = this.actual ?? {};
    if (proceso?.pid) this.ultimo = new Promise(r => { proceso.once('close', r); });
    return bien;
  }

  /** Órdenes de motor/apunta/formato.js, tal cual, de una o más líneas acabadas en salto. */
  ordenes(texto) {
    if (this.actual?.listo) this.actual.proceso.stdin.write(texto);
  }

  _alEmpezar(este, listo) { este.dicho = listo; }
  _otraCosa(dicho) {
    if (dicho.graba !== undefined) { this.alGrabar(dicho.graba, dicho); return; }
    if (dicho.tomas !== undefined) this.alTomas(dicho.tomas);
    this.juntos.push(dicho);
  }
  _alAcabarTrozo() { if (this.juntos.length) this.alDecir(this.juntos.splice(0)); }
  _caer(este, motivo) {
    if (this.actual === este) this.motivo = motivo;
    super._caer(este, motivo);
  }

  _soltar(este) {
    super._soltar(este);
    this.alSoltar();
    this.alTomas(false);
  }

  /** Aquí se para solo si la página se cae: una nueva pide el suyo, y puede llegar antes de que se sepa que ha cambiado. */
  seguirA(webContents) {
    webContents.on('render-process-gone', () => this.parar());
  }

  /** Lo que el servidor local da distinto: el guion, y la página que lo pide. Con lo demás, nada. */
  sirve(url) {
    if (url.split(/[?#]/)[0] !== RUTA) return null;
    const partes = DE_LA_PAGINA.map(f => fs.readFileSync(path.join(this.carpeta, f), 'utf8').replace(/^export /gm, ''));
    return `(() => {\n${partes.join('\n')}\nVENTANA(CONTEXTO, window.motorAPI);\n})();\n`;
  }
  pagina(html) {
    return String(html).replace('<head>', ETIQUETA);
  }
}

module.exports = { Motor, pedido };
