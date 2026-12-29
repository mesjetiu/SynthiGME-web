/** Los avisos de antes de que cargue la página (electron/avisosDeArranque.cjs): en el último idioma, o en español. */
import { it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import es from '../../src/assets/js/i18n/locales/es.js';
import cs from '../../src/assets/js/i18n/locales/cs.js';

const { AvisosDeArranque, EN_ESPANOL } = createRequire(import.meta.url)('../../electron/avisosDeArranque.cjs');
let carpeta, fichero;
beforeEach(() => { carpeta = mkdtempSync(join(tmpdir(), 'synthi-avisos-')); fichero = join(carpeta, 'avisos.json'); });
afterEach(() => rmSync(carpeta, { recursive: true, force: true }));
const puerto = () => new AvisosDeArranque(fichero).texto('startup.portInUse', { port: 49371 });

it('sin saber el idioma, o con el fichero roto, en español, y como en la web', () => {
  for (const [clave, texto] of Object.entries(EN_ESPANOL)) assert.equal(texto, es[clave]);
  assert.match(puerto(), /^Synthi GME no puede abrirse: ya hay otro abierto.* 49371\./);
  for (const basura of ['{"a', 'null', '{"startup.portInUse":3}']) {
    writeFileSync(fichero, basura);
    assert.match(puerto(), /ya hay otro abierto/);
  }
});

it('con el idioma de la última vez, y solo apunta los suyos', () => {
  new AvisosDeArranque(fichero).guardar(cs);
  assert.match(puerto(), /už je otevřené.* 49371 /);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(fichero, 'utf8'))), Object.keys(EN_ESPANOL));
});
