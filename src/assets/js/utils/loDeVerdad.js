/**
 * Lo que marca un mando contra lo que de verdad hace su módulo con los cables puestos, según lo cuenta su worklet (utils/mirilla.js). Solo
 * cuentas, en voltios de una octava: sin DOM ni relojes, que la hora se la dan.
 *
 * @module utils/loDeVerdad
 */

/** Lo que no se ve ni se oye: la centésima de octava es media décima de punto en el dibujo y un 0,7 % en hercios. */
const IGUAL = 0.01;
/** Un mando llega al sonido suavizado: lo que tarde en llegar no es cosa de ningún cable. */
const LLEGA_MS = 400;
/** Al encender el rótulo no se sabe si el mando venía girando: se espera un poco antes de decir nada. */
const AL_EMPEZAR_MS = 120;
/** Un cable que pasa por cero sigue siendo un cable. Si lo de verdad lleva este rato donde el mando, es que ya no mueve nada. */
const OLVIDA_MS = 1000;
/** Lo que se mira para saber si se sigue con la vista, y de cuánto a cuánto va. */
const RATO_MS = 500;
/** Y para contarlo con palabras, que no ha de cambiar a cada paso. */
const LARGO_MS = 2000;
/** Más no caben en ese rato; si la página está tapada nadie los va quitando. */
const MUCHOS = 200;
/** Ida y vuelta de menos de esto (octavas), menos de un punto en el dibujo: no es temblar. */
const TEMBLOR = 0.04;
/** Ya en franja, se queda mientras vaya y vuelva en este otro rato: si no, lo que está en el límite iría cambiando de una cosa a otra. */
const SIGUE_MS = 900;
/** Más octavas que estas en ese rato, tampoco se siguen. */
const DEMASIADO = 3;

const extremos = (tramos, desde) => {
  let [min, max] = [Infinity, -Infinity];
  for (const x of tramos) {
    if (x.hasta < desde) continue;
    min = Math.min(min, x.min);
    max = Math.max(max, x.max);
  }
  return [min, max];
};

export class LoDeVerdad {
  /** @param {number} ahora ms, como todas las horas de aquí */
  constructor(ahora) {
    this.desde = ahora;
    /** Cada tramo, lo que ha valido y hasta cuándo; el último, hasta ahora. */
    this.mando = [];
    this.olvidar();
  }

  olvidar() {
    Object.assign(this, { tramos: [], giros: [], sentido: 0, extremo: null, franjaHasta: -Infinity, distinto: -Infinity, hay: false });
  }

  /** @param {{ min: number|null, max: number|null }|null} lo lo que ha contado el worklet; sin nada, no se sabe */
  anotar(lo, ahora) {
    if (lo?.min == null) {
      this.olvidar();
      return;
    }
    const { tramos } = this;
    if (tramos.length) tramos.at(-1).hasta = ahora;
    tramos.push({ min: lo.min, max: lo.max, hasta: Infinity });
    if (tramos.length > MUCHOS) tramos.shift();
    for (const v of this.sentido < 0 ? [lo.max, lo.min] : [lo.min, lo.max]) this._girar(v, ahora);
  }

  /** ¿Ha dado la vuelta? */
  _girar(v, ahora) {
    this.extremo ??= v;
    const va = v - this.extremo;
    if (va * this.sentido >= 0 && this.sentido) this.extremo = v;
    else if (Math.abs(va) > TEMBLOR) {
      if (this.sentido) this.giros.push(ahora);
      this.sentido = Math.sign(va);
      this.extremo = v;
    }
  }

  /**
   * @param {number} marca lo que dice el mando ahora
   * @returns {{ desde: number, hasta: number, franja: boolean, lee: [number, number] }|null} null si no se sabe o ningún cable lo mueve.
   *   `desde` y `hasta`, iguales si se sigue con la vista; `lee`, de cuánto a cuánto en un rato más largo
   */
  ver(marca, ahora) {
    const { mando, tramos } = this;
    if (mando.at(-1)?.min !== marca) {
      if (mando.length) mando.at(-1).hasta = ahora;
      mando.push({ min: marca, max: marca, hasta: Infinity });
    }
    while (mando[0].hasta < ahora - LLEGA_MS) mando.shift();
    while (tramos[0]?.hasta < ahora - LARGO_MS) tramos.shift();
    if (!tramos.length || ahora - this.desde < AL_EMPEZAR_MS) return null;

    const ya = tramos.at(-1);
    const [menos, mas] = extremos(mando, -Infinity);
    if (ya.min < menos - IGUAL || ya.max > mas + IGUAL) {
      this.hay = true;
      this.distinto = ahora;
    } else if (ahora - this.distinto > OLVIDA_MS) this.hay = false;
    if (!this.hay) return null;

    const [min, max] = extremos(tramos, ahora - RATO_MS);
    const rato = ahora < this.franjaHasta ? SIGUE_MS : RATO_MS;
    this.giros = this.giros.filter(t => t >= ahora - rato);
    if (this.giros.length > 1 || max - min > DEMASIADO) this.franjaHasta = ahora + RATO_MS;
    const franja = ahora < this.franjaHasta && max - min > TEMBLOR;
    const medio = (ya.min + ya.max) / 2;
    return { desde: franja ? min : medio, hasta: franja ? max : medio, franja, lee: extremos(tramos, ahora - LARGO_MS) };
  }

  /** ¿Cambiará lo que se ve aunque nadie cuente nada más? Dentro de cuántos ms hay que volver a mirar, o null. */
  vuelve(ahora) {
    if (!this.tramos.length) return null;
    if (ahora - this.desde < AL_EMPEZAR_MS) return AL_EMPEZAR_MS;
    const quieto = this.tramos.length === 1 && ahora - this.distinto < RATO_MS && ahora >= this.franjaHasta;
    return this.hay && !quieto ? RATO_MS / 2 : null;
  }
}
