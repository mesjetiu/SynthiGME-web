// La llave de verdad: apaga y vuelve a encender, y espera a que acabe de calentar (utils/calentar.js). A_MEDIAS=<ms>, espera solo eso: el sonido se abre antes.
// Los guiones abren el Synthi ya encendido, y así no se calienta.
const gira = (encendido) => document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido } })), espera = (ms) => new Promise(r => setTimeout(r, ms));
gira(false); await espera(1500);
const nacen = {}, De = AudioWorkletNode; let cuantos = 0;
globalThis.AudioWorkletNode = class extends De { constructor(...a) { super(...a); cuantos++; nacen[a[1]] = (nacen[a[1]] ?? 0) + 1; } };
const t = performance.now(); gira(true);
while (c.state !== 'running') await espera(5);
const suena = performance.now() - t; await espera(globalThis.A_MEDIAS ?? 2600);
globalThis.AudioWorkletNode = De;
window.__antes = `en marcha a los ${suena.toFixed(0)} ms · ${cuantos} copias ${JSON.stringify(nacen)}`;
