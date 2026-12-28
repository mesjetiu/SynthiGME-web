// Lo más que se puede ganar calentando: abre `ritmo` y `secuencia` enteros, sin que salga nada por los altavoces, y lo deja todo como de fábrica.
// Va en ANTES de abriendo.mjs: ANTES="$(cat design/coste/tope.js)"; con «CUANTO = 1000;» delante, un segundo cada uno en vez de cinco. Para comparar, en frío: ANTES='await new Promise(r => setTimeout(r, 13000));'
const sale = app.engine.merger, callada = new GainNode(c, { gain: 0 }), un = (ms) => new Promise(r => setTimeout(r, ms));
sale.disconnect(c.destination); sale.connect(callada).connect(c.destination);     // solo los altavoces: lo que escucha oye.mjs se queda
for (const id of ['ritmo', 'secuencia']) { document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })); await un(globalThis.CUANTO ?? 5000); }
await app._resetToDefaults(); await un(3000);
sale.disconnect(callada); callada.disconnect(); sale.connect(c.destination);
