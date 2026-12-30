// El contexto de mentira (motor/contexto.js), sin navegador: lo que ordena, lo que contesta, lo que tira y lo que rechaza.
// Con la web de verdad y el motor detrás: node motor/contexto.probar.mjs dos-voces <carpeta>
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONTEXTO } from '../../motor/contexto.js';
import { leer } from '../../motor/apunta/formato.js';

const nuevo = () => {
  const m = { b: 0, tandas: [] };
  m.c = CONTEXTO({ hora: () => m.b * 128 / 48000, mandar: (l) => m.tandas.push(l), modulos: (f) => import(new URL(`../../src/assets/js/worklets/${f}`, import.meta.url)) });
  m.ctx = new m.c.clases.AudioContext(); m.dicho = () => { m.c.vaciar(); return m.tandas.splice(0).flat(); };
  return m;
};

describe('el contexto de mentira', () => {
  it('crear, unir, poner, citar y soltar salen como órdenes que el formato entiende', () => {
    const m = nuevo(), { ctx } = m, g = ctx.createGain(), k = ctx.createConstantSource(), d = ctx.createDelay(0.05), s = ctx.createWaveShaper(), otra = new m.c.clases.GainNode(ctx, { gain: 0.5 });
    assert.equal(k.connect(g), g); k.connect(g); g.connect(ctx.destination); k.connect(otra.gain); k.start(); s.curve = new Float32Array([-1, 1]);
    g.gain.setTargetAtTime(0.25, 0, 0.01); m.b = 8; g.gain.cancelScheduledValues(ctx.currentTime); k.disconnect(g);
    const l = m.dicho();
    assert.deepEqual(l, ['@ 0', 'n 1 GainNode', 'n 2 ConstantSourceNode', 'n 3 DelayNode maxDelayTime=0.05', 'n 4 WaveShaperNode', 'n 5 GainNode', 'p 5.gain 0.5', '+ 2 0 1 0', '+ 1 0 0 0', '+ 2 0 5.gain', 's 2 start 0',
      'd 1 f32 AACAvwAAgD8=', 'v 4 curve #1', 'e 1.gain setTargetAtTime 0.25 0 0.01', `e 1.gain cancelScheduledValues ${8 * 128 / 48000}`, '- 2 0 1 0']);
    assert.equal(leer(['motor 1 48000 8', ...l].join('\n')).tandas[0].ordenes.length, 14);
    assert.ok(d);
  });
  it('un módulo nace con sus parámetros, manda y recibe', async () => {
    const m = nuevo(), { ctx } = m, { AudioWorkletNode } = m.c.clases;
    assert.throws(() => new AudioWorkletNode(ctx, 'no-existe'), /no se ha cargado/);
    await ctx.audioWorklet.addModule('outputChannel.worklet.js');
    const n = new AudioWorkletNode(ctx, 'output-channel', { numberOfInputs: 2, numberOfOutputs: 4, outputChannelCount: [1, 1, 1, 1], processorOptions: { a: { b: [1, 2] } }, parameterData: { fader: 3 } }), oido = [];
    n.port.onmessage = (e) => oido.push(e.data); n.port.postMessage({ type: 'avisaQuieto', turno: 4 }); m.c.aviso(1, { type: 'quieto', turno: 4 });
    assert.deepEqual(m.dicho(), ['@ 0', 'n 1 worklet output-channel 2 4 1,1,1,1 a.b.0=1 a.b.1=2', 'p 1.fader 3', 'm 1 type="avisaQuieto" turno=4']);
    assert.deepEqual(oido, [{ type: 'quieto', turno: 4 }]); assert.equal(n.parameters.get('fader').value, 0, 'fuera de lo que admite, su tope');
  });
  it('leer un parámetro da lo último calculado', () => {
    const m = nuevo(), p = m.ctx.createGain().gain, cerca = (x) => assert.ok(Math.abs(p.value - x) < 1e-6, `${p.value}, y no ${x}`);
    assert.equal(p.value, 1); p.value = 0.1; assert.equal(p.value, Math.fround(0.1));
    p.setValueAtTime(0.5, 0.01); cerca(0.1); m.b = 8; cerca(0.5);
    const t = m.ctx.currentTime; p.setTargetAtTime(1, t, 0.02); cerca(0.5); m.b = 16; cerca(1 - 0.5 * Math.exp(-(m.ctx.currentTime - 1 / 48000 - t) / 0.02));
    p.setValueAtTime(7, 99); p.cancelScheduledValues(m.ctx.currentTime); m.b = 48000; cerca(1);
    assert.throws(() => { p.value = NaN; }, TypeError); assert.throws(() => p.setValueAtTime(1, -1), RangeError);
  });
  it('los estados, con su orden y su aviso', async () => {
    const m = nuevo(), { ctx } = m, van = []; ctx.addEventListener('statechange', () => van.push(ctx.state));
    assert.equal(ctx.state, 'suspended'); await ctx.resume(); await ctx.resume(); await ctx.suspend(); await ctx.close();
    assert.deepEqual(van, ['running', 'suspended', 'closed']); assert.deepEqual(m.dicho().filter(l => l[0] === 'k'), ['k resume', 'k suspend', 'k close']);
    await assert.rejects(ctx.resume(), /cerrado/);
  });
  it('parado calla, y al seguir vuelve lo que haya entonces', async () => {
    const m = nuevo(), { ctx } = m, sale = ctx.destination, [a, b, c] = [1, 2, 3].map(() => ctx.createGain()); a.connect(sale); b.connect(sale); b.connect(a); await ctx.resume(); m.dicho();
    await ctx.suspend(); assert.deepEqual(m.dicho().slice(1), ['k suspend', '- 1 0 0 0', '- 2 0 0 0']);
    a.disconnect(sale); c.connect(sale); b.disconnect(a); assert.deepEqual(m.dicho().slice(1), ['- 2 0 1 0']);
    await ctx.resume(); assert.deepEqual(m.dicho().slice(1), ['k resume', '+ 2 0 0 0', '+ 3 0 0 0']);
  });
  it('lo que no está, error que dice qué es', () => {
    const { ctx, c } = nuevo(), g = ctx.createGain();
    assert.throws(() => ctx.createOscillator(), /createOscillator/); assert.throws(() => ctx.createMediaStreamSource({}), /createMediaStreamSource/);
    assert.throws(() => g.gain.linearRampToValueAtTime(1, 1), /linearRampToValueAtTime/); assert.throws(() => ctx.createBiquadFilter().detune, /detune/);
    assert.throws(() => new c.clases.OscillatorNode(ctx), /OscillatorNode/); assert.throws(() => new c.clases.GainNode(ctx, { pan: 1 }), /pan/); assert.throws(() => new c.clases.AudioContext(), /segundo contexto/);
    assert.throws(() => g.connect(ctx.destination, 3), { name: 'IndexSizeError' }); assert.throws(() => g.disconnect(ctx.destination), { name: 'InvalidAccessError' });
    assert.equal(ctx.setSinkId, undefined);
  });

  describe('las piezas que la página olvida', () => {
    let basura; before(() => { v8.setFlagsFromString('--expose_gc'); basura = vm.runInNewContext('gc'); });
    const barrer = async () => { for (let i = 0; i < 6; i++) { basura(); await new Promise(r => setTimeout(r, 2)); } };
    /** Lo que hace la página: monta una cadena, la une a lo que queda, y la suelta */
    const patch = ({ ctx }, queda, suelta = true) => {
      const k = ctx.createConstantSource(), a = ctx.createGain(), d = ctx.createDelay(0.05); k.connect(a).connect(d).connect(queda); k.start();
      if (suelta) { k.stop(); d.disconnect(); }
    };
    it('200 veces abrir y cerrar no dejan más piezas, ni aquí ni en el motor', async (t) => {
      const m = nuevo(), queda = m.ctx.createGain(); queda.connect(m.ctx.destination); const l = m.dicho();
      for (let i = 0; i < 200; i++) { patch(m, queda); if (i % 20 === 19) await barrer(); l.push(...m.dicho()); }
      await barrer(); l.push(...m.dicho());
      assert.equal(m.c.piezas(), 1); assert.equal(l.filter(x => x[0] === 'x').length, 600); leer(['motor 1 48000 8', ...l].join('\n'));
      if (spawnSync('g++', ['--version']).status !== 0) { t.diagnostic('no hay g++: el motor, sin probar'); return; }
      const carpeta = mkdtempSync(join(tmpdir(), 'synthi-contexto-'));
      try {
        const c = spawnSync('bash', [new URL('../../motor/compilar.sh', import.meta.url).pathname, 'vivo', carpeta], { encoding: 'utf8' }); assert.equal(c.status, 0, c.stderr);
        const r = spawnSync(join(carpeta, 'vivo'), ['48000', '16', join(carpeta, 'sale.f32')], { input: `${l.join('\n')}\n! 16\n`, encoding: 'utf8' });
        assert.equal(r.stderr, 'piezas 2\n'); assert.equal(r.status, 0); assert.equal(readFileSync(join(carpeta, 'sale.f32')).length, 16 * 128 * 8);   // la que queda y la salida
      } finally { rmSync(carpeta, { recursive: true, force: true }); }
    });
    it('lo que aún suena, no se tira', async () => {
      const m = nuevo(), queda = m.ctx.createGain(); queda.connect(m.ctx.destination); patch(m, queda, false); await barrer();
      assert.equal(m.c.piezas(), 4); assert.ok(!m.dicho().some(x => x[0] === 'x')); queda.gain.value = 1;
    });
  });
});
