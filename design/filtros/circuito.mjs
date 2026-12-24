// Los filtros y el banco de octavas, resueltos desde las piezas de los planos y comparados con
// la configuración y con lo que sale del worklet. node design/filtros/circuito.mjs
//
// D100-03 C1 (paso bajo), D100-04 C1 (paso alto), D100-03/04 W, D100-22 C1 y W1, y la hoja del
// 3320. Lo que se compara lleva su tolerancia; lo que no cuadra sale con «MAL» y con error.
import { filterConfig, octaveFilterBankConfig } from '../../src/assets/js/configs/index.js';
import { dialToLogGain } from '../../src/assets/js/utils/audioConversions.js';
import { haciaLaOscilacion, polo, reposoDeControl } from '../../src/assets/js/utils/filtroD100.js';
import { BANCOS, FS, componente, frecuenciaDe, nuevoFiltro } from './banco.mjs';

const K = 1e3, M = 1e6, P = 1e-12, N = 1e-9, U = 1e-6;
const par = (a, b) => a * b / (a + b);
const dB = (x) => 20 * Math.log10(x);
let malas = 0;
function mira(que, papel, aqui, tolerancia = 0.02, unidad = '') {
  const mal = Math.abs(aqui - papel) > Math.abs(papel) * tolerancia;
  if (mal) malas++;
  const n = (x) => (Math.abs(x) >= 100 ? x.toFixed(0) : x.toPrecision(3));
  console.log(`${mal ? 'MAL ' : '    '}${que.padEnd(58)} ${n(papel).padStart(8)} ${n(aqui).padStart(8)} ${unidad}`);
}

// ── Números complejos, los justos ────────────────────────────────────────────
const mas = (a, b) => [a[0] + b[0], a[1] + b[1]];
const por = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const entre = (a, b) => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const modulo = (a) => Math.hypot(a[0], a[1]);

console.log(`${' '.repeat(62)}${'papel'.padStart(8)} ${'aquí'.padStart(8)}`);

// ── El chip ──────────────────────────────────────────────────────────────────
const Vt = 0.0253;                          // kT/q a 20 °C
const Req = par(100 * K, 1 * M);            // R14 con el 1M de la celda
const hzPorUnidad = 1 / (2 * Math.PI * Req * 270 * P);
const porVoltio = 1 * K / (56 * K + 1 * K); // R7 y R26, hasta la patilla 12
const voltiosPorOctavaEnIC2 = Vt * Math.LN2 / porVoltio;
const c = filterConfig.circuito;

console.log('— Control');
mira('Realimentación de IC2 (VR2 + R5) para 1 V/octava', voltiosPorOctavaEnIC2 * 100, 100, 0.02, 'K (llega de 68K a 118K)');
mira('Polo con la celda a ganancia 1', hzPorUnidad, c.frecuencia.poloUnidad, 0.001, 'Hz');
mira('Octavas por división del mando (24 V por R3 100K)', 24 / 10, c.mandoDeFrecuencia / 10, 0.001);
for (const [tipo, R27] of [['bajo', 470 * K], ['alto', 330 * K]]) {
  // Mando a 5 (0 V) y VR1 a la mitad (0 V): solo queda R27
  const banco = BANCOS[tipo];
  const ic2 = 12 / R27 * 100 * K;
  const f = hzPorUnidad * 0.9 * 2 ** (-ic2 / voltiosPorOctavaEnIC2);
  mira(`Paso ${tipo}: oscila con el mando a 5 y VR1 a la mitad`, f * banco.oscila, banco.polo * banco.oscila, 0.15, 'Hz');
  const vr1 = (reposoDeControl(banco) - ic2) / (12 / (470 * K) * 100 * K);
  console.log(`      VR1 queda a ${(50 - 50 * vr1).toFixed(0)} % de su recorrido`);
}
mira('Lo más agudo: la celda a 3', hzPorUnidad * 3, polo(BANCOS.bajo, 10), 0.01, 'Hz');
mira('Lo más grave: IC2 en su tope de +10,5 V', hzPorUnidad * 0.9 * 2 ** (-10.5 / voltiosPorOctavaEnIC2), polo(BANCOS.bajo, 0), 0.02, 'Hz');

// ── Resonancia ───────────────────────────────────────────────────────────────
console.log('— Resonancia');
const gm = (I) => I / 0.06 / (1 + I / 150e-6);
mira('Transconductancia a 100 µA (tabla de la hoja)', 1e-3 * 1e6, gm(100e-6) * 1e6, 0.01, 'µS');
mira('Transconductancia a 300 µA (gráfica)', 1.6e-3 * 1e6, gm(300e-6) * 1e6, 0.05, 'µS');
const etapaBajo = (x) => entre([Req / (91 * K), 0], [1, x]);
const etapaAlto = (x) => entre([0, x], [1, x]);
/** Lazo de la resonancia (sin la transconductancia), con x = f / polo: signo de realimentación positiva. */
const lazo = {
  bajo: (x) => { const e = etapaBajo(x); return por([-1, 0], por(entre([1, 0], [1, x]), por(e, por(e, e)))); },
  alto: (x) => { const e = etapaAlto(x); return por(entre([1, 0], [1, x]), por(e, por(e, e))); }
};
for (const [tipo, R2] of [['bajo', 68 * K], ['alto', 180 * K]]) {
  const banco = BANCOS[tipo];
  // Oscila donde el lazo vuelve en fase: la parte imaginaria cambia de signo con la real positiva
  let a = 0.5, b = 5;
  const im = (x) => lazo[tipo](x)[1];
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (im(a) * im(m) <= 0) b = m; else a = m; }
  const critica = 1 / lazo[tipo](a)[0];
  mira(`Paso ${tipo}: oscila a tantas veces sus polos`, a, banco.oscila, 0.001);
  mira(`Paso ${tipo}: realimentación con la que empieza`, critica, banco.realimentacionCritica, 0.001);
  let dial = 0;
  while (gm(12 * dial / 10 / R2) * 3.6 / 54.6 * Req < critica) dial += 0.001;
  let aqui = 0;
  while (haciaLaOscilacion(banco, aqui) < 1) aqui += 0.001;
  mira(`Paso ${tipo}: empieza a oscilar con Response a`, dial, aqui, 0.01);
}

// ── Respuesta: el worklet contra las cuatro etapas ───────────────────────────
console.log('— Respuesta, a 0,1 V de entrada y con el nivel a tope');
for (const [tipo, etapa] of [['bajo', etapaBajo], ['alto', etapaAlto]]) {
  const banco = BANCOS[tipo];
  for (const response of [0, 0.7]) {
    for (const x of [0.25, 0.5, 1, 2, 4]) {
      const hz = Math.round(banco.polo * x);
      const e = etapa(hz / banco.polo);
      const abierto = por(e, por(e, por(e, e)));
      let dial = 0;
      while (haciaLaOscilacion(banco, dial) < response) dial += 0.001;
      const k = response * banco.realimentacionCritica;
      const l = lazo[tipo](hz / banco.polo);
      const cerrado = entre(abierto, [1 - k * l[0], -k * l[1]]);
      const s = [0, 2 * Math.PI * hz * 0.47 * U * 82 * K];
      const papel = modulo(cerrado) * modulo(entre(s, mas([1, 0], s))) * 4.3;
      const f = nuevoFiltro(tipo);
      const v = f.pasar(2, { response: dial, senal: (t) => 0.1 * Math.sin(2 * Math.PI * hz * t) });
      mira(`Paso ${tipo}, ${Math.round(response * 100)} % de resonancia, ${hz} Hz`, dB(papel), dB(componente(v, hz, FS).amplitud / 0.1), 0.06, 'dB');
    }
  }
}

console.log('— Oscilando, con Response a tope');
for (const tipo of ['bajo', 'alto']) {
  const banco = BANCOS[tipo];
  for (const cv of [-2, 0, 2]) {
    const f = nuevoFiltro(tipo);
    f.pasar(2, { response: 10, level: 0.3, cv });
    const v = f.pasar(1, { response: 10, level: 0.3, cv });
    const hz = frecuenciaDe(v);
    mira(`Paso ${tipo} con ${cv} V en la matriz`, 1000 * 2 ** cv, hz, 0.05, 'Hz');
    if (cv === 0) console.log(`      sale a ${(componente(v, hz).amplitud / 0.3).toFixed(1)} V con el nivel a tope; 2.º armónico a ${dB(componente(v, 2 * hz).amplitud / componente(v, hz).amplitud).toFixed(0)} dB`);
  }
}

// ── Banco de octavas ─────────────────────────────────────────────────────────
console.log('— Banco de octavas: centro (Hz), con 120K, 120K y 1M');
const CON = [11 * N, 5.6 * N, 2.7 * N, 1.5 * N, 680 * P, 330 * P, 150 * P, 82 * P];
const { circuito: o, centerFrequencies, levelLogBase } = octaveFilterBankConfig;
/** Un filtro de realimentación múltiple, sin aproximar: nudo de los dos condensadores. */
function banda(C, hz) {
  const s = [0, 2 * Math.PI * hz];
  const R1 = 120 * K, R2 = 1 * M, Rp = 60 * K;
  const num = [0, -s[1] / (R1 * C)];
  const den = mas([1 / (R2 * Rp * C * C) - s[1] * s[1], 0], [0, s[1] * 2 / (R2 * C)]);
  return entre(num, den);
}
CON.forEach((C, i) => {
  let mejor = 0, cima = 0;
  for (let hz = centerFrequencies[i] / 2; hz < centerFrequencies[i] * 2; hz *= 1.0005) {
    const m = modulo(banda(C, hz));
    if (m > cima) { cima = m; mejor = hz; }
  }
  mira(`Banda de ${centerFrequencies[i]} Hz`, mejor, o.centros[i], 0.002, 'Hz');
  if (i === 0) {
    mira('Ganancia en el centro', dB(cima), dB(o.ganancia), 0.005, 'dB');
    let abajo = mejor, arriba = mejor;
    while (modulo(banda(C, abajo)) > cima / Math.SQRT2) abajo *= 0.9999;
    while (modulo(banda(C, arriba)) > cima / Math.SQRT2) arriba *= 1.0001;
    mira('Q', mejor / (arriba - abajo), o.q, 0.005);
  }
});
const suma = (hz, dial) => modulo(CON.reduce((t, C) => mas(t, por([dialToLogGain(dial, levelLogBase), 0], banda(C, hz))), [0, 0]));
{
  const dial = 10;
  let alto = 0, bajo = Infinity, hzAlto = 0, hzBajo = 0;
  for (let hz = 70; hz < 7000; hz *= 1.002) {
    const m = suma(hz, dial);
    if (m > alto) { alto = m; hzAlto = hz; }
    if (m < bajo) { bajo = m; hzBajo = hz; }
  }
  console.log(`      con todos a tope, entre 70 Hz y 7 kHz: de ${dB(bajo).toFixed(1)} dB (a ${hzBajo.toFixed(0)} Hz) a ${dB(alto).toFixed(1)} dB (a ${hzAlto.toFixed(0)} Hz)`);
  console.log(`      a 50 Hz, ${dB(suma(50, dial)).toFixed(1)} dB; a 12 kHz, ${dB(suma(12000, dial)).toFixed(1)} dB`);
}

console.log(malas ? `\n${malas} no cuadran` : '\nTodo cuadra');
process.exitCode = malas ? 1 : 0;
