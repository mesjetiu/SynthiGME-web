/** Lo dormido queda fuera del grafo, y vuelve al despertar (utils/latido.js). */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Latido, mantenerVivo } from '../../src/assets/js/utils/latido.js';
import { sendWorkletMessage } from '../../src/assets/js/utils/audio.js';

const nodo = () => ({
  van: new Set(),
  gain: { value: 1 },
  connect(a) { this.van.add(a); },
  disconnect(a) { if (a) this.van.delete(a); else this.van.clear(); }
});
const worklet = () => {
  const n = { ...nodo(), van: new Set(), mandado: [] };
  n.port = {
    postMessage: (m) => n.mandado.push(m),
    addEventListener: (_, f) => { n.contesta = (turno) => f({ data: { type: 'quieto', turno } }); }
  };
  n.turno = () => n.mandado.findLast(m => m.type === 'avisaQuieto')?.turno;
  return n;
};

describe('latido', () => {
  let ctx, w;
  beforeEach(() => {
    ctx = { destination: { salida: true }, createGain: nodo };
    w = worklet();
  });

  it('el que no tiene nada a medias sale al dormir y vuelve al despertar', () => {
    const { latido, ganancia } = mantenerVivo(ctx, w);
    assert.equal(ganancia.gain.value, 0);
    assert.ok(ganancia.van.has(ctx.destination));
    latido.dormir();
    assert.equal(ganancia.van.size, 0);
    latido.despertar();
    assert.ok(ganancia.van.has(ctx.destination));
  });

  it('dormido conserva un cable a ninguna parte: suelto del todo, el navegador entraría en él', () => {
    const { latido, ganancia } = mantenerVivo(ctx, w);
    latido.dormir();
    assert.deepEqual([...w.van], [ganancia]);
  });

  it('el que puede tener algo a medias no sale hasta que contesta', () => {
    const { latido, ganancia } = mantenerVivo(ctx, w, { pregunta: true });
    latido.dormir();
    assert.equal(ganancia.van.size, 1);
    w.contesta(w.turno());
    assert.equal(ganancia.van.size, 0);
  });

  it('si despierta antes de que conteste, lo que conteste ya no vale', () => {
    const { latido, ganancia } = mantenerVivo(ctx, w, { pregunta: true });
    latido.dormir();
    const turno = w.turno();
    latido.despertar();
    w.contesta(turno);
    assert.equal(ganancia.van.size, 1);
    latido.dormir();
    w.contesta(turno);
    assert.equal(ganancia.van.size, 1);
  });

  it('un mensaje al que está fuera lo trae, y se le vuelve a preguntar', () => {
    const { latido, ganancia } = mantenerVivo(ctx, w, { pregunta: true });
    latido.dormir();
    const antes = w.turno();
    w.contesta(antes);
    sendWorkletMessage(w, { type: 'gate', value: true });
    assert.equal(ganancia.van.size, 1);
    assert.deepEqual(w.mandado.map(m => m.type), ['avisaQuieto', 'gate', 'avisaQuieto']);
    w.contesta(antes);
    assert.equal(ganancia.van.size, 1, 'contestaba a la de antes del mensaje');
    w.contesta(w.turno());
    assert.equal(ganancia.van.size, 0);
  });

  it('un canal pone y quita los cables que se le digan, una sola vez', () => {
    let puestos = 0;
    const latido = new Latido(w, { poner: () => puestos++, quitar: () => puestos-- });
    latido.despertar();
    assert.equal(puestos, 1);
    latido.dormir();
    latido.dormir();
    assert.equal(puestos, 0);
  });
});
