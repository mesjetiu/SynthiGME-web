/**
 * Lo que le pasa al Synthi, contado para quien lo toca, y el informe para quien arregle un fallo. Todo sale de lo que ya se sabe:
 * aquí no se mide nada.
 *
 * @module estado/avisos
 */

/**
 * @typedef {object} Situacion
 * @property {boolean} encendido - la llave
 * @property {boolean} dsp - el motor de audio, que se puede quitar en Ajustes
 * @property {string|null} audio - el `state` del AudioContext; null si no se ha creado
 * @property {boolean} sinSalida - se ha intentado que suene y no hay por dónde
 * @property {boolean} mudo - el silencio general de ☰
 * @property {boolean} otraTarjeta - la elegida no está, y suena por la de siempre
 * @property {boolean} tomasCaidas - se ha parado lo que daba las 16 salidas (escritorio)
 * @property {number[]} sinCanal - las salidas unidas a canales que la tarjeta no tiene
 * @property {{ ts: number }[]} errores - utils/errorHandler.js
 */

/**
 * Lo que falla, lo peor primero. `calla`: con eso no se oye nada.
 * @param {Situacion} s
 * @returns {{ id: string, calla: boolean, datos?: object }[]}
 */
export function avisosDe(s) {
  const avisos = [];
  const calla = !s.encendido ? 'off' : !s.dsp ? 'dsp' : s.sinSalida ? 'noOutput' : s.audio !== 'running' ? 'stopped' : null;
  // De estos basta uno: el primero ya explica los demás
  if (calla) avisos.push({ id: calla, calla: true });
  if (s.mudo) avisos.push({ id: 'muted', calla: true });
  if (s.tomasCaidas) avisos.push({ id: 'multichannel', calla: false });
  if (s.otraTarjeta) avisos.push({ id: 'otherCard', calla: false });
  if (s.sinCanal.length) avisos.push({ id: 'fewChannels', calla: false, datos: { n: s.sinCanal.join(', ') } });
  if (s.errores.length) avisos.push({ id: 'errors', calla: false, datos: { n: s.errores.length } });
  return avisos;
}

/** Las salidas (1-8) con alguna conexión a un canal que la tarjeta no tiene. */
export const salidasSinCanal = (tabla, canales) => (tabla ?? [])
  .flatMap((fila, i) => ([...(fila ?? [])].some((puesto, c) => puesto && c >= canales) ? [i + 1] : []));

/**
 * Quita de un mensaje de error lo que pueda ser de alguien: direcciones, carpetas, correos, identificadores y lo citado, que puede
 * ser un trozo de un fichero suyo. Se queda lo citado que sea un nombre del código.
 */
export function limpiar(texto) {
  return String(texto ?? '')
    .replace(/\b(?:https?|file|blob|app|capacitor|data|wss?):[^\s)'"]+/gi, u => /([\w.-]+\.(?:js|cjs|mjs)(?::\d+)*)$/.exec(u)?.[1] ?? '[dirección]')
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[a-z]{2,}/gi, '[correo]')
    .replace(/"[^"]*"|'[^']*'|`[^`]*`|«[^»]*»|“[^”]*”/g, c => (/^.[\w$]{1,40}.$/.test(c) && !/\d{4}/.test(c) ? c : '[…]'))
    .replace(/(?:\b[a-z]:)?(?:[\\/]+[^\s\\/:()]+){2,}[\\/]?/gi, '[ruta]')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b|\b[0-9a-f]{16,}\b/gi, '[…]')
    .replace(/\s+/g, ' ').trim().slice(0, 200);
}

/** Solo el nombre y el número: el texto entero del navegador distingue a una persona de otra. */
export function navegadorDe(ua = '') {
  const [, nombre, version] = [/(Electron)\/(\d+)/, /(Edg)\w*\/(\d+)/, /(OPR)\/(\d+)/, /(Firefox)\/(\d+)/, /(Chrome)\/(\d+)/, /Version\/(\d+).*(Safari)/]
    .map(r => r.exec(ua)).find(Boolean) ?? [];
  const navegador = version === 'Safari' ? `Safari ${nombre}` : nombre ? `${nombre} ${version}` : '?';
  const sistema = [['Android', /Android/], ['iOS', /iPhone|iPad|iPod/], ['Windows', /Windows/], ['macOS', /Mac/], ['Linux', /Linux/]]
    .find(([, r]) => r.test(ua))?.[0] ?? '?';
  return `${navegador}, ${sistema}`;
}

/**
 * El informe, en texto. Siempre en español, que es quien lo lee; no lleva nombres de tarjetas, de patches ni de ficheros.
 * @param {Situacion & { version: string, donde: string, ua: string, pantalla: string, idioma: string, frecuencia?: number,
 *   canales: number, latencia: string, desde: number, ahora: number, modulos: { id: string, estado: string }[], clavijas: number }} s
 */
export function informeDe(s) {
  const hace = (ts) => `hace ${Math.max(0, Math.round((s.ahora - ts) / 1000))} s`;
  const de = (estado) => s.modulos.filter(m => m.estado === estado).map(m => m.id).join(' ') || '-';
  return [
    `SynthiGME ${s.version} (${s.donde})`,
    `Navegador: ${navegadorDe(s.ua)}`,
    `Pantalla: ${s.pantalla}`,
    `Idioma: ${s.idioma}`,
    `Abierto ${hace(s.desde)}`,
    `Sonido: ${s.audio ?? 'sin crear'}, ${s.frecuencia ?? '?'} Hz, ${s.canales} canales, latencia ${s.latencia}`,
    `Avisos: ${avisosDe(s).map(a => a.id + (a.datos ? ` (${a.datos.n})` : '')).join(', ') || 'ninguno'}`,
    `Clavijas: ${s.clavijas}`,
    `En marcha: ${de('marcha')}`,
    `Sin señal: ${de('sinSenal')}`,
    `Cerrados: ${de('cerrado')}`,
    `Errores: ${s.errores.length || 'ninguno'}`,
    ...s.errores.slice(-5).map(e => `- ${hace(e.ts)}: ${limpiar(e.message)}${e.source ? ` [${limpiar(e.source)}:${e.line}]` : ''}`)
  ].join('\n');
}
