import { createServer } from 'node:http'; import { spawn } from 'node:child_process';
import pw from 'playwright';
const quien = process.argv[2] || 'chromium', N = +(process.argv[3] || 8), sinkBuscado = process.argv[4] || '';
const srv = createServer((q, r) => r.end('<title>x</title>')); await new Promise(f => srv.listen(0, '127.0.0.1', f));
const b = await pw[quien].launch(quien === 'chromium' ? { channel: 'chromium', ignoreDefaultArgs: ['--mute-audio'], args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] } : { firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.navigator.permission.disabled': true, 'media.setsinkid.enabled': true } });
const c = await b.newContext(quien === 'chromium' ? { permissions: ['microphone'] } : {}); const p = await c.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`);
const r = await p.evaluate(async ([N, busca]) => {
  const o = {}; const ctx = new AudioContext(); o.max = ctx.destination.maxChannelCount; o.sr = ctx.sampleRate;
  try { await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { o.gum = e.message; }
  const ds = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput'); o.salidas = ds.map(d => d.label);
  if (busca) { const d = ds.find(d => d.label.includes(busca)); if (d) try { await ctx.setSinkId(d.deviceId); o.trasElegir = ctx.destination.maxChannelCount; } catch (e) { o.setSink = e.message; } }
  const n = Math.min(N, ctx.destination.maxChannelCount);
  try { ctx.destination.channelCount = n; ctx.destination.channelInterpretation = 'discrete'; } catch (e) { o.cc = e.message; }
  const m = ctx.createChannelMerger(n); m.connect(ctx.destination);
  for (let i = 0; i < n; i++) { const g = ctx.createGain(); g.gain.value = .3; const s = ctx.createOscillator(); s.frequency.value = 300 + 200 * i; s.connect(g).connect(m, 0, i); s.start(); }
  await ctx.resume(); o.pedidos = n; o.estado = ctx.state; return o;
}, [N, sinkBuscado]);
console.log(quien, b.version(), JSON.stringify(r));
await new Promise(f => setTimeout(f, 1500));
const M = +(process.env.CANALES || 8), rec = spawn(process.env.REC || 'parec', ['--raw', '--format=float32le', '--rate=48000', `--channels=${M}`, ...(process.env.MAPA ? [`--channel-map=${process.env.MAPA}`] : []), '-d', process.env.MON || 'multi.monitor'], { stdio: ['ignore', 'pipe', 'inherit'] });
const t = []; rec.stdout.on('data', d => t.push(d)); await new Promise(f => setTimeout(f, 2500)); rec.kill();
const B = Buffer.concat(t), x = new Float32Array(B.buffer.slice(B.byteOffset, B.byteOffset + (B.length >> 2 << 2))), F = 24000, tot = Math.floor(x.length / M), ini = tot - F;
if (ini < 0) console.log('grabado de menos', tot); else for (let ch = 0; ch < M; ch++) {
  const pot = []; for (let k = 0; k < N; k++) { const w = 2 * Math.PI * (300 + 200 * k) / 48000; let a = 0, s = 0; for (let i = 0; i < F; i++) { const v = x[(ini + i) * M + ch]; a += v * Math.cos(w * i); s += v * Math.sin(w * i); } pot.push(2 * Math.hypot(a, s) / F); }
  console.log(`  toma ${ch + 1}:`, pot.map((v, k) => v > .003 ? `canal ${k + 1} (${v.toFixed(2)})` : '').filter(Boolean).join(' + ') || 'silencio');
}
await b.close(); srv.close();
