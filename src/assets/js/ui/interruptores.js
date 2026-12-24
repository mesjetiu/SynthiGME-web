/**
 * Los interruptores del panel, para quien los mueve sin tocarlos: el menú
 * contextual (reiniciar) y MIDI. Cada uno se marca en la página con
 * data-switch-name, que es su `clave` aquí.
 *
 * `poner(true)` lo enciende: HI, medir control, grabar… Mueve la palanca, lo que
 * manda y lo que se cuenta por OSC, igual que un dedo.
 *
 * @module ui/interruptores
 */

import { keyboardConfig, outputChannelConfig } from '../configs/index.js';
import { sequencerOSCSync } from '../osc/oscSequencerSync.js';
import { outputChannelOSCSync } from '../osc/oscOutputChannelSync.js';
import { flashGlow } from './glowManager.js';

/**
 * @param {object} app
 * @param {{ type: string, ui: object }} modulo - lo que da findModuleById
 * @param {string} moduleId
 * @param {string} clave
 * @returns {{ element: HTMLElement, inicial: boolean, poner: (si: boolean) => void }|null}
 */
export function interruptorDe(app, { type, ui }, moduleId, clave) {
  switch (type) {
    case 'oscillator':
      return clave === 'range'
        ? { element: ui.rangeEl, inicial: true, poner: (si) => ui.ponerRango(si ? 'hi' : 'lo') }
        : null;

    case 'voltmeter':
      return {
        element: ui.toggleEl,
        inicial: false,
        poner: (si) => {
          const mode = si ? 'control' : 'signal';
          if (ui.serialize().mode === mode) return;
          ui.deserialize({ mode });
          ui.onChange?.(mode);
        }
      };

    case 'keyboard': {
      const lado = moduleId.includes('upper') ? 'upper' : 'lower';
      const selector = app._keyboardKnobs?.[lado]?.retrigger;
      if (!selector || clave !== 'retrigger') return null;
      return {
        element: selector.element,
        inicial: keyboardConfig.switches.retrigger.initial === 1,
        poner: (si) => {
          if ((selector.getState() === 'a') === si) return;
          selector.setState(si ? 'a' : 'b');
          selector.onChange?.(selector.getState());
        }
      };
    }

    case 'sequencer': {
      const boton = app._sequencerSwitchUIs?.[clave];
      if (!boton) return null;
      return {
        element: boton.el,
        inicial: clave === 'runClock',
        poner: (si) => {
          if (boton.getState() === si) return;
          boton.setState(si);
          flashGlow(boton.el);
          ui.setSwitch(clave, si);
          if (!sequencerOSCSync.shouldIgnoreOSC()) sequencerOSCSync.sendSwitchChange(clave, si);
        }
      };
    }

    case 'outputChannel':
      // powerSwitch es el botón del DOM: quien enciende y apaga es el canal
      if (!ui.powerSwitch) return null;
      return {
        element: ui.powerSwitch,
        inicial: outputChannelConfig.switches.power.initial,
        poner: (si) => {
          if (ui.values.power === si) return;
          ui.ponerEncendido(si);
          flashGlow(ui.powerSwitch);
          if (!outputChannelOSCSync.shouldIgnoreOSC()) outputChannelOSCSync.sendPowerChange(ui.channelIndex, si);
        }
      };

    default:
      return null;
  }
}
