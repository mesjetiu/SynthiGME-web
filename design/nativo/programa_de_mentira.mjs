#!/usr/bin/env node
// En lugar del programa que suena, para medir la tubería (tuberia.mjs): contesta `listo` y apunta en LLEGADAS la hora de
// cada línea en cuanto la lee. Lee parado, como el de verdad. La hora, en ms desde 1970 con decimales, y al lado la
// del reloj del sistema que comparten todos los procesos, para saber cuánto se separan.
import { appendFileSync, readSync } from 'node:fs';

const hora = () => performance.timeOrigin + performance.now();
const trozo = Buffer.alloc(4096);
const apunta = (que) => appendFileSync(process.env.LLEGADAS, `${JSON.stringify(que)}\n`);
const reloj = () => { const a = process.hrtime.bigint(), h = hora(), b = process.hrtime.bigint(); return { h, mono: Number(a + b) / 2e6 }; };

reloj(); hora();
process.stdout.write('{"listo":{"por":"mentira","hz":48000,"bloque":128,"canales":2,"tarjeta":"ninguna"}}\n');
let resto = '';
for (;;) {
  const n = readSync(0, trozo), t = hora();
  if (!n) break;
  const lineas = (resto + trozo.toString('utf8', 0, n)).split('\n');
  resto = lineas.pop();
  apunta({ t, lineas, reloj: reloj() });
  if (lineas.includes('fin')) break;
}
