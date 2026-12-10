/**
 * La Microgramma negrita de la web, sin pistas de ajuste (hinting).
 *
 * Fija lo que se dio por bueno al ver que en Firefox los rótulos en negrita
 * (SYNTHI 100, OSCILLATOR, OUTPUT CH.…) salían con una letra de sustitución:
 * la consola decía «CFF: Failed validating CharStrings INDEX … rejected by
 * sanitizer». En el fichero original, la «ÿ» llevaba hstem/vstem después de
 * empezar a dibujar, cosa que el formato Type 2 no permite, y el validador de
 * Firefox (OTS) rechaza la fuente entera. Se reconstruyeron todas las letras
 * desde su contorno, sin pistas (mismas formas y anchos; solo desaparecen
 * puntos intermedios de rectas). Este test lee el WOFF2 y comprueba que
 * ninguna letra lleva operadores de pistas, así que no puede volver ese fallo.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FUENTE = path.join(ROOT, 'src/assets/fonts/MicrogrammaDBoldExtended.woff2');

const ETIQUETAS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm',
  'glyf', 'loca', 'prep', 'CFF '];

/** Tabla CFF de un WOFF2 (sin transformar, como manda el formato). */
function tablaCff(buf) {
  assert.equal(buf.toString('latin1', 0, 4), 'wOF2');
  const numTables = buf.readUInt16BE(12);
  const comprimido = buf.readUInt32BE(20);
  let p = 48;
  const base128 = () => { let v = 0; for (;;) { const b = buf[p++]; v = v * 128 + (b & 0x7f); if (!(b & 0x80)) return v; } };
  const tablas = [];
  for (let i = 0; i < numTables; i++) {
    const flags = buf[p++];
    let tag = ETIQUETAS[flags & 0x3f];
    if ((flags & 0x3f) === 63) { tag = buf.toString('latin1', p, p + 4); p += 4; }
    const largo = base128();
    const version = flags >> 6;
    const transformada = (tag === 'glyf' || tag === 'loca') ? version === 0 : version !== 0;
    tablas.push({ tag, largo: transformada ? base128() : largo });
  }
  const datos = brotliDecompressSync(buf.subarray(p, p + comprimido));
  let o = 0;
  for (const t of tablas) {
    if (t.tag === 'CFF ') return datos.subarray(o, o + t.largo);
    o += t.largo;
  }
  throw new Error('sin tabla CFF');
}

/** Elementos de un INDEX de CFF que empieza en p; devuelve [elementos, fin]. */
function index(cff, p) {
  const n = cff.readUInt16BE(p);
  if (n === 0) return [[], p + 2];
  const os = cff[p + 2];
  const off = (i) => cff.readUIntBE(p + 3 + i * os, os);
  const base = p + 3 + (n + 1) * os - 1;
  const els = [];
  for (let i = 0; i < n; i++) els.push(cff.subarray(base + off(i), base + off(i + 1)));
  return [els, base + off(n)];
}

/** Desplazamiento de CharStrings (operador 17) en el Top DICT. */
function charStringsOffset(dict) {
  const nums = [];
  for (let p = 0; p < dict.length;) {
    const b = dict[p];
    if (b === 28) { nums.push(dict.readInt16BE(p + 1)); p += 3; }
    else if (b === 29) { nums.push(dict.readInt32BE(p + 1)); p += 5; }
    else if (b === 30) { p++; while ((dict[p] & 0x0f) !== 0x0f && (dict[p] >> 4) !== 0x0f) p++; p++; nums.push(NaN); }
    else if (b >= 32 && b <= 246) { nums.push(b - 139); p++; }
    else if (b >= 247 && b <= 250) { nums.push((b - 247) * 256 + dict[p + 1] + 108); p += 2; }
    else if (b >= 251 && b <= 254) { nums.push(-(b - 251) * 256 - dict[p + 1] - 108); p += 2; }
    else { const op = b === 12 ? 1200 + dict[p + 1] : b; p += b === 12 ? 2 : 1; if (op === 17) return nums.at(-1); nums.length = 0; }
  }
  throw new Error('sin CharStrings');
}

// hstem, vstem, hstemhm, hintmask, cntrmask, vstemhm
const PISTAS = new Set([1, 3, 18, 19, 20, 23]);

/** Operadores de una charstring Type 2 sin pistas (no hay máscaras que saltar). */
function operadores(cs) {
  const ops = [];
  for (let p = 0; p < cs.length;) {
    const b = cs[p];
    if (b === 28) p += 3;
    else if (b >= 32 && b <= 246) p += 1;
    else if (b >= 247 && b <= 254) p += 2;
    else if (b === 255) p += 5;
    else if (b === 12) { ops.push(1200 + cs[p + 1]); p += 2; }
    else { ops.push(b); p += 1; if (PISTAS.has(b)) return ops; }
  }
  return ops;
}

describe('Microgramma negrita: la acepta el validador de Firefox', () => {
  const cff = tablaCff(readFileSync(FUENTE));
  const [, finNombres] = index(cff, cff[2]);
  const [[topDict]] = index(cff, finNombres);
  const [letras] = index(cff, charStringsOffset(topDict));

  it('tiene todas sus letras (232)', () => {
    assert.equal(letras.length, 232);
  });

  it('ninguna letra lleva pistas de ajuste (hstem, vstem, hintmask…)', () => {
    letras.forEach((cs, i) => {
      const conPistas = operadores(cs).filter(op => PISTAS.has(op));
      assert.deepEqual(conPistas, [], `la letra ${i} lleva pistas`);
    });
  });

  it('todas acaban en endchar', () => {
    letras.forEach((cs, i) => assert.equal(operadores(cs).at(-1), 14, `la letra ${i} no acaba en endchar`));
  });
});
