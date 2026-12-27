// Que los módulos existan sin que su código haya corrido: abre `ritmo` y `secuencia` con el sonido parado, lo deja como de fábrica y lo reanuda.
// Va en ANTES de abriendo.mjs: ANTES="$(cat design/coste/existen.js)". Es la mitad de tope.js; la otra, usado.js. Lo creado queda en window.__creados.
const sale = app.engine.merger, callada = new GainNode(c, { gain: 0 }), un = (ms) => new Promise(r => setTimeout(r, ms));
const W = globalThis.AudioWorkletNode, creados = window.__creados = [];
globalThis.AudioWorkletNode = new Proxy(W, { construct(T, a, N) { const n = Reflect.construct(T, a, N); if (a[0] === c) creados.push(a[1]); return n; } });
sale.disconnect(); sale.connect(callada).connect(c.destination);
await c.suspend(); c.resume = () => Promise.resolve();
const parado = c.currentTime;
for (const id of ['ritmo', 'secuencia']) { document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })); await un(globalThis.CUANTO ?? 1000); }
await app._resetToDefaults();
window.__antes = `creados: ${creados.join(' ')} · el sonido ha andado ${(c.currentTime - parado).toFixed(3)} s`;
delete c.resume; await c.resume(); await un(3000);
sale.disconnect(); callada.disconnect(); sale.connect(c.destination); globalThis.AudioWorkletNode = W;
