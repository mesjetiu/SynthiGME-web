/** Un Synthi de mentira con sus dos matrices, y lo que la guía de un tutorial le pide a la app. */
import '../mocks/localStorage.mock.js';
import { synthi } from '../mocks/synthi.mock.js';

const { mandosDe } = await import('../../src/assets/js/sala/mandos.js');
const { serializeCurrentState } = await import('../../src/assets/js/stateSerializer.js');
const { alCambiarTecla } = await import('../../src/assets/js/core/teclasDeAqui.js');
const { pulsados } = await import('../../src/assets/js/core/pulsados.js');

// Como en panelAssembler.js: las teclas de aquí son pulsaciones. Solo pide un `document` para oír las del MIDI
const conDocument = 'document' in globalThis;
if (!conDocument) globalThis.document = { addEventListener() {} };
alCambiarTecla((clave, velocidad) => (velocidad ? pulsados.pulsar(clave, velocidad) : pulsados.soltar(clave)));
if (!conDocument) delete globalThis.document;

/** Una matriz: qué pines hay y de qué color; los que no dicen el suyo, del de siempre. */
function matriz(color) {
  const pines = new Map();
  return {
    pinesPuestos: () => [...pines].map(([p, suyo]) => [...p.split(':').map(Number), suyo]),
    ponerPin(r, c, suyo = color) {
      if (suyo === null) pines.delete(`${r}:${c}`);
      else pines.set(`${r}:${c}`, suyo);
    },
    serialize: () => [...pines],
    volver(lista = []) { pines.clear(); for (const [p, suyo] of lista) pines.set(p, suyo); }
  };
}

/** Un Synthi como al abrirlo: sin ondas, sin pines y con los canales apagados. */
export function synthiDeFabrica() {
  const app = Object.assign(synthi(), { largeMatrixAudio: matriz('WHITE'), largeMatrixControl: matriz('GREY') });
  const mandos = mandosDe(app);
  for (let n = 1; n <= 12; n++) {
    for (const p of ['pulseLevel', 'sineLevel', 'triangleLevel', 'sawtoothLevel']) mandos.get(`osc/${n}/${p}`).poner(0);
  }
  for (let n = 1; n <= 8; n++) {
    mandos.get(`salida/${n}/level`).poner(0);
    mandos.get(`salida/${n}/power`).poner(false);
  }
  // El banco de octavas sale de fábrica abierto
  for (let n = 1; n <= 8; n++) mandos.get(`octava/${n}`).poner(10);
  for (const lado of ['upper', 'lower']) {
    for (const [k, v] of [['pitchSpread', 9], ['velocityLevel', 0], ['gateLevel', 0], ['retrigger', 0], ['retenida', '-']]) mandos.get(`teclado/${lado}/${k}`).poner(v);
  }
  const sec = app._sequencerModule;
  pulsados.registrar('boton', { pulsar: (b) => sec.pressButton(b) });
  const leer = () => ({ ...structuredClone(serializeCurrentState(app)), marcha: sec.marcha });
  const poner = async (estado) => {
    for (const m of mandos.values()) if (m.ruta) m.poner(m.ruta.reduce((o, k) => o[k], estado.modules));
    sec.setMemoria(estado.modules.sequencer.memoria);
    sec.ponerMarcha(estado.marcha);
    app.largeMatrixAudio.volver(estado.modules.matrixAudio);
    app.largeMatrixControl.volver(estado.modules.matrixControl);
  };
  // Adonde se mira, sin pantalla: donde se haya ido la última vez
  let donde = 'entero';
  const vista = { esta: (que) => que === donde, ir: (que) => { donde = que; }, hacer: () => {} };
  return { app, mandos, leer, poner, vista, fabrica: leer() };
}
