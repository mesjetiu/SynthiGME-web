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
  /** La FFT de un trozo (una potencia de dos), con ventana de Hann. */
  S.fft = (x) => {
    const n = x.length, re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) { let j = 0; for (let b = 1, c = n >> 1; b < n; b <<= 1, c >>= 1) if (i & b) j |= c; re[j] = x[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)); }
    for (let t = 2; t <= n; t <<= 1) for (let i = 0; i < n; i += t) for (let j = 0; j < t / 2; j++) {
      const a = -2 * Math.PI * j / t, p = i + j, q = p + t / 2, u = re[q] * Math.cos(a) - im[q] * Math.sin(a), v = re[q] * Math.sin(a) + im[q] * Math.cos(a);
      re[q] = re[p] - u; im[q] = im[p] - v; re[p] += u; im[p] += v;
    }
    return { re, im };
  };
  /** Los parciales de un golpe que empieza en `t`: los hercios y los dB por debajo del más fuerte, hasta `hasta`. */
  S.parciales = (x, t, hasta = 40) => {
    const sr = S.sr, n = 32768, a = Math.round(t * sr);
    if (a + n > x.length) return 'no cabe';
    const { re, im } = S.fft(x.subarray(a, a + n)), db = Array.from({ length: n / 2 }, (_, i) => 10 * Math.log10(re[i] ** 2 + im[i] ** 2 + 1e-12)), techo = Math.max(...db);
    const r = [];
    for (let i = 20; i < n / 2 - 5; i++) if (db[i] > techo - hasta && db[i] === Math.max(...db.slice(i - 5, i + 6))) r.push([Math.round(i * sr / n), Math.round(db[i] - techo)]);
    return r.sort((p, q) => q[1] - p[1]).slice(0, 9).sort((p, q) => p[0] - q[0]).map(([h, d]) => `${h}(${d})`).join(' ');
  };
  /** Los golpes: cuándo, a qué nivel, cada cuánto, y lo que tarda el último en caer 20 y 40 dB, si le da tiempo. */
  S.golpes = (x, sube = 6, junta = 8) => {
    const p = 0.05, v = S.niveles(x, p), en = [];
    for (let i = 4; i < v.length - 2; i++) if (v[i] > -60 && v[i] - Math.min(...v.slice(i - 4, i)) >= sube && (!en.length || i - en.at(-1) > junta)) en.push(i);
    const cimas = en.map(i => Math.max(...v.slice(i, i + 12)));
    const cae = (k, d) => { const fin = en[k + 1] ?? v.length; for (let i = en[k] + 2; i < fin; i++) if (v[i] <= cimas[k] - d) return +((i - en[k]) * p).toFixed(1); return null; };
    return { en: en.map(i => i * p), dice: `${en.length} golpes, a ${cimas.join(' ')} dB | cada ${en.slice(1).map((e, i) => ((e - en[i]) * p).toFixed(1)).join(' ')} s | -20 dB en ${en.map((_, k) => cae(k, 20) ?? '·').join(' ')}, -40 en ${en.map((_, k) => cae(k, 40) ?? '·').join(' ')} s` };
  };
  S.altavoces = async (ms) => { const ya = S.espera(ms); return (await Promise.all([0, 1].map(i => S.graba(() => ya, S.app.engine.masterGains[i])))).map(g => g.x); };
  S.pico = (x) => +x.reduce((a, b) => Math.max(a, Math.abs(b)), 0).toFixed(3);
  /** El dial de un oscilador que da esos hercios, en HI, y en LO: como en sonidos/catalogo.js. */
  S.dial = (f) => +(6 + Math.log2(f / 250) / 1.6).toFixed(2);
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
      const { re, im } = S.fft(x.subarray(k, k + n));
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

// ── Campana y gong ── Un anillo y un golpe; un mazo (la envolvente 3) que mueve el azar; la sala; el temple; y el gong, de vez en cuando
await page.evaluate(() => {
  S.taller = {
    mandos: {
      'osc/1/frequency': S.dial(330), 'osc/1/sineLevel': 0.8, 'osc/2/frequency': S.dial(465), 'osc/2/sineLevel': 1, 'anillo/1/level': 10,
      'env/1/mode': 2, 'env/1/delay': 0, 'env/1/attack': 0, 'env/1/decay': 8.5, 'env/1/sustain': 0, 'env/1/release': 8.5, 'env/1/signalLevel': 9,
      'azar/mean': 1, 'azar/variance': 5, 'azar/key': 5, 'azar/voltage1': 5, 'azar/voltage2': 9,
      'env/3/mode': 3, 'env/3/delay': 0, 'env/3/attack': 2, 'env/3/decay': 4, 'env/3/sustain': 0, 'env/3/release': 2, 'env/3/envelopeLevel': 5,
      'reverb/mix': 6, 'reverb/level': 6,
      'osc/3/frequency': S.dial(180), 'osc/3/sineLevel': 1, 'osc/4/frequency': S.dial(250), 'osc/4/triangleLevel': 1, 'anillo/2/level': 9,
      'env/2/mode': 2, 'env/2/delay': 0, 'env/2/attack': 4, 'env/2/decay': 9, 'env/2/sustain': 0, 'env/2/release': 9, 'env/2/signalLevel': 7,
      'salida/1/pan': -0.5, 'salida/2/pan': 0.5
    },
    golpe: [['audio', 'osc/1/sineSaw', 'anillo/1/a'], ['audio', 'osc/2/sineSaw', 'anillo/1/b'], ['audio', 'anillo/1', 'env/1'], ['audio', 'env/1', 'salida/1']],
    nota: [['audio', 'osc/1/sineSaw', 'env/1']],
    mazo: [['control', 'azar/key', 'env/3/key'], ['control', 'env/3', 'env/1/key']],
    sala: [['audio', 'env/1', 'reverb'], ['audio', 'reverb', 'salida/2']],
    temple: [['control', 'azar/voltage1', 'osc/2/frequency']],
    gong: [['audio', 'osc/3/sineSaw', 'anillo/2/a'], ['audio', 'osc/4/triPulse', 'anillo/2/b'], ['audio', 'anillo/2', 'env/2'], ['audio', 'env/2', 'salida/2'], ['control', 'azar/voltage2', 'env/2/key']],
    pon(...pasos) { for (const [k, v] of Object.entries(S.taller.mandos)) S.m(k, v); for (const q of pasos) for (const p of S.taller[q]) S.pin(...p); },
    /** Lo que se oye por los dos lados: golpes, nivel y muestra más alta, y los parciales de los primeros golpes. */
    async oye(ms, cuantos = 1, des = 0.15) {
      await S.espera(300); const [i, d] = await S.altavoces(ms), g = S.golpes(i, 3);
      const ef = (x) => S.db(S.rms(x));
      return `${g.dice}\n      izq ${ef(i)} dB, pico ${S.pico(i)}; der ${ef(d)} dB, pico ${S.pico(d)}\n      ${g.en.slice(0, cuantos).map(t => S.parciales(i, t + des, 26)).join(' / ')}`;
    }
  };
});
await mide('mazo', async () => {
  // Solo el ritmo: con la envolvente 1 corta, para que ningún golpe se esconda en la cola del anterior
  const r = {}, T = S.taller; T.pon('golpe', 'nota', 'mazo'); S.m('env/1/release', 5); S.m('env/1/decay', 5);
  for (const [m, v] of [[-1, 0], [-1, 3], [-1, 5], [-0.5, 5], [0, 5]]) { S.m('azar/mean', m); S.m('azar/variance', v); await S.espera(300); r[`Mean ${m}, Variance ${v}`] = S.golpes((await S.altavoces(60000))[0], 4, 3).dice.split('| -20')[0]; }
  return r;
});
// El gong solo, a la derecha: cuántas veces cae, según Voltage 2, y qué parciales trae
await mide('gong', async () => {
  const r = {}, T = S.taller; T.pon('gong');
  for (const v of [7.5, 8, 8.5, 9]) { S.m('azar/voltage2', v); await S.espera(300); const d = (await S.altavoces(70000))[1], g = S.golpes(d, 4); r[`Voltage 2 a ${v}`] = `${g.dice}; ${S.db(S.rms(d))} dB, pico ${S.pico(d)}\n      ${g.en.length ? S.parciales(d, g.en[0] + 1) : ''}`; }
  return r;
});
// La obra paso a paso
await mide('campana', async () => {
  const r = {}, T = S.taller; T.pon();
  // Los dos primeros pasos, a mano, con el pulsador GATE y como lo pulsa un dedo: la nota sola, y con el anillo
  const { pulsados } = await import('./assets/js/core/pulsados.js');
  const aMano = async () => { const ya = (async () => { await S.espera(500); pulsados.pulsar('gate/1', true); await S.espera(200); pulsados.soltar('gate/1'); await S.espera(9000); })(); const g = await S.graba(() => ya, S.app.engine.masterGains[0]), h = S.golpes(g.x); return `${h.dice}, pico ${S.pico(g.x)}; ${h.en.length ? S.parciales(g.x, h.en[0] + 0.1) : ''}`; };
  const [a, b, anillo, sale] = T.golpe;
  for (const p of [...T.nota, sale]) S.pin(...p); r['1, la nota sola, a mano'] = await aMano();
  for (const p of [a, b, anillo]) S.pin(...p); r['2, con el anillo'] = await aMano();
  for (const q of ['mazo', 'sala', 'temple', 'gong']) { for (const p of T[q]) S.pin(...p); r[q] = await T.oye(40000, 3); }
  return r;
});
// Entera, y lo que se propone al acabar: bajar el oscilador 2 junta los parciales, y la campana se vuelve gong
await mide('acabar', async () => {
  const r = {}, T = S.taller; T.pon('golpe', 'nota', 'mazo', 'sala', 'temple', 'gong');
  for (const f of [6.56, 5.7, 4.8]) { S.m('osc/2/frequency', f); r[`oscilador 2 en ${f}`] = await T.oye(60000, 4); }
  return r;
});
// ¿Suena a compás? Los golpes de verdad (con la envolvente 1 corta, para que ninguno se esconda en la cola de otro) y cuántas
// esperas se quedan en los 5 s que el azar no pasa; a la derecha, solo, el gong
await mide('compas', async () => {
  const r = {}, T = S.taller; T.pon('golpe', 'nota', 'mazo', 'gong');
  S.m('env/1/release', 4.5); S.m('env/1/decay', 4.5); S.m('salida/1/pan', -1); S.m('salida/2/pan', 1);
  for (const m of [-1, 0, 1]) {
    S.m('azar/mean', m); await S.espera(300);
    const [i, d] = await S.altavoces(120000), g = S.golpes(i, 4, 3), cada = g.en.slice(1).map((e, n) => e - g.en[n]);
    r[`Mean ${m}`] = `${g.en.length / 2} golpes por minuto; ${cada.filter(c => c > 4.85).length} esperas de 5 s, ${cada.filter(c => c < 1).length} de menos de 1, de ${cada.length}: ${cada.map(c => c.toFixed(1)).join(' ')}\n      el gong: ${S.golpes(d, 4).dice}`;
  }
  return r;
});
await mide('templado', async () => {
  const r = {}, T = S.taller; T.pon('golpe', 'nota', 'mazo', 'temple');
  S.m('env/3/attack', 2); S.m('env/3/decay', 4); S.m('env/3/envelopeLevel', 5);
  for (const v of [3, 5, 7]) { S.m('azar/voltage1', v); r[`Voltage 1 a ${v}`] = await T.oye(16000, 6); }
  return r;
});

// ── Un bajo que se contesta ── Tres notas seguidas a la izquierda (la envolvente 1, en ráfagas, mientras el pulso lento del oscilador 10
// está arriba), otro pulso que les da la altura, el eco a la derecha, el Inversor que calla a la derecha mientras habla la izquierda, y el anillo
await page.evaluate(() => {
  /** Los comienzos de nota, en segundos, por la envolvente del sonido en ventanas de 12 ms (una vuelta del bajo). */
  S.golpes2 = (x) => { const p = 0.012, v = S.niveles(x, p), en = []; for (let i = 4; i < v.length - 4; i++) if (v[i] > -35 && v[i] - Math.min(...v.slice(i - 4, i)) >= 6 && (!en.length || i - en.at(-1) > 6)) en.push(i); return en.map(i => i * p); };
  const lento = (f) => +(6 + Math.log2(f / 0.678) / 1.6).toFixed(2);
  S.bajo = {
    lento,
    mandos: {
      'osc/1/frequency': 5, 'osc/1/triangleLevel': 1, 'osc/10/frequency': lento(0.28), 'osc/10/pulseLevel': 1, 'osc/10/pulseWidth': 0.3,
      'osc/11/range': 'lo', 'osc/11/frequency': lento(2.3), 'osc/11/pulseLevel': 0.1, 'osc/11/pulseWidth': 0.5,
      'env/1/mode': 0, 'env/1/delay': 0, 'env/1/attack': 0, 'env/1/decay': 5.5, 'env/1/sustain': 0, 'env/1/release': 5, 'env/1/signalLevel': 8,
      'eco/delay': 10, 'eco/mix': 10, 'eco/feedback': 0, 'eco/level': 6, 'invertor/gain': -5, 'anillo/1/level': 9
    },
    voz: [['audio', 'osc/1/triPulse', 'env/1'], ['audio', 'env/1', 'salida/1'], ['control', 'osc/10/triPulse', 'env/1/key']],
    notas: [['control', 'osc/11/triPulse', 'osc/1/frequency']],
    eco: [['audio', 'env/1', 'eco'], ['audio', 'eco', 'salida/2']],
    turno: [['control', 'osc/10/triPulse', 'invertor'], ['control', 'invertor', 'salida/2/level']],
    octava: [['audio', 'eco', 'anillo/1/a'], ['audio', 'eco', 'anillo/1/b'], ['audio', 'anillo/1', 'salida/2']],
    pon(...pasos) { for (const [k, v] of Object.entries(S.bajo.mandos)) S.m(k, v); for (const q of pasos) for (const p of S.bajo[q]) S.pin(...p); },
    /** Cuándo empieza cada nota, a qué nivel y a qué altura, en ventanas de 20 ms; juntas las de una frase. */
    frases(x) {
      const p = 0.02, v = S.niveles(x, p), en = [];
      for (let i = 3; i < v.length - 6; i++) if (v[i] > -45 && v[i] - Math.min(...v.slice(i - 3, i)) >= 5 && (!en.length || i - en.at(-1) > 4)) en.push(i);
      return en.map((i, k) => `${k && (i - en[k - 1]) * p > 1 ? '| ' : ''}${(i * p).toFixed(2)}(${Math.max(...v.slice(i, i + 5))} dB, ${Math.round(S.hz(x, i * p + 0.02, i * p + 0.12))} Hz)`).join(' ');
    },
    /** La altura al empezar y al acabar cada nota que empieza en `en`, por lo que tarda cada vuelta de la onda (la nota es corta para `S.hz`). */
    alturas(x, en) {
      return en.map((a, k) => {
        const c = []; for (let i = Math.round(a * S.sr); i < Math.round((a + 0.13) * S.sr); i++) if (x[i - 1] < 0 && x[i] >= 0) c.push(i + x[i - 1] / (x[i - 1] - x[i]));
        const h = c.slice(1).map((v, i) => Math.round(S.sr / (v - c[i])));
        return `${k && a - en[k - 1] > 1 ? '| ' : ''}${h.join('-')}`;
      }).join(' ');
    }
  };
});
// Busca los valores, la primera vez (aquí las notas salían de 20 ms, un chasquido: los buenos, en `bajo-cuerpo` y `bajo-nivel`): el ciclo de las ráfagas (que quepan tres notas antes de que vuelva el eco), el ancho del pulso y el intervalo de quinta
await mide('bajo-busca', async () => {
  const r = {}, B = S.bajo; B.pon('voz'); S.m('osc/10/pulseWidth', 0.5);
  const cuenta = async (ms) => { await S.espera(300); return S.golpes2((await S.altavoces(ms))[0]); };
  for (const d of [3, 3.5, 4, 4.5]) { S.m('env/1/decay', d); S.m('env/1/release', d); const t = await cuenta(5000), e = t.slice(1).map((x, i) => x - t[i]).sort((x, y) => x - y); r[`Decay y Release ${d}`] = `una nota cada ${e[e.length >> 1]?.toFixed(3)} s`; if (Math.abs(e[e.length >> 1] - 0.19) < Math.abs((B.ciclo ?? 9) - 0.19)) { B.ciclo = e[e.length >> 1]; B.mandos['env/1/decay'] = B.mandos['env/1/release'] = d; } }
  S.m('env/1/decay', B.mandos['env/1/decay']); S.m('env/1/release', B.mandos['env/1/release']);
  for (const w of [0.3, 0.33, 0.36, 0.4]) { S.m('osc/10/pulseWidth', w); const t = await cuenta(11000), f = []; t.forEach((x, i) => { if (i && x - t[i - 1] < 1) f[f.length - 1]++; else f.push(1); }); r[`ancho ${w}`] = `notas por frase ${f.join(' ')}`; if (f[1] === 3 && !B.hay) { B.hay = true; B.mandos['osc/10/pulseWidth'] = w; } }
  S.quita(...B.voz[0]); S.quita(...B.voz[1]); S.pin('audio', 'osc/1/triPulse', 'salida/1'); S.pin(...B.notas[0]); S.m('osc/11/frequency', B.lento(1));
  let [x, y] = [0.2, 1];
  for (let k = 0; k < 6; k++) { const n = (x + y) / 2; S.m('osc/11/pulseLevel', n); await S.espera(300); const h = S.curva((await S.altavoces(3000))[0], 0.1).slice(1, -1).sort((a, b) => a - b), t = 12 * Math.log2(h.at(-5) / h[4]); if (k > 2) r[`pulso del 11 a ${n.toFixed(3)}`] = `${h[4]} y ${h.at(-5)} Hz, ${t.toFixed(1)} semitonos`; if (t < 7) x = n; else y = n; }
  B.mandos['osc/11/pulseLevel'] = +((x + y) / 2).toFixed(2);
  return r;
});
// La obra paso a paso, con los valores con los que se queda: lo más alto de cada lado mientras habla la izquierda, en la respuesta y en la segunda
await mide('bajo-pasos', async () => {
  const r = {}, B = S.bajo; B.pon('voz'); S.m('salida/2/level', 1.5);
  for (const [k, v] of Object.entries({ 'env/1/sustain': 9, 'env/1/decay': 5, 'env/1/release': 1, 'osc/10/pulseWidth': 0.34, 'osc/11/pulseLevel': 0.46, 'invertor/gain': -2 })) S.m(k, v);
  const oye = async (k) => {
    await S.espera(2000); const [i, d] = await S.altavoces(11500), t = S.golpes2(i), f = t.filter((x, n) => !n || x - t[n - 1] > 1).filter(x => x > 0.1 && x < 9), nivel = (x, a, b) => Math.max(...S.niveles(x.subarray((a) * S.sr, (b) * S.sr), 0.02));
    r[k] = `pico ${S.pico(i)} y ${S.pico(d)}; ${f.map(a => `notas ${t.filter(x => x >= a && x < a + 1).length}, izq ${nivel(i, a, a + 0.5)}, der ${nivel(d, a, a + 0.5)}, luego ${nivel(d, a + 0.58, a + 1.1)}, ${nivel(d, a + 1.16, a + 1.65)} y ${nivel(d, a + 1.74, a + 2.2)}`).join(' | ')}`;
    return [i, d, f[0]];
  };
  await oye('1, la frase');
  for (const p of B.eco) S.pin(...p); await oye('3, el eco');
  for (const p of B.turno) S.pin(...p); await oye('4, por turnos');
  S.quita('audio', 'eco', 'salida/2'); for (const p of B.octava) S.pin(...p); const [i, d, a] = await oye('5, por el anillo');
  r['parciales, sin el 11'] = `izq ${S.parciales(i, a, 20)} / der ${S.parciales(d, a + 0.55, 20)}`;
  S.pin(...B.notas[0]); S.m('eco/feedback', 7); await oye('6, Feedback 7'); S.m('eco/feedback', 8.5); await oye('Feedback 8,5');
  S.m('eco/feedback', 7); S.m('osc/10/pulseWidth', 0.36); await oye('final, ancho 0,36'); S.m('osc/10/pulseWidth', 0.34); S.m('osc/1/frequency', 5.6); await oye('final, oscilador 1 en 5,6');
  return r;
});

// Cuánto cuerpo tiene cada nota: la envolvente sola, dando vueltas, y cuánto suena a menos de 10 dB de lo más alto (20 ms es un chasquido, no un bajo)
await mide('bajo-cuerpo', async () => {
  const B = S.bajo, r = {}; B.pon('voz'); S.m('env/1/mode', 1); S.quita(...B.voz[2]);
  for (const a of [0, 4]) for (const s of [8, 9]) for (const d of [4, 4.5, 5, 5.5]) for (const l of [0, 1.5, 2.5]) {
    S.m('env/1/attack', a); S.m('env/1/sustain', s); S.m('env/1/decay', d); S.m('env/1/release', l); await S.espera(400);
    const [x] = await S.altavoces(1400), p = 0.012, v = S.niveles(x, p), max = Math.max(...v), en = [];
    for (let k = 1; k < v.length; k++) if (v[k] > max - 10 && v[k - 1] <= max - 10) en.push(k);
    const cada = en.length > 1 ? (en.at(-1) - en[0]) / (en.length - 1) * p : 0, suena = v.filter(n => n > max - 10).length / v.length * cada;
    if (suena > 0.05 && cada < 0.35) r[`Attack ${a}, Sustain ${s}, Decay ${d}, Release ${l}`] = `${max} dB, valle ${Math.min(...v)}; cada ${cada.toFixed(3)} s; suena ${suena.toFixed(3)} s`;
  }
  return r;
});
// Los niveles de la derecha, que con `salida/2/level` en 4 topaba, paso a paso; la altura de cada nota; y los otros mandos del final
await mide('bajo-nivel', async () => {
  const r = {}, B = S.bajo;
  for (const [k, v] of Object.entries({ 'env/1/sustain': 9, 'env/1/decay': 5, 'env/1/release': 1, 'osc/11/pulseLevel': 0.46, 'invertor/gain': -2 })) B.mandos[k] = v;
  B.pon('voz', 'notas');
  const oye = async (k, conNotas) => {
    await S.espera(2500); const [i, d] = await S.altavoces(11500), t = S.golpes2(i), f = t.filter((x, n) => !n || x - t[n - 1] > 1).filter(x => x > 0.1 && x < 9), nivel = (a, b) => Math.max(...S.niveles(d.subarray(a * S.sr, b * S.sr), 0.02));
    r[k] = `pico ${S.pico(i)} y ${S.pico(d)}; cada ${f.slice(1).map((x, n) => (x - f[n]).toFixed(1)).join(' y ')} s; ${conNotas ? B.alturas(i, t) : f.map(a => `notas ${t.filter(x => x >= a && x < a + 1).length}, der ${nivel(a, a + 0.5)}, luego ${nivel(a + 0.58, a + 1.1)}, ${nivel(a + 1.16, a + 1.65)}, ${nivel(a + 1.74, a + 2.2)}`).join(' | ')}`;
  };
  const tres = [];
  for (const w of [0.3, 0.32, 0.34, 0.36, 0.38, 0.4]) { S.m('osc/10/pulseWidth', w); await S.espera(2500); const t = S.golpes2((await S.altavoces(11500))[0]), f = []; t.forEach((x, i) => { if (i && x - t[i - 1] < 1) f[f.length - 1]++; else f.push(1); }); r[`ancho ${w}`] = `notas por frase ${f.join(' ')}`; if (f[1] === 3) tres.push(w); }
  const ancho = tres[tres.length >> 1] ?? 0.34; S.m('osc/10/pulseWidth', ancho); r.ancho = ancho;
  await oye('2, las notas', true);
  for (const p of B.eco) S.pin(...p);
  for (const n of [2, 3]) { S.m('salida/2/level', n); await oye(`3, el eco, salida 2 en ${n}`); }
  for (const p of B.turno) S.pin(...p);
  for (const n of [2.5, 2, 1.5]) { S.m('salida/2/level', n); await oye(`4, por turnos, salida 2 en ${n}`); }
  S.quita('audio', 'eco', 'salida/2'); for (const p of B.octava) S.pin(...p);
  for (const n of [2.5, 2, 1.5]) for (const f of [0, 7, 8.5]) { S.m('salida/2/level', n); S.m('eco/feedback', f); await oye(`por el anillo, salida 2 en ${n}, Feedback ${f}`); }
  S.m('salida/2/level', 1.5); S.m('eco/feedback', 7);
  for (const f of [5, 4.8]) { S.m('osc/10/frequency', f); await oye(`final, oscilador 10 en ${f}`); }
  S.m('osc/10/frequency', 5.2);
  for (const n of [0.3, 0.6]) { S.m('osc/11/pulseLevel', n); await oye(`final, pulso del 11 en ${n}`, true); }
  return r;
});

if (errores?.length) console.log('errores:', errores.slice(0, 5));
await cerrar();
