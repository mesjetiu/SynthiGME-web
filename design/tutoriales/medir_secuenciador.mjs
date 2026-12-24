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
  const { pistaDe } = await import('./assets/js/tutoriales/grabado.js');
  const sec = S.app._sequencerModule;
  Object.assign(S, {
    sec,
    pista: (letra) => pistaDe(sec, letra),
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
    r[`rango ${rango}: V máximos, pasos`] = [Math.max(...p.map(q => q.v)).toFixed(2), p.length];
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
    const p = S.pista().map(q => q.v);
    const cambios = p.filter((v, i) => Math.abs(v - (p[i - 1] ?? 0)) > 0.05).length;
    r[`mean ${mean} nivel ${nivel} joystick ${rango}·${y}`] = `V ${Math.min(...p.slice(2)).toFixed(2)} a ${Math.max(...p).toFixed(2)}, ${cambios} saltos en ${p.length} pasos, ceros ${p.filter(v => !v).length}`;
    r.oido = S.tramos(x).map(Math.round).join(' ');
    for (const vez of [1, 2]) { S.boton('resetSequence'); S.boton('runForward'); r['vez ' + vez] = S.tramos((await S.graba(() => S.espera(6000))).x).map(Math.round).join(' '); S.boton('stop'); }
    r[`· ${mean}/${nivel}/${rango}`] = r.oido + ' | ' + r['vez 1'] + ' | ' + r['vez 2'];
  }
  return r;
});

// Lo de la segunda parte: corregir, otra capa, que se repita, relojes de fuera y afinar
const melodia = async (notas, desde = 1) => {
  const { grabar } = await import('./assets/js/tutoriales/grabado.js');
  grabar(S.sec, { escribe: notas, desde }, 8.89);
  S.m('teclado/upper/pitchSpread', 8.89); S.m('secuenciador/voltageA', 9.11);
  S.pin('audio', 'osc/1/triPulse', 'salida/1'); S.m('osc/1/triangleLevel', 0.85); S.m('osc/1/frequency', 5.425); S.m('salida/1/level', 6); S.m('salida/1/power', true);
  S.pin('control', 'secuenciador/voltageA', 'osc/1/frequency');
};
await page.evaluate(`S.melodia = ${melodia}`);

await mide('corregir', async () => {
  const mal = [60, 62, 64, 60, 60, 62, 66, 60, 64, 65, 67, 67, 64, 65, 67, 67];
  await S.melodia(mal);
  S.pin('control', 'teclado/upper/pitch', 'secuenciador/voltageACE'); S.reloj(); S.m('secuenciador/clockRate', 5.5);
  const oir = async () => { S.boton('resetSequence'); S.boton('runForward'); const { x } = await S.graba(() => S.espera(6000)); S.boton('stop'); return S.tramos(x).map(Math.round).join(' '); };
  const r = { antes: await oir() };
  const v = S.pista().map(p => p.v);
  S.boton('resetSequence'); for (let i = 0; i < 6; i++) { S.boton('stepForward'); await S.espera(60); }
  await S.nota('upper', 64, { ms: 200 });
  S.m('secuenciador/palanca/abKey1', true); await S.espera(200);
  r['bajar la palanca no escribe'] = S.pista().every((p, i) => p.v === v[i]);
  S.boton('stepForward'); await S.espera(150); S.m('secuenciador/palanca/abKey1', false);
  r['pasos que cambian'] = S.pista().flatMap((p, i) => (p.v === v[i] ? [] : [i]));
  r.despues = await oir();
  return r;
});

await mide('capa', async () => {
  const { grabar } = await import('./assets/js/tutoriales/grabado.js');
  const r = {};
  const notas = [48, 55, 60, 63, 67, 63, 60, 55];
  grabar(S.sec, { graba: 'notas', n: 8, toca: Array.from({ length: 160 }, (_, i) => notas[i % 8]) }, 8.89);
  S.m('secuenciador/voltageA', 9.11); S.m('secuenciador/voltageB', 9); S.m('secuenciador/key1', 5);
  S.m('osc/1/sawtoothLevel', 0.85); S.m('osc/1/frequency', 4.8); S.m('lp/1/level', 7); S.m('env/1/signalLevel', 7); S.m('salida/1/level', 6); S.m('salida/1/power', true);
  S.pin('audio', 'osc/1/sineSaw', 'lp/1'); S.pin('audio', 'lp/1', 'env/1'); S.pin('audio', 'env/1', 'salida/1');
  S.pin('control', 'secuenciador/voltageA', 'osc/1/frequency'); S.pin('control', 'secuenciador/key1', 'env/1/key'); S.reloj(); S.m('secuenciador/clockRate', 8);
  S.m('joystick/left/rangeY', 5);
  for (const [corte, q] of [[4.5, 0], [4, 2], [4, 0]]) {
    S.m('lp/1/frequency', corte); S.m('lp/1/response', q);
    S.boton('resetSequence'); S.boton('runForward');
    const { x } = await S.graba(() => S.espera(3300)); S.boton('stop');
    r[`cerrado a ${corte}, resonancia ${q}: notas`] = S.tramos(x).map(Math.round).join(' '); r[`${corte}/${q}: niveles`] = S.niveles(x, 0.2).join(' ');
    r[`${corte}/${q}: armónicos de la 1ª`] = S.arm(x, 132, 6, 0.1, 0.3);
  }
  S.pin('control', 'joystick/left/y', 'secuenciador/voltageBDF'); S.pin('control', 'secuenciador/voltageB', 'lp/1/frequency');
  const antes = JSON.stringify(S.pista('A'));
  S.m('secuenciador/palanca/b', true); S.boton('resetSequence'); await S.espera(100); S.boton('runForward');
  const brillo = (x) => S.niveles(x, 0.41).join(' ') + ' | sexto armónico del do grave, dando pasos de melodía: ' + [0, 3.29].map(t => S.arm(x, 132, 6, t + 0.1, t + 0.3)[5]).join('/');
  const g = await S.graba(async () => { for (let t = 0; t < 6500; t += 20) { S.m('joystick/left/y', Math.sin(Math.PI * t / 6500)); await S.espera(20); } });
  S.boton('stop'); await S.espera(100); S.m('secuenciador/palanca/b', false);
  r['al grabar'] = brillo(g.x); r['la pista A, igual'] = JSON.stringify(S.pista('A')) === antes; r['B, voltios'] = Math.max(...S.pista('B').map(p => p.v)).toFixed(2);
  for (const d of [8, 7]) {
    S.m('secuenciador/clockRate', d); S.boton('resetSequence'); S.boton('runForward');
    const { x } = await S.graba(() => S.espera(7000)); S.boton('stop');
    r[`a ${d}`] = brillo(x); r[`a ${d}, notas`] = S.tramos(x).map(Math.round).join(' ');
  }
  return r;
});

await mide('vuelta', async () => {
  const r = {};
  await S.melodia([60, 62, 64, 60, 64, 65, 67, 67], 0);
  S.reloj(); S.m('secuenciador/clockRate', 6); S.pin('audio', 'secuenciador/key4', 'secuenciador/reset'); S.m('secuenciador/key4', 5);
  S.m('joystick/left/rangeY', 5); S.m('joystick/left/y', 1); S.pin('control', 'joystick/left/y', 'secuenciador/key');
  S.boton('resetSequence'); S.boton('runForward');
  r['sin marca'] = S.tramos((await S.graba(() => S.espera(4000))).x).map(Math.round).join(' '); S.boton('stop'); S.boton('resetSequence');
  for (let i = 0; i < 7; i++) { S.boton('stepForward'); await S.espera(60); }
  r['en el'] = S.sec.marcha.paso; S.m('secuenciador/palanca/key4', true); await S.espera(100);
  S.boton('stepForward'); await S.espera(200);
  r['al marcar, salta al'] = S.sec.marcha.paso; r.suena = S.hz((await S.graba(() => S.espera(300))).x);
  S.m('secuenciador/palanca/key4', false); await S.espera(100);
  for (const d of [6, 7, 8]) {
    S.m('secuenciador/clockRate', d); S.boton('runForward'); await S.espera(100);
    const { x } = await S.graba(() => S.espera(5000));
    r[`en bucle a ${d}`] = S.tramos(x).map(Math.round).join(' ');
    r[`a ${d}, cada tramo (s)`] = S.curva(x, 0.05).reduce((t, h) => { const u = t.at(-1); if (u && Math.abs(u[0] - h) < 6) u[1]++; else t.push([h, 1]); return t; }, []).map(([h, n]) => `${h}·${n}`).join(' ');
    S.boton('stop');
  }
  // Con la palanca aún abajo, ¿qué pasa si se arranca?
  S.boton('resetSequence'); S.m('secuenciador/palanca/key4', true); S.boton('runForward'); await S.espera(1500); r['con la palanca abajo, paso'] = S.sec.marcha.paso;
  return r;
});

await mide('relojes', async () => {
  const r = {};
  const escala = [48, 50, 52, 53, 55, 57, 59, 60];
  await S.melodia(Array.from({ length: 1023 }, (_, i) => escala[i % 8]));
  S.m('secuenciador/clockRate', 6); S.reloj(); S.boton('runForward'); await S.espera(1000);
  S.quita('audio', 'secuenciador/clock', 'secuenciador/clock'); await S.espera(100);
  const a = S.sec.marcha.paso; await S.espera(700); r['sin pin'] = [a, S.sec.marcha.paso];
  const ritmo = async (ms = 5000) => {
    // Por el sonido: el contador llega a la página a tirones
    const { x } = await S.graba(() => S.espera(ms));
    const t = [];
    let antes = null;
    S.curva(x, 0.02).forEach((h, i) => {
      const n = [0, 2, 4, 5, 7, 9, 11, 12].findIndex(k => Math.abs(1200 * Math.log2(h / 264) - 100 * k) < 35);
      if (n < 0 || n === antes) return;
      if (antes !== null) t.push(i * 20);
      antes = n;
    });
    const d = t.slice(1).map((v, i) => v - t[i]);
    return `${(t.length / ms * 1000).toFixed(2)} por segundo; entre uno y otro (ms): ${d.slice(0, 24).join(' ')}`;
  };
  S.m('osc/2/range', 'lo'); S.pin('audio', 'osc/2/triPulse', 'secuenciador/clock');
  for (const nivel of [0.7, 0.85, 1]) { S.m('osc/2/pulseLevel', nivel); S.m('osc/2/frequency', 7.5); await S.espera(400); r[`osc 2 (lo) a 7.5, pulso ${nivel}`] = await ritmo(3000); }
  for (const f of [7, 7.5, 8, 8.5, 9]) { S.m('osc/2/frequency', f); await S.espera(500); r[`osc 2 (lo) a ${f}`] = await ritmo(4000); }
  S.m('secuenciador/clockRate', 9); r['y Clock Rate a 9'] = await ritmo(2000);
  // Dos a la vez
  S.m('osc/3/range', 'lo'); S.pin('audio', 'osc/3/triPulse', 'secuenciador/clock');
  for (const [x, y, n] of [[8.2, 8, 0.85], [8.2, 7.8, 0.85], [8.2, 8.4, 0.85], [8.2, 8, 1]]) {
    S.m('osc/2/frequency', x); S.m('osc/3/frequency', y); S.m('osc/2/pulseLevel', n); S.m('osc/3/pulseLevel', n); await S.espera(500); r[`dos: ${x} y ${y}, a ${n}`] = await ritmo(6000);
  }
  S.quita('audio', 'osc/3/triPulse', 'secuenciador/clock'); S.quita('audio', 'osc/2/triPulse', 'secuenciador/clock');
  // El azar: su disparo sale por la matriz de control, y el reloj entra por la de sonido; en medio, el canal 2
  S.pin('control', 'azar/key', 'salida/2'); S.pin('audio', 'salida/2', 'secuenciador/clock');
  for (const [nivel, encendido, mean, varianza, tecla] of [[10, true, 1.5, -5, 5], [10, true, 1.5, 3, 5], [6, true, 1.5, 3, 5], [10, true, 0, 3, 5], [10, true, 3.5, 3, 5], [10, false, 1.5, 3, 5]]) {
    S.m('salida/2/level', nivel); S.m('salida/2/power', encendido); S.m('azar/mean', mean); S.m('azar/variance', varianza); S.m('azar/key', tecla); await S.espera(500);
    r[`azar: canal ${nivel} ${encendido}, mean ${mean}, variance ${varianza}`] = await ritmo(5000);
  }
  return r;
});

await mide('finales', async () => {
  const r = {};
  await S.melodia([60, 62, 64, 60, 64, 65, 67, 67], 0);
  const { marcar } = await import('./assets/js/tutoriales/grabado.js');
  marcar(S.sec, { marca: 4, en: 8 }); S.reloj(); S.m('secuenciador/clockRate', 7); S.m('secuenciador/key4', 5);
  for (const a of ['stop', 'reverse']) {
    S.pin('audio', 'secuenciador/key4', `secuenciador/${a}`); S.boton('stop'); S.boton('resetSequence'); S.boton('runForward'); await S.espera(3500);
    r[`la llave 4, a ${a}: paso y marcha`] = [S.sec.marcha.paso, S.sec.marcha.transporte]; S.quita('audio', 'secuenciador/key4', `secuenciador/${a}`);
  }
  // Un teclado de reloj, por el canal 2, como el azar
  S.quita('audio', 'secuenciador/clock', 'secuenciador/clock'); S.m('teclado/upper/gateLevel', 5); S.m('salida/2/level', 10);
  S.pin('control', 'teclado/upper/gate', 'salida/2'); S.pin('audio', 'salida/2', 'secuenciador/clock'); S.boton('stop'); S.boton('resetSequence'); S.boton('runForward'); await S.espera(400);
  r['pasos, tras cinco teclas'] = [S.sec.marcha.paso]; for (const n of [60, 62, 64, 65, 67]) { await S.nota('upper', n, { ms: 150 }); await S.espera(150); }
  r['pasos, tras cinco teclas'].push(S.sec.marcha.paso);
  return r;
});

await mide('afinar', async () => {
  const r = {};
  S.pin('audio', 'osc/1/triPulse', 'salida/1'); S.m('osc/1/triangleLevel', 0.85); S.m('osc/1/frequency', 5.425); S.m('salida/1/level', 6); S.m('salida/1/power', true);
  S.pin('control', 'teclado/upper/pitch', 'secuenciador/voltageACE'); S.pin('control', 'secuenciador/voltageA', 'osc/1/frequency'); S.reloj();
  S.m('secuenciador/clockRate', 7.5); S.m('secuenciador/palanca/abKey1', true); S.boton('runForward');
  const suena = async (n) => {
    S.on('upper', n); await S.espera(250); const { x } = await S.graba(() => S.espera(1600)); S.off('upper', n);
    const h = S.curva(x, 0.05).map((_, i) => S.hz(x, i * 0.05, (i + 1) * 0.05)); const [a, b] = [Math.min(...h), Math.max(...h)];
    const saltos = h.slice(1).filter((v, i) => Math.abs(S.cents(v, h[i])) > 8).length;
    return { hz: S.hz(x), baila: S.cents(b, a), saltos };
  };
  for (const [pitch, nivel] of [[9, 8.5], [9, 9], [8.95, 9], [8.91, 9], [8.89, 8.5], [8.88, 9.09], [8.89, 9.11], [8.89, 9.125]]) {
    if (S.sec.marcha.paso > 700) S.boton('resetSequence');
    S.m('teclado/upper/pitchSpread', pitch); S.m('secuenciador/voltageA', nivel); await S.espera(100);
    const o = {};
    for (const n of [36, 50, 60, 72, 78, 84, 96]) o[n] = await suena(n);
    r[`Pitch ${pitch}, nivel ${nivel}: bailan (cents/saltos)`] = Object.entries(o).map(([n, s]) => `${n}:${s.baila}/${s.saltos}`).join('  ');
    r[`   ${pitch}/${nivel}: octavas, cents de más sobre el do grave`] = [60, 72, 84, 96].map(n => S.cents(o[n].hz, o[36].hz) - (n - 36) * 100).map(c => c.toFixed(1)).join(' ');
  }
  return r;
});

if (errores.length) console.log('errores:', errores.slice(0, 5));
await cerrar();
