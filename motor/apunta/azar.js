// El azar de los módulos, con semilla: va al hilo del sonido antes que ningún worklet. Cada módulo tiene el suyo, que sale de su nombre y de cuántos de ese nombre han nacido antes.
// El motor en C++ ha de sacar los mismos números para compararse: `semilla('synthi-filter:0')`, y de ahí `siguiente`.

/** FNV-1a de 32 bits. */
export function semilla(texto) { let h = 0x811c9dc5; for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); return h >>> 0; }

/** mulberry32: de 0 a 1, sin el 1. */
export function azarDe(s) {
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function SEMBRAR() {
  const registra = registerProcessor, van = {};
  registra('vigia', class extends AudioWorkletProcessor { constructor() { super(); this.port.onmessage = () => this.port.postMessage(0); } process() { return true; } });
  globalThis.registerProcessor = (nombre, C) => registra(nombre, class extends C {
    constructor(o) { const n = van[nombre] ?? 0, suyo = azarDe(semilla(`${nombre}:${n}`)); van[nombre] = n + 1; Math.random = suyo; super(o); this.__azar = suyo; }
    process(e, s, p) { Math.random = this.__azar; return super.process(e, s, p); }
  });
}

/** Lo que se carga con addModule. */
export const AZAR = `${semilla}\n${azarDe}\n(${SEMBRAR})();`;
