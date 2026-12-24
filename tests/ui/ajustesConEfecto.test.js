/**
 * Un interruptor de Ajustes que no hace nada no se queda. Ajustes avisa de sus
 * cambios con sucesos «synth:…»: alguien, fuera de Ajustes, tiene que atenderlos.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const RAIZ = new URL('../../src/assets/js/', import.meta.url);
const ficheros = readdirSync(RAIZ, { recursive: true }).filter((f) => f.endsWith('.js'));
const leer = (f) => readFileSync(new URL(f, RAIZ), 'utf8');

// Estos no se atienden al cambiar, pero quien los necesita los lee al usarlos
const SE_LEEN_AL_USARLOS = {
  'synth:telemetryEnabledChange': 'utils/telemetry.js'       // al enviar
};

it('todo cambio que anuncia Ajustes lo atiende alguien', () => {
  const esDeAjustes = (f) => f.endsWith('settingsModal.js') || /ui[/\\]ajustes[/\\]/.test(f);
  const ajustes = ficheros.filter(esDeAjustes).map(leer).join('\n');
  const sucesos = [...new Set([...ajustes.matchAll(/(?:new CustomEvent|avisar)\('(synth:[^']+)'/g)].map((m) => m[1]))];
  assert.ok(sucesos.length > 5, `sucesos encontrados: ${sucesos}`);
  const resto = ficheros.filter((f) => !esDeAjustes(f)).map(leer).join('\n');
  const sordos = sucesos.filter((s) => !(s in SE_LEEN_AL_USARLOS) && !new RegExp(`addEventListener\\(\\s*'${s}'`).test(resto));
  assert.deepEqual(sordos, []);
});
