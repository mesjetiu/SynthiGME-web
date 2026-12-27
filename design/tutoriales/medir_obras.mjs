#!/usr/bin/env node
// Las obras, medidas en el Synthi de verdad antes de escribirlas: cómo van y vienen, a qué altura y si topan. No comprueba
// nada: enseña números. Uso: node design/tutoriales/medir_obras.mjs [trozo del nombre]
import { abrir } from './servir.mjs';
import { ponerOido } from './oido.mjs';

const { page, errores, cerrar } = await abrir({ ancho: 1440, alto: 810 });
const solo = process.argv[2];

await ponerOido(page);
await page.evaluate(() => {
  window.FABRICA = JSON.stringify(S.app._serializeCurrentState());
  /** Las crestas de una curva de niveles: dónde, cuánto, y cada cuántos segundos. Cuenta la que sube `alto` dB desde el valle. */
  S.crestas = (v, paso, alto = 5) => {
    const r = []; let valle = v[0], cima = -Infinity, en = 0, subiendo = false;
    v.forEach((n, i) => {
      if (!subiendo) { valle = Math.min(valle, n); if (n > valle + alto) { subiendo = true; cima = n; en = i; } }
      else if (n > cima) { cima = n; en = i; } else if (n < cima - alto) { r.push([+(en * paso).toFixed(1), Math.round(cima)]); subiendo = false; valle = n; }
    });
    return { alturas: r.map(x => x[1]).join(' '), cada: r.slice(1).map((x, i) => +(x[0] - r[i][0]).toFixed(1)).join(' ') };
  };
  /** Los dos altavoces a la vez: el nivel de cada uno, su altura (cruces por cero) y la muestra más alta. */
  S.oye = async (ms, paso = 0.25) => {
    const ya = S.espera(ms);
    const lados = await Promise.all([0, 1].map(i => S.graba(() => ya, S.app.engine.masterGains[i])));
    return lados.map(({ x, sr = S.app.engine.audioCtx.sampleRate }) => {
      const n = Math.round(sr * paso), hz = [];
      for (let i = 0; i + n <= x.length; i += n) { let c = 0; for (let j = i + 1; j < i + n; j++) if (x[j - 1] < 0 && x[j] >= 0) c++; hz.push(Math.round(c / paso)); }
      const niveles = S.niveles(x, paso).slice(1, -1);
      const orden = [...niveles].sort((a, b) => a - b);
      return { niveles, hz: hz.slice(1, -1), pico: +x.reduce((a, b) => Math.max(a, Math.abs(b)), 0).toFixed(3), bajo: orden[Math.floor(orden.length * 0.05)], alto: orden[Math.floor(orden.length * 0.95)] };
    });
  };
  S.dice = (o, serie) => `de ${o.bajo.toFixed(0)} a ${o.alto.toFixed(0)} dB, pico ${o.pico}, cruces de ${Math.min(...o.hz)} a ${Math.max(...o.hz)}${serie ? `\n      ${serie}` : ''}`;
});

async function mide(nombre, fn) {
  if (solo && !nombre.includes(solo)) return;
  await page.evaluate(async () => {
    await S.app._applyPatch(JSON.parse(FABRICA));
    for (const n of [1, 2]) { S.m(`salida/${n}/level`, 6); S.m(`salida/${n}/power`, true); }
    S.m('salida/1/pan', -1); S.m('salida/2/pan', 1);
    for (const n of [10, 11]) S.m(`osc/${n}/range`, 'lo');
    await S.espera(400);
  });
  console.log(`\n— ${nombre}`);
  const r = await page.evaluate(fn);
  for (const [k, v] of Object.entries(r)) console.log(`   ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
}

// El mar: ruido por un filtro que abren y cierran dos osciladores lentos, cada uno a su paso
await mide('mar', async () => {
  const r = {};
  S.m('ruido/1/colour', 5); S.m('ruido/1/level', 10); S.m('lp/1/level', 10);
  S.pin('audio', 'ruido/1', 'lp/1'); S.pin('audio', 'lp/1', 'salida/1');
  for (const f of [4, 4.5, 5, 6]) { S.m('lp/1/frequency', f); await S.espera(300); r[`quieto, filtro en ${f}`] = S.dice((await S.oye(1500))[0]); }
  S.pin('control', 'osc/10/sineSaw', 'lp/1/frequency'); S.m('osc/10/frequency', 4.3);
  const ola = async (nombre, ms) => { await S.espera(500); const o = (await S.oye(ms, 0.5))[0], c = S.crestas(o.niveles, 0.5); r[nombre] = S.dice(o, `crestas ${c.alturas} | cada ${c.cada} s`); };
  for (const [f, a] of [[4.5, 0.7], [4.5, 0.8], [4.5, 0.87]]) { S.m('lp/1/frequency', f); S.m('osc/10/sineLevel', a); await ola(`una ola, filtro ${f}, seno ${a}`, 32000); }
  S.pin('control', 'osc/11/sineSaw', 'lp/1/frequency');
  for (const [a, b, h] of [[0.8, 0.75, 4.0], [0.8, 0.8, 4.6]]) { S.m('osc/10/sineLevel', a); S.m('osc/11/sineLevel', b); S.m('osc/11/frequency', h); await ola(`dos, senos ${a} y ${b}, el 11 en ${h}`, 75000); }
  return r;
});

// El viento: el otro ruido, por un filtro que casi silba, y el azar, frenado por el Slew, le lleva la altura
await mide('viento', async () => {
  const r = {};
  S.m('ruido/2/colour', 5); S.m('ruido/2/level', 10); S.m('lp/2/level', 10);
  S.pin('audio', 'ruido/2', 'lp/2'); S.pin('audio', 'lp/2', 'salida/2');
  for (const q of [0, 2.5, 3, 3.2, 3.4, 3.6, 3.8]) { S.m('lp/2/frequency', 4.8); S.m('lp/2/response', q); await S.espera(500); r[`quieto, filtro 4.8, Response ${q}`] = S.dice((await S.oye(2500))[1]); }
  S.m('lp/2/response', 3.3); S.m('azar/variance', 3);
  S.pin('control', 'azar/voltage1', 'slew/1'); S.pin('control', 'slew/1', 'lp/2/frequency');
  for (const [m, a, s] of [[0, 7, 9], [0, 7, 9.2], [0, 7, 9.35], [-1, 8, 9.2]]) {
    S.m('azar/mean', m); S.m('azar/voltage1', a); S.m('slew/1/rate', s); await S.espera(1500);
    const o = (await S.oye(24000, 1))[1]; r[`azar Mean ${m}, Voltage ${a}, Slew ${s}`] = S.dice(o, `Hz ${o.hz.join(' ')}\n      dB ${o.niveles.map(Math.round).join(' ')}`);
  }
  return r;
});

// ¿Silba? El espectro del viento, quieto, por tercios de octava, con el pico contra lo que hay una octava a cada lado
await mide('silbido', async () => {
  const r = {};
  S.espectro = ({ x, sr = S.app.engine.audioCtx.sampleRate }) => {
    const n = 8192, suma = new Float64Array(n / 2);
    for (let k = 0; k + n <= x.length; k += n) {
      const re = new Float64Array(n), im = new Float64Array(n);
      for (let i = 0; i < n; i++) { let j = 0; for (let b = 1, c = n >> 1; b < n; b <<= 1, c >>= 1) if (i & b) j |= c; re[j] = x[k + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)); }
      for (let t = 2; t <= n; t <<= 1) for (let i = 0; i < n; i += t) for (let j = 0; j < t / 2; j++) {
        const a = -2 * Math.PI * j / t, p = i + j, q = p + t / 2, u = re[q] * Math.cos(a) - im[q] * Math.sin(a), v = re[q] * Math.sin(a) + im[q] * Math.cos(a);
        re[q] = re[p] - u; im[q] = im[p] - v; re[p] += u; im[p] += v;
      }
      for (let i = 0; i < n / 2; i++) suma[i] += re[i] ** 2 + im[i] ** 2;
    }
    // La densidad en un doceavo de octava alrededor de `hz`, en dB
    const en = (hz) => { const a = Math.max(1, Math.round(hz * 2 ** (-1 / 24) * n / sr)), b = Math.max(a + 1, Math.round(hz * 2 ** (1 / 24) * n / sr)); let s = 0; for (let i = a; i < b; i++) s += suma[i]; return 10 * Math.log10(s / (b - a)); };
    const hz = []; for (let f = 60; f < 6000; f *= 2 ** (1 / 12)) hz.push(f);
    const db = hz.map(en), i = db.indexOf(Math.max(...db));
    const ancho = (caen) => { let a = i, b = i; while (a > 0 && db[a] > db[i] - caen) a--; while (b < db.length - 1 && db[b] > db[i] - caen) b++; return `${Math.round(hz[a])}-${Math.round(hz[b])}`; };
    return `pico en ${Math.round(hz[i])} Hz; una octava abajo ${(en(hz[i] / 2) - db[i]).toFixed(0)} dB, arriba ${(en(hz[i] * 2) - db[i]).toFixed(0)} dB; a -6 dB, de ${ancho(6)}; a -12, de ${ancho(12)}`;
  };
  S.m('ruido/2/colour', 5); S.m('ruido/2/level', 9); S.m('lp/2/level', 7); S.m('lp/2/frequency', 4.8);
  S.pin('audio', 'ruido/2', 'lp/2'); S.pin('audio', 'lp/2', 'salida/2');
  for (const q of [0, 2.5, 3, 3.2, 3.3, 3.4, 3.5]) {
    S.m('lp/2/response', q); await S.espera(500);
    const ya = S.espera(5000), g = await S.graba(() => ya, S.app.engine.masterGains[1]);
    r[`Response ${q}`] = `${S.niveles(g.x, 0.5).slice(1, -1).map(Math.round).join(' ')} dB; ${S.espectro(g)}`;
  }
  return r;
});

// Entera, como queda al acabar el tutorial
await mide('entera', async () => {
  const r = {};
  for (const [k, v] of Object.entries({
    'ruido/1/level': 9, 'lp/1/level': 9, 'lp/1/frequency': 4.5, 'osc/10/frequency': 4.3, 'osc/10/sineLevel': 0.8, 'osc/11/frequency': 4.6, 'osc/11/sineLevel': 0.8,
    'ruido/2/level': 9, 'lp/2/level': 7, 'lp/2/frequency': 4.8, 'lp/2/response': 3.3, 'azar/mean': 0, 'azar/variance': 3, 'azar/voltage1': 7, 'slew/1/rate': 9.2, 'salida/1/pan': -0.5, 'salida/2/pan': 0.5
  })) S.m(k, v);
  for (const p of [['audio', 'ruido/1', 'lp/1'], ['audio', 'lp/1', 'salida/1'], ['audio', 'ruido/2', 'lp/2'], ['audio', 'lp/2', 'salida/2'], ['control', 'osc/10/sineSaw', 'lp/1/frequency'],
    ['control', 'osc/11/sineSaw', 'lp/1/frequency'], ['control', 'azar/voltage1', 'slew/1'], ['control', 'slew/1', 'lp/2/frequency']]) S.pin(...p);
  await S.espera(1500);
  for (const f of [4.5, 5.5]) { S.m('lp/1/frequency', f); const o = await S.oye(40000, 0.5); r[`izquierda, filtro del mar en ${f}`] = S.dice(o[0]); r[`derecha, filtro del mar en ${f}`] = S.dice(o[1]); }
  // Lo que se propone al acabar: más tormenta y más calma
  for (const [nombre, v] of Object.entries({
    tormenta: { 'lp/1/frequency': 5.5, 'osc/10/frequency': 5, 'osc/11/frequency': 5.3, 'lp/2/frequency': 5.4, 'lp/2/level': 8 },
    calma: { 'lp/1/frequency': 4.2, 'osc/10/frequency': 4, 'osc/11/frequency': 4.3, 'lp/2/frequency': 4.8, 'lp/2/level': 5 }
  })) {
    for (const [k, x] of Object.entries(v)) S.m(k, x);
    await S.espera(1500);
    const o = await S.oye(40000, 0.5), c = S.crestas(o[0].niveles, 0.5);
    r[`${nombre}, izquierda`] = S.dice(o[0], `crestas ${c.alturas} | cada ${c.cada} s`); r[`${nombre}, derecha`] = S.dice(o[1]);
  }
  return r;
});

if (errores?.length) console.log('errores:', errores.slice(0, 5));
await cerrar();
