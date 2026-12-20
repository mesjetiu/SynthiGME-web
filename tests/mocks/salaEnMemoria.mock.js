/**
 * Una red de mentira para probar la sala (sala/sesion.js): todo en memoria y
 * con el tiempo simulado. Pierde, repite, desordena y retrasa mensajes, y
 * corta y rehace conexiones entre dos aparatos concretos. El azar sale de una
 * semilla: un fallo se repite igual.
 */

/** Azar repetible (mulberry32). */
export function azarDe(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Reloj simulado: nada pasa hasta que se avanza. */
export class RelojSimulado {
  constructor() { this.t = 0; this._cola = []; this._n = 0; }
  ahora() { return this.t; }
  en(ms, fn) {
    const tarea = { t: this.t + ms, n: this._n++, fn };
    this._cola.push(tarea);
    return () => { tarea.fn = null; };
  }
  cada(fn, ms) {
    let quitar;
    const otra = () => { quitar = this.en(ms, () => { otra(); fn(); }); };
    otra();
    return () => quitar();
  }
  avanzar(ms) {
    const fin = this.t + ms;
    for (;;) {
      this._cola.sort((a, b) => a.t - b.t || a.n - b.n);
      if (!this._cola.length || this._cola[0].t > fin) break;
      const tarea = this._cola.shift();
      this.t = tarea.t;
      tarea.fn?.();
    }
    this.t = fin;
  }
}

export class RedEnMemoria {
  constructor(reloj, { azar = azarDe(1), perdida = 0, repeticion = 0, retardo = [1, 5] } = {}) {
    Object.assign(this, { reloj, azar, perdida, repeticion, retardo });
    this.nodos = new Map();
    this.enlaces = new Set();
    this.enviados = 0;
  }

  _par(a, b) { return a < b ? `${a}|${b}` : `${b}|${a}`; }

  /** @param {string} nombre - canal con que lo ven los demás */
  transporte(nombre, { conectar = true } = {}) {
    const red = this;
    return {
      async entrar(avisos) {
        red.nodos.set(nombre, avisos);
        if (conectar) for (const otro of red.nodos.keys()) if (otro !== nombre) red.conectar(nombre, otro);
      },
      async salir() {
        for (const otro of [...red.nodos.keys()]) if (otro !== nombre) red.cortar(nombre, otro);
        red.nodos.delete(nombre);
      },
      enviar(mensaje, destino) {
        const texto = JSON.stringify(mensaje);
        for (const otro of destino ? [destino] : red.nodos.keys()) if (otro !== nombre) red._mandar(nombre, otro, texto);
      }
    };
  }

  conectar(a, b) {
    const par = this._par(a, b);
    if (this.enlaces.has(par) || !this.nodos.has(a) || !this.nodos.has(b)) return;
    this.enlaces.add(par);
    this.reloj.en(this._retardo(), () => { if (this.enlaces.has(par)) this.nodos.get(a)?.alLlegar(b); });
    this.reloj.en(this._retardo(), () => { if (this.enlaces.has(par)) this.nodos.get(b)?.alLlegar(a); });
  }

  cortar(a, b) {
    if (!this.enlaces.delete(this._par(a, b))) return;
    this.nodos.get(a)?.alMarchar(b);
    this.nodos.get(b)?.alMarchar(a);
  }

  _retardo() { const [min, max] = this.retardo; return min + this.azar() * (max - min); }

  _mandar(de, a, texto) {
    const par = this._par(de, a);
    if (!this.enlaces.has(par)) return;
    this.enviados++;
    const veces = this.azar() < this.repeticion ? 2 : 1;
    for (let i = 0; i < veces; i++) {
      if (this.azar() < this.perdida) continue;
      // Cada copia con su retardo: se adelantan unas a otras
      this.reloj.en(this._retardo(), () => {
        if (this.enlaces.has(par)) this.nodos.get(a)?.alMensaje(JSON.parse(texto), de);
      });
    }
  }
}
