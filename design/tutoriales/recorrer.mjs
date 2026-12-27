#!/usr/bin/env node
// Recorre los tutoriales con «Acércame», «Hazlo por mí» y «Siguiente», con una captura de cada paso, y mide lo
// que dicen que se oye (`OIDO`). También que la tarjeta quepa y que comparar vaya y vuelva. Sale con 1 si algo no va.
// Por el micrófono entra la voz de voz.mjs; MICROFONO=negado o falta, quien dice que no y quien no tiene.
// Uso: node design/tutoriales/recorrer.mjs <carpeta> [pc|movil|pie] [tutorial…]
import { mkdirSync } from 'node:fs';
import { abrir } from './servir.mjs';
import { ponerOido } from './oido.mjs';
import { alineada, VUELTA } from './voz.mjs';

const [SALIDA = '/tmp/tutoriales', QUE = 'pc', ...cuales] = process.argv.slice(2);
// Con SOLO_TARJETA=1 no mide el sonido ni compara: solo mira que quepa
const corto = !!process.env.SOLO_TARJETA;
mkdirSync(SALIDA, { recursive: true });
const TAMANO = { pc: { ancho: 1440, alto: 810 }, movil: { ancho: 764, alto: 324, tactil: true, dpr: 2 }, pie: { ancho: 390, alto: 780, tactil: true, dpr: 2 } };
const { page, espera, parada, errores, cerrar } = await abrir({ ...TAMANO[QUE], busqueda: '?tutorial', microfono: process.env.MICROFONO ?? 'voz' });
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };
const foto = (nombre) => page.screenshot({ path: `${SALIDA}/${QUE}-${nombre}.png` });
const llegar = async () => { await espera(1300); await parada(); await espera(300); };
const boton = (texto) => page.locator('.tutorial-tarjeta button', { hasText: new RegExp(`^${texto}$`) });
const pulsar = async (texto) => (QUE === 'pc' ? boton(texto).click({ timeout: 8000 }) : boton(texto).tap({ timeout: 8000 }));

/** El canal 1: lo fuerte, los armónicos (dB) y, siguiéndola `seg`, entre qué frecuencias va la nota. */
const oye = (seg = 0) => page.evaluate(async (seg) => {
  const { engine } = window._synthApp;
  const ctx = engine.audioCtx;
  await ctx.resume();
  const an = new AnalyserNode(ctx, { fftSize: 32768, smoothingTimeConstant: 0 });
  engine.outputBuses[0].outputNode.connect(an);
  await new Promise(r => setTimeout(r, 1000));
  const d = new Float32Array(an.fftSize);
  const f = new Float32Array(an.frequencyBinCount);
  an.getFloatTimeDomainData(d);
  an.getFloatFrequencyData(f);
  const rms = Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
  let mx = 20;
  for (let i = 20; i < f.length; i++) if (f[i] > f[mx]) mx = i;
  const pico = (c) => Math.max(...f.slice(Math.max(0, Math.round(c) - 6), Math.round(c) + 7));
  const arm = Array.from({ length: 8 }, (_, i) => Math.round(pico((i + 1) * mx) - f[mx]));
  const hz = [];
  for (const hasta = performance.now() + seg * 1000; performance.now() < hasta; await new Promise(r => setTimeout(r, 500))) {
    an.getFloatTimeDomainData(d);
    let antes = null;
    for (let i = 1; i < d.length; i++) {
      if (d[i - 1] > 0 || d[i] <= 0) continue;
      const x = i - 1 + d[i - 1] / (d[i - 1] - d[i]);
      if (antes !== null) hz.push([x, ctx.sampleRate / (x - antes)]);
      antes = x;
    }
  }
  an.disconnect();
  const orden = hz.map(h => h[1]).sort((a, b) => a - b);
  const q = (p) => orden[Math.floor(p * (orden.length - 1))];
  let vueltas = 0;
  const [bajo, alto] = [q(0.35), q(0.65)];
  // En la última ventana: cuántas veces pasa de lo bajo a lo alto
  let abajo = false;
  let tramo = 0;
  for (let i = 1; i < hz.length; i++) {
    if (hz[i][0] < hz[i - 1][0]) { vueltas = 0; tramo = 0; abajo = false; continue; }
    tramo += hz[i][0] - hz[i - 1][0];
    if (hz[i][1] < bajo) abajo = true;
    else if (hz[i][1] > alto && abajo) { vueltas++; abajo = false; }
  }
  return { rms: +rms.toFixed(4), hz: +(mx * ctx.sampleRate / an.fftSize).toFixed(1), arm,
    ...(seg && { semitonos: +(12 * Math.log2(q(0.99) / q(0.01))).toFixed(1), porSegundo: +(vueltas * ctx.sampleRate / tramo).toFixed(1) }) };
}, seg);

const flojo = (arm, ns, db) => ns.every(n => arm[n - 1] < db);
const PARES = [2, 4, 6, 8];
/** Entre qué niveles va el altavoz izquierdo durante `ms`, en dB. */
const vaivenDelMar = (ms) => page.evaluate(async (ms) => {
  const ya = S.espera(ms), { x } = await S.graba(() => ya, S.app.engine.masterGains[0]);
  const v = S.niveles(x, 0.5).slice(1, -1);
  return { abajo: +Math.min(...v).toFixed(1), arriba: +Math.max(...v).toFixed(1) };
}, ms);
/** Un golpe con el pulsador GATE, y su cola: lo fuerte que es, lo que ha caído a los 4 s, y lo que hay de la nota (330 Hz) y de lo que pone el anillo. */
const campanada = () => page.evaluate(async () => {
  await S.espera(9000);
  const { x } = await S.gate(200, 4500), en = x.findIndex(v => Math.abs(v) > 0.01) / S.sr, nivel = (a, b) => S.db(S.rms(x, en + a, en + b));
  const [nota, resta, suma] = S.en(x, [330, 136, 795], en + 0.1, en + 1.1).map(Math.round);
  return { golpe: nivel(0, 0.3), cola: nivel(4, 4.3), nota, resta, suma };
});
/** La campana que toca sola: cuántos golpes en ese tiempo, cada cuánto, la nota más grave de cada uno, y lo fuerte que suenan la izquierda y el canal 2. */
const campanario = (ms) => page.evaluate(async (ms) => {
  const ya = S.espera(ms), [i, d] = (await Promise.all([S.app.engine.masterGains[0], S.app.engine.outputBuses[1].outputNode].map(n => S.graba(() => ya, n)))).map(g => g.x);
  const v = S.niveles(i, 0.05), en = [];
  for (let k = 4; k < v.length - 14; k++) if (v[k] > -45 && v[k] - Math.min(...v.slice(k - 4, k)) >= 3 && (!en.length || k - en.at(-1) > 8)) en.push(k);
  const hz = Array.from({ length: 65 }, (_, n) => 60 + n * 4);
  const graves = en.map(k => { const s = S.en(i, hz, k * 0.05 + 0.1, k * 0.05 + 0.6); return hz[s.indexOf(Math.max(...s))]; });
  return { golpes: en.length, cada: en.slice(1).map((k, n) => +((k - en[n]) * 0.05).toFixed(1)).join(' '), graves, izquierda: S.db(S.rms(i)), canal2: S.db(S.rms(d)) };
}, ms);
let seca;
/**
 * El bajo que se contesta, en 12 s, por sus dos lados. De cada frase entera de la izquierda: cuántas notas; lo más alto (dB, en 20 ms) de la
 * izquierda y de la derecha mientras habla, y de cada una en las tres respuestas, que vuelven cada 0,57 s; y cuánto más hay en la
 * respuesta de la octava de sus notas que de las notas mismas. `hz`: la altura de cada nota al empezar. `picos`: la muestra más alta.
 */
const conversacion = () => page.evaluate(async () => {
  await S.espera(5000);
  const ya = S.espera(12000), [i, d] = (await Promise.all([0, 1].map(n => S.graba(() => ya, S.app.engine.masterGains[n])))).map(g => g.x);
  const p = 0.012, v = S.niveles(i, p), en = [], ECO = 0.57, trozo = (x, a, b) => x.subarray(Math.round(a * S.sr), Math.round(b * S.sr));
  for (let k = 4; k < v.length - 4; k++) if (v[k] > -35 && v[k] - Math.min(...v.slice(k - 4, k)) >= 6 && (!en.length || k - en.at(-1) > 6)) en.push(k);
  const notas = en.map(k => k * p), nivel = (x, a, b) => Math.max(...S.niveles(trozo(x, a, b), 0.02));
  const cruces = (x) => { const r = []; for (let k = 1; k < x.length; k++) if (x[k - 1] < 0 && x[k] >= 0) r.push(k + x[k - 1] / (x[k - 1] - x[k])); return r; };
  // Cuánto más hay (dB) de la octava de sus dos notas, 134 y 204 Hz, que de las notas mismas, 67 y 102
  const octava = (x, a, b) => { const [n, m, on, om] = S.en(x, [67, 102, 134, 204], a, b); return Math.round(Math.max(on, om) - Math.max(n, m)); };
  const hz = notas.map(a => { const c = cruces(trozo(i, a + 0.01, a + 0.1)), h = c.slice(1).map((q, k) => S.sr / (q - c[k])).sort((a, b) => a - b); return Math.round(h[h.length >> 1]); });
  const frases = notas.filter((a, k) => (!k || a - notas[k - 1] > 1) && a > 0.2 && a < 9.6).map(a => ({
    notas: notas.filter(n => n >= a && n < a + 1).length, izq: nivel(i, a, a + 0.5), der: nivel(d, a, a + 0.5), calla: nivel(i, a + 0.8, a + 2.2),
    luego: [1, 2, 3].map(n => nivel(d, a + n * ECO + 0.01, a + n * ECO + 0.5)), octava: octava(d, a + ECO, a + ECO + 0.52)
  }));
  const pico = (x) => +x.reduce((a, b) => Math.max(a, Math.abs(b)), 0).toFixed(2);
  return { frases, hz, picos: [pico(i), pico(d)] };
});
/** Una comprobación del bajo: dos frases o más, de tres notas y silencio, sin que nada tope, y en todas lo que pida el paso. */
const hablan = (pide = () => true, otra = () => true) => async () => {
  const o = await conversacion();
  return [o.frases.length >= 2 && Math.max(...o.picos) < 0.9 && o.frases.every(f => f.notas === 3 && Math.abs(f.izq + 9) < 3 && f.calla < -45 && pide(f)) && otra(o), JSON.stringify(o)];
};
/** Hasta que caiga el gong, cinco minutos como mucho: el azar tarda. 429 Hz solo los da él. */
const gong = () => page.evaluate(async () => {
  const r = [];
  while (r.length < 30 && !(Math.max(...r) > -40)) { const { x } = await S.graba(() => S.espera(10000), S.app.engine.masterGains[1]); r.push(Math.round(Math.max(...Array.from({ length: 9 }, (_, i) => S.en(x, [429], i, i + 1)[0])))); }
  return r;
});
/** Lo que dice cada paso que se oye. */
const OIDO = {
  'primer-sonido/subir-fader': async () => { const o = await oye(); return [Math.abs(o.hz - 250) < 3 && o.rms > 0.05, o]; },
  'de-londres-a-cuenca/sonar': async () => { const o = await oye(); return [o.rms > 0.05, o]; },
  // Las ondas
  'que-es-un-sonido/vibrar': async () => { const e = await espectro(50, 40); return [Math.max(...e) < -70, Math.max(...e)]; },
  'que-es-un-sonido/deprisa': async () => { const o = await oye(); return [Math.abs(o.hz - 250) < 3 && o.rms > 0.05, o]; },
  'que-es-un-sonido/volumen': async () => { const o = await oye(); return [Math.abs(o.hz - 250) < 3 && o.rms > 0.01 && o.rms < 0.05, o]; },
  'que-es-un-sonido/altura': async () => { const o = await oye(); return [cents(o.hz, 250, 1200, 40), o.hz]; },
  // Lo que marca, cuando acaba de contar
  'que-es-un-sonido/hercios': async () => { await espera(3500); const m = await marca(); return [/0[.,]50/.test(m), m]; },
  'hasta-donde-oyes/bajar': async () => { const e = await espectro(12.5, 40); return [Math.max(...e.slice(2)) < e[0] - 35, e.slice(0, 5).join(' ')]; },
  'hasta-donde-oyes/golpes': async () => { const e = await espectro(12.5, 40); return [e[19] > -65, e.slice(0, 20).join(' ')]; },
  'hasta-donde-oyes/juntarse': async () => { const e = await espectro(47.4, 10); return [e.every(v => v > -50), e.join(' ')]; },
  'hasta-donde-oyes/subir': async () => { const o = await oye(); return [o.hz > 9500 && o.hz < 21500, o.hz]; },
  'fuerte-y-flojo/mitad': async () => { const [e] = await espectro(250, 1); return [e > -24.5 && e < -21.5, e]; },
  'fuerte-y-flojo/decima': async () => { const [e] = await espectro(250, 1); return [e > -39 && e < -35, e]; },
  'fuerte-y-flojo/grave': async () => { const [e] = await espectro(59.8, 1); return [e > -28 && e < -24, e]; },
  'fuerte-y-flojo/agudo': async () => { const [e] = await espectro(4000, 1); return [e > -29 && e < -24, e]; },
  'el-timbre/segundo': async () => { const e = await espectro(250, 4); return [e[1] > e[0] - 9 && e[2] < e[0] - 30, e.join(' ')]; },
  'el-timbre/cuatro': async () => { const e = await espectro(250, 5); return [e.slice(0, 4).every((v, i) => i === 0 || (v < e[i - 1] && v > e[0] - 16)) && e[4] < e[0] - 30, e.join(' ')]; },
  'el-timbre/fuera': async () => { const [e, f] = [await espectro(250, 4), await espectro(846.7, 1)]; return [f[0] > e[0] - 15 && e[2] < f[0] - 15, `${e.join(' ')} | ${f}`]; },
  'el-timbre/sierra': async () => { const e = await espectro(250, 12); return [e.every(v => v > e[0] - 26) && e[1] < e[0], e.join(' ')]; },
  'torcer-la-onda/simetria': async () => { const e = await espectro(250, 4); return [e[1] > e[0] - 13 && e[2] > e[0] - 23, e.join(' ')]; },
  'torcer-la-onda/al-reves': async () => { const e = await espectro(250, 4); return [e[1] > e[0] - 13 && e[2] > e[0] - 23, e.join(' ')]; },
  'torcer-la-onda/pulso': async () => { const e = await espectro(250, 6); return [e[1] > e[0] - 4, e.join(' ')]; },
  'torcer-la-onda/hilo': async () => { const e = await espectro(250, 8); return [Math.max(...e) - Math.min(...e) < 5 && e[0] > -40, e.join(' ')]; },
  'dos-osciladores/segundo': async () => { const o = await temblor(); return [o.porSegundo > 7.5 && o.porSegundo < 9.5 && o.hondo > 8, o]; },
  'dos-osciladores/unisono': async () => { const o = await temblor(4000); return [o.porSegundo < 1.5, o]; },
  'dos-osciladores/octava': async () => { const o = await temblor(); return [o.porSegundo < 0.5 && o.hondo < 2, o]; },
  'dos-osciladores/quinta': async () => { const o = await temblor(); return [o.porSegundo < 0.5 && o.hondo < 2, o]; },
  'el-ruido/pin': async () => { const e = await reparto(); return [Math.abs(e.grave) < 6 && Math.abs(e.agudo) < 6 && e.db > -40, e]; },
  'el-ruido/oscuro': async () => { const e = await reparto(); return [e.agudo < -14 && e.grave > -4, e]; },
  'el-ruido/claro': async () => { const e = await reparto(); return [e.grave < -9 && Math.abs(e.agudo) < 6, e]; },
  'cuatro-ondas/seno': async () => { const o = await oye(); return [o.rms > 0.05 && flojo(o.arm, [2, 3, 4, 5], -35), o]; },
  'cuatro-ondas/triangulo': async () => { const o = await oye(); return [flojo(o.arm, PARES, -60) && o.arm[2] > -25 && o.arm[2] < -14, o]; },
  'cuatro-ondas/sierra': async () => { const o = await oye(); return [o.arm.every(a => a > -22) && o.arm[1] > -8, o]; },
  'cuatro-ondas/pulso': async () => { const o = await oye(); return [flojo(o.arm, PARES, -60) && o.arm[2] > -12 && o.rms > 0.13, o]; },
  'quitar-agudos/pin-salida': async () => { const o = await oye(); return [o.rms > 0.05 && o.arm.every(a => a > -26), o]; },
  'quitar-agudos/cerrar': async () => { const o = await oye(); return [o.rms > 0.03 && o.arm[1] < -8 && o.arm[3] < -20 && Math.abs(o.hz - 250) < 3, o]; },
  'quitar-graves/pines': async () => { const o = await oye(); return [o.rms > 0.05 && Math.abs(o.hz - 250) < 3, o]; },
  // El primer armónico queda muy por debajo de los de más arriba, y los demás no se han movido de sitio
  'quitar-graves/subir': async () => { const e = await espectro(250, 10); return [e[0] < Math.max(...e) - 10 && Math.max(...e) > -45, e.join(' ')]; },
  'quitar-graves/encadenar': async () => { const e = await espectro(250, 10); return [e[0] < Math.max(...e) - 8 && e[9] > Math.max(...e) - 6, e.join(' ')]; },
  'quitar-graves/banda': async () => { const e = await espectro(250, 10); return [e[0] < Math.max(...e) - 8 && e[9] < Math.max(...e) - 10 && Math.max(...e) > -45, e.join(' ')]; },
  'resonancia/realzar': async () => { const e = await espectro(125, 8); return [e[3] > e[2] + 5 && e[3] > e[4] + 15, e.join(' ')]; },
  'resonancia/canta-solo': async () => { const e = await espectro(190.5, 4); return [e[0] > -35 && flojo(e, [2, 3, 4], e[0] - 35), e.join(' ')]; },
  'resonancia/tocar': async () => { const h = await alturas(60, 64, 72); return [cents(h[1], h[0], 400) && cents(h[2], h[0], 1200), h]; },
  'buscar-armonicos/afilar': async () => { const e = await espectro(125, 8); return [e[0] > -35 && flojo(e, [2, 3, 4, 5], e[0] - 30), e.join(' ')]; },
  // El que se busca, muy por encima de los demás
  'buscar-armonicos/quinto': async () => { const e = await espectro(125, 8); return [e.every((v, i) => i === 4 || v < e[4] - 9), e.join(' ')]; },
  'buscar-armonicos/pulso': async () => { const e = await espectro(125, 8); return [e.every((v, i) => i === 4 || v < e[4] - 7), e.join(' ')]; },
  'buscar-armonicos/cuarto': async () => { const e = await espectro(125, 8); return [e[3] < -80 && Math.max(...e) === e[0], e.join(' ')]; },
  'ruido-afinado/pines': async () => { const o = await oye(); return [o.rms > 0.005, o.rms]; },
  'ruido-afinado/silbar': async () => { const o = await silbido(); return [Math.abs(o.hz / 190.5 - 1) < 0.06 && o.db > -45, o]; },
  'ruido-afinado/tocar': async () => { const o = [await silbido(60), await silbido(72)]; return [cents(o[1].hz, o[0].hz, 1200, 60), o]; },
  'banco-de-octavas/pines': async () => { const e = await espectro(125, 8); return [e[0] > -30 && Math.max(...e) < 0, e.join(' ')]; },
  'banco-de-octavas/sin-graves': async () => { const e = await espectro(125, 8); return [e[0] < Math.max(...e) + 0.1 && e[0] < -18, e.join(' ')]; },
  // Lo que más suena está en 955 Hz, y luego en 241
  'banco-de-octavas/una-sola': async () => { const e = await espectro(125, 24); return [Math.max(...e.slice(5, 9)) >= Math.max(...e) - 1 && e[23] < Math.max(...e) - 14, e.join(' ')]; },
  'banco-de-octavas/otra-vocal': async () => { const e = await espectro(await hzOsc1(), 16); return [Math.max(...e.slice(0, 3)) === Math.max(...e) && e[7] < e[1] - 20, e.join(' ')]; },
  // Las envolventes: lo fuerte que suena, cada décima de segundo, con el pulsador GATE, con una tecla o sola
  'de-un-pitido-a-una-nota/pitido': async () => { const o = await oye(); return [o.rms > 0.05, o.rms]; },
  'de-un-pitido-a-una-nota/desviar': async () => { const n = await sola(500); return [Math.max(...n) < -90, n.join(' ')]; },
  'de-un-pitido-a-una-nota/pulsar': async () => { const n = await gate(600, 900); return [n[3] > -20 && n[9] < -50, n.join(' ')]; },
  'de-un-pitido-a-una-nota/apagarse': async () => { const n = await gate(600, 1900); return [n[3] > -20 && n[10] < n[3] - 8 && n[10] > -45 && n[23] < -60, n.join(' ')]; },
  'de-un-pitido-a-una-nota/otra-altura': async () => {
    const h = await page.evaluate(async () => { const { x } = await S.gate(500); return S.hz(x, 0.1, 0.4); });
    return [Math.abs(12 * Math.log2(h / 132)) > 3, h];
  },
  'los-cuatro-tiempos/golpe': async () => { const n = await gate(1000, 300); return [n[0] > -32 && n[5] < -60, n.join(' ')]; },
  'los-cuatro-tiempos/cuerda': async () => { const n = await gate(2000, 300); return [n[0] > -28 && n[5] > -45 && n[5] < n[0] - 8 && n[18] < -50, n.join(' ')]; },
  'los-cuatro-tiempos/sostener': async () => { const n = await gate(1500, 500); return [n[13] > -36 && Math.abs(n[13] - n[9]) < 2 && n[13] < n[0] - 3 && n[18] < -60, n.join(' ')]; },
  'los-cuatro-tiempos/soplo': async () => { const n = await gate(1500, 500); return [n[0] < Math.max(...n) - 8 && n[13] > -36, n.join(' ')]; },
  'los-cuatro-tiempos/arco': async () => { const n = await gate(1500, 2000); return [n[1] < Math.max(...n) - 8 && n[13] > -36 && n[17] > -50 && n.at(-1) < -60, n.join(' ')]; },
  // Cuándo entran el sol y el do agudo, en segundos detrás del do
  'el-retardo/a-la-vez': async () => { const o = await turnos(); return [Math.abs(o.sol) < 0.08 && o.do2 === null, o]; },
  'el-retardo/detras': async () => { const o = await turnos(); return [o.sol > 0.2 && o.sol < 0.55, o]; },
  'el-retardo/la-tercera': async () => { const o = await turnos(); return [o.sol > 0.2 && o.sol < 0.55 && o.do2 > o.sol * 1.6 && o.do2 < o.sol * 2.6, o]; },
  'el-retardo/demasiado': async () => { const o = await turnos(); return [o.sol === null && o.do2 > 0.5, o]; },
  'la-que-se-repite/gated': async () => { const n = await tecla(60, 1500, 700); return [n[13] > -36 && n.at(-1) < -60, n.join(' ')]; },
  'la-que-se-repite/triggered': async () => { const [a, b] = [await tecla(60, 200, 1300), await tecla(60, 1300, 200)]; return [a[0] > -30 && a[12] < -60 && b[12] < -60, `${a.join(' ')} | ${b.join(' ')}`]; },
  'la-que-se-repite/libre': async () => { const n = await vueltas(6000); return [n >= 5 && n <= 11, n]; },
  'la-que-se-repite/deprisa': async () => { const n = await vueltas(3000); return [n >= 18 && n <= 30, n]; },
  'la-que-se-repite/rafagas': async () => { const [n, callada] = [await vueltas(2000, 60), await sola(500)]; return [n >= 10 && Math.max(...callada) < -60, [n, callada]]; },
  'la-que-se-repite/hold': async () => { const n = await tecla(60, 300, 2000); return [n.at(-1) > -36, n.join(' ')]; },
  'la-que-se-repite/callarla': async () => { const n = await sola(1000); return [Math.max(...n.slice(3)) < -60, n.join(' ')]; },
  'mover-otra-cosa/verla': async () => { const n = await sola(4000); return [Math.max(...n) - Math.min(...n) < 2 && Math.max(...n) > -45, n.join(' ')]; },
  'mover-otra-cosa/al-filtro': async () => { const n = await agudo(5000); return [Math.max(...n) > 3 * Math.min(...n), n.join(' ')]; },
  'mover-otra-cosa/del-reves': async () => { const n = await agudo(5000); return [Math.max(...n) > 2 * Math.min(...n), n.join(' ')]; },
  'mover-otra-cosa/a-la-altura': async () => { const h = await sube(5000); return [h > 20 && h < 28, h]; },
  'mover-otra-cosa/jugar': async () => { const h = await sube(5000); return [h > 15, h]; },
  // Lo que tardan en caer 30 dB la tecla más grave y el do agudo
  'mandar-en-la-envolvente/iguales': async () => { const [g, a] = [await cae(36), await cae(84)]; return [Math.abs(g - a) < 0.1 && g < 0.6, [g, a]]; },
  'mandar-en-la-envolvente/mas-voltios': async () => { const [g, a] = [await cae(36), await cae(84)]; return [a > 4 * g && a > 1.5, [g, a]]; },
  'mandar-en-la-envolvente/invertor': async () => { const [g, a] = [await cae(36), await cae(84)]; return [Math.abs(g - a) < 0.1, [g, a]]; },
  'mandar-en-la-envolvente/como-un-piano': async () => { const [g, a] = [await cae(36), await cae(84)]; return [g > 2.5 * a && a < 0.7, [g, a]]; },
  'mandar-en-la-envolvente/joystick': async () => {
    const poner = (y) => page.evaluate(async (y) => {
      const m = (await import('./assets/js/sala/mandos.js')).mandosDe(S.app).get('joystick/left/y');
      const antes = m.leer(); m.poner(y); return antes;
    }, y);
    const antes = await poner(-0.9); const abajo = await vueltas(4000);
    await poner(0.6); const arriba = await vueltas(6000) / 1.5;
    await poner(antes);
    return [abajo > 2.5 * arriba && arriba > 0, [abajo, arriba]];
  },

  'vibrato-y-sirena/pin-control': async () => { const o = await oye(2); return [o.semitonos < 0.1, o]; },
  'vibrato-y-sirena/vibrato': async () => { const o = await oye(3); return [o.semitonos > 1 && o.semitonos < 3 && o.porSegundo > 5 && o.porSegundo < 7.5, o]; },
  'vibrato-y-sirena/frenar': async () => { const o = await oye(5); return [o.semitonos > 1 && o.semitonos < 3 && o.porSegundo < 3, o]; },
  'vibrato-y-sirena/sirena': async () => { const o = await oye(5); return [o.semitonos > 12, o]; },

  // El control por voltaje: lo que se mueven el filtro (lo claro que suena) y el volumen, en decibelios (medir_control.mjs)
  'mando-que-se-mueve-solo/a-mano': async () => { const o = await vaiven(1000); return [o.claro < 2 && o.volumen > -40, o]; },
  'mando-que-se-mueve-solo/ver': async () => { const o = await vaiven(2500); return [o.claro < 2 && o.volumen > -40, o]; },
  'mando-que-se-mueve-solo/mirarlo': async () => { const o = await vaiven(1500); return [o.claro < 2, o]; },
  'mando-que-se-mueve-solo/al-filtro': async () => { const o = await vaiven(3500); return [o.claro >= 5 && o.claro <= 10, o]; },
  'mando-que-se-mueve-solo/cuanto': async () => { const o = await vaiven(3500); return [o.claro >= 11, o]; },
  'mando-que-se-mueve-solo/se-suma': async () => { const o = await vaiven(3500); return [o.va > 35, o]; },
  'mando-que-se-mueve-solo/a-saltos': async () => { const o = await vaiven(3500); return [o.claro >= 10 && o.enMedio < 0.3, o]; },
  // La nota, 125 Hz con la palanca en medio: «Hazlo por mí» la deja a 0,8 (a 0,4 en `demasiado`)
  'joystick/pin-altura': async () => { const o = await palanca(125); return [o.nota > -35, o]; },
  'joystick/demasiado': async () => { const o = await palanca(125 * 2 ** 3.2); return [o.nota > -35 && o.centro < o.nota - 20, o]; },
  'joystick/margen': async () => { const o = await palanca(125 * 2 ** 0.96); return [o.nota > -35 && o.centro < o.nota - 20, o]; },
  'joystick/filtro': async () => { const o = await palanca(125); return [o.nota > -35 && o.brillo > -21, o]; },
  'joystick/en-diagonal': async () => { const o = await palanca(125 * 2 ** 0.96); return [o.nota > -35 && o.centro < o.nota - 20 && o.brillo > -19, o]; },
  // Azar: cada vez, otros números. Por eso, muchos segundos y márgenes anchos
  // Por la izquierda y por la derecha, por separado: a, el oscilador 1 (125 Hz); b, el 2 (375, donde el 1 también tiene un armónico)
  'el-sonido-que-gira/dos-lados': async () => { const o = await giro(1000); return [o.izquierda < 1.5 && o.derecha < 1.5 && o.fuerte > -30, o]; },
  'el-sonido-que-gira/un-lado': async () => { const o = await giro(5000); return [o.vaIzquierda > 8 && o.vaDerecha < 1.5, o]; },
  'el-sonido-que-gira/del-reves': async () => { const o = await giro(6000); return [o.izquierda > 7 && o.derecha > 7 && o.total < 7 && o.porSegundo > 0.55 && o.porSegundo < 0.8, o]; },
  'el-sonido-que-gira/despacio': async () => { const o = await giro(16000); return [o.izquierda > 7 && o.derecha > 7 && o.total < 7 && o.salto < 2 && o.porSegundo > 0.13 && o.porSegundo < 0.29, o]; },
  'el-sonido-que-gira/deprisa': async () => { const o = await giro(4000); return [o.izquierda > 6 && o.derecha > 6 && o.total < 8 && o.porSegundo > 2.1 && o.porSegundo < 5.2, o]; },
  // La voz de prueba, normal, con Level a 8: -31 dB. Tapada, 15 menos; por el anillo, sin nada de la de verdad
  ...(process.env.MICROFONO && process.env.MICROFONO !== 'voz' ? {} : {
    'tu-voz-en-el-synthi/pin': async () => { const n = await callado(); return [n < -80, n]; },
    'tu-voz-en-el-synthi/abrir': async () => { directa = await voz(); return [Math.abs(directa.normal + 31) < 3 && directa.silencio < -70, directa]; },
    'tu-voz-en-el-synthi/al-filtro': async () => { const o = await voz(); return [Math.abs(o.normal - directa.normal) < 1.5, o]; },
    'tu-voz-en-el-synthi/tapar': async () => { const o = await voz(); return [Math.abs(directa.normal - o.normal - 15) < 3, o]; },
    'tu-voz-en-el-synthi/al-anillo': async () => { const o = await voz(82); return [o.suya < directa.suya - 30 && o.lado > o.suya + 20 && Math.abs(directa.normal - o.normal - 9) < 4 && o.silencio < -60, o]; },
    'tu-voz-en-el-synthi/subir': async () => { const o = await voz(250); return [o.suya < directa.suya - 30 && o.lado > o.suya + 15 && o.silencio < -60, o]; },
    'tu-voz-en-el-synthi/cerrar': async () => { const n = await callado(); return [n < -80, n]; },
    // Lo que suena es un zumbido, y la voz de prueba solo mueve su filtro
    'la-voz-manda/escuchar': async () => { const n = await callado(); return [n < -80, n]; },
    'la-voz-manda/al-mando': async () => { const n = await callado(); return [n < -80, n]; },
    'la-voz-manda/mandar': async () => { directa = await voz(); return [directa.fuerte > -31 && directa.fuerte > directa.floja + 7 && directa.floja > directa.silencio + 20, directa]; },
    'la-voz-manda/tope': async () => { const o = await voz(); return [o.floja > -27 && Math.abs(o.fuerte - o.floja) < 3, o]; },
    'la-voz-manda/al-reves': async () => { const o = await voz(0, true); return [o.silencio > -33 && o.silencio > o.floja + 5 && o.floja > o.normal + 6 && o.normal > o.fuerte + 5, o]; },
    'la-voz-manda/la-tuya': async () => { const o = await voz(); return [Math.abs(o.fuerte + 24) < 4 && o.fuerte > o.floja + 23 && o.silencio < -65, o]; },
    // Sin voz, 320 Hz; con ella, la misma nota (Mi3, La3 y Mi4), y al callar, la última
    'canta-la-nota/escuchar': async () => { const o = await canto(); return [NOTAS.every(n => cerca(o[n], 320)), o]; },
    'canta-la-nota/cantar': async () => { const o = await canto(); return [cerca(o.grave, 164.81) && cerca(o.media, 220) && cerca(o.aguda, 329.63) && cerca(o.silencio, 329.63, 0.08), o]; },
    'canta-la-nota/encoger': async () => { const o = await canto(); return [cerca(o.aguda / o.grave, 2 ** 0.5), o]; },
    'canta-la-nota/a-duo': async () => { const o = await canto(); return [cerca(o.aguda / o.grave, 2) && cerca(o.media / o.grave, 4 / 3) && o.grave > 270 && o.grave < 560, o]; },
    'canta-la-nota/callar': async () => { const o = await canto(); return [cerca(o.aguda / o.grave, 2) && cerca(o.grave, 164.81) && Math.min(...o.niveles.slice(0, 3)) > -24 && o.niveles[3] < -38, o]; }
  }),
  'el-sonido-que-gira/un-viaje': async () => { const o = await giro(0, true); return [Math.abs(o.antes) < 2 && o.apretado > 10 && Math.abs(o.despues) < 4 && o.total < 8, o]; },
  // Las obras. El mar, a la izquierda; la ola tarda unos diez segundos en ir y venir
  'viento-y-mar/rumor': async () => { const o = await lados(); return [o.izquierda.nivel > -45 && o.izquierda.nivel - o.derecha.nivel > 3, o]; },
  'viento-y-mar/ola': async () => { const o = await vaivenDelMar(12000); return [o.arriba - o.abajo > 5 && o.arriba > -30, o]; },
  'viento-y-mar/silbido': async () => { const o = await lados(); return [o.derecha.nivel > -40, o]; },
  // La campana, a la izquierda; la sala y el gong, a la derecha
  'campana-y-gong/golpe': async () => { const o = await campanada(); return [o.golpe > -25 && o.golpe - o.cola > 15 && o.nota > Math.max(o.resta, o.suma) + 25, o]; },
  'campana-y-gong/metal': async () => { const o = await campanada(); return [o.golpe > -25 && o.golpe - o.cola > 15 && Math.min(o.resta, o.suma) > o.nota - 12, o]; },
  'campana-y-gong/campanero': async () => { seca = await campanario(40000); return [seca.golpes >= 4 && seca.canal2 < -80 && Math.max(...seca.graves) - Math.min(...seca.graves) > 15, seca]; },
  'campana-y-gong/sala': async () => { const o = await campanario(20000); return [Math.abs(o.canal2 - o.izquierda) < 8, o]; },
  'campana-y-gong/gong': async () => { const n = await gong(); return [n.at(-1) > -40, n.join(' ')]; },
  'campana-y-gong/fundir': async () => { const o = await campanario(30000), medio = (v) => v.reduce((a, b) => a + b, 0) / v.length; return [o.golpes >= 2 && medio(o.graves) > medio(seca.graves) + 60, o]; },
  // El bajo, a la izquierda, y quien le contesta, a la derecha
  'un-bajo-que-se-contesta/frase': hablan(f => f.der < -70, o => o.hz.every(h => Math.abs(h - 82) < 5)),
  'un-bajo-que-se-contesta/notas': hablan(undefined, o => Math.min(...o.hz) < 76 && Math.max(...o.hz) > 92),
  'un-bajo-que-se-contesta/eco': hablan(f => f.der > -24 && f.der - f.luego[0] > 3 && f.luego[0] > -30 && f.luego[1] < f.luego[0] - 12),
  'un-bajo-que-se-contesta/turnos': hablan(f => f.der < -26 && f.luego[0] > -13 && f.octava < -6),
  'un-bajo-que-se-contesta/otra-voz': hablan(f => f.der < -26 && f.luego[0] > -16 && f.luego[1] < f.luego[0] - 12 && f.octava > 6),
  'un-bajo-que-se-contesta/insistir': hablan(f => f.der < -26 && f.luego[0] > -16 && f.luego[1] > -26 && f.luego[2] > -37 && f.luego[0] > f.luego[1] + 4 && f.luego[1] > f.luego[2] + 4),
  'la-salida/nivel': async () => { const o = await lados(); return [o.izquierda.nivel > -30 && Math.abs(o.izquierda.nivel - o.derecha.nivel) < 0.5, o]; },
  'la-salida/izquierda': async () => { const o = await lados(); return [o.izquierda.nivel - o.derecha.nivel > 30, o]; },
  'la-salida/derecha': async () => { const o = await lados(); return [o.derecha.nivel - o.izquierda.nivel > 30, o]; },
  'la-salida/filtro': async () => { const o = await lados(); return [o.izquierda.claro > -12 && Math.abs(o.izquierda.nivel - o.derecha.nivel) < 0.5, o]; },
  'la-salida/canal-2': async () => { const o = await lados(); return [o.izquierda.b > o.izquierda.a && Math.abs(o.izquierda.b - o.derecha.b) < 0.5, o]; },
  'la-salida/repartir': async () => { const o = await lados(); return [o.izquierda.a - o.derecha.a > 30 && o.derecha.b > o.izquierda.b + 5, o]; },
  // Un golpe de 0,15 s y lo que queda: cada décima, lo que suena. Seco, a las 3 no hay nada; con muelles, al segundo aún baja la cola
  ...Object.fromEntries(Object.entries({
    seco: n => n[0] > -30 && n[4] < -80,
    desviar: n => Math.max(...n) < -90,
    level: n => n[0] > -30 && n[4] < -80,
    mix: n => n[0] > -30 && n[4] < n[0] - 8 && n[4] > -52 && n[10] > -68 && n[17] < n[4] - 15,
    'solo-muelles': n => n[0] > -34 && n[4] < n[0] - 4 && n[4] > -46 && n[10] > -60 && n[17] < n[4] - 15,
    antes: n => n[0] > -30 && n[4] < -75,
    'al-final': n => n[0] > -30 && n[4] < n[0] - 8 && n[4] > -52 && n[10] > -68
  }).map(([paso, vale]) => [`reverberacion-de-muelle/${paso}`, async () => { await page.waitForTimeout(3500); const n = await gate(150, 1900); return [vale(n), n.join(' ')]; }])),
  // El golpe y sus repeticiones, cada décima: a 10, una al medio segundo; a 7, pegada; con Feedback, cada 0,27 s. El silbido tarda 7 s en llegar
  // arriba, y con Level a 3 no pasa de lo que sonaba el golpe
  ...Object.fromEntries(Object.entries({
    seco: n => n[0] > -30 && n[4] < -80,
    desviar: n => n[0] > -30 && n[4] < -80,
    mix: n => n[0] > -30 && n[4] < -70 && Math.max(n[5], n[6], n[7]) > -36 && n[10] < -70,
    delay: n => n[0] > -30 && n[4] < -60,
    feedback: n => { const c = [[2, 4], [5, 7], [7, 10], [10, 12]].map(([a, b]) => Math.max(...n.slice(a, b))); return c[0] > -36 && c.every((v, i) => !i || v < c[i - 1] - 3) && c[3] > -70 && n[18] < -62; },
    'sin-fin': n => Math.min(...n) > -40 && Math.max(...n) < -20,
    volver: n => n[0] > -40 && Math.max(n[2], n[3], n[4]) > -48 && n[7] < -70
  }).map(([paso, vale]) => [`el-eco/${paso}`, async () => { await page.waitForTimeout(paso === 'sin-fin' ? 9000 : 4000); const n = await gate(150, 1900); return [vale(n), n.join(' ')]; }])),
  'azar/que-es': async () => { const o = await saltos(2000); return [o.semitonos < 0.1 && o.volumen > -35, o]; },
  'azar/a-la-altura': async () => { const o = await saltos(9000); return [o.semitonos > 5 && o.semitonos < 18 && o.porSegundo > 1.3 && o.porSegundo < 2.4 && o.larga < 1.6, o]; },
  'azar/a-tope': async () => { const o = await saltos(9000); return [o.semitonos > 22 && o.porSegundo > 1.3 && o.porSegundo < 2.4, o]; },
  'azar/mean': async () => { const o = await saltos(5000); return [o.semitonos > 7 && o.semitonos < 18 && o.porSegundo > 6, o]; },
  'azar/variance': async () => { const o = await saltos(14000); return [o.semitonos > 5 && o.larga > 0.6 && o.larga > 4 * o.corta, o]; },
  'azar/temblor': async () => { const o = await saltos(5000); return [o.semitonos > 0.2 && o.semitonos < 1.5 && o.porSegundo > 3, o]; },
  'tremolo/pin': async () => { const o = await vaiven(1500); return [o.va < 1.5 && o.volumen > -30, o]; },
  'tremolo/tremolo': async () => { const o = await vaiven(2500); const n = await oye(2); return [o.va > 6 && o.va < 12 && o.porSegundo > 5.5 && o.porSegundo < 7 && n.semitonos < 0.1, { ...o, semitonos: n.semitonos }]; },
  'tremolo/despacio': async () => { const o = await vaiven(5000); return [o.va > 6 && o.va < 12 && o.porSegundo > 0.7 && o.porSegundo < 1.4, o]; },
  'tremolo/a-golpes': async () => { const o = await vaiven(3500); return [o.va > 14 && o.enMedio < 0.2 && o.porSegundo > 1.7 && o.porSegundo < 2.4, o]; },
  'tremolo/vibrato': async () => { const o = await vaiven(2000); const n = await oye(3); return [o.va < 1.5 && n.semitonos > 1 && n.semitonos < 3 && n.porSegundo > 5 && n.porSegundo < 7.5, { ...o, ...n }]; },

  // Los de manejar el Synthi
  'los-mandos/girar': async () => { const o = await oye(); return [o.rms > 0.05 && o.hz > 250, o]; },
  'los-mandos/a-su-sitio': async () => { const o = await oye(); return [Math.abs(o.hz - 250) < 2, o.hz]; },
  'los-mandos/deshacer': async () => { const o = await oye(); return [Math.abs(o.hz - 250) < 2, o.hz]; },
  'dos-matrices/sonido': async () => { const o = await dos(); return [o.uno > -30 && o.otro < o.uno - 40, o]; },
  'dos-matrices/sumar': async () => { const o = await dos(); return [Math.abs(o.uno - o.otro) < 2 && Math.abs(o.quinta - 7) < 0.1, o]; },
  'dos-matrices/quitar': async () => { const o = await oye(3); return [o.rms > 0.03 && o.semitonos > 0.5 && o.semitonos < 3, o]; },
  'pines-y-colores/blanco': async () => { const o = await oye(); blanco = o.rms; return [o.rms > 0.05, o]; },
  'pines-y-colores/verde': async () => { const db = 20 * Math.log10((await oye()).rms / blanco); return [db > 1.5 && db < 5, db]; },
  'pines-y-colores/morado': async () => { const db = 20 * Math.log10((await oye()).rms / blanco); return [db > -22 && db < -18, db]; },
  'pines-y-colores/ordenes': async () => { const o = await oye(3); return [o.semitonos > 12 && o.porSegundo > 5 && o.porSegundo < 7.5, o]; },
  'pines-y-colores/vibrato': async () => { const o = await oye(3); return [o.semitonos > 0.8 && o.semitonos < 3.5, o]; },
  'pines-y-colores/rojo': async () => { const o = await onda(); return [o.pico > 0.15, o]; },
  'seguir-la-senal/oscilador': async () => { const o = await oye(); reposo = await aguja(); return [o.rms < 1e-4, o.rms]; },
  'seguir-la-senal/pin': async () => { const [o, a] = [await oye(), await aguja()]; return [o.rms < 1e-4 && Math.abs(a - reposo) < 0.5, { rms: o.rms, a }]; },
  'seguir-la-senal/nivel': async () => { const [o, a] = [await oye(), await aguja()]; return [o.rms > 0.05 && a - reposo > 5, { rms: o.rms, a }]; },
  'seguir-la-senal/pantalla': async () => { const o = await onda(); return [o.pico > 0.15, o]; },
  'guardar-y-grabar/cargar': async () => { const o = await oye(3); return [o.rms > 0.05 && o.semitonos > 0.5 && o.semitonos < 3 && Math.abs(o.hz - 250) < 15, o]; },

  // Los teclados: se toca, y se mide lo que ha salido
  'teclado-altura/nada': async () => { const [a, b] = await alturas(48, 72); return [a > 100 && Math.abs(a - b) < 0.5, { a, b }]; },
  'teclado-altura/pin-altura': async () => { const o = await oye(); return [o.hz > 200, o.hz]; },
  'teclado-altura/melodia': async () => { const h = await alturas(60, 64, 72); return [cents(h[1], h[0], 400) && cents(h[2], h[0], 1200) && Math.abs((await oye()).hz - h[2]) < 3, h]; },
  'teclado-altura/transportar': async () => { const [h] = await alturas(60); return [Math.abs(h - 528) > 60, h]; },
  'teclado-disparo/pin-disparo': async () => { const o = await nota(60); return [o.suena < -80, o]; },
  'teclado-disparo/tocar': async () => { const o = await nota(60); return [o.suena > -30 && o.despues < -60, o]; },
  'teclado-disparo/cola': async () => { const o = await nota(60); return [o.suena > -30 && o.despues > -40 && o.despues < o.suena - 3 && Math.abs(o.hz - o.hzDespues) < 2, o]; },
  'teclado-pulsacion/iguales': async () => { const o = await fuerzas(); return [Math.abs(o.dif) < 0.5 && o.fuerte > -40, o]; },
  'teclado-pulsacion/distintas': async () => { const o = await fuerzas(); return [o.dif > 12, o]; },
  'teclado-pulsacion/al-reves': async () => { const o = await fuerzas(); return [o.dif < -12, o]; },
  'teclado-pulsacion/brillo': async () => { const o = await fuerzas(); return [o.armFuerte[2] - o.armFloja[2] > 10 && o.floja > -45, o]; },
  'teclado-ligar/ligar': async () => { const n = await ataques(); return [n[1] < n[0] - 8 && n[2] < n[0] - 8, n]; },
  'teclado-ligar/atacar': async () => { const n = await ataques(); return [Math.abs(n[1] - n[0]) < 4 && Math.abs(n[2] - n[0]) < 4, n]; },
  'deslizar-notas/saltar': async () => { const o = await viaje(); return [o.tarda <= 0.1, o]; },
  'deslizar-notas/en-medio': async () => { const o = await viaje(); return [o.tarda <= 0.1, o]; },
  'deslizar-notas/resbalar': async () => { const o = await viaje(); return [o.tarda >= 0.4 && o.tarda < 1.6, o]; },
  'dos-teclados/juntos': async () => {
    const o = await page.evaluate(async () => {
      S.on('lower', 48); S.on('upper', 72); await S.espera(300);
      const uno = await S.graba(() => S.espera(500));
      const dos = await S.graba(() => S.espera(500), S.app.engine.outputBuses[1].outputNode);
      S.off('lower', 48); S.off('upper', 72);
      return { arriba: S.hz(uno.x), abajo: S.hz(dos.x), db: [S.db(S.rms(uno.x)), S.db(S.rms(dos.x))] };
    });
    return [cents(o.arriba, o.abajo, 2400) && o.db.every(d => d > -30), o];
  },

  // El secuenciador: lo que suena desde el principio de lo grabado
  'grabadora-de-gestos/repite': async () => { const o = await secuencia(3200); return [o.curva[0] < 90 && Math.max(...o.curva) > 500, o.curva.join(' ')]; },
  'grabadora-de-gestos/al-filtro': async () => { const o = await secuencia(300); return [Math.max(...o.curva) < 70, o.curva]; },
  'grabadora-de-gestos/otra-vez': async () => { const o = await secuencia(3200, { f: 66 }); return [Math.max(...o.brillo) - Math.min(...o.brillo) > 20 && Math.max(...o.curva) < 70, o.brillo.join(' ')]; },
  'reloj-del-secuenciador/sin-reloj': async () => { const o = await secuencia(1500, { botones: [] }); return [o.notas.length === 1 && Math.abs(o.notas[0] - 132) < 2, o.notas]; },
  'reloj-del-secuenciador/pin-reloj': async () => { const o = await secuencia(4000); return [escala(o.notas) && o.notas.length > 13 && o.notas.length < 20, o.notas.map(Math.round).join(' ')]; },
  'reloj-del-secuenciador/velocidad': async () => { const o = await secuencia(4000); return [escala(o.notas) && o.notas.length > 35, o.notas.length]; },
  'reloj-del-secuenciador/parar': async () => { const o = await secuencia(1000, { botones: [] }); return [o.notas.length === 1 && o.db > -40, o.notas]; },
  'reloj-del-secuenciador/a-mano': async () => {
    const h = [];
    for (const b of [[], ['stepForward'], ['stepReverse']]) h.push((await secuencia(400, { botones: b })).notas[0]);
    return [Math.abs(h[0] - h[2]) < 1 && Math.abs(h[0] - h[1]) > 5, h];
  },
  'reloj-del-secuenciador/al-reves': async () => {
    // Adelante unos pasos, para que haya camino de vuelta
    await secuencia(3000);
    const o = await secuencia(3500, { botones: ['runReverse'] });
    return [o.notas.slice(1, 6).filter((h, i) => h < o.notas[i]).length >= 4 && await page.evaluate(() => window._synthApp._sequencerModule.marcha.desborde), o.notas.map(Math.round).join(' ')];
  },
  'graba-una-melodia/escuchar': async () => { const o = await secuencia(6500); return [acorde(o.notas) && Math.min(...o.niveles) < -60, `${o.notas} | ${o.niveles}`]; },
  'graba-una-melodia/despacio': async () => { const o = await secuencia(12000); return [acorde(o.notas), o.notas]; },
  'escribir-sin-tocar/escuchar': async () => { const o = await secuencia(3600); return [campanero(o.notas), o.notas.map(Math.round).join(' ')]; },
  'escribir-sin-tocar/canon': async () => { const o = await secuencia(2000); return [campanero(o.notas), o.notas.map(Math.round).join(' ')]; },
  'atrapa-el-azar/pin-azar': async () => { const o = await secuencia(2500, { botones: [] }); return [o.notas.length === 1, o.notas]; },
  'atrapa-el-azar/otra-vez': async () => {
    const [a, b] = [await secuencia(3500), await secuencia(3500)];
    const iguales = a.notas.slice(0, 6).filter((h, i) => Math.abs(1200 * Math.log2(h / b.notas[i])) < 10).length;
    return [a.notas.length >= 6 && iguales >= 5, `${a.notas.map(Math.round).join(' ')} | ${b.notas.map(Math.round).join(' ')}`];
  },
  'corregir-un-paso/oir': async () => { const o = await secuencia(3600); return [salen(o.notas, [0, 2, 6, 0, 4, 5, 7]), redondas(o.notas)]; },
  'corregir-un-paso/buscar': async () => { const o = await secuencia(400, { botones: [] }); return [cents(o.notas[0], 132, 3000), o.notas]; },
  'corregir-un-paso/escuchar': async () => { const o = await secuencia(3600); return [salen(o.notas, [0, 2, 4, 0, 4, 5, 7]), redondas(o.notas)]; },
  'otra-capa/oir': async () => { const o = await secuencia(3400); return [bajo(o.notas) && Math.max(...o.agudo) < 8, `${redondas(o.notas)} | ${o.agudo}`]; },
  'otra-capa/pines': async () => { const o = await secuencia(3400); return [bajo(o.notas) && Math.max(...o.agudo) < 8, `${redondas(o.notas)} | ${o.agudo}`]; },
  'otra-capa/juntas': async () => { const o = await secuencia(6800); return [bajo(o.notas) && Math.max(...o.agudo) > 3 * Math.min(...o.agudo), `${redondas(o.notas)} | ${o.agudo}`]; },
  'otra-capa/despacio': async () => { const o = await secuencia(6800); return [bajo(o.notas), redondas(o.notas)]; },
  'que-se-repita-sola/oir': async () => { const o = await secuencia(4000); return [cents(o.notas.at(-1), 132, 0), redondas(o.notas)]; },
  'que-se-repita-sola/marcar': async () => { const o = await secuencia(400, { botones: [] }); return [cents(o.notas[0], 132, 2400), o.notas]; },
  'que-se-repita-sola/girar': async () => { const o = await secuencia(6500, { botones: [] }); return [salen(o.notas, [0, 2, 4, 0, 4, 5, 7, 0, 2, 4]) && Math.min(...o.notas) > 500, redondas(o.notas)]; },
  'relojes-raros/quitar': async () => { const o = await secuencia(1500, { botones: [] }); return [o.notas.length === 1 && o.db > -40, o.notas]; },
  'relojes-raros/oscilador': async () => { const o = await pasos(5000); return [o.n > 14 && o.n < 22 && o.desigual < 1.3, o]; },
  'relojes-raros/acelerar': async () => { const o = await pasos(4000); return [o.n > 24 && o.n < 42 && o.desigual < 1.5, o]; },
  'relojes-raros/dos': async () => { const o = await pasos(6000); return [o.n > 20 && o.desigual > 1.35, o]; },
  'relojes-raros/azar': async () => { const o = await pasos(8000); return [o.n > 8 && o.desigual > 2, o]; },
  'octava-afinada/desafinado': async () => { const c = await contra(60); return [c < -170 && c > -210, c]; },
  'octava-afinada/afinar': async () => { const c = await contra(60); return [Math.abs(c) < 4, c]; },
  'octava-afinada/comprobar': async () => { const c = [await contra(36), await contra(84)]; return [Math.abs(c[0] + 2400) < 5 && Math.abs(c[1] - 2400) < 8, c]; },
  'octava-afinada/cuartos': async () => { const h = await alturas(60, 61, 72); return [cents(h[1], h[0], 50) && cents(h[2], h[0], 600), h]; },
  'teclados-de-acuerdo/graves': async () => { const c = await entre(36); return [c > 100 && c < 200, c]; },
  'teclados-de-acuerdo/unisono': async () => { const c = await entre(36); return [Math.abs(c) < 3, c]; },
  'teclados-de-acuerdo/agudos': async () => { const c = await entre(72); return [c < -60, c]; },
  'teclados-de-acuerdo/pitch': async () => { const c = await entre(72); return [Math.abs(c) < 4, c]; },
  'teclados-de-acuerdo/comprobar': async () => { const c = await entre(60); return [Math.abs(c) < 5, c]; },
  'secuenciador-afinado/quieta': async () => { const c = await bailan(60); return [c[0] < 5, c]; },
  'secuenciador-afinado/baila': async () => { const c = await bailan(50); return [c[0] > 25 && c[0] < 40, c]; },
  'secuenciador-afinado/pitch': async () => { const c = await bailan(50); return [c[0] < 5, c]; },
  'secuenciador-afinado/todo-el-teclado': async () => { const c = await bailan(36, 45, 57, 66, 78, 89, 96); return [Math.max(...c) < 5, c]; },
  'secuenciador-afinado/corta': async () => { const c = await contra(60); return [c < -130 && c > -190, c]; },
  'secuenciador-afinado/nivel': async () => { const c = await contra(60); return [Math.abs(c) < 6, c]; },
  'secuenciador-afinado/comprobar': async () => { const c = [await contra(36), await contra(84)]; return [Math.abs(c[0] + 2400) < 6 && Math.abs(c[1] - 2400) < 8, c]; }
};

/** Lo fuerte que suena el pin blanco, para comparar los demás. */
let blanco = 0;
/** Dónde está la aguja del canal 1 sin nada. */
let reposo = 0;
/** Los osciladores 1 y 2 de «Las dos matrices», por separado: sus dB y los semitonos que van del uno al otro. */
const dos = () => page.evaluate(async () => {
  const { x } = await S.graba(() => S.espera(1000));
  const fuerza = (de, a) => {
    let mejor = [-200, 0];
    for (let f = de; f < a; f += 0.5) {
      let [re, im] = [0, 0];
      for (let i = 0; i < x.length; i++) {
        const v = x[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / x.length));
        re += v * Math.cos(2 * Math.PI * f * i / S.sr); im += v * Math.sin(2 * Math.PI * f * i / S.sr);
      }
      const db = S.db(4 * Math.hypot(re, im) / x.length);
      if (db > mejor[0]) mejor = [db, f];
    }
    return mejor;
  };
  const [[uno, f1], [otro, f2]] = [fuerza(245, 285), fuerza(365, 425)];
  return { uno, otro, f1, f2, quinta: +(12 * Math.log2(f2 / f1)).toFixed(2) };
});
/** El ángulo de la aguja del canal 1. */
const aguja = () => page.evaluate(() => {
  const a = document.querySelector('.voltmeter__needle').closest('svg').querySelector('.voltmeter__needle, .voltmeter__needle-group');
  return Number(/rotate\((-?[\d.]+)/.exec([...a.closest('svg').querySelectorAll('.voltmeter__needle-group, .voltmeter__needle')].map(e => `${e.getAttribute('transform')} ${e.style.transform}`).join(' '))?.[1]);
});
/** Lo que se mueve el haz del osciloscopio de arriba abajo, en partes de la pantalla. */
const onda = () => page.evaluate(async () => {
  await new Promise(r => setTimeout(r, 1200));
  const c = document.querySelector('.gould-screen');
  const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  let [min, max] = [c.height, 0];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const i = 4 * (y * c.width + x);
    if (data[i + 3] > 60 && data[i + 1] > 120) { min = Math.min(min, y); max = Math.max(max, y); }
  }
  return { pico: +((max - min) / c.height).toFixed(2) };
});

/** Lo fuerte que suena cada décima: con el pulsador GATE de la envolvente 1, con una tecla, o sin tocar nada. */
const gate = (ms, cola) => page.evaluate(async ([ms, cola]) => S.niveles((await S.gate(ms, cola)).x, 0.1), [ms, cola]);
const tecla = (n, ms, cola) => page.evaluate(async ([n, ms, cola]) => { await S.espera(700); return S.niveles(await S.nota('upper', n, { ms, cola }), 0.1); }, [n, ms, cola]);
/** Lo que se mueve el sonido: cuánto va y viene el volumen y lo claro que suena, en dB, las veces por segundo, y la parte del tiempo que pasa a medio camino. */
const vaiven = (ms) => page.evaluate(async (ms) => {
  await S.espera(500);
  const { x } = await S.graba(() => S.espera(ms));
  const fino = (y, paso) => S.niveles(y, paso).slice(2, -2).map(v => Math.max(v, -90));
  const recorre = (v) => Math.max(...v) - Math.min(...v);
  const v = fino(x, 0.02);
  const medio = (Math.max(...v) + Math.min(...v)) / 2;
  const cruces = v.flatMap((n, i) => (i && v[i - 1] < medio && n >= medio ? [i] : []));
  const [a, b] = [fino(x, 0.1), fino(x.map((n, i) => (i ? n - x[i - 1] : 0)), 0.1)];
  const claros = b.flatMap((n, i) => (a[i] > -80 ? [n - a[i]] : []));
  const va = recorre(v);
  const que = va > 12 ? v : claros;
  const [alto, bajo] = [Math.max(...que), Math.min(...que)];
  return {
    va, claro: recorre(claros), volumen: Math.round(S.db(S.rms(x))),
    porSegundo: cruces.length > 1 ? +((cruces.length - 1) / ((cruces.at(-1) - cruces[0]) * 0.02)).toFixed(2) : 0,
    enMedio: +(que.filter(n => n > bajo + (alto - bajo) * 0.25 && n < alto - (alto - bajo) * 0.25).length / que.length).toFixed(2)
  };
}, ms);
/** Lo fuerte que está la nota de `f` hercios, la del centro de la palanca, y lo claro que suena todo (dB). */
const palanca = (f) => page.evaluate(async (f) => {
  await S.espera(500);
  const { x } = await S.graba(() => S.espera(1000));
  const [nota, centro] = S.en(x, [f, 125], 0.4, 0.5);
  return { nota, centro, brillo: S.db(S.rms(x.map((n, i) => (i ? n - x[i - 1] : 0)))) - S.db(S.rms(x)) };
}, f);
/** Lo que sale por cada uno de los dos altavoces: lo fuerte, lo claro, y cuánto hay de cada oscilador. */
const lados = () => page.evaluate(async () => {
  await S.espera(700);
  const uno = async (n) => {
    const { x } = await S.graba(() => S.espera(700), S.app.engine.masterGains[n]);
    const nivel = S.db(S.rms(x, 0.1));
    const [a, b] = S.en(x, [125, 375], 0.1, 0.6);
    return { nivel, claro: +(S.db(S.rms(x.map((v, i) => (i ? v - x[i - 1] : 0)), 0.1)) - nivel).toFixed(1), a, b };
  };
  const [izquierda, derecha] = await Promise.all([uno(0), uno(1)]);
  return { izquierda, derecha };
});
/** Lo que sale por el canal 1 al hablar: la voz fuerte, normal y floja, el silencio, y de la normal, su fundamental (147 Hz) y lo que sale a `lado` hercios de ella (dB). */
const voz = async (lado = 0, alReves = false) => {
  const { x, sr } = await page.evaluate(async (ms) => { await S.espera(500); const { x } = await S.graba(() => S.espera(ms)); return { x: Array.from(x), sr: S.sr }; }, (2 * VUELTA + 0.5) * 1000);
  const db = (v) => +(20 * Math.log10(v + 1e-9)).toFixed(1);
  const rms = (x) => db(Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length));
  const { fuerte, normal, floja, silencio } = alineada(x, sr, { alReves });
  const en = (f) => {
    let [re, im] = [0, 0];
    normal.forEach((v, i) => { const w = v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / normal.length)); re += w * Math.cos(2 * Math.PI * f * i / sr); im += w * Math.sin(2 * Math.PI * f * i / sr); });
    return db(4 * Math.hypot(re, im) / normal.length);
  };
  return { fuerte: rms(fuerte), normal: rms(normal), floja: rms(floja), silencio: rms(silencio), suya: en(146.83), lado: en(146.83 + lado) };
};
const NOTAS = ['grave', 'media', 'aguda', 'silencio'];
const cerca = (a, b, margen = 0.04) => Math.abs(a / b - 1) < margen;
/** Lo que canta el Synthi mientras canta la voz de prueba, que es la que marca las partes: los hercios de cada nota y al callar, y sus niveles (dB). */
const canto = async () => {
  const { v, x, sr } = await page.evaluate(async (ms) => {
    await S.espera(500);
    const ya = S.espera(ms);
    const [v, s] = await Promise.all([S.app.inputAmplifiers.gainNodes[0], undefined].map(n => S.graba(() => ya, n)));
    return { v: Array.from(v.x), x: Array.from(s.x), sr: S.sr };
  }, (2 * VUELTA + 0.5) * 1000);
  const partes = alineada(v, sr, { de: x });
  return page.evaluate(([partes, notas]) => {
    const ondas = notas.map(n => Float32Array.from(partes[n]));
    return { ...Object.fromEntries(notas.map((n, i) => [n, S.hz(ondas[i])])), niveles: ondas.map(o => S.db(S.rms(o))) };
  }, [partes, NOTAS]);
};
let directa;
/** Una vuelta entera de la voz de prueba, con la entrada cerrada: lo más que suena (dB). */
const callado = () => page.evaluate(async (ms) => { await S.espera(1000); const { x } = await S.graba(() => S.espera(ms)); return +(20 * Math.log10(x.reduce((a, v) => Math.max(a, Math.abs(v)), 1e-9))).toFixed(1); }, VUELTA * 1000);
/** Los dos lados a la vez, en `ms`: cuánto le saca la izquierda a la derecha, lo más y lo menos, lo que cambia el total (dB) y las idas y vueltas
 *  por segundo. Con `gate`, apretando el pulsador de la envolvente 1 a mitad: la diferencia antes, apretado y después de soltarlo. */
const giro = (ms, gate) => page.evaluate(async ([ms, gate]) => {
  const { pulsados } = await import('./assets/js/core/pulsados.js');
  await S.espera(gate ? 5000 : 700);
  const ya = (async () => {
    if (!gate) return S.espera(ms);
    await S.espera(1000); pulsados.pulsar('gate/1', true); await S.espera(3000); pulsados.soltar('gate/1'); await S.espera(6000);
  })();
  const [a, b] = (await Promise.all([0, 1].map(n => S.graba(() => ya, S.app.engine.masterGains[n])))).map(({ x }) => S.niveles(x, 0.04).slice(3, -3));
  const d = a.map((v, i) => v - b[i]);
  const total = a.map((v, i) => 10 * Math.log10(10 ** (v / 10) + 10 ** (b[i] / 10)));
  const recorre = (v) => +(Math.max(...v) - Math.min(...v)).toFixed(1);
  const cruces = d.flatMap((v, i) => (i && d[i - 1] < 0 && v >= 0 ? [i] : []));
  const en = (s) => +d[Math.round(s / 0.04) - 3].toFixed(1);
  return {
    izquierda: Math.max(...d), derecha: -Math.min(...d), vaIzquierda: recorre(a), vaDerecha: recorre(b), total: recorre(total), fuerte: +Math.max(...total).toFixed(1),
    salto: +Math.max(...total.slice(1).map((v, i) => Math.abs(v - total[i]))).toFixed(1),
    porSegundo: cruces.length > 1 ? +((cruces.length - 1) / ((cruces.at(-1) - cruces[0]) * 0.04)).toFixed(2) : 0,
    ...(gate ? { antes: en(0.6), apretado: en(3.8), despues: en(9.5) } : {})
  };
}, [ms, gate]);
/** Una nota que salta: cuántos semitonos abarca, los saltos por segundo, y lo que duran la más corta y la más larga. */
const saltos = (ms) => page.evaluate(async (ms) => {
  await S.espera(500);
  const { x } = await S.graba(() => S.espera(ms));
  const hz = S.curva(x, 0.025).slice(1, -1).filter(Boolean);
  const cents = (a, b) => Math.abs(1200 * Math.log2(a / b));
  const donde = hz.flatMap((h, i) => (i && cents(h, hz[i - 1]) > 8 ? [i] : [])).filter((n, i, a) => !i || n - a[i - 1] > 1);
  const duran = donde.slice(1).map((n, i) => (n - donde[i]) * 0.025);
  return {
    semitonos: +(cents(Math.max(...hz), Math.min(...hz)) / 100).toFixed(1), volumen: Math.round(S.db(S.rms(x))),
    porSegundo: +(donde.length / ms * 1000).toFixed(1), corta: +Math.min(9, ...duran).toFixed(2), larga: +Math.max(0, ...duran).toFixed(2)
  };
}, ms);
const sola = (ms) => page.evaluate(async (ms) => { await S.espera(700); return S.niveles((await S.graba(() => S.espera(ms))).x, 0.1); }, ms);
/** Cuántas veces vuelve a empezar en `ms`; con `n`, con esa tecla bajada. */
const vueltas = (ms, n) => page.evaluate(async ([ms, n]) => {
  await S.espera(700);
  const x = n ? await S.nota('upper', n, { ms }) : (await S.graba(() => S.espera(ms))).x;
  const v = S.niveles(x, 0.01).map(d => Math.max(d, -90));
  const [techo, suelo] = [Math.max(...v), Math.min(...v)];
  let [abajo, cuantas] = [true, 0];
  for (const d of v) {
    if (d < suelo + (techo - suelo) * 0.3) abajo = true;
    else if (abajo && d > techo - (techo - suelo) * 0.2) { abajo = false; cuantas++; }
  }
  return cuantas;
}, [ms, n]);
/** Lo que hay de agudo cada décima, sin contar lo fuerte que suena. */
const agudo = (ms) => page.evaluate(async (ms) => {
  const { x } = await S.graba(() => S.espera(ms));
  return Array.from({ length: Math.floor(ms / 100) }, (_, i) => {
    const t = x.slice(i * 0.1 * S.sr, (i + 1) * 0.1 * S.sr);
    return Math.round(1000 * S.rms(t.slice(1).map((v, k) => v - t[k])) / S.rms(t));
  });
}, ms);
/** Los semitonos que hay de la nota más grave a la más aguda. */
const sube = (ms) => page.evaluate(async (ms) => {
  const h = S.curva((await S.graba(() => S.espera(ms))).x, 0.05).filter(Boolean);
  return +(12 * Math.log2(Math.max(...h) / Math.min(...h))).toFixed(1);
}, ms);
/** Lo que tarda una tecla en caer 30 dB, en segundos. */
const cae = (n) => page.evaluate(async (n) => {
  await S.espera(700);
  const v = S.niveles(await S.nota('upper', n, { ms: 5000 }), 0.05);
  const alto = v.indexOf(Math.max(...v));
  const i = v.findIndex((d, k) => k > alto && d < v[alto] - 30);
  return i < 0 ? 5 : +((i - alto) * 0.05).toFixed(2);
}, n);
/** Cuándo entran las otras dos notas, contando desde el do; null si no entran. */
const turnos = () => page.evaluate(async () => {
  await S.espera(2500);
  const { x } = await S.graba(() => S.espera(5500));
  const paso = 0.04;
  const [uno, sol, do2] = [132, 198, 264].map((h) => {
    const v = Array.from({ length: Math.floor(5.5 / paso) }, (_, i) => S.en(x, [h], i * paso, (i + 1) * paso)[0]);
    // Entra: bien por encima de como estaba, y venía del silencio
    return v.flatMap((d, i) => (i > 1 && d > -32 && v[i - 1] <= -32 ? [i * paso] : []));
  });
  const detras = (lista) => { const t = lista.find(t => t >= uno[0] - 0.06); return t === undefined ? null : +(t - uno[0]).toFixed(2); };
  return { do: uno, sol: detras(sol), do2: detras(do2) };
});

const cents = (a, b, cuantos, holgura = 6) => Math.abs(1200 * Math.log2(a / b) - cuantos) < holgura;
/** Lo que suena ahora, en dB de pico: los `n` primeros armónicos de `f`. */
const espectro = (f, n) => page.evaluate(async ([f, n]) => { await S.espera(300); return S.armonicos(f, n); }, [f, n]);
/** Los hercios que da el oscilador 1 según su mando. */
const hzOsc1 = () => page.evaluate(async () => {
  const { mandosDe } = await import('./assets/js/sala/mandos.js');
  return 250 * 2 ** ((mandosDe(S.app).get('osc/1/frequency').leer() - 6) * 1.6);
});
/** Lo que marca el frecuencímetro. */
const marca = () => page.evaluate(() => document.querySelector('.freq-meter-display').getAttribute('aria-label'));
/** Cuántas veces por segundo se hincha lo que suena, y cuánto, en dB. */
const temblor = (ms = 3000) => page.evaluate(async (ms) => {
  await S.espera(500);
  const { x } = await S.graba(() => S.espera(ms));
  const db = Array.from(S.niveles(x, 0.02));
  const v = db.map(d => 10 ** (d / 20));
  const media = v.reduce((a, b) => a + b, 0) / v.length;
  let n = 0, abajo = v[0] < media;
  for (const y of v) { if (y < media * 0.9) abajo = true; else if (y > media * 1.1 && abajo) { n++; abajo = false; } }
  return { porSegundo: +(n / (ms / 1000)).toFixed(1), hondo: Math.max(...db) - Math.min(...db) };
}, ms);
/** El ruido, en dB sobre lo que tiene hacia 1000 Hz: lo grave (125) y lo agudo (8000). */
const reparto = () => page.evaluate(async () => {
  await S.espera(1200);
  const { x } = await S.graba(() => S.espera(3000));
  const N = 1024, centros = [125, 1000, 8000], p = [0, 0, 0];
  for (let i = 0; i + N < x.length; i += N * 4) {
    const y = x.subarray(i, i + N);
    for (const [k, f] of centros.entries()) for (const g of [0.75, 0.9, 1, 1.15, 1.35]) p[k] += (10 ** (S.en(y, [f * g])[0] / 20)) ** 2;
  }
  const [grave, , agudo] = p.map(v => Math.round(10 * Math.log10(v / p[1])));
  return { grave, agudo, db: S.db(S.rms(x)) };
});
/** La nota de algo que tiembla: la de en medio de muchos trozos cortos. Con `n`, con esa tecla pulsada. */
const silbido = (n) => page.evaluate(async (n) => {
  if (n) S.on('upper', n);
  await S.espera(600);
  const { x } = await S.graba(() => S.espera(2500));
  if (n) S.off('upper', n);
  const h = S.curva(x, 0.1).sort((a, b) => a - b);
  return { hz: h[h.length >> 1], db: S.db(S.rms(x)) };
}, n);
/** Lo que suena por el canal 1 tras apretar unos botones del secuenciador: sus notas, su curva y lo fuerte. */
const secuencia = (ms, { botones = ['resetSequence', 'runForward'], f } = {}) => page.evaluate(async ({ ms, botones, f }) => {
  for (const b of botones) S.boton(b);
  await S.espera(60);
  const { x } = await S.graba(() => S.espera(ms));
  const trozos = Array.from({ length: Math.floor(ms / 400) }, (_, i) => [i * 0.4, (i + 1) * 0.4]);
  return { notas: S.tramos(x), curva: S.curva(x, 0.15), niveles: S.niveles(x, 0.1), db: S.db(S.rms(x)),
    // Lo que hay de agudo, toque la nota que toque: lo que cambia la onda de una muestra a otra, por lo fuerte que es
    agudo: trozos.map(([a, b]) => {
      const t = x.slice(a * S.app.engine.audioCtx.sampleRate, b * S.app.engine.audioCtx.sampleRate);
      return +(100 * S.rms(t.slice(1).map((v, i) => v - t[i])) / S.rms(t)).toFixed(1);
    }),
    // El sexto armónico, en dB sobre el primero
    ...(f && { brillo: trozos.map(([a, b]) => S.arm(x, f, 6, a, b)[5]) }) };
}, { ms, botones, f });
/** ¿Salen seguidas las notas de `de`, en semitonos sobre la primera, a menos de 5 cents? */
const salen = (notas, de) => notas.some((n, i) => notas.length >= i + de.length && de.every((s, k) => cents(notas[i + k], n, s * 100, 5)));
const escala = (notas) => salen(notas, [0, 2, 4, 5, 7, 9, 11, 12]);
/** Lo que toca «Hazlo por mí» al grabar, y lo que escribe. */
// En orden, aunque al cambiar de nota se cuele una medida a caballo entre dos
const acorde = (notas) => { let i = 0; const de = [0, 4, 7, 12]; for (const h of notas) if (i < 4 && cents(h, notas[0], de[i] * 100, 5)) i++; return i === 4; };
const campanero = (notas) => salen(notas, [0, 2, 4, 0, 4, 5, 7]);
const bajo = (notas) => salen(notas, [0, 7, 12, 15, 19, 15, 12, 7]);
const redondas = (notas) => notas.map(Math.round).join(' ');
/** Los pasos que da el secuenciador en `ms`, y cuántas veces más largo es el largo que el corto (sin contar los extremos). */
const pasos = (ms) => page.evaluate(async (ms) => {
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
  const d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b);
  const q = (p) => d[Math.floor(p * (d.length - 1))];
  return { n: t.length, desigual: +(q(0.85) / q(0.15)).toFixed(2) };
}, ms);
/** Lo que baila cada tecla mientras se graba (cents entre lo más grave y lo más agudo). */
const bailan = (...notas) => page.evaluate(async (notas) => {
  const r = [];
  for (const n of notas) {
    if (S.app._sequencerModule.marcha.paso > 850) S.boton('resetSequence');
    S.on('upper', n);
    await S.espera(300);
    const { x } = await S.graba(() => S.espera(2500));
    S.off('upper', n);
    const h = Array.from({ length: 24 }, (_, i) => S.hz(x, i * 0.1, (i + 1) * 0.1));
    r.push(S.cents(Math.max(...h), Math.min(...h)));
  }
  return r;
}, notas);
/** Los hercios de cada tecla del teclado de arriba. */
const alturas = (...notas) => page.evaluate(async (notas) => {
  const r = [];
  for (const n of notas) r.push(S.hz(await S.nota('upper', n), 0.2, 0.5));
  return r;
}, notas);
/** Una nota de medio segundo: decibelios mientras, y de 0,2 a 0,4 s después de soltarla. */
const nota = (n) => page.evaluate(async (n) => {
  await S.espera(1500);
  const x = await S.nota('upper', n, { cola: 500 });
  return { suena: S.db(S.rms(x, 0.2, 0.45)), despues: S.db(S.rms(x, 0.75, 0.95)), hz: S.hz(x, 0.2, 0.45), hzDespues: S.hz(x, 0.6, 0.8) };
}, n);
/** La misma tecla, floja y fuerte. */
const fuerzas = () => page.evaluate(async () => {
  const [a, b] = [await S.nota('upper', 60, { v: 26, cola: 700 }), await S.nota('upper', 60, { v: 106, cola: 700 })];
  const db = (x) => S.db(S.rms(x, 0.2, 0.45));
  const arm = (x) => S.arm(x, S.hz(b, 0.2, 0.45), 4, 0.2, 0.45);
  return { floja: db(a), fuerte: db(b), dif: +(db(b) - db(a)).toFixed(1), armFloja: arm(a), armFuerte: arm(b) };
});
/** Tres notas ligadas: lo fuerte que empieza cada una. */
const ataques = () => page.evaluate(async () => {
  const notas = [60, 64, 67];
  await S.espera(800);
  const { x, marcas } = await S.graba(async (marca) => {
    for (const [i, n] of notas.entries()) {
      marca(n);
      S.on('upper', n);
      if (i) S.off('upper', notas[i - 1]);
      await S.espera(700);
    }
    S.off('upper', notas.at(-1));
  });
  return marcas.map(([, t]) => S.db(S.rms(x, t + 0.03, t + 0.13)));
});
/** Dos octavas de un salto: lo que tarda la altura en llegar (s). */
const viaje = () => page.evaluate(async () => {
  await S.nota('upper', 48, { ms: 3000 });
  const x = await S.nota('upper', 72, { ms: 3000 });
  const curva = S.curva(x, 0.05);
  const [desde, hasta] = [curva[0], curva.at(-1)];
  return { desde, hasta, tarda: +(curva.findIndex(h => Math.abs(1200 * Math.log2(h / hasta)) < 60) * 0.05).toFixed(2) };
});
/** Lo que se aparta esa tecla de arriba del oscilador 2, que está quieto (cents). */
const contra = (n) => page.evaluate(async (n) => {
  await S.nota('upper', n);
  return S.cents(await S.solo(1, 2), await S.solo(2, 1));
}, n);
/** La misma tecla en los dos teclados: cuánto más alta va la de abajo (cents). */
const entre = (n) => page.evaluate(async (n) => {
  await S.nota('upper', n);
  await S.nota('lower', n);
  return S.cents(await S.solo(2, 1), await S.solo(1, 2));
}, n);

/** Lo que se ve de la tarjeta, y si algo se sale o no cabe. */
const tarjeta = () => page.evaluate(() => {
  const el = document.querySelector('.tutorial-tarjeta');
  const [m, r] = [el.querySelector('.tutorial-tarjeta__medio'), el.getBoundingClientRect()];
  // Lo que hay que ver sin mover la tarjeta: el texto y el dibujo. El dato, el pie y la fuente pueden quedar debajo
  const cajas = [...el.querySelectorAll('.tutorial-tarjeta__cuerpo :is(h2, svg, .tutorial-tarjeta__texto:not(.tutorial-tarjeta__texto--dato, .tutorial-tarjeta__texto--fuente))')]
    .map(e => e.getBoundingClientRect()).filter(r => r.height);
  const c = cajas.length && { top: Math.min(...cajas.map(r => r.top)), bottom: Math.max(...cajas.map(r => r.bottom)) };
  const visto = m.getBoundingClientRect();
  return {
    paso: el.querySelector('.tutorial-tarjeta__paso')?.textContent, hecho: el.classList.contains('esta-hecho'),
    dentro: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
    // Lo que se queda sin ver del paso de ahora (px)
    cortado: c ? Math.round(Math.max(0, c.bottom - visto.bottom) + Math.max(0, visto.top - c.top)) : 0,
    ancho: el.scrollWidth <= el.clientWidth + 1, texto: el.innerText
  };
});
const estado = () => page.evaluate(() => JSON.stringify(window._synthApp._serializeCurrentState().modules));
const cabe = async (que) => {
  const t = await tarjeta();
  comprobar(`${que}: la tarjeta cabe`, t.dentro && t.ancho && t.cortado <= 2, t.cortado > 2 ? `faltan ${t.cortado} px` : '');
  return t;
};

const { TUTORIALES } = await page.evaluate(() => import('./assets/js/tutoriales/catalogo.js').then(m => JSON.parse(JSON.stringify(m))));
await page.waitForSelector('.es-menu');
await espera(500);
await foto('menu');
const fabrica = await estado();
if (!corto) {
  await ponerOido(page);
  await page.evaluate(async () => {
    const { pulsados } = await import('./assets/js/core/pulsados.js');
    S.gate = (ms, cola = 0) => S.graba(async () => { pulsados.pulsar('gate/1', true); await S.espera(ms); pulsados.soltar('gate/1'); await S.espera(cola); });
  });
}
for (const t of TUTORIALES.filter(t => !cuales.length || cuales.includes(t.id))) {
  console.log(`\n— ${t.id}`);
  await page.evaluate(id => document.querySelector(`.es-menu [data-tutorial="${id}"]`).click(), t.id);
  await espera(600);
  await foto(`${t.id}-0-portada`);
  await cabe('portada');
  await pulsar('Empezar');
  for (const [i, p] of t.pasos.entries()) {
    await llegar();
    const n = i + 1;
    await foto(`${t.id}-${n}-${p.id}`);
    const antes = await cabe(p.id);
    comprobar(`${p.id}: es el paso ${n}`, antes.paso === `Paso ${n} de ${t.pasos.length}` && !antes.hecho, antes.paso);
    if (/undefined|\{/.test(antes.texto)) comprobar(`${p.id}: texto roto`, false, antes.texto);
    if (p.meta.mira) {
      if (await boton('Acércame').isEnabled()) { await pulsar('Acércame'); await llegar(); await foto(`${t.id}-${n}-${p.id}-cerca`); }
    } else {
      await pulsar('Hazlo por mí');
      // Hasta que se pueda seguir: ya está hecho y no se mueve nada
      await page.waitForFunction(() => [...document.querySelectorAll('.tutorial-tarjeta button')].some(b => b.textContent === 'Siguiente' && !b.disabled), null, { timeout: 60000 }).catch(() => {});
      await espera(400);
      await foto(`${t.id}-${n}-${p.id}-hecho`);
      comprobar(`${p.id}: hecho`, (await cabe(`${p.id}, hecho`)).hecho);
    }
    const oido = OIDO[`${t.id}/${p.id}`];
    if (oido && !corto) { const [ok, o] = await oido(); comprobar(`${p.id}: suena como dice`, ok, JSON.stringify(o)); }
    if (p.compara && !corto) {
      const ahora = await estado();
      const comparar = page.locator('.tutorial-tarjeta__fila button').first();
      const ir = () => (QUE === 'pc' ? comparar.click() : comparar.tap());
      await ir(); await espera(300);
      if (i === 1) await foto(`${t.id}-${n}-${p.id}-comparando`);
      const otro = await estado();
      await ir(); await espera(300);
      comprobar(`${p.id}: comparar va y vuelve`, otro !== ahora && await estado() === ahora);
    }
    await pulsar('Siguiente');
  }
  await espera(600);
  await foto(`${t.id}-fin`);
  const fin = await cabe('final');
  if (/undefined|\{/.test(fin.texto)) comprobar('final: texto roto', false, fin.texto);
  await pulsar('Ver todos los tutoriales');
  await page.waitForSelector('.es-menu');
  await espera(700);
  comprobar('queda hecho en el menú', await page.locator(`.es-menu [data-tutorial="${t.id}"].esta-hecho`).count() === 1);
  comprobar('y el Synthi, como estaba', await estado() === fabrica);
}
await foto('menu-hecho');
const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
comprobar('sin errores en la consola', !suyos.length, suyos.slice(0, 4).join(' | '));
await cerrar();
console.log(mal ? `\n${mal} mal` : '\ntodo bien');
process.exit(mal ? 1 : 0);
