/**
 * El generador de tensión aleatoria, según el plano de 1982 (D100-21 C1).
 * Cada número, con sus piezas: design/aleatorio/circuito.mjs, que se ejecuta aquí entero.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { FS, disparos, nuevoAleatorio } from '../../design/aleatorio/banco.mjs';
// Después del otro: los dos bancos registran su worklet en el mismo sitio
const { nuevaEnvolvente } = await import('../../design/envolventes/banco.mjs');

const maximo = (x) => x.reduce((a, v) => Math.max(a, v), -Infinity);
const minimo = (x) => x.reduce((a, v) => Math.min(a, v), Infinity);

describe('generador aleatorio: lo que sale del worklet es lo que dan las piezas', () => {
  it('circuito.mjs cuadra: el reloj, el pulso y las tensiones', () => {
    const salida = execFileSync(process.execPath, [fileURLToPath(new URL('../../design/aleatorio/circuito.mjs', import.meta.url))], { encoding: 'utf8' });
    assert.match(salida, /Todo cuadra/);
  });

  it('con Variance al mínimo es un reloj, y los tiempos se abren por igual hacia lo corto y lo largo', () => {
    const huecos = (variance, segundos) => {
      const d = disparos(nuevoAleatorio().pasar(segundos, { variance }).key);
      return d.slice(1).map((x, i) => (x - d[i]) / FS);
    };
    const fijos = huecos(-5, 60);
    assert.ok(maximo(fijos) - minimo(fijos) < 0.001);
    // Veinte minutos: con cinco, la mediana se sale de la media octava una de cada veinte veces
    const sueltos = huecos(5, 1200).sort((a, b) => a - b);
    const [corto, medio, largo] = [0.1, 0.5, 0.9].map((q) => sueltos[Math.floor(q * sueltos.length)]);
    assert.ok(Math.abs(Math.log2(medio / 0.5)) < 0.5, `el de en medio, ${medio} s`);
    assert.ok(medio / corto > 5 && largo / medio > 5, `${corto}, ${medio} y ${largo} s`);
  });

  it('V1 y V2 cambian con cada disparo, cada una por su lado, repartidas por igual hasta ±2,5 V', () => {
    const { v1, v2, key } = nuevoAleatorio().pasar(400, { mean: 2 });
    const en = (x) => disparos(key).map((i) => x[i - 1]);
    const [a, b] = [en(v1), en(v2)];
    for (const x of [a, b]) {
      assert.ok(maximo(x) <= 2.5 && maximo(x) > 2.4 && minimo(x) >= -2.5 && minimo(x) < -2.4);
      const dentro = x.filter((v) => Math.abs(v) < 1.25).length / x.length;
      assert.ok(Math.abs(dentro - 0.5) < 0.05, `en la mitad de en medio, ${dentro}`);
    }
    const cruce = a.reduce((s, v, i) => s + v * b[i], 0) / a.length / (2.5 ** 2 / 3);
    assert.ok(Math.abs(cruce) < 0.08, `van juntas: ${cruce}`);
  });

  it('las tensiones no saltan: resbalan unos milisegundos', () => {
    const g = nuevoAleatorio();
    g.pasar(0.5, { voltage1: 0 });
    g.procesador.v1 = 1;
    g.procesador.fase = 0;
    const { v1 } = g.pasar(0.02);
    const llega = v1.findIndex((v) => v > 2.499) / FS * 1e3;
    assert.ok(llega > 6 && llega < 8.5, `${llega} ms`);
  });

  it('Key: reposo de un signo y pulso del otro, y a 0 nada', () => {
    const [mas, menos, nada] = [5, -5, 0].map((key) => nuevoAleatorio().pasar(2, { key }).key);
    assert.ok(maximo(mas) > 8.5 && minimo(mas) < -3);
    assert.ok(minimo(menos) < -8.5 && maximo(menos) > 1.2 && maximo(menos) < 1.3);
    assert.equal(maximo(nada.map(Math.abs)), 0);
  });

  it('un pulso tan corto dispara las envolventes, como dice el Handbook', () => {
    const { key } = nuevoAleatorio().pasar(3);
    const { env } = nuevaEnvolvente({ mode: 3 }).pasar(3, { puerta: (t) => key[Math.round(t * FS)] ?? 0 });
    let veces = 0;
    for (let i = 1; i < env.length; i++) if (env[i] > 2 && env[i - 1] <= 2) veces++;
    assert.equal(veces, disparos(key).length);
  });
});
