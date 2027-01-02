#!/usr/bin/env node
// El control de grabar.probar.mjs: los mismos tonos, a la misma tarjeta nula y oídos igual, pero de un programa de JACK de cuatro líneas, sin el motor ni la ventana.
//   node motor/testigo.probar.mjs <carpeta> [veces] [segundos]
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { puertos, resumen, testigo } from './testigo.mjs';

const donde = path.resolve(process.argv[2]), veces = +process.argv[3] || 10, seg = +process.argv[4] || 3, TARJETA = 'Interfaz16', dormir = (ms) => new Promise(r => setTimeout(r, ms)), corre = (...a) => execFileSync(a[0], a.slice(1), { encoding: 'utf8' });
const t = testigo(donde, path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
corre('pw-cli', 'create-node', 'adapter', `{ factory.name=support.null-audio-sink node.name=${TARJETA} node.description=${TARJETA} media.class=Audio/Sink object.linger=true audio.position=[ ${Array.from({ length: 16 }, (_, k) => `AUX${k}`).join(' ')} ] monitor.channel-volumes=false }`); await dormir(700);
const tono = t.otro('tono'); await dormir(700);
try {
  const van = puertos('-i').filter(x => x.startsWith(`${TARJETA}:`)); puertos('-o').filter(x => x.startsWith('Tono:')).forEach((x, k) => corre('pw-link', x, van[k])); await dormir(700);
  for (let v = 1; v <= veces; v++) { const para = await t.escucha(TARJETA, tono.pid, 0); await dormir(seg * 1000); console.log(`control ${v}: ${resumen(t, await para(), 0).dice}`); }
} finally { await tono.cierra(); corre('pw-cli', 'destroy', TARJETA); t.limpia(); }
