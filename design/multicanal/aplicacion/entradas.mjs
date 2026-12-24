const ENT = [...[1,2,3,4,5,6,7,8].map(i=>'Input:input_input_amp_'+i), ...[1,2,3,4].map(i=>'Return:input_Return_'+i)];
export default async ({ p, pw, estado }) => {
  const flujos = () => pw(`pw-dump | python3 -c "
import json,sys
for o in json.JSONDecoder().raw_decode(sys.stdin.read())[0]:
    q=(o.get('info') or {}).get('props') or {}
    if q.get('media.class','').startswith('Stream'): print(o['id'],q['media.class'],q.get('node.name'),q.get('target.object'),q.get('node.latency'),o['info'].get('state'),q.get('audio.channels'))"`);
  console.log(flujos());
  // De la salida Out_1 a las doce entradas: impulso, retraso y nivel de cada una; el camino entero, ida y vuelta
  ENT.forEach(e => console.log(pw(`pw-link SynthiGME-Out-1-8:monitor_Out_1 SynthiGME-${e}`)));
  if (process.env.ENLAZA) pw('pw-link SynthiGME-Out-1-8:monitor_Out_1 tarjeta:playback_FL');
  await p.waitForTimeout(1500);
  const medir = () => p.evaluate(async () => {
    const a = window._synthApp, e = a.engine, c = e.audioCtx;
    if (!a._medidor) {
      const cod = `registerProcessor('med',class extends AudioWorkletProcessor{constructor(){super();this.b=[];}process([i]){this.b.push(i.map(x=>x.slice()));if(this.b.length===750){this.port.postMessage(this.b);this.b=[];}return true}})`;
      await c.audioWorklet.addModule(URL.createObjectURL(new Blob([cod], { type: 'text/javascript' })));
      a._medidor = new AudioWorkletNode(c, 'med', { channelCount: 13, channelCountMode: 'explicit', channelInterpretation: 'discrete' });
      const m = c.createChannelMerger(13); m.connect(a._medidor).connect(c.createGain());
      a._medidor.connect(Object.assign(c.createGain(), {})); const z = c.createGain(); z.gain.value = 0; a._medidor.connect(z).connect(e.merger, 0, 0);
      const buf = c.createBuffer(1, 96000, 48000); buf.getChannelData(0)[1000] = .5; const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(e.masterGains[4]); s.start(); s.connect(m, 0, 12);
      for (let i = 0; i < 8; i++) { a.inputAmplifiers.gainNodes[i].gain.value = 1; a.inputAmplifiers.getInputNode(i).connect(m, 0, i); }
      a._treatmentReturnModules.forEach((r, i) => { const n = r.getInputNode(); n.gain.value = 1; n.connect(m, 0, 8 + i); });
      a._medidor.port.start?.();
    }
    const b = await new Promise(f => { let n = 0; a._medidor.port.onmessage = x => { if (n++) f(x.data); }; });
    const pico = c => { let mx = 0, d = 0; b.forEach((q, k) => q[c].forEach((v, i) => { if (Math.abs(v) > mx) { mx = Math.abs(v); d = k * 128 + i; } })); return [d, +mx.toFixed(3)]; };
    const r = pico(12)[0]; return Array.from({ length: 12 }, (_, i) => { const [d, m] = pico(i); return [((d - r + 96000) % 96000), m]; }).map(x => x.join(':')).join(' ');
  });
  for (let i = 0; i < (+process.env.VECES || 2); i++) { console.log('ida y vuelta (muestras:nivel)', await medir()); console.log('entradas', await ent()); }
  function ent() { return p.evaluate(async () => JSON.stringify(await Promise.all((window._synthApp._multicanal?.entradas ?? []).map(n => new Promise(f => { n.port.onmessage = e => f(e.data); n.port.postMessage('estado'); }))))); }
  // Apagar y encender el motor
  await p.evaluate(async () => { const e = window._synthApp.engine; await e.suspendDSP(); }); await p.waitForTimeout(1500);
  await p.evaluate(async () => { const e = window._synthApp.engine; await e.resumeDSP(); }); await p.waitForTimeout(3000);
  console.log('tras apagar y encender', JSON.stringify((await estado()).cruce), await ent(), await medir());
  // A estéreo y vuelta
  const modo = async (m) => { await p.evaluate(m => { const a = window._synthApp.audioSettingsModal; a.setOutputMode(m); }, m); await p.waitForTimeout(3500); const e = await estado(); console.log(m, JSON.stringify({ ...e, toasts: e.toasts.slice(-1) })); };
  await modo('stereo'); console.log(flujos()); await modo('multichannel'); console.log(flujos());
};
