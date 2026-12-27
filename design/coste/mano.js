// Las copias a mano (utils/calentar.js, con calentar_a_mano.patch puesto) sin girar la llave: con el motor en marcha desde antes. Contra girar.js, dice si lo que las estropea es parar y reanudar.
const { calentar } = await import(new URL('assets/js/utils/calentar.js', document.baseURI));
const nacen = {}, De = AudioWorkletNode; let cuantos = 0;
globalThis.AudioWorkletNode = class extends De { constructor(...a) { super(...a); cuantos++; nacen[a[1]] = (nacen[a[1]] ?? 0) + 1; } };
const como = await calentar(c);
globalThis.AudioWorkletNode = De;
window.__antes = `${como} · ${cuantos} copias ${JSON.stringify(nacen)}`;
