/** Los dibujos de la tarjeta: que digan lo que dicen los textos. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dibujar, ONDAS, armonicosDe, armonicosMedidos, senoTorcido, sitioDelArmonico, sitioEnElOido, recorrido, ANYOS, ANYOS_DE } from '../../src/assets/js/tutoriales/dibujos.js';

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
      { onda: 'seno', simetria: 0.6 }, { onda: 'pulso', ancho: 0.17 }, { ondas: [[3, 1], [3, 0.1]] }, { suma: 2 }, { suma: 4, fuera: 3.39 },
      { batidos: 4 }, { oido: 12.5 }, { oido: 15000 }, { nivel: 0.5 }, { ruido: 'blanco' }, { ruido: 'oscuro' }, { ruido: 'claro' },
      { altura: 0.5, vueltas: 3 }, { altura: 0.5, vueltas: 3, con: 'triangulo' }, { saltos: 0.4, cuantos: 6 }, { saltos: 0.4, cuantos: 20, desiguales: true }, { volumen: 0.45, vueltas: 8 }, { volumen: 0.75, vueltas: 4, golpes: true }, { mapa: 'panel-3' },
      { secuencia: [0, 4, 7] }, { secuencia: [0, 0.5, 1, 0.5], va: 'atras', curva: true }, { secuencia: [0, 4, 7], va: 'vuelve', encima: [0, 1, 0], este: 1 },
      { envolvente: {}, pulsos: [[0.1, 0.5]], este: 'extincion' }, { envolvente: [{ modo: 'libre', nivel: -1 }, { modo: 'hold', retardo: 0.2 }] }, ...ANYOS.map(anyos => ({ anyos }))];
    for (const que of todos) {
      const svg = dibujar(que);
      assert.match(svg, /^<svg [^>]*aria-hidden="true">.*<\/svg>$/);
      assert.ok(!/NaN|undefined|Infinity/.test(svg), JSON.stringify(que));
    }
    assert.equal(dibujar({ nada: 1 }), '');
  });

  it('torcer la onda saca los pares; del revés, los mismos armónicos; y un pulso muy estrecho los tiene todos casi iguales', () => {
    const recto = armonicosMedidos(senoTorcido(0.5));
    assert.ok(recto[1] < 0.01, 'sin torcer no hay segundo');
    const [arriba, abajo] = [0.6, 0.4].map(s => armonicosMedidos(senoTorcido(s)));
    assert.ok(arriba[1] > 0.2);
    arriba.forEach((v, i) => assert.ok(Math.abs(v - abajo[i]) < 0.01, `armónico ${i + 1}`));
    const pulso = (ancho) => armonicosMedidos((t) => (t < ancho ? 1 : -1));
    assert.ok(pulso(0.5)[1] < 0.01 && pulso(0.17)[1] > 0.7);
    assert.ok(Math.min(...pulso(0.04)) > 0.7);
  });

  it('la altura sube y baja como un seno, o con la onda que se le diga', () => {
    const quiebros = (que) => {
      const ys = [...dibujar(que).matchAll(/<(?:polyline|path)[^>]*?(?:points|d)="([^"]*)"/g)].at(-1)[1].match(/-?[\d.]+[ ,]-?[\d.]+/g).map(p => +p.split(/[ ,]/)[1]);
      const pasos = ys.slice(1).map((y, i) => y - ys[i]);
      return pasos.slice(1).filter((p, i) => Math.abs(p - pasos[i]) > 0.25).length;
    };
    // El triángulo va en línea recta y solo se quiebra al arrancar y en las puntas; el seno se va doblando todo el rato
    assert.ok(quiebros({ altura: 0.95, vueltas: 3, con: 'triangulo' }) <= 14);
    assert.notEqual(dibujar({ altura: 0.95, vueltas: 3 }), dibujar({ altura: 0.95, vueltas: 3, con: 'triangulo' }));
    assert.equal(dibujar({ altura: 0.95, vueltas: 3 }), dibujar({ altura: 0.95, vueltas: 3, con: 'seno' }));
  });

  it('en lo que se oye, cada octava ocupa lo mismo y lo que no se oye queda fuera', () => {
    assert.ok(Math.abs((sitioEnElOido(200) - sitioEnElOido(100)) - (sitioEnElOido(8000) - sitioEnElOido(4000))) < 1e-9);
    assert.ok(sitioEnElOido(12.5) < sitioEnElOido(20) && sitioEnElOido(15000) < sitioEnElOido(20000));
  });

  it('al sumar armónicos, una raya por cada uno, y el que se sale de su sitio, señalado', () => {
    assert.equal(cuantas(dibujar({ suma: 4 }), 'raya'), 4);
    const svg = dibujar({ suma: 4, fuera: 3.39 });
    assert.equal(cuantas(svg, 'raya'), 3);
    assert.equal(cuantas(svg, 'raya raya--este'), 1);
  });

  it('el ruido: el blanco, parejo; al oscuro le falta lo agudo, y al claro, lo grave', () => {
    const [antes, despues] = [0, 1].map(mitad => (color) => {
      const h = [...dibujar({ ruido: color }).matchAll(/class="raya" [^>]*height="([\d.]+)"/g)].map(m => +m[1]);
      return h.slice(mitad ? -6 : 0, mitad ? undefined : 6).reduce((a, b) => a + b, 0) / 6;
    });
    assert.ok(Math.abs(antes('blanco') / despues('blanco') - 1) < 0.15);
    assert.ok(antes('oscuro') > despues('oscuro') * 1.5 && despues('claro') > antes('claro') * 1.5);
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

  it('la envolvente hace lo que dice cada modo del selector', () => {
    const pulsos = [[0.05, 0.15], [0.5, 0.9]];
    const env = { ataque: 0.02, caida: 0.06, sostenido: 0.5, extincion: 0.04 };
    const de = (modo, mas) => {
      const v = recorrido({ ...env, modo, ...mas }, modo === 'libre' ? [] : pulsos).map(p => p.v);
      const abre = v.filter((x, i) => i && x > 0 && v[i - 1] === 0).length;
      return { en: (t) => v[Math.round(t * (v.length - 1))], abre };
    };
    const gated = de('gated');
    assert.ok(gated.en(0.85) > 0.45 && gated.en(0.4) === 0 && gated.abre === 2, 'se queda mientras se pulsa');
    const triggered = de('triggered');
    assert.ok(triggered.en(0.85) === 0 && triggered.abre === 2, 'una vuelta, dure lo que dure');
    assert.ok(de('libre').abre > 3, 'sin que nadie la pulse');
    const rafagas = de('rafagas');
    assert.ok(rafagas.abre > 2 && rafagas.en(0.45) === 0, 'se repite solo mientras se pulsa');
    assert.ok(de('hold').en(0.4) > 0.45, 'se queda al soltar');
    // El retardo: empieza después, y si dura más que el pulso no empieza
    assert.equal(de('gated', { retardo: 0.2 }).abre, 1);
    assert.equal(de('gated', { retardo: 0.2 }).en(0.65), 0);
  });

  it('con una caída por pulsación, cada nota se apaga a su paso', () => {
    const v = recorrido({ caida: [0.4, 0.04], sostenido: 0 }, [[0.04, 0.48], [0.54, 0.96]]).map(p => p.v);
    assert.ok(v[Math.round(0.2 * 600)] > 0.2 && v[Math.round(0.7 * 600)] < 0.05);
  });

  it('en el mapa y en los años, uno encendido', () => {
    for (const n of [1, 2, 3, 4, 5, 6]) assert.equal(cuantas(dibujar({ mapa: `panel-${n}` }), 'cuadro cuadro--este'), 1);
    assert.equal(cuantas(dibujar({ mapa: 'panel-output' }), 'cuadro cuadro--este'), 1);
    for (const [de, lista] of Object.entries(ANYOS_DE)) {
      for (const anyos of lista) assert.equal(cuantas(dibujar({ anyos, de }), 'punto punto--este'), 1, `${de}, ${anyos}`);
    }
  });
});
