/**
 * La compilación de verdad, en una carpeta temporal: que salga, y que no falte ninguna imagen de
 * las que piden los estilos. Con la sala del mueble (JPG y PNG en main.css) solo fallaba al publicar.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('La compilación', () => {
  let salida;
  before(() => {
    salida = mkdtempSync(path.join(tmpdir(), 'synthigme-build-'));
    execFileSync(process.execPath, ['scripts/build.mjs', `--outdir=${salida}`], { cwd: ROOT, stdio: 'pipe' });
  });
  after(() => rmSync(salida, { recursive: true, force: true }));

  it('los estilos encuentran todas sus imágenes y letras', () => {
    const css = path.join(salida, 'assets/css/main.css');
    const urls = [...readFileSync(css, 'utf8').matchAll(/url\(["']?(?!data:|#)([^"')]+)/g)].map(m => m[1]);
    for (const que of ['sala_pared.jpg', 'sala_luz.png', 'panel7_asa.svg', '.woff2']) {
      assert.ok(urls.some(u => u.endsWith(que)), `main.css pide ${que}`);
    }
    assert.deepEqual(urls.filter(u => !existsSync(path.resolve(path.dirname(css), u))), []);
  });

  it('la sala, para el lienzo, en su sitio', () => {
    for (const f of ['sala_pared.jpg', 'sala_luz.png', 'sala_moqueta.jpg', 'sala_suelo.png', 'sala_sombra.png', 'sala_genelec.webp']) {
      assert.ok(existsSync(path.join(salida, 'assets/panels', f)), f);
    }
  });
});
