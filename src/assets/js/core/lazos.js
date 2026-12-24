/**
 * Los lazos de la matriz: una salida que vuelve a su propia entrada, directa (el reloj del secuenciador) o dando la vuelta por otros módulos.
 *
 * La norma del audio web manda callar todo lazo que no lleve un DelayNode dentro. Chromium y WebKit no la cumplen y lo hacen sonar con un bloque de
 * retraso; Firefox sí, y deja mudos los módulos del lazo entero. Donde pase, el pin que cierra el lazo lleva un retardo a cero, que dentro de un
 * lazo el navegador sube a un bloque: lo mismo que en los otros.
 */

/** Los nombres que tiene cada módulo en las filas y en las columnas. Los que solo dan o solo reciben no pueden hacer lazo, y no están. */
const FAMILIAS = [
  ['osc', /^(panel3Osc|oscFreqCV|oscPWM|oscSync)$/],
  ['salida', /^output(Bus|LevelCV)$/],
  ...['filterLP', 'filterHP', 'ringMod', 'envelopeShaper', 'envelopeFollower', 'slewLimiter', 'reverb', 'echo', 'octaveFilterBank',
    'pitchToVoltageConverter', 'invertorBuffer', 'sequencer'].map(f => [f, new RegExp(`^${f}`)])
];

/** De qué módulo es una fila o una columna, o null si no puede estar en un lazo. */
export function moduloDe({ kind, oscIndex, index, bus, busIndex }) {
  const familia = FAMILIAS.find(([, nombre]) => nombre.test(kind))?.[0];
  if (!familia) return null;
  // El banco de octavas numera sus ocho salidas, y es un solo módulo
  const n = familia === 'octaveFilterBank' ? 0 : oscIndex ?? (bus !== undefined ? bus - 1 : busIndex ?? index ?? 0);
  return `${familia}/${n}`;
}

/**
 * ¿Cierra un lazo este pin, con los que ya hay? Los que llevan retardo no cuentan: por ellos el lazo ya está abierto.
 * @param {Array<{sourceMap: Map, destMap: Map, connections: Object}>} matrices
 */
export function cierraLazo(matrices, fuente, destino) {
  const de = moduloDe(fuente), a = moduloDe(destino);
  if (!de || !a) return false;
  const van = new Map();
  for (const { sourceMap, destMap, connections } of matrices) {
    for (const [clave, { retardo }] of Object.entries(connections ?? {})) {
      const [f, c] = clave.split(':').map(Number);
      const [u, v] = [sourceMap.get(f), destMap.get(c)].map(x => x && moduloDe(x));
      if (!retardo && u && v) van.set(u, [...(van.get(u) ?? []), v]);
    }
  }
  const vistos = new Set([a]);
  for (const m of vistos) {
    if (m === de) return true;
    for (const v of van.get(m) ?? []) vistos.add(v);
  }
  return false;
}

let respuesta = null;

/** Si este navegador calla los lazos. Se prueba una vez, con uno de verdad y sin que suene. */
export function callaLosLazos() {
  return (respuesta ??= probar().catch(() => false));
}

async function probar() {
  const ctx = new OfflineAudioContext(1, 1024, 44100);
  const [uno, dos] = [ctx.createGain(), ctx.createGain()];
  dos.gain.value = 0.5;
  const fuente = ctx.createConstantSource();
  fuente.connect(uno).connect(dos).connect(uno);
  uno.connect(ctx.destination);
  fuente.start();
  return !(await ctx.startRendering()).getChannelData(0).some(v => v !== 0);
}
