#!/usr/bin/env node
// Pines y mandos al azar, con semilla, y el sistema que duerme los módulos encendido y apagado: ¿sale lo mismo, muestra a muestra (a -180 dB)? Sin navegador.
//   node design/coste/dormir_al_azar.mjs [de=1] [hasta=40]
// Lo mismo, con pocas semillas, en tests/worklets/dormirAlAzar.test.js, que además pone y quita pines en marcha.
import { dado, pinesAlAzar, mandoAlAzar, synthi, oir } from '../../tests/worklets/dormirAlAzar.js';

const [de = 1, hasta = 40] = process.argv.slice(2).map(Number);
let mal = 0, suenan = 0;
for (let semilla = de; semilla <= hasta; semilla++) {
  const tomas = [];
  for (const duerme of [true, false]) {
    const d = dado(semilla), pines = pinesAlAzar(d, 4 + d.hasta(24)), mandos = Array.from({ length: 120 }, () => mandoAlAzar(d));
    const s = await synthi({ duerme });
    for (const p of pines) if (!await s.casilla(...p)) throw new Error(`no entra el pin ${p}`);
    for (const m of mandos) await s.mando(...m);
    s.ctx.pasar(1.2);
    tomas.push(oir(s, 0.3));
  }
  const [con, sin] = tomas, peor = (k) => sin[k].reduce((m, v, i) => Math.max(m, Math.abs(v - (con[k]?.[i] ?? 0))), 0);
  const distintas = Object.keys(sin).filter(k => peor(k) > 1e-9), suena = Object.keys(sin).filter(k => sin[k].some(v => Math.abs(v) > 1e-3));
  if (distintas.length) mal++;
  if (suena.length) suenan++;
  console.log(`${semilla}: ${distintas.length ? `DISTINTO en ${distintas.map(k => `${k} (${peor(k).toExponential(1)})`)}` : 'igual'} · con señal: ${suena.join(' ') || 'nada'}`);
}
console.log(`${mal} distintas de ${hasta - de + 1}; ${suenan} con señal en algo que se oye o se ve`);
process.exit(mal ? 1 : 0);
