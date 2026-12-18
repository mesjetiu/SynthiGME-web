/**
 * Panel1EchoUI — UI del Echo A.D.L. en el Panel 1
 *
 * Cuatro mandos (Delay, Mix, Feedback, Level) en un ModuleFrame. Misma
 * construcción que Panel1ReverbUI, con sus cuatro claves.
 *
 * @version 1.0.0
 */

import { Panel1ReverbUI } from './panel1Reverb.js';

export class Panel1EchoUI extends Panel1ReverbUI {
  constructor(options = {}) {
    super({
      cssClass: 'panel1-echo-live',
      knobColors: ['blue', 'blue', 'blue', 'white'],
      knobTypes: ['normal', 'normal', 'normal', 'normal'],
      ...options
    });
    this.knobKeys = ['delay', 'mix', 'feedback', 'level'];
  }

  createElement() {
    const element = super.createElement();
    // El marco hereda la clase de la reverb; el eco lleva la suya
    element.classList.remove('panel1-reverb');
    element.classList.add('panel1-echo');
    return element;
  }

  serialize() {
    const state = {};
    for (const key of this.knobKeys) {
      state[key] = this.knobs[key]?.getValue() ?? 0;
    }
    return state;
  }
}

export default Panel1EchoUI;
