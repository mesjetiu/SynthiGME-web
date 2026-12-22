// Micrófono y salida con dispositivos falsos de Chromium: cuántos micrófonos se abren al pinchar tres
// entradas, qué pasa sin permiso y con una salida guardada que ya no existe.
// Uso: node design/caza-bugs-2026-12/dispositivos.mjs <carpeta compilada>
import { abrir, toast } from './banco.mjs';
const carpeta = process.argv[2] || 'docs';
const falso = ['--use-fake-device-for-media-stream'];
const antes = () => {
  const o = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.__mics = [];
  navigator.mediaDevices.getUserMedia = async c => {
    try { const s = await o(c); window.__mics.push(s); return s; } catch (e) { window.__mics.push(e.name); throw e; }
  };
};
const pinchar = p => p.evaluate(async () => {
  const app = window._synthApp, e = app._serializeCurrentState(), { sourceMap, destMap } = app._panel3Routing;
  const filas = [...sourceMap].filter(([, v]) => v.kind === 'inputAmp').slice(0, 3).map(([i]) => i);
  const col = [...destMap].find(([, v]) => v.kind === 'outputBus' && v.bus === 1)[0];
  e.modules.matrixAudio.connections = filas.map(f => [f, col]);
  e.modules.inputAmplifiers['input-amplifiers'].levels[0] = 10;
  Object.assign(e.modules.outputFaders.channels[0], { level: 10, power: true });
  await app._applyPatch(e); await new Promise(r => setTimeout(r, 2500));
  const a = app.engine.audioCtx.createAnalyser(); a.fftSize = 32768; app.inputAmplifiers.getOutputNode(0).connect(a);
  await new Promise(r => setTimeout(r, 1500)); const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d);
  return { mics: window.__mics.map(s => typeof s === 'string' ? s : s.getAudioTracks()[0].readyState), canales: app._systemAudioChannelCount, pico: +Math.max(...d).toFixed(3) };
});
{ const a = await abrir(carpeta, { args: falso, permisos: ['microphone'], antes });
  console.log('con permiso, tres pines:', JSON.stringify(await pinchar(a.p)), a.consola); await a.cerrar(); }
{ const a = await abrir(carpeta, { args: falso, antes });
  console.log('sin permiso:', JSON.stringify(await pinchar(a.p)), '|', await toast(a.p));
  await a.ctx.grantPermissions(['microphone']); await a.p.reload(); await a.p.waitForTimeout(5000);
  console.log('concedido después y recargado:', JSON.stringify(await pinchar(a.p))); await a.cerrar(); }
{ const a = await abrir(carpeta, { args: falso, guardado: { 'synthigme-output-device': 'no-existe', 'synthigme-input-device': 'tampoco' }, permisos: ['microphone'], antes });
  console.log('salida guardada que no existe:', await toast(a.p)); console.log('y entrada:', JSON.stringify(await pinchar(a.p)), '|', await toast(a.p), a.consola); await a.cerrar(); }
