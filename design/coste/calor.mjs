// Si el Synthi se ha calentado al abrir (utils/calentar.js), para los guiones que miden: midiendo encima, o cortándolo sin saberlo, la cifra es de otra cosa.
//   abrir({ …, antes: { content: VIGIA } }) y, antes de tocar nada, console.log(await calentado(page))
// La copia se conoce como en calentando.mjs: es la única ganancia que nace a cero (`new GainNode`) y va derecha a la salida. Acabada, la página queda como estaba.
export const VIGIA = `(${() => {
  if (window.__calor) return;
  const c = window.__calor = {}, De = window.GainNode, { connect, disconnect } = AudioNode.prototype;
  let callada = null; const aCero = new WeakSet();
  window.GainNode = class GainNode extends De { constructor(ctx, o) { super(ctx, o); if (o?.gain === 0) aCero.add(this); } };
  AudioNode.prototype.connect = function (a, ...r) {
    if (!callada && a instanceof AudioDestinationNode && !(this.context instanceof OfflineAudioContext) && aCero.has(this)) { callada = this; c.empieza = performance.now(); }
    return connect.call(this, a, ...r);
  };
  AudioNode.prototype.disconnect = function (...r) {
    if (callada === this && !r.length) { c.acaba = performance.now(); window.GainNode = De; Object.assign(AudioNode.prototype, { connect, disconnect }); }
    return disconnect.apply(this, r);
  };
}})();`;

/** Espera a que acabe de calentar, si calienta, y lo dice. No toca nada: si a los `ms` el sonido no está en marcha, o medio segundo después de estarlo no ha empezado, es que no. */
export const calentado = (page, ms = 10000) => page.evaluate(async (ms) => {
  const c = window.__calor, espera = (t) => new Promise(r => setTimeout(r, t)), fin = performance.now() + ms;
  let marcha = null;
  while (!c.empieza) {
    const e = window._synthApp?.engine, ahora = performance.now();
    marcha = e?.workletReady && e.audioCtx?.state === 'running' ? marcha ?? ahora : null;
    if (marcha !== null && ahora - marcha > 500) return 'calor: no ha calentado (la web no lo trae, o algo lo ha cortado antes de empezar)';
    if (ahora > fin) return `calor: no ha calentado, que el sonido no arranca (${e?.audioCtx?.state})`;
    await espera(20);
  }
  while (!c.acaba && performance.now() < c.empieza + ms) await espera(20);
  if (!c.acaba) return 'calor: SIGUE CALENTANDO: lo que se mida lleva eso encima';
  const dura = c.acaba - c.empieza;
  await espera(300);
  // Son dos pasos de un segundo: menos es que algo lo ha cortado
  return dura > 1900 ? `calor: ha calentado al abrir, ${(dura / 1000).toFixed(1)} s, y se ha esperado a que acabe` : `calor: CORTADO a los ${dura.toFixed(0)} ms: no está caliente del todo`;
}, ms);
