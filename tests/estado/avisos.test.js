/** Los avisos de «Cómo está el Synthi», y que el informe no lleve nada de nadie. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { avisosDe, informeDe, limpiar, navegadorDe, salidasSinCanal } from '../../src/assets/js/estado/avisos.js';

const BIEN = { encendido: true, dsp: true, audio: 'running', sinSalida: false, mudo: false, otraTarjeta: false, tomasCaidas: false, sinCanal: [], errores: [] };
const ids = (cambios) => avisosDe({ ...BIEN, ...cambios }).map(a => a.id);

describe('los avisos', () => {
  it('todo bien es que no haya ninguno', () => assert.deepEqual(ids({}), []));
  it('de por qué está parado, solo la primera causa', () => {
    assert.deepEqual(ids({ encendido: false, audio: 'suspended', sinSalida: true }), ['off']);
    assert.deepEqual(ids({ dsp: false, audio: 'suspended' }), ['dsp']);
    assert.deepEqual(ids({ audio: 'suspended', sinSalida: true }), ['noOutput']);
    assert.deepEqual(ids({ audio: null }), ['stopped']);
    assert.deepEqual(ids({ audio: 'interrupted' }), ['stopped']);
  });
  it('lo demás se suma, y lo que calla va primero', () => {
    assert.deepEqual(ids({ mudo: true, otraTarjeta: true, tomasCaidas: true, sinCanal: [3], errores: [{ ts: 1 }] }),
      ['muted', 'multichannel', 'otherCard', 'fewChannels', 'errors']);
  });
  it('las salidas que van a canales que no hay', () => {
    assert.deepEqual(salidasSinCanal([[true, false], [false, false, true], null, [true, true, false, true]], 2), [2, 4]);
    assert.deepEqual(salidasSinCanal(null, 2), []);
  });
  it('cada aviso tiene su texto', () => {
    const textos = readFileSync(new URL('../../src/assets/js/i18n/translations.yaml', import.meta.url), 'utf8');
    for (const id of ['ok', 'off', 'dsp', 'noOutput', 'stopped', 'muted', 'multichannel', 'otherCard', 'fewChannels', 'errors']) {
      assert.ok(textos.includes(`\nestado.av.${id}:\n`), id);
    }
  });
});

describe('el informe', () => {
  it('quita de un error lo que pueda ser de alguien', () => {
    for (const [sucio, limpio] of [
      ['no such file /home/ana/Musica/boda.json', 'no such file [ruta]'],
      ['C:\\Users\\Ana\\x.json falla', '[ruta] falla'],
      ['Unexpected token \'h\', "hola ana, qu"... is not valid JSON', "Unexpected token 'h', […]... is not valid JSON"],
      ['no abre "ana.patch.json"', 'no abre […]'],
      ['falla https://ejemplo.org/a?quien=ana', 'falla [dirección]'],
      ['escribe a ana@ejemplo.org', 'escribe a [correo]'],
      ['en 192.168.1.20 con 0123456789abcdef0123', 'en […] con […]'],
      ["Cannot read properties of undefined (reading 'gain')", "Cannot read properties of undefined (reading 'gain')"],
      ['file:///opt/Ana/app/assets/js/app.js:12:3', 'app.js:12:3']
    ]) assert.equal(limpiar(sucio), limpio);
  });
  it('del navegador, el nombre y el número', () => {
    assert.equal(navegadorDe('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'), 'Chrome 143, Linux');
    assert.equal(navegadorDe('Mozilla/5.0 (Linux; Android 15; ABC123) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36'), 'Chrome 143, Android');
    assert.equal(navegadorDe('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari 18, iOS');
  });
  it('lleva los avisos y los últimos errores, ya limpios', () => {
    const errores = Array.from({ length: 7 }, (_, i) => ({ ts: 1000 * i, message: `fallo ${i} en /home/ana/x/y.js`, source: 'https://sitio.org/ana/app.js', line: 9 }));
    const texto = informeDe({ ...BIEN, mudo: true, errores, version: '1', donde: 'web', ua: '', pantalla: '1×1', idioma: 'es', canales: 2, latencia: 'playback',
      desde: 0, ahora: 9000, clavijas: 1, modulos: [{ id: 'osc/1', estado: 'marcha' }, { id: 'lp/1', estado: 'duerme' }] });
    assert.match(texto, /Avisos: muted, errors \(7\)/);
    assert.match(texto, /En marcha: osc\/1\n/);
    assert.match(texto, /- hace 3 s: fallo 6 en \[ruta\] \[app\.js:9\]/);
    assert.doesNotMatch(texto, /\bana\b|fallo 1 /);
  });
});
