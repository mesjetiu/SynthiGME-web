/**
 * Un Synthi de mentira, sin audio ni DOM: los mandos que se guardan en un patch, y cómo se mueven.
 */
globalThis.window ??= { addEventListener() {}, removeEventListener() {} };

const { PARAMETROS } = await import('../../src/assets/js/sala/mandos.js');
const { keyboardConfig, sequencerConfig, pitchToVoltageConverterConfig } = await import('../../src/assets/js/configs/index.js');

/** Un mando de mentira, con lo que usan los de verdad. */
function knob(value, min = 0, max = 10, onChange = () => {}) {
  return {
    min, max, value, dragging: false, rootEl: {}, avisos: 0,
    getValue() { return this.value; },
    setValue(v, { avisar = true } = {}) {
      this.value = Math.max(min, Math.min(max, v));
      if (avisar) this.avisos++;
      onChange(this.value);
    }
  };
}
const uiCon = (rangos) => {
  const knobs = Object.fromEntries(Object.entries(rangos).map(([k, r]) => [k, knob(...r)]));
  return { knobs, serialize: () => Object.fromEntries(Object.entries(knobs).map(([k, x]) => [k, x.value])) };
};
const ui = (...claves) => {
  const knobs = Object.fromEntries(claves.map((k, i) => [k, knob(i + 1)]));
  return { knobs, serialize: () => Object.fromEntries(Object.entries(knobs).map(([k, x]) => [k, x.value])) };
};
const serie = (n, id, fn) => Object.fromEntries([...Array(n).keys()].map(i => [id(i + 1), fn(i + 1)]));
/** Mandos de 0 a 1 sobre un módulo que trabaja en la escala del dial. */
const conEscala = (cfgs, valores) => Object.fromEntries(Object.entries(cfgs).map(([k, { min = 0, max = 10 }]) => [k,
  knob((valores[k] - min) / (max - min), 0, 1, (v) => { valores[k] = min + v * (max - min); })]));

/** Un Synthi entero, solo con lo que guarda y cómo se mueve. */
export function synthi() {
  const teclado = () => {
    const values = { pitchSpread: 9, velocityLevel: 0, gateLevel: -2, retrigger: 1 };
    return { values, serialize: () => ({ ...values }), setRetrigger(v) { values.retrigger = v; },
      retenida: '60/90', ponerRetenida(v) { this.retenida = v; } };
  };
  const joystick = () => {
    const v = { x: 0.5, y: -0.25, X: 4, Y: 6 };
    return {
      v, getX: () => v.x, getY: () => v.y, getRangeX: () => v.X, getRangeY: () => v.Y,
      setPosition(x, y) { v.x = x; v.y = y; }
    };
  };
  const canal = () => {
    const values = { level: 3, filter: 0, pan: 0, power: true };
    return {
      values, faderCogido: false, _sliderWrapEl: {}, powerSwitch: {},
      filterKnobUI: knob(0, -5, 5, v => { values.filter = v; }), panKnobUI: knob(0, -1, 1, v => { values.pan = v; }),
      ponerNivel(v) { values.level = v; }, ponerEncendido(v) { values.power = v; }
    };
  };
  const keyboards = { upper: teclado(), lower: teclado() };
  const joysticks = { left: joystick(), right: joystick() };
  const pvc = { range: 7 };
  const { pitchSpread, velocityLevel, gateLevel } = keyboardConfig.knobs;
  const sec = {
    values: Object.fromEntries(Object.entries(sequencerConfig.knobs).map(([k, c]) => [k, c.initial])),
    switches: Object.fromEntries(Object.entries(sequencerConfig.switches).map(([k, c]) => [k, c.initial])),
    setSwitch(k, v) { this.switches[k] = v; },
    marcha: { paso: 0, transporte: 0, desborde: false }, ponerMarcha(m = { paso: 0, transporte: 0, desborde: false }) { this.marcha = m; },
    pressButton(b) {
      const transporte = { stop: 0, runForward: 1, runReverse: 2 }[b];
      const paso = { resetSequence: 0, stepForward: this.marcha.paso + 1, stepReverse: Math.max(0, this.marcha.paso - 1) }[b];
      this.marcha = { ...this.marcha, ...(transporte !== undefined && { transporte }), ...(paso !== undefined && { paso }) };
    },
    getMemoria() { return Object.values(this.bloques).some(Boolean) ? JSON.stringify(this.bloques) : ''; },
    setMemoria(t) { this.bloques = t ? JSON.parse(t) : {}; },
    bloques: {}, getBloque(i) { return this.bloques[i] ?? ''; }, setBloque(i, v) { this.bloques[i] = v; }
  };
  const canales = [...Array(8)].map(canal);
  const niveles = () => { const knobs = [...Array(8)].map((_, i) => knob(i)); return { knobs, serialize: () => ({ levels: knobs.map(k => k.value) }) }; };
  const gould = { value: 1, setValue(v) { this.value = v; }, getValue() { return this.value; }, rootEl: {} };
  const tubo = { focus: knob(5), storage: gould, mode: knob(0, 0, 4), timebase: knob(6, 0, 17), voltsCh2: knob(2, 0, 11), positionCh1: knob(-2, -10, 10), positionCh2: knob(2, -10, 10) };
  const palancaRetrigger = { element: {}, setState(s) { this.s = s; } };
  return {
    palancaRetrigger,
    _oscillatorUIs: serie(12, n => `panel3-osc-${n}`, () => {
      const o = { knobs: PARAMETROS.map(p => (p === 'frequency' ? knob(5) : knob(0.5, 0, 1))), rangeState: 'hi', rangeEl: {}, ponerRango(r) { this.rangeState = r; } };
      o.serialize = () => ({ knobs: o.knobs.map(k => k.value), rangeState: o.rangeState });
      return o;
    }),
    _noiseUIs: serie(2, n => `panel3-noise-${n}`, () => ui('colour', 'level')),
    _randomVoltageUIs: { 'panel3-random-cv': uiCon({ mean: [1, -5, 5], variance: [2, -5, 5], voltage1: [3], voltage2: [4], key: [5, -5, 5] }) },
    _envelopeShaperUIs: serie(3, n => `envelopeShaper${n}`, () => uiCon({ mode: [1, 0, 4], delay: [2], attack: [3], decay: [4], sustain: [5], release: [6], envelopeLevel: [3, -5, 5], signalLevel: [8] })),
    _panel1FilterUIs: { ...serie(4, n => `flp${n}-module`, () => ui('frequency', 'response', 'level')), ...serie(4, n => `fhp${n}-module`, () => ui('frequency', 'response', 'level')) },
    _panel1RingModUIs: serie(3, n => `ringModulator${n}`, () => ui('level')),
    _panel1ReverbUI: ui('mix', 'level'),
    _panel1EchoUI: ui('delay', 'mix', 'feedback', 'level'),
    _oscilloscopeUI: { controls: tubo, serialize: () => Object.fromEntries(Object.entries(tubo).map(([k, x]) => [k, x.value])) },
    _frequencyMeterUI: ui('function', 'range'),
    _octaveFilterBankUI: niveles(),
    _inputAmplifierUIs: { 'input-amplifiers': niveles() },
    _treatmentSendUIs: serie(4, n => `extTreatmentSend${n}-module`, () => ui('level')),
    _treatmentReturnUIs: serie(4, n => `extTreatmentReturn${n}-module`, () => ui('level')),
    _panel4Data: { voltmeters: serie(8, n => `voltmeter${n}`, () => ({ m: 'signal', serialize() { return { mode: this.m }; }, deserialize({ mode }) { this.m = mode; } })) },
    _slewLimiterUIs: serie(3, n => `slewLimiter${n}-module`, () => ui('rate')),
    _envelopeFollowerUIs: serie(2, n => `envelopeFollower${n}-module`, () => ui('level')),
    _invertorBufferUI: uiCon({ gain: [1, -5, 5], offset: [2, -5, 5] }),
    _pvcModule: { values: pvc, serialize: () => ({ ...pvc }) },
    _pvcKnobs: conEscala({ range: pitchToVoltageConverterConfig.knobs.range }, pvc),
    _keyboardModules: keyboards,
    _keyboardKnobs: Object.fromEntries(Object.entries(keyboards).map(([l, m]) => [l, { ...conEscala({ pitchSpread, velocityLevel, gateLevel }, m.values), retrigger: palancaRetrigger }])),
    _sequencerModule: sec,
    _sequencerKnobs: conEscala(sequencerConfig.knobs, sec.values),
    _sequencerSwitchUIs: Object.fromEntries(Object.keys(sec.switches).map(k => [k, { el: {}, setState(v) { this.s = v; } }])),
    _joystickModules: joysticks,
    _joystickUIs: { 'joystick-left': { padEl: { _joystickCogido: () => true } }, 'joystick-right': { padEl: {} } },
    _joystickKnobs: Object.fromEntries(Object.entries(joysticks).map(([l, m]) => [l, {
      rangeX: { knobInstance: knob(m.v.X / 10, 0, 1, v => { m.v.X = v * 10; }) }, rangeY: { knobInstance: knob(m.v.Y / 10, 0, 1, v => { m.v.Y = v * 10; }) }
    }])),
    _outputFadersModule: { channels: canales, serialize: () => ({ channels: canales.map(c => ({ ...c.values })) }) }
  };
}
