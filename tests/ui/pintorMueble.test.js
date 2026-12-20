/**
 * El pintor WebGL de la vista general (ui/pintorMueble.js): lo que le pregunta a la
 * tarjeta gráfica. Cada pregunta (getParameter) espera a todo lo que tenga en cola y para
 * la página entera; el contador (?contador=1) preguntaba en cada repaso y falseaba lo que
 * medía (design/zoom-general/ESTUDIO.md, «El tirón del arranque»).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { crearPintorMueble } from '../../src/assets/js/ui/pintorMueble.js';

const planos = { frente: [0, 1, 1, 0], pupitre: [0, 0.5, 1, 0.0001], suelo: [1800, 0, 1.2, 0.0002] };

/** Un WebGL que traga con todo y apunta a qué se le llama. */
function lienzoFalso() {
  const llamadas = [];
  const valores = { SAMPLES: 4, MAX_TEXTURE_SIZE: 8192, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 16, UNMASKED_RENDERER_WEBGL: 'ANGLE (ARM, Mali-G57 MC2, OpenGL ES 3.2)' };
  const extension = { MAX_TEXTURE_MAX_ANISOTROPY_EXT: 'MAX_TEXTURE_MAX_ANISOTROPY_EXT', UNMASKED_RENDERER_WEBGL: 'UNMASKED_RENDERER_WEBGL' };
  const gl = new Proxy({}, {
    get(_, k) {
      if (k === 'isContextLost') return () => false;
      if (/^[A-Z0-9_]+$/.test(k)) return k;
      return (...a) => {
        llamadas.push(k);
        if (k === 'getParameter') return valores[a[0]];
        if (k === 'getExtension') return extension;
        return k.startsWith('get') || k.startsWith('create') ? {} : undefined;
      };
    }
  });
  return { width: 764, height: 324, getContext: () => gl, addEventListener() {}, removeEventListener() {}, llamadas };
}

describe('Pintor del mueble: lo que le pregunta a la tarjeta', () => {
  it('cómo es, una vez al preparar; después, info() no le pregunta nada', () => {
    const lienzo = lienzoFalso();
    const pintor = crearPintorMueble(lienzo);
    lienzo.llamadas.length = 0;
    assert.equal(pintor.info(), 'WebGL2 · MSAA 4 · aniso 4 · 764×324 · ARM, Mali-G57 MC2, OpenGL ES 3.2');
    lienzo.width = 2292;
    assert.match(pintor.info(), /2292×324/);
    assert.deepEqual(lienzo.llamadas, []);
  });

  it('pintar un fotograma tampoco', () => {
    const lienzo = lienzoFalso();
    const pintor = crearPintorMueble(lienzo);
    lienzo.llamadas.length = 0;
    pintor.pintar({ origen: { x: 0, y: 0 }, planos, piezas: [] }, { s: 1, x: 0, y: 0, w: 764, h: 324, dpr: 1 });
    assert.ok(lienzo.llamadas.includes('clear'));
    assert.deepEqual(lienzo.llamadas.filter(l => /^get|^read|^finish|^check/.test(l)), []);
  });

  it('una pieza puede ser un trozo de su textura; la siguiente, entera otra vez', () => {
    const lienzo = lienzoFalso();
    const puestos = [];
    const gl = lienzo.getContext();
    lienzo.getContext = () => new Proxy(gl, { get: (t, k) => (k === 'getUniformLocation' ? (_, n) => n
      : k === 'uniform4f' ? (...a) => { puestos.push(a); } : t[k]) });
    const pintor = crearPintorMueble(lienzo);
    pintor.subir('panel-5', { width: 1520, height: 1520 });
    const p = { id: 'panel-5', plano: 'frente', x: 0, y: 0, w: 10, h: 10, luz: 1, alfa: 1 };
    const trozo = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 };
    pintor.pintar({ origen: { x: 0, y: 0 }, planos, piezas: [p, { ...p, trozo }, p] }, { s: 1, x: 0, y: 0, w: 764, h: 324, dpr: 1 });
    assert.deepEqual(puestos.filter(a => a[0] === 'uTrozo').map(a => a.slice(1)), [[0, 0, 1, 1], [0.1, 0.2, 0.3, 0.4], [0, 0, 1, 1]]);
  });

  it('cada pieza en su plano, y un mosaico se repite', () => {
    const lienzo = lienzoFalso();
    const puestos = [];
    const bordes = [];
    const gl = lienzo.getContext();
    lienzo.getContext = () => new Proxy(gl, { get: (t, k) => (k === 'getUniformLocation' ? (_, n) => n
      : k === 'uniform4f' ? (...a) => { puestos.push(a); }
        : k === 'texParameteri' ? (_, que, v) => { if (que.startsWith('TEXTURE_WRAP')) bordes.push(v); } : t[k]) });
    const pintor = crearPintorMueble(lienzo);
    pintor.subir('a', { width: 512, height: 512 }, { mosaico: true });
    pintor.subir('b', { width: 100, height: 30 });
    assert.deepEqual(bordes, ['REPEAT', 'REPEAT', 'CLAMP_TO_EDGE', 'CLAMP_TO_EDGE']);
    const p = { id: 'a', x: 0, y: 0, w: 10, h: 10, luz: 1, alfa: 1 };
    pintor.pintar({ origen: { x: 0, y: 0 }, planos, piezas: [{ ...p, plano: 'suelo' }, { ...p, plano: 'suelo' }, { ...p, plano: 'frente' }, { ...p, plano: 'pupitre' }] },
      { s: 1, x: 0, y: 0, w: 764, h: 324, dpr: 1 });
    assert.deepEqual(puestos.filter(a => a[0] === 'uPlano').map(a => a.slice(1)), [planos.suelo, planos.frente, planos.pupitre]);
  });

  it('la marca en su cola: no espera a nada, y dice que sí cuando la ha pasado (y sin contexto)', () => {
    const lienzo = lienzoFalso();
    const pintor = crearPintorMueble(lienzo);
    const gl = lienzo.getContext();
    let estado = 'UNSIGNALED';
    const conEstado = new Proxy(gl, { get: (t, k) => (k === 'getSyncParameter' ? () => estado : k === 'fenceSync' ? () => ({}) : t[k]) });
    lienzo.getContext = () => conEstado;
    const otro = crearPintorMueble(lienzo);
    lienzo.llamadas.length = 0;
    const pasada = otro.marcar();
    assert.deepEqual([pasada(), pasada()], [false, false]);
    assert.deepEqual(lienzo.llamadas.filter(l => /^finish|^clientWait|^read|^getParameter/.test(l)), [], 'sin parar la página');
    estado = 'SIGNALED';
    assert.equal(pasada(), true);
    assert.ok(lienzo.llamadas.includes('deleteSync'));
    assert.equal(pintor.marcar()(), true, 'si la tarjeta no da marca, no se espera');
  });

  it('un trozo va a la textura que ya hay, en su sitio y con sus reducciones; si no cabe, se dice', () => {
    const lienzo = lienzoFalso();
    const argumentos = [];
    const gl = lienzo.getContext();
    lienzo.getContext = () => new Proxy(gl, { get: (t, k) => (k === 'texSubImage2D' ? (...a) => { argumentos.push(a); } : t[k]) });
    const pintor = crearPintorMueble(lienzo);
    const foto = { width: 40, height: 30 };
    assert.equal(pintor.subirTrozo('panel-3', foto, 0, 0), false, 'sin textura no hay dónde');
    pintor.subir('panel-3', { width: 1520, height: 1520 });
    lienzo.llamadas.length = 0;
    assert.equal(pintor.subirTrozo('panel-3', foto, 100, 200), true);
    assert.deepEqual(argumentos.map(a => [a[1], a[2], a[3], a.at(-1)]), [[0, 100, 200, foto]]);
    assert.ok(lienzo.llamadas.includes('generateMipmap'), 'alejada enseñaría lo de antes');
    assert.ok(!lienzo.llamadas.some(l => /^create|^texImage/.test(l)), 'ni textura nueva ni entera');
    assert.throws(() => pintor.subirTrozo('panel-3', foto, 1500, 0), /no cabe/);
  });
});
