export default async ({ p, pw, estado }) => {
  pw('pw-link SynthiGME-Out-1-8:monitor_Out_1 SynthiGME-Input:input_input_amp_1');
  // Un pitido continuo por la salida y vuelta: si se pierde algo, la onda da un salto
  await p.evaluate(async () => { const a = window._synthApp, c = a.engine.audioCtx; const o = c.createOscillator(); o.frequency.value = 375; const g = c.createGain(); g.gain.value = .5; o.connect(g).connect(a.engine.masterGains[4]); o.start(); a.inputAmplifiers.gainNodes[0].gain.value = 1;
    const cod = `registerProcessor('saltos',class extends AudioWorkletProcessor{constructor(){super();this.p=0;this.q=0;this.n=0;this.s=0;this.t=0;this.k=2*Math.cos(2*Math.PI*375/48000);this.port.onmessage=()=>this.port.postMessage([this.n,this.s,this.t])}process([i]){const x=i[0];if(!x)return true;this.t++;for(const v of x){if(Math.abs(v-(this.k*this.p-this.q))>.01){this.n++;this.s=this.t}this.q=this.p;this.p=v}return true}})`;
    await c.audioWorklet.addModule(URL.createObjectURL(new Blob([cod], { type: 'text/javascript' }))); a._s = new AudioWorkletNode(c, 'saltos'); a.inputAmplifiers.getInputNode(0).connect(a._s); const z = c.createGain(); z.gain.value = 0; a._s.connect(z).connect(a.engine.merger, 0, 0); });
  const n = (+process.env.MIN || 10);
  for (let i = 0; i <= n; i++) { const r = await p.evaluate(async () => { const a = window._synthApp; const d = (n, q) => new Promise(f => { n.port.onmessage = e => f(e.data); n.port.postMessage(q); }); return { saltos: await d(a._s, 1), cruce: await d(a._multicanal.entra, 'estado'), ent: await Promise.all(a._multicanal.entradas.map(n => d(n, 'estado'))) }; }); console.log('min', i, JSON.stringify(r)); await p.waitForTimeout(60000); }
};
