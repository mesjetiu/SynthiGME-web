// Los dos worklets, con las cuentas en motor.wasm: mismas opciones, entradas, salidas y mensajes que los de src/.
// Los octetos del módulo llegan en processorOptions.wasm. Un módulo de WebAssembly para todos los del mismo hilo.
let motor = null;
const motorDe = (octetos) => {
  if (motor) return motor;
  const w = new WebAssembly.Instance(new WebAssembly.Module(octetos), {}).exports;
  w._initialize();
  w.tablas();
  w.sembrar(Math.random(), Math.random());
  return (motor = w);
};
const deReales = (w, n) => { const p = w.reservar(4 * n); return { p, v: new Float32Array(w.memory.buffer, p, n) }; };
/** Copia un parámetro (una muestra o las 128) y devuelve cuántas trae. */
const poner = (en, param) => {
  if (param.length === 1) { en.v[0] = param[0]; return 1; }
  en.v.set(param);
  return param.length;
};

class FiltroWasm extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [['cutoffControl', 'a-rate'], ['response', 'k-rate'], ['level', 'a-rate']].map(([name, automationRate]) => ({ name, defaultValue: 0, automationRate })); }
  constructor({ processorOptions: o }) {
    super();
    const w = this.w = motorDe(o.wasm), c = o.circuito, f = c.frecuencia, r = c.resonancia;
    const numeros = [c.tope.alto, c.tope.bajo, f.voltiosPorOctava, f.poloUnidad, f.gananciaEnCero, f.gananciaMaxima, f.codo,
      r.mando, r.divisor, r.pendiente, r.codo, r.resistencia, c.chip.celda, c.chip.etapa, c.chip.ruido, c.salida.tauChip, c.salida.tauNivel, c.salida.ganancia,
      o.mode === 'highpass' ? 1 : 0, o.resistenciaDeResponse, o.entradaDeEtapa, o.oscila, o.realimentacionCritica, o.reposo];
    const p = w.reservar(8 * numeros.length);
    new Float64Array(w.memory.buffer, p, numeros.length).set(numeros);
    this.f = w.filtro_nuevo(p, sampleRate);
    [this.entra, this.control, this.nivel, this.fuera] = [0, 0, 0, 0].map(() => deReales(w, 128));
    this.port.onmessage = ({ data = {} }) => {
      if (data.type === 'setDormant') { this.dormido = !!data.dormant; if (this.dormido) w.filtro_vaciar(this.f); } else if (data.type === 'stop') this.parado = true;
    };
  }
  process(inputs, outputs, parameters) {
    if (this.parado) return false;
    const sale = outputs[0]?.[0];
    if (!sale) return true;
    if (this.dormido) { sale.fill(0); return true; }
    const { w, entra, control, nivel, fuera } = this, de = inputs[0]?.[0];
    if (de) entra.v.set(de);
    const nc = poner(control, parameters.cutoffControl), nn = poner(nivel, parameters.level);
    w.filtro_bloque(this.f, de ? entra.p : 0, control.p, nc, parameters.response[0], nivel.p, nn, fuera.p, sale.length);
    sale.set(fuera.v);
    return true;
  }
}

const ORDEN = ['frequency', 'minFrequency', 'maxFrequency', 'detune', 'pulseWidth', 'symmetry', 'gain', 'sineLevel', 'sawLevel', 'triLevel', 'pulseLevel'];
class OsciladorWasm extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ORDEN.map((name) => ({ name, defaultValue: { frequency: 440, minFrequency: 0.01, maxFrequency: 22050, pulseWidth: 0.5, symmetry: 0.5, gain: 1 }[name] ?? 0, automationRate: /^m/.test(name) ? 'k-rate' : 'a-rate' })); }
  constructor({ processorOptions: o }) {
    super();
    const w = this.w = motorDe(o.wasm);
    this.o = w.oscilador_nuevo(sampleRate, o.frequency ?? 440);
    this.params = ORDEN.map(() => deReales(w, 128));
    this.lista = w.reservar(8 * ORDEN.length);          // puntero y cuántas, de cada uno
    this.cuantas = new Int32Array(w.memory.buffer, this.lista, 2 * ORDEN.length);
    this.params.forEach((x, i) => { this.cuantas[2 * i] = x.p; });
    [this.sinc, this.a, this.b] = [0, 0, 0].map(() => deReales(w, 128));
    this.port.onmessage = ({ data }) => {
      if (data.type === 'setDormant') w.oscilador_dormir(this.o, data.dormant ? 1 : 0);
      else if (data.type === 'deGolpe') w.oscilador_deGolpe(this.o, data.si ? 0x7fffffff : Math.ceil(0.05 * sampleRate / 128));
      else if (data.type === 'stop') this.parado = true;
    };
  }
  process(inputs, outputs, parameters) {
    if (this.parado) return false;
    const { w, params, cuantas, sinc, a, b } = this, de = inputs[0]?.[0];
    for (let i = 0; i < 11; i++) cuantas[2 * i + 1] = poner(params[i], parameters[ORDEN[i]]);
    if (de) sinc.v.set(de);
    w.oscilador_bloque(this.o, de ? sinc.p : 0, this.lista, a.p, b.p, 128);
    outputs[0]?.[0]?.set(a.v);
    outputs[1]?.[0]?.set(b.v);
    return true;
  }
}
registerProcessor('filtro-wasm', FiltroWasm);
registerProcessor('oscilador-wasm', OsciladorWasm);
