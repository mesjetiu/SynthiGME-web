import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEMOS, textoDe } from '../../src/assets/js/demos/catalogo.js';
import { leerSesion } from '../../src/assets/js/sesion/fichero.js';
import { numerosDe } from '../../src/assets/js/tutoriales/filas.js';
import { textoDeLaDemo } from '../../design/demos/hacer.mjs';

for (const { id, partes, segundos } of DEMOS) {
  test(`la demo ${id} es una sesión entera, y la que escribe su guion`, async () => {
    const texto = await readFile(new URL(`../../src/assets/demos/${id}.sesion.json`, import.meta.url), 'utf8');
    assert.equal(texto, await textoDeLaDemo(id), 'node design/demos/hacer.mjs');
    const s = leerSesion(texto);
    assert.equal(s.demo, id);
    assert.equal(Math.round(s.duracion / 1000), segundos);
    const parte = s.claves.indexOf('parte');
    assert.deepEqual(s.eventos.filter(e => e[1] === parte).map(e => e[2]), Array.from({ length: partes }, (_, i) => i + 1));
    for (const clave of s.claves) {
      const pin = /^(audio|control)\/(\d+)\/(\d+)$/.exec(clave);
      if (pin) assert.ok(numerosDe(pin[1], +pin[2], +pin[3]), clave);
    }
  });
}

test('cada demo dice qué es y qué se oye en cada parte, en los siete idiomas', async () => {
  for (const idioma of ['en', 'es', 'fr', 'de', 'it', 'pt', 'cs']) {
    const { default: textos } = await import(`../../src/assets/js/i18n/locales/${idioma}.js`);
    for (const { id, partes } of DEMOS) {
      for (const que of ['name', 'hear', ...Array.from({ length: partes }, (_, i) => i + 1)]) assert.ok(textos[textoDe(id, que)], `${idioma} ${id} ${que}`);
    }
  }
});
