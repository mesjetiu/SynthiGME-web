#!/usr/bin/env node
// La prueba de la latencia (Ajustes → Audio) en un navegador ya abierto en otro ordenador, con su tarjeta: qué propone cada vez, y si con eso suena sin huecos.
//   node design/tarjetas/latencia.mjs edge|firefox <puerto> [trozo del nombre de la salida]
//   VECES=3                    las que se pulsa «Buscar la mejor para este aparato»; 0, ninguna
//   COLCHONES=interactive,0.02 los que se dejan sonando, uno a uno; si no, el propuesto y el de debajo
//   SONIDO=ritmo SEGUNDOS=60   lo que suena, y cuánto · CAPTURAS=<carpeta> · WEB=<dirección>
//   ESTORBAR=<orden> SOLTAR=<orden>   lo que carga el procesador de allí con el Synthi ya abierto, y lo que lo suelta: con él cargado, la página no abre
// Los huecos: `underrunEvents` cuenta bloques, no parones; entre colchones distintos se compara lo perdido, en ms.
import { execSync } from 'node:child_process';
import { COLCHONES } from '../../src/assets/js/utils/pruebaLatencia.js';
import { manejar } from './navegador.mjs';

const [cual = 'edge', puerto = 9333, tarjeta = ''] = process.argv.slice(2);
const { WEB = 'https://mesjetiu.github.io/SynthiGME-web/', VECES = 3, SONIDO = 'ritmo', SEGUNDOS = 60, CAPTURAS, ESTORBAR, SOLTAR } = process.env;
const orden = (que) => que && console.log(`  ${execSync(que, { encoding: 'utf8' }).trim()}`);

/** El Synthi abierto con ese colchón, por esa tarjeta y casi mudo: puede haber unos cascos puestos. Mudo del todo no: Chromium suelta la tarjeta. */
async function abrirSynthi(colchon) {
  const n = await manejar(cual, puerto, { 'synthigme-restore-on-start': 'false', ...(colchon ? { 'synthigme-latency-mode': colchon } : {}) });
  await n.ir(WEB);
  await n.hasta(() => window._synthApp?.audioSettingsModal && !document.querySelector('.splash, #splash'), null, 120000);
  await n.espera(3000);
  await n.punto(720, 3);
  await n.evaluar(() => { window._synthApp.ensureAudio(); });
  await n.hasta(() => window._synthApp.engine.audioCtx?.state === 'running' && window._synthApp.engine.workletReady);
  let sale = 'la salida del sistema';
  if (tarjeta) {
    const puesta = await n.evaluar(async (t) => {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach(p => p.stop());
      const d = (await navigator.mediaDevices.enumerateDevices()).find(x => x.kind === 'audiooutput' && x.label.includes(t));
      if (d) window._synthApp.audioSettingsModal._elegirSalida(d.deviceId);
      return d?.label;
    }, tarjeta);
    if (!puesta) throw new Error(`no hay ninguna salida con «${tarjeta}»`);
    sale = puesta;
    await n.espera(1500);
  }
  await n.evaluar(() => { const e = window._synthApp.engine; e.masterBaseGain = 0.0005; for (const g of e.masterGains) g.gain.value = 0.0005; });
  return { ...n, sale };
}
const mira = (n) => n.evaluar(() => {
  const c = window._synthApp.engine.audioCtx, s = c.playbackStats;
  return { t: c.currentTime, r: performance.now() / 1000, base: 1000 * c.baseLatency, sale: 1000 * (c.outputLatency || 0), hz: c.sampleRate, sinkId: !!c.sinkId, huecos: s?.underrunEvents ?? null, perdido: 1000 * (s?.underrunDuration ?? 0) };
});

let propuesto = null;
if (+VECES) {
  const n = await abrirSynthi();
  console.log(`${cual} ${n.version} · ${n.sale} · ${JSON.stringify(await mira(n))}`);
  orden(ESTORBAR);
  const dice = () => n.evaluar(() => document.querySelector('.settings-row--result [role=status]')?.textContent);
  for (let i = 1; i <= +VECES; i++) {
    await n.evaluar(() => { document.dispatchEvent(new CustomEvent('synth:toggleSettings', { detail: { tabId: 'audio', control: 'latencyTestButton' } })); });
    await n.espera(1000);
    if (CAPTURAS && i === 1) await n.foto(`${CAPTURAS}/${cual}-antes.png`);
    const t = Date.now();
    await n.clic('#latencyTestButton');
    await n.espera(5000);
    if (CAPTURAS && i === 1) await n.foto(`${CAPTURAS}/${cual}-midiendo.png`);
    await n.hasta(() => !window._synthApp.audioSettingsModal._prueba, null, 900000);
    const s = ((Date.now() - t) / 1000).toFixed(0), r = await n.evaluar(() => window._synthApp.audioSettingsModal._resultado);
    if (CAPTURAS && i === 1) await n.foto(`${CAPTURAS}/${cual}-propone.png`);
    console.log(`${i}ª · ${s} s · ${r.estado}${r.motivo ? ` (${r.motivo})` : ''}${r.valor ? ` · ${r.valor}` : ''} · «${await dice()}»`);
    for (const m of r.medidas) console.log(`     ${m.valor} · ${m.ms.toFixed(1)} ms, sale a los ${m.salida.toFixed(1)}: ${m.huecos} huecos (${m.perdido.toFixed(1)} ms) en ${m.segundos} s`);
    // En el límite manda el mayor: es lo que se le propone a quien la pasa dos veces
    if (r.valor && COLCHONES.indexOf(r.valor) > COLCHONES.indexOf(propuesto)) propuesto = r.valor;
    await n.evaluar(() => { window._synthApp.settingsModal.close(); });
  }
  orden(SOLTAR);
  if (n.errores.length) console.log('  errores:', n.errores.slice(0, 5));
  await n.cerrar();
}

const i = COLCHONES.indexOf(propuesto);
const suenan = process.env.COLCHONES?.split(',') ?? [propuesto, COLCHONES[i - 1]].filter(Boolean);
for (const colchon of suenan) {
  const n = await abrirSynthi(colchon);
  await n.evaluar((id) => { document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })); }, SONIDO);
  await n.espera(6000);
  // Sin comprobar que suena, un cero no dice nada
  const pines = await n.evaluar(() => Object.keys(window._synthApp._panel3Routing.connections).length + Object.keys(window._synthApp._panel6Routing.connections).length);
  if (!pines) throw new Error(`${SONIDO}: no hay ningún pin puesto`);
  orden(ESTORBAR);
  const a = await mira(n);
  await n.espera(1000 * SEGUNDOS);
  const z = await mira(n);
  orden(SOLTAR);
  console.log(`${SONIDO} con ${colchon} · ${pines} pines · colchón ${z.base.toFixed(1)} ms, sale a los ${z.sale.toFixed(1)}, a ${z.hz} · reloj ${(100 * (z.t - a.t) / (z.r - a.r)).toFixed(2)} % · `
    + (z.huecos === null ? 'huecos: no los dice' : `${z.huecos - a.huecos} huecos (${(z.perdido - a.perdido).toFixed(1)} ms) en ${(z.r - a.r).toFixed(0)} s`));
  await n.cerrar();
}
process.exit(0);
