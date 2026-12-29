/**
 * Los avisos de antes de que cargue la página, cuando aún no hay textos traducidos: se apuntan los de la última vez,
 * en el idioma que hubiera puesto. Si no se sabe cuál, en español.
 */
const fs = require('fs');

const EN_ESPANOL = {
  'startup.portInUse': 'Synthi GME no puede abrirse: ya hay otro abierto, u otro programa usa el puerto {port}. Ciérralo y vuelve a intentarlo.',
  'startup.failed': 'Synthi GME no puede abrirse: {reason}'
};

class AvisosDeArranque {
  constructor(fichero) { this.fichero = fichero; }

  _leer() {
    try {
      return JSON.parse(fs.readFileSync(this.fichero, 'utf8')) ?? {};
    } catch {
      return {}; // no se sabe el idioma: en español
    }
  }

  /** @param {Record<string, string>} textos - todos los de la web, en el idioma puesto */
  guardar(textos) {
    const suyos = Object.fromEntries(Object.keys(EN_ESPANOL).map(c => [c, textos?.[c]]));
    const nuevo = JSON.stringify(suyos);
    if (nuevo === JSON.stringify(this._leer())) return;
    try {
      fs.writeFileSync(this.fichero, nuevo);
    } catch (err) {
      console.error('No se han podido apuntar los avisos de arranque en su idioma:', err);
    }
  }

  texto(clave, datos) {
    const guardado = this._leer()[clave];
    const texto = typeof guardado === 'string' && guardado ? guardado : EN_ESPANOL[clave];
    return texto.replace(/\{(\w+)\}/g, (entero, d) => datos[d] ?? entero);
  }
}

module.exports = { AvisosDeArranque, EN_ESPANOL };
