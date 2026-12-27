// Hace sonar un momento, callado y de uno en uno, cada módulo de los de `ritmo`, y lo acaba. Va en ANTES de abriendo.mjs: ANTES="$(cat design/coste/calienta.js)"
const K = await import('/assets/js/configs/index.js'), { opcionesDelWorklet } = await import('/assets/js/utils/filtroD100.js');
const mono = { channelCount: 1, channelCountMode: 'explicit' }, callada = new GainNode(c, { gain: 0 }); callada.connect(c.destination);
const nuevo = (q, o) => new AudioWorkletNode(c, q, o), osc = () => nuevo('synth-oscillator', { ...mono, numberOfOutputs: 2, outputChannelCount: [1, 1], processorOptions: { mode: 'multi', frequency: 110 } });
const filtro = (b) => nuevo('synthi-filter', { outputChannelCount: [1], parameterData: { response: 6, level: 0.5 }, processorOptions: opcionesDelWorklet(b) });
const E = K.envelopeShaperConfig;
for (const hace of [osc, () => nuevo('noise-generator', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { circuito: K.noiseConfig.circuito } }), () => filtro(K.filterConfig.lowPass), () => filtro(K.filterConfig.highPass),
  () => nuevo('envelope-shaper', { ...mono, numberOfInputs: 8, numberOfOutputs: 2, outputChannelCount: [1, 1], processorOptions: { circuito: E.circuito, logBase: E.signalLevelCurve.logBase, ramps: E.ramps } }),
  () => nuevo('output-channel', { ...mono, numberOfInputs: 2, numberOfOutputs: 4, outputChannelCount: [1, 1, 1, 1], parameterData: { fader: 5, abierto: 1 }, processorOptions: K.outputChannelConfig.circuito })]) {
  const n = hace(), s = new OscillatorNode(c, { type: 'square', frequency: 9 }); s.start();
  for (let i = 0; i < Math.min(3, n.numberOfInputs); i++) s.connect(n, 0, i);
  for (let i = 0; i < n.numberOfOutputs; i++) n.connect(callada, i);
  await new Promise(r => setTimeout(r, 800));
  n.port.postMessage({ type: 'stop' }); s.stop(); await new Promise(r => setTimeout(r, 100)); s.disconnect(); n.disconnect();
}
callada.disconnect();
