import { createServer } from 'node:http'; import { spawn } from 'node:child_process'; import pw from 'playwright';
const srv = createServer((q, r) => { r.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); r.setHeader('Cross-Origin-Embedder-Policy', 'require-corp'); r.end('<title>x</title>'); }); await new Promise(f => srv.listen(0, '127.0.0.1', f));
const b = await pw.chromium.launch({ channel: 'chromium', ignoreDefaultArgs: ['--mute-audio'], args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] });
const c = await b.newContext({ permissions: ['microphone'] }), p = await c.newPage(); await p.goto('http://127.0.0.1:' + srv.address().port + '/');
console.log(JSON.stringify(await p.evaluate(async () => {
  const o = {}, ds = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput'), id = n => ds.find(d => d.label.includes(n)).deviceId;
  const uno = new AudioContext({ sinkId: id('UnoA') }), dos = new AudioContext({ sinkId: id('DosB') });
  for (const x of [uno, dos]) { await x.resume(); x.destination.channelCount = 8; x.destination.channelInterpretation = 'discrete'; }
  // 16 señales nacen en el primero; 8 cruzan al segundo por memoria compartida
  const cod = "registerProcessor('sale',class extends AudioWorkletProcessor{constructor(o){super();this.b=new Float32Array(o.processorOptions.b);this.i=new Int32Array(o.processorOptions.i);this.n=0}process(e){for(let c=0;c<8;c++){const x=e[0][c];if(x)for(let k=0;k<128;k++)this.b[((this.n+k)%8192)*8+c]=x[k]}this.n+=128;Atomics.store(this.i,0,this.n);return true}});registerProcessor('entra',class extends AudioWorkletProcessor{constructor(o){super();this.b=new Float32Array(o.processorOptions.b);this.i=new Int32Array(o.processorOptions.i);this.r=-1;this.f=0}process(e,s){const w=Atomics.load(this.i,0);if(this.r<0){if(w<2048)return true;this.r=w-1024}if(w-this.r<128||w-this.r>8000){this.f++;this.r=w-1024}for(let c=0;c<8;c++)for(let k=0;k<128;k++)s[0][c][k]=this.b[((this.r+k)%8192)*8+c];this.r+=128;this.port.postMessage([w-this.r,this.f]);return true}})";
  const u = URL.createObjectURL(new Blob([cod], { type: 'text/javascript' })); await uno.audioWorklet.addModule(u); await dos.audioWorklet.addModule(u);
  const po = { b: new SharedArrayBuffer(8192 * 8 * 4), i: new SharedArrayBuffer(4) };
  const m1 = uno.createChannelMerger(8), m2 = uno.createChannelMerger(8); m1.connect(uno.destination);
  const sale = new AudioWorkletNode(uno, 'sale', { processorOptions: po, channelCount: 8, channelCountMode: 'explicit', channelInterpretation: 'discrete' }); m2.connect(sale); sale.connect(uno.destination);
  const en = new AudioWorkletNode(dos, 'entra', { numberOfInputs: 0, outputChannelCount: [8], processorOptions: po }); en.connect(dos.destination);
  for (let i = 0; i < 16; i++) { const s = uno.createOscillator(), g = uno.createGain(); g.gain.value = .3; s.frequency.value = 300 + 200 * i; s.connect(g).connect(i < 8 ? m1 : m2, 0, i % 8); s.start(); }
  const col = []; en.port.onmessage = e => col.push(e.data); await new Promise(f => setTimeout(f, 12000));
  o.colchon = [Math.min(...col.map(x => x[0])), Math.max(...col.map(x => x[0]))]; o.saltos = col.at(-1)?.[1]; o.max = [uno.destination.maxChannelCount, dos.destination.maxChannelCount]; return o; })));
for (const mon of ['multi', 'dos']) {
  const r = spawn(process.env.REC || 'parec', ['--raw', '--format=float32le', '--rate=48000', '--channels=8', '--channel-map=front-left,front-right,front-center,lfe,rear-left,rear-right,side-left,side-right', '-d', mon + '.monitor'], { stdio: ['ignore', 'pipe', 'inherit'] }), t = []; r.stdout.on('data', d => t.push(d)); await new Promise(f => setTimeout(f, 2500)); r.kill();
  const B = Buffer.concat(t), x = new Float32Array(B.buffer.slice(B.byteOffset, B.byteOffset + (B.length >> 2 << 2))), F = 24000, ini = Math.floor(x.length / 8) - F;
  console.log(mon, Array.from({ length: 8 }, (_, ch) => { const q = []; for (let k = 0; k < 16; k++) { const w = 2 * Math.PI * (300 + 200 * k) / 48000; let a = 0, s = 0; for (let i = 0; i < F; i++) { const v = x[(ini + i) * 8 + ch]; a += v * Math.cos(w * i); s += v * Math.sin(w * i); } if (2 * Math.hypot(a, s) / F > .01) q.push(k + 1); } return 'toma ' + (ch + 1) + '=' + (q.join('+') || '-'); }).join('  '));
}
await b.close(); srv.close();
