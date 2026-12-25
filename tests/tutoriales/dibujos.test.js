/** Los dibujos de la tarjeta: que digan lo que dicen los textos. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dibujar, ONDAS, armonicosDe, sitioDelArmonico, ANYOS, ANYOS_DE } from '../../src/assets/js/tutoriales/dibujos.js';

const cuantas = (svg, clase) => svg.split(`class="${clase}"`).length - 1;

describe('Tutoriales: los dibujos', () => {
  it('cada onda va de -1 a 1 y empieza la vuelta igual que la acaba', () => {
    for (const [forma, f] of Object.entries(ONDAS)) {
      const v = Array.from({ length: 200 }, (_, i) => f(i / 200));
      assert.ok(Math.max(...v) > 0.97 && Math.max(...v) <= 1 && Math.min(...v) < -0.97 && Math.min(...v) >= -1, forma);
      assert.ok(Math.abs(f(0.1) - f(1.1)) < 1e-9, forma);
    }
  });

  it('los armónicos: uno el seno, los impares el triángulo y el pulso, y todos la sierra', () => {
    const cuales = (forma) => armonicosDe(forma).flatMap((v, i) => (v ? [i + 1] : []));
    assert.deepEqual(cuales('seno'), [1]);
    assert.deepEqual(cuales('triangulo'), [1, 3, 5, 7, 9]);
    assert.deepEqual(cuales('pulso'), [1, 3, 5, 7, 9]);
    assert.equal(cuales('sierra').length, 10);
    assert.ok(armonicosDe('triangulo')[2] < armonicosDe('pulso')[2]);
  });

  it('todos son un SVG sin números rotos, y lo que no se conoce no dibuja nada', () => {
    const todos = [...Object.keys(ONDAS).map(onda => ({ onda })), { filtro: 'lp', corte: 0.3 }, { filtro: 'hp', corte: 0.3 },
      { filtro: 'lp', corte: 0.45, realza: 0.8 }, { filtro: 'lp', corte: 0.45, realza: 1, de: 'pulso' }, { filtro: 'lp', corte: 0.45, de: 'ruido' }, { filtro: 'banda', corte: [0.3, 0.5] }, { octavas: [0, 0, 10, 10, 5, 0, 0, 0] },
      { altura: 0.5, vueltas: 3 }, { mapa: 'panel-3' },
      { secuencia: [0, 4, 7] }, { secuencia: [0, 0.5, 1, 0.5], va: 'atras', curva: true }, { secuencia: [0, 4, 7], va: 'vuelve', encima: [0, 1, 0], este: 1 }, ...ANYOS.map(anyos => ({ anyos }))];
    for (const que of todos) {
      const svg = dibujar(que);
      assert.match(svg, /^<svg [^>]*aria-hidden="true">.*<\/svg>$/);
      assert.ok(!/NaN|undefined|Infinity/.test(svg), JSON.stringify(que));
    }
    assert.equal(dibujar({ nada: 1 }), '');
  });

  it('un filtro: el paso bajo se queda con las primeras rayas, el paso alto con las últimas, la banda con las de en medio, y realzar levanta la del corte', () => {
    // Las alturas de las rayas que quedan, que van detrás de las de antes
    const quedan = (que) => [...dibujar(que).matchAll(/class="raya" [^>]*height="([\d.]+)"/g)].map(m => +m[1]);
    const lp = quedan({ filtro: 'lp', corte: 0.3 });
    const hp = quedan({ filtro: 'hp', corte: 0.5 });
    const banda = quedan({ filtro: 'banda', corte: [0.35, 0.55] });
    assert.ok(lp[0] > 50 && lp[8] < 3);
    assert.ok(hp[0] < 3 && hp[8] > 20);
    assert.ok(banda[0] < banda[4] && banda[4] > banda[9] && banda[9] < 4);
    const [plano, realzado] = [0, 1].map(realza => quedan({ filtro: 'lp', corte: sitioDelArmonico(5), realza }));
    assert.ok(realzado[4] > plano[4] && realzado[0] < plano[0], 'sube la quinta y baja la primera');
  });

  it('en el banco de octavas, una columna por mando, y los que están a cero, sin nada', () => {
    const svg = dibujar({ octavas: [0, 0, 0, 10, 10, 0, 0, 0] });
    assert.equal(cuantas(svg, 'raya raya--antes'), 8);
    assert.equal(cuantas(svg, 'raya'), 2);
    assert.equal(cuantas(svg, 'raya raya--nada'), 6);
  });

  it('en la secuencia, una raya por paso, también la más grave, y la flecha en su sentido', () => {
    const svg = (va) => dibujar({ secuencia: [0, 2, 4, 5], va });
    assert.equal(cuantas(svg(), 'raya'), 4);
    assert.ok([...svg().matchAll(/height="([\d.]+)"/g)].every(m => +m[1] > 4));
    const punta = (va) => +svg(va).match(/d="M[\d. ]+L([\d.]+) /)[1];
    assert.ok(punta('adelante') > 250 && punta('atras') < 50);
    assert.equal(cuantas(dibujar({ secuencia: [0, 2, 4], este: 1 }), 'raya raya--este'), 1);
  });

  it('en el mapa y en los años, uno encendido', () => {
    for (const n of [1, 2, 3, 4, 5, 6]) assert.equal(cuantas(dibujar({ mapa: `panel-${n}` }), 'cuadro cuadro--este'), 1);
    assert.equal(cuantas(dibujar({ mapa: 'panel-output' }), 'cuadro cuadro--este'), 1);
    for (const [de, lista] of Object.entries(ANYOS_DE)) {
      for (const anyos of lista) assert.equal(cuantas(dibujar({ anyos, de }), 'punto punto--este'), 1, `${de}, ${anyos}`);
    }
  });
});
