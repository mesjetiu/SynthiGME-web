/**
 * El tubo del Gould OS300 (ui/oscilloscopeDisplay.js): coordenadas, fósforo y
 * que no pida fotogramas cuando no hay luz que apagar.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><body></body>');
global.window = dom.window;
global.document = dom.window.document;

let ops, frames, clock;
global.Path2D = class {
  constructor() { this.points = []; }
  moveTo(x, y) { this.points.push([x, y]); }
  lineTo(x, y) { this.points.push([x, y]); }
};
const context = {
  clearRect: () => ops.push({ op: 'clear' }),
  fillRect() { ops.push({ op: 'fade', amount: this.globalAlpha, mode: this.globalCompositeOperation }); },
  stroke(path) { ops.push({ op: 'stroke', points: path.points, alpha: this.globalAlpha, width: this.lineWidth }); }
};
dom.window.HTMLCanvasElement.prototype.getContext = () => context;
global.requestAnimationFrame = (fn) => { frames.push(fn); return frames.length; };
global.cancelAnimationFrame = () => { frames.length = 0; };
performance.now = () => clock;

const { OscilloscopeDisplay } = await import('../../src/assets/js/ui/oscilloscopeDisplay.js');
const { oscilloscopeConfig } = await import('../../src/assets/js/configs/index.js');
const CM = oscilloscopeConfig.display.pixelsPerCm;

const line = (y = 0, light = 1) => ({
  vertices: Float32Array.of(-5, y, light, 5, y, light),
  strokes: Int32Array.of(1, 0, 2)
});
/** Pasa un fotograma, `ms` después. */
const tick = (ms = 16) => {
  clock += ms;
  const pending = frames.splice(0);
  pending.forEach((fn) => fn(clock));
  return pending.length;
};
const strokes = () => ops.filter((o) => o.op === 'stroke');

let display;
beforeEach(() => {
  ops = []; frames = []; clock = 1000;
  context.globalAlpha = 1;
  display = new OscilloscopeDisplay({ widthCm: 10.4, heightCm: 8.3, centerX: 5.3, centerY: 4.1 });
});

describe('OscilloscopeDisplay', () => {
  it('el lienzo mide lo que el cristal y no tapa los mandos', () => {
    assert.equal(display.canvas.width, Math.round(10.4 * CM));
    assert.equal(display.canvas.className, 'gould-screen');
  });

  it('centímetros desde el centro de la retícula, con y hacia arriba', () => {
    display.show(line(2), true);
    const [[x0, y0], [x1, y1]] = strokes()[0].points;
    assert.ok(Math.abs(x0 - 0.3 * CM) < 1e-3 && Math.abs(x1 - 10.3 * CM) < 1e-3);
    assert.ok(Math.abs(y0 - 2.1 * CM) < 1e-3 && y0 === y1);
  });

  it('las líneas en reposo se pintan una vez y no piden fotogramas', () => {
    display.show(line(), true);
    assert.equal(frames.length, 0);
    assert.ok(strokes().length > 0);
  });

  it('con señal va a fotogramas y, al faltar, se apaga del todo y deja de pedirlos', () => {
    display.show(line());
    assert.equal(strokes().length, 0, 'se dibuja en el fotograma');
    tick();
    assert.ok(strokes().length > 0);
    let count = 0;
    while (tick() && count < 200) count++;
    assert.ok(count > 5 && count < 60, `${count} fotogramas`);
    assert.equal(ops.at(-1).op, 'clear');
  });

  it('lo dibujado se apaga según el tiempo, no según los fotogramas', () => {
    display.show(line());
    tick(16);
    const left = (steps) => {
      ops = [];
      steps.forEach((ms) => tick(ms));
      return ops.filter((o) => o.op === 'fade').reduce((rest, o) => rest * (1 - o.amount), 1);
    };
    const four = left([10, 10, 10, 10]);
    display.show(line());
    tick(16);
    assert.ok(Math.abs(four - left([40])) < 1e-9);
  });

  it('el haz da menos luz donde corre más', () => {
    display.show(line(0, 1), true);
    const slow = Math.max(...strokes().map((s) => s.alpha));
    ops = [];
    display.show(line(0, 0.1), true);
    assert.ok(Math.max(...strokes().map((s) => s.alpha)) < slow / 2);
  });

  it('FOCUS a un lado u otro engorda el trazo y lo apaga', () => {
    display.show(line(), true);
    const sharp = { width: Math.min(...strokes().map((s) => s.width)), alpha: Math.max(...strokes().map((s) => s.alpha)) };
    for (const focus of [-1, 1]) {
      ops = [];
      display.setBeam(1, focus);
      assert.ok(Math.min(...strokes().map((s) => s.width)) > 3 * sharp.width);
      assert.ok(Math.max(...strokes().map((s) => s.alpha)) < sharp.alpha);
    }
  });

  it('INTENSITY a cero: nada, ni lo que llegue', () => {
    display.setBeam(0, 0);
    ops = [];
    display.show(line());
    assert.equal(frames.length, 0);
    display.show(line(), true);
    assert.equal(strokes().length, 0);
  });

  it('con el Synthi apagado está negro, y al encenderlo vuelven las líneas en reposo', () => {
    display.show(line(), true);
    ops = [];
    display.setPower(false);
    assert.equal(ops.at(-1).op, 'clear');
    display.show(line());
    assert.equal(frames.length + strokes().length, 0);
    display.show(line(1), true);
    assert.equal(strokes().length, 0);
    display.setPower(true);
    assert.ok(strokes().length > 0);
  });

  it('con la pestaña oculta los trazos no se amontonan', () => {
    for (let i = 0; i < 50; i++) display.show(line());
    assert.ok(display._pending.length <= 4);
  });

  it('avisa en el DOM al llegar y al irse la señal, no a cada trazo (la foto del mueble)', () => {
    const mark = () => display.canvas.dataset.drawing;
    display.show(line(), true);
    const still = mark();
    display.show(line());
    const live = mark();
    assert.notEqual(live, still);
    for (let i = 0; i < 5; i++) { display.show(line(i)); tick(); }
    assert.equal(mark(), live);
    display.show(line(), true);
    assert.notEqual(mark(), live);
  });
});
