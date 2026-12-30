// La página, llevada: el sonido se calcula sin tarjeta, de 8 en 8 bloques, y los relojes de la página van con él. Así tocar lo mismo suena igual dos veces.
// Se mete antes que la web, y antes que el apuntador. Sin `azar`, no lo siembra ni espera al hilo del sonido: con el contexto de mentira no lo hay. Va entera dentro de la función porque viaja como texto. Deja window.__lleva.

export function LLEVAR({ bloques, frecuencia = 48000, cada = 8, azar }) {
  const real = Object.fromEntries(['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'fetch'].map(k => [k, window[k].bind(window)]));
  const ya = performance.now.bind(performance), fecha = Date.now.bind(Date), desfase = fecha() - ya();
  const Fuera = OfflineAudioContext, Nodo = AudioWorkletNode, { suspend, resume, startRendering } = Fuera.prototype, { addModule } = Worklet.prototype, avisa = MessagePort.prototype.postMessage;
  const hora = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime').get, oye = EventTarget.prototype.addEventListener, calla = EventTarget.prototype.removeEventListener;
  const L = window.__lleva = { b: 0, t: null, ctx: null, errores: [], pedidos: 0 };
  const falla = (e) => { L.errores.push(String(e?.stack ?? e)); };

  // Los relojes. Mientras la web se abre van con el del ordenador; desde `parar`, con el del sonido
  let cuenta = 1; const relojes = new Map(), cuadros = new Map(), ahora = () => L.t ?? ya();
  const suena = (r) => { if (r.cada === undefined) relojes.delete(r.id); else { r.cuando = Math.max(r.cuando + Math.max(1, r.cada), L.t === null ? ya() : 0); if (L.t === null) arma(r); } try { r.f(...r.args); } catch (e) { falla(e); } };
  const arma = (r) => { r.real = real.setTimeout(() => suena(r), Math.max(0, r.cuando - ya())); };
  const pon = (f, ms, args, cada) => { const r = { id: cuenta++, f, args, cada, cuando: ahora() + Math.max(0, +ms || 0) }; relojes.set(r.id, r); if (L.t === null) arma(r); return r.id; };
  const quita = (id) => { const r = relojes.get(id); if (r) { real.clearTimeout(r.real); relojes.delete(id); } };
  window.setTimeout = (f, ms, ...a) => pon(f, ms, a);
  window.setInterval = (f, ms, ...a) => pon(f, ms, a, Math.max(1, +ms || 0));
  window.clearTimeout = window.clearInterval = quita;
  const pinta = (id) => { const f = cuadros.get(id); cuadros.delete(id); try { f.f(ahora()); } catch (e) { falla(e); } };
  window.requestAnimationFrame = (f) => { const id = cuenta++, c = { f }; cuadros.set(id, c); if (L.t === null) c.real = real.requestAnimationFrame(() => pinta(id)); return id; };
  window.cancelAnimationFrame = (id) => { const c = cuadros.get(id); if (c?.real) real.cancelAnimationFrame(c.real); cuadros.delete(id); };
  window.requestIdleCallback = (f) => pon(() => f({ didTimeout: false, timeRemaining: () => 10 }), 1, []);
  window.cancelIdleCallback = quita;
  performance.now = ahora;
  Date.now = () => Math.round(ahora() + desfase);
  window.fetch = (...a) => { L.pedidos++; return real.fetch(...a).finally(() => { L.pedidos--; }); };

  // El azar, con semilla en cada módulo, antes que ningún otro worklet
  let sembrado = null;
  Worklet.prototype.addModule = async function (...a) { if (L.ctx && azar) await (sembrado ??= addModule.call(L.ctx.audioWorklet, URL.createObjectURL(new Blob([azar], { type: 'text/javascript' })))); return addModule.apply(this, a); };

  let anda = false; const oyen = new Set();
  const cambia = (si) => { if (anda === si) return; anda = si; const e = new Event('statechange'); for (const f of [...oyen]) f.call(L.ctx, e); };
  window.AudioContext = class AudioContext extends Fuera {
    constructor() { super(2, bloques * 128, frecuencia); if (L.ctx) falla('otro AudioContext'); L.ctx = this; real.setTimeout(() => cambia(true)); }
    get state() { return anda ? 'running' : 'suspended'; }
    get baseLatency() { return 512 / frecuencia; }
    get outputLatency() { return 0; }
    async resume() { cambia(true); }
    async suspend() { cambia(false); }
    async close() { cambia(false); }
    addEventListener(t, f, ...r) { if (t === 'statechange') oyen.add(f); else oye.call(this, t, f, ...r); }
    removeEventListener(t, f, ...r) { if (t === 'statechange') oyen.delete(f); else calla.call(this, t, f, ...r); }
  };

  // Lo que se manda a los módulos y lo que contestan, ya entregado: una ida y vuelta por el hilo del sonido, y un respiro
  let vigia = null;
  const espera = (ms) => new Promise(r => real.setTimeout(r, ms));
  L.calma = async (ms = 4) => {
    if (sembrado) {
      await sembrado; vigia ??= new Nodo(L.ctx, 'vigia', { numberOfInputs: 0 });
      await new Promise(r => { vigia.port.onmessage = r; avisa.call(vigia.port, 0); });
    }
    await espera(ms);
    while (L.pedidos) await espera(2);
  };
  // Las copias con que la web se calienta al abrir (utils/calentar.js) no son del sonido, y traen módulos que no usa: se cortan como al tocar algo
  const corta = setInterval(() => document.dispatchEvent(new CustomEvent('synth:userInteraction')), 10);
  /** Desde aquí, nada se mueve solo. */
  L.parar = () => { L.t = ya(); for (const r of relojes.values()) real.clearTimeout(r.real); for (const c of cuadros.values()) real.cancelAnimationFrame(c.real); };

  let fin = null;
  /** Un paso: los relojes que tocan, el cuadro, y `cada` bloques de sonido (con `sonido` a false, solo la página). */
  L.paso = async ({ sonido = true, ms } = {}) => {
    if (sonido) clearInterval(corta);
    for (;;) {
      const r = [...relojes.values()].filter(x => x.cuando <= L.t).sort((a, b) => a.cuando - b.cuando || a.id - b.id)[0];
      if (!r) break;
      suena(r); await L.calma(0);
    }
    for (const id of [...cuadros.keys()]) pinta(id);
    await L.calma(ms);
    L.t += 1000 * cada * 128 / frecuencia;
    if (!sonido || !anda) return;
    const b = L.b + cada, llega = b < bloques ? suspend.call(L.ctx, b * 128 / frecuencia) : null;
    if (L.b) await resume.call(L.ctx); else fin = startRendering.call(L.ctx);
    if (llega) { await llega; const es = Math.round(hora.call(L.ctx) * frecuencia / 128); if (es !== b) throw new Error(`parado en el bloque ${es}, y no en el ${b}`); }
    L.b = b;
    if (!llega) L.sonido = await fin;
  };
  L.canal = (c) => { const x = L.sonido.getChannelData(c), b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); let s = ''; for (let i = 0; i < b.length; i += 8190) s += btoa(String.fromCharCode(...b.subarray(i, i + 8190))); return s; };
}
