// Toca en directo una grabación de órdenes (motor/apunta) con el programa y su grafo, sin tarjeta: cada tanda se manda cuando el programa dice que es su hora.
//   node nativo/vivo.mjs <programa> <lector> [grabación] [bloque] [quitar|mover]     y compara lo que ha sonado con lo apuntado, tocado a pasos por el lector;
//                                                                                con una de las dos palabras, estropea lo apuntado: tiene que decir que no es igual
//                                                                                Con JACK_BLOQUE, por la biblioteca de JACK que diga LD_LIBRARY_PATH
//   node nativo/vivo.mjs seguido <programa> <grabación> <bloque> <segundos>      en bucle: el gasto, los bloques tarde y la memoria
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { comparar, estropear, grabacion } from '../motor/apunta/grabacion.js';

/** El texto → [{ bloque, texto }], hasta el bloque `hasta` */
export function tandas(texto, hasta = Infinity) {
  const r = [];
  for (const l of texto.split('\n').slice(1)) if (l[0] === '@') r.push({ bloque: +l.slice(2), texto: `${l}\n` }); else if (l) r.at(-1).texto += `${l}\n`;
  return r.filter(t => t.bloque < hasta);
}

/** La misma grabación otra vez, `vuelta` veces después: las piezas, con otros números, y las horas, corridas. Antes se tiran las de la vuelta anterior. */
function otraVez(texto, vuelta, bloques) {
  const mas = vuelta * 1000, s = vuelta * bloques * 128 / 48000, id = (x) => { const [n, p] = x.split('.'); return `${+n && +n + mas}${p ? `.${p}` : ''}`; }, nacen = [];
  const r = tandas(texto).map(({ bloque, texto: t }) => ({ bloque: bloque + vuelta * bloques, texto: t.split('\n').filter(l => l && l[0] !== 'd').map((l) => {
    const [que, a, ...x] = l.split(' ');
    if (que === '@') return `@ ${+a + vuelta * bloques}`;
    if (que === 'k') return l;
    if (que === 'n') nacen.push(+a);
    if (que === 'e') { const i = x[0] === 'cancelScheduledValues' ? 1 : 2; x[i] = String(+x[i] + s); }
    if (que === 's') x[1] = String(+x[1] + s);
    if (que === '+' || que === '-') x[1] = id(x[1]);
    return [que, id(a), ...x].join(' ');
  }).join('\n') + '\n' }));
  r[0].texto = r[0].texto.replace('\n', `\n${nacen.map(n => `x ${n + mas - 1000}\n`).join('')}`);
  return r;
}

/** Arranca el programa y le manda `lista` a su hora, hasta el bloque `bloques`. `cerrar`, si cada tanda acaba en «! ya». → { codigo, dice, cuentas, … } */
export function tocar(programa, lista, bloques, { bloque = 256, opciones = [], cerrar = true, cada, env } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(programa, ['--grafo', '--salida', 'nada', '--bloque', String(bloque), ...opciones], { env: { ...process.env, ...env } }), dice = []; let media = '', mal = '', va = 0, hora = -1, acabado = false, atras = 0;
    p.on('error', reject); p.stdin.on('error', () => {}); p.stderr.on('data', (d) => { mal += d; });
    p.stdout.on('data', (d) => {
      const l = (media + d).split('\n'); media = l.pop();
      for (const x of l.map(y => JSON.parse(y))) {
        if (x.hora === undefined) { dice.push(x); if (x.cuentas) cada?.(x.cuentas, hora, p.pid); continue; }
        if (x.hora <= hora) atras++; hora = x.hora;
        while (va < lista.length && lista[va].bloque <= hora) p.stdin.write(lista[va++].texto + (cerrar ? '! ya\n' : ''));
        if (hora >= bloques && !acabado) { acabado = true; p.stdin.end('! cuentas\n! fin\n'); }
      }
    });
    p.on('close', (codigo) => resolve({ codigo, mal, dice, hora, atras, mandadas: va, cuentas: dice.findLast(x => x.cuentas)?.cuentas, avisos: dice.flatMap(x => x.aviso ?? []) }));
    cada?.(null, 0, p.pid, (que) => { if (!acabado) p.stdin.write(`${que}\n`); });
  });
}

/** Lo que ha sonado (`sonado.f32`, de --guarda) contra lo apuntado (`apuntado.txt`, de --apunta) tocado a pasos por el lector. → { dif, segundos, lector, entro, canales } */
export function cotejar(lector, carpeta, como) {
  const f = (x) => path.join(carpeta, x), lee = (x) => { const b = readFileSync(f(x)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  const apuntado = readFileSync(f('apuntado.txt'), 'utf8'); writeFileSync(f('tocar.txt'), como ? estropear(apuntado, como) : apuntado);
  const l = spawnSync(lector, [f('tocar.txt'), f('lector.f32')], { encoding: 'utf8' }); if (l.status) throw new Error(l.stderr);
  const ha = lee('sonado.f32'), debe = lee('lector.f32'), n = ha.length / 2, canales = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) canales[c][i] = ha[2 * i + c];
  if (n > debe.length / 2) throw new Error('ha sonado más de lo calculado');
  const suyo = [0, 1].map(c => debe.subarray(c * debe.length / 2, c * debe.length / 2 + n));
  return { dif: comparar(suyo, canales), segundos: n / 48000, lector: JSON.parse(l.stdout), entro: tandas(apuntado), canales };
}

/** Tocarla y comprobarla: → lo de `tocar`, con `dif` (de comparar), `enteras` (lo apuntado es lo mandado) y lo que se ha retrasado cada tanda, en ms (sin las de abrir, que esperan a que el programa esté listo) */
export async function comprobar(programa, lector, texto, { hasta = Infinity, como, ...o } = {}) {
  const d = mkdtempSync(path.join(tmpdir(), 'synthi-vivo-')), f = (x) => path.join(d, x);
  try {
    const bloques = Math.min(hasta, +texto.split(/\s/, 4)[3]), lista = tandas(texto, bloques);
    const r = await tocar(programa, lista, bloques, { ...o, opciones: ['--apunta', f('apuntado.txt'), '--guarda', f('sonado.f32'), ...(o.opciones ?? [])] });
    if (r.codigo) return r;
    const { entro, ...cotejo } = cotejar(lector, d, como), ms = entro.flatMap((t, i) => (lista[i]?.bloque > 100 ? [(t.bloque - lista[i].bloque) * 128 / 48] : [])).sort((a, b) => a - b);
    return { ...r, ...cotejo, enteras: entro.length === r.mandadas && r.mandadas === lista.length && entro.every((t, i) => t.texto.split('\n').slice(1).join() === lista[i].texto.split('\n').slice(1).join()),
      retraso: { mediana: ms[ms.length >> 1], peor: ms.at(-1) } };
  } finally { rmSync(d, { recursive: true, force: true }); }
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  const [a, ...r] = process.argv.slice(2);
  if (a === 'seguido') {
    const [programa, cual, bloque, segundos] = r, texto = grabacion(cual), bloques = +texto.split(/\s/, 4)[3], vueltas = Math.ceil(segundos * 375 / bloques), lista = [...tandas(texto)];
    for (let v = 1; v < vueltas; v++) lista.push(...otraVez(texto, v, bloques));
    let reloj;
    const kb = (pid) => +/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))[1];
    const x = await tocar(programa, lista, vueltas * bloques, { bloque: +bloque, cada: (c, hora, pid, pide) => {
      if (!c) { reloj = setInterval(() => pide('! cuentas'), 20000); return; }
      try { console.log(`${(hora / 375).toFixed(0)} s: ${kb(pid)} kB, ${c.piezas} piezas, ${c.memoria} del grafo, gasto ${c.gasto_mediana} ${c.gasto_999} ${c.gasto_peor}, tarde ${c.tarde} de ${c.bloques}`); } catch { /* ya se ha cerrado */ }
    } });
    clearInterval(reloj); console.log(JSON.stringify({ codigo: x.codigo, vueltas, mandadas: x.mandadas, de: lista.length, horasAtras: x.atras, avisos: [...new Set(x.avisos)].slice(0, 5), cuentas: x.cuentas }), x.mal.slice(0, 3000));
    process.exitCode = x.codigo || (x.avisos.length ? 1 : 0);
  } else {
    const [lector, cual = 'dos-voces', bloque = 256, como] = r, x = await comprobar(a, lector, grabacion(cual), { bloque: +bloque, como, ...(process.env.JACK_BLOQUE && { opciones: ['--salida', 'jack'] }) });
    const { codigo, mal, enteras, dif, segundos, retraso, atras, avisos, cuentas } = x, faltan = x.dice.filter(y => y.faltan).at(-1)?.faltan;
    console.log(JSON.stringify({ cual, bloque: +bloque, codigo, mal, segundos, tandas: x.mandadas, enteras, dif, retraso, atras, avisos: avisos.slice(0, 5), faltan, cuentas }));
    process.exitCode = codigo || (dif?.distintas || !enteras ? 1 : 0);
  }
}
