// Los techos de un canal de salida, resolviendo el plano D100-08 C1 de atrás adelante:
//   node design/matrices/techos.mjs
import { outputChannelConfig } from '../../src/assets/js/configs/index.js';
import { techosDeSalida } from '../../src/assets/js/utils/voltageConstants.js';

const V = (x) => `${x.toFixed(2)} V`;
// Ajuste del manual: 8 V p-p en la matriz, fader a tope, +16 dBm en 600 Ω
const enCarga = 0.7746 * 10 ** (16 / 20) * Math.SQRT2;
// Salida equilibrada: IC6 y su inversor IC7, cada uno con 100 Ω en serie (R24, R27)
// y con los 10 K de R25 y R26 a masa
const rCarga = 1 / (1 / 600 + 1 / 20000);
const entreHilos = enCarga * (rCarga + 200) / rCarga;
const ic6 = entreHilos / 2;
const ic5 = ic6 / 2;            // IC6 va a ×2 (R20/R21, 10 K)
console.log('en la carga', V(enCarga), '| IC6', V(ic6), '| IC5', V(ic5), '| de la columna a IC5: ×' + (ic5 / 4).toFixed(3));

const t = outputChannelConfig.techos;
const { reentrada, salida } = techosDeSalida(t);
console.log('re-entrada: IC5 topa a', V(t.topeReentrada), '→', V(reentrada * 4), 'de suma,', reentrada.toFixed(2), 'unidades');
console.log('salida:     IC6 topa a', V(t.topeSalida), '→', V(salida * 4), 'de suma,', salida.toFixed(2), 'unidades;',
  `un oscilador de 8 V p-p queda a ${(-20 * Math.log10(salida)).toFixed(1)} dBFS`);
// La célula del CEM 3330: entrada y salida juntas, 600 µA de pico (hoja del AS3330, su copia).
// La salida da ic5/51K por cada 4 V/100K de entrada.
const rIntermedia = 51e3;
for (const [fader, g] of [['a tope', 1], ['a −20 dB', 0.1]]) {
  const porVoltio = 1 / 100e3 + g * (ic5 / 4) / rIntermedia;
  console.log(`la célula del VCA, con el fader ${fader}, no topa hasta ${V(600e-6 / porVoltio)} de suma: no manda`);
}
