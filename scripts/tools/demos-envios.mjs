#!/usr/bin/env node
/**
 * Demos sonoras de los envíos y retornos para equipo externo.
 *
 * Usa los módulos de verdad (modules/treatment.js) dentro de un
 * OfflineAudioContext en Chromium: la música entra por el SEND NODE, sale por
 * la «Cannon» del envío, pasa por un aparato externo de ejemplo (una placa de
 * reverb y un eco de cinta hechos aquí, que NO son parte de la web) y vuelve
 * por el retorno. Los mandos se mueven con setLevel, como en el panel.
 *
 * Uso (desde la raíz del repo):
 *   npx http-server -p 8767 -c-1 &      # sirve la raíz
 *   node scripts/tools/demos-envios.mjs <carpeta de salida> [http://localhost:8767]
 *
 * Escribe un .wav por demo y un index.html (los .m4a se sacan con ffmpeg).
 * Todas llevan la misma ganancia: se pueden comparar volúmenes entre ellas.
 */

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const outDir = process.argv[2];
const base = process.argv[3] || 'http://localhost:8767';
if (!outDir) {
  console.error('Uso: node scripts/tools/demos-envios.mjs <carpeta de salida> [url]');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

const SR = 48000;
const browser = await chromium.launch();
const page = await browser.newPage();
// Una página vacía del mismo origen: basta para importar los módulos
await page.goto(`${base}/package.json`);

const demos = await page.evaluate(async ({ SR }) => {
  const { TreatmentSendModule, TreatmentReturnModule } =
    await import('/src/assets/js/modules/treatment.js');

  /**
   * Renderiza una demo. build(ctx, send, ret, out) monta el patch y devuelve
   * los gestos de mando: [[segundo, función], …].
   */
  async function render(dur, { sendLevel, returnLevel }, build) {
    const ctx = new OfflineAudioContext(1, Math.round(dur * SR), SR);
    const engine = { audioCtx: ctx };
    const send = new TreatmentSendModule(engine, 'treatment-send-1', 0, { initialLevel: sendLevel });
    const ret = new TreatmentReturnModule(engine, 'treatment-return-1', 0, { initialLevel: returnLevel });
    send.start();
    ret.start();
    const gestures = build(ctx, send, ret) || [];
    for (const [t, fn] of gestures) {
      ctx.suspend(t).then(() => { fn(); ctx.resume(); });
    }
    return Array.from((await ctx.startRendering()).getChannelData(0));
  }

  /** Una melodía seca: sierras filtradas con notas cortas y silencios. */
  function melody(ctx) {
    const out = new GainNode(ctx, { gain: 0.35 });
    const notes = [[0, 147], [0.5, 220], [1, 175], [1.5, 262], [2.5, 196], [3, 294], [3.5, 233], [4, 110]];
    for (const [t, f] of notes) {
      const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: f });
      const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: f * 6, Q: 2 });
      const vca = new GainNode(ctx, { gain: 0 });
      vca.gain.setValueAtTime(0, t);
      vca.gain.linearRampToValueAtTime(1, t + 0.005);
      vca.gain.setTargetAtTime(0, t + 0.12, 0.06);
      osc.connect(lp).connect(vca).connect(out);
      osc.start(t);
      osc.stop(t + 0.8);
    }
    return out;
  }

  /** Aparato externo de ejemplo 1: una placa (ruido con caída de ~2,5 s). */
  function plate(ctx) {
    const n = Math.round(3 * SR);
    const ir = new AudioBuffer({ length: n, sampleRate: SR, numberOfChannels: 1 });
    const d = ir.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < n; i++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      d[i] = (seed / 1073741824 - 1) * Math.exp(-i / SR * 2.8);
    }
    return new ConvolverNode(ctx, { buffer: ir });
  }

  /** Aparato externo de ejemplo 2: un eco de cinta (0,375 s, oscuro). */
  function tape(ctx) {
    const input = new GainNode(ctx);
    const delay = new DelayNode(ctx, { delayTime: 0.375, maxDelayTime: 1 });
    const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2200 });
    input.connect(delay).connect(lp);
    lp.connect(new GainNode(ctx, { gain: 0.6 })).connect(delay);
    return { input, output: lp };
  }

  const out = [];

  out.push({
    file: '1-seca',
    title: 'Referencia: la melodía sola, sin envío',
    data: await render(8, { sendLevel: 0, returnLevel: 0 }, (ctx) => {
      melody(ctx).connect(ctx.destination);
    })
  });

  out.push({
    file: '2-envio-a-una-placa',
    title: 'La melodía va además a una placa externa por el envío 1 y vuelve por el retorno 1, los dos mandos a 10. Es el uso que contaba el folleto de 1971',
    data: await render(8, { sendLevel: 10, returnLevel: 10 }, (ctx, send, ret) => {
      const m = melody(ctx);
      m.connect(ctx.destination);
      m.connect(send.getInputNode());
      const p = plate(ctx);
      send.getOutputNode().connect(p).connect(ret.getInputNode());
      ret.getOutputNode().connect(ctx.destination);
    })
  });

  out.push({
    file: '3-return-level',
    title: 'Lo mismo moviendo Return Level: 10, a los 2 s a 7, a los 4 s a 4. La curva logarítmica del plano: a la mitad del recorrido ya son −21 dB',
    data: await render(8, { sendLevel: 10, returnLevel: 10 }, (ctx, send, ret) => {
      const m = melody(ctx);
      m.connect(ctx.destination);
      m.connect(send.getInputNode());
      const p = plate(ctx);
      send.getOutputNode().connect(p).connect(ret.getInputNode());
      ret.getOutputNode().connect(ctx.destination);
      return [[2, () => ret.setLevel(7)], [4, () => ret.setLevel(4)]];
    })
  });

  out.push({
    file: '4-dub',
    title: 'Send Level tocado como en una mesa: cerrado, y se abre a 10 solo en dos notas (la cuarta y la octava). Solo esas se van al eco de cinta',
    data: await render(8, { sendLevel: 0, returnLevel: 10 }, (ctx, send, ret) => {
      const m = melody(ctx);
      m.connect(ctx.destination);
      m.connect(send.getInputNode());
      const t = tape(ctx);
      send.getOutputNode().connect(t.input);
      t.output.connect(ret.getInputNode());
      ret.getOutputNode().connect(ctx.destination);
      return [
        [1.45, () => send.setLevel(10)], [2.1, () => send.setLevel(0)],
        [3.95, () => send.setLevel(10)], [4.6, () => send.setLevel(0)]
      ];
    })
  });

  out.push({
    file: '5-voltaje-de-control',
    title: 'Por el envío pasa también voltaje de control, como dice el manual («control signals may also be sent»): una rampa lenta y escalones salen, vuelven por el retorno y mueven la altura de un oscilador',
    data: await render(8, { sendLevel: 10, returnLevel: 10 }, (ctx, send, ret) => {
      const cv = new ConstantSourceNode(ctx, { offset: 0 });
      cv.offset.setValueAtTime(0, 0);
      cv.offset.linearRampToValueAtTime(0.5, 4);
      [0, 0.25, 0.125, 0.375, 0].forEach((v, i) => cv.offset.setValueAtTime(v, 4 + i * 0.75));
      cv.start();
      cv.connect(send.getInputNode());
      send.getOutputNode().connect(ret.getInputNode());
      // 1,0 digital = 4 V = 4 octavas; detune va en cents
      const osc = new OscillatorNode(ctx, { type: 'triangle', frequency: 147 });
      ret.getOutputNode().connect(new GainNode(ctx, { gain: 4800 })).connect(osc.detune);
      osc.connect(new GainNode(ctx, { gain: 0.3 })).connect(ctx.destination);
      osc.start();
    })
  });

  return out;
}, { SR });

await browser.close();

// Una sola ganancia para todas, al pico de la más fuerte (−1 dBFS)
let peak = 0;
for (const d of demos) for (const v of d.data) peak = Math.max(peak, Math.abs(v));
if (!(peak > 0)) {
  console.error('Las demos han salido en silencio');
  process.exit(1);
}
const gain = 0.89 / peak;

for (const { file, title, data } of demos) {
  const fade = Math.round(0.015 * SR);
  const buf = Buffer.alloc(44 + data.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + data.length * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(data.length * 2, 40);
  let sum = 0;
  data.forEach((v, i) => {
    const edge = Math.min(1, i / fade, (data.length - 1 - i) / fade);
    sum += v * v;
    buf.writeInt16LE(Math.round(v * gain * edge * 32767), 44 + i * 2);
  });
  fs.writeFileSync(path.join(outDir, `${file}.wav`), buf);
  console.log(`${file}: ${(10 * Math.log10(sum / data.length) + 20 * Math.log10(gain)).toFixed(1)} dBFS eficaces — ${title}`);
}

fs.writeFileSync(path.join(outDir, 'index.html'), `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Envíos y retornos externos</title><body style="font-family:sans-serif;max-width:640px;margin:auto;padding:12px">
<h2>Envíos y retornos externos — muestras</h2><p>Los envíos y los retornos son los módulos de la web; la placa y el eco de cinta son aparatos externos de ejemplo, hechos solo para estas demos. Todas van con la misma ganancia: se pueden comparar volúmenes.</p>
${demos.map(d => `<p><b>${d.title}</b><br><audio controls preload="none" src="${d.file}.m4a" style="width:100%"></audio></p>`).join('\n')}
</body></html>
`);
