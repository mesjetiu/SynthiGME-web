/** La sala vista desde la aplicación (sala/sala.js): entrar, salir y qué se avisa. */
import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';

const almacen = new Map();
global.localStorage = { getItem: k => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, v), removeItem: k => almacen.delete(k) };
global.document = { dispatchEvent() {}, addEventListener() {} };

const { Sala, normalizarSala, proponerSala, MS_SIN_SENAL, MS_SIN_NADIE } = await import('../../src/assets/js/sala/sala.js');
const { PROTOCOLO } = await import('../../src/assets/js/sala/sesion.js');

const APP = { engine: {}, _oscillatorUIs: {}, largeMatrixAudio: null, largeMatrixControl: null };

function transporte() {
  const t = { senalViva: true, fuera: 0, enviados: [], entrar(avisos) { Object.assign(t, avisos); }, async salir() { t.fuera++; }, enviar: (m) => t.enviados.push(m), senal: () => t.senalViva };
  return t;
}
const hola = (p = PROTOCOLO) => ({ t: 'hola', p, id: 'zz', nombre: 'Otro', raiz: { peso: 0, id: 'zz' }, edad: 1, h: 0 });

describe('Quien no usa la sala no la paga', () => {
  it('solo transporteWebrtc.js importa Trystero, y nadie lo importa a él de forma que se empaquete', async () => {
    const { readdir, readFile } = await import('node:fs/promises');
    const raiz = new URL('../../src/assets/js/', import.meta.url);
    const culpables = [];
    for (const f of await readdir(raiz, { recursive: true })) {
      if (!f.endsWith('.js') || f === 'sala/transporteWebrtc.js' || f.startsWith('i18n')) continue;
      const codigo = await readFile(new URL(f, raiz), 'utf8');
      if (/(from|import)\s*\(?\s*['"][^'"]*(trystero|transporteWebrtc)/.test(codigo)) culpables.push(f);
    }
    assert.deepEqual(culpables, []);
  });
});

describe('Nombre de la sala', () => {
  it('es el mismo lo escriba como lo escriba cada aparato', () => {
    for (const n of ['Música Catedral', ' musica  catedral ', 'MUSICA-CATEDRAL', 'música_catedral']) assert.equal(normalizarSala(n), 'musica-catedral');
    for (const n of ['', '  ', '--', null, undefined]) assert.equal(normalizarSala(n), '');
    assert.equal(normalizarSala('x'.repeat(99)).length, 32);
  });
  it('el que se propone ya está normalizado', () => {
    const n = proponerSala();
    assert.match(n, /^synthi-\d{4}$/);
    assert.equal(normalizarSala(n), n);
  });
});

describe('Entrar en una sala', () => {
  let ahora, t, sala;
  beforeEach(() => {
    almacen.clear();
    ahora = 1000;
    mock.method(performance, 'now', () => ahora);
    mock.timers.enable({ apis: ['setInterval'] });
    t = transporte();
    sala = new Sala(APP, { cargar: async () => t });
  });
  afterEach(async () => { await sala.salir(); mock.timers.reset(); mock.restoreAll(); });
  const pasar = (ms) => { for (let i = 0; i < ms; i += 1000) { ahora += 1000; mock.timers.tick(1000); } };

  it('sin entrar no pide el transporte; al entrar, guarda los nombres', async () => {
    let pedidos = 0;
    const s = new Sala(APP, { cargar: async () => { pedidos++; return t; } });
    assert.equal(pedidos, 0);
    assert.equal(await s.entrar('  '), false);
    assert.equal(pedidos, 0);
    assert.equal(await s.entrar('Mi Sala', 'Tablet'), true);
    assert.equal(pedidos, 1);
    assert.equal(new Sala(APP).nombre, 'mi-sala');
    assert.equal(new Sala(APP).aparato, 'Tablet');
    assert.equal(new Sala(APP).estado, 'fuera', 'recordarla no es entrar');
    await s.salir();
  });

  it('dice que no aparece nadie, y deja de decirlo cuando aparece', async () => {
    await sala.entrar('x');
    pasar(MS_SIN_NADIE - 2000);
    assert.equal(sala.aviso, null);
    pasar(4000);
    assert.equal(sala.aviso, 'nadie');
    t.alLlegar('c');
    t.alMensaje(hola(), 'c');
    assert.equal(sala.aviso, null);
    assert.deepEqual(sala.aparatos().map(a => a.nombre), ['Otro']);
    t.alMarchar('c');
    assert.deepEqual(sala.aparatos(), []);
  });

  it('sin señal para encontrarse, lo dice; con alguien conectado ya no importa', async () => {
    await sala.entrar('x');
    t.senalViva = false;
    pasar(MS_SIN_SENAL + 2000);
    assert.equal(sala.aviso, 'senal');
    t.alLlegar('c');
    t.alMensaje(hola(), 'c');
    pasar(MS_SIN_SENAL * 2);
    assert.equal(sala.aviso, null);
  });

  it('encontrado pero sin conexión directa, y otra versión', async () => {
    await sala.entrar('x');
    t.alError({ codigo: 'directa' });
    assert.equal(sala.aviso, 'directa');
    t.alLlegar('c');
    t.alMensaje(hola(PROTOCOLO + 1), 'c');
    assert.equal(sala.aviso, 'version');
  });

  it('el máster: de entrada este; si hay otro, se puede coger, y se avisa a la pantalla', async () => {
    let audio = 0, avisos = 0;
    const s = new Sala({ ...APP, ensureAudio: async () => { audio++; throw new Error('no arranca'); } }, { cargar: async () => t });
    assert.equal(s.maestro(), null);
    assert.equal(s.tomarMaestro(), false);
    s.alCambiar(() => avisos++);
    await s.entrar('x');
    assert.equal(audio, 1, 'entrar es un toque: ya puede arrancar el audio');
    assert.deepEqual([s.maestro().soy, s.maestro().candado], [true, false]);
    avisos = 0;
    s.ponerCandado(true);
    assert.equal(s.maestro().candado, true);
    assert.ok(avisos > 0);
    t.alLlegar('c');
    t.alMensaje({ ...hola(), raiz: { peso: 9e9, id: 'zz' } }, 'c');
    t.alMensaje({ t: 'estado', raiz: { peso: 9e9, id: 'zz' }, edad: 1, e: [['sala/maestro', 'zz', 1, 'zz']], q: null }, 'c');
    assert.equal(s.maestro().soy, false);
    assert.equal(s.aparatos()[0].maestro, true);
    assert.equal(s.tomarMaestro(), true);
    assert.equal(s.maestro().soy, true);
    assert.equal(audio, 2);
    await s.salir();
    assert.equal(s.maestro(), null);
  });

  it('si no se puede cargar, queda fuera y lo dice', async () => {
    const s = new Sala(APP, { cargar: async () => { throw new Error('sin red'); } });
    assert.equal(await s.entrar('x'), false);
    assert.equal(s.estado, 'fuera');
    assert.equal(s.aviso, 'cargar');
  });

  it('salir mientras carga no deja entrar a medias', async () => {
    let soltar;
    const s = new Sala(APP, { cargar: () => new Promise(r => { soltar = () => r(t); }) });
    const entrando = s.entrar('x');
    await new Promise(r => setImmediate(r));
    assert.equal(s.estado, 'entrando');
    await s.salir();
    soltar();
    assert.equal(await entrando, false);
    assert.equal(s.estado, 'fuera');
    assert.equal(t.alMensaje, undefined);
  });

  it('salir y volver a entrar espera a haber salido', async () => {
    const orden = [];
    let acabar;
    t.salir = () => new Promise(r => { acabar = () => { orden.push('salir'); r(); }; });
    const s = new Sala(APP, { cargar: async () => { orden.push('cargar'); return t; } });
    await s.entrar('x');
    s.salir();
    const otra = s.entrar('x');
    await new Promise(r => setImmediate(r));
    acabar();
    assert.equal(await otra, true);
    assert.deepEqual(orden, ['cargar', 'salir', 'cargar']);
    t.salir = async () => {};
    await s.salir();
  });
});
