/**
 * Toque simple (utils/toqueSimple.js): la regla que despliega un panel del
 * mueble y la que lo vuelve a guardar. Un toque sin moverse y enseguida sí;
 * un mando, un arrastre, dos dedos, el botón derecho o un toque largo, no.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { crearDetectorToque, TOQUE_MAX_MOVIMIENTO_PX, TOQUE_MAX_DURACION_MS } from '../../src/assets/js/utils/toqueSimple.js';

const ev = (pointerId, clientX, clientY, timeStamp, extra = {}) => ({ pointerId, clientX, clientY, timeStamp, button: 0, target: 'fondo', ...extra });
const esControl = (t) => t === 'mando';

describe('toqueSimple', () => {
  it('bajar y subir en el sitio y enseguida es un toque', () => {
    const d = crearDetectorToque({ esControl });
    d.down(ev(1, 100, 100, 0));
    d.move(ev(1, 102, 101, 40));
    assert.equal(d.up(ev(1, 103, 101, 120)), true);
  });

  it('tocar un mando o un pin no cuenta', () => {
    const d = crearDetectorToque({ esControl });
    d.down(ev(1, 100, 100, 0, { target: 'mando' }));
    assert.equal(d.up(ev(1, 100, 100, 80)), false);
  });

  it('arrastrar, aunque se vuelva al sitio, no cuenta', () => {
    const d = crearDetectorToque({ esControl });
    d.down(ev(1, 100, 100, 0));
    d.move(ev(1, 100 + TOQUE_MAX_MOVIMIENTO_PX + 5, 100, 50));
    d.move(ev(1, 100, 100, 100));
    assert.equal(d.up(ev(1, 100, 100, 150)), false);
  });

  it('dos dedos (pellizcar para hacer zoom) no cuentan, ni al levantar el segundo', () => {
    const d = crearDetectorToque({ esControl });
    d.down(ev(1, 100, 100, 0));
    d.down(ev(2, 200, 100, 20));
    assert.equal(d.up(ev(2, 200, 100, 100)), false);
    assert.equal(d.up(ev(1, 100, 100, 110)), false);
    // y el gesto siguiente vuelve a valer
    d.down(ev(3, 50, 50, 500));
    assert.equal(d.up(ev(3, 50, 50, 560)), true);
  });

  it('un toque largo (el del menú contextual) no cuenta', () => {
    const d = crearDetectorToque({ esControl });
    d.down(ev(1, 100, 100, 0));
    assert.equal(d.up(ev(1, 100, 100, TOQUE_MAX_DURACION_MS + 50)), false);
  });

  it('el botón derecho o el central no cuentan', () => {
    const d = crearDetectorToque({ esControl });
    d.down(ev(1, 100, 100, 0, { button: 2 }));
    assert.equal(d.up(ev(1, 100, 100, 50, { button: 2 })), false);
    d.down(ev(1, 100, 100, 100, { button: 1 }));
    assert.equal(d.up(ev(1, 100, 100, 150, { button: 1 })), false);
  });

  it('cancelar (rueda, pointercancel) anula el toque en curso', () => {
    const d = crearDetectorToque({ esControl });
    d.down(ev(1, 100, 100, 0));
    assert.equal(d.activo, true);
    d.cancel();
    assert.equal(d.up(ev(1, 100, 100, 50)), false);
  });

  it('un pointerup sin pointerdown antes no cuenta', () => {
    const d = crearDetectorToque({ esControl });
    assert.equal(d.up(ev(1, 100, 100, 50)), false);
  });
});
