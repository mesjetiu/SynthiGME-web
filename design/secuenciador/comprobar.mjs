#!/usr/bin/env node
// El secuenciador en el navegador, con los pines puestos y sus palancas y botones de verdad: lo que
// los tests de node no ven (la matriz, la vuelta de un pin a su propia entrada, lo que suena).
// Mide hercios y voltios. Sale con 1 si algo no va.
// Uso: node design/secuenciador/comprobar.mjs [trozo del nombre, o varios con |]      (WEB=../../docs para lo publicado)
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { abrir } from '../tutoriales/servir.mjs';

const { page, espera, errores, cerrar } = await abrir({ ancho: 1440, alto: 810, ...(process.env.WEB && { web: process.env.WEB }) });
// Lo publicado va empaquetado: las ayudas (filas y mandos por su nombre), que son módulos sueltos, se sirven de src
if (process.env.WEB) {
  await page.route('**/assets/js/**', (r) => {
    const f = new URL(r.request().url()).pathname, de = (w) => fileURLToPath(new URL(`${w}${f}`, import.meta.url));
    return !existsSync(de('../../docs')) && existsSync(de('../../src')) ? r.fulfill({ path: de('../../src'), contentType: 'text/javascript' }) : r.fallback();
  });
}
const solo = process.argv[2];
let mal = 0;
async function paso(nombre, fn) {
  if (solo && !new RegExp(solo).test(nombre)) return;
  await limpio();
  try { console.log(`BIEN ${nombre} · ${await fn() ?? ''}`); }
  catch (e) { mal++; console.log(`MAL  ${nombre} · ${e.message.split('\n')[0]}`); }
}
const pide = (ok, que) => { if (!ok) throw new Error(que); };
const cerca = (a, b, tol, que = '') => pide(Math.abs(a - b) <= tol, `${que} ${a} y no ${b}`);

await page.evaluate(async () => {
  const app = window._synthApp;
  const { celdaDe } = await import('./assets/js/tutoriales/filas.js');
  const { mandosDe } = await import('./assets/js/sala/mandos.js');
  await app.ensureAudio();
  await app.engine.audioCtx.resume();
  const sec = app._sequencerModule;
  const ctx = app.engine.audioCtx;
  const matrices = { audio: 'largeMatrixAudio', control: 'largeMatrixControl' };
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const mandos = mandosDe(app);
  const s = window.S = {
    app, sec, ctx, espera,
    pin(...que) { const c = celdaDe(que); app[matrices[que[0]]].getPinElement(c.r, c.c).click(); },
    boton: (b) => document.querySelector(`[data-button-name=${b}]`).click(),
    /** Deja la palanca grabando o no, con un clic si hace falta. */
    palanca(n, graba) { if (sec.switches[n] !== graba) document.querySelector(`[data-switch-name=${n}]`).click(); },
    mando(nombre, v) { mandos.get(nombre).poner(v); },
    teclado: app._keyboardModules.upper,
    async tecla(nota, ms) { s.teclado.noteOn(nota, 100); await espera(ms); s.teclado.noteOff(nota); },
    /** El visor, leído de sus segmentos. */
    visor() {
      const DE = { abcdef: '0', bc: '1', abdeg: '2', abcdg: '3', bcfg: '4', acdfg: '5', acdefg: '6', abc: '7', abcdefg: '8', abcdfg: '9', cdeg: 'o', aefg: 'f', adef: 'C', abcefg: 'A', def: 'l', '': '' };
      return [...document.querySelectorAll('.seq-event-time-display .seq-7seg')].map(d => DE[[...'abcdefg'].filter(x => d.querySelector(`.--${x}`).classList.contains('--on')).join('')] ?? '?').join('');
    },
    paso: () => +s.visor(),
    datos: (p) => [...sec._memoria.datos.subarray(p * 8, p * 8 + 7)],
    /** Voltios en un nodo ahora mismo, o durante `ms`. */
    async voltios(nodo, ms = 60) {
      const an = new AnalyserNode(ctx, { fftSize: 1024, smoothingTimeConstant: 0 });
      nodo.connect(an);
      const d = new Float32Array(1024), x = [];
      for (const hasta = performance.now() + ms; performance.now() < hasta;) { await espera(20); an.getFloatTimeDomainData(d); x.push(...d); }
      nodo.disconnect(an);
      return x.map(v => v * 4);
    },
    salida: async (id, ms) => (await s.voltios(sec.getOutputNode(id), ms)).at(-1),
    /** Hercios que salen por el canal 1, por pasos por cero, y lo fuerte. */
    async oye() {
      const an = new AnalyserNode(ctx, { fftSize: 8192, smoothingTimeConstant: 0 });
      app.engine.outputBuses[0].outputNode.connect(an);
      await espera(8192 / ctx.sampleRate * 1000 + 30);
      const d = new Float32Array(8192);
      an.getFloatTimeDomainData(d);
      an.disconnect();
      const c = [];
      for (let i = 1; i < d.length; i++) if (d[i - 1] <= 0 && d[i] > 0) c.push(i - 1 + d[i - 1] / (d[i - 1] - d[i]));
      return { hz: (c.length - 1) * ctx.sampleRate / (c.at(-1) - c[0]), rms: Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length) };
    }
  };
  // Una grabadora de verdad, muestra a muestra: mirar de vez en cuando se salta notas si la máquina va cargada
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('graba', class extends AudioWorkletProcessor {
    process(e) { this.port.postMessage(e.map(x => x[0]?.slice() ?? new Float32Array(128))); return true; } })`], { type: 'text/javascript' })));
  /** Graba el canal 1 y la llave 1 mientras dura `fn`; devuelve los hercios de cada nota. */
  s.notas = async (fn) => {
    const g = new AudioWorkletNode(ctx, 'graba', { numberOfInputs: 2, numberOfOutputs: 0 });
    const trozos = [];
    g.port.onmessage = (m) => trozos.push(m.data);
    app.engine.outputBuses[0].outputNode.connect(g, 0, 0);
    sec.getOutputNode('key1').connect(g, 0, 1);
    await fn();
    app.engine.outputBuses[0].outputNode.disconnect(g);
    sec.getOutputNode('key1').disconnect(g);
    const hz = [];
    for (let i = 0; i < trozos.length;) {
      const abierta = trozos[i][1][0] > 0.25, desde = i;
      while (i < trozos.length && (trozos[i][1][0] > 0.25) === abierta) i++;
      if (!abierta) continue;
      const x = trozos.slice(desde, i).flatMap(t => [...t[0]]).slice(4800); // sin el arranque
      const c = [];
      for (let k = 1; k < x.length; k++) if (x[k - 1] <= 0 && x[k] > 0) c.push(k - 1 + x[k - 1] / (x[k - 1] - x[k]));
      hz.push((c.length - 1) * ctx.sampleRate / (c.at(-1) - c[0]));
    }
    return { hz };
  };
  s.hasta = async (cond, ms = 15000) => { for (const t = performance.now(); !cond();) { if (performance.now() - t > ms) throw new Error('no llega: ' + cond); await espera(10); } };
  window.FABRICA = JSON.stringify(app._serializeCurrentState());
});

/** Todo de fábrica: sin pines, sin grabación, parado en el 0. */
async function limpio() {
  await page.evaluate(async () => {
    await S.app._applyPatch(JSON.parse(FABRICA));
    S.sec.setMemoria('');
    S.boton('masterReset');
    S.pin('audio', 'secuenciador/clock', 'secuenciador/clock');
    await S.espera(300);
  });
}
/** El teclado a la pista A, C o E y a las llaves: de 0 a 5 V. */
const conTeclado = () => page.evaluate(() => {
  S.pin('control', 'teclado/upper/pitch', 'secuenciador/voltageACE');
  S.pin('control', 'teclado/upper/gate', 'secuenciador/key');
  S.mando('teclado/upper/gateLevel', 5);
});

await paso('el montaje típico del Handbook: grabar, y oírlo afinado', async () => {
  await conTeclado();
  const r = await page.evaluate(async () => {
    S.pin('control', 'secuenciador/voltageA', 'osc/1/frequency');
    S.pin('audio', 'osc/1/sineSaw', 'env/1');
    S.pin('control', 'secuenciador/key1', 'env/1/key');
    S.pin('audio', 'env/1', 'salida/1');
    S.mando('osc/1/sineLevel', 10);
    S.mando('env/1/signalLevel', 10);
    S.mando('salida/1/level', 9); S.mando('salida/1/power', true);
    S.mando('secuenciador/clockRate', 8);
    S.mando('secuenciador/key1', 5);
    const porOctava = 36 * 7 / 255;
    S.mando('teclado/upper/pitchSpread', 9 * porOctava);
    S.mando('secuenciador/voltageA', 9 / porOctava);
    S.palanca('abKey1', true);
    await S.espera(300);
    S.boton('masterReset'); S.boton('runForward');
    const notas = [60, 64, 67, 72, 65];
    const alGrabar = await S.notas(async () => {
      for (const n of notas) { S.teclado.noteOn(n, 100); await S.espera(500); S.teclado.noteOff(n); await S.espera(400); }
    });
    S.boton('stop');
    await S.espera(300);
    const hasta = S.paso(), grabado = S.sec.getMemoria();
    S.palanca('abKey1', false);
    S.boton('resetSequence');
    await S.hasta(() => S.paso() === 0);
    const alOir = await S.notas(async () => { S.boton('runForward'); await S.hasta(() => S.paso() >= hasta); });
    S.boton('stop');
    return { hz: alGrabar.hz, oido: alOir.hz, hasta, igual: grabado === S.sec.getMemoria(), notas };
  });
  const cents = (a, b) => 1200 * Math.log2(a / b);
  pide(r.oido.length === 5 && r.hz.length === 5, `se oyen ${r.hz.length} notas al grabar y ${r.oido.length} después`);
  r.notas.forEach((n, i) => {
    cerca(cents(r.oido[i], r.hz[i]), 0, 3, `la nota ${n}, de grabarla a oírla:`);
    cerca(cents(r.oido[i], r.oido[0]), (n - 60) * 100, 5, `intervalo de la nota ${n}:`);
  });
  pide(r.igual, 'se ha regrabado algo');
  return `${r.oido.map(h => h.toFixed(1)).join(', ')} Hz en ${r.hasta} pasos`;
});

await paso('las seis pistas y las cuatro llaves, cada una con su palanca y su salida', async () => {
  const r = await page.evaluate(async () => {
    S.pin('control', 'joystick/left/y', 'secuenciador/voltageACE');
    S.pin('control', 'joystick/right/y', 'secuenciador/voltageBDF');
    S.pin('control', 'teclado/upper/gate', 'secuenciador/key');
    S.mando('teclado/upper/gateLevel', 5);
    for (const l of ['left', 'right']) S.mando(`joystick/${l}/rangeY`, 10);
    S.teclado.noteOn(60, 100);
    const todas = ['abKey1', 'b', 'cdKey2', 'd', 'efKey3', 'f', 'key4'];
    const sale = {};
    for (const [i, p] of todas.entries()) {
      S.app._joystickModules.left.setPosition(0, 0.1 + i * 0.1);
      S.app._joystickModules.right.setPosition(0, 0.15 + i * 0.1);
      S.palanca(p, true);
      await S.espera(150);
      S.boton('stepForward');
      await S.hasta(() => S.datos(i + 1).some(v => v), 3000); // el aviso de lo grabado llega cuando puede
      sale[p] = { pistas: S.datos(i + 1), ace: (await S.voltios(S.sec.getInputNode('voltageACE'))).at(-1), bdf: (await S.voltios(S.sec.getInputNode('voltageBDF'))).at(-1) };
      S.palanca(p, false);
    }
    // Y las salidas: todo en un paso, con los niveles a 9 y las llaves a 1, 2, 3 y 4 V
    for (const p of todas) S.palanca(p, true);
    [...'ABCDEF'].forEach(k => S.mando(`secuenciador/voltage${k}`, 9));
    [1, 2, 3, 4].forEach(k => S.mando(`secuenciador/key${k}`, k));
    await S.espera(150);
    S.boton('stepForward');
    await S.espera(100);
    const fuera = {};
    for (const id of ['voltageA', 'voltageB', 'voltageC', 'voltageD', 'voltageE', 'voltageF', 'key1', 'key2', 'key3', 'key4']) fuera[id] = await S.salida(id);
    S.teclado.noteOff(60);
    return { sale, fuera, ace: sale.key4.ace, bdf: sale.key4.bdf };
  });
  const B = (v) => Math.round(Math.max(0, Math.min(7, v)) / 7 * 255);
  const espera = {
    abKey1: ({ ace, bdf }) => [B(ace), B(bdf), 0, 0, 0, 0, 1], b: ({ bdf }) => [0, B(bdf), 0, 0, 0, 0, 0],
    cdKey2: ({ ace }) => [0, 0, B(ace), 0, 0, 0, 2], d: ({ bdf }) => [0, 0, 0, B(bdf), 0, 0, 0],
    efKey3: ({ ace }) => [0, 0, 0, 0, B(ace), 0, 4], f: ({ bdf }) => [0, 0, 0, 0, 0, B(bdf), 0], key4: () => [0, 0, 0, 0, 0, 0, 8]
  };
  for (const [p, x] of Object.entries(r.sale)) {
    const debe = espera[p](x);
    pide(x.pistas.every((v, i) => Math.abs(v - debe[i]) <= 1) && x.pistas[6] === debe[6], `${p}: ${x.pistas} y no ${debe}`);
  }
  for (const [id, v] of Object.entries(r.fuera)) cerca(v, id.startsWith('key') ? +id.at(-1) : 'ACE'.includes(id.at(-1)) ? r.ace : r.bdf, 0.02, id);
  return `entradas a ${r.ace.toFixed(2)} y ${r.bdf.toFixed(2)} V`;
});

await paso('el bucle: la cuarta llave a Reset Sequence', async () => {
  const r = await page.evaluate(async () => {
    S.pin('control', 'teclado/upper/gate', 'secuenciador/key');
    S.mando('teclado/upper/gateLevel', 5);
    S.mando('secuenciador/key4', 5);
    S.mando('secuenciador/clockRate', 8);
    // Ocho pasos, y la llave solo en el noveno
    for (let i = 0; i < 8; i++) S.boton('stepForward');
    S.teclado.noteOn(60, 100);
    S.palanca('key4', true);
    await S.espera(150);
    S.boton('stepForward');
    await S.espera(50);
    S.palanca('key4', false);
    S.teclado.noteOff(60);
    S.pin('audio', 'secuenciador/key4', 'secuenciador/reset');
    S.boton('resetSequence');
    const vistos = [];
    S.sec.onCounterChange = ((antes) => (v, t) => { vistos.push(v); antes(v, t); })(S.sec.onCounterChange);
    S.boton('runForward');
    await S.espera(4000);
    S.boton('stop');
    return vistos;
  });
  const vueltas = r.filter(v => v === 1).length;
  pide(vueltas >= 5, `${vueltas} vueltas: ${r.slice(0, 30)}`);
  pide(Math.max(...r) === 9, `llega hasta el ${Math.max(...r)}`);
  pide(r.every((v, i) => !i || v === (r[i - 1] === 9 ? 1 : r[i - 1] + 1)), r.join());
  return `${vueltas} vueltas de 9 pasos en 4 s`;
});

await paso('relojes de fuera: un oscilador lento, uno rápido, y el ruido', async () => {
  const r = await page.evaluate(async () => {
    S.pin('audio', 'secuenciador/clock', 'secuenciador/clock'); // fuera el de dentro
    S.pin('audio', 'osc/9/triPulse', 'secuenciador/clock');
    S.mando('osc/9/pulseLevel', 10);
    S.mando('osc/9/range', 'lo');
    const x = {};
    const cuenta = async (seg) => {
      S.boton('resetSequence');
      await S.hasta(() => S.paso() < 20);
      const v = (await S.voltios(S.sec.getInputNode('clock'), 30)).at(-1);
      const an = new AnalyserNode(S.ctx, { fftSize: 32768 });
      S.sec.getInputNode('clock').connect(an);
      const t = S.ctx.currentTime, desde = S.paso();
      await S.espera(seg * 1000);
      const pasos = S.paso() - desde, dur = S.ctx.currentTime - t;
      const d = new Float32Array(32768);
      an.getFloatTimeDomainData(d); an.disconnect();
      let f = 0; for (let i = 1; i < d.length; i++) if (d[i] * 4 > 1 && d[i - 1] * 4 <= 1) f++;
      return { porSegundo: pasos / dur, hz: f / (d.length / S.ctx.sampleRate), v };
    };
    S.boton('runForward');
    S.mando('osc/9/frequency', 3); await S.espera(500);
    x.lento = await cuenta(4);
    S.mando('osc/9/range', 'hi'); S.mando('osc/9/frequency', 4.5); await S.espera(1500);
    x.rapido = await cuenta(1);
    S.pin('audio', 'osc/9/triPulse', 'secuenciador/clock');
    S.pin('audio', 'ruido/1', 'secuenciador/clock');
    S.mando('ruido/1/level', 10); await S.espera(300);
    x.ruido = await cuenta(0.4);
    x.palanca = {};
    S.palanca('runClock', false); await S.espera(200);
    x.parado = await cuenta(0.5);
    return x;
  });
  pide(r.lento.porSegundo > 0.3 && r.lento.porSegundo < 20, `lento: ${JSON.stringify(r.lento)}`);
  cerca(r.rapido.porSegundo, r.rapido.hz, r.rapido.hz * 0.1 + 2, 'rápido: pasos por segundo y hercios:');
  pide(r.ruido.porSegundo > 20, `ruido: ${JSON.stringify(r.ruido)}`);
  pide(r.parado.porSegundo === 0, `con Stop Clock sigue: ${JSON.stringify(r.parado)}`);
  return `${r.lento.porSegundo.toFixed(1)}, ${r.rapido.porSegundo.toFixed(0)} (de ${r.rapido.hz.toFixed(0)} Hz) y ${r.ruido.porSegundo.toFixed(0)} pasos por segundo; con Stop Clock, ninguno`;
});

await paso('memoria llena, y salir cambiando de sentido', async () => {
  const r = await page.evaluate(async () => {
    S.pin('audio', 'secuenciador/clock', 'secuenciador/clock');
    S.pin('audio', 'osc/9/triPulse', 'secuenciador/clock');
    S.mando('osc/9/pulseLevel', 10); S.mando('osc/9/frequency', 6);
    await S.espera(500);
    S.boton('runForward');
    for (let i = 0; i < 100 && S.visor() !== 'ofof'; i++) await S.espera(100);
    const lleno = S.visor();
    S.boton('runReverse'); await S.espera(100);
    const alReves = S.paso();
    for (let i = 0; i < 100 && S.visor() !== 'ofof'; i++) await S.espera(100);
    const vacio = S.visor();
    S.boton('stop'); S.boton('stepForward'); await S.espera(100);
    return { lleno, alReves, vacio, sale: S.paso() };
  });
  pide(r.lleno === 'ofof' && r.vacio === 'ofof', JSON.stringify(r));
  pide(r.alReves < 1023 && r.sale === 1, JSON.stringify(r));
  return `al final y al principio «ofof»; al revés seguía por el ${r.alReves}`;
});

await paso('a pasos: corregir uno, borrarlo, y volver a A, B, C por otra pista', async () => {
  await conTeclado();
  const r = await page.evaluate(async () => {
    S.mando('secuenciador/voltageA', 9);
    const graba = async (nota) => {
      if (nota) S.teclado.noteOn(nota, 100);
      await S.espera(200); S.boton('stepForward'); await S.espera(200);
      if (nota) S.teclado.noteOff(nota);
    };
    S.palanca('abKey1', true);
    for (const n of [60, 62, 64]) await graba(n);
    const tres = [1, 2, 3].map(p => S.datos(p));
    // Corregir el segundo
    S.palanca('abKey1', false);
    S.boton('resetSequence'); S.boton('stepForward');
    S.palanca('abKey1', true); await graba(71); S.palanca('abKey1', false);
    const corregido = [1, 2, 3].map(p => S.datos(p));
    // Copiar la pista A en la C: su salida a la entrada
    S.pin('control', 'teclado/upper/pitch', 'secuenciador/voltageACE');
    S.pin('control', 'secuenciador/voltageA', 'secuenciador/voltageACE');
    S.palanca('cdKey2', true);
    S.boton('resetSequence');
    for (let i = 0; i < 4; i++) { await S.espera(100); S.boton('stepForward'); }
    await S.espera(80);
    const copia = [1, 2, 3, 4].map(p => S.datos(p));
    S.palanca('cdKey2', false);
    // Borrar el primero de A: grabar sin nada enchufado
    S.pin('control', 'secuenciador/voltageA', 'secuenciador/voltageACE');
    S.boton('resetSequence'); S.palanca('abKey1', true);
    await S.espera(120); S.boton('stepForward'); await S.espera(80);
    S.palanca('abKey1', false);
    return { tres, corregido, copia, borrado: S.datos(1) };
  });
  const a = (x) => x.map(p => p[0]);
  pide(new Set(a(r.tres)).size === 3 && r.tres.every(p => p[6] === 1), JSON.stringify(r.tres));
  pide(r.corregido[0][0] === r.tres[0][0] && r.corregido[2][0] === r.tres[2][0] && r.corregido[1][0] > r.tres[2][0], JSON.stringify(r.corregido));
  pide(a(r.corregido).every((v, i) => Math.abs(r.copia[i + 1][2] - v) <= 1), `la copia va un paso detrás: ${JSON.stringify(r.copia)}`);
  pide(r.borrado[0] === 0 && r.borrado[6] === 0, `borrado: ${r.borrado}`);
  return `A: ${a(r.corregido)}; copiada en C un paso después: ${r.copia.map(p => p[2])}`;
});

await paso('arrancar con la primera tecla', async () => {
  await conTeclado();
  const r = await page.evaluate(async () => {
    const { celdaDe } = await import('./assets/js/tutoriales/filas.js');
    // La puerta del teclado sale por el panel 6, y Run Forward se entra por el 5: hay que pasar por una envolvente o un canal
    const directo = !!celdaDe(['audio', 'teclado/upper/gate', 'secuenciador/forward']);
    S.pin('control', 'teclado/upper/gate', 'salida/1');
    S.pin('audio', 'salida/1', 'secuenciador/forward');
    S.mando('salida/1/level', 10); S.mando('salida/1/power', true);
    S.palanca('abKey1', true);
    S.mando('secuenciador/clockRate', 8);
    await S.espera(1000);
    const antes = S.paso();
    S.teclado.noteOn(60, 100); await S.espera(1000); S.teclado.noteOff(60);
    return { directo, antes, luego: S.paso(), uno: S.datos(1), v: (await S.voltios(S.sec.getInputNode('forward'), 40)).at(-1) };
  });
  pide(r.antes === 0 && r.luego >= 10, JSON.stringify(r));
  pide(r.uno[0] > 0 && r.uno[6] === 1, `el primer paso: ${r.uno}`);
  return `${r.directo ? 'directo' : 'por un canal de salida, que en el panel 5 no hay fila del teclado'}; va por el ${r.luego}`;
});

await paso('las órdenes por la matriz, con un voltaje: parar, atrás, adelante y al principio', async () => {
  const r = await page.evaluate(async () => {
    S.mando('secuenciador/clockRate', 8); S.mando('salida/1/level', 10); S.mando('salida/1/power', true);
    S.pin('control', 'joystick/left/y', 'salida/1'); S.mando('joystick/left/rangeY', 10);
    const orden = async (que) => {
      S.pin('audio', 'salida/1', `secuenciador/${que}`);
      await S.espera(100);
      S.app._joystickModules.left.setPosition(0, 0.5); await S.espera(120);
      const v = (await S.voltios(S.sec.getInputNode(que), 40)).at(-1);
      S.app._joystickModules.left.setPosition(0, 0); await S.espera(100);
      S.pin('audio', 'salida/1', `secuenciador/${que}`);
      return v;
    };
    const x = {};
    x.v = await orden('forward'); await S.espera(1000); x.adelante = S.paso();
    await orden('reverse'); const a = S.paso(); await S.espera(400); x.atras = S.paso() - a;
    await orden('stop'); const b = S.paso(); await S.espera(400); x.parado = S.paso() - b;
    x.antes = S.paso(); await orden('reset'); x.principio = S.paso();
    return x;
  });
  pide(r.v > 1, `llegan ${r.v} V`);
  pide(r.adelante > 10 && r.atras < -3 && r.parado === 0 && r.antes > 0 && r.principio === 0, JSON.stringify(r));
  return JSON.stringify(r);
});

await paso('la fila 110 da el voltaje del mando, y la 88 el reloj, también parado', async () => {
  const r = await page.evaluate(async () => {
    S.pin('control', 'secuenciador/clockRate', 'osciloscopio/Y');
    const v = [];
    for (const d of [0, 5, 10]) { S.mando('secuenciador/clockRate', d); await S.espera(120); v.push(await S.salida('clockRate')); }
    S.palanca('runClock', false); await S.espera(100);
    const x = await S.voltios(S.sec.getOutputNode('clock'), 300);
    return { v, min: Math.min(...x), max: Math.max(...x), medio: x.reduce((a, b) => a + b) / x.length };
  });
  [0, -6, -12].forEach((v, i) => cerca(r.v[i], v, 0.05, 'mando:'));
  pide(r.min === 0 && Math.abs(r.max - 5) < 0.01 && Math.abs(r.medio - 2.5) < 0.6, JSON.stringify(r));
  return `${r.v.map(v => v.toFixed(1))} V; reloj de ${r.min} a ${r.max.toFixed(1)} V`;
});

await paso('guardar y cargar un patch, y deshacer', async () => {
  await conTeclado();
  const r = await page.evaluate(async () => {
    S.palanca('abKey1', true);
    for (const n of [60, 67, 72]) { S.teclado.noteOn(n, 100); await S.espera(120); S.boton('stepForward'); await S.espera(60); S.teclado.noteOff(n); }
    S.palanca('abKey1', false); S.palanca('cdKey2', true);
    S.mando('secuenciador/voltageA', 7.5); S.mando('secuenciador/clockRate', 6.2);
    await S.espera(200);
    const foto = () => JSON.stringify([S.sec.getMemoria(), S.sec.values, S.sec.switches]);
    const antes = foto();
    const patch = JSON.parse(JSON.stringify(S.app._serializeCurrentState()));
    await S.app._applyPatch(JSON.parse(FABRICA)); S.sec.setMemoria(''); await S.espera(200);
    const vacio = foto();
    await S.app._applyPatch(patch); await S.espera(300);
    const cargado = foto();
    const abajo = document.querySelector('[data-switch-name=cdKey2] .toggle-switch__lever').classList.contains('is-down');
    // Lo cargado suena: el paso 3 en la salida A
    S.boton('resetSequence'); S.palanca('cdKey2', false);
    for (let i = 0; i < 3; i++) S.boton('stepForward');
    await S.espera(80);
    const v = await S.salida('voltageA'), debe = S.datos(3)[0] / 255 * 7 * 7.5 / 9;
    // Deshacer un clic en una palanca no toca lo grabado
    const memoria = S.sec.getMemoria();
    S.palanca('d', true); await S.espera(400);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    await S.espera(500);
    return { ida: antes !== vacio, vuelta: antes === cargado, abajo, v, debe, d: S.sec.switches.d, memoria: memoria === S.sec.getMemoria() };
  });
  pide(r.ida && r.vuelta && r.abajo, JSON.stringify(r));
  cerca(r.v, r.debe, 0.02, 'el paso 3 en A:');
  pide(!r.d && r.memoria, `deshacer: ${JSON.stringify(r)}`);
  return `igual que se guardó; el paso 3 da ${r.v.toFixed(2)} V`;
});

await paso('se recarga la página y lo grabado sigue', async () => {
  await conTeclado();
  const antes = await page.evaluate(async () => {
    S.palanca('abKey1', true);
    S.teclado.noteOn(64, 100); await S.espera(120); S.boton('stepForward'); await S.espera(100); S.teclado.noteOff(64);
    return S.sec.getMemoria();
  });
  pide(antes, 'no se ha grabado nada');
  const guardado = await page.evaluate(async (m) => {
    window.dispatchEvent(new Event('beforeunload')); await S.espera(300);
    return Object.values(localStorage).some(v => v.includes(m));
  }, antes);
  pide(guardado, 'no está en el autoguardado');
});

// Sin red ni certificado, el trabajador de servicio y algún 404 no vienen a cuento
const deVerdad = errores.filter(e => !/404|ServiceWorker/i.test(e));
if (deVerdad.length) { mal++; console.log('MAL  errores en la página:', [...new Set(deVerdad)].slice(0, 5).join('\n')); }
await cerrar();
console.log(mal ? `${mal} mal` : 'todo bien');
process.exit(mal ? 1 : 0);
