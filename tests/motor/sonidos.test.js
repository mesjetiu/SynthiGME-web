// El plan de pruebas (MOTOR-NATIVO.md) con tres sonidos enteros, «viento», «batalla» y «secuencia», tocados por el motor en C++ con las órdenes de la web: no se rompe, no
// chasquea, suena lo que tiene que sonar segundo a segundo, con otros dados en los ruidos también, y aguanta a un mono que lo toca todo al azar y lo deja como estaba.
// Las pasadas largas: SEMILLAS=50 node --test tests/motor/sonidos.test.js, y con ASAN=1 para mirar además la memoria
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { grabacion } from '../../motor/apunta/grabacion.js';
import { azar } from './azar.mjs';

const { SEMILLAS = 3, ASAN, CUENTA } = process.env, N = 128, FS = 48000;
const salta = spawnSync('g++', ['--version']).status !== 0 ? 'no hay g++ en este ordenador' : false;

/** Lo que da la web, en dB de nivel, en cada segundo desde el primero entero, por canal: de una pasada suya en Chromium (motor/apunta/grabar.mjs). `margen`: lo que
 * cambian al tirar otros dados, y algo más. Con los dados de la web, 1 dB.
 * `pico`: más de eso no lo ha dado ninguna. `golpes`: los bloques en que la onda de la web ya se dobla de golpe, los de una envolvente con el ataque a cero sobre silencio; con otros
 * dados no se sabe cuáles son, y los chasquidos solo se miran con los suyos. `cuantos`: esos golpes, contados, por canal; los del secuenciador no caen siempre en el mismo bloque,
 * que su reloj nace con otra fase cada vez */
const SUENAN = {
  viento: { pico: 0.5, margen: 2, niveles: [[-17.8, -18, -18.4, -18.5, -21.6, -21.2, -25.4, -24.7, -23.9, -23.7, -22.8, -21.7, -22.8, -23.9, -24.1, -24.3, -24.6], [-16.4, -16.4, -16.6, -17.3, -18.3, -19.7, -19.7, -19.5, -19.4, -18.8, -17.5, -16.2, -17, -17.6, -17.7, -17.9, -18.2]] },
  batalla: { pico: 1, margen: 7, niveles: [[-23.9, -25.8, -34.8, -31.4, -32.4, -35.4, -35.3, -59.9, -92.5, -36.8, -40.3, -38.3, -42.8, -44.2, -38.4, -36.8, -36.7], [-24.2, -26.5, -29.7, -37.4, -30.6, -34.6, -35.2, -53.3, -86.1, -33.6, -37.6, -36.8, -39.8, -46.8, -40.8, -39, -38.5]], golpes: [[666, 701, 1499, 3976, 3977, 4360, 4361, 4578, 4579, 4793, 5005, 5006, 5223, 5442, 5489, 5670, 6107, 6108, 6536], [383, 666, 701, 1050, 1499, 3976, 3977, 4358, 4360, 4361, 4578, 4579, 5005, 5223, 5442, 5489, 6107, 6108, 6536]] },
  secuencia: { pico: 1, margen: 1, cuantos: [5, 3], niveles: [[-14.8, -15.7, -14.2, -14.2, -18.8, -18.8, -14.1, -14.4, -14.1, -16.4, -16.7, -17.2, -14.5, -14.4, -15.4, -18.2, -17.6], [-12.3, -13.2, -11.8, -11.7, -16.2, -16.3, -11.7, -11.8, -11.6, -14.1, -14.5, -14.9, -12, -11.9, -13.3, -19.9, -20.7]] }
};

/** Un segundo por debajo de esto en la web es silencio, con un resto que depende de los dados: no se compara */
const CALLADO = -80;
const nivel = (x) => 10 * Math.log10(x.reduce((s, v) => s + v * v, 0) / x.length + 1e-20), segundo = (x, s) => x.subarray(s * FS, (s + 1) * FS);
/** Los chasquidos: muestras donde la onda se dobla de golpe (la segunda diferencia) más de `veces` lo que se dobla en las de antes y en las de después, de la 4 a la 60. Un golpe
 * de la envolvente no lo es: lo de detrás se dobla igual. De cada bloque, el peor: [bloque, veces] */
function chasquidos(x, veces) {
  const L = x.length, d = new Float32Array(L), peor = new Map();
  for (let i = 2; i < L; i++) d[i - 1] = Math.abs(x[i] - 2 * x[i - 1] + x[i - 2]);
  const cabe = (i, tope) => { let m = 1e-4; for (let k = 4; k <= 60 && m < tope; k++) m = Math.max(m, d[i - k], d[i + k]); return m; };
  for (let i = 60; i < L - 60; i++) { if (d[i] <= veces * 1e-4) continue; const c = cabe(i, d[i] / veces); if (d[i] > veces * c) { const b = i >> 7; peor.set(b, Math.max(peor.get(b) ?? 0, d[i] / c)); } }
  return [...peor];
}
/** Los bloques en que entra una orden, y los dos de detrás */
const conOrden = (texto) => new Set([...texto.matchAll(/^@ (\d+)$/gm)].flatMap(([, b]) => [+b, +b + 1, +b + 2]));

/** Las órdenes con un mono por encima, de los 3 a los 12 s: parámetros, envolventes, teclas y cables. Lo que toca y quita, al final, como estaba. */
function mono(texto, semilla, topes) {
  const r = azar(semilla), entre = (a, b) => a + (b - a) * r(), uno = (x) => x[Math.floor(r() * x.length)], DE = 3 * FS / N, A = 12 * FS / N;
  const modulo = new Map([...texto.matchAll(/^n (\d+) worklet (\S+)/gm)].map(m => [m[1], m[2]])), tandas = [];
  for (const l of texto.split('\n').slice(1)) if (l[0] === '@') tandas.push([+l.slice(2), []]); else if (l) tandas.at(-1)[1].push(l);
  const ahora = new Map(), cables = new Set(), luego = new Set();
  for (const [b, ls] of tandas) for (const l of ls) {
    const [que, a, k, v] = l.split(' ');
    if (b <= A) {
      if (que === 'p' || (que === 'e' && v !== undefined && k !== 'cancelScheduledValues')) { const t = topes.get(`${modulo.get(a.split('.')[0])}.${a.split('.')[1]}`); if (t) ahora.set(a, { como: (x) => `p ${a} ${x}`, vale: que === 'p' ? k : v, tope: t }); }
      if (que === 'm' && modulo.get(a) === 'envelope-shaper' && v?.startsWith('value=') && k.startsWith('type="set')) ahora.set(`${a} ${k}`, { como: (x) => `m ${a} ${k} value=${x}`, vale: v.slice(6), tope: k.includes('Mode') ? null : [0, 10] });
    }
    if (que === '+') { if (b <= DE) cables.add(l.slice(2)); else luego.add(l.slice(2)); }
    if (que === '-') { if (b <= DE) cables.delete(l.slice(2)); else luego.add(l.slice(2)); }
  }
  const quietos = [...cables].filter(c => !luego.has(c)), nacidos = new Set(tandas.filter(([b]) => b <= DE).flatMap(([, ls]) => ls.filter(l => l[0] === 'n').map(l => l.split(' ')[1]))), teclas = [...modulo].filter(([id, m]) => m === 'keyboard' && nacidos.has(id)).map(([id]) => id), mete = [], tocados = new Set(), sueltos = new Map();
  const pon = (b, l) => mete.push([Math.round(b), [l]]);
  for (let b = DE; b < A - 200; b += entre(0, 12)) {
    const que = r();
    if (que < 0.7) { const k = uno([...ahora.keys()]), { como, tope } = ahora.get(k), x = !tope ? Math.floor(r() * 5) : r() < 0.2 ? uno(tope) : tope[0] > 0 && tope[1] / tope[0] > 1e3 ? tope[0] * (tope[1] / tope[0]) ** r() : entre(...tope); tocados.add(k); pon(b, como(x)); }
    else if (que < 0.85 && teclas.length) { const id = uno(teclas), n = Math.floor(entre(36, 97)); pon(b, `m ${id} type="noteOn" note=${n} velocity=${Math.ceil(r() * 127)}`); pon(b + entre(1, 190), `m ${id} type="noteOff" note=${n}`); }
    else { const c = uno(quietos); if ((sueltos.get(c) ?? 0) < b) { const vuelve = b + entre(1, 190); sueltos.set(c, vuelve + 1); pon(b, `- ${c}`); pon(vuelve, `+ ${c}`); } }
  }
  for (const k of tocados) { const { como, vale } = ahora.get(k); pon(A, como(vale)); }
  return [texto.split('\n')[0], ...[...tandas, ...mete].map((t, i) => [...t, i]).sort((a, b) => a[0] - b[0] || a[2] - b[2]).flatMap(([b, ls]) => [`@ ${b}`, ...ls])].join('\n');
}

describe('tres sonidos enteros por el motor, contra el plan de pruebas', { skip: salta }, () => {
  let carpeta; const topes = new Map(), programa = ASAN ? 'lector-asan' : 'lector';
  before(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'synthi-sonidos-'));
    for (const que of [programa, 'modulos']) { const { status, stderr } = spawnSync('bash', [new URL('../../motor/compilar.sh', import.meta.url).pathname, que, carpeta], { encoding: 'utf8' }); assert.equal(status, 0, stderr); }
    for (const l of spawnSync(join(carpeta, 'modulos'), ['fichas'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean)) { const [m, p, , min, max] = l.split('\t'); topes.set(`${m}.${p}`, [+min, +max]); }
  });
  after(() => rmSync(carpeta, { recursive: true, force: true }));
  /** Los dos canales. Aquí ya se mira que no haya orden que no entienda, ni muestra rota, ni nada por encima de `pico` */
  const toca = (texto, dados, pico, quien) => {
    const f = join(carpeta, 'ordenes.txt'), sale = join(carpeta, 'sale.f32'); writeFileSync(f, texto);
    const { status, stderr } = spawnSync(join(carpeta, programa), [f, sale, '0', String(dados)], { encoding: 'utf8' });
    assert.deepEqual([status, stderr], [0, ''], quien);
    const b = readFileSync(sale), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), canales = [x.subarray(0, x.length / 2), x.subarray(x.length / 2)];
    canales.forEach((c, k) => { let alto = 0; for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (!(v < Infinity)) assert.fail(`${quien}: canal ${k}, muestra ${i}: ${c[i]}`); if (v > alto) alto = v; } assert.ok(alto <= pico, `${quien}: canal ${k}, pico de ${alto}`); });
    return canales;
  };

  for (const [cual, { pico, margen, niveles, golpes, cuantos }] of Object.entries(SUENAN)) {
    it(`${cual}: con ${SEMILLAS} tiradas de dados, ni se rompe, ni chasquea, ni se queda mudo, y cada segundo suena a su nivel`, () => {
      const texto = grabacion(cual), ordenes = conOrden(texto); let peor = 0, salto = 0, suyo = 0;
      for (let dados = 0; dados < SEMILLAS; dados++) toca(texto, dados, pico, `dados ${dados}`).forEach((c, k) => {
        const cabe = dados ? margen : 1;
        niveles[k].forEach((dB, i) => { if (dB < CALLADO) return; const va = nivel(segundo(c, i + 1)); peor = Math.max(peor, Math.abs(va - dB)); assert.ok(Math.abs(va - dB) < cabe, `dados ${dados}, canal ${k}, segundo ${i + 1}: ${va.toFixed(1)} dB, y la web, ${dB}`); });
        if (golpes && dados) return;
        if (cuantos) { const hay = chasquidos(c, 2).filter(([b]) => !ordenes.has(b)).length; if (CUENTA) console.log(`${cual}, canal ${k}: ${hay} golpes`); assert.ok(hay <= cuantos[k], `canal ${k}: ${hay} golpes, y en la web ${cuantos[k]}`); return; }
        for (const [b, v] of chasquidos(c, 1.5)) if (golpes?.[k].includes(b)) continue; else if (ordenes.has(b)) suyo = Math.max(suyo, v); else { salto = Math.max(salto, v); assert.ok(v < 2, `dados ${dados}, canal ${k}: un chasquido en el bloque ${b}, sin orden ninguna, de ${v.toFixed(1)} veces lo de al lado`); }
      });
      if (CUENTA) console.log(`${cual}: de la web, ${peor.toFixed(1)} dB por segundo como mucho; doblez sin orden, ${salto.toFixed(2)}, y con orden, ${suyo.toFixed(2)}`);
    });
    it(`${cual}: con un mono de los 3 a los 12 s, ni se rompe ni se dispara, y al dejarlo como estaba vuelve a sonar igual`, () => {
      const texto = grabacion(cual); let peor = 0, alto = 0;
      const limpio = toca(texto, 0, pico, 'sin mono').map(c => nivel(c.subarray(13 * FS)));
      for (let n = 1; n <= SEMILLAS; n++) toca(mono(texto, n, topes), n, 4, `mono ${n}`).forEach((c, k) => {
        const va = nivel(c.subarray(13 * FS)); peor = Math.max(peor, Math.abs(va - limpio[k])); alto = c.reduce((m, v) => Math.max(m, Math.abs(v)), alto);
        assert.ok(Math.abs(va - limpio[k]) < margen, `mono ${n}, canal ${k}: acaba a ${va.toFixed(1)} dB, y sin mono, a ${limpio[k].toFixed(1)}`);
      });
      if (CUENTA) console.log(`${cual}: tras el mono, a ${peor.toFixed(1)} dB como mucho; su pico, ${alto.toFixed(2)}`);
    });
    it(`${cual}: un chasquido metido se ve, y un segundo mudo también`, () => {
      const c = toca(grabacion(cual), 0, pico, 'sin mono')[0], b = 3003; assert.equal(chasquidos(c, 2).some(([x]) => x === b), false);
      c[b * N + 50] += 0.1; assert.ok(chasquidos(c, 2).some(([x]) => x === b)); assert.ok(nivel(segundo(c, 5).map(() => 0)) < niveles[0][4] - margen);
    });
  }
});
