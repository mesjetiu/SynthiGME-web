// La llave de verdad: apaga y vuelve a encender, y espera a que acabe de calentar (utils/calentar.js). A_MEDIAS=<ms>, espera solo eso: el sonido se abre antes.
// Con el Synthi abierto apagado (APAGADO=1 en abriendo.mjs), que es como se abre: encendido, ya habría calentado al abrir y aquí no lo haría.
const gira = (encendido) => document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido } })), espera = (ms) => new Promise(r => setTimeout(r, ms));
gira(false); await espera(1500);
if (c.state === 'running') await c.suspend();     // si ya estaba apagado, lo ha puesto en marcha el guion
const nacen = {}, De = AudioWorkletNode; let cuantos = 0;
globalThis.AudioWorkletNode = class extends De { constructor(...a) { super(...a); cuantos++; nacen[a[1]] = (nacen[a[1]] ?? 0) + 1; } };
const t = performance.now(); gira(true);
// SIN_CALENTAR (abriendo.mjs): una tecla que no es ninguna, antes de que empiece
if (globalThis.SIN_CALENTAR) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Unidentified' }));
while (c.state !== 'running') await espera(5);
const suena = performance.now() - t; await espera(globalThis.A_MEDIAS ?? 2600);
globalThis.AudioWorkletNode = De;
const calor = window.__calor;
// Cuenta por el reloj del sonido: con el ordenador cargado dura más, y abriendo entonces se cortaría
for (let i = 0; i < 1000 && !globalThis.A_MEDIAS && calor?.empieza && !calor.acaba; i++) await espera(10);
window.__antes = `en marcha a los ${suena.toFixed(0)} ms · ${cuantos} copias ${JSON.stringify(nacen)} · ${!calor?.empieza ? 'SIN CALENTAR' : !calor.acaba ? 'SIGUE CALENTANDO' : `calentó ${(calor.acaba - calor.empieza).toFixed(0)} ms`}`;
