#!/usr/bin/env node
// Lo que gasta el sonido con una tarjeta de verdad y si hay cortes: abre la web publicada en otro ordenador, le carga los montajes de design/coste y lo mide.
//   HILOS='orden que ejecuta hilos.ps1 (o hilos.sh) allí' node rendimiento.mjs edge|firefox|app <puerto> [tarjeta] [montaje,montaje]     SEGUNDOS=30
import { execSync } from 'node:child_process';
import { abrir } from '../tutoriales/servir.mjs';
import { montar } from '../coste/aplicacion.mjs';
import { MONTAJES } from '../coste/montajes.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';
import { manejar } from './navegador.mjs';

const [cual = 'edge', puerto = 9333, tarjeta = '', cuales = 'fabrica,normal,tope'] = process.argv.slice(2);
const WEB = process.env.WEB ?? 'https://mesjetiu.github.io/SynthiGME-web/';
const SEGUNDOS = Number(process.env.SEGUNDOS ?? 30);

// En lo compilado no se puede importar un módulo suelto: los mandos se ponen aquí, con src/, y se llevan como patch. Los pines, aparte: `montar` los conecta
// sin dibujarlos, y en el patch no salen
const patches = {};
for (const m of cuales.split(',')) {
  const aqui = await abrir();
  await montar(aqui.page, MONTAJES[m]);
  patches[m] = {
    mandos: await aqui.page.evaluate(() => window._synthApp._serializeCurrentState()),
    pines: MONTAJES[m].pines.map(([matriz, de, a, color]) => { const { r, c } = celdaDe([matriz, de, a]); return [matriz, r, c, color]; })
  };
  await aqui.cerrar();
}

for (const latencia of (process.env.LATENCIAS ?? 'interactive').split(',')) {
  const n = await manejar(cual, puerto, { 'synthigme-latency-mode': latencia });
  await n.ir(WEB);
  await n.hasta(() => window._synthApp?.audioSettingsModal && !document.querySelector('.splash, #splash'), null, 120000);
  await n.espera(3000);
  await n.punto(720, 3);
  await n.evaluar(() => { window._synthApp.ensureAudio(); });
  await n.hasta(() => window._synthApp.engine.audioCtx?.state === 'running' && window._synthApp.engine.workletReady);
  if (tarjeta) {
    await n.evaluar(async (t) => {
      const a = window._synthApp, d = (await navigator.mediaDevices.getUserMedia({ audio: true }).then(s => { s.getTracks().forEach(p => p.stop()); return navigator.mediaDevices.enumerateDevices(); })).find(x => x.kind === 'audiooutput' && x.label.includes(t));
      a.audioSettingsModal._elegirSalida(d.deviceId);
    }, tarjeta);
    await n.espera(1500);
  }
  // Que apenas salga nada: puede haber unos cascos puestos. Se calcula igual
  await n.evaluar(() => { const e = window._synthApp.engine; e.masterBaseGain = 0.0005; for (const g of e.masterGains) g.gain.value = 0.0005; });
  for (const [m, patch] of Object.entries(patches)) {
    const puestos = await n.evaluar(async ({ mandos, pines }) => {
      const a = window._synthApp, poner = (lista, si) => Promise.all(lista.map(([m, r, c, color]) => (m === 'audio' ? a._handlePanel5AudioToggle : a._handlePanel6ControlToggle).call(a, r, c, si, color)));
      if (window.__pines) await poner(window.__pines, false);
      await a._applyPatch(mandos);
      await poner(window.__pines = pines, true);
      return Object.keys(a._panel3Routing.connections).length + Object.keys(a._panel6Routing.connections).length;
    }, patch);
    if (puestos !== patch.pines.length) throw new Error(`${m}: ${puestos} pines de ${patch.pines.length}`);
    await n.espera(5000);
    const mira = () => n.evaluar(() => {
      const c = window._synthApp.engine.audioCtx, s = c.playbackStats ?? c.playoutStats;
      return { t: c.currentTime, r: performance.now() / 1000, base: c.baseLatency * 1000, salida: c.outputLatency * 1000, hz: c.sampleRate, cortes: s && [s.underrunEvents ?? s.fallbackFramesEvents, s.underrunDuration ?? s.fallbackFramesDuration] };
    });
    const a = await mira();
    const hilos = process.env.HILOS ? execSync(process.env.HILOS, { encoding: 'utf8' }).split('\n').filter(l => /^HILO.*audio/i.test(l) || /EQUIPO/.test(l)).slice(0, 4).map(l => l.trim().replace('HILO ', '')) : [];
    while ((await mira()).r - a.r < SEGUNDOS) await n.espera(500);
    const b = await mira();
    console.log(`${cual} ${latencia} ${m.padEnd(8)} ${String(patch.pines.length).padStart(3)} pines · reloj ${(100 * (b.t - a.t) / (b.r - a.r)).toFixed(2)} % · búfer ${b.base.toFixed(1)} + ${b.salida.toFixed(1)} ms a ${b.hz} · cortes ${b.cortes ? `${b.cortes[0] - a.cortes[0]} (${(1000 * (b.cortes[1] - a.cortes[1])).toFixed(1)} ms)` : 'no lo dice'} · ${hilos.join(' · ')}`);
  }
  await n.cerrar();
}
process.exit(0);
