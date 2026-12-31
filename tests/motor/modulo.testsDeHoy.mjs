/**
 * Los tests de hoy de un worklet, pasados también al módulo en C++: se corren tal cual, apuntando lo que le entra y lo que da cada
 * worklet que crean, y luego se le hace lo mismo al módulo. Si da lo mismo, lo que esos tests exigen lo cumple también él.
 * Esto es lo que apunta: se carga delante (`node --import`), con MODULO y APUNTADO en el entorno. Lo llama, y compara, `testsDeHoy`,
 * en modulo.comparar.mjs; desde aquí no se carga aquello, que trae sus propios globales y los tests ponen los suyos.
 *
 * No se puede con el worklet al que el test le cambia algo por dentro, le llama a trozos sin pasar por `process`, o le da bloques
 * que no son de 128, valores que un AudioParam no deja pasar o su propio azar: se dice cuántos, y por qué.
 */
import { writeFileSync } from 'node:fs';
import { serialize } from 'node:v8';
import { azar } from './azar.mjs';

const BLOQUE = 128;
const { MODULO, APUNTADO } = process.env;
const modulo = JSON.parse(MODULO), vistos = [];
const igual = (v) => v.every(x => x === v[0]);

const apuntado = (nombre, Clase) => {
  if (nombre !== modulo.nombre) return Clase;
  const descriptores = new Map((Clase.parameterDescriptors ?? []).map(d => [d.name, d]));
  /** Con los dados de ese worklet, también los que tire al sonar; salvo que el test haya puesto los suyos */
  const { random: deSerie } = Math, conSusDados = (dados, suyo, f) => {
    const { random } = Math;
    Math.random = random === deSerie ? dados : () => { suyo.porque ??= 'el test pone el azar'; return random(); };
    try { return f(); } finally { Math.random = random; }
  };
  return class extends Clase {
    constructor(o) {
      const semilla = vistos.length + 1, dados = azar(semilla), { random } = Math;
      Math.random = dados;
      super(o);
      Math.random = random;
      Object.defineProperty(this, 'dados', { value: dados, enumerable: false });
      const suyo = { semilla, fs: globalThis.sampleRate, opciones: structuredClone(o?.processorOptions ?? {}), bloques: [], mensajes: [], salidas: null, porque: null };
      vistos.push(suyo);
      Object.defineProperty(this, 'apuntado', { value: suyo, enumerable: false });
      const f = this.port?.onmessage;
      if (f) this.port.onmessage = (e) => { suyo.mensajes.push({ b: suyo.bloques.length, mensaje: structuredClone(e.data) }); return f.call(this.port, e); };
    }
    process(entran, salen, params) {
      const suyo = this.apuntado, canales = salen.map(s => s.length);
      if (salen.flat().some(c => c.length !== BLOQUE)) suyo.porque ??= 'bloques que no son de 128';
      if (suyo.salidas && String(suyo.salidas) !== String(canales)) suyo.porque ??= 'cambia de canales';
      suyo.salidas = canales;
      const valores = {};
      for (const [k, { minValue = -Infinity, maxValue = Infinity }] of descriptores) {
        const v = params[k] ?? Float32Array.of(modulo.faltan?.[k] ?? descriptores.get(k).defaultValue ?? 0);
        if (v.length !== 1 && v.length !== BLOQUE) suyo.porque ??= 'bloques que no son de 128';
        if (v.some(x => !(x >= Math.fround(minValue) && x <= Math.fround(maxValue)))) suyo.porque ??= `${k}, fuera de sus topes`;
        if (!igual(v) && minValue > 0) suyo.porque ??= `${k}, muestra a muestra`;
        valores[k] = Float32Array.from(v);
      }
      const entrada = (entran ?? []).map(e => (e ?? []).map(c => Float32Array.from(c)));
      for (const c of salen.flat()) c.fill(0);   // como el navegador: hay tests que la dan rellena, o con lo del bloque de antes
      // Un AudioParam da simples; el test que le pasa un [0.6] a secas le da un doble, que el navegador no le daría
      const dados = { ...params, ...Object.fromEntries(Object.keys(valores).filter(k => params[k]).map(k => [k, params[k] instanceof Float32Array ? params[k] : valores[k]])) };
      const vive = conSusDados(this.dados, suyo, () => super.process(entran, salen, dados));
      suyo.bloques.push({ valores, entrada, sale: salen.flat().map(c => Float32Array.from(c)) });
      return vive;
    }
  };
};
let registrar;
Object.defineProperty(globalThis, 'registerProcessor', { configurable: true, set(f) { registrar = f && ((nombre, Clase) => f(nombre, apuntado(nombre, Clase))); }, get: () => registrar });

process.on('exit', () => writeFileSync(APUNTADO, serialize(vistos)));
