/** Al abrir el primer sonido el secuenciador corre con el volumen bajado: al volver, sus notas desde la primera. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { sonidoDe } from '../../src/assets/js/sonidos/catalogo.js';
import { sonar } from '../../design/sonidos/sonar.mjs';
import { FS } from '../mocks/motorDeAudio.js';

const llegan = () => new Promise(r => setTimeout(r, 20));   // los mensajes de los worklets
const pico = (x, desde, hasta) => { let p = 0; for (let i = Math.round(desde * FS); i < Math.min(x.length, hasta * FS); i++) p = Math.max(p, Math.abs(x[i])); return p; };
const corriendo = async (id, segundos) => {
  const { s } = await sonar(sonidoDe(id), { segundos }), sec = s.app._sequencerModule;
  await llegan();
  return { s, sec };
};

describe('El secuenciador vuelve al principio', () => {
  for (const id of ['ritmo', 'secuencia']) for (const van of [0.42, 0.55, 0.85]) {
    it(`${id}, a los ${van} s: lo de antes se apaga, y la primera nota entra a su hora`, async () => {
      const { s, sec } = await corriendo(id, van), pasos = [];
      assert.ok(sec.marcha.paso > 3);
      assert.equal(sec.volverAlPrincipio(s.ctx.currentTime + 0.3), true);
      await llegan();
      sec.onCounterChange = (paso) => pasos.push(paso);
      const antes = s.ctx.pasar(0.299), cola = pico(antes.izq, 0.27, 0.299);
      await llegan();
      assert.deepEqual(pasos, [], 'callado, no anda');
      const primera = s.ctx.pasar(0.05);
      await llegan();
      assert.deepEqual(pasos, [1]);
      assert.ok(cola < 0.1 * pico(primera.izq, 0, 0.05), `cola ${cola}`);
      s.ctx.pasar(0.3);
      await llegan();
      assert.deepEqual(pasos.slice(0, 4), [1, 2, 3, 4]);
    });
  }

  it('caiga donde caiga en el pulso: el que venía por el cable no cuenta', async () => {
    const { s, sec } = await corriendo('ritmo', 0.4), malos = [];
    // De bloque en bloque, más de un periodo del reloj (62 ms)
    for (let i = 0; i < 26; i++) {
      s.ctx.pasar(0.4 + i * 128 / FS); await llegan();
      sec.volverAlPrincipio(s.ctx.currentTime + 0.1); await llegan();
      s.ctx.pasar(0.09); await llegan();
      if (sec.marcha.paso !== 0) malos.push(i);
    }
    assert.deepEqual(malos, []);
  });

  it('parado, hacia atrás o en una sala, se queda como está', async () => {
    for (const boton of ['stop', 'runReverse']) {
      const { s, sec } = await corriendo('ritmo', 0.4);
      sec.pressButton(boton); await llegan(); s.ctx.pasar(0.01); await llegan();
      const { transporte } = sec.marcha;
      assert.equal(sec.volverAlPrincipio(s.ctx.currentTime + 0.3), false);
      assert.equal(sec.marcha.transporte, transporte);
    }
    const { s, sec } = await corriendo('ritmo', 0.4);
    sec.setPapel('maestro'); await llegan();
    assert.equal(sec.volverAlPrincipio(s.ctx.currentTime + 0.3), false);
  });

  it('una hora pasada o disparatada no lo deja parado', async () => {
    for (const falta of [-1, 1e6]) {
      const { s, sec } = await corriendo('ritmo', 0.4);
      sec.volverAlPrincipio(s.ctx.currentTime + falta); await llegan();
      s.ctx.pasar(1.3); await llegan();
      assert.ok(sec.marcha.paso > 0);
    }
  });

  it('lo piden los sonidos con algo grabado, y no los demás', async () => {
    const { window } = new JSDOM('<body></body>', { url: 'https://ejemplo.org/' });
    for (const k of ['document', 'CustomEvent', 'location', 'localStorage', 'HTMLElement', 'window']) globalThis[k] = k === 'window' ? window : window[k];
    const { abrir } = await import('../../src/assets/js/sonidos/index.js');
    for (const [id, vuelve] of [['ritmo', true], ['secuencia', true], ['viento', false]]) {
      let opciones; const horas = [], sonido = sonidoDe(id), { mandos } = sonido;
      sonido.mandos = {};   // sin pantalla no hay mandos que poner
      const app = { _estadoDeFabrica: { modules: {} }, patchBrowser: { close() {} }, _applyPatch: async (_, o) => { opciones = o; }, _sequencerModule: { ponerMarcha() {}, setMemoria() {}, volverAlPrincipio: (h) => { horas.push(h); return true; } } };
      try { await abrir(app, id); } finally { sonido.mandos = mandos; }
      assert.equal(opciones.abrir, true);
      assert.equal(opciones.alPrincipio(7), vuelve, id);
      assert.deepEqual(horas, vuelve ? [7] : []);
    }
  });
});
