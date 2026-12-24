/** Un sonido de ejemplo, sonando en Node: lo que sale por los altavoces y por cada módulo. Lo usan medir.mjs y el test. */
import { synthiQueSuena } from '../../tests/mocks/motorDeAudio.js';
import { posicionDelFader } from '../../src/assets/js/sonidos/montar.js';
import { memoriaDe } from '../../src/assets/js/sonidos/memoria.js';

/** Los mandos como los pide el motor de prueba, que lleva la respuesta de los faders del aparato. */
const enElMotor = (mandos) => Object.fromEntries(Object.entries(mandos).map(([k, v]) => [k, /^salida\/\d\/level$/.test(k) ? posicionDelFader(v, false) : v]));

export async function sonar(sonido, { segundos = 8, cambiar = {}, prueba = sonido.prueba } = {}) {
  const s = await synthiQueSuena();
  await s.montar({ mandos: enElMotor({ ...sonido.mandos, ...cambiar }), pines: sonido.pines });
  if (sonido.grabado) {
    s.app._sequencerModule.setMemoria(memoriaDe(sonido.grabado));
    s.app._sequencerModule.pressButton('runForward');
  }
  const nombre = (w) => `${w.nombre.replace(/^synth(i)?-|-shaper$/g, '')}`;
  const vistos = {}, oir = {};
  for (const w of s.ctx.worklets.filter(w => w.salidas.length)) {
    const n = vistos[w.nombre] = (vistos[w.nombre] ?? 0) + 1;
    oir[`${nombre(w)}${n}`] = w;
    if (w.nombre === 'envelope-shaper') oir[`env${n}·señal`] = [w, 1];
  }
  const trozos = [];
  const teclas = prueba?.teclas ?? [];
  const cada = teclas.length ? segundos / teclas.length : segundos;
  for (let i = 0; i < Math.max(1, teclas.length); i++) {
    const [lado, nota, fuerza = 90, dura = 0.6] = teclas[i] ?? [];
    if (!lado) { trozos.push(s.ctx.pasar(cada, oir)); continue; }
    s.modulos('teclado', lado).noteOn(nota, fuerza);
    trozos.push(s.ctx.pasar(cada * dura, oir));
    s.modulos('teclado', lado).noteOff(nota);
    trozos.push(s.ctx.pasar(cada * (1 - dura), oir));
  }
  const junta = (k) => { const x = new Float32Array(trozos.reduce((n, t) => n + t[k].length, 0)); let i = 0; for (const t of trozos) { x.set(t[k], i); i += t[k].length; } return x; };
  const { izq, der, ...modulos } = Object.fromEntries(Object.keys(trozos[0]).map(k => [k, junta(k)]));
  return { s, izq, der, modulos };
}
