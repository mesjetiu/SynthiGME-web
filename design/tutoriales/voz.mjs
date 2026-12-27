// Algo parecido a una voz, hecho con cuentas (una vocal: armónicos y tres formantes), para que las pruebas canten por el
// micrófono sin micrófono ni voz de nadie. No se guarda: se escribe cada vez. Chromium la repite sin parar.
// Uso, desde un guion: abrir({ microfono: 'voz' }) (servir.mjs); y `alineada(x, sr)` corta lo grabado por partes.
import { writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const SR = 48000;

/**
 * Lo que canta, una parte detrás de otra: segundos, hercios y nivel (rms, en dB bajo el tope de la tarjeta). Las tres
 * primeras cambian solo de volumen; las tres últimas, solo de altura (Mi3, La3 y Mi4), y van con una «u», que es lo que oye bien
 * el conversor de altura: en la «a», la fundamental lleva tan poca fuerza que se va a los armónicos. En La2, hasta con la «u» se va a la octava. El silencio marca dónde empieza.
 */
export const PARTES = Object.freeze([
  { id: 'silencio', dura: 1.5, hz: 0, db: -Infinity },
  { id: 'fuerte', dura: 1, hz: 146.83, db: -18 },
  { id: 'normal', dura: 1, hz: 146.83, db: -26 },
  { id: 'floja', dura: 1, hz: 146.83, db: -38 },
  { id: 'grave', dura: 1, hz: 164.81, db: -26, vocal: 'u' },
  { id: 'media', dura: 1, hz: 220, db: -26, vocal: 'u' },
  { id: 'aguda', dura: 1, hz: 329.63, db: -26, vocal: 'u' }
]);
export const VUELTA = PARTES.reduce((s, p) => s + p.dura, 0);

/** La fuerza de cada frecuencia, por vocal: centro, ancho y fuerza de cada formante, y un suelo. La «u», con los centros y los niveles
 *  medios de los hombres de Peterson y Barney (1952): 300, 870 y 2240 Hz, a -3, -19 y -43 dB. */
const VOCALES = {
  a: { formantes: [[700, 110, 1], [1200, 130, 0.6], [2600, 200, 0.25]], suelo: 0.05 },
  u: { formantes: [[300, 110, 0.71], [870, 130, 0.11], [2240, 200, 0.007]], suelo: 0.005 }
};
const boca = (f, vocal) => VOCALES[vocal].formantes.reduce((s, [centro, ancho, g]) => s + g / (1 + ((f - centro) / ancho) ** 2), VOCALES[vocal].suelo);

// VOCAL=a: las tres últimas, también con «a»
function parte({ dura, hz, db, vocal = 'a' }) {
  if (process.env.VOCAL) vocal = process.env.VOCAL;
  const x = new Float64Array(Math.round(dura * SR));
  if (!hz) return x;
  for (let h = 1; h * hz < 5000; h++) {
    const g = boca(h * hz, vocal) / Math.sqrt(h);
    // Cada armónico con su fase: todos a la vez harían un pico enorme
    for (let i = 0; i < x.length; i++) x[i] += g * Math.sin(2 * Math.PI * h * hz * i / SR + h * h);
  }
  const rms = Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
  const borde = 0.03 * SR;
  return x.map((v, i) => v / rms * 10 ** (db / 20) * Math.min(1, i / borde, (x.length - i) / borde));
}

/** Escribe el WAV (48 kHz, mono, 16 bits) y dice dónde. */
export async function escribirVoz(fichero) {
  fichero ??= path.join(await mkdtemp(path.join(tmpdir(), 'voz-')), 'voz.wav');
  const x = PARTES.flatMap(p => [...parte(p)]);
  // FONDO=-55: el ruido de una habitación, en dB, debajo de todo. Sin él, el silencio es silencio, y un micrófono de verdad nunca lo da
  if (process.env.FONDO) x.forEach((v, i) => { x[i] = v + (Math.random() * 2 - 1) * Math.sqrt(3) * 10 ** (process.env.FONDO / 20); });
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  await writeFile(fichero, b);
  return fichero;
}

/** Cómo se abre Chromium según el micrófono que se quiera: 'voz', la de aquí; 'negado', quien dice que no. */
export async function argumentosDelMicrofono(cual) {
  if (cual === 'voz') return ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${await escribirVoz()}`];
  if (cual === 'negado') return ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream=deny'];
  return [];
}

/**
 * Un ordenador sin micrófono ('falta'), para addInitScript: contesta lo que contestaría el navegador. Imitado: Chromium,
 * con `device-count=0`, sigue dando uno.
 */
export const sinMicrofono = () => {
  navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Requested device not found', 'NotFoundError'); };
};

/**
 * Lo grabado, por partes: busca el silencio en una vuelta y reparte lo demás. Hay que grabar algo más de dos vueltas.
 * @param {boolean} [opciones.alReves] si al callar es cuando más suena (el seguidor, con su mando por debajo de 5)
 * @param {ArrayLike<number>} [opciones.de] otra señal grabada a la vez: se busca en `x` (la voz) y se corta esta, que no calla (la altura a voltaje)
 * @returns {Record<string, number[]>} las muestras del centro de cada parte
 */
export function alineada(x, sr, { alReves = false, de = x } = {}) {
  const paso = 0.05;
  const e = Array.from({ length: Math.floor(x.length / sr / paso) }, (_, i) => {
    let s = 0;
    for (let k = Math.round(i * paso * sr); k < Math.round((i + 1) * paso * sr); k++) s += x[k] * x[k];
    return s;
  });
  const n = Math.round(PARTES[0].dura / paso);
  let [mejor, donde] = [Infinity, 0];
  for (let i = 0; i < Math.round(VUELTA / paso); i++) {
    const s = e.slice(i, i + n).reduce((a, b) => a + b, 0) * (alReves ? -1 : 1);
    if (s < mejor) [mejor, donde] = [s, i];
  }
  let t = donde * paso;
  return Object.fromEntries(PARTES.map(({ id, dura }) => {
    const trozo = Array.from(de.slice(Math.round((t + 0.2) * sr), Math.round((t + dura - 0.2) * sr)));
    t += dura;
    return [id, trozo];
  }));
}
