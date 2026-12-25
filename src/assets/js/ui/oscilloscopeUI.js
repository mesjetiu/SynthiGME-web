/**
 * Los mandos del Gould OS300 en su sitio del panel 2, y su tubo.
 *
 * Como en el resto del panel, los mandos son la fuente de verdad: patches, OSC,
 * MIDI y reinicios les ponen la posición, y su onChange mueve el módulo.
 */

import { oscilloscopeConfig } from '../configs/index.js';
import { channelVoltsPerCm, sweepSecondsPerCm } from '../modules/oscilloscopeModel.js';
import { lucenLosVisores } from '../utils/corriente.js';
import { boxCss, createControlsLayer, placeAtCenter } from '../utils/panelBox.js';
import { createKnob } from './knobFactory.js';
import { GouldButton, GouldSlider } from './gouldControls.js';
import { OscilloscopeDisplay } from './oscilloscopeDisplay.js';

// Nombres de la serigrafía: el aparato los lleva en inglés
const KNOB_LABELS = {
  intensity: 'Intensity',
  focus: 'Focus',
  positionCh1: 'CH1 ↕',
  positionCh2: 'CH2 ↕',
  positionX: '◄►',
  varSensCh1: 'CH1 Var Sens',
  varSensCh2: 'CH2 Var Sens',
  triggerLevel: 'Trig Level',
  varSweep: 'Var Sweep'
};
const SELECTOR_LABELS = { mode: 'Mode', voltsCh1: 'CH1 Volts/cm', voltsCh2: 'CH2 Volts/cm', timebase: 'Time/cm' };
const MODE_LABELS = { xy: 'X-Y', ch1: 'CH1', dual: 'Dual', ch2: 'CH2', add: 'Add' };
/** [nombre, fuera, dentro] */
const BUTTON_LABELS = {
  invert: ['CH2 Inv', 'Off', 'On'],
  brightLine: ['Bright Line', 'On', 'Off'],
  triggerCh1: ['Trigger CH1', '—', 'In'],
  triggerCh2: ['Trigger CH2', '—', 'In'],
  triggerAc: ['Trigger AC', '—', 'In'],
  triggerDc: ['Trigger DC', '—', 'In'],
  slope: ['Trigger ±', '+', '−'],
  magnifier: ['Mag', '×1', '×10']
};
const SLIDER_LABELS = { couplingCh1: 'CH1', couplingCh2: 'CH2' };
const COUPLING_LABELS = { ac: 'AC', gnd: 'Gnd', dc: 'DC' };

/** Lo que tarda en verse el haz tras encenderse el piloto (ms). */
const TUBO_MS = 350;

/** 0,0005 → «0.5 ms»; con los prefijos del aparato. */
export function formatScale(value, unit) {
  const [factor, prefix] = value >= 1 ? [1, ''] : value >= 1e-3 ? [1e3, 'm'] : [1e6, 'µ'];
  return `${Number((value * factor).toPrecision(3))} ${prefix}${unit}`;
}

/**
 * @param {Object} layout - panel2.blueprint.js, layout.oscilloscope
 * @param {import('../modules/oscilloscope.js').OscilloscopeModule} module
 * @param {(key: string, value: number) => void} [onControl] - tras cada cambio
 */
export function createOscilloscopeUI(layout, module, onControl = null) {
  const c = oscilloscopeConfig;
  const layer = createControlsLayer('panel2-controls gould');

  const { screen } = layout;
  const display = new OscilloscopeDisplay({
    widthCm: screen.w / screen.pxPerCm,
    heightCm: screen.h / screen.pxPerCm,
    centerX: screen.centerX / screen.pxPerCm,
    centerY: screen.centerY / screen.pxPerCm
  });
  display.canvas.style.cssText = boxCss(screen);
  layer.appendChild(display.canvas);

  const led = document.createElement('div');
  led.className = 'gould-led';
  led.style.cssText = boxCss(layout.led);
  layer.appendChild(led);

  const updateTube = () => {
    const { intensity, focus } = module.controls;
    const half = c.knobs.focus.max / 2;
    led.classList.toggle('is-on', module.power && lucenLosVisores());
    display.setBeam((intensity / c.knobs.intensity.max) ** 0.6, (focus - half) / half);
  };

  const controls = {};
  const changed = (key) => (value) => {
    module.setControl(key, value);
    if (key === 'intensity' || key === 'focus') updateTube();
    display.markChanged();
    onControl?.(key, value);
  };
  const addKnob = (key, center, size, options) => {
    const knob = createKnob({
      className: 'gould-knob',
      showValue: false,
      onChange: changed(key),
      ...options
    });
    knob.knobEl.style.width = `${size}px`;
    knob.knobEl.style.height = `${size}px`;
    placeAtCenter(knob.wrapper, center, size, `oscilloscope ${key}`);
    knob.wrapper.dataset.knob = key;
    controls[key] = knob.knobInstance;
    layer.appendChild(knob.wrapper);
  };

  // Lo que de verdad vale el cm, con VAR fuera de CAL
  const volts = (n) => () => `${formatScale(channelVoltsPerCm(module.controls, n), 'V')}/cm`;
  const seconds = () => `${formatScale(sweepSecondsPerCm(module.controls), 's')}/cm`;
  const cm = () => 'cm';
  const info = {
    positionCh1: cm, positionCh2: cm, positionX: cm, triggerLevel: cm,
    varSensCh1: volts(1), varSensCh2: volts(2), varSweep: seconds,
    voltsCh1: volts(1), voltsCh2: volts(2), timebase: seconds
  };

  for (const [key, center] of Object.entries(layout.knobs)) {
    const { min, max, initial } = c.knobs[key];
    addKnob(key, center, layout.knobSize, {
      svgSrc: 'assets/knobs/gould-small.svg',
      min, max, initial, scaleMin: min, scaleMax: max,
      tooltipLabel: KNOB_LABELS[key],
      getTooltipInfo: info[key]
    });
  }

  const positions = {
    mode: c.modes.map((m) => MODE_LABELS[m]),
    voltsCh1: c.voltsPerCm.map((v) => formatScale(v, 'V')),
    voltsCh2: c.voltsPerCm.map((v) => formatScale(v, 'V')),
    timebase: c.secondsPerCm.map((s) => formatScale(s, 's'))
  };
  for (const [key, spec] of Object.entries(layout.selectors)) {
    const labels = positions[key];
    addKnob(key, spec, spec.size, {
      svgSrc: `assets/knobs/${spec.svg}.svg`,
      className: `gould-knob gould-knob--${key === 'mode' ? 'mode' : 'range'}`,
      min: 0, max: labels.length - 1, initial: c.selectors[key].initial,
      scaleMin: 0, scaleMax: labels.length - 1, scaleDecimals: 0,
      minAngle: spec.minAngle, maxAngle: spec.maxAngle,
      steps: labels.length, stepLabels: labels, rotulos: spec.rotulos,
      tooltipLabel: SELECTOR_LABELS[key],
      getTooltipInfo: info[key]
    });
  }

  for (const [key, center] of Object.entries(layout.buttons)) {
    const [label, ...labels] = BUTTON_LABELS[key];
    const button = new GouldButton({
      key, label, labels, initial: c.buttons[key].initial, onChange: changed(key)
    });
    placeAtCenter(button.element, center, layout.buttonSize, `oscilloscope ${key}`);
    controls[key] = button;
    layer.appendChild(button.element);
  }
  for (const [key, box] of Object.entries(layout.sliders)) {
    const slider = new GouldSlider({
      key,
      label: SLIDER_LABELS[key],
      labels: c.couplings.map((m) => COUPLING_LABELS[m]),
      initial: c.sliders[key].initial,
      onChange: changed(key)
    });
    slider.element.style.cssText = boxCss(box);
    controls[key] = slider;
    layer.appendChild(slider.element);
  }

  module.onTraces = (traces, still) => display.show(traces, still);
  updateTube();
  module.showIdle();

  // La llave del Synthi: el piloto, con los demás; el tubo, que se calienta, un momento después
  let calentando = null;
  const seguirLaLlave = () => {
    updateTube();
    clearTimeout(calentando);
    if (lucenLosVisores()) calentando = setTimeout(() => display.setPower(true), TUBO_MS);
    else display.setPower(false);
  };
  document.addEventListener('synth:visoresChange', seguirLaLlave);
  display.setPower(lucenLosVisores());

  return {
    element: layer,
    controls,
    display,
    module,
    serialize: () => module.serialize(),
    deserialize: (data) => {
      for (const [key, control] of Object.entries(controls)) {
        if (typeof data?.[key] === 'number') control.setValue(data[key]);
      }
    }
  };
}
