import { createServer } from 'node:http'; import pw from 'playwright';
const srv = createServer((q, r) => r.end('<title>x</title>')); await new Promise(f => srv.listen(0, '127.0.0.1', f));
const b = await pw.chromium.launch({ channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] }), c = await b.newContext({ permissions: ['microphone'] }), p = await c.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`);
console.log(JSON.stringify(await p.evaluate(async () => { const ctx = new AudioContext(); await ctx.resume(); const an = [], no = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  const ds = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.label.includes('Par')).sort((a, b) => a.label < b.label ? -1 : 1);
  window.st = []; for (const d of ds) { const s = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: d.deviceId }, channelCount: 2, ...no } }); st.push(s); const sp = ctx.createChannelSplitter(2); ctx.createMediaStreamSource(s).connect(sp); for (const i of [0, 1]) { const a = new AnalyserNode(ctx, { fftSize: 32768 }); sp.connect(a, i); an.push(a); } }
  await new Promise(f => setTimeout(f, 3000)); return { pares: ds.map(d => d.label), hz: an.map(a => { const d = new Float32Array(a.frequencyBinCount); a.getFloatFrequencyData(d); const k = d.indexOf(Math.max(...d)); return d[k] < -80 ? '-' : Math.round(k * ctx.sampleRate / 32768); }) }; })));
await b.close(); srv.close();
