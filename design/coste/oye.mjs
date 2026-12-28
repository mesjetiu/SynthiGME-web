// Para abriendo.mjs con OYE=1: en qué momento cae cada hueco, y si ahí se oiría. De cada bloque se guarda a qué hora se calcula, lo que sale por la mezcla y a
// cuánto está el volumen general, que se copia en una ganancia aparte.
// La regla (F1e3i, vista en la traza de Chromium): el navegador pide un colchón cada D ms y guarda uno de más; el que se acaba de calcular más de 2 D después de
// pedirse llega tarde, se tira entero y en su sitio sale silencio. Al lado va siempre lo que ha contado el navegador: si no cuadra, la regla no vale en esa página.
const OYE = `registerProcessor('oye', class extends AudioWorkletProcessor {
  constructor() { super(); this.d = new Float64Array(400000); this.n = 0; this.port.onmessage = () => { this.port.postMessage(this.d.slice(0, this.n)); this.n = 0; }; }
  process([sale, volumen]) { let p = 0; for (const c of sale) for (const x of c) if (x > p) p = x; else if (-x > p) p = -x;
    if (this.n < this.d.length) { this.d[this.n++] = currentFrame / 128; this.d[this.n++] = Date.now(); this.d[this.n++] = p; this.d[this.n++] = volumen[0]?.[0] ?? 0; } return true; } })`;

export async function escuchar(page) {
  await page.evaluate(async (fuente) => {
    const { engine } = window._synthApp, c = engine.audioCtx, p = engine.masterGains[0].gain;
    await c.audioWorklet.addModule(URL.createObjectURL(new Blob([fuente], { type: 'text/javascript' })));
    const n = window.__oye = new AudioWorkletNode(c, 'oye', { numberOfInputs: 2, numberOfOutputs: 1 }), uno = new ConstantSourceNode(c), espejo = new GainNode(c, { gain: p.value });
    for (const m of ['setValueAtTime', 'setTargetAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime']) p[m] = (...a) => { espejo.gain[m](...a); return AudioParam.prototype[m].apply(p, a); };
    uno.connect(espejo).connect(n, 0, 1); uno.start(); engine.merger.connect(n, 0, 0); n.connect(c.destination); window.__espejo = [uno, espejo, p];
  }, OYE);
  return () => page.evaluate(() => new Promise(r => { window.__oye.port.onmessage = (e) => r([...e.data]); window.__oye.port.postMessage(0); }));
}

/** Los colchones, con lo que se retrasa cada uno. d: lo de la sonda · cero: bloque en que empieza cada tanda · D: lo que dura, ms */
export function colchones(d, { pedido, porTanda, cero, D }) {
  const b = [], t = []; for (let i = 0; i < d.length; i += 4) b.push({ n: d[i], t: d[i + 1] - pedido, pico: d[i + 2], vol: d[i + 3] });
  for (let i = b.findIndex(x => x.n % porTanda === cero); i + porTanda < b.length; i += porTanda) { const q = b.slice(i, i + porTanda); t.push({ k: t.length, ini: q[0].t, fin: q.at(-1).t, vol: Math.max(...q.map(x => x.vol)), pico: Math.max(...q.map(x => x.pico)), q }); }
  // A qué hora toca pedir cada uno: la de los que no se retrasan
  const toca = t.map(x => x.ini - x.k * D).sort((x, y) => x - y)[Math.floor(t.length * 0.05)];
  for (const x of t) { x.tarde = x.fin - (toca + x.k * D); x.perdido = x.tarde > 2 * D; }
  return t;
}

export function contar(t, contados) {
  const tope = Math.max(...t.map(x => x.vol)), tras = t.flatMap(x => x.q).filter(x => x.t >= 0), db = (p) => (p > 1e-5 ? (20 * Math.log10(p)).toFixed(0) : 'nada');
  const baja = tras.find(x => x.vol < 0.05 * tope), sube = tras.find(x => baja && x.n > baja.n && x.vol > 0.05 * tope), suena = tras.find(x => sube && x.n >= sube.n && x.pico > 1e-3);
  const p = t.filter(x => x.perdido && x.fin > 0), oidos = p.filter(x => x.pico > 1e-3);
  return `           OYE: volumen abajo de ${baja?.t} a ${sube?.t} ms; suena desde ${suena?.t} · colchones perdidos, por la regla: ${p.length} (contados: ${contados}); con sonido dentro: ${oidos.length} · el último acaba a los ${p.at(-1)?.fin ?? '-'} ms`
    + p.map(x => `\n             de ${x.ini} a ${x.fin} ms · volumen ${(100 * x.vol / tope).toFixed(0)} % · pico ${db(x.pico)} dB`).join('');
}
