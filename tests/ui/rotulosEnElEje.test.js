/**
 * Los rótulos de los mandos de los paneles 1, 3, 4 y 7, centrados en el eje de su mando y a la misma altura sobre él, y los
 * títulos en el de su barra. En la foto se iban hasta 1,7 px a lo ancho y 2 de alto, y el dibujo lo calcaba. Aquí no hay con qué medir la tinta de las letras: se
 * fija dónde empieza cada texto, que con ese ancho lo deja centrado. Medido por la tinta: design/panels/medir/textos.py.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import panel1 from '../../src/assets/js/panelBlueprints/panel1.blueprint.js';

const leer = (n) => readFileSync(new URL(`../../src/assets/panels/panel${n}_bg.svg`, import.meta.url), 'utf8');
const svg = leer(1);
const textos = (trozo) => [...trozo.matchAll(/<text x="(-?[\d.]+)" y="(-?[\d.]+)"[^>]*>([^<]*)<\/text>/g)]
  .map(([, x, y, s]) => ({ s, x: Number(x), y: Number(y) }));
const sueltos = textos(svg.replace(/<defs>.*?<\/defs>|<mask.*?<\/mask>/gs, ''));
const cerca = (a, b, que) => assert.ok(Math.abs(a - b) <= 0.06, `${que}: ${a.toFixed(2)}, y debería ser ${b}`);

/** Cada título calado, por lo que dice: dónde empieza contado desde el centro de su barra, y el centro de la barra. */
const titulos = (fondo) => Object.fromEntries([...fondo.matchAll(/<mask id=.*?<\/mask>/gs)].map(([m]) => {
  const [, x, ancho] = m.match(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/).map(Number);
  const t = textos(m);
  return [t.map(({ s }) => s).join(' '), { desde: t[0].x - x - ancho / 2, eje: x + ancho / 2 }];
}));
const comprobarTitulos = (fondo, esperados) => {
  const hay = titulos(fondo);
  for (const [s, desde] of Object.entries(esperados)) {
    assert.ok(hay[s], `el título ${s}`);
    cerca(hay[s].desde, desde, `el título ${s}`);
  }
};

const L = panel1.layout;
const centros = (grupo) => Object.values(L[grupo].modules).map(({ box, centers }) =>
  Object.fromEntries(Object.entries(centers).map(([k, c]) => [k, [box.x + c.x, box.y + c.y]])));

/** Dónde empieza la primera palabra del rótulo, contada desde el eje de su mando. */
const EMPIEZA = {
  filters: { frequency: ['FREQUENCY', -27.44], response: ['RESPONSE', -23.32], level: ['LEVEL', -13.82] },
  envelopeShapers: { delay: ['DELAY', -14.51], attack: ['ATTACK', -16.76], decay: ['DECAY', -14.56], sustain: ['SUSTAIN', -20.62],
    release: ['RELEASE', -21.32], envelopeLevel: ['ENVELOPE', -44.46], signalLevel: ['SIGNAL', -31.06] },
  ringModulators: { level: ['LEVEL', -13.77] }
};

describe('los rótulos del panel 1, en su sitio', () => {
  for (const [grupo, mandos] of Object.entries(EMPIEZA)) {
    it(grupo, () => {
      for (const modulo of centros(grupo)) {
        for (const [mando, [s, dx]] of Object.entries(mandos)) {
          const [cx, cy] = modulo[mando];
          const suyo = sueltos.find(t => t.s === s && Math.abs(t.x - cx - dx) < 3 && Math.abs(cy - t.y - 40.95) < 3);
          assert.ok(suyo, `${s} encima de ${mando} (${cx}, ${cy})`);
          cerca(suyo.x - cx, dx, `${s}, a lo ancho`);
          cerca(cy - suyo.y, 40.95, `${s}, de alto`);
        }
      }
    });
  }

  it('las barras FILTER n, en el eje de su mando y a la misma altura', () => {
    const barras = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="54.4" height="6" mask=/g)].map(m => [Number(m[1]) + 27.2, Number(m[2])]);
    const mandos = centros('filters').map(c => c.frequency);
    assert.equal(barras.length, 8);
    barras.forEach(([x, y], i) => { cerca(x, mandos[i][0], `barra ${i + 1}`); cerca(mandos[i][1] - y, 67.6, `alto de la barra ${i + 1}`); });
  });
});

describe('los textos del panel 3, en su sitio', () => {
  const p3 = leer(3);

  it('los rótulos de abajo, en el eje de su mando', () => {
    const EMPIEZA_3 = { colour: -18.43, level: -13.85, mean: -13.4, variance: -22.11, v1: -22, v2: -23.04, key: -8.8 };
    for (const [mando, x] of Object.entries(EMPIEZA_3)) {
      const [primero] = textos(p3.match(new RegExp(`<g id="p3-rotulo-${mando}">.*?</g>`, 's'))[0]);
      cerca(primero.x, x, `${mando}, a lo ancho`);
      cerca(-primero.y, 42.59, `${mando}, de alto`);
    }
  });

  it('los títulos, en el centro de su barra', () => comprobarTitulos(p3, {
    'OSCILLATOR 1': -34.48, 'OSCILLATOR 2': -35.35, 'OSCILLATOR 3': -35.33, 'OSCILLATOR 4': -35.53,
    'OSCILLATOR 5': -35.33, 'OSCILLATOR 6': -35.29, 'OSCILLATOR 7': -35.2, 'OSCILLATOR 8': -35.27,
    'OSCILLATOR 9': -35.3, 'OSCILLATOR 10': -37.02, 'OSCILLATOR 11': -36.17, 'OSCILLATOR 12': -36.87,
    'NOISE GENERATOR 1': -50.72, 'NOISE GENERATOR 2': -51.59, 'RANDOM CONTROL VOLTAGE GENERATOR': -100.7
  }));
});

describe('los textos del panel 4, en su sitio', () => {
  const p4 = leer(4);
  const sueltos4 = textos(p4.replace(/<defs>.*?<\/defs>|<mask.*?<\/mask>/gs, ''));
  /** La primera palabra del rótulo, dónde empieza desde el eje, su altura sobre el centro, y los mandos que lo llevan. */
  const ROTULOS_4 = [
    ['RANGE', -13.97, 42.2, [[95.5, 437.5], [95.5, 562.0], [95.5, 688.0]]],
    ['PITCH', -11.66, 42.2, [[189.75, 437.75], [283.75, 437.75]]],
    ['KEY', -29.27, 42.2, [[189.75, 521.0], [283.75, 521.0]]],
    ['ENV.CONTROL', -29.22, 42.2, [[189.75, 605.5], [283.75, 605.5]]],
    ['VOLTAGE', -22.53, 42.2, [[378.25, 437.75]]],
    ['VOLTAGE', -22.18, 42.2, [[378.25, 521.0]]],
    ['KEY', -10.01, 42.2, [[378.25, 605.5]]],
    ['VOLTAGE', -22.2, 42.2, [[472.5, 437.75]]],
    ['VOLTAGE', -22.33, 42.2, [[472.5, 521.0]]],
    ['KEY', -10.94, 42.2, [[472.5, 605.5]]],
    ['VOLTAGE', -21.86, 42.2, [[566.0, 437.75]]],
    ['VOLTAGE', -21.78, 42.2, [[566.0, 521.0]]],
    ['KEY', -10.96, 42.2, [[566.0, 605.5]]],
    ['GAIN', -8.99, 42.2, [[660.25, 434.0]]],
    ['OFFSET', -14.06, 42.2, [[660.25, 521.0]]],
    ['KEY', -11.03, 42.2, [[660.25, 605.5]]],
    ['SLEW', -22.28, 39.9, [[378.25, 703.0], [472.5, 703.0], [566.0, 703.0]]]
  ];

  it('los rótulos, en el eje de su mando y todos a la misma altura', () => {
    for (const [s, dx, alto, mandos] of ROTULOS_4) {
      for (const [cx, cy] of mandos) {
        const suyo = sueltos4.find(t => t.s === s && Math.abs(t.x - cx - dx) < 3 && Math.abs(cy - t.y - alto) < 3);
        assert.ok(suyo, `${s} encima de (${cx}, ${cy})`);
        cerca(suyo.x - cx, dx, `${s} (${cx}, ${cy}), a lo ancho`);
        cerca(cy - suyo.y, alto, `${s} (${cx}, ${cy}), de alto`);
      }
    }
  });

  it('los títulos, en el centro de su barra', () => comprobarTitulos(p4, {
    'OUTPUT CH. 1': -32.69, 'OUTPUT CH. 2': -33.43, 'OUTPUT CH. 3': -33.4, 'OUTPUT CH. 4': -33.58,
    'OUTPUT CH. 5': -33.41, 'OUTPUT CH. 6': -33.37, 'OUTPUT CH. 7': -33.29, 'OUTPUT CH. 8': -33.36,
    'PITCH VOLTAGE CONVERTER': -38.8, 'KEYBOARD OUTPUT RANGE': -66.11, 'SEQUENCER OUTPUT RANGE': -71.45, 'SEQUENCER EVENT TIME': -62.0,
    'ENVELOPE FOLLOWER 1': -32.55, 'ENVELOPE FOLLOWER 2': -33.34, 'SLEW LIMITER 1': -39.2, 'SLEW LIMITER 2': -39.95,
    'SLEW LIMITER 3': -39.93, 'OPTION 1': -22.38
  }));

  it('las barras de un solo mando, en el eje de él', () => {
    const hay = titulos(p4);
    const EJES_4 = { 'PITCH VOLTAGE CONVERTER': 95.5, 'ENVELOPE FOLLOWER 1': 95.5, 'ENVELOPE FOLLOWER 2': 95.5,
      'SLEW LIMITER 1': 378.25, 'SLEW LIMITER 2': 472.5, 'SLEW LIMITER 3': 566, 'OPTION 1': 660.25 };
    for (const [s, eje] of Object.entries(EJES_4)) cerca(hay[s].eje, eje, `la barra ${s}`);
  });
});

/** Dónde se pone cada dibujo de <defs>: [[x, y], …]. */
const puestos = (fondo, id) => [...fondo.matchAll(new RegExp(`<use href="#${id}" transform="translate\\(([\\d.]+),([\\d.]+)\\)"`, 'g'))]
  .map(([, x, y]) => [Number(x), Number(y)]);

describe('los adornos de los mandos con − y + del panel 4', () => {
  const p4 = leer(4);
  // Envelope Follower 1 y 2 (se ponían dos píxeles más abajo que su mando), Key Velocity, Env. Control, Key 1…4, Gain y Offset
  const ANCHOS = [[95.5, 562], [95.5, 688], [189.75, 521], [189.75, 605.5], [283.75, 521], [283.75, 605.5],
    [378.25, 605.5], [472.5, 605.5], [566, 605.5], [660.25, 605.5]];
  const ESTRECHOS = [[660.25, 434], [660.25, 521]];

  it('el ▼, en el eje de su mando y como en la foto: sin tocar el rótulo', () => {
    const [, x0, arriba, x1, , x, punta] = p4.match(/id="p4-bipolar-tri"><path d="M(-?[\d.]+)(-[\d.]+) L([\d.]+)(-[\d.]+) L([\d.]+)(-[\d.]+) Z"/).map(Number);
    assert.equal(x0, -x1);
    assert.equal(x, 0);
    cerca(-arriba, 40.05, 'el borde de arriba');
    cerca(-punta, 33.2, 'la punta');
    const orden = (l) => l.map(String).sort();
    assert.deepEqual(orden(puestos(p4, 'p4-bipolar-tri')), orden([...ANCHOS, ...ESTRECHOS]));
  });

  it('las flechas, a los dos lados por igual y a la misma altura en todos', () => {
    for (const [mandos, dx, dy] of [[ANCHOS, 0, -0.28], [ESTRECHOS, 1.25, 1.31]]) {
      for (const [lado, s] of [['izq', 1], ['der', -1]]) {
        const hay = puestos(p4, `p4-bipolar-${lado}`);
        for (const [cx, cy] of mandos) {
          assert.ok(hay.some(([x, y]) => Math.abs(x - cx - s * dx) <= 0.1 && Math.abs(y - cy - dy) <= 0.06), `flecha ${lado} de (${cx}, ${cy})`);
        }
      }
    }
  });
});

describe('los rótulos de los canales del panel 7', () => {
  it('FILTER, PAN y RANGE, a la misma altura sobre su mando', () => {
    const p7 = leer(7);
    for (const [id, x] of [['p7-filter', -15.97], ['p7-pan', -9.92], ['p7-range', -24.58]]) {
      const [t] = textos(p7.match(new RegExp(`<g id="${id}">.*?</g>`, 's'))[0]);
      cerca(-t.y, 39.6, `${id}, de alto`);
      cerca(t.x, x, `${id}, a lo ancho`);
    }
  });
});
