import { createServer } from 'node:http'; import pw from 'playwright';
const quien = process.argv[2], N = +process.argv[3];
const srv = createServer((q, r) => r.end('<title>x</title>')); await new Promise(f => srv.listen(0, '127.0.0.1', f));
const b = await pw[quien].launch(quien === 'chromium' ? { channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] } : { firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.navigator.permission.disabled': true } });
const c = await b.newContext(quien === 'chromium' ? { permissions: ['microphone'] } : {}); const p = await c.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`);
console.log(quien, JSON.stringify(await p.evaluate(async (N) => {
  const o = {}; try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: { ideal: N }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const t = st.getAudioTracks()[0]; o.nombre = t.label; o.canales = t.getSettings().channelCount; o.tope = t.getCapabilities?.().channelCount;
    const ctx = new AudioContext(); await ctx.resume(); const s = ctx.createMediaStreamSource(st), sp = ctx.createChannelSplitter(N); s.connect(sp); o.nodo = s.channelCount;
    const an = Array.from({ length: N }, (_, i) => { const a = new AnalyserNode(ctx, { fftSize: 32768 }); sp.connect(a, i); return a; });
    await new Promise(f => setTimeout(f, 2500)); o.hz = an.map(a => { const d = new Float32Array(a.frequencyBinCount); a.getFloatFrequencyData(d); const k = d.indexOf(Math.max(...d)); return d[k] < -80 ? '-' : Math.round(k * ctx.sampleRate / 32768); });
  } catch (e) { o.error = e.message; } return o; }, N)));
await b.close(); srv.close();
