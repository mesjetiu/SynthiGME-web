/**
 * Dormir los módulos no se nota: pines y mandos al azar, con semilla, sobre el Synthi entero y sin navegador (dormirAlAzar.js).
 * Más semillas, con design/coste/dormir_al_azar.mjs.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MATRICES, dado, duerme, pinesAlAzar, mandoAlAzar, synthi, huella, oir } from './dormirAlAzar.js';
import { DormancyManager } from '../../src/assets/js/core/dormancyManager.js';

/** Los que solo mueven algo de un módulo que, si no tiene más pines, no suena: la frecuencia de un oscilador sin salida, el nivel de un canal sin entrada. Y del que no tiene entrada tampoco sale nada. */
const SOLO_MUEVEN = /^(oscFreqCV|oscPWM|oscSync|outputLevelCV)$/;

describe('un pin, el que sea, despierta a los dos módulos que une', () => {
  MATRICES.forEach(({ sourceMap, destMap }, m) => it(`la matriz de ${m ? 'control' : 'audio'}, entera`, () => {
    const suya = { sourceMap, destMap, connections: {} }, otra = { sourceMap: new Map(), destMap: new Map(), connections: {} };
    const gestor = new DormancyManager({ _panel3Routing: m ? otra : suya, _panel6Routing: m ? suya : otra, _panelAudios: { 3: { nodes: Array.from({ length: 12 }, () => ({})) } } });
    gestor._enabled = true;
    for (const [r, fuente] of sourceMap) for (const [c, destino] of destMap) {
      suya.connections = { [`${r}:${c}`]: {} };
      gestor.updateAllStates();
      for (const [punta, exento] of [[fuente, fuente.kind === 'outputBus'], [destino, SOLO_MUEVEN.test(destino.kind)]]) {
        const suyo = duerme(punta);
        assert.ok(suyo, `¿de qué módulo es ${punta.kind}?`);
        if (!exento) assert.ok(gestor._moduleStates.get(suyo)?.isDormant === false, `${suyo} duerme con el pin ${r}:${c}`);
      }
    }
  }));
});

describe('al azar', () => {
  for (const semilla of [4, 10, 25]) it(`semilla ${semilla}: con el sistema encendido o apagado suena lo mismo, muestra a muestra`, async () => {
    const tomas = [];
    for (const si of [true, false]) {
      const d = dado(semilla), pines = pinesAlAzar(d, 4 + d.hasta(24)), mandos = Array.from({ length: 120 }, () => mandoAlAzar(d));
      const s = await synthi({ duerme: si });
      for (const p of pines) assert.ok(await s.casilla(...p));
      for (const m of mandos) await s.mando(...m);
      s.ctx.pasar(1.2);
      tomas.push(oir(s, 0.3));
    }
    const [con, sin] = tomas;
    assert.ok(sin.izq.some(v => Math.abs(v) > 1e-3), 'la semilla ha de sonar');
    for (const k of Object.keys(sin)) {
      let peor = 0;
      sin[k].forEach((v, i) => { peor = Math.max(peor, Math.abs(v - con[k][i])); });
      assert.ok(peor < 1e-9, `${k}: ${peor}`);
    }
  });

  for (const semilla of [27, 32, 43]) it(`semilla ${semilla}: poner y quitar pines con el sonido en marcha deja lo mismo que ponerlos de golpe`, async () => {
    const d = dado(semilla), pines = pinesAlAzar(d, 14), sobran = pines.splice(9), puestos = new Set(), mandos = {};
    const uno = await synthi(), otro = await synthi();
    for (let i = 0; i < 120; i++) {
      const [k, v] = mandoAlAzar(d);
      mandos[k] = v;
      await uno.mando(k, v);
      const p = d.de([...pines, ...sobran]);
      if (d.r() < 0.6) { const si = !puestos.has(p); await uno.casilla(...p, si); puestos[si ? 'add' : 'delete'](p); }
      if (d.r() < 0.3) uno.ctx.pasar(d.r() * 0.03);
    }
    for (const p of sobran) if (puestos.has(p)) await uno.casilla(...p, false);
    for (const p of pines) if (!puestos.has(p)) await uno.casilla(...p);
    for (const m of Object.entries(mandos)) await otro.mando(...m);
    for (const p of pines) await otro.casilla(...p);
    uno.ctx.pasar(3); otro.ctx.pasar(3);
    const a = huella(uno), b = huella(otro);
    assert.ok(Object.keys(b).length > 150);
    assert.deepEqual(Object.fromEntries(Object.keys(b).map(k => [k, a[k]])), b);
  });
});
