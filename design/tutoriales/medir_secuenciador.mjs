#!/usr/bin/env node
// Lo que dicen los tutoriales del secuenciador, medido en el Synthi de verdad antes de escribirlo: pasos por segundo,
// voltios grabados, hercios y cents, a la salida del canal 1. No comprueba nada: enseña números.
// Uso: node design/tutoriales/medir_secuenciador.mjs [trozo del nombre]
import { abrir } from './servir.mjs';
import { ponerOido } from './oido.mjs';

const { page, errores, cerrar } = await abrir({ ancho: 1440, alto: 810 });
const solo = process.argv[2];

await ponerOido(page);
await page.evaluate(async () => {
  const { pistaA } = await import('./assets/js/tutoriales/grabado.js');
  const sec = S.app._sequencerModule;
  Object.assign(S, {
    sec,
    pista: () => pistaA(sec),
    reloj() { S.pin('audio', 'secuenciador/clock', 'secuenciador/clock'); },
    async hasta(cond, ms = 20000) { for (const t = performance.now(); !cond() && performance.now() - t < ms;) await S.espera(10); }
  });
  window.FABRICA = JSON.stringify(S.app._serializeCurrentState());
});

async function mide(nombre, fn) {
  if (solo && !nombre.includes(solo)) return;
  await page.evaluate(async () => { await S.app._applyPatch(JSON.parse(FABRICA)); S.sec.setMemoria(''); S.sec.ponerMarcha(); await S.espera(400); });
  console.log(`\n— ${nombre}`);
  const r = await page.evaluate(fn);
  for (const [k, v] of Object.entries(r)) console.log(`   ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
}

await mide('gesto', async () => {
  S.pin('audio', 'osc/1/sineSaw', 'lp/1'); S.pin('audio', 'lp/1', 'salida/1');
  S.m('osc/1/sineLevel', 0); S.m('osc/1/sawtoothLevel', 0.85); S.m('osc/1/frequency', 4.8); S.m('lp/1/frequency', 9); S.m('lp/1/level', 7);
  S.m('salida/1/level', 6); S.m('salida/1/power', true);
  S.pin('control', 'joystick/left/y', 'secuenciador/voltageACE'); S.m('secuenciador/voltageA', 9);
  S.pin('control', 'secuenciador/voltageA', 'osc/1/frequency');
  S.reloj(); S.m('secuenciador/clockRate', 8);
  const r = {};
  const f0 = async (ms = 200) => { const { x } = await S.graba(() => S.espera(ms)); return x; };
  r.antes = S.hz(await f0(500));
  for (const rango of [4, 5]) {
    S.m('joystick/left/rangeY', rango);
    S.sec.setMemoria(''); S.sec.ponerMarcha(); S.m('secuenciador/palanca/abKey1', true); await S.espera(200);
    S.boton('runForward');
    const x = (await S.graba(async () => { for (let t = 0; t < 3000; t += 20) { S.m('joystick/left/y', Math.sin(Math.PI * t / 3000)); await S.espera(20); } S.m('joystick/left/y', -0.5); await S.espera(400); })).x;
    S.boton('stop'); await S.espera(100);
    const p = S.pista();
    r[`rango ${rango}: V máximos, pasos`] = [Math.max(...p.map(q => q.a)).toFixed(2), p.length];
    r[`rango ${rango}: oyéndose al grabar`] = S.curva(x, 0.15).join(' ');
    S.m('secuenciador/palanca/abKey1', false); S.boton('resetSequence'); S.boton('runForward');
    const y = (await S.graba(() => S.espera(3400))).x;
    r[`rango ${rango}: al repetirlo`] = S.curva(y, 0.15).join(' ');
    S.boton('stop');
  }
  S.quita('control', 'secuenciador/voltageA', 'osc/1/frequency'); S.pin('control', 'secuenciador/voltageA', 'lp/1/frequency');
  for (const corte of [2.5, 3]) {
    S.m('lp/1/frequency', corte); S.boton('resetSequence'); S.boton('runForward'); await S.espera(100);
    const y = (await S.graba(() => S.espera(3200))).x;
    r[`al filtro, corte ${corte}: armónicos 1-8 cada 0,5 s`] = [0.1, 0.6, 1.1, 1.6, 2.1, 2.6].map(a => S.arm(y, 66.05, 8, a, a + 0.3).join('/')).join('  ');
    r[`corte ${corte}: niveles`] = S.niveles(y, 0.25).join(' ');
    S.boton('stop');
  }
  return r;
});

await mide('reloj', async () => {
  const r = {};
  S.boton('runForward'); await S.espera(1000);
  r['sin pin, tras 1 s, paso'] = S.sec.marcha.paso;
  S.reloj();
  for (const d of [4, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10]) {
    S.m('secuenciador/clockRate', d); await S.espera(300);
    const [a, t] = [S.sec.marcha.paso, performance.now()]; await S.espera(3000);
    r['reloj a ' + d + ', pasos/s'] = +((S.sec.marcha.paso - a) / (performance.now() - t) * 1000).toFixed(2);
    if (S.sec.marcha.paso > 850) { S.boton('resetSequence'); }
  }
  return r;
});

await mide('escala', async () => {
  const { grabar } = await import('./assets/js/tutoriales/grabado.js');
  const r = {};
  S.m('teclado/upper/pitchSpread', 9);
  const notas = [48, 50, 52, 53, 55, 57, 59, 60];
  grabar(S.sec, { escribe: Array.from({ length: 128 }, (_, i) => notas[i % 8]) }, 9);
  S.pin('audio', 'osc/1/triPulse', 'salida/1'); S.m('osc/1/triangleLevel', 0.85); S.m('osc/1/frequency', 5.425);
  S.m('salida/1/level', 6); S.m('salida/1/power', true);
  S.pin('control', 'secuenciador/voltageA', 'osc/1/frequency'); S.m('secuenciador/voltageA', 9.11);
  r.parado = S.hz((await S.graba(() => S.espera(400))).x);
  S.reloj(); S.m('secuenciador/clockRate', 6); S.boton('runForward');
  const x = (await S.graba(() => S.espera(4500))).x;
  const t = S.tramos(x);
  r.adelante = t.map(Math.round); r['adelante, cents'] = t.slice(1).map((h, i) => S.cents(h, t[i]));
  S.boton('runReverse');
  r.atras = S.tramos((await S.graba(() => S.espera(2500))).x).map(Math.round);
  await S.hasta(() => S.sec.marcha.desborde);
  r['al principio, visor'] = JSON.stringify(S.sec.marcha);
  r['y suena'] = S.hz((await S.graba(() => S.espera(300))).x);
  S.boton('runForward'); await S.espera(2000); S.boton('stop'); await S.espera(100);
  const [a, p] = [S.hz((await S.graba(() => S.espera(300))).x), S.sec.marcha.paso]; await S.espera(500);
  r['parado: sigue la nota'] = [a, S.hz((await S.graba(() => S.espera(300))).x), p, S.sec.marcha.paso];
  for (const b of ['stepForward', 'stepForward', 'stepReverse']) { S.boton(b); await S.espera(100); r[b + ' ' + S.sec.marcha.paso] = S.hz((await S.graba(() => S.espera(300))).x); }
  S.boton('runForward'); await S.espera(500); S.boton('masterReset'); await S.espera(100);
  r.masterReset = [S.hz((await S.graba(() => S.espera(300))).x), S.pista().length, JSON.stringify(S.sec.marcha)];
  return r;
});

await mide('melodia', async () => {
  S.pin('audio', 'osc/1/triPulse', 'env/1'); S.pin('audio', 'env/1', 'salida/1'); S.m('osc/1/triangleLevel', 0.85); S.m('osc/1/frequency', 5.425);
  S.m('env/1/signalLevel', 7); S.m('salida/1/level', 6); S.m('salida/1/power', true);
  S.pin('control', 'teclado/upper/pitch', 'secuenciador/voltageACE'); S.pin('control', 'teclado/upper/gate', 'secuenciador/key'); S.m('teclado/upper/gateLevel', 5);
  S.pin('control', 'secuenciador/voltageA', 'osc/1/frequency'); S.pin('control', 'secuenciador/key1', 'env/1/key'); S.m('secuenciador/key1', 5);
  S.reloj(); S.m('secuenciador/clockRate', 8);
  const r = {};
  for (const [pitch, nivel] of [[9, 9], [8.89, 9.11]]) {
    S.m('teclado/upper/pitchSpread', pitch); S.m('secuenciador/voltageA', nivel);
    S.sec.setMemoria(''); S.sec.ponerMarcha(); S.m('secuenciador/palanca/abKey1', true); S.m('secuenciador/clockRate', 8); await S.espera(200);
    S.boton('runForward');
    const notas = [60, 64, 67, 72, 67, 60];
    const x = (await S.graba(async () => { for (const n of notas) { S.on('upper', n); await S.espera(450); S.off('upper', n); await S.espera(150); } })).x;
    S.boton('stop'); await S.espera(100); S.m('secuenciador/palanca/abKey1', false);
    const t = S.tramos(x);
    r[`${pitch}/${nivel}: al tocar`] = t; r[`${pitch}/${nivel}: cents entre notas`] = t.slice(1).map((h, i) => S.cents(h, t[i]));
    r[`${pitch}/${nivel}: niveles`] = S.niveles(x, 0.1).join(' ');
    for (const d of [8, 7, 9]) {
      S.m('secuenciador/clockRate', d); S.boton('resetSequence'); S.boton('runForward');
      const y = (await S.graba(() => S.espera({ 7: 7500, 8: 4200, 9: 2500 }[d]))).x; S.boton('stop');
      r[`reloj ${d}`] = S.tramos(y); r[`reloj ${d}, niveles`] = S.niveles(y, 0.15).join(' ');
    }
    await S.espera(200);
  }
  return r;
});

await mide('escribir', async () => {
  S.pin('audio', 'osc/1/triPulse', 'salida/1'); S.m('osc/1/triangleLevel', 0.85); S.m('osc/1/frequency', 5.425); S.m('salida/1/level', 6); S.m('salida/1/power', true);
  S.pin('control', 'teclado/upper/pitch', 'secuenciador/voltageACE'); S.pin('control', 'secuenciador/voltageA', 'osc/1/frequency');
  S.m('teclado/upper/pitchSpread', 8.89); S.m('secuenciador/voltageA', 9.11); S.m('secuenciador/palanca/abKey1', true); await S.espera(200);
  const r = {};
  for (const n of [60, 62, 64, 60, 64, 65, 67, 67]) {
    await S.nota('upper', n, { ms: 200 }); S.boton('stepForward'); await S.espera(150);
    r[`nota ${n}, paso ${S.sec.marcha.paso}`] = S.hz((await S.graba(() => S.espera(300))).x);
  }
  S.m('secuenciador/palanca/abKey1', false); S.reloj();
  for (const d of [5, 5.5, 6]) {
    S.m('secuenciador/clockRate', d); S.boton('resetSequence'); S.boton('runForward');
    r['a ' + d] = S.tramos((await S.graba(() => S.espera(d < 5.4 ? 5000 : 3500))).x).map(Math.round); S.boton('stop');
  }
  return r;
});

await mide('azar', async () => {
  S.pin('audio', 'osc/1/triPulse', 'salida/1'); S.m('osc/1/triangleLevel', 0.85); S.m('osc/1/frequency', 5.425); S.m('salida/1/level', 6); S.m('salida/1/power', true);
  S.pin('control', 'azar/voltage1', 'secuenciador/voltageACE'); S.pin('control', 'joystick/left/y', 'secuenciador/voltageACE');
  S.pin('control', 'secuenciador/voltageA', 'osc/1/frequency'); S.m('secuenciador/voltageA', 9.11);
  S.reloj(); S.m('secuenciador/clockRate', 8);
  const r = {};
  for (const [mean, nivel, rango, y] of [[1, 10, 0, 0], [1, 10, 3, 1], [1, 9, 2.5, 1], [2, 9, 2.5, 1]]) {
    S.m('azar/mean', mean); S.m('azar/voltage1', nivel); S.m('joystick/left/rangeY', rango); S.m('joystick/left/y', y);
    S.sec.setMemoria(''); S.sec.ponerMarcha(); S.m('secuenciador/palanca/abKey1', true); await S.espera(300);
    S.boton('runForward'); const x = (await S.graba(() => S.espera(6000))).x; S.boton('stop'); await S.espera(100);
    S.m('secuenciador/palanca/abKey1', false);
    const p = S.pista().map(q => q.a);
    const cambios = p.filter((v, i) => Math.abs(v - (p[i - 1] ?? 0)) > 0.05).length;
    r[`mean ${mean} nivel ${nivel} joystick ${rango}·${y}`] = `V ${Math.min(...p.slice(2)).toFixed(2)} a ${Math.max(...p).toFixed(2)}, ${cambios} saltos en ${p.length} pasos, ceros ${p.filter(v => !v).length}`;
    r.oido = S.tramos(x).map(Math.round).join(' ');
    for (const vez of [1, 2]) { S.boton('resetSequence'); S.boton('runForward'); r['vez ' + vez] = S.tramos((await S.graba(() => S.espera(6000))).x).map(Math.round).join(' '); S.boton('stop'); }
    r[`· ${mean}/${nivel}/${rango}`] = r.oido + ' | ' + r['vez 1'] + ' | ' + r['vez 2'];
  }
  return r;
});

if (errores.length) console.log('errores:', errores.slice(0, 5));
await cerrar();
