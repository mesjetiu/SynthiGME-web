#!/usr/bin/env node
// Lo que dicen los tutoriales de los filtros, medido en el Synthi de verdad antes de escribirlo: armónicos en decibelios,
// frecuencias y niveles, a la salida del canal 1. No comprueba nada: enseña números.
// Uso: node design/tutoriales/medir_filtros.mjs [trozo del nombre]
import { abrir } from './servir.mjs';
import { ponerOido } from './oido.mjs';

const { page, errores, cerrar } = await abrir({ ancho: 1440, alto: 810 });
const solo = process.argv[2];

await ponerOido(page);
await page.evaluate(() => { window.FABRICA = JSON.stringify(S.app._serializeCurrentState()); });

async function mide(nombre, fn) {
  if (solo && !nombre.includes(solo)) return;
  await page.evaluate(async () => {
    await S.app._applyPatch(JSON.parse(FABRICA));
    S.m('salida/1/level', 6); S.m('salida/1/power', true);
    await S.espera(400);
  });
  console.log(`\n— ${nombre}`);
  const r = await page.evaluate(fn);
  for (const [k, v] of Object.entries(r)) console.log(`   ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
}

await mide('quitar graves', async () => {
  const r = {};
  S.m('osc/1/sawtoothLevel', 0.9);
  S.pin('audio', 'osc/1/sineSaw', 'hp/1'); S.pin('audio', 'hp/1', 'salida/1');
  for (const nivel of [6, 7]) for (const f of [2, 4, 4.5, 5, 5.3, 5.6, 5.9, 6.2, 6.5]) {
    S.m('hp/1/level', nivel); S.m('hp/1/frequency', f); await S.espera(250);
    const { x } = await S.graba(() => S.espera(500));
    r[`nivel ${nivel}, frecuencia ${f}: armónicos 1 a 10`] = [S.en(x, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => n * 250)).map(Math.round), 'rms', S.db(S.rms(x))];
  }
  S.quita('audio', 'hp/1', 'salida/1'); S.pin('audio', 'hp/1', 'lp/1'); S.pin('audio', 'lp/1', 'salida/1');
  S.m('hp/1/level', 6);
  for (const nivel of [4, 5, 6]) for (const [h, l] of [[5.6, 10], [5.6, 6], [5.6, 5.5], [5.6, 5.2], [5.3, 5.2]]) {
    S.m('lp/1/level', nivel); S.m('hp/1/frequency', h); S.m('lp/1/frequency', l); await S.espera(250);
    const { x } = await S.graba(() => S.espera(500));
    r[`banda: nivel lp ${nivel}, hp ${h}, lp ${l}`] = [S.en(x, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => n * 250)).map(Math.round), 'rms', S.db(S.rms(x))];
  }
  // La banda se queda en muy poco: lo que hace falta subir para oírla
  S.m('hp/1/level', 7);
  for (const nivel of [7, 8, 9, 10]) for (const [h, l] of [[5.3, 10], [5.3, 5.4], [5, 5.2]]) {
    S.m('lp/1/level', nivel); S.m('hp/1/frequency', h); S.m('lp/1/frequency', l); await S.espera(250);
    const { x } = await S.graba(() => S.espera(500));
    r[`banda alta: nivel lp ${nivel}, hp ${h}, lp ${l}`] = [S.en(x, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => n * 250)).map(Math.round), 'rms', S.db(S.rms(x))];
  }
  return r;
});

await mide('resonancia', async () => {
  const r = {};
  S.m('osc/1/sawtoothLevel', 0.9);
  S.m('osc/1/frequency', 5.375); // una octava por debajo de 250
  S.pin('audio', 'osc/1/sineSaw', 'lp/1'); S.pin('audio', 'lp/1', 'salida/1');
  S.m('lp/1/level', 6);
  const f0 = 125;
  for (const f of [4.6, 5]) for (const q of [0, 1, 2, 2.5, 2.8, 3, 3.2, 4, 6]) {
    S.m('lp/1/frequency', f); S.m('lp/1/response', q); await S.espera(400);
    r[`frecuencia ${f}, Response ${q}`] = await S.armonicos(f0, 12);
  }
  // Solo, sin nada que entre
  S.quita('audio', 'osc/1/sineSaw', 'lp/1');
  for (const q of [2.5, 2.9, 3, 3.1, 3.2, 3.4, 4, 5, 7, 10]) {
    S.m('lp/1/frequency', 5); S.m('lp/1/response', 0); await S.espera(300); S.m('lp/1/response', q); await S.espera(1500);
    const { x } = await S.graba(() => S.espera(600));
    const h = S.hz(x);
    r[`sin entrada, Response ${q}`] = [S.db(S.rms(x)), h, S.en(x, [1, 2, 3, 4].map(n => n * h))];
  }
  S.m('lp/1/response', 5);
  for (const f of [2, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7]) {
    S.m('lp/1/frequency', f); await S.espera(500);
    const { x } = await S.graba(() => S.espera(500));
    r[`oscilando, frecuencia ${f}`] = [S.hz(x), S.db(S.rms(x))];
  }
  S.m('lp/1/frequency', 4); S.pin('control', 'teclado/upper/pitch', 'lp/1/frequency');
  const h = [];
  for (const n of [36, 48, 60, 67, 72, 96]) h.push(S.hz(await S.nota('upper', n, { ms: 800 }), 0.4));
  r['con el teclado, a 4: teclas 36 48 60 67 72 96'] = [h, 'cents sobre la primera', h.map(v => S.cents(v, h[0]))];
  return r;
});

await mide('armónicos uno a uno', async () => {
  const r = {};
  S.pin('audio', 'osc/1/sineSaw', 'lp/1'); S.pin('audio', 'osc/1/triPulse', 'lp/1'); S.pin('audio', 'lp/1', 'salida/1');
  const dial = 5.375, f0 = 125;
  S.m('osc/1/frequency', dial);
  for (const [onda, nivel] of [['sawtoothLevel', 0.6], ['pulseLevel', 0.6]]) {
    S.m('osc/1/sawtoothLevel', 0); S.m('osc/1/pulseLevel', 0); S.m(`osc/1/${onda}`, nivel); S.m('lp/1/level', 6);
    for (const q of [2.8, 3, 3.05]) for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const f = 5 + Math.log2(n * f0 / 1000) / 2.4;
      S.m('lp/1/response', q); S.m('lp/1/frequency', f); await S.espera(500);
      r[`${onda} ${nivel}, Response ${q}, filtro en el armónico ${n} (${f.toFixed(2)})`] = await S.armonicos(f0, 10);
    }
  }
  return r;
});

await mide('ruido', async () => {
  const r = {};
  S.pin('audio', 'ruido/1', 'lp/1'); S.pin('audio', 'lp/1', 'salida/1');
  S.m('ruido/1/level', 7); S.m('lp/1/level', 6);
  // De los cruces por cero de dos segundos: la nota y cuánto se desparrama (cents, del 25 al 75 %)
  const nota = async (ms = 2500) => {
    const { x } = await S.graba(() => S.espera(ms));
    const h = Array.from({ length: Math.floor(ms / 100) - 1 }, (_, i) => S.hz(x, i * 0.1, (i + 1) * 0.1)).sort((a, b) => a - b);
    const q = (p) => h[Math.floor(p * (h.length - 1))];
    const f = q(0.5), octavas = [f / 4, f / 2, f / 1.2, f, f * 1.2, f * 2, f * 4];
    return { hz: f, desparrama: S.cents(q(0.75), q(0.25)), db: S.db(S.rms(x)), pico: S.db(Math.max(...x)), espectro: S.en(x, octavas).map(Math.round) };
  };
  for (const [nivel, f] of [[7, 5]]) for (const q of [0, 2, 2.8, 3, 3.1, 3.2, 3.4, 3.7, 4, 5]) {
    S.m('ruido/1/level', nivel); S.m('lp/1/frequency', f); S.m('lp/1/response', q); await S.espera(600);
    r[`ruido ${nivel}, frecuencia ${f}, Response ${q}`] = await nota();
  }
  S.m('lp/1/response', 3.2); S.m('lp/1/frequency', 4); S.pin('control', 'teclado/upper/pitch', 'lp/1/frequency');
  for (const q of [3, 3.2, 3.6]) {
    S.m('lp/1/response', q);
    const h = [];
    for (const n of [60, 64, 67, 72]) { S.on('upper', n); await S.espera(400); h.push((await nota(1500)).hz); S.off('upper', n); }
    r[`con el teclado, Response ${q}: do, mi, sol, do`] = [h, h.map(v => S.cents(v, h[0]))];
  }
  return r;
});

await mide('banco de octavas', async () => {
  const r = {};
  S.m('osc/1/frequency', 5.375); S.m('osc/1/sawtoothLevel', 0.9);
  S.pin('audio', 'osc/1/sineSaw', 'octava'); S.pin('audio', 'octava', 'salida/1');
  const f0 = 125, ver = [1, 2, 3, 4, 5, 6, 8, 12, 16, 24, 32, 48, 64].map(n => n * f0);
  const mira = async (que, v) => {
    v.forEach((n, i) => S.m(`octava/${i + 1}`, n)); await S.espera(300);
    const { x } = await S.graba(() => S.espera(600));
    r[que] = [S.en(x, ver).map(Math.round), 'rms', S.db(S.rms(x))];
  };
  r['armónicos'] = ver.map(f => f / f0);
  S.pin('audio', 'osc/1/sineSaw', 'salida/1'); S.quita('audio', 'octava', 'salida/1'); await mira('sin banco', Array(8).fill(10));
  S.quita('audio', 'osc/1/sineSaw', 'salida/1'); S.pin('audio', 'octava', 'salida/1');
  await mira('todo a 10', Array(8).fill(10));
  for (const n of [1, 2, 3]) await mira(`sin la ${n}`, Array.from({ length: 8 }, (_, i) => (i + 1 === n ? 0 : 10)));
  await mira('todo a 5', Array(8).fill(5));
  await mira('todo a 0', Array(8).fill(0));
  await mira('sin las tres primeras', [0, 0, 0, 10, 10, 10, 10, 10]);
  await mira('solo la 5 y la 6', [0, 0, 0, 0, 10, 10, 0, 0]);
  await mira('teléfono: 4, 5 y 6', [0, 0, 0, 10, 10, 10, 0, 0]);
  await mira('u: 3', [0, 0, 10, 0, 0, 0, 0, 0]);
  await mira('o: 4', [0, 0, 0, 10, 0, 0, 0, 0]);
  await mira('a: 5', [0, 0, 0, 0, 10, 0, 0, 0]);
  await mira('i: 3 y 6 y 7', [0, 0, 10, 0, 0, 10, 10, 0]);
  S.m('osc/1/sawtoothLevel', 0); S.m('osc/1/sineLevel', 0.9); S.m('osc/1/frequency', 6);
  const seno = async (que, v) => { v.forEach((n, i) => S.m(`octava/${i + 1}`, n)); await S.espera(300); r[que] = await S.armonicos(250, 6); };
  await seno('seno de 250, todo a 10', Array(8).fill(10));
  await seno('seno de 250, sin las tres primeras', [0, 0, 0, 10, 10, 10, 10, 10]);
  await seno('seno de 250, solo la 3', [0, 0, 10, 0, 0, 0, 0, 0]);
  return r;
});

const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
if (suyos.length) console.log('ERRORES', suyos.slice(0, 5));
await cerrar();
