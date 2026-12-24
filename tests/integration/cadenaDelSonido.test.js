/**
 * La señal, seguida de punta a punta y en voltios: cada sitio, contra lo que dicen los planos.
 *
 * Los números salen de module_research/<módulo>/comprobacion_2026-12.md, no del código. Es la aplicación de verdad
 * (módulos, matrices y worklets) sobre tests/mocks/motorDeAudio.js. 1 unidad digital = 4 V.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { synthiQueSuena, FS } from '../mocks/motorDeAudio.js';

const V = 4;
const nodo = (s, nombre, n = 0) => s.ctx.worklets.filter(w => w.nombre === nombre)[n];

/** El tono de `hz` que hay en x: su pico en voltios y su fase. */
function tono(x, hz) {
  let c = 0, sn = 0, w = 0;
  x.forEach((v, i) => { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / x.length), a = 2 * Math.PI * hz * i / FS; c += h * v * Math.cos(a); sn += h * v * Math.sin(a); w += h; });
  return { pico: 2 * V * Math.hypot(c, sn) / w, fase: Math.atan2(sn, c) };
}
/** Los hercios de una onda que sube por cero una vez por vuelta. */
function hercios(x) {
  const cruces = [];
  for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) cruces.push(i - x[i] / (x[i] - x[i - 1]));
  return (cruces.length - 1) * FS / (cruces.at(-1) - cruces[0]);
}
const casi = (es, debe, dB, que) => assert.ok(Math.abs(20 * Math.log10(es / debe)) < dB, `${que}: ${es.toFixed(3)} V, y deberían ser ${debe.toFixed(3)}`);
/** Una fuente de tensión continua: el Offset del invertor, midiendo antes cuánto deja pasar su mando de ganancia. */
function fuente(s) {
  const lee = () => { s.ctx.pasar(0.3); return s.ctx.pasar(0.01, { v: s.app._invertorBufferModule.getOutputNode() }).v.at(-1) * V; };
  s.poner('invertor/gain', 5);
  s.poner('invertor/offset', 1);
  const porDivision = lee();
  return (v) => { s.poner('invertor/offset', v / porDivision); return lee(); };
}
const gris = { color: 'GREY' };   // 100K al 0,5 %: ganancia 1

describe('la señal, de punta a punta', () => {
  it('un seno: oscilador, filtro, envolvente, canal, panorama y altavoces', async () => {
    const s = await synthiQueSuena();
    const mandos = {
      'osc/1/frequency': 6, 'osc/1/sineLevel': 0.5,                              // 250 Hz
      'lp/1/frequency': 10, 'lp/1/response': 0, 'lp/1/level': 10,
      'env/1/mode': 2, 'env/1/attack': 0, 'env/1/sustain': 10, 'env/1/signalLevel': 10,
      'salida/1/level': 10, 'salida/1/filter': 0, 'salida/1/pan': 0
    };
    for (const [k, v] of Object.entries(mandos)) s.poner(k, v);
    await s.pin('audio', 'osc/1/sineSaw', 'lp/1', gris);
    await s.pin('audio', 'lp/1', 'env/1', gris);
    await s.pin('audio', 'env/1', 'salida/1', gris);
    s.modulos('env', 1).setGate(true);
    s.ctx.pasar(1);
    const { channelNode: canal } = s.engine.outputBuses[0];
    const x = s.ctx.pasar(0.5, {
      osc: nodo(s, 'synth-oscillator'), filtro: nodo(s, 'synthi-filter'), envolvente: nodo(s, 'envelope-shaper'), senal: [nodo(s, 'envelope-shaper'), 1],
      vuelta: canal, salida: [canal, 1]
    });
    const hz = hercios(x.osc), de = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, tono(v, hz)]));

    casi(hz, 250, 0.01, 'la altura, en Hz');
    // 7,2 Vpp con el mando a tope; a la mitad, un 9 % (logarítmico)
    casi(de.osc.pico, 3.6 * 0.09, 0.4, 'el oscilador');
    casi(de.filtro.pico, de.osc.pico * 4.3, 0.1, 'el filtro abierto, por 4,3');
    assert.ok(Math.cos(de.filtro.fase - de.osc.fase) < -0.95, 'el filtro da la vuelta a la señal');
    casi(x.envolvente.at(-1) * V, 10.5, 0.01, 'la envolvente, en su tope');
    // El VCA a tope, 2,5; el mando, que va detrás de 1K2; y ×2
    casi(de.senal.pico, de.filtro.pico * 2.5 * 2 * 10 / 11.2, 0.1, 'la señal de la envolvente');
    casi(de.vuelta.pico, de.senal.pico * 0.9, 0.1, 'el canal con el fader a tope, por 0,9');
    // Del filtro en el centro salen +2 dB a 200 Hz y +0,9 a 700; y el máximo de la página son los 10 V de IC 6
    casi(de.salida.pico * 10 / V, de.vuelta.pico * 10 ** (1.9 / 20), 0.15, 'la salida del canal');
    casi(de.izq.pico, de.salida.pico * 0.825, 0.05, 'el altavoz izquierdo, con el panorama en el centro');
    casi(de.der.pico, de.salida.pico * 0.825, 0.05, 'el altavoz derecho');
  });

  it('un canal de salida: panorama, tensión de control e interruptor', async () => {
    const s = await synthiQueSuena();
    for (const [k, v] of Object.entries({ 'osc/1/frequency': 6, 'osc/1/sineLevel': 1, 'salida/1/level': 10, 'salida/1/pan': -1 })) s.poner(k, v);
    await s.pin('audio', 'osc/1/sineSaw', 'salida/1', gris);
    const { channelNode: canal } = s.engine.outputBuses[0];
    const oir = (que) => { s.ctx.pasar(0.4); return tono(s.ctx.pasar(0.4, { que })[typeof que === 'string' ? que : 'que'], 250).pico; };
    s.ctx.pasar(0.4);
    const seno = Math.max(...s.ctx.pasar(0.02, { osc: nodo(s, 'synth-oscillator') }).osc) * V;
    casi(seno, 3.6, 0.1, 'el seno a tope, 7,2 Vpp');
    const tonoPuro = oir(nodo(s, 'synth-oscillator'));
    const aTope = oir(canal);
    casi(aTope, tonoPuro * 0.9, 0.15, 'la vuelta a la matriz');
    const { izq, der } = s.ctx.pasar(0.4);
    casi(tono(izq, 250).pico / tono(der, 250).pico > 100 ? 1 : 0.1, 1, 0.1, 'el panorama a la izquierda calla el derecho');
    // Una tensión en la columna de control del canal: 9 dB por voltio
    await s.pin('control', 'invertor', 'salida/1/level', gris);
    const poner = fuente(s);
    const suma = (v) => { poner(v); return oir(canal); };
    casi(suma(0), aTope, 0.05, 'con 0 V, igual');
    casi(suma(-1), aTope * 10 ** (-9 / 20), 0.1, 'con −1 V, 9 dB menos');
    casi(suma(-2), aTope * 10 ** (-18 / 20), 0.1, 'con −2 V, 18 dB menos');
    // Callado con el interruptor, sigue volviendo a la matriz
    s.poner('salida/1/power', false);
    s.ctx.pasar(0.5);
    const callado = s.ctx.pasar(0.4, { canal });
    assert.ok(tono(callado.izq, 250).pico < 1e-3);
    assert.ok(tono(callado.canal, 250).pico > 0.1);
  });
});

describe('la tensión de control, de punta a punta', () => {
  it('un voltio, una octava: en el oscilador y en el filtro que oscila', async () => {
    const s = await synthiQueSuena();
    for (const [k, v] of Object.entries({ 'osc/1/frequency': 6, 'osc/1/sineLevel': 1, 'lp/1/frequency': 5, 'lp/1/response': 6, 'lp/1/level': 5 })) s.poner(k, v);
    await s.pin('audio', 'osc/1/sineSaw', 'salida/1', gris);
    await s.pin('audio', 'lp/1', 'salida/2', gris);
    await s.pin('control', 'invertor', 'osc/1/frequency', gris);
    await s.pin('control', 'invertor', 'lp/1/frequency', gris);
    const poner = fuente(s);
    const con = (v) => {
      poner(v);
      s.ctx.pasar(0.5);
      const x = s.ctx.pasar(0.5, { v: s.app._invertorBufferModule.getOutputNode(), osc: nodo(s, 'synth-oscillator'), lp: nodo(s, 'synthi-filter') });
      return { v: x.v.at(-1) * V, osc: hercios(x.osc), lp: hercios(x.lp) };
    };
    const cero = con(0);
    casi(cero.osc, 250, 0.01, 'el oscilador con el mando a 6');
    for (const v of [-2, -1, 1, 2]) {
      const { v: sale, osc, lp } = con(v);
      assert.ok(Math.abs(sale - v) < 0.001, `el invertor saca ${sale} V, y se le piden ${v}`);
      // El pin gris admite un 0,5 %
      assert.ok(Math.abs(Math.log2(osc / cero.osc) - v) < 0.012 * Math.abs(v), `con ${v} V, el oscilador se mueve ${Math.log2(osc / cero.osc)} octavas`);
      assert.ok(Math.abs(Math.log2(lp / cero.lp) - v) < 0.03 * Math.abs(v), `con ${v} V, el filtro se mueve ${Math.log2(lp / cero.lp)} octavas`);
    }
  });

  it('del teclado al oscilador: una octava de teclas, una octava', async () => {
    const s = await synthiQueSuena();
    for (const [k, v] of Object.entries({ 'osc/1/frequency': 5, 'osc/1/sineLevel': 1, 'teclado/upper/pitchSpread': 9 })) s.poner(k, v);
    await s.pin('audio', 'osc/1/sineSaw', 'salida/1', gris);
    await s.pin('control', 'teclado/upper/pitch', 'osc/1/frequency', gris);
    const nota = (n) => {
      const kb = s.modulos('teclado', 'upper');
      kb.noteOn(n, 100); s.ctx.pasar(0.3); kb.noteOff(n);
      const x = s.ctx.pasar(0.5, { v: kb.getPitchNode(), osc: nodo(s, 'synth-oscillator') });
      return { v: x.v.at(-1) * V, hz: hercios(x.osc) };
    };
    const [do2, do3, sol3] = [48, 60, 67].map(nota);
    assert.ok(Math.abs(do3.v - do2.v - 1) < 1e-3, `de do a do, ${do3.v - do2.v} V`);
    assert.ok(Math.abs(Math.log2(do3.hz / do2.hz) - 1) < 0.01);
    assert.ok(Math.abs(Math.log2(sol3.hz / do3.hz) - 7 / 12) < 0.007);
  });

  it('la puerta de una envolvente abre a 1,23 V y cierra a 0,94', async () => {
    const s = await synthiQueSuena();
    for (const [k, v] of Object.entries({ 'env/1/mode': 2, 'env/1/attack': 0, 'env/1/decay': 0, 'env/1/release': 0, 'env/1/sustain': 10, 'env/1/envelopeLevel': 5 })) s.poner(k, v);
    await s.pin('control', 'invertor', 'env/1/key', gris);
    const poner = fuente(s);
    const con = (v) => { poner(v); s.ctx.pasar(0.4); return s.ctx.pasar(0.05, { e: nodo(s, 'envelope-shaper') }).e.at(-1) * V; };
    con(0);
    assert.ok(con(1.15) < 0.1);
    assert.ok(con(1.3) > 10);
    assert.ok(con(1.0) > 10);
    assert.ok(con(0.85) < 0.1);
  });
});
