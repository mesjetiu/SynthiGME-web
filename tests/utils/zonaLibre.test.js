import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dentroDeLoLibre, margenesDeLaCamara, sitioDeMenu, zonaLibre } from '../../src/assets/js/utils/zonaLibre.js';

const deVerdad = globalThis.getComputedStyle;
globalThis.window ??= {};
globalThis.document ??= { documentElement: {} };
const camara = (margenes) => {
  globalThis.getComputedStyle = () => ({ getPropertyValue: (n) => margenes[n.replace('--libre-', '')] ?? '0px' });
};

describe('Lo que deja libre la cámara', () => {
  beforeEach(() => { window.innerWidth = 804; window.innerHeight = 360; });
  afterEach(() => { globalThis.getComputedStyle = deVerdad; });

  it('sin cámara es la ventana entera, también si el navegador no sabe de márgenes', () => {
    camara({});
    assert.deepEqual(zonaLibre(), { x: 0, y: 0, x1: 804, y1: 360, ancho: 804, alto: 360 });
    globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
    assert.deepEqual(margenesDeLaCamara(), { top: 0, right: 0, bottom: 0, left: 0 });
  });

  it('descuenta la franja por el lado en que esté', () => {
    camara({ left: '40px' });
    assert.deepEqual(zonaLibre(), { x: 40, y: 0, x1: 804, y1: 360, ancho: 764, alto: 360 });
    camara({ right: '40px' });
    assert.equal(zonaLibre().x1, 764);
  });

  it('lo que se arrastra no pasa debajo, y si no cabe enseña su principio', () => {
    camara({ left: '40px' });
    assert.deepEqual(dentroDeLoLibre(-20, -20, 300, 100), { x: 40, y: 0 });
    camara({ right: '40px' });
    assert.deepEqual(dentroDeLoLibre(700, 300, 300, 100), { x: 464, y: 260 });
    camara({ top: '40px' });
    assert.deepEqual(dentroDeLoLibre(0, 0, 900, 500, 8), { x: 8, y: 48 });
  });

  it('un menú se abre hacia el otro lado del dedo si por el suyo no cabe', () => {
    camara({ right: '40px' });
    assert.deepEqual(sitioDeMenu(100, 50, 150, 120, 8), { x: 100, y: 50 });
    assert.deepEqual(sitioDeMenu(700, 340, 150, 120, 8), { x: 550, y: 220 });
    assert.deepEqual(sitioDeMenu(803, 5, 150, 120, 8), { x: 606, y: 8 });
  });

  it('los márgenes que lee son los que declara la hoja de estilos', () => {
    const css = readFileSync(new URL('../../src/assets/css/main.css', import.meta.url), 'utf8');
    for (const l of ['top', 'right', 'bottom', 'left']) assert.match(css, new RegExp(`--libre-${l}: env\\(safe-area-inset-${l}, 0px\\)`));
  });
});
