/**
 * Los mandos del panel 7 en relieve (utils/relievePanel7.js; module_research/mueble/estudio.md, «El
 * panel 7 en relieve»): la forma es la medida, cada mando está donde lo pone el blueprint, y
 * aplanado es el dibujo del panel. Con navegador: design/mueble/probar_relieve.mjs.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

import blueprint from '../../src/assets/js/panelBlueprints/panel7.blueprint.js';
import { PERFILES_MANDOS } from '../../src/assets/js/utils/perfilesMandos.js';
import { POR_VERTICE, crearTriangulos, leerMandos, mandosConTrozo, sitiosDeLosMandos } from '../../src/assets/js/utils/relievePanel7.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const medido = JSON.parse(readFileSync(path.join(RAIZ, 'design/mueble/mandos_panel7.json'), 'utf8'));

/** Los vértices, como objetos. */
function vertices(datos) {
  const lista = [];
  for (let i = 0; i < datos.length; i += POR_VERTICE) {
    const [x, y, h, u, v, r, g, b, mezcla, aparece, sombra] = datos.subarray(i, i + POR_VERTICE);
    lista.push({ x, y, h, u, v, color: [r, g, b], mezcla, aparece, sombra });
  }
  return lista;
}

describe('Panel 7 en relieve: la forma y los sitios', () => {
  it('la tabla de la web es la de design/mueble/mandos_panel7.json (generar_relieve.mjs)', () => {
    assert.deepEqual(JSON.parse(JSON.stringify(PERFILES_MANDOS)), medido.perfiles);
  });

  it('los sitios salen del blueprint, y son los medidos en las fotos', () => {
    const sitios = sitiosDeLosMandos();
    assert.deepEqual(Object.keys(sitios).sort(), Object.keys(medido.sitios).sort());
    for (const [tipo, lista] of Object.entries(medido.sitios)) {
      assert.equal(sitios[tipo].length, lista.length, tipo);
      for (const [x, y] of lista) {
        const d = Math.min(...sitios[tipo].map(([a, b]) => Math.hypot(a - x, b - y)));
        assert.ok(d < 0.8, `${tipo} en ${x}, ${y}: a ${d.toFixed(2)} px`);
      }
    }
  });

  it('si en el blueprint se mueve algo, su mando en relieve también', () => {
    const otro = structuredClone(blueprint);
    otro.layout.outputChannels.boxes[2].x += 10;
    otro.layout.joystickRight.box.y += 5;
    otro.outputChannelUI.fader.scaleBottom -= 3;
    const [a, b] = [sitiosDeLosMandos(), sitiosDeLosMandos(otro)];
    assert.deepEqual([b.asa[2][0] - a.asa[2][0], b.asa[2][1] - a.asa[2][1]], [10, -3]);
    assert.equal(b.joystick[1][1] - a.joystick[1][1], 5);
    assert.equal(b.interruptor[8 + 2][0] - a.interruptor[8 + 2][0], 10);
  });

  it('sobresalen lo medido, cada uno en su sitio', () => {
    const v = vertices(crearTriangulos()());
    const alto = (tipo) => {
      const [x, y] = sitiosDeLosMandos()[tipo][0];
      return Math.max(...v.filter(p => Math.hypot(p.x - x, p.y - y) < 13).map(p => p.h));
    };
    for (const tipo of Object.keys(PERFILES_MANDOS)) assert.equal(alto(tipo), PERFILES_MANDOS[tipo].at(-1).h, tipo);
  });
});

describe('Panel 7 en relieve: aplanado es el panel', () => {
  const v = vertices(crearTriangulos()({ asa: [{ y: 620 }], joystick: [{ dx: 8, dy: -5 }], tecla: [{ pulsada: true }] }));

  it('todo lo que sigue ahí con altura 0 lleva la imagen de su mismo sitio', () => {
    const quedan = v.filter(p => !p.aparece);
    assert.ok(quedan.length > 5000);
    for (const p of quedan) {
      assert.ok(Math.abs(p.u * 760 - p.x) < 1e-3 && Math.abs(p.v * 760 - p.y) < 1e-3, JSON.stringify(p));
    }
  });

  it('lo que no está en el dibujo (sombras, palancas, palo) está marcado para irse', () => {
    for (const p of v.filter(q => q.sombra > 0)) assert.equal(p.aparece, 1);
    const [x, y] = sitiosDeLosMandos().joystick[0];
    assert.ok(v.filter(p => Math.hypot(p.x - x, p.y - y) < 38).every(p => p.aparece === 1));
  });

  it('las tapas de las perillas, el dial, las teclas y los deslizadores enseñan la imagen, sin color', () => {
    const sitios = sitiosDeLosMandos();
    for (const tipo of ['perilla', 'reloj', 'tecla']) {
      const h = PERFILES_MANDOS[tipo].at(-1).h;
      const [x, y] = sitios[tipo][1] || sitios[tipo][0];
      assert.ok(v.some(p => p.h === h && p.mezcla === 0 && Math.hypot(p.x - x, p.y - y) < 14), tipo);
    }
    assert.ok(v.some(p => p.h === PERFILES_MANDOS.asa[1].h && p.mezcla === 0 && p.y === 620), 'el deslizador, donde está ahora');
  });
});

describe('Panel 7 en relieve: los mandos que se mueven', () => {
  const deslizador = (value) => `<input class="output-channel__slider" type="range" min="0" max="10" step="0.001" value="${value}">`;
  const palanca = (abajo) => `<img class="toggle-switch__lever${abajo ? ' is-down' : ''}">`;
  const panel = new JSDOM(`<div id="p">
    <div class="output-channel__switch-wrap">${palanca(false)}</div>
    <div class="panel7-seq-switch">${palanca(true)}</div>
    <div class="panel7-joystick-pad"><div class="joystick-handle" style="left: 78%; top: 30%"></div></div>
    <div class="panel7-joystick-pad"><div class="joystick-handle"></div></div>
    <button class="panel7-seq-button"></button><button class="panel7-seq-button is-pressed"></button>
    ${deslizador(0)}${deslizador(10)}${deslizador(5)}</div>`).window.document.getElementById('p');

  it('se leen del panel, con el recorrido del blueprint', () => {
    const { scaleTop, scaleBottom } = blueprint.outputChannelUI.fader;
    const { asa, interruptor, joystick, tecla } = leerMandos(panel);
    assert.deepEqual(asa.map(a => a.y), [scaleBottom, scaleTop, (scaleTop + scaleBottom) / 2]);
    assert.deepEqual(interruptor.map(i => i.arriba), [false, true], 'primero los del secuenciador, como los sitios');
    assert.deepEqual(joystick, [{ dx: 14, dy: -10 }, { dx: 0, dy: 0 }]);
    assert.deepEqual(tecla.map(t => t.pulsada), [false, true]);
    assert.deepEqual(leerMandos(null), {});
  });

  it('con un trozo nuevo en la textura, cambian los que caen en él; los demás, como los enseña', () => {
    const [x, y] = sitiosDeLosMandos().asa[0];
    const antes = { asa: [{ y }, { y }], tecla: [{ pulsada: false }] };
    const ahora = { asa: [{ y: 600 }, { y: 610 }], tecla: [{ pulsada: true }] };
    const trozo = { x: x - 25, y: 570, ancho: 50, alto: 170 };
    assert.deepEqual(mandosConTrozo(antes, ahora, trozo), { asa: [{ y: 600 }, { y }], tecla: [{ pulsada: false }] });
    assert.deepEqual(mandosConTrozo(null, ahora, trozo), ahora, 'sin nada antes, lo de ahora');
  });

  it('al mover uno se rehace entero el búfer, igual que si fuera de nuevo', () => {
    const triangulos = crearTriangulos();
    triangulos({ asa: [{ y: 600 }] });
    const con = { asa: [{}, { y: 590 }], interruptor: [{ arriba: true }] };
    assert.deepEqual(triangulos(con), crearTriangulos()(con));
  });

  it('van de lejos a cerca: lo de delante se pinta después', () => {
    const v = vertices(crearTriangulos()({ asa: [{ y: 600 }, { y: 690 }] }));
    const donde = (tipo, i, y) => {
      const [x, y0] = sitiosDeLosMandos()[tipo][i];
      const h = PERFILES_MANDOS[tipo].at(-1).h;
      return v.findIndex(p => p.h === h && Math.abs(p.x - x) < 13 && Math.abs(p.y - (y ?? y0)) < 20);
    };
    const orden = [donde('interruptor', 0), donde('perilla', 0), donde('perilla', 4), donde('perilla', 5), donde('asa', 0, 600), donde('asa', 1, 690)];
    assert.ok(orden.every(n => n >= 0));
    assert.deepEqual(orden, [...orden].sort((a, b) => a - b));
  });
});

describe('los faders y las perillas se mueven sin foto nueva', () => {
  const asas = (y) => Array.from({ length: 8 }, () => ({ y, aparte: true }));
  const perillas = (giro) => Array.from({ length: 20 }, () => ({ giro }));

  it('llevarlos a un sitio deja los faders como hacerlos allí', () => {
    const [uno, otro] = [crearTriangulos(), crearTriangulos()];
    uno({ asa: asas(600), perilla: perillas(0) });
    const cambiados = uno.mover({ asa: asas(650), perilla: perillas(0) });
    const nuevos = otro({ asa: asas(650), perilla: perillas(0) });
    assert.ok(cambiados.length > 0);
    // El sitio, y de dónde sale la imagen (en lo que es solo color, da igual)
    const orden = (v) => Array.from({ length: v.length / POR_VERTICE }, (_, i) => [...v.subarray(i * POR_VERTICE, (i + 1) * POR_VERTICE)])
      .map(([x, y, h, a, b, , , , mezcla, , sombra]) => [x, y, h, ...(mezcla < 1 || sombra ? [a, b] : [])].map(n => n.toFixed(3)).join()).sort();
    assert.deepEqual(orden(uno.todo()), orden(nuevos));
    assert.deepEqual(uno.mover({ asa: asas(650), perilla: perillas(0) }), [], 'quietos, no se sube nada');
  });

  it('girar una perilla solo gira su tapa, y de vuelta queda como estaba', () => {
    const hacer = crearTriangulos();
    const antes = hacer({ asa: asas(600), perilla: perillas(30) }).slice();
    const cambiados = hacer.mover({ asa: asas(600), perilla: perillas(75) });
    assert.equal(cambiados.length, 20);
    assert.ok(cambiados.every(([a, b]) => b - a === 32 * 3 * POR_VERTICE));
    hacer.mover({ asa: asas(600), perilla: perillas(30) });
    assert.ok(hacer.todo().every((n, i) => Math.abs(n - antes[i]) < 1e-5));
  });
});
