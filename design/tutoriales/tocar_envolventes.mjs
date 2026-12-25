#!/usr/bin/env node
// Los de las envolventes, hechos con las manos y no con «Hazlo por mí»: cada cosa que pide cada paso, tocando lo que
// brilla. Vale para cualquiera de poner pines, girar mandos y pulsar. Sale con 1 si algo no va.
// Uso: node design/tutoriales/tocar_envolventes.mjs <carpeta> [pc|movil|pie] [tutorial…]
import { conManos } from './manos.mjs';

const [SALIDA = '/tmp/tocar', QUE = 'pc', ...cuales] = process.argv.slice(2);
const { page, espera, comprobar, foto, hecho, titulo, haz, valor, empezar, siguiente, acabar } = await conManos(QUE, SALIDA);
const TUTORIALES = await page.evaluate(() => import('./assets/js/tutoriales/catalogo.js').then(m => JSON.parse(JSON.stringify(m.TUTORIALES))));

for (const t of TUTORIALES.filter(t => (cuales.length ? cuales.includes(t.id) : t.curso === 'envolventes'))) {
  await empezar(t.id);
  for (const [i, paso] of t.pasos.entries()) {
    const metas = [paso.meta].flat();
    for (const [n, meta] of metas.entries()) {
      if (!meta.mira) comprobar(`${paso.id}: brilla la ${n + 1}ª`, !await hecho() && (metas.length < 2 || new RegExp(`\\(${n + 1} de`).test(await titulo())), await titulo());
      await haz(meta);
      await espera(500);
    }
    if (!metas[0].mira) comprobar(`${paso.id}: hecho con las manos`, await hecho(), metas.at(-1).mando ? String(await valor(metas.at(-1).mando)) : '');
    await foto(`${t.id}-${i + 1}-${paso.id}`);
    // Que lo que falte no deje a medias los demás
    if ((!metas[0].mira && !await hecho()) || i === t.pasos.length - 1) break;
    await siguiente();
  }
}
await acabar();
