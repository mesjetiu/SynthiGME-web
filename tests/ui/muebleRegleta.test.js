/**
 * Regleta de jacks del mueble (bajo los paneles 1–4), dibujada como los
 * paneles por design/mueble/regleta_svg.py dentro de mueble_armario.svg.
 *
 * Fija lo medido en las fotos de cerca (module_research/mueble/pupitre-foto.md,
 * «Regleta: lo medido en px de la web») y las decisiones de Carlos
 * (12–13 dic 2026):
 * - cuatro placas crema de 770, una por panel y centradas en su columna, con
 *   el separador de la regleta (madera 19,5 + canal 31 + madera 19,5) entre
 *   TODAS ellas, también entre la 3 y la 4; sin marco oscuro alrededor;
 * - la tira visible: un alto de recuadro por encima (y = −98) y 18 por debajo
 *   de la raya de abajo (214), con el riel de 57 encima;
 * - cada recuadro con su caja medida; INPUT AMPLIFIERS + MIC AMP y EXTERNAL
 *   TREATMENT DEVICES, un solo recuadro cada uno (la web vieja los partía);
 * - los conectores donde están, del tipo que son (macho / hembra / 5 patillas)
 *   y sin clavijas enchufadas;
 * - cada rótulo con su tinta donde se midió;
 * - solo dos pegatinas, como imagen: la del Gabinete y «KEYBOARD B»
 *   (ni Eastpoint ni la cinta del DOUBLE KEYBOARD).
 *
 * Coordenadas dentro de cada placa: x desde su centro, y desde la raya de
 * arriba de los recuadros de las placas 1–3 (la placa 4 se midió desde la de
 * abajo: y = y4 + 98).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PROPORCIONES_MUEBLE as P } from '../../src/assets/js/utils/muebleProporciones.js';
import { calcularMueble } from '../../src/assets/js/utils/muebleGeometry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const svg = readFileSync(path.join(ROOT, 'src/assets/panels/mueble_armario.svg'), 'utf8');

const SEP = P.separador.madera * 2 + P.separador.canal;     // separador del armario (80)
const PASO = P.panel + SEP;
const T = P.tramoLado;                                      // junto a cada costado: canal, madera, rendija
const LADO = P.costado + T.canal + T.madera + T.rendija;     // 85
const ANCHO = LADO * 2 + P.panel * 4 + SEP * 3;              // 3450
const FILA = Math.max(...['panel-1', 'panel-2', 'panel-3', 'panel-4'].map(id => P.altos[id]));
const Y_REGLETA = P.tapa + P.franja + FILA + P.riel;
const y4 = (y) => y + 98;

const cerca = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} frente a ${b} (±${tol})`);

/** Trozo del SVG de cada placa: su <g> entero (contando los <g> de dentro). */
function placa(n) {
  const i = svg.indexOf(`<g id="regleta-placa-${n}"`);
  assert.ok(i >= 0, `falta la placa ${n}`);
  const re = /<g[\s>]|<\/g>/g;
  re.lastIndex = i;
  let hondo = 0, m;
  while ((m = re.exec(svg))) {
    hondo += m[0] === '</g>' ? -1 : 1;
    if (hondo === 0) return svg.slice(i, re.lastIndex);
  }
  assert.fail(`placa ${n} sin cerrar`);
}

/** Contenido de un recuadro (rq-…). */
function recuadro(id) {
  const m = svg.match(new RegExp(`<g id="rq-${id}">([\\s\\S]*?)</g>`));
  assert.ok(m, `falta el recuadro ${id}`);
  return m[1];
}

/** Piezas (<use>) de un trozo: [{simbolo, x, y}] */
function piezas(trozo) {
  return [...trozo.matchAll(/<use href="#rg-([a-z0-9-]+)" x="([-\d.]+)" y="([-\d.]+)"\/>/g)]
    .map(m => ({ simbolo: m[1], x: Number(m[2]), y: Number(m[3]) }));
}

/** Caja de tinta de un path (comandos absolutos M L H V C Q Z, como los da fontTools). */
function cajaPath(d) {
  const t = d.match(/[MLHVCQZ]|-?\d+(?:\.\d+)?/g);
  let cmd = null, x = 0, y = 0;
  const xs = [], ys = [];
  const nums = [];
  const vaciar = () => {
    if (cmd === 'H') nums.forEach(v => { x = v; xs.push(x); ys.push(y); });
    else if (cmd === 'V') nums.forEach(v => { y = v; xs.push(x); ys.push(y); });
    else for (let i = 0; i + 1 < nums.length; i += 2) { x = nums[i]; y = nums[i + 1]; xs.push(x); ys.push(y); }
    nums.length = 0;
  };
  for (const s of t) {
    if (/[A-Z]/.test(s)) { vaciar(); cmd = s; } else nums.push(Number(s));
  }
  vaciar();
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Rótulos de un trozo: [{texto, x0, x1, y0, y1}] en orden. */
function rotulos(trozo) {
  return [...trozo.matchAll(/<path data-texto="([^"]*)" d="([^"]*)"/g)]
    .map(m => ({ texto: m[1], ...cajaPath(m[2]) }));
}

describe('Regleta de jacks: proporciones y sitio en el armario', () => {
  it('la tira visible mide 214 (98 por encima de los recuadros, 98 de recuadro, 18 de placa debajo) y el riel 57', () => {
    assert.equal(P.regleta, 214);
    assert.equal(P.riel, 57);
  });

  it('el armario acaba donde empieza el pupitre (la geometría de la web y el SVG casan)', () => {
    const alto = Number(svg.match(/<svg [^>]*height="([\d.]+)"/)[1]);
    assert.equal(alto, Y_REGLETA + P.regleta);
    assert.equal(calcularMueble({ inclinacion: 40 }).piezas.armario.alto, alto);
  });

  it('cuatro placas, cada una centrada en su columna y con la raya de arriba de los recuadros a 98 del riel', () => {
    for (let n = 1; n <= 4; n++) {
      const m = placa(n).match(/transform="translate\(([-\d.]+),([-\d.]+)\)"/);
      assert.equal(Number(m[1]), LADO + (n - 1) * PASO + P.panel / 2, `x de la placa ${n}`);
      assert.equal(Number(m[2]), Y_REGLETA + 98, `y de la placa ${n}`);
    }
  });

  it('cada placa es crema de 770 × 214, sin marco oscuro alrededor', () => {
    for (let n = 1; n <= 4; n++) {
      const t = placa(n);
      assert.match(t, /<rect x="-385" y="-98" width="770" height="214" fill="#e9e4d8"\/>/, `placa ${n}`);
      assert.doesNotMatch(t, /fill-opacity/, `placa ${n}: sin sombras ni bahías inventadas`);
    }
    assert.doesNotMatch(svg, /id="bahia"/);
  });

  it('separador de la regleta (canal de 31) entre todas las placas, también entre la 3 y la 4', () => {
    const canales = [...svg.matchAll(/<rect x="([-\d.]+)" y="([-\d.]+)" width="31" height="214" fill="url\(#canal\)"\/>/g)]
      .map(m => Number(m[1]));
    assert.deepEqual(canales, [1, 2, 3].map(i => LADO + i * PASO - SEP / 2 - 15.5));
    // los del armario bajan solo hasta la regleta
    const delArmario = [...svg.matchAll(/<rect x="[-\d.]+" y="([-\d.]+)" width="36" height="([-\d.]+)" fill="url\(#canal\)"\/>/g)];
    assert.equal(delArmario.length, 3);
    for (const m of delArmario) assert.equal(Number(m[1]) + Number(m[2]), Y_REGLETA);
  });
});

describe('Armario y regleta: junto a los costados (fotos 03 y 12)', () => {
  const madera = (y, h) => [...svg.matchAll(new RegExp(`<rect x="([-\\d.]+)" y="${y}" width="${T.madera}" height="${h}" fill="url\\(#madera-v\\)"/>`, 'g'))]
    .map(m => Number(m[1]));
  const tornillos = [...svg.matchAll(/<circle cx="([-\d.]+)" cy="([-\d.]+)" r="4.5" fill="url\(#tornillo\)"/g)]
    .map(m => ({ x: Number(m[1]), y: Number(m[2]) }));
  const yPaneles = P.tapa + P.franja;

  it('costado de 31, y canal 32 + madera 18 + rendija 4 hasta la placa, a cada lado', () => {
    assert.equal(P.costado, 31);
    assert.deepEqual(T, { canal: 32, madera: 18, rendija: 4 });
    assert.equal(Number(svg.match(/<svg [^>]*width="([\d.]+)"/)[1]), ANCHO);
    const costados = [...svg.matchAll(/<rect x="([-\d.]+)" y="34" width="31" height="[\d.]+" fill="url\(#madera-v\)"\/>/g)].map(m => Number(m[1]));
    assert.deepEqual(costados, [0, ANCHO - 31]);
  });

  it('en el armario, el canal baja de la tapa al riel y la madera va de las placas al riel', () => {
    const canales = [...svg.matchAll(/<rect x="([-\d.]+)" y="34" width="32" height="([\d.]+)" fill="url\(#canal\)"\/>/g)];
    assert.deepEqual(canales.map(m => Number(m[1])), [31, ANCHO - 63]);
    for (const m of canales) assert.equal(34 + Number(m[2]), Y_REGLETA);
    // madera: de 12 sobre el canto de arriba de las placas a 14 bajo el de abajo (foto 03)
    assert.deepEqual(madera(yPaneles - 12, FILA + 26), [63, ANCHO - 81]);
    // y la rendija de 4 hasta la placa
    assert.equal(63 + T.madera + T.rendija, LADO);
  });

  it('dos tornillos plateados en cada madera del armario, a 86 y 661,5 del canto de arriba de las placas', () => {
    for (const x of [63 + 5, ANCHO - 63 - 5]) {
      const ys = tornillos.filter(t => t.x === x).map(t => t.y);
      assert.deepEqual(ys, [yPaneles + 86, yPaneles + 661.5], `x ${x}`);
    }
  });

  it('en la regleta, canal y madera de arriba abajo, con dos tornillos: el de arriba, medio tapado por el riel', () => {
    const canales = [...svg.matchAll(new RegExp(`<rect x="([-\\d.]+)" y="${Y_REGLETA}" width="32" height="214" fill="url\\(#canal\\)"/>`, 'g'))];
    assert.deepEqual(canales.map(m => Number(m[1])), [31, ANCHO - 63]);
    assert.deepEqual(madera(Y_REGLETA, 214), [63, ANCHO - 81]);
    for (const x of [63 + 9, ANCHO - 63 - 9]) {
      const ys = tornillos.filter(t => t.x === x).map(t => t.y);
      // foto 12: a −99 y 38,5 de la raya de arriba de los recuadros (y4 = 0)
      assert.deepEqual(ys, [y4(Y_REGLETA - 99), y4(Y_REGLETA + 38.5)], `x ${x}`);
    }
    // recortados a la regleta: el de arriba no pinta sobre el riel
    assert.match(svg, new RegExp(`<clipPath id="clip-regleta"><rect x="0" y="${Y_REGLETA}" width="${ANCHO}" height="214"/></clipPath>`));
    assert.match(svg, /<g clip-path="url\(#clip-regleta\)">/);
  });
});

describe('Regleta de jacks: recuadros', () => {
  // [id, placa, caja (x0, y0, x1, y1)] medidas
  const CAJAS = [
    ['pan-outputs', 1, [-361.0, 0, -126.7, 98]],
    ['individual-channel-outputs', 1, [-104.0, 0, 364.9, 98]],
    ['external-treatment-devices', 2, [-286.7, 0, 287.1, 98]],
    ['input-amplifiers', 3, [-337.4, 0, 335.2, 98]],
    ['option', 4, [-355.2, y4(-100.7), -204.0, 98]],
    ['control-patchboard', 4, [-188.7, y4(-169.8), -28.2, 98]],
    ['double-keyboard', 4, [-12.4, y4(-127.0), 84.7, 98]],
    ['panel-lights-mains', 4, [139.0, y4(-99.25), 351.6, 98]]
  ];

  it('cada recuadro, con su caja medida y en su placa', () => {
    for (const [id, n, [x0, y0, x1, y1]] of CAJAS) {
      assert.ok(placa(n).includes(`<g id="rq-${id}">`), `${id} en la placa ${n}`);
      const m = recuadro(id).match(/<rect x="([-\d.]+)" y="([-\d.]+)" width="([-\d.]+)" height="([-\d.]+)" fill="none"/);
      cerca(Number(m[1]), x0, 0.01, `${id} x0`);
      cerca(Number(m[2]), y0, 0.01, `${id} y0`);
      cerca(Number(m[1]) + Number(m[3]), x1, 0.01, `${id} x1`);
      cerca(Number(m[2]) + Number(m[4]), y1, 0.01, `${id} y1`);
    }
  });

  it('ocho recuadros en total: INPUT AMPLIFIERS + MIC AMP y EXTERNAL TREATMENT DEVICES van enteros', () => {
    assert.equal(svg.match(/<g id="rq-/g).length, 8);
    for (const viejo of ['MIC AMP', 'SEND TO DEVICE', 'RETURN FROM DEVICE']) {
      assert.ok(!svg.includes(`data-texto="${viejo}"`), `${viejo} no es un recuadro aparte`);
    }
  });

  it('EXTERNAL TREATMENT DEVICES lleva su raya del medio de la del título abajo (x = −3)', () => {
    assert.match(recuadro('external-treatment-devices'), /M-3,11 V98/);
  });
});

describe('Regleta de jacks: conectores', () => {
  const tipos = (id) => piezas(recuadro(id)).map(p => p.simbolo);
  const xsDe = (id, simbolo) => piezas(recuadro(id)).filter(p => p.simbolo === simbolo).map(p => p.x);

  it('del tipo que son: machos en PAN, INDIVIDUAL y SEND; hembras en RETURN e INPUT; de 5 patillas en MIC AMP', () => {
    assert.deepEqual(tipos('pan-outputs'), Array(4).fill('xlr-m'));
    assert.deepEqual(tipos('individual-channel-outputs'), Array(8).fill('xlr-m'));
    assert.deepEqual(tipos('external-treatment-devices'), [...Array(4).fill('xlr-m'), ...Array(4).fill('xlr-h')]);
    assert.deepEqual(tipos('input-amplifiers'), [...Array(8).fill('xlr-h'), 'xlr-h5', 'xlr-h5']);
  });

  it('donde se midieron (±1,6: lo medido se va a la derecha por la sombra de las bases)', () => {
    const MEDIDO = {
      'pan-outputs': ['xlr-m', [-330.6, -272.0, -213.5, -154.9]],
      'individual-channel-outputs': ['xlr-m', [-75.8, -17.0, 42.5, 101.6, 160.4, 219.2, 278.0, 335.9]],
      'external-treatment-devices': ['xlr-m', [-241.6, -176.3, -111.3, -46.1]],
      'input-amplifiers': ['xlr-h', [0, 1, 2, 3, 4, 5, 6, 7].map(i => -293.5 + 65.95 * i)]
    };
    for (const [id, [simbolo, xs]] of Object.entries(MEDIDO)) {
      xsDe(id, simbolo).forEach((x, i) => cerca(x, xs[i], 1.6, `${id} ${simbolo} ${i + 1}`));
    }
    xsDe('external-treatment-devices', 'xlr-h').forEach((x, i) => cerca(x, [44.7, 109.9, 174.8, 240.2][i], 1.6, `RETURN ${i + 1}`));
    for (const p of piezas(svg)) {
      if (p.simbolo === 'xlr-m') cerca(p.y, 61.3, 0.01, 'centro de los machos');
      if (p.simbolo.startsWith('xlr-h') && p.y !== 0) cerca(p.y, 62.2, 0.01, 'centro de las hembras');
    }
  });

  it('a paso fijo, como los planos', () => {
    for (const [id, simbolo] of [['pan-outputs', 'xlr-m'], ['individual-channel-outputs', 'xlr-m'], ['input-amplifiers', 'xlr-h']]) {
      const xs = xsDe(id, simbolo);
      const paso = xs[1] - xs[0];
      xs.slice(1).forEach((x, i) => cerca(x - xs[i], paso, 0.01, `${id}: paso`));
    }
  });

  it('placa 4, sin clavijas: las dos tomas de OPTION, simétricas, y lo de MAINS en fila', () => {
    const op = xsDe('option', 'option');
    assert.equal(op.length, 2);
    cerca(op[1], -247.0, 1.0, 'OPTION 2 (la que se ve)');
    cerca(op[0], -311.2, 1.5, 'OPTION 1 (la tapa la clavija; su filo derecho asoma en −294)');
    cerca((op[0] + op[1]) / 2, (-355.2 - 204.0) / 2, 0.01, 'simétricas respecto a la raya del medio');
    assert.deepEqual(tipos('control-patchboard').sort(), ['peine-in', 'peine-out', 'tornillo', 'tornillo', 'tornillo', 'tornillo']);
    assert.deepEqual(tipos('double-keyboard'), ['teclado']);
    const mains = piezas(recuadro('panel-lights-mains'));
    assert.deepEqual(mains.map(p => p.simbolo), ['piloto', 'llave', 'fusible', 'supply']);
    [166.4, 219.7, 271.6, 324.9].forEach((x, i) => cerca(mains[i].x, x, 1.3, mains[i].simbolo));
    for (const p of mains) cerca(p.y, y4(-38.2), 0.01, `${p.simbolo} a la altura de los demás`);
  });

  it('los símbolos existen una vez cada uno', () => {
    const usados = new Set(piezas(svg).map(p => p.simbolo));
    for (const s of usados) assert.equal(svg.split(`<g id="rg-${s}">`).length - 1, 1, `símbolo ${s}`);
  });
});

describe('Regleta de jacks: rótulos', () => {
  // [placa, texto, x0, x1, base] medidos (tinta); los números de celda, centrados en ella
  const MEDIDOS = [
    [1, 'PAN', -288.0, -264.5, 8.5], [1, 'OUTPUTS', -255.5, -198.5, 8.5],
    [1, 'CHANNELS', -338.5, -290.8, 17.75], [1, '1-4', -282.0, -267.0, 17.75], [1, '5-8', -165.5, -150.0, 17.75],
    [1, 'LEFT', -338.0, -323.8, 23.0], [1, 'RIGHT', -164.8, -149.5, 23.0],
    [1, 'INDIVIDUAL', 30.5, 98.5, 8.75], [1, 'CHANNEL', 106.2, 163.2, 8.75], [1, 'OUTPUTS', 171.8, 227.0, 8.75],
    [2, 'EXTERNAL', -103.2, -40.4, 8.5], [2, 'TREATMENT', -30.9, 44.0, 8.5], [2, 'DEVICES', 52.5, 104.5, 8.5],
    [2, 'SEND', -190.4, -164.9, 17.5], [2, 'TO', -155.4, -143.7, 17.5], [2, 'DEVICE', -132.9, -98.9, 17.5],
    [2, 'RETURN', 87.2, 123.5, 18.0], [2, 'FROM', 131.8, 157.5, 18.0], [2, 'DEVICE', 165.2, 199.0, 18.0],
    [3, 'INPUT', -59.7, -23.3, 8.1], [3, 'AMPLIFIERS', -14.5, 64.4, 8.1],
    [3, 'MIC', 250.4, 266.5, 17.1], [3, 'AMP', 274.1, 294.5, 17.1],
    [4, 'OPTION', -302.0, -254.5, y4(-93.2)],
    [4, 'CONTROL', -183.0, -126.0, y4(-162.1)], [4, 'PATCHBOARD', -115.8, -35.5, y4(-162.1)],
    [4, 'INPUTS', -164.0, -131.0, y4(-152.4)], [4, 'OUTPUTS', -90.0, -48.0, y4(-152.4)],
    [4, 'DOUBLE', 10.1, 58.1, y4(-118.75)], [4, 'KEYBOARD', 3.6, 67.6, y4(-110.25)],
    [4, 'PANEL', 152.0, 182.0, y4(-88.45)], [4, 'LIGHTS', 151.8, 183.5, y4(-79.1)],
    [4, 'MAINS', 250.0, 294.0, y4(-90.7)], [4, 'POWER', 202.8, 234.2, y4(-79.1)],
    [4, 'FUSE', 252.0, 273.8, y4(-79.1)], [4, 'SUPPLY', 308.8, 341.8, y4(-79.1)]
  ];

  it('cada palabra, con su tinta donde se midió (±0,3) y sobre su línea de base', () => {
    for (const [n, texto, x0, x1, base] of MEDIDOS) {
      const cand = rotulos(placa(n)).filter(r => r.texto === texto);
      assert.ok(cand.length, `placa ${n}: falta «${texto}»`);
      const r = cand.reduce((a, b) => (Math.abs(b.x0 - x0) < Math.abs(a.x0 - x0) ? b : a));
      cerca(r.x0, x0, 0.3, `«${texto}» x0`);
      cerca(r.x1, x1, 0.3, `«${texto}» x1`);
      cerca(r.y1, base, 0.3, `«${texto}» base`);
    }
  });

  it('los números de celda de INDIVIDUAL CHANNEL OUTPUTS, centrados sobre su conector', () => {
    const xlr = piezas(recuadro('individual-channel-outputs')).map(p => p.x);
    const nums = rotulos(recuadro('individual-channel-outputs')).filter(r => /^\d$/.test(r.texto));
    assert.deepEqual(nums.map(r => r.texto), ['1', '2', '3', '4', '5', '6', '7', '8']);
    nums.forEach((r, i) => cerca((r.x0 + r.x1) / 2, xlr[i], 0.05, `número ${i + 1}`));
  });
});

describe('Regleta de jacks: las dos pegatinas, como imagen', () => {
  it('solo la del Gabinete y «KEYBOARD B», en su sitio y metidas en el SVG', () => {
    const imgs = [...svg.matchAll(/<image id="rg-([a-z-]+)" x="([-\d.]+)" y="([-\d.]+)" width="([-\d.]+)" height="([-\d.]+)"[^>]*href="data:image\/jpeg;base64,/g)];
    assert.deepEqual(imgs.map(m => m[1]), ['gabinete', 'keyboard-b']);
    const [gab, kb] = imgs.map(m => m.slice(2).map(Number));
    assert.deepEqual(gab, [130.75, y4(-200.5), 303.0 - 130.75, y4(-139.25) - y4(-200.5)]);
    cerca(kb[0], -352.1, 0.01, 'KEYBOARD B x');
    cerca(kb[1], y4(-90.2), 0.01, 'KEYBOARD B y');
    assert.ok(placa(4).includes('id="rg-gabinete"') && placa(4).includes('id="rg-keyboard-b"'));
    // el riel tapa la parte de arriba de la del Gabinete
    assert.match(svg, /<image id="rg-gabinete"[^>]*clip-path="url\(#rg-placa\)"/);
    assert.ok(!/EASTPOINT/i.test(svg));
  });
});
