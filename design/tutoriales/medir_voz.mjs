#!/usr/bin/env node
// Lo que le pasa a una voz en el Synthi, medido con la de voz.mjs por el micrófono: cuánto nivel hace falta, y qué hacen el
// filtro y el anillo. Y qué pasa si se niega el permiso o no hay micrófono. No comprueba nada: enseña números.
// Uso: node design/tutoriales/medir_voz.mjs [nivel|filtro|anillo|manda|negado|falta]; con FONDO=-55, el ruido de una habitación
import { abrir } from './servir.mjs';
import { ponerOido } from './oido.mjs';
import { alineada, VUELTA, PARTES } from './voz.mjs';

const solo = process.argv[2];
const quiere = (que) => !solo || solo === que;
const db = (v) => +(20 * Math.log10(v + 1e-9)).toFixed(1);
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
/** Lo brillante: lo que cambia de una muestra a otra, respecto a lo fuerte que suena. */
const brillo = (x) => +(db(rms(x.slice(1).map((v, i) => v - x[i]))) - db(rms(x))).toFixed(1);
const en = (x, f, sr) => {
  let [re, im] = [0, 0];
  x.forEach((v, i) => { const w = v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / x.length)); re += w * Math.cos(2 * Math.PI * f * i / sr); im += w * Math.sin(2 * Math.PI * f * i / sr); });
  return db(4 * Math.hypot(re, im) / x.length);
};

const NOMBRE = { voz: 'el micrófono', negado: 'permiso negado', falta: 'sin micrófono' };
for (const microfono of ['voz', 'negado', 'falta']) {
  if (microfono === 'voz' ? ['negado', 'falta'].includes(solo) : !quiere(microfono)) continue;
  const { page, errores, cerrar } = await abrir({ ancho: 1440, alto: 810, microfono });
  await ponerOido(page);
  console.log(`\n— ${NOMBRE[microfono]}`);
  const m = (mandos) => page.evaluate(async (l) => { for (const [n, v] of l) S.m(n, v); await S.espera(400); }, Object.entries(mandos));
  const pin = (...que) => page.evaluate(q => S.pin(...q), que);
  const quita = (...que) => page.evaluate(q => S.quita(...q), que);
  /** Dos vueltas largas del canal 1, por partes. */
  const oye = async (alReves) => {
    const { x, sr } = await page.evaluate(async (ms) => { const { x } = await S.graba(() => S.espera(ms)); return { x: Array.from(x), sr: S.sr }; }, (2 * VUELTA + 0.5) * 1000);
    return { partes: alineada(x, sr, { alReves }), sr, pico: db(x.reduce((a, v) => Math.max(a, Math.abs(v)), 0)) };
  };
  const cuenta = (que, { partes, pico }) => console.log(`   ${que}: ${PARTES.map(({ id }) => `${id} ${db(rms(partes[id]))}${id === 'silencio' ? '' : ` (${brillo(partes[id])})`}`).join(' | ')} | pico ${pico}`);
  await m({ 'salida/1/level': 6, 'salida/1/power': true, 'entrada/1': 5 });
  await pin('audio', 'entrada/1', 'salida/1');
  await page.waitForTimeout(3000);
  console.log('   ', JSON.stringify(await page.evaluate(() => ({ conectado: !!S.app._systemAudioConnected, canales: S.app._systemAudioChannelCount,
    adonde: S.app._inputRoutingGains?.map(f => f.map(g => +g.gain.value.toFixed(2)).join('')), negado: S.app.audioSettingsModal.isMicrophonePermissionDenied(),
    pinPuesto: S.app.largeMatrixAudio.table.querySelectorAll('.pin-btn.active').length,
    avisos: [...document.querySelectorAll('[class*=toast]')].map(t => t.textContent.trim()).filter(Boolean) }))));
  if (microfono === 'voz') {
    if (quiere('nivel')) for (const n of [5, 6, 7, 8, 9, 10]) { await m({ 'entrada/1': n }); cuenta(`Level ${n}`, await oye()); }
    await m({ 'entrada/1': 8 });
    if (quiere('filtro')) {
      await quita('audio', 'entrada/1', 'salida/1'); await pin('audio', 'entrada/1', 'lp/1'); await pin('audio', 'lp/1', 'salida/1');
      await m({ 'lp/1/level': 7 });
      for (const [f, r] of [[10, 0], [6, 0], [5, 0], [4.5, 0], [4, 0], [6, 4], [5, 4]]) { await m({ 'lp/1/frequency': f, 'lp/1/response': r }); cuenta(`filtro ${f}, Response ${r}`, await oye()); }
      await quita('audio', 'entrada/1', 'lp/1'); await quita('audio', 'lp/1', 'salida/1');
    }
    if (quiere('manda')) {
      // Un diente de sierra por el filtro, y la voz, solo al seguidor, que mueve la frecuencia
      await quita('audio', 'entrada/1', 'salida/1');
      for (const p of [['audio', 'osc/1/sineSaw', 'lp/1'], ['audio', 'lp/1', 'salida/1'], ['audio', 'entrada/1', 'seguidor/1'], ['control', 'seguidor/1', 'lp/1/frequency']]) await pin(...p);
      await m({ 'osc/1/sawtoothLevel': 0.85, 'osc/1/sineLevel': 0, 'osc/1/frequency': +(process.env.OSC ?? 5), 'lp/1/response': 0, 'lp/1/level': 7 });
      for (const [f, r] of (process.env.CUALES ? JSON.parse(process.env.CUALES) : [[2, 5], [2, 6], [2, 7], [2, 10], [6, 4], [6, 3]])) {
        await m({ 'lp/1/frequency': f, 'seguidor/1/level': r });
        cuenta(`filtro ${f}, Range ${r}`, await oye(r < 5));
      }
      // Lo del manual: la voz, por el filtro que ella misma abre
      await quita('audio', 'osc/1/sineSaw', 'lp/1'); await pin('audio', 'entrada/1', 'lp/1');
      for (const [f, r] of (process.env.PROPIA ? JSON.parse(process.env.PROPIA) : [[2, 7], [2, 5], [10, 5]])) { await m({ 'lp/1/frequency': f, 'seguidor/1/level': r }); cuenta(`la voz, filtro ${f}, Range ${r}`, await oye()); }
      for (const p of [['audio', 'entrada/1', 'lp/1'], ['audio', 'lp/1', 'salida/1'], ['audio', 'entrada/1', 'seguidor/1'], ['control', 'seguidor/1', 'lp/1/frequency']]) await quita(...p);
    }
    if (quiere('anillo')) {
      await quita('audio', 'entrada/1', 'salida/1');
      await pin('audio', 'entrada/1', 'anillo/1/a'); await pin('audio', 'osc/1/sineSaw', 'anillo/1/b'); await pin('audio', 'anillo/1', 'salida/1');
      await m({ 'osc/1/sineLevel': 0.9, 'osc/1/frequency': 3 });
      for (const [nivel, f] of [[7, 3], [9, 3], [9, 5], [9, 6]]) {
        await m({ 'anillo/1/level': nivel, 'osc/1/frequency': f });
        const o = await oye();
        // El oscilador, solo, para saber su altura
        const [suyo] = await page.evaluate(async () => { S.quita('audio', 'anillo/1', 'salida/1'); S.pin('audio', 'osc/1/sineSaw', 'salida/1'); await S.espera(200); const { x } = await S.graba(() => S.espera(600)); S.quita('audio', 'osc/1/sineSaw', 'salida/1'); S.pin('audio', 'anillo/1', 'salida/1'); return [S.hz(x)]; });
        cuenta(`anillo ${nivel}, oscilador ${f} (${suyo} Hz)`, o);
        console.log(`      «media», sus armónicos 4 y 5: ${[4, 5].map(h => en(o.partes.media, h * 164.81, o.sr)).join(' ')} | a los lados del 4: ${[-1, 1].map(s => en(o.partes.media, 4 * 164.81 + s * suyo, o.sr)).join(' ')}`);
      }
    }
  }
  if (errores.length) console.log('   errores:', errores.slice(0, 3).map(e => e.slice(0, 200)).join(' | '));
  await cerrar();
}
