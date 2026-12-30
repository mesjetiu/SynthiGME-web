#!/usr/bin/env node
// Graba las órdenes de un sonido tocado en la web y comprueba que repetirlas da el mismo sonido.
//   node motor/apunta/grabar.mjs <organo|dos-voces> <carpeta> [--guardar]
// Compara tres: la web sin apuntador (dos veces), con él, y la grabación repetida; y luego estropea la grabación, que se ha de ver. Con --guardar, y si todo va bien, la deja en grabaciones/.
import { chromium } from 'playwright';
import { gzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrir } from '../../design/tutoriales/servir.mjs';
import { APUNTAR } from './apuntar.js';
import { AZAR } from './azar.js';
import { LLEVAR } from './llevar.js';
import { leer } from './formato.js';
import { comparar, estropear } from './grabacion.js';
import { deBase64, repetir } from './repetir.mjs';

/** Lo más que se pueden separar, en dB del pico. */
export const REGLA = -100;

const nota = (t, teclado, n, dura, fuerza = 100) => [[t, 'tecla', teclado, n, fuerza], [t + dura, 'tecla', teclado, n, 0]];
/** Un mando girado: de donde está a `hasta`, en `dura` ms. */
const giro = (t, clave, hasta, dura = 400) => [[t, 'gira', clave, hasta, dura]];
const pin = (t, ...cual) => [[t, 'pin', ...cual]];

/** [ms desde que empieza el sonido, qué, …]. Las notas, con otras encima; un mando de cada módulo; un pin de cada matriz, quitado y puesto. */
export const GUIONES = {
  organo: { segundos: 16, gestos: [
    [300, 'sonido', 'organo'], ...nota(1500, 'upper', 48, 900), ...nota(2000, 'upper', 60, 900), ...nota(3100, 'upper', 72, 5200),
    ...giro(3600, 'osc/3/sineLevel', 0.95), ...giro(4200, 'osc/1/pulseLevel', 0.5), ...giro(4800, 'reverb/mix', 8), ...giro(5400, 'osc/2/frequency', 5.2, 600), ...giro(6200, 'salida/1/level', 7),
    ...giro(6700, 'salida/1/filter', 2), ...pin(7100, 'audio', 'osc/1/triPulse', 'osc/2/sync'), ...pin(7600, 'audio', 'osc/1/triPulse', 'osc/2/sync'), ...pin(7900, 'audio', 'osc/4/sineSaw', 'env/1'),
    ...nota(8900, 'upper', 55, 1500), ...giro(9200, 'env/1/release', 2), ...giro(9700, 'salida/1/pan', -0.6), ...pin(10000, 'control', 'teclado/upper/pitch', 'osc/6/frequency'), ...pin(10700, 'audio', 'osc/4/sineSaw', 'env/1'),
    ...nota(11000, 'upper', 52, 1200), ...pin(11600, 'audio', 'env/1', 'reverb'), ...pin(12300, 'audio', 'env/1', 'reverb'), ...nota(12600, 'upper', 64, 800)
  ] },
  'dos-voces': { segundos: 14, gestos: [
    [300, 'sonido', 'dos-voces'], ...nota(1500, 'lower', 48, 1800, 90), ...nota(1900, 'upper', 64, 600), ...nota(2300, 'upper', 67, 1200, 127), ...nota(3700, 'lower', 43, 3600, 40), ...nota(4000, 'upper', 71, 3000, 60),
    ...giro(4400, 'osc/7/triangleLevel', 0.5), ...giro(4900, 'osc/1/sineSymmetry', 0.8), ...giro(5400, 'salida/2/pan', 0.5), ...giro(5900, 'osc/1/frequency', 5.5, 600),
    ...pin(7600, 'control', 'teclado/upper/velocity', 'salida/1/level'), ...nota(7800, 'upper', 60, 900, 30), ...pin(8900, 'control', 'teclado/upper/velocity', 'salida/1/level'), ...giro(9000, 'env/2/attack', 5), ...nota(9400, 'lower', 50, 1400, 110),
    ...pin(9900, 'audio', 'osc/7/triPulse', 'env/2'), ...pin(10300, 'audio', 'osc/7/triPulse', 'env/2'), ...giro(10900, 'teclado/upper/velocityLevel', 3), ...nota(11300, 'upper', 76, 700, 120), ...nota(11600, 'lower', 45, 900, 70)
  ] }
};

/** Dentro de la página: toca el guion, con el sonido a compás. */
async function TOCAR({ gestos, bloques, cada }) {
  const L = window.__lleva, app = window._synthApp, espera = (ms) => L.calma(ms), avisa = (t, detail) => document.dispatchEvent(new CustomEvent(t, { detail }));
  const { mandosDe } = await import('/assets/js/sala/mandos.js'), { celdaDe } = await import('/assets/js/tutoriales/filas.js');
  await app.engine.ensureWorkletReady();
  L.parar();
  for (let i = 0; i < 150; i++) await L.paso({ sonido: false });   // tres segundos de página, que acabe lo de abrir
  const mandos = mandosDe(app), girando = [], ms = () => L.b * 128000 / L.ctx.sampleRate, hechos = [];
  const HACE = {
    async sonido(id) { avisa('synth:sonidos', { id }); await espera(500); },
    tecla(cual, note, velocity) { avisa('synth:keyboardMIDI', { keyboardId: `keyboard-${cual}`, type: velocity ? 'noteon' : 'noteoff', note, velocity }); },
    gira(clave, hasta, dura) { const m = mandos.get(clave); if (!m) throw new Error(`no hay mando ${clave}`); girando.push({ m, clave, de: m.leer(), hasta, t0: ms(), dura }); },
    pin(...cual) { const p = celdaDe(cual), m = cual[0] === 'audio' ? app.largeMatrixAudio : app.largeMatrixControl, b = p && m.getPinElement(p.r, p.c); if (!b) throw new Error(`no hay pin ${cual}`); const antes = b.classList.contains('active'); b.click(); hechos.push(`${cual.join(' ')}: ${antes ? 'quitado' : 'puesto'}`); }
  };
  const quedan = [...gestos].sort((a, b) => a[0] - b[0]);
  while (L.b < bloques) {
    while (quedan.length && quedan[0][0] <= ms()) { const [, que, ...a] = quedan.shift(); await HACE[que](...a); }
    for (const g of [...girando]) { const x = Math.min(1, (ms() - g.t0) / g.dura); g.m.poner(g.de + (g.hasta - g.de) * x); avisa('synth:userInteraction'); if (x === 1) { girando.splice(girando.indexOf(g), 1); hechos.push(`${g.clave}: ${g.de} → ${g.m.leer()}`); } }
    // Al abrir un sonido la página lee de su base de datos, que no va con los relojes: se le deja sitio
    await L.paso({ ms: ms() < 2000 ? 15 : 4 });
  }
  return { hechos, errores: L.errores, canales: [L.canal(0), L.canal(1)], ordenes: window.__ordenes ?? window.__apunta?.ordenes, otros: window.__apunta?.otros };
}

/** Con `antes` y `conPagina`, lo que se mete antes de la web y lo que se hace al abrirla lo pone otro: motor/contexto.probar.mjs. */
export async function tocar(cual, conApuntador) {
  const { segundos, gestos } = GUIONES[cual], cada = 8, bloques = Math.ceil(segundos * 48000 / 128 / cada) * cada;
  const otro = conApuntador?.antes;
  const antes = { content: otro ? otro({ bloques, cada }) : `(${LLEVAR})(${JSON.stringify({ bloques, cada, azar: AZAR })});${conApuntador ? `(${APUNTAR})();` : ''}` };
  const { page, errores, cerrar } = await abrir({ antes, ancho: 1000, alto: 600, almacen: { 'synthigme-efectos-forzados': 'performance', 'synthigme-ask-before-restore': 'false' } });
  try {
    await conApuntador?.conPagina?.(page, { bloques });
    const r = await page.evaluate(TOCAR, { gestos, bloques, cada });
    // Del montaje, no del Synthi: src/ no trae el service worker, y aquí además va bloqueado
    const suyos = [...r.errores, ...errores.filter(e => !/status of 404|\[ServiceWorker\]/.test(e))];
    if (suyos.length) throw new Error(`la web falla: ${suyos.slice(0, 5).join('\n')}`);
    return { ...r, canales: r.canales.map(deBase64), texto: r.ordenes && [`motor 1 48000 ${bloques}`, ...r.ordenes].join('\n') };
  } finally { await cerrar(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , cual, carpeta, guardar] = process.argv;
  if (!GUIONES[cual] || !carpeta) { console.error(`node motor/apunta/grabar.mjs <${Object.keys(GUIONES).join('|')}> <carpeta> [--guardar]`); process.exit(2); }
  mkdirSync(carpeta, { recursive: true });
  const deja = (n, canales) => writeFileSync(path.join(carpeta, `${cual}-${n}.f32`), Buffer.concat(canales.map(c => Buffer.from(c.buffer))));
  const dice = (que, r) => { console.log(`${que}: ${r.dB.toFixed(1)} dB (pico ${r.pico.toFixed(4)}, ${r.distintas} muestras distintas${r.distintas ? `, desde el bloque ${r.desde}; la peor, en el ${r.bloque}` : ''})`); return r.dB; };
  const con = await tocar(cual, true); deja('con', con.canales); writeFileSync(path.join(carpeta, `${cual}.txt`), con.texto);
  console.log(con.hechos.join('\n')); console.log(`otros: ${JSON.stringify(con.otros)}`);
  const g = leer(con.texto), gz = gzipSync(con.texto, { level: 9 });
  console.log(`${g.tandas.reduce((n, t) => n + t.ordenes.length, 0)} órdenes en ${g.tandas.length} tandas, ${con.texto.length} bytes (${gz.length} comprimidos)`);
  const navegador = await chromium.launch(), bien = [];
  try {
    const otra = await repetir(con.texto, { navegador }); deja('repetida', otra);
    bien.push(dice('repetida, contra la web', comparar(con.canales, otra)) <= REGLA);
    for (const como of ['quitar', 'mover']) bien.push(dice(`estropeada (${como} una orden)`, comparar(con.canales, await repetir(estropear(con.texto, como), { navegador }))) > REGLA);
  } finally { await navegador.close(); }
  const sin = await tocar(cual, false); deja('sin', sin.canales);
  bien.push(dice('la web sin apuntador, contra con él', comparar(sin.canales, con.canales)) <= REGLA);
  dice('la web sin apuntador, dos veces', comparar(sin.canales, (await tocar(cual, false)).canales));
  if (!bien.every(Boolean)) { console.error('NO PASA'); process.exit(1); }
  if (guardar === '--guardar') writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'grabaciones', `${cual}.txt.gz`), gz);
}
