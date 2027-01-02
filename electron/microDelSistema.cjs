/**
 * Qué micrófono tiene puesto el sistema (Linux, con PipeWire), para el motor en C++: ni Chromium ni JACK lo dicen, y el programa
 * de sonido solo los conoce por su nombre. Lo cuenta `pw-dump`, igual que la tarjeta por defecto, y lo lee el mismo que lleva los
 * cables (patchbay.cjs). Desde que se pregunta se sigue mirando: si se cambia, o se desenchufa y el sistema pone otro, se avisa.
 */

const { Patchbay } = require('./patchbay.cjs');

/** Lo que se espera a saberlo antes de seguir sin ello: si llega más tarde, va como un cambio. */
const PLAZO_MS = 1000;
/** Al desenchufar uno se va primero él, y luego dice el sistema cuál queda puesto. */
const CALMA_MS = 300;

/** El nombre que le da JACK, sin espacios de más. */
const nombreDe = (props = {}) => (props['node.description'] || props['node.nick'] || props['node.name'] || '').replace(/\s+/g, ' ').trim();

/** Los números de PipeWire se vuelven a usar; los de serie, no. */
const serie = (num, { props }) => Number(props['object.serial'] ?? num);

class MicroDelSistema {
  /**
   * @param {Object} opciones
   * @param {(el: {nombre: string, orden: number}|null) => void} opciones.alCambiar - el que hay ahora, como lo da `cual`
   * @param {Function} [opciones.lanzar] - el `spawn` con el que se abre `pw-dump`
   */
  constructor({ alCambiar, lanzar }) {
    Object.assign(this, { alCambiar, lanzar, bay: null, clave: '', visto: false });
  }

  /**
   * El de ahora: su nombre, y cuál de los que se llaman igual, desde 1 y por orden de llegada (0, no hay otro). Null si no se sabe.
   * @returns {Promise<{nombre: string, orden: number}|null>}
   */
  async cual() {
    if (!this.bay) this._arrancar();
    if (!this.visto) await this.primera;
    return this.bay?.vivo ? this._decir() : null;
  }

  parar() {
    clearTimeout(this._calma);
    this.bay?.parar();
    this.bay = null;
    this.visto = false;
    this.clave = '';
  }

  _arrancar() {
    let ya;
    this.primera = new Promise(r => { ya = r; setTimeout(r, PLAZO_MS).unref(); });
    const bay = this.bay = new Patchbay({
      tomas: [], guardar: () => {}, ...(this.lanzar && { lanzar: this.lanzar }),
      alCambiar: ({ vivo }) => {
        if (this.bay !== bay) return;
        if (vivo) { this.visto = true; this._avisar(); }
        else if (!this.visto) this.parar();   // sin pw-dump no se insiste: se probará cuando se vuelva a pedir
        ya();
      }
    });
    bay.arrancar();
  }

  _avisar() {
    clearTimeout(this._calma);
    this._calma = setTimeout(() => {
      if (!this.bay?.vivo) return;
      const antes = this.clave, el = this._decir();
      if (this.clave !== antes) this.alCambiar(el);
    }, CALMA_MS);
  }

  /**
   * Dos veces el mismo es con los mismos puertos: uno que se ha desenchufado y ha vuelto hay que unirlo otra vez. Del que no se ven
   * los puertos (un null-audio-sink los da por monitores) queda lo que dice el sistema: pasar a otro así también es un cambio.
   */
  _decir() {
    const { cosas, foto } = this.bay, el = foto.defecto.entradas;
    const puertos = el ? el.sitios.map(s => foto.puertos.get(s.id)) : [];
    this.clave = puertos.map(num => serie(num, cosas.get(num))).join(' ');
    if (!el) {
      this.clave = JSON.stringify([...cosas.values()].flatMap(c => c.metadata ?? []).find(m => m.key === 'default.audio.source')?.value ?? '');
      return null;
    }
    const suyo = cosas.get(puertos[0]).props['node.id'], nombre = nombreDe(cosas.get(suyo).props), llego = new Map();
    for (const [num, cosa] of cosas) {
      const { tipo, sale, props } = cosa, de = props?.['node.id'];
      if (tipo !== 'Port' || !sale || !/audio/.test(props['format.dsp'] ?? '') || String(props['port.monitor']) === 'true' || nombreDe(cosas.get(de)?.props) !== nombre) continue;
      llego.set(de, Math.min(llego.get(de) ?? Infinity, serie(num, cosa)));
    }
    const iguales = [...llego].sort(([, a], [, b]) => a - b).map(([de]) => de);
    return { nombre, orden: iguales.length > 1 ? iguales.indexOf(suyo) + 1 : 0 };
  }
}

module.exports = { MicroDelSistema };
