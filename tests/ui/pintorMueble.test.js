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

  it('una pieza puede ir girada alrededor de un punto; la siguiente, derecha', () => {
    const lienzo = lienzoFalso();
    const puestos = [];
    const gl = lienzo.getContext();
    lienzo.getContext = () => new Proxy(gl, { get: (t, k) => (k === 'getUniformLocation' ? (_, n) => n
      : k === 'uniform4f' ? (...a) => { puestos.push(a); } : t[k]) });
    const pintor = crearPintorMueble(lienzo);
    pintor.subir('lamina', { width: 64, height: 64 });
    const p = { id: 'lamina', plano: 'frente', x: 0, y: 0, w: 10, h: 10, luz: 1, alfa: 1 };
    pintor.pintar({ origen: { x: 0, y: 0 }, planos, piezas: [{ ...p, giro: [0, 1, 30, 40] }, p, p] }, { s: 1, x: 0, y: 0, w: 764, h: 324, dpr: 1 });
    assert.deepEqual(puestos.filter(a => a[0] === 'uGiro').map(a => a.slice(1)), [[0, 1, 30, 40], [1, 0, 0, 0]]);
  });

  it('compone trozos en una textura suya, con la primera fila arriba; la reduce una vez, al final, y deja la pantalla como estaba', () => {
    const lienzo = lienzoFalso();
    const hecho = [];
    const gl = lienzo.getContext();
    lienzo.getContext = () => new Proxy(gl, { get: (t, k) => (k === 'getUniformLocation' ? (_, n) => n
      : /^(uniform|viewport|bindFramebuffer|generateMipmap|drawArrays|deleteFramebuffer|deleteTexture)/.test(k) ? (...a) => { hecho.push([k, ...a]); } : t[k]) });
    const pintor = crearPintorMueble(lienzo);
    pintor.subir('lamina', { width: 64, height: 64 });
    hecho.length = 0;
    const q = { de: 'lamina', x: 8, y: 16, ancho: 10, alto: 10, trozo: { x: 0, y: 0, w: 1, h: 1 } };
    assert.equal(pintor.componer('compuestos', { ancho: 80, alto: 40, escala: 2 }, [q, { ...q, de: 'no-está' }, q]), true);
    const de = (k) => hecho.filter(a => a[0] === k).map(a => a.slice(1));
    assert.equal(de('drawArrays').length, 2);
    assert.deepEqual(hecho.slice(-3).map(a => a[0]), ['bindFramebuffer', 'viewport', 'generateMipmap']);
    assert.deepEqual(de('viewport'), [[0, 0, 160, 80], [0, 0, 764, 324]]);
    assert.equal(de('bindFramebuffer').at(-1)[1], null);
    // Lo que hace el sombreador con una y de la web: la fila 0 abajo del todo del marco, que es la primera de la textura
    const [[, , vy, vs]] = de('uniform3f'), [[, , tam]] = de('uniform2f').filter(a => a[0] === 'uTam');
    assert.deepEqual([0, 40].map(y => -((vy + vs * y) * 2 / tam - 1)), [-1, 1]);
    pintor.borrar('compuestos');
    assert.equal(de('deleteFramebuffer').length, 1);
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

describe('Pintor del mueble: los mandos en relieve', () => {
  const vista = { s: 1, x: 0, y: 0, w: 764, h: 324, dpr: 1 };
  const pieza = { id: 'panel-output', plano: 'pupitre', x: 0, y: 0, w: 760, h: 760, luz: 1, alfa: 1 };
  const escena = (relieve) => ({ origen: { x: 0, y: 0 }, planos, alzado: [0.8, 0.0001], piezas: [{ ...pieza, relieve }, { ...pieza, id: 'reposabrazos', plano: 'frente' }] });

  /** Con números en los programas y búferes, los dibujos con lo que había puesto, y el contexto que se puede perder. */
  function montar({ falla = false } = {}) {
    const lienzo = lienzoFalso();
    const base = lienzo.getContext();
    const oyentes = {};
    const dibujos = [];
    const subidos = [];
    const uniformes = {};
    let n = 0;
    let programa = null;
    let bufer = null;
    let desde = null;
    const suyas = {
      createProgram: () => ({ programa: ++n }), createBuffer: () => ({ bufer: ++n }),
      useProgram: (p) => { programa = p; }, bindBuffer: (_, b) => { bufer = b; },
      vertexAttribPointer: (i) => { if (i === 0) desde = bufer; },
      bufferData: (_, datos) => { subidos.push(datos.length); },
      getUniformLocation: (_, nombre) => nombre, uniform2f: (u, ...v) => { uniformes[u] = v; },
      drawArrays: (modo, _, cuantos) => { dibujos.push({ modo, cuantos, programa, desde }); },
      getShaderParameter: () => !(falla && n > 2), getShaderInfoLog: () => 'no compila'
    };
    lienzo.getContext = () => new Proxy(base, { get: (t, k) => suyas[k] || t[k] });
    lienzo.addEventListener = (que, f) => { oyentes[que] = f; };
    const pintor = crearPintorMueble(lienzo);
    const subir = () => { for (const id of ['panel-output', 'reposabrazos']) pintor.subir(id, { width: 1520, height: 1520 }); };
    subir();
    return { pintor, dibujos, subidos, uniformes, subir, lanzar: (que) => oyentes[que]({ preventDefault() {} }) };
  }
  const modos = (d) => d.map(x => x.modo);

  it('van justo encima de su panel, y lo siguiente sale como siempre', () => {
    const { pintor, dibujos } = montar();
    pintor.ponerMandos({});
    pintor.pintar(escena(1), vista);
    assert.deepEqual(modos(dibujos), ['TRIANGLE_STRIP', 'TRIANGLES', 'TRIANGLE_STRIP']);
    assert.equal(dibujos[1].cuantos, 5802 * 3);
    assert.notEqual(dibujos[1].programa, dibujos[0].programa);
    assert.deepEqual([dibujos[2].programa, dibujos[2].desde], [dibujos[0].programa, dibujos[0].desde]);
  });

  it('plano, o sin saber aún cómo están, no se pintan', () => {
    const { pintor, dibujos } = montar();
    pintor.pintar(escena(1), vista);
    pintor.ponerMandos({});
    pintor.pintar(escena(0), vista);
    assert.deepEqual(modos(dibujos), Array(4).fill('TRIANGLE_STRIP'));
  });

  it('al aplanarse, la altura y todo lo que no está en el dibujo se van a 0 a la vez: no hay salto', () => {
    const { pintor, uniformes } = montar();
    pintor.ponerMandos({});
    const con = (r) => { pintor.pintar(escena(r), vista); return [...uniformes.uAlzado, ...uniformes.uQueda]; };
    assert.deepEqual(con(1), [0.8, 0.0001, 1, 1]);
    for (const v of con(1e-4)) assert.ok(v < 1e-3, `${v}`);
  });

  it('los triángulos se rehacen si algo se ha movido, y no si solo ha cambiado la imagen', () => {
    const { pintor, subidos } = montar();
    const antes = subidos.length;
    pintor.ponerMandos({ asa: [{ y: 600 }] });
    pintor.ponerMandos({ asa: [{ y: 600 }] });
    assert.equal(subidos.length, antes + 1);
    pintor.ponerMandos({ asa: [{ y: 610 }] });
    assert.equal(subidos.length, antes + 2);
  });

  it('si se pierde el contexto, al volver esperan a la textura nueva y vuelven a salir, aunque nada se haya movido', () => {
    const { pintor, dibujos, subir, lanzar } = montar();
    pintor.ponerMandos({});
    lanzar('webglcontextlost');
    pintor.ponerMandos({});
    lanzar('webglcontextrestored');
    subir();
    pintor.pintar(escena(1), vista);
    assert.deepEqual(modos(dibujos), ['TRIANGLE_STRIP', 'TRIANGLE_STRIP']);
    dibujos.length = 0;
    pintor.ponerMandos({});
    pintor.pintar(escena(1), vista);
    assert.deepEqual(modos(dibujos), ['TRIANGLE_STRIP', 'TRIANGLES', 'TRIANGLE_STRIP']);
  });

  it('si su sombreador no compila, lo dice y lo demás se pinta igual', () => {
    const dicho = [];
    const error = console.error;
    console.error = (...a) => dicho.push(a.join(' '));
    try {
      const { pintor, dibujos } = montar({ falla: true });
      pintor.ponerMandos({});
      pintor.pintar(escena(1), vista);
      assert.deepEqual(modos(dibujos), ['TRIANGLE_STRIP', 'TRIANGLE_STRIP']);
    } finally {
      console.error = error;
    }
    assert.match(dicho.join(), /sin relieve.*no compila/);
  });
});
