#!/usr/bin/env node
// Lo que dicen los tutoriales del control por voltaje, medido en el Synthi de verdad antes de escribirlo: cuánto se mueve
// un filtro (lo brillante que suena) y cuánto sube y baja el volumen. No comprueba nada: enseña números.
// Uso: node design/tutoriales/medir_control.mjs [trozo del nombre]
import { abrir } from './servir.mjs';
import { ponerOido } from './oido.mjs';

const { page, errores, cerrar } = await abrir({ ancho: 1440, alto: 810 });
const solo = process.argv[2];

await ponerOido(page);
await page.evaluate(() => {
  window.FABRICA = JSON.stringify(S.app._serializeCurrentState());
  /** El vaivén del nivel: lo más y lo menos, en dB, y las veces por segundo que cruza el medio subiendo. */
  S.vaiven = async (ms = 3000, paso = 0.02) => {
    const { x } = await S.graba(() => S.espera(ms));
    const v = S.niveles(x, paso).slice(5, -5).filter(Number.isFinite);
    const [mas, menos] = [Math.max(...v), Math.min(...v)];
    const medio = (Math.max(mas, -60) + Math.max(menos, -60)) / 2;
    const cruces = v.map((n, i) => i && v[i - 1] < medio && n >= medio ? i : 0).filter(Boolean);
    const porSegundo = cruces.length > 1 ? +((cruces.length - 1) / ((cruces.at(-1) - cruces[0]) * paso)).toFixed(2) : 0;
    return `de ${menos} a ${mas} dB, ${porSegundo} por segundo`;
  };
  /** Lo brillante: lo que cambia de una muestra a otra, respecto a lo fuerte que suena. */
  S.brillo = async (ms = 1000, paso = 0.1) => {
    const { x } = await S.graba(() => S.espera(ms));
    const d = x.map((v, i) => i ? v - x[i - 1] : 0);
    const [a, b] = [S.niveles(x, paso), S.niveles(d, paso)];
    return `nivel ${a.join(' ')} | brillo ${b.map((v, i) => v - a[i]).join(' ')}`;
  };
});

async function mide(nombre, fn) {
  if (solo && !nombre.includes(solo)) return;
  await page.evaluate(async () => {
    await S.app._applyPatch(JSON.parse(FABRICA));
    S.m('salida/1/level', 6); S.m('salida/1/power', true); S.m('osc/10/range', 'lo');
    await S.espera(400);
  });
  console.log(`\n— ${nombre}`);
  const r = await page.evaluate(fn);
  for (const [k, v] of Object.entries(r)) console.log(`   ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
}

await mide('filtro', async () => {
  const r = {};
  S.m('osc/1/sawtoothLevel', 0.85); S.m('osc/1/frequency', 5.375); S.m('lp/1/response', 2); S.m('lp/1/level', 7);
  S.pin('audio', 'osc/1/sineSaw', 'lp/1'); S.pin('audio', 'lp/1', 'salida/1');
  for (const f of [3, 4, 5, 6, 7, 8]) { S.m('lp/1/frequency', f); await S.espera(300); r[`a mano en ${f}`] = await S.brillo(300); }
  S.pin('control', 'osc/10/triPulse', 'lp/1/frequency');
  for (const f of [5, 5.5, 6]) { S.m('osc/10/frequency', f); await S.espera(300); S.m('osc/10/triangleLevel', 0.7); r[`el lento en ${f}, con el filtro en 5`] = (S.m('lp/1/frequency', 5), await S.brillo(6000, 0.2)); }
  for (const t of [0.3, 0.5, 0.7, 0.85, 1]) { S.m('osc/10/triangleLevel', t); await S.espera(300); r[`triángulo ${t}`] = await S.brillo(4000, 0.2); }
  S.m('osc/10/triangleLevel', 0.7);
  for (const f of [3, 4, 7]) { S.m('lp/1/frequency', f); await S.espera(300); r[`triángulo 0.7, filtro en ${f}`] = await S.brillo(4000, 0.2); }
  S.m('lp/1/frequency', 5); S.m('osc/10/triangleLevel', 0);
  for (const p of [0.5, 0.7, 0.85]) { S.m('osc/10/pulseLevel', p); await S.espera(300); r[`pulso ${p}`] = await S.brillo(4000, 0.2); }
  return r;
});

await mide('tremolo', async () => {
  const r = {};
  S.m('osc/1/sineLevel', 0.9); S.pin('audio', 'osc/1/sineSaw', 'salida/1');
  r['sin pin'] = await S.vaiven(800);
  S.pin('control', 'osc/10/sineSaw', 'salida/1/level');
  for (const f of [7, 7.5, 8, 8.4]) { S.m('osc/10/frequency', f); S.m('osc/10/sineLevel', 0.5); await S.espera(300); r[`el lento en ${f}`] = await S.vaiven(); }
  S.m('osc/10/frequency', 8);
  for (const s of [0.25, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) { S.m('osc/10/sineLevel', s); await S.espera(300); r[`seno ${s}`] = await S.vaiven(); }
  for (const n of [4, 8]) { S.m('salida/1/level', n); S.m('osc/10/sineLevel', 0.6); await S.espera(300); r[`seno 0.6, canal en ${n}`] = await S.vaiven(); }
  S.m('salida/1/level', 6); S.m('osc/10/sineLevel', 0.6);
  for (const f of [5, 5.5, 6, 6.4]) { S.m('osc/10/frequency', f); await S.espera(300); r[`despacio, ${f}`] = await S.vaiven(6000); }
  S.quita('control', 'osc/10/sineSaw', 'salida/1/level'); S.pin('control', 'osc/10/triPulse', 'salida/1/level'); S.m('osc/10/frequency', 7);
  for (const p of [0.5, 0.7, 0.8, 0.9, 1]) { S.m('osc/10/pulseLevel', p); await S.espera(300); r[`pulso ${p}`] = await S.vaiven(3000); }
  return r;
});

await mide('como en el tutorial', async () => {
  const r = {};
  S.m('osc/1/sawtoothLevel', 0.85); S.m('osc/1/frequency', 5.375); S.m('lp/1/response', 2); S.m('lp/1/level', 8.5); S.m('lp/1/frequency', 5);
  S.pin('audio', 'osc/1/sineSaw', 'lp/1'); S.pin('audio', 'lp/1', 'salida/1');
  S.pin('control', 'osc/10/triPulse', 'lp/1/frequency'); S.m('osc/10/frequency', 6); S.m('osc/10/triangleLevel', 0.88);
  for (const f of [3, 3.5, 4, 5, 6, 7]) { S.m('lp/1/frequency', f); await S.espera(300); r[`triángulo 0.88, filtro en ${f}`] = await S.brillo(3600, 0.2); }
  // ¿Arriba en la pantalla es más claro? Lo que entra en el osciloscopio, a la vez que se oye el filtro
  S.m('lp/1/frequency', 5); S.pin('control', 'osc/10/triPulse', 'osciloscopio/Y'); await S.espera(500);
  let v; const g = S.graba(() => S.espera(3000), S.app.oscilloscope.inputY).then(o => (v = o.x));
  const { x } = await S.graba(() => S.espera(3000)); await g;
  const d = x.map((n, i) => i ? n - x[i - 1] : 0);
  const [a, b] = [S.niveles(x, 0.2), S.niveles(d, 0.2)];
  const media = (k) => { const t = v.subarray(k * 0.2 * S.sr, (k + 1) * 0.2 * S.sr); return t.reduce((q, n) => q + n, 0) / t.length; };
  r['brillo / voltaje'] = a.map((n, k) => `${b[k] - n}/${media(k).toFixed(2)}`).join(' ');
  return r;
});

// Es azar: cada vez salen otros números. Lo que vale es entre cuáles van
await mide('azar', async () => {
  const r = {};
  S.m('osc/1/triangleLevel', 0.9); S.m('osc/1/frequency', 6.6); S.pin('audio', 'osc/1/triPulse', 'salida/1');
  S.m('azar/mean', 0); S.m('azar/variance', -5); S.m('azar/voltage1', 0);
  const oye = async (ms = 10000) => {
    await S.espera(400);
    const { x } = await S.graba(() => S.espera(ms));
    const hz = S.curva(x, 0.025).filter(Boolean);
    const cambios = hz.flatMap((h, i) => (i && Math.abs(1200 * Math.log2(h / hz[i - 1])) > 8 ? [i] : [])).filter((n, i, a) => !i || n - a[i - 1] > 1);
    const largos = cambios.slice(1).map((n, i) => (n - cambios[i]) * 0.025).sort((a, b) => a - b);
    const orden = [...hz].sort((a, b) => a - b);
    return `de ${orden[0]} a ${orden.at(-1)} Hz (${(12 * Math.log2(orden.at(-1) / orden[0])).toFixed(1)} semitonos), ${(cambios.length / ms * 1000).toFixed(1)} saltos/s, notas de ${largos[0]?.toFixed(2)} a ${largos.at(-1)?.toFixed(2)} s, en medio ${largos[largos.length >> 1]?.toFixed(2)}`;
  };
  r['sin pin'] = await oye(1500);
  S.pin('control', 'azar/voltage1', 'osc/1/frequency');
  for (const v of [10, 7, 5]) { S.m('azar/voltage1', v); r[`voltage1 ${v}`] = await oye(); }
  S.m('azar/voltage1', 7);
  for (const m of [-1, 1, 1.5, 2, 3]) { S.m('azar/mean', m); r[`mean ${m}`] = await oye(); }
  for (const m of [0, 1]) for (const v of [-3, -1, 1, 3, 5]) { S.m('azar/mean', m); S.m('azar/variance', v); r[`mean ${m}, variance ${v}`] = await oye(); }
  S.m('azar/variance', -2);
  for (const m of [2.5]) for (const v of [3, 2, 1.5]) { S.m('azar/mean', m); S.m('azar/voltage1', v); r[`temblor: mean ${m}, voltage1 ${v}`] = await oye(5000); }
  return r;
});

await mide('joystick', async () => {
  const r = {};
  S.m('osc/1/sawtoothLevel', 0.85); S.m('osc/1/frequency', 5.375); S.m('lp/1/response', 2); S.m('lp/1/level', 8.5); S.m('lp/1/frequency', 5);
  S.pin('audio', 'osc/1/sineSaw', 'lp/1'); S.pin('audio', 'lp/1', 'salida/1');
  const pon = async (eje, v) => { S.m(`joystick/left/${eje}`, v); await S.espera(400); };
  const suena = async () => { const { x } = await S.graba(() => S.espera(500)); return `${S.hz(x)} Hz, ${S.niveles(x, 0.4)[0]} dB, armónicos ${S.arm(x, S.hz(x), 8).join(' ')}`; };
  r['sin pin'] = await suena();
  S.pin('control', 'joystick/left/y', 'osc/1/frequency');
  for (const g of [10, 5, 2.5, 1.25]) { S.m('joystick/left/rangeY', g); for (const y of [-1, -0.2, 0, 0.2, 1]) { await pon('y', y); r[`altura, margen ${g}, en ${y}`] = await suena(); } }
  await pon('y', 0); S.pin('control', 'joystick/left/x', 'lp/1/frequency');
  for (const g of [10, 5, 3, 2]) { S.m('joystick/left/rangeX', g); for (const x of [-1, -0.5, 0, 0.5, 1]) { await pon('x', x); r[`filtro, margen ${g}, en ${x}`] = await suena(); } }
  return r;
});

// Por la izquierda y por la derecha, que son las dos primeras salidas de verdad: ahí va de serie el panorama de los ocho canales
await mide('salida', async () => {
  const r = {};
  const lados = async () => {
    const [x, y] = await Promise.all([0, 1].map(async i => (await S.graba(() => S.espera(700), S.app.engine.masterGains[i])).x));
    const uno = (z) => { const d = z.map((v, i) => i ? v - z[i - 1] : 0); const n = S.db(S.rms(z, 0.1)); return `${n} dB, claro ${(S.db(S.rms(d, 0.1)) - n).toFixed(1)}`; };
    return `izquierda ${uno(x)} | derecha ${uno(y)}`;
  };
  const pon = async (que, v) => { S.m(que, v); await S.espera(900); return lados(); };
  S.m('osc/1/sawtoothLevel', 0.85); S.m('osc/1/frequency', 5.375); S.pin('audio', 'osc/1/sineSaw', 'salida/1'); S.m('salida/1/power', true);
  for (const v of [0, 3, 4, 6, 8, 10]) r[`nivel ${v}`] = await pon('salida/1/level', v);
  S.m('salida/1/level', 6);
  for (const v of [-1, -0.8, -0.6, -0.4, 0, 0.6, 1]) r[`pan ${v}`] = await pon('salida/1/pan', v);
  S.m('salida/1/pan', 0);
  for (const v of [-5, -4, -3, 0, 3, 4, 5]) r[`filtro ${v}`] = await pon('salida/1/filter', v);
  S.m('salida/1/filter', 0); S.m('salida/1/power', false);
  S.m('osc/2/triangleLevel', 0.85); S.m('osc/2/frequency', 6.8); S.pin('audio', 'osc/2/triPulse', 'salida/2'); S.m('salida/2/power', true);
  for (const v of [4, 6]) r[`el 2, nivel ${v}`] = await pon('salida/2/level', v);
  S.m('salida/1/power', true); S.m('salida/1/pan', -1); r['repartidos'] = await pon('salida/2/pan', 1);
  return r;
});

// La cola de un golpe corto: cada 0,1 s, lo que suena, y cuánto tarda en bajar 20 y 40 dB desde lo más fuerte
await mide('muelle', async () => {
  const { pulsados } = await import('./assets/js/core/pulsados.js');
  const r = {};
  const golpe = async (cola = 3000) => {
    const { x } = await S.graba(async () => { pulsados.pulsar('gate/1', true); await S.espera(150); pulsados.soltar('gate/1'); await S.espera(cola); });
    const n = S.niveles(x, 0.05);
    const mas = Math.max(...n);
    const donde = n.indexOf(mas);
    const baja = (db) => { const i = n.findLastIndex(v => v > mas - db); return ((i - donde) * 0.05).toFixed(2); };
    return `pico ${mas} dB; baja 20 en ${baja(20)} s, 40 en ${baja(40)} s | ${n.filter((_, i) => i % 4 === 0).join(' ')}`;
  };
  const con = async (que, v) => { S.m(que, v); await S.espera(400); return golpe(); };
  S.m('osc/1/sawtoothLevel', 0.85); S.m('osc/1/frequency', 6);
  for (const [k, v] of Object.entries({ mode: 2, delay: 0, attack: 0, decay: 4.5, sustain: 0, release: 4.5, signalLevel: 8 })) S.m(`env/1/${k}`, v);
  S.pin('audio', 'osc/1/sineSaw', 'env/1'); S.pin('audio', 'env/1', 'salida/1');
  for (const v of [3.5, 4.5, 5.5]) { S.m('env/1/release', v); r[`seco, decay ${v}`] = await con('env/1/decay', v); }
  S.m('env/1/release', 4.5); S.m('env/1/decay', 4.5);
  S.quita('audio', 'env/1', 'salida/1'); S.pin('audio', 'env/1', 'reverb'); S.pin('audio', 'reverb', 'salida/1');
  for (const v of [0, 5, 6, 7, 8, 10]) r[`Mix 0, Level ${v}`] = await con('reverb/level', v);
  S.m('reverb/level', 7);
  for (const v of [2, 3, 4, 5, 6, 7, 8, 10]) r[`Mix ${v}`] = await con('reverb/mix', v);
  S.quita('audio', 'osc/1/sineSaw', 'env/1'); S.quita('audio', 'env/1', 'reverb'); S.quita('audio', 'reverb', 'salida/1');
  S.pin('audio', 'osc/1/sineSaw', 'reverb'); S.pin('audio', 'reverb', 'env/1'); S.pin('audio', 'env/1', 'salida/1');
  for (const v of [5, 10]) r[`antes de la envolvente, Mix ${v}`] = await con('reverb/mix', v);
  return r;
});

// Las repeticiones de un golpe corto: cuándo llega cada una y a cuántos dB; y, al pasarse de Feedback, hasta dónde sube y cómo se vuelve
await mide('eco', async () => {
  const { pulsados } = await import('./assets/js/core/pulsados.js');
  const r = {};
  const PASO = 0.02;
  const golpe = async (cola = 3000) => (await S.graba(async () => { pulsados.pulsar('gate/1', true); await S.espera(150); pulsados.soltar('gate/1'); await S.espera(cola); })).x;
  const picos = (x) => {
    const n = S.niveles(x, PASO);
    const p = n.map((v, i) => [i, v]).filter(([i, v]) => v > -75 && v === Math.max(...n.slice(Math.max(0, i - 4), i + 5)) && n[i - 1] !== v);
    const [t0] = p[0] ?? [0];
    const crestas = p.map(([i, v]) => `${((i - t0) * PASO).toFixed(2)}s ${v}`);
    return `${p.length} golpes: ${crestas.slice(0, 14).join(' | ')}${p.length > 14 ? ` … ${crestas.at(-1)}` : ''}`;
  };
  const con = async (que, v, cola) => { S.m(que, v); await S.espera(400); return picos(await golpe(cola)); };
  const calla = async () => { S.m('eco/feedback', 0); await S.espera(3000); };
  S.m('osc/1/sawtoothLevel', 0.85); S.m('osc/1/frequency', 6);
  for (const [k, v] of Object.entries({ mode: 2, delay: 0, attack: 0, decay: 4.5, sustain: 0, release: 4.5, signalLevel: 8 })) S.m(`env/1/${k}`, v);
  S.pin('audio', 'osc/1/sineSaw', 'env/1'); S.pin('audio', 'env/1', 'salida/1');
  r['sin pasar por el eco'] = picos(await golpe(1000));
  S.quita('audio', 'env/1', 'salida/1'); S.pin('audio', 'env/1', 'eco'); S.pin('audio', 'eco', 'salida/1');
  for (const v of [4, 5, 6, 7, 8]) r[`Mix 0, Level ${v}`] = await con('eco/level', v, 800);
  S.m('eco/level', 5); S.m('eco/delay', 9);
  for (const v of [2, 4, 5, 7, 8, 8.5, 9, 10]) r[`Delay 9, Mix ${v}`] = await con('eco/mix', v, 1300);
  for (const v of [6, 6.5, 7, 7.5, 8, 9, 9.5, 10]) r[`Mix 10, Delay ${v}`] = await con('eco/delay', v, 1300);
  S.m('eco/delay', 9);
  for (const v of [3, 5, 6, 7, 7.5, 8, 8.5, 9]) { r[`Feedback ${v}`] = await con('eco/feedback', v, 9000); await calla(); }
  // Pasado de largo: la cresta de verdad (no la media) frente a la del golpe, lo que se repite dentro y en qué frecuencia; y la vuelta
  const cresta = (x) => (20 * Math.log10(Math.max(1e-9, x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)))).toFixed(1);
  const desborda = async (fb, delay, vuelta = 0) => {
    S.m('eco/delay', delay); S.m('eco/feedback', fb); await S.espera(400);
    const x = await golpe(16000);
    const hz = x.length / (S.niveles(x, PASO).length * PASO);
    const fin = x.slice(-Math.round(3 * hz));
    const cruces = fin.reduce((c, v, i) => c + (i && fin[i - 1] < 0 && v >= 0 ? 1 : 0), 0) / 3;
    S.m('eco/feedback', vuelta);
    const { x: y } = await S.graba(() => S.espera(4000));
    r[`Feedback ${fb}, Delay ${delay}`] = `cresta del golpe ${cresta(x.slice(0, Math.round(0.5 * hz)))}, del final ${cresta(fin)}, ${cruces.toFixed(0)} Hz; cada segundo ${S.niveles(x, 1).join(' ')} | dentro ${S.niveles(fin, 0.04).slice(0, 25).join(' ')} | y a ${vuelta}, cada 0,1 s: ${S.niveles(y, 0.1).slice(0, 12).join(' ')}, a los 4 s ${S.niveles(y, 0.1).at(-1)}`;
    S.m('eco/feedback', 0); await S.espera(1500);
  };
  for (const [fb, delay, vuelta] of [[9.3, 9], [9.6, 9], [10, 9], [10, 9, 5], [10, 9, 7.5], [10, 10], [10, 7]]) await desborda(fb, delay, vuelta);
  // Sin golpe ninguno: ¿arranca él solo?
  S.m('eco/delay', 9); S.m('eco/feedback', 10); await S.espera(400);
  r['Feedback 10, sin tocar nada: cada segundo'] = S.niveles((await S.graba(() => S.espera(20000))).x, 1).join(' ');
  return r;
});

const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
if (suyos.length) console.log('ERRORES', suyos.slice(0, 5));
// El sonido que gira: el mismo en los canales 1 (a la izquierda) y 2 (a la derecha), y sus niveles al revés uno del otro. De
// cada lado, lo más y lo menos; lo que se llevan de diferencia, a un lado y al otro; el total, y las vueltas por segundo
await mide('gira', async () => {
  const { pulsados } = await import('./assets/js/core/pulsados.js');
  const r = {};
  const graba = async (fn, paso = 0.05) => {
    const ya = fn();
    const [x, y] = await Promise.all([0, 1].map(async i => (await S.graba(() => ya, S.app.engine.masterGains[i])).x));
    const [a, b] = [x, y].map(z => S.niveles(z, paso).slice(3, -3));
    return { a, b, total: a.map((v, i) => 10 * Math.log10(10 ** (v / 10) + 10 ** (b[i] / 10))) };
  };
  const topes = (v) => `${Math.min(...v).toFixed(1)} a ${Math.max(...v).toFixed(1)}`;
  const gira = async (ms = 6000, paso = 0.05) => {
    const { a, b, total } = await graba(() => S.espera(ms), paso);
    const d = a.map((v, i) => v - b[i]);
    const cruces = d.flatMap((v, i) => (i && d[i - 1] < 0 && v >= 0 ? [i] : []));
    const hz = cruces.length > 1 ? ((cruces.length - 1) / ((cruces.at(-1) - cruces[0]) * paso)).toFixed(2) : 0;
    return `izquierda ${topes(a)} | derecha ${topes(b)} | diferencia ${topes(d)} | total ${topes(total)} | ${hz} por segundo`;
  };
  S.m('osc/1/sawtoothLevel', 0.85); S.m('osc/1/frequency', 5.375);
  S.pin('audio', 'osc/1/sineSaw', 'salida/1'); S.pin('audio', 'osc/1/sineSaw', 'salida/2');
  S.m('salida/2/power', true); S.m('salida/2/level', 6); S.m('salida/1/pan', -1); S.m('salida/2/pan', 1);
  S.m('osc/10/frequency', 6); await S.espera(500);
  r['quieto'] = await gira(1500);
  S.pin('control', 'osc/10/sineSaw', 'salida/1/level'); S.pin('control', 'osc/10/sineSaw', 'invertor'); S.pin('control', 'invertor', 'salida/2/level');
  for (const g of [0, -5, -4, 5]) { S.m('invertor/gain', g); S.m('osc/10/sineLevel', 0.6); await S.espera(400); r[`Gain ${g}, seno 0.6`] = await gira(); }
  S.m('invertor/gain', -5);
  for (const s of [0.5, 0.57, 0.65, 0.73, 0.8]) { S.m('osc/10/sineLevel', s); await S.espera(400); r[`seno ${s}`] = await gira(); }
  S.m('osc/10/sineLevel', 0.65);
  for (const f of [4.6, 5, 5.4, 7, 7.5, 8]) { S.m('osc/10/frequency', f); await S.espera(400); r[`el lento en ${f}`] = await gira(f < 5.2 ? 14000 : 5000, f > 6.6 ? 0.02 : 0.05); }
  // Un viaje de una vez, con la envolvente: de la derecha a la izquierda, y vuelta
  S.quita('control', 'osc/10/sineSaw', 'salida/1/level'); S.quita('control', 'osc/10/sineSaw', 'invertor');
  S.pin('control', 'env/1', 'salida/1/level'); S.pin('control', 'env/1', 'invertor');
  for (const [que, v] of Object.entries({ mode: 'gated', delay: 0, attack: 8, decay: 5, sustain: 10, release: 8 })) if (que !== 'mode') S.m(`env/1/${que}`, v);
  S.m('env/1/mode', 2);
  S.m('salida/1/level', 5.4); S.m('salida/2/level', 6.6);
  for (const [t, ataque] of [[0.6, 6], [0.7, 6], [0.7, 7], [0.7, 8]]) {
    S.m('env/1/envelopeLevel', t); S.m('env/1/attack', ataque); S.m('env/1/release', ataque); await S.espera(3000);
    const { a, b, total } = await graba(async () => { await S.espera(1000); pulsados.pulsar('gate/1', true); await S.espera(3000); pulsados.soltar('gate/1'); await S.espera(3500); }, 0.25);
    r[`viaje, trapecio ${t}, Attack y Release ${ataque}`] = `\n      I ${a.map(Math.round).join(' ')}\n      D ${b.map(Math.round).join(' ')}\n      T ${total.map(Math.round).join(' ')}`;
  }
  return r;
});

await cerrar();
