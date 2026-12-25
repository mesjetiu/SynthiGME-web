/**
 * La corriente del Synthi (utils/corriente.js): si está encendido y cuánta luz le llega a cada sitio. Hay dos luces
 * independientes —la de la sala y PANEL LIGHTS— y la segunda necesita que esté encendido.
 */
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';

const doc = new EventTarget();
const clases = new Set();
doc.body = { classList: { toggle: (c, si) => (si ? clases.add(c) : clases.delete(c)) } };
globalThis.document = doc;
let frames = [];

const c = await import('../../src/assets/js/utils/corriente.js');
const SITIOS = ['armario', 'regleta', 'pupitre', 'mueble', 'sala'];

describe('La corriente y las luces', () => {
  let avisos;
  const apuntar = (e) => avisos.push([e.type, e.detail]);
  const SUCESOS = ['synth:encendidoChange', 'synth:visoresChange', 'synth:lucesPuestas'];

  beforeEach(() => {
    c.setSalaAOscuras(false);
    c.setPanelLights(true);
    c.setEncendido(true, { alMomento: true });
    avisos = [];
    for (const s of SUCESOS) doc.addEventListener(s, apuntar);
  });
  afterEach(() => {
    for (const s of SUCESOS) doc.removeEventListener(s, apuntar);
    delete globalThis.requestAnimationFrame;
    mock.timers.reset();
  });

  it('encendido y con la sala iluminada, todo se ve entero: no se pinta nada de más', () => {
    assert.deepEqual(c.luces(), { armario: 1, regleta: 1, pupitre: 1, mueble: 1, sala: 1 });
  });

  it('apagado, solo pierde luz el armario, y se sigue leyendo', () => {
    c.setEncendido(false, { alMomento: true });
    const l = c.luces();
    assert.ok(l.armario < 0.85 && l.armario > 0.6 && l.regleta === l.armario);
    assert.deepEqual([l.pupitre, l.mueble, l.sala], [1, 1, 1]);
  });

  it('PANEL LIGHTS no alumbra si está apagado', () => {
    c.setEncendido(false, { alMomento: true });
    const sin = c.luces();
    c.setPanelLights(false);
    assert.deepEqual(c.luces(), sin);
  });

  it('a oscuras, los paneles alumbran el armario y se derrama algo en el pupitre; la sala, casi nada', () => {
    c.setSalaAOscuras(true);
    const l = c.luces();
    assert.ok(l.armario > 0.8);
    assert.ok(l.armario > l.regleta && l.regleta > l.pupitre && l.pupitre > l.mueble && l.mueble > l.sala);
  });

  it('a oscuras y sin luz en los paneles queda la penumbra, igual en todas partes y nunca negro', () => {
    c.setSalaAOscuras(true);
    c.setPanelLights(false);
    const l = c.luces();
    assert.equal(new Set(SITIOS.map(s => l[s])).size, 1);
    assert.ok(l.sala > 0.05 && l.sala < 0.2);
  });

  it('la palanca y la sala se recuerdan; la llave, no: se abre siempre apagado', () => {
    c.setSalaAOscuras(true);
    c.setPanelLights(false);
    c.setEncendido(false, { alMomento: true });
    const guardado = [...Array(localStorage.length).keys()].map(i => localStorage.key(i)).sort();
    assert.deepEqual(guardado, ['synthigme-panel-lights', 'synthigme-sala-a-oscuras']);
    assert.deepEqual([c.getPanelLights(), c.isSalaAOscuras()], [false, true]);
  });

  it('al encender, las cifras y los pilotos lucen un poco después; al apagar, se van al momento', () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    c.setEncendido(false);
    assert.equal(c.lucenLosVisores(), false);
    assert.ok(clases.has('synthi-apagado'));
    c.setEncendido(true);
    assert.equal(c.lucenLosVisores(), false);
    mock.timers.tick(650);
    assert.equal(c.lucenLosVisores(), true);
    assert.ok(!clases.has('synthi-apagado'));
    assert.deepEqual(avisos, [
      ['synth:visoresChange', { lucen: false }], ['synth:encendidoChange', { encendido: false }],
      ['synth:encendidoChange', { encendido: true }], ['synth:visoresChange', { lucen: true }]
    ]);
  });

  it('si se apaga antes de que luzcan, ya no lucen', () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    c.setEncendido(false);
    c.setEncendido(true);
    c.setEncendido(false);
    mock.timers.tick(2000);
    assert.equal(c.lucenLosVisores(), false);
  });

  it('repetir lo mismo no avisa', () => {
    c.setEncendido(true);
    c.setPanelLights(true);
    c.setSalaAOscuras(false);
    assert.deepEqual(avisos, []);
  });

  it('las luces suben y bajan poco a poco, y dejan de pedir fotogramas al llegar', () => {
    frames = [];
    globalThis.requestAnimationFrame = (f) => frames.push(f);
    globalThis.cancelAnimationFrame = () => { frames = []; };
    const vistos = [];
    const mirar = () => vistos.push(c.luces().sala);
    doc.addEventListener('synth:lucesChange', mirar);
    c.setSalaAOscuras(true);
    for (let t = 0; frames.length && t < 5000; t += 50) frames.splice(0).forEach(f => f(t));
    doc.removeEventListener('synth:lucesChange', mirar);
    delete globalThis.cancelAnimationFrame;
    assert.ok(vistos.length > 5, `${vistos.length} pasos`);
    assert.ok(vistos.every((v, i) => !i || v <= vistos[i - 1]));
    assert.ok(vistos.at(-1) < 0.3);
    assert.equal(frames.length, 0);
  });
});
