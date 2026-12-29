// La cadena entera dentro de un solo worklet: `cadena-js`, con las clases de src/ tal cual (el servidor las deja en `clases`), y `cadena-wasm`, con cadena.wasm.
// Las dos recorren la misma lista (cadena.js), en el mismo orden, con los mismos cables.
const N = 128, clasesDe = () => globalThis.clases;
const deCadaUno = (d) => {
  if (!d.semilla) return null;
  const w = new WebAssembly.Instance(new WebAssembly.Module(d.dados), {}).exports;
  w.sembrar(d.semilla / 20, d.semilla / 30);
  return () => w.azar();
};

class CadenaJs extends AudioWorkletProcessor {
  constructor({ processorOptions: { cadena, dados } }) {
    super();
    const salidas = {};
    this.temporal = new Float32Array(N);
    this.pasos = cadena.modulos.map((m) => {
      const Clase = clasesDe()[m.worklet], dado = deCadaUno({ semilla: m.semilla, dados });
      if (dado) Math.random = dado;
      const outputs = Array.from({ length: m.salidas }, () => [new Float32Array(N)]);
      salidas[m.id] = outputs;
      const parameters = {}, inputs = Array.from({ length: m.entradas }, () => []), llegan = [];
      for (const d of Clase.parameterDescriptors) parameters[d.name] = new Float32Array([m.params[d.name] ?? d.defaultValue]);
      for (const c of cadena.cables.filter((c) => c.a === m.id)) {
        let a = llegan.find((l) => l.entra === c.entra);
        if (!a) {
          const suma = new Float32Array(N), base = typeof c.entra === 'string' ? parameters[c.entra][0] : 0;
          if (typeof c.entra === 'string') parameters[c.entra] = suma; else inputs[c.entra] = [suma];
          llegan.push(a = { entra: c.entra, suma, base, cables: [] });
        }
        a.cables.push({ de: salidas[c.de][c.sale][0], g: c.g, n: c.n });
      }
      return { p: new Clase({ processorOptions: m.opciones }), dado, inputs, outputs, parameters, llegan };
    });
    this.buses = cadena.buses.map((b) => b.map((c) => ({ de: salidas[c.de][c.sale][0], g: c.g, n: c.n })));
  }
  cable({ de, g, n }, suma) {
    const t = this.temporal;
    for (let i = 0; i < N; i++) t[i] = de[i] * g;
    for (let v = 1; v < n; v++) for (let i = 0; i < N; i++) t[i] *= g;
    for (let i = 0; i < N; i++) suma[i] += t[i];
  }
  process(_, [sale]) {
    for (const m of this.pasos) {
      for (const l of m.llegan) { l.suma.fill(l.base); for (const c of l.cables) this.cable(c, l.suma); }
      if (m.dado) Math.random = m.dado;
      m.p.process(m.inputs, m.outputs, m.parameters);
    }
    for (let k = 0; k < this.buses.length; k++) for (const c of this.buses[k]) this.cable(c, sale[k]);
    return true;
  }
}

class CadenaWasm extends AudioWorkletProcessor {
  constructor({ processorOptions: { cadena, modulo } }) {
    super();
    const w = this.w = new WebAssembly.Instance(modulo instanceof WebAssembly.Module ? modulo : new WebAssembly.Module(modulo), {}).exports;
    w._initialize(); w.tablas();
    const bloque = () => w.reservar(4 * N), salidas = {};
    const numeros = (l) => { const p = w.reservar(8 * l.length); new Float64Array(w.memory.buffer, p, l.length).set(l); return p; };
    const llenar = (p, v) => w.orden(1, 0, p, 0, 0, 0, 0, 0, v);
    const cable = (c, a) => w.orden(0, 0, salidas[c.de][c.sale], a, 0, 0, 0, c.n, c.g);
    for (const m of cadena.modulos) {
      const s = salidas[m.id] = Array.from({ length: m.salidas }, bloque), llegan = {};
      for (const c of cadena.cables.filter((c) => c.a === m.id)) {
        if (!(c.entra in llegan)) { llegan[c.entra] = bloque(); llenar(llegan[c.entra], m.params[c.entra] ?? 0); }
        cable(c, llegan[c.entra]);
      }
      const suelto = (v) => { const p = bloque(); new Float32Array(w.memory.buffer, p, 1)[0] = v; return p; };
      if (m.semilla) w.sembrar(m.semilla / 20, m.semilla / 30); else w.sembrar(Math.random(), Math.random());
      if (m.que === 'oscilador') {
        const o = w.oscilador_nuevo(sampleRate, m.opciones.frequency), lista = w.reservar(8 * m.orden.length), v = new Int32Array(w.memory.buffer, lista, 2 * m.orden.length);
        m.orden.forEach((k, i) => { v[2 * i] = llegan[k] ?? suelto(m.params[k]); v[2 * i + 1] = llegan[k] ? N : 1; });
        w.orden(2, o, lista, s[0], s[1], 0, 0, 0, 0);
      } else if (m.que === 'ruido') w.orden(3, w.ruido_nuevo(numeros(m.numeros), sampleRate), s[0], 0, 0, 0, 0, 0, 0);
      else if (m.que === 'filtro') w.orden(4, w.filtro_nuevo(numeros(m.numeros), sampleRate), llegan[0], llegan.cutoffControl, suelto(m.params.level), s[0], 0, 0, m.params.response);
      else w.orden(5, w.canal_nuevo(numeros(m.numeros), sampleRate), llegan[0], s[0], s[1], s[2], s[3], 0, 0);
    }
    this.fuera = cadena.buses.map((b) => { const p = bloque(); llenar(p, 0); for (const c of b) cable(c, p); return new Float32Array(w.memory.buffer, p, N); });
  }
  process(_, [sale]) {
    this.w.cadena_bloque();
    for (let k = 0; k < this.fuera.length; k++) sale[k].set(this.fuera[k]);
    return true;
  }
}
if (clasesDe()) registerProcessor('cadena-js', CadenaJs);
registerProcessor('cadena-wasm', CadenaWasm);
