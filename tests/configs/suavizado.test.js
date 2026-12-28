/**
 * Lo que tardan los mandos en llegar al moverlos a mano está en un solo sitio (configs/suavizado.js): con un número por
 * módulo, el filtro y el pan de las salidas tardaban 920 ms y nadie lo veía.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { SUAVIZADO_MANDO_S, suavizadoSegunLlegan } from '../../src/assets/js/configs/suavizado.js';

const JS = new URL('../../src/assets/js/', import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, JS), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const ficheros = (carpeta) => readdirSync(new URL(carpeta, JS)).filter(f => f.endsWith('.js')).map(f => carpeta + f);

/** Los que no son un mando de estos: la palanca del joystick (medida aparte), los teclados, el secuenciador, las envolventes y el ancho de pulso. */
const APARTE = {
  'configs/modules/joystick.config.js': ['position'],
  'configs/modules/keyboard.config.js': ['level'],
  'configs/modules/sequencer.config.js': ['outputLevel'],
  'configs/modules/envelopeShaper.config.js': ['level', 'envelope'],
  'configs/modules/oscillator.config.js': ['smoothingTime'],
  'modules/joystick.js': ['position'],
  'modules/keyboard.js': ['level'],
  'panelAssembler.js': ['level']
};

/** Los tiempos de suavizado de un fichero: [nombre, lo escrito]. */
function tiempos(codigo) {
  const salen = [...codigo.matchAll(/ramps:\s*\{([^{}]*)\}/g)].flatMap(([, dentro]) => [...dentro.matchAll(/(\w+):\s*([^,\n}]+)/g)].map(([, k, v]) => [k, v.trim()]));
  for (const [, k, v] of codigo.matchAll(/(\w*[sS]moothingTime):\s*([^,\n}]+)/g)) salen.push([k, v.trim()]);
  for (const [, k, v] of codigo.matchAll(/[rR]amps\w*\??\.(\w+)\s*(?:\?\?|\|\|)\s*([\w.]+)/g)) salen.push([k, v]);
  return salen;
}

describe('El suavizado de los mandos', () => {
  it('son 15 ms: el 99 % a los 69', () => {
    assert.equal(SUAVIZADO_MANDO_S, 0.015);
  });

  it('está en un solo sitio: ninguna configuración ni módulo lleva otro número', () => {
    const otros = []; let comunes = 0;
    for (const f of [...ficheros('configs/modules/'), ...ficheros('modules/'), 'panelAssembler.js']) {
      for (const [nombre, valor] of tiempos(leer(f))) {
        if (valor.includes('SUAVIZADO_MANDO_S')) comunes++;
        else if (/\d/.test(valor) && !APARTE[f]?.includes(nombre)) otros.push(`${f}: ${nombre} ${valor}`);
      }
    }
    assert.deepEqual(otros, []);
    assert.ok(comunes >= 20, `solo se han encontrado ${comunes}`);
  });

  it('los canales de salida tampoco lo llevan escrito al moverlos, ni por OSC', () => {
    for (const f of ['modules/outputChannel.js', 'osc/oscOutputChannelSync.js', 'core/engine.js']) {
      const llamadas = [...leer(f).matchAll(/setOutput(?:Level|Filter|Pan)\([^\n]*/g)].map(([x]) => x);
      assert.ok(llamadas.length >= 3, f);
      for (const x of llamadas) assert.doesNotMatch(x, /ramp\s*[:=]\s*(?:\d|AUDIO_CONSTANTS)/, f);
    }
  });
});

describe('El corte de un filtro, que da nota si oscila', () => {
  const llegando = (huecos) => { let t = 0; const cual = suavizadoSegunLlegan(() => t); return huecos.map(h => { t += h; return cual(); }); };

  it('un valor suelto y el ratón, lo de todos', () => {
    assert.deepEqual(llegando([5000, 17, 17, 16, 2000, 0]), Array(6).fill(SUAVIZADO_MANDO_S));
  });

  it('si llegan despacio, se alarga para no pararse en cada uno', () => {
    assert.deepEqual(llegando([5000, 79, 100, 500]), [SUAVIZADO_MANDO_S, 0.0395, 0.05, SUAVIZADO_MANDO_S]);
  });
});
