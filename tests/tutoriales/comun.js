/** Un Synthi de mentira con sus dos matrices, y lo que la guía de un tutorial le pide a la app. */
import '../mocks/localStorage.mock.js';
import { synthi } from '../mocks/synthi.mock.js';

const { mandosDe } = await import('../../src/assets/js/sala/mandos.js');
const { serializeCurrentState } = await import('../../src/assets/js/stateSerializer.js');

/** Una matriz: solo qué pines hay. */
function matriz() {
  const pines = new Set();
  return {
    pinesPuestos: () => [...pines].map(p => [...p.split(':').map(Number), 'WHITE']),
    ponerPin(r, c, color) { pines[color === null ? 'delete' : 'add'](`${r}:${c}`); },
    serialize: () => [...pines],
    volver(lista = []) { pines.clear(); for (const p of lista) pines.add(p); }
  };
}

/** Un Synthi como al abrirlo: sin ondas, sin pines y con los canales apagados. */
export function synthiDeFabrica() {
  const app = Object.assign(synthi(), { largeMatrixAudio: matriz(), largeMatrixControl: matriz() });
  const mandos = mandosDe(app);
  for (let n = 1; n <= 12; n++) {
    for (const p of ['pulseLevel', 'sineLevel', 'triangleLevel', 'sawtoothLevel']) mandos.get(`osc/${n}/${p}`).poner(0);
  }
  for (let n = 1; n <= 8; n++) {
    mandos.get(`salida/${n}/level`).poner(0);
    mandos.get(`salida/${n}/power`).poner(false);
  }
  const leer = () => structuredClone(serializeCurrentState(app));
  const poner = async (estado) => {
    for (const m of mandos.values()) if (m.ruta) m.poner(m.ruta.reduce((o, k) => o[k], estado.modules));
    app.largeMatrixAudio.volver(estado.modules.matrixAudio);
    app.largeMatrixControl.volver(estado.modules.matrixControl);
  };
  return { app, mandos, leer, poner, fabrica: leer() };
}
