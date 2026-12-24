// Una envolvente resuelta en el papel (D100-17 C1, L1 y W1; D100-08 C1 y W1/2) y comparada con la
// configuración y con lo que hace de verdad el worklet:
//   node design/envolventes/circuito.mjs
//
// Aquí todo sale de las piezas: de la configuración solo se leen los números con los que se compara.
import { envelopeShaperConfig } from '../../src/assets/js/configs/index.js';
import { nuevaEnvolvente, cuando, FS } from './banco.mjs';

const c = envelopeShaperConfig.circuito;
const n = (x, d = 3, a = 9) => (Number.isFinite(x) ? x.toFixed(d) : String(x)).padStart(a);
const dB = (x) => 20 * Math.log10(x);
const par = (...rs) => 1 / rs.reduce((s, r) => s + 1 / r, 0);
/** Tensión de un nudo con varias resistencias: [[voltios, ohmios], …] */
const nudo = (...ramas) => ramas.reduce((s, [v, r]) => s + v / r, 0) / ramas.reduce((s, [, r]) => s + 1 / r, 0);
const K = 1e3, M = 1e6, u = 1e-6, nF = 1e-9, p = 1e-12;
const ALTO = 10.5, BAJO = -11.4;        // un 3140 a ±12 V
const DIODO = 0.6;

let mal = 0;
function fila(que, papel, codigo, margen = 0.02, cifras = 3) {
  const bien = Math.abs(papel - codigo) <= margen * Math.abs(papel) + 1e-12;
  if (!bien) mal++;
  console.log(`  ${que.padEnd(58)}${n(papel, cifras)}${n(codigo, cifras, 11)}   ${bien ? '' : '  <<<'}`);
}
const titulo = (t) => console.log(`\n${t}\n  ${''.padEnd(58)}    papel     código`);

// ── La puerta ────────────────────────────────────────────────────────────────────────────────────
const umbral = (sale, vC2 = 0) => -nudo([vC2, 33 * K], [-12, 330 * K], [sale, 2.2 * M]);   // IC2 invierte la de control
titulo('PUERTA (IC1, IC2, IC3)');
fila('abre con (V)', umbral(BAJO), c.puerta.abre);
fila('cierra con (V)', umbral(ALTO), c.puerta.cierra);
fila('lo que pesa la rectificada', umbral(BAJO) - umbral(BAJO, 1), c.puerta.pesoAlterna);
fila('acoplo, con pin de 100K (ms)', 0.22 * u * 100 * K * 1e3, c.puerta.tauAcoplo * 1e3);
fila('carga de C2 (ms)', 4.7 * u * 1.8 * K * 1e3, c.puerta.tauCarga * 1e3);
const haciaMasa = 101.8 * K, haciaIC3 = 33 * K + par(330 * K, 2.2 * M);
fila('descarga de C2 (s)', 4.7 * u * par(haciaMasa, haciaIC3), c.puerta.tauDescarga);
const fondo = (sale) => nudo([0, haciaMasa], [nudo([-12, 330 * K], [sale, 2.2 * M]), haciaIC3]);
fila('hacia, cerrada (V)', fondo(BAJO), c.puerta.fondoCerrada);
fila('hacia, abierta (V)', fondo(ALTO), c.puerta.fondoAbierta);

// ── El Delay ─────────────────────────────────────────────────────────────────────────────────────
const cae = 11.8 / (10 * M * 1.5 * u);                    // TR1 cortado: R18 deja el colector cerca de −12 V
const reposo = 5.1 + DIODO;
const retardo = (dial, cv = 0) => {
  const ic4 = Math.max(BAJO, Math.min(ALTO, -(-12 + 2.4 * dial + cv)));
  return (reposo - ic4 * 12 / 22) / cae;
};
titulo('DELAY (IC4, IC5, IC6)');
fila('baja (V/s)', cae, c.delay.pendiente);
for (const dial of [1, 2, 5, 9, 10]) {
  const e = nuevaEnvolvente({ delay: dial });
  const { env } = e.pasar(retardo(dial) * 1.05 + 0.02, { puerta: 5 });
  fila(`dial ${dial}: tarda (s)`, retardo(dial), cuando(env, (v) => v > 0.5), 0.02);
}

// ── Attack, Decay y Release ──────────────────────────────────────────────────────────────────────
const RC = (36 * K + 10 * K / 2) * 33 * nF;               // VR2, a la mitad; C12, del dibujo de la placa
const mvPorVoltio = 1e3 * 270 / (12 * K + 270);
const tau = (v) => RC * 10 ** (mvPorVoltio * v / 60);     // CEM 3310: 60 mV por década
/** El condensador, a pasos: techo 6,5 V en el ataque; corta al llegar a V_P */
function subir(t1) {
  let v = 0, t = 0;
  const dt = t1 / 20000;
  while (v < 5) { v += (6.5 - v) * dt / t1; t += dt; }
  return t;
}
titulo('ATTACK, DECAY Y RELEASE (IC8 a IC10, CEM 3310)');
for (const dial of [0, 3, 5, 7]) {
  const vA = 1.2 * dial - 12 * 100 / 1200;                // R27 1M2 a −12 V
  const papel = subir(tau(Math.max(-0.5, vA)));
  const e = nuevaEnvolvente({ attack: dial, sustain: 10, envelopeLevel: 1 });
  e.boton(true);
  const { env } = e.pasar(papel * 1.1 + 0.01);
  const cima = 10.5 / 5;
  fila(`attack ${dial}: hasta que topa en 10,5 V (ms)`, papel * Math.log(6.5 / (6.5 - 10.5 / 2.4706)) / Math.log(6.5 / 1.5) * 1e3,
    cuando(env, (v) => v > cima * 0.9999) * 1e3, 0.03, 2);
}
for (const dial of [2, 5, 7]) {
  const e = nuevaEnvolvente({ release: dial, sustain: 5 });
  e.boton(true);
  const desde = e.pasar(0.1).env.at(-1);
  e.boton(false);
  const { env } = e.pasar(tau(1.2 * dial) * 1.2 + 0.01);
  fila(`release ${dial}: baja a 1/e en (ms)`, tau(1.2 * dial) * 1e3, cuando(env, (v) => v < desde / Math.E) * 1e3, 0.02, 2);
}
{
  const e = nuevaEnvolvente({ release: 3 });
  e.boton(true); e.poner({ sustain: 5 });
  const desde = e.pasar(0.1).env.at(-1);
  e.boton(false);
  const { env } = e.pasar(0.2, { release: 1 });
  fila('release 3 y +1 V por la matriz: 1/e en (ms)', tau(3.6 + 1) * 1e3, cuando(env, (v) => v < desde / Math.E) * 1e3, 0.02, 2);
}

// ── Sustain ──────────────────────────────────────────────────────────────────────────────────────
const ic17 = 1 + 10 / 6.8;
const cargaSustain = par(3.3 * K, 5.6 * K + 3.3 * K);
const divisor = cargaSustain / (1.8 * K + cargaSustain);
const sustain = (dial, cv = 0) => Math.min(ALTO, Math.min(5, Math.max(0, Math.min(ALTO, 1.2 * dial - cv) * divisor)) * ic17);
titulo('SUSTAIN (IC11, IC12, IC17)');
fila('IC17', ic17, c.salida.ganancia);
fila('lo que llega al chip', divisor, c.sustain.divisor, 0.01);
for (const [dial, cv] of [[2, 0], [5, 0], [7, 0], [5, 2], [5, -2], [0, 3]]) {
  const e = nuevaEnvolvente({ sustain: dial });
  e.boton(true);
  fila(`dial ${dial}${cv ? ` y ${cv} V por la matriz` : ''}: se queda en (V)`, sustain(dial, cv), e.pasar(0.2, { sustain: cv }).env.at(-1), 0.01);
}

// ── Los modos que se cierran solos ───────────────────────────────────────────────────────────────
const rAuto = par(100 * K, 33 * K);
titulo('MODOS AUTOMÁTICOS (IC18, IC19, VR1 y VR3 a la mitad)');
fila('ganancia de IC11 con R40', rAuto / (100 * K), c.sustain.gananciaAuto);
// VR1 a la mitad, tras R43 y con R42 colgando del cursor; de la pata + a la salida, 1 + R/R39
const cursorVR1 = nudo([12, 520 * K], [0, 50 * K], [0, 47 * K]);
fila('lo que suma VR1 (V)', cursorVR1 * (1 + rAuto / (100 * K)), c.sustain.sumaAuto);
const alComparador = divisor * 3.3 / (5.6 + 3.3);
fila('IC18 suelta a (× IC11)', alComparador * (4700 + 470) / 470, c.salida.sueltaAuto, 0.01);
fila('IC19 da por acabado a (V)', 12 * 1 / 102, c.salida.reposo, 0.01);

/** Un ciclo de Free Run, a pasos muy cortos, con los mandos a 0 */
function cicloDeFreeRun(sustainDial) {
  const ic11 = 0.248 * 1.2 * sustainDial + 0.67;
  const meta = ic11 * divisor;
  const suelta = ic11 * alComparador * 11 / ic17;
  const tA = tau(-0.5), tD = tau(0), tR = tau(0);
  const dt = 2e-8;
  let v = 0.118 / ic17, t = c.delay.minimo;                // el Delay mínimo (supuesto)
  let w = v;                                               // y mientras, sigue cayendo
  for (let s = 0; s < c.delay.minimo; s += dt) w -= w * dt / tR;
  v = w;
  while (v < 5) { v += (6.5 - v) * dt / tA; t += dt; }
  while (v > suelta) { v += (meta - v) * dt / tD; t += dt; }
  while (v > 0.118 / ic17) { v -= v * dt / tR; t += dt; }
  return t;
}
for (const s of [0, 5, 10]) {
  const { env } = nuevaEnvolvente({ mode: 1, sustain: s }).pasar(1);
  const sube = [];
  for (let i = 1; i < env.length; i++) if (env[i - 1] < 5 && env[i] >= 5) sube.push(i);
  const hz = (sube.length - 1) * FS / (sube.at(-1) - sube[0]);
  fila(`Free Run, todo a 0 y sustain ${s}: (Hz)`, 1 / cicloDeFreeRun(s), hz, 0.02, 1);
}

// ── El VCA ───────────────────────────────────────────────────────────────────────────────────────
titulo('VCA (CEM 3330, IC5, IC6)');
fila('dB por voltio de envolvente', 1e3 * 1 / 37 / 3, c.vca.dbPorVoltio, 0.02);
fila('control (µs)', 100 * K * 330 * p * 1e6, c.vca.tauControl * 1e6);
fila('Signal Level a tope, y el ×2', 2 * 10 / (1.2 + 10), c.vca.trasElMando);
for (const nivel of [10, 8, 5]) {
  // Con el sustain fijo, y un seno pequeño: los dB que caen por voltio
  const e = nuevaEnvolvente({ sustain: nivel / 1.2 / divisor / ic17 });
  e.boton(true);
  e.pasar(0.2);
  const { env, senal } = e.pasar(0.1, { senal: (t) => 0.5 * Math.sin(2 * Math.PI * 1000 * t) });
  const g = senal.slice(960).reduce((m, x) => Math.max(m, Math.abs(x)), 0) / 0.5;
  fila(`envolvente en ${env.at(-1).toFixed(1)} V: ganancia (dB)`, dB(2.5 * 20 / 11.2) - 9 * (10.5 - nivel), dB(g), 0.03, 1);
}

// ── Disparar con una señal ───────────────────────────────────────────────────────────────────────
titulo('DISPARO POR SEÑAL (panel 5, seno de 1 kHz)');
{
  const abre = (pico) => {
    const e = nuevaEnvolvente({ sustain: 5 });
    return e.pasar(0.5, { disparo: (t) => pico * Math.sin(2 * Math.PI * 1000 * t) }).env.at(-1) > 1;
  };
  let a = 0.5, b = 6;
  while (b - a > 0.01) { const m = (a + b) / 2; if (abre(m)) b = m; else a = m; }
  // El rectificador con C2: carga solo mientras el pico pasa de lo que hay, y pierde el resto del ciclo
  const alisado = (pico) => {
    let v = 0, tope = 0;
    const dt = 1e-6;
    for (let t = 0; t < 0.4; t += dt) {
      const r = pico * Math.sin(2 * Math.PI * 1000 * t);
      v += dt * (r > v ? (r - v) / (4.7 * u * 1.8 * K) : (fondo(BAJO) - v) / 0.363);
      if (v < 0) v = 0;
      if (t > 0.35) tope = Math.max(tope, v);
    }
    return tope;
  };
  let x = 0.5, y = 6;
  while (y - x > 0.01) { const m = (x + y) / 2; if (alisado(m) * 0.897 > 1.23) y = m; else x = m; }
  fila('pico que hace falta (V)', y, b, 0.03);
}

console.log(mal ? `\n${mal} no cuadran` : '\nTodo cuadra');
process.exitCode = mal ? 1 : 0;
