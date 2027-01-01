/** La tanda del móvil para «lo que hacen los cables»: cuándo se cumple la regla, y que las dos versiones que se comparan solo cambien en lo de los cables. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { dispersion, elige, informe, regla } from '../../design/rotulos/cables_en_movil.mjs';

const pasadas = (huecos, fps = 58, cadencia = 60) => huecos.map(h => ({ segundos: 20, huecos: h, huecosQuieto: h, huecosGirando: 0, mudo: 101 * h, fps, cadencia, fpsQuieto: 0 }));
const SIN = [2, 5, 1, 2, 5, 1, 2, 3];

describe('la regla para que salga encendido', () => {
  it('se cumple si los huecos de más caben en la dispersión de sin ello', () => {
    assert.equal(dispersion([1, 2, 3, 4, 5]), 2);
    assert.equal(regla(pasadas(SIN), pasadas([2, 3, 1, 4, 2, 1, 3, 2])).cumple, 'sí');
    assert.equal(regla(pasadas([0, 0, 0, 0, 0, 0, 0, 0]), pasadas([0, 0, 0, 1, 0, 0, 0, 0])).cumple, 'sí');
  });

  it('no se cumple con lo que se vio la primera vez', () => {
    const r = regla(pasadas(SIN), pasadas([5, 6, 5, 8, 8, 6, 7, 5]));
    assert.deepEqual([r.cumple, r.huecos, r.fotogramas], ['no', 'no', 'sí']);
    assert.equal(regla(pasadas(SIN), pasadas(SIN, 31, 30)).cumple, 'no');
  });

  it('no se sabe si la mediana y la media no dicen lo mismo, o si «sin» baila tanto que cabría cualquier cosa', () => {
    assert.equal(regla(pasadas([0, 0, 0, 0, 0, 0, 0, 0]), pasadas([0, 0, 0, 0, 0, 9, 9, 9])).cumple, 'no se sabe');
    assert.equal(regla(pasadas([0, 9, 0, 9, 0, 9, 0, 9]), pasadas([0, 9, 0, 9, 0, 9, 0, 9])).cumple, 'no se sabe');
  });

  it('los fotogramas solo obligan en la cuenta en que sin ello se llega a 50', () => {
    // Con tropiezos no se llega a 50 contados, pero el paso corriente es de 60: con ello ha de seguir siéndolo
    assert.equal(regla(pasadas(SIN, 45, 60), pasadas(SIN, 40, 60)).cumple, 'sí');
    assert.equal(regla(pasadas(SIN, 45, 60), pasadas(SIN, 29, 30)).cumple, 'no');
    assert.equal(regla(pasadas(SIN, 30, 30), pasadas(SIN, 29, 30)).obliga, false);
  });

  it('con menos de ocho pasadas no se dice', () => {
    assert.doesNotMatch(informe({ sin: pasadas(SIN), antes: pasadas(SIN), ahora: pasadas(SIN.slice(1)) }), /LA REGLA/);
    assert.match(informe({ sin: pasadas(SIN), antes: pasadas(SIN), ahora: pasadas(SIN) }), /AHORA: SE CUMPLE LA REGLA[\s\S]*no se ha repetido/);
    assert.equal(informe({ sin: [], antes: [], ahora: [] }), 'Ni una pasada.');
  });
});

describe('las dos versiones a la vez', () => {
  it('solo si cambian en el fichero de los cables y dan las mismas funciones', () => {
    const d = mkdtempSync(path.join(tmpdir(), 'cables-')), pon = (v, f, t) => { mkdirSync(path.dirname(path.join(d, v, f)), { recursive: true }); writeFileSync(path.join(d, v, f), t); };
    const R = 'assets/js/ui/rotuloConCables.js', las = () => elige(path.join(d, 'a'), path.join(d, 'b'));
    try {
      for (const v of ['a', 'b']) { pon(v, 'index.html', 'x'); pon(v, R, `export function seguir() {} // ${v}\n`); }
      assert.match(las(), /export const seguir = \(\.\.\.a\) => cual\(\)\.seguir\(\.\.\.a\)/);
      pon('b', R, 'export function seguir() {}\nexport const OTRA = 1;\n'); assert.throws(las, /no da lo mismo/);
      pon('b', R, 'export function seguir() {} // b\n'); pon('b', 'index.html', 'y'); assert.throws(las, /cambian en: .*index\.html/);
      pon('b', 'index.html', 'x'); pon('b', R, 'export function seguir() {} // a\n'); assert.throws(las, /cambian en: nada/);
    } finally { rmSync(d, { recursive: true }); }
  });
});
