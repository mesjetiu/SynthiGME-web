#!/usr/bin/env node
// Qué sonidos de ejemplo, tutoriales y demos publicados hacen un lazo en las matrices, y por dónde da la vuelta. Sin navegador.
//   node design/coste/lazos.mjs
// Dos módulos en el mismo lazo: se llega del uno al otro y se vuelve. Los nombres, los de tutoriales/filas.js; el módulo es la primera parte ('osc/1/sineSaw' → 'osc/1').
import { readFile, readdir } from 'node:fs/promises';
import { MATRICES } from '../../src/assets/js/tutoriales/filas.js';
import { SONIDOS } from '../../src/assets/js/sonidos/catalogo.js';
import { TUTORIALES } from '../../src/assets/js/tutoriales/catalogo.js';

const SOLOS = /^(secuenciador|octava|reverb|eco|pvc|invertor|frecuencimetro|osciloscopio|teclado|joystick|azar)/;
export const modulo = (nombre) => nombre.match(SOLOS)?.[1] ?? nombre.split('/').slice(0, 2).join('/');

/** Los pines que están en un lazo, de los de una lista de [matriz, origen, destino]. */
export function enLazo(pines) {
  const van = new Map();
  for (const [, de, a] of pines) van.set(modulo(de), (van.get(modulo(de)) ?? new Set()).add(modulo(a)));
  const llega = (de, a) => { const vistos = new Set([de]); for (const m of vistos) { if (m === a) return true; for (const v of van.get(m) ?? []) vistos.add(v); } return false; };
  return pines.filter(([, de, a]) => llega(modulo(a), modulo(de)));
}

/**
 * ¿Da la vuelta solo porque comparte nodo? La envolvente son dos cosas en un worklet: la curva, que sale al panel 6 y no depende de lo que suena, y el paso
 * de la señal. Curva → altura del oscilador → señal no vuelve a la curva, pero para el navegador es un lazo igual y retrasa un bloque una de las dos.
 */
export function soloDeNodo(pines) {
  const parte = ([m, de, a]) => [m, /^env\/\d$/.test(de) ? de.replace('env', m === 'audio' ? 'paso' : 'curva') : de, /^env\/\d$/.test(a) ? a.replace('env', 'paso') : a.replace(/^env/, 'curva')];
  const nudos = pines.map(parte), curvas = [...new Set(pines.flatMap(([, de, a]) => [de, a]).map(x => x.match(/^env\/(\d)/)?.[1]).filter(Boolean))];
  return !enLazo([...nudos, ...curvas.map(n => ['dentro', `curva/${n}`, `paso/${n}`])]).length;
}

/** Los montajes por los que pasa un tutorial: los pines que hay puestos en cada paso. */
function* pasos(t) {
  const hay = new Map(), pon = (metas) => { for (const m of [metas].flat().filter(Boolean)) { if (m.pin) hay.set(m.pin.join(), m.pin); if (m.sinPin) hay.delete(m.sinPin.join()); } };
  pon(t.monta); yield ['monta', [...hay.values()]];
  for (const p of t.pasos) { pon(p.monta); pon(p.meta); yield [p.id, [...hay.values()]]; }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const dice = (que, id, donde, pines) => console.log(`${soloDeNodo(pines.filter(([, de, a]) => !/^secuenciador/.test(de) || !/^secuenciador/.test(a))) && pines.some(p => /^env/.test(p[1])) ? '[con uno que es solo de nodo] ' : ''}${que} ${id}${donde}: ${pines.map(([m, de, a]) => `${de} → ${a} (${m})`).join(' · ')}`);
  let con = 0;
  for (const s of SONIDOS) { const l = enLazo(s.pines); if (l.length) { con++; dice('sonido', s.id, '', l); } }
  console.log(`— sonidos: ${con} de ${SONIDOS.length}`); con = 0;
  for (const t of TUTORIALES) {
    const vistos = new Map();
    for (const [paso, pines] of pasos(t)) { const l = enLazo(pines); if (l.length && !vistos.has(l.join('|'))) vistos.set(l.join('|'), [paso, l]); }
    if (vistos.size) con++;
    for (const [paso, l] of vistos.values()) dice('tutorial', `${t.curso}/${t.id}`, `, desde «${paso}»`, l);
  }
  console.log(`— tutoriales: ${con} de ${TUTORIALES.length}`); con = 0;
  // En una sesión, todos los pines que se ponen en algún momento, a la vez: de más, nunca de menos
  const demos = new URL('../../src/assets/demos/', import.meta.url), ficheros = await readdir(demos);
  const nombre = (lista, i) => [...lista].find(([, x]) => x.i === i)?.[0];
  for (const f of ficheros) {
    const s = JSON.parse(await readFile(new URL(f, demos)));
    const pines = s.claves.map(c => c.match(/^(audio|control)\/(\d+)\/(\d+)$/)).filter(Boolean).map(([, m, r, c]) => [m, nombre(MATRICES[m].filas, +r), nombre(MATRICES[m].columnas, +c)]);
    const l = enLazo(pines); if (l.length) { con++; dice('demo', f, '', l); }
  }
  console.log(`— demos: ${con} de ${ficheros.length}`);
}
