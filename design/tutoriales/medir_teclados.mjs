#!/usr/bin/env node
// Lo que dicen los tutoriales de los teclados, medido en el Synthi de verdad antes de escribirlo: hercios, decibelios,
// tiempos y cents, a la salida del canal 1. No comprueba nada: enseña números.
// Uso: node design/tutoriales/medir_teclados.mjs [trozo del nombre]
import { abrir } from './servir.mjs';
import { ponerOido } from './oido.mjs';

const { page, errores, cerrar } = await abrir({ ancho: 1440, alto: 810 });
const solo = process.argv[2];

await ponerOido(page);
await page.evaluate(() => { window.FABRICA = JSON.stringify(S.app._serializeCurrentState()); });

async function mide(nombre, fn) {
  if (solo && !nombre.includes(solo)) return;
  await page.evaluate(async () => { await S.app._applyPatch(JSON.parse(FABRICA)); await S.espera(400); });
  console.log(`\n— ${nombre}`);
  const r = await page.evaluate(fn);
  for (const [k, v] of Object.entries(r)) console.log(`   ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
}

await mide('altura', async () => {
  S.canal1();
  const r = {};
  await S.espera(300);
  r.sinPin = S.hz(await S.nota('upper', 60), 0.2);
  S.pin('control', 'teclado/upper/pitch', 'osc/1/frequency');
  await S.espera(200);
  r.antesDeTocar = 'con la última tocada: ' + S.hz((await S.graba(() => S.espera(300))).x);
  for (const n of [36, 48, 60, 64, 67, 72, 96]) r['nota ' + n] = S.hz(await S.nota('upper', n), 0.2);
  const x = await S.nota('upper', 60, { cola: 1500 });
  r.alSoltar = [S.hz(x, 0.2, 0.5), S.hz(x, 1.5, 2), S.db(S.rms(x, 0.2, 0.5)), S.db(S.rms(x, 1.5, 2))];
  S.m('osc/1/frequency', 4.8 + 0.625); await S.espera(200);
  r.unaOctavaArriba = S.hz(await S.nota('upper', 60), 0.2);
  S.m('osc/1/frequency', 4.8);
  S.on('upper', 60); S.on('upper', 72); await S.espera(100);
  r.dosTeclas = S.hz((await S.graba(() => S.espera(300))).x);
  S.off('upper', 72); await S.espera(100);
  r.quitandoLaAguda = S.hz((await S.graba(() => S.espera(300))).x);
  S.off('upper', 60);
  return r;
});

await mide('disparo', async () => {
  S.pin('audio', 'osc/1/sineSaw', 'env/1'); S.pin('audio', 'env/1', 'salida/1');
  S.voz(1); S.m('env/1/signalLevel', 7); S.m('salida/1/level', 7); S.m('salida/1/power', true);
  S.pin('control', 'teclado/upper/pitch', 'osc/1/frequency');
  const r = {};
  await S.espera(400);
  const una = async (que, opciones) => { const x = await S.nota('upper', 60, { ms: 600, cola: 1400, ...opciones }); r[que] = S.niveles(x, 0.1); };
  await una('sin pin');
  S.pin('control', 'teclado/upper/gate', 'env/1/key'); await S.espera(200);
  await una('con pin, Env. Control a 0');
  for (const g of [1, 1.3, 2, 5]) { S.m('teclado/upper/gateLevel', g); await S.espera(100); await una('Env. Control a ' + g); }
  for (const rel of [4, 5, 6, 7]) { S.m('env/1/release', rel); await S.espera(100); await una('release ' + rel, { cola: 2400 }); }
  S.m('env/1/release', 3);
  S.m('env/1/attack', 6); await una('attack 6', { ms: 1500 });
  S.m('env/1/attack', 7); await una('attack 7', { ms: 2500 });
  S.m('env/1/attack', 0); S.m('env/1/sustain', 0); await una('sustain 0', { ms: 1500 });
  return r;
});

await mide('pulsacion', async () => {
  S.pin('audio', 'osc/1/sineSaw', 'env/1'); S.pin('audio', 'env/1', 'salida/1');
  S.voz(1); S.m('env/1/signalLevel', 7); S.m('salida/1/level', 5); S.m('salida/1/power', true);
  S.pin('control', 'teclado/upper/pitch', 'osc/1/frequency');
  S.pin('control', 'teclado/upper/gate', 'env/1/key'); S.m('teclado/upper/gateLevel', 5);
  S.pin('control', 'teclado/upper/velocity', 'salida/1/level');
  const r = {};
  await S.espera(400);
  for (const k of [0, 1, 1.5, 2, 3, 5, -2]) {
    S.m('teclado/upper/velocityLevel', k); await S.espera(100);
    const o = [];
    for (const v of [10, 40, 64, 90, 120, 127]) { o.push(S.db(S.rms(await S.nota('upper', 60, { v, ms: 500 }), 0.25, 0.48))); await S.espera(250); }
    r['Velocity ' + k + ' · fuerza 10 40 64 90 120 127 (dB)'] = o;
  }
  return r;
});

await mide('filtro', async () => {
  S.pin('audio', 'osc/1/sineSaw', 'lp/1'); S.pin('audio', 'lp/1', 'env/1'); S.pin('audio', 'env/1', 'salida/1');
  S.voz(1); S.m('osc/1/sineLevel', 0); S.m('osc/1/sawtoothLevel', 6); S.m('lp/1/level', 7);
  S.m('env/1/signalLevel', 7); S.m('salida/1/level', 7); S.m('salida/1/power', true);
  S.pin('control', 'teclado/upper/pitch', 'osc/1/frequency');
  S.pin('control', 'teclado/upper/gate', 'env/1/key'); S.m('teclado/upper/gateLevel', 5);
  S.pin('control', 'teclado/upper/velocity', 'lp/1/frequency');
  const r = {};
  await S.espera(400);
  const armonicos = (x) => { // Goertzel de los 8 primeros
    const y = x.subarray(Math.round(0.25 * S.sr), Math.round(0.25 * S.sr) + 9600), f0 = S.f0;
    return Array.from({ length: 8 }, (_, h) => { let a = 0, b = 0; for (let i = 0; i < y.length; i++) { const w = 2 * Math.PI * f0 * (h + 1) * i / S.sr, k = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / y.length); a += y[i] * k * Math.cos(w); b += y[i] * k * Math.sin(w); } return S.db(4 * Math.hypot(a, b) / y.length); });
  };
  S.f0 = 262.7;
  for (const [corte, k] of [[5, 0], [4, 2], [5, 2], [5, 3], [4, 3], [5, 5]]) {
    S.m('lp/1/frequency', corte); S.m('teclado/upper/velocityLevel', k); await S.espera(100);
    for (const v of [20, 64, 110]) { r[`corte ${corte}, Velocity ${k}, fuerza ${v}`] = armonicos(await S.nota('upper', 60, { v, ms: 600 })); await S.espera(250); }
  }
  return r;
});

await mide('ligar', async () => {
  S.pin('audio', 'osc/1/sineSaw', 'env/1'); S.pin('audio', 'env/1', 'salida/1');
  S.voz(1); S.m('env/1/signalLevel', 7); S.m('salida/1/level', 7); S.m('salida/1/power', true);
  S.m('env/1/sustain', 4.8); S.m('env/1/decay', 5);
  S.pin('control', 'teclado/upper/pitch', 'osc/1/frequency');
  S.pin('control', 'teclado/upper/gate', 'env/1/key'); S.m('teclado/upper/gateLevel', 5);
  const r = {};
  await S.espera(300);
  const ligadas = async () => (await S.graba(async () => {
    let antes = null;
    for (const n of [60, 64, 67, 72, 67, 64, 60]) { S.on('upper', n); if (antes) S.off('upper', antes); antes = n; await S.espera(500); }
    S.off('upper', antes); await S.espera(300);
  })).x;
  for (const s of [0, 1]) { S.m('teclado/upper/retrigger', s); await S.espera(100); r['retrigger ' + s] = S.niveles(await ligadas(), 0.1); }
  return r;
});

await mide('deslizar', async () => {
  S.canal1();
  S.pin('control', 'teclado/upper/pitch', 'slew/1'); S.pin('control', 'slew/1', 'osc/1/frequency');
  const r = {};
  await S.espera(300);
  for (const rate of [0, 5, 7, 8, 8.5, 9, 9.2, 9.4]) {
    S.m('slew/1/rate', rate); await S.nota('upper', 48, { cola: 3000 });
    r['rate ' + rate + ' · do a do agudo, cada 0,1 s'] = S.curva(await S.nota('upper', 72, { ms: 2500 }), 0.1).join(' ');
  }
  S.pin('control', 'teclado/upper/velocity', 'slew/1/rate');
  for (const [rate, k] of [[8, -1], [8, 1], [8, 0.8], [7, 2]]) for (const v of [20, 110]) {
    S.m('slew/1/rate', rate); S.m('teclado/upper/velocityLevel', k); await S.espera(100);
    await S.nota('upper', 48, { v: 64, cola: 2500 });
    r[`rate ${rate}, Velocity ${k}, fuerza ${v}`] = S.curva(await S.nota('upper', 72, { ms: 2500, v }), 0.1).join(' ');
  }
  return r;
});

await mide('afinar', async () => {
  S.canal1();
  S.pin('control', 'teclado/upper/pitch', 'osc/1/frequency');
  const r = {};
  await S.espera(300);
  const cents = (a, b) => +(1200 * Math.log2(a / b)).toFixed(1);
  const doses = async () => { const h = []; for (const n of [36, 48, 60, 72, 96]) h.push(S.hz(await S.nota('upper', n, { ms: 700 }), 0.2)); return h; };
  for (const p of [8, 8.5, 8.9, 8.95, 9, 9.05, 9.1, 9.5, 10]) {
    S.m('teclado/upper/pitchSpread', p); await S.espera(100);
    const h = await doses();
    r['Pitch ' + p + ' · cents de cada do sobre el más grave'] = h.map(x => cents(x, h[0]));
  }
  S.m('teclado/upper/pitchSpread', 4.5); await S.espera(100);
  const h = []; for (const n of [60, 61, 72]) h.push(S.hz(await S.nota('upper', n, { ms: 700 }), 0.2));
  r['Pitch 4,5: un semitono y una octava, en cents'] = [cents(h[1], h[0]), cents(h[2], h[0])];
  // Los osciladores entre sí: con el mismo número en el dial, y a dos octavas
  S.m('osc/1/sineLevel', 0); S.pin('audio', 'osc/2/sineSaw', 'salida/1'); S.voz(2);
  for (const d of [4.8, 6.05]) { S.m('osc/2/frequency', d); await S.espera(200); r['oscilador 2, dial ' + d] = S.hz((await S.graba(() => S.espera(900))).x); }
  return r;
});
await mide('unísono', async () => {
  const r = {};
  S.voz(1); S.voz(2);
  S.m('salida/1/level', 7); S.m('salida/1/power', true);
  S.pin('control', 'teclado/upper/pitch', 'osc/1/frequency'); S.pin('control', 'teclado/lower/pitch', 'osc/2/frequency');
  const hz = async (n, lado, nota) => {
    S.pin('audio', `osc/${n}/sineSaw`, 'salida/1'); S.on(lado, nota); await S.espera(250);
    const x = (await S.graba(() => S.espera(900))).x;
    S.off(lado, nota); S.quita('audio', `osc/${n}/sineSaw`, 'salida/1');
    return S.hz(x);
  };
  for (const nota of [36, 48, 60, 72, 96]) r['oscilador 1, tecla ' + nota] = await hz(1, 'upper', nota);
  for (const d of [4.77, 4.78, 4.79, 4.8]) { S.m('osc/2/frequency', d); await S.espera(100); r['oscilador 2, dial ' + d + ', teclas 36 y 72'] = [await hz(2, 'lower', 36), await hz(2, 'lower', 72)]; }
  S.m('osc/2/frequency', 4.785);
  for (const p of [8.95, 8.98, 9, 9.02, 9.05]) { S.m('teclado/lower/pitchSpread', p); await S.espera(100); r['Pitch de abajo ' + p + ', tecla 72'] = await hz(2, 'lower', 72); }
  return r;
});

await mide('faders logarítmicos', async () => {
  localStorage.setItem('synthigme-fader-linear-response', 'false');
  S.canal1();
  S.pin('control', 'teclado/upper/velocity', 'salida/1/level');
  const r = {};
  for (const nivel of [6, 7, 8]) for (const k of [2, -2]) {
    S.m('salida/1/level', nivel); S.m('teclado/upper/velocityLevel', k); await S.espera(100);
    const o = [];
    for (const v of [25, 64, 106]) { o.push(S.db(S.rms(await S.nota('upper', 60, { v, ms: 500 }), 0.3, 0.48))); await S.espera(200); }
    r[`fader ${nivel}, Velocity ${k}, fuerza 25 64 106 (dB)`] = o;
  }
  localStorage.removeItem('synthigme-fader-linear-response');
  return r;
});
const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
if (suyos.length) console.log('ERRORES', suyos.slice(0, 5));
await cerrar();
