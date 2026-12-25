#!/usr/bin/env node
// Lo que dicen los tutoriales de las envolventes, medido en el Synthi de verdad antes de escribirlo: lo fuerte que suena
// a lo largo del tiempo, a la salida del canal 1, y las alturas. No comprueba nada: enseña números.
// Uso: node design/tutoriales/medir_envolventes.mjs [trozo del nombre]
import { abrir } from './servir.mjs';
import { ponerOido } from './oido.mjs';

const { page, errores, cerrar } = await abrir({ ancho: 1440, alto: 810 });
const solo = process.argv[2];

await ponerOido(page);
await page.evaluate(async () => {
  window.FABRICA = JSON.stringify(S.app._serializeCurrentState());
  const { pulsados } = await import('./assets/js/core/pulsados.js');
  S.env = (n, mandos) => { for (const [k, v] of Object.entries(mandos)) S.m(`env/${n}/${k}`, v); };
  /** Lo que suena con el pulsador de la envolvente apretado `ms`, y `cola` después: decibelios cada `paso` segundos. */
  S.gate = async (ms, cola, { n = 1, paso = 0.1 } = {}) => {
    const { x } = await S.graba(async () => { pulsados.pulsar(`gate/${n}`); await S.espera(ms); pulsados.soltar(`gate/${n}`); await S.espera(cola); });
    return S.niveles(x, paso).join(' ');
  };
  S.libre = async (ms, paso = 0.1) => S.niveles((await S.graba(() => S.espera(ms))).x, paso).join(' ');
});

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

await mide('una nota', async () => {
  const r = {};
  S.m('osc/1/triangleLevel', 0.85); S.pin('audio', 'osc/1/triPulse', 'salida/1'); await S.espera(300);
  r['directo'] = await S.libre(500);
  S.quita('audio', 'osc/1/triPulse', 'salida/1'); S.pin('audio', 'osc/1/triPulse', 'env/1'); S.pin('audio', 'env/1', 'salida/1');
  await S.espera(500);
  r['cerrada, Signal Level a 0'] = await S.libre(300);
  for (const nivel of [6, 7, 8, 9]) { S.env(1, { signalLevel: nivel }); await S.espera(200); r[`Signal Level ${nivel}`] = await S.gate(600, 400); }
  S.env(1, { signalLevel: 8 });
  for (const rel of [3, 5, 6, 6.5, 7, 7.5]) { S.env(1, { release: rel }); r[`Release ${rel}`] = await S.gate(500, 3500, { paso: 0.2 }); }
  return r;
});

await mide('los cuatro mandos', async () => {
  const r = {};
  S.m('osc/1/sawtoothLevel', 0.7); S.pin('audio', 'osc/1/sineSaw', 'env/1'); S.pin('audio', 'env/1', 'salida/1'); S.env(1, { signalLevel: 8 });
  const de = async (a, d, s, l, ms = 1500, cola = 1500) => {
    S.env(1, { attack: a, decay: d, sustain: s, release: l }); await S.espera(100);
    r[`A${a} D${d} S${s} R${l}, ${ms} ms`] = await S.gate(ms, cola);
  };
  await de(0, 3, 10, 0, 600, 300);
  for (const d of [3, 4, 5, 6, 6.5, 7]) await de(0, d, 0, 0, 2500, 200);
  await de(0, 6.5, 0, 0, 300, 700);
  for (const s of [3, 4, 4.5, 5, 5.5, 6, 7]) await de(0, 5, s, 0, 1500, 200);
  for (const a of [4, 5, 5.5, 6, 6.5, 7]) await de(a, 5, 10, 0, 1800, 200);
  for (const l of [4, 5, 6, 6.5, 7]) await de(5.5, 5, 10, l, 1000, 3000);
  await de(6.5, 6, 5.6, 6);
  await de(6.5, 6, 10, 6.5, 2000, 2500);
  return r;
});

await mide('el retardo', async () => {
  const r = {};
  for (const [n, dial] of [[1, 5.425], [2, 5.425 + 0.625 * 7 / 12], [3, 6.05]]) {
    S.m(`osc/${n}/triangleLevel`, 0.85); S.m(`osc/${n}/frequency`, dial);
    S.pin('audio', `osc/${n}/triPulse`, `env/${n}`); S.pin('audio', `env/${n}`, 'salida/1');
    S.env(n, { mode: 3, delay: 0, attack: 0, decay: 5.5, sustain: 0, release: 5.5, signalLevel: 7 });
  }
  S.m('osc/10/range', 'lo'); S.m('osc/10/pulseLevel', 0.9);
  S.pin('control', 'osc/10/triPulse', 'env/1/key');
  // Cuándo entra cada uno: lo fuerte que suena cada nota por separado
  const entradas = async (ms) => {
    const { x } = await S.graba(() => S.espera(ms));
    const f = [132, 198, 264];
    return f.map(h => Array.from({ length: Math.floor(ms / 100) }, (_, i) => Math.round(S.en(x, [h], i * 0.1, (i + 1) * 0.1)[0])).join(' '));
  };
  for (const f of [5, 5.4, 5.6, 6]) { S.m('osc/10/frequency', f); await S.espera(2500); r[`una, reloj a ${f}`] = await S.libre(6000); }
  S.m('osc/10/frequency', 5.6);
  S.pin('control', 'osc/10/triPulse', 'env/2/key'); S.pin('control', 'osc/10/triPulse', 'env/3/key');
  for (const [d2, d3] of [[0, 0], [0.8, 0], [1, 0], [0.8, 1], [0.8, 1.1], [3, 1]]) {
    S.env(2, { delay: d2 }); S.env(3, { delay: d3 }); await S.espera(2800);
    const e = await entradas(5000);
    e.forEach((v, i) => { r[`retardos ${d2} y ${d3}, nota ${i + 1}`] = v; });
  }
  return r;
});

await mide('los modos', async () => {
  const r = {};
  S.m('osc/1/triangleLevel', 0.85); S.m('osc/1/frequency', 5.425); S.pin('audio', 'osc/1/triPulse', 'env/1'); S.pin('audio', 'env/1', 'salida/1');
  S.pin('control', 'teclado/upper/pitch', 'osc/1/frequency'); S.pin('control', 'teclado/upper/gate', 'env/1/key'); S.m('teclado/upper/gateLevel', 5);
  for (const mandos of [{ attack: 2, decay: 5, sustain: 5, release: 5 }, { attack: 3, decay: 5, sustain: 5.5, release: 4.5 }, { attack: 4, decay: 5, sustain: 0, release: 5 }]) {
    S.env(1, { signalLevel: 8, delay: 0, ...mandos });
    const que = Object.values(mandos).join('/');
    for (const [modo, nombre] of [[2, 'Gated'], [3, 'Triggered'], [0, 'Gated F/R'], [4, 'Hold']]) {
      S.env(1, { mode: modo }); await S.espera(1500);
      r[`${que}, ${nombre}, tecla de 0,2 s`] = S.niveles(await S.nota('upper', 60, { ms: 200, cola: 2300 }), 0.1).join(' ');
      if (modo === 4) { S.env(1, { mode: 2 }); await S.espera(1500); S.env(1, { mode: 4 }); }
      r[`${que}, ${nombre}, tecla de 1,5 s`] = S.niveles(await S.nota('upper', 60, { ms: 1500, cola: 1000 }), 0.1).join(' ');
    }
    S.env(1, { mode: 2 }); await S.espera(1500);
    S.env(1, { mode: 1 }); await S.espera(500);
    r[`${que}, Free Run`] = await S.libre(2500, 0.05);
  }
  // Más deprisa, hasta que deja de latir
  for (const [d, l] of [[5, 4.5], [4, 4], [3, 3], [2, 2], [1, 1], [0, 0]]) {
    S.env(1, { attack: Math.min(3, d), decay: d, sustain: 0, release: l }); await S.espera(400);
    const { x } = await S.graba(() => S.espera(1000));
    const lento = S.niveles(x, 0.01);
    let ciclos = 0;
    const medio = (Math.max(...lento) + Math.min(...lento)) / 2;
    lento.forEach((v, i) => { if (i && lento[i - 1] < medio && v >= medio) ciclos++; });
    r[`Free Run, decay ${d}, release ${l}`] = { ciclos, entre: [Math.min(...lento), Math.max(...lento)], db: S.db(S.rms(x)) };
  }
  return r;
});

await mide('al filtro y a la altura', async () => {
  const r = {};
  S.m('osc/1/sawtoothLevel', 0.9); S.m('osc/1/frequency', 5.375);
  S.pin('audio', 'osc/1/sineSaw', 'lp/1'); S.pin('audio', 'lp/1', 'salida/1');
  S.env(1, { mode: 1, delay: 0, attack: 6, decay: 6, sustain: 4, release: 6, envelopeLevel: 0 });
  S.m('lp/1/level', 6);
  const agudo = async (ms = 4000) => {
    const { x } = await S.graba(() => S.espera(ms));
    return Array.from({ length: Math.floor(ms / 100) }, (_, i) => {
      const t = x.slice(i * 0.1 * S.sr, (i + 1) * 0.1 * S.sr);
      return Math.round(100 * S.rms(t.slice(1).map((v, k) => v - t[k])) / S.rms(t));
    }).join(' ');
  };
  S.pin('control', 'env/1', 'lp/1/frequency');
  for (const f of [3, 4]) for (const nivel of [0, 1, 1.5, 2, 2.5, 3]) {
    S.m('lp/1/frequency', f); S.env(1, { envelopeLevel: nivel }); await S.espera(300);
    r[`filtro a ${f}, Envelope Level ${nivel}`] = await agudo();
  }
  S.m('lp/1/frequency', 5.5); S.env(1, { envelopeLevel: -2 }); r['filtro a 5,5, del revés (-2)'] = await agudo();
  S.quita('control', 'env/1', 'lp/1/frequency'); S.quita('audio', 'osc/1/sineSaw', 'lp/1'); S.quita('audio', 'lp/1', 'salida/1');
  S.m('osc/1/sawtoothLevel', 0); S.m('osc/1/triangleLevel', 0.85); S.pin('audio', 'osc/1/triPulse', 'salida/1');
  S.pin('control', 'env/1', 'osc/1/frequency');
  for (const nivel of [0.2, 0.5, 1, 1.5]) {
    S.env(1, { envelopeLevel: nivel }); await S.espera(300);
    r[`altura, Envelope Level ${nivel}`] = S.curva((await S.graba(() => S.espera(4000))).x, 0.1).join(' ');
  }
  S.env(1, { envelopeLevel: -1 }); r['altura, del revés (-1)'] = S.curva((await S.graba(() => S.espera(4000))).x, 0.1).join(' ');
  return r;
});

await mide('mandar en ella', async () => {
  const r = {};
  S.m('osc/1/triangleLevel', 0.85); S.m('osc/1/frequency', 5.425); S.pin('audio', 'osc/1/triPulse', 'env/1'); S.pin('audio', 'env/1', 'salida/1');
  S.pin('control', 'teclado/upper/pitch', 'osc/1/frequency'); S.pin('control', 'teclado/upper/gate', 'env/1/key'); S.m('teclado/upper/gateLevel', 5);
  // Lo que tarda en bajar 30 dB
  const dura = async (nota, ms = 3000) => {
    const n = S.niveles(await S.nota('upper', nota, { ms, cola: 100 }), 0.05);
    const alto = Math.max(...n);
    const cae = n.findIndex((v, i) => i > n.indexOf(alto) && v < alto - 30);
    await S.espera(500);
    return cae < 0 ? `más de ${ms / 1000}` : +(cae * 0.05).toFixed(2);
  };
  const tres = async (que) => { r[que] = [await dura(36, 5000), await dura(60, 5000), await dura(84, 5000)]; };
  S.env(1, { mode: 2, delay: 0, attack: 0, decay: 6, sustain: 0, release: 5, signalLevel: 8 });
  await tres('sin nada: notas 36, 60, 84');
  S.pin('control', 'teclado/upper/pitch', 'invertor'); S.pin('control', 'invertor', 'env/1/decay');
  for (const [d, g] of [[7, 0], [7, -1], [7, -2], [7, -3], [7, -5], [8, -3], [8, -5]]) {
    S.env(1, { decay: d }); S.m('invertor/gain', g); await S.espera(100);
    await tres(`decay ${d}, Gain ${g}: notas 36, 60, 84`);
  }
  S.quita('control', 'invertor', 'env/1/decay'); S.pin('control', 'teclado/upper/pitch', 'env/1/decay'); S.env(1, { decay: 5 });
  await tres('la altura directa, decay 5: notas 36, 60, 84');
  S.quita('control', 'teclado/upper/pitch', 'env/1/decay'); S.quita('control', 'teclado/upper/gate', 'env/1/key');
  // El joystick, a los tres tiempos en Free Run
  S.env(1, { mode: 1, attack: 4, decay: 5.5, sustain: 4, release: 5 });
  for (const que of ['attack', 'decay', 'release']) S.pin('control', 'joystick/left/y', `env/1/${que}`);
  for (const y of [0, 0.3, 0.6, 1, -0.3, -0.6, -1]) {
    S.m('joystick/left/y', y); await S.espera(500);
    r[`joystick a ${y}`] = await S.libre(3000, 0.1);
  }
  return r;
});

const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
if (suyos.length) console.log('ERRORES', suyos.slice(0, 5));
await cerrar();
