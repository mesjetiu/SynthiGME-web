/**
 * Una sala en un concierto, al azar y con semilla: cuatro Synthis que giran
 * mandos, pinchan, tocan, deshacen y abren sonidos por una red que retrasa,
 * desordena, pierde y corta; uno entra tarde, otro se cae sin despedirse, vuelve
 * o recarga la página, y quien hace sonar se va. Al callarse todos tienen lo
 * mismo, en la pantalla y en el audio, y de quien ya no está no queda nada
 * pulsado.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { synthi, clic, espera } from '../mocks/synthiDeSala.mock.js';
import { RelojSimulado, RedEnMemoria, azarDe } from '../mocks/salaEnMemoria.mock.js';

const { UndoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');
const { EnlaceSynthi, MS_MUESTRA } = await import('../../src/assets/js/sala/enlaceSynthi.js');
const { Pulsados, AQUI } = await import('../../src/assets/js/core/pulsados.js');
const { SesionSala, MS_HOLA, MS_CALLADO } = await import('../../src/assets/js/sala/sesion.js');
const { alMomento } = await import('../../src/assets/js/utils/deGolpe.js');

const OSCILADORES = 3;
const COLORES = ['WHITE', 'GREY', 'GREEN', 'RED', 'BLUE', 'YELLOW', 'CYAN', 'PURPLE'];
/** Con SEMILLAS=n se prueban más; con SEMILLA=n, solo esa. */
const SEMILLAS = process.env.SEMILLA ? [Number(process.env.SEMILLA)]
  : [...Array(Number(process.env.SEMILLAS ?? 6)).keys()].map(i => i + 1);

/** Un aparato: su Synthi, su historial, sus teclas y su sesión. */
function aparato(red, id) {
  // Un pin tarda en conectarse, y entretanto lo pueden quitar aquí o en otro sitio
  const conexionLenta = () => new Promise(r => red.reloj.en(red.azar() ** 2 * 300, r));
  const a = { ...synthi({ teclados: true, osciladores: OSCILADORES, conexionLenta }), id, pulsados: new Pulsados(), historial: new UndoRedoManager(), teclas: new Set(), mandoCogido: null };
  const { app } = a;
  a.matrices = [app.largeMatrixAudio, app.largeMatrixControl];
  a.osciladores = Object.values(app._oscillatorUIs);
  a.pulsados.registrar('tecla', {
    pulsar: (r, v, quien) => { const [l, n] = r.split('/'); app._keyboardModules[l].noteOn(Number(n), v, { ajena: quien !== AQUI }); },
    soltar: (r, _, quien) => { const [l, n] = r.split('/'); app._keyboardModules[l].noteOff(Number(n), { ajena: quien !== AQUI }); }
  });
  a.historial.init(() => ({ modules: {
    oscillators: Object.fromEntries(Object.entries(app._oscillatorUIs).map(([k, ui]) => [k, ui.serialize()])),
    matrixAudio: app.largeMatrixAudio.serialize(), matrixControl: app.largeMatrixControl.serialize()
  } }), ({ modules: m }) => alMomento(() => {
    for (const [k, d] of Object.entries(m.oscillators)) app._oscillatorUIs[k].deserialize(d);
    app.largeMatrixAudio.deserialize(m.matrixAudio, { soloDiferencias: true });
    app.largeMatrixControl.deserialize(m.matrixControl, { soloDiferencias: true });
  }));
  a.enlace = new EnlaceSynthi(app, { historial: a.historial, pulsados: a.pulsados });
  a.sesion = new SesionSala({
    id, nombre: id, reloj: red.reloj, transporte: red.transporte(id), estado: a.enlace.leer(),
    alCambiar: (...c) => a.enlace.aplicar(...c), alSustituir: () => a.enlace.sustituir(),
    alGesto: (...g) => a.enlace.gesto(...g), alMaestro: (soy) => a.enlace.maestro(soy)
  });
  a.enlace.iniciar(a.sesion);
  clearInterval(a.enlace._reloj);   // el muestreo, con el tiempo de mentira
  a.pararMuestreo = red.reloj.cada(() => a.enlace.muestrear(), MS_MUESTRA);
  a.sesion.entrar();
  return a;
}

/** Se le va la luz: él deja de existir, y a los demás se lo dice el transporte medio minuto después. */
function caerse(red, a) {
  a.sesion._parar();
  a.pararMuestreo();
  a.sesion._dentro = false;
  a.enlace._dejarDeOir();
  red.nodos.delete(a.id);
  for (const par of [...red.enlaces]) if (par.split('|').includes(a.id)) red.enlaces.delete(par);
  red.reloj.en(30000, () => { for (const avisos of red.nodos.values()) avisos.alMarchar(a.id); });
}

const alguno = (azar, lista) => lista[Math.floor(azar() * lista.length)];

/** Lo que hace una mano. */
const HACER = {
  girar(a, azar) {
    if (a.mandoCogido) { HACER.soltarMando(a); return; }
    const k = alguno(azar, alguno(azar, a.osciladores).knobs);
    k.dragging = true;
    a.mandoCogido = k;
    k.setValue(azar());
  },
  seguirGirando(a, azar) { a.mandoCogido?.setValue(azar()); },
  soltarMando(a) {
    if (!a.mandoCogido) return;
    a.mandoCogido.dragging = false;
    a.mandoCogido = null;
    a.historial.commitInteraction();
  },
  rango(a, azar) { alguno(azar, a.osciladores)._rangeEl.click(); },
  pin(a, azar) { clic(alguno(azar, a.matrices), Math.floor(azar() * 4), Math.floor(azar() * 4)); },
  color(a, azar) {
    const m = alguno(azar, a.matrices), r = Math.floor(azar() * 4), c = Math.floor(azar() * 4);
    m._handleColorSelection(r, c, alguno(azar, COLORES), true, m.getPinElement(r, c));
  },
  tecla(a, azar) {
    const k = `tecla/${azar() < 0.6 ? 'upper' : 'lower'}/${60 + Math.floor(azar() * 4)}`;
    if (a.teclas.delete(k)) a.pulsados.soltar(k);
    else { a.teclas.add(k); a.pulsados.pulsar(k, 1 + Math.floor(azar() * 127)); }
  },
  deshacer(a) { a.historial.undo(); },
  rehacer(a) { a.historial.redo(); },
  abrir(a, azar) {
    alMomento(() => {
      for (const ui of a.osciladores) ui.deserialize({ knobs: [...Array(6)].map(azar).concat(azar() * 10), rangeState: azar() < 0.5 ? 'hi' : 'lo' });
      for (const m of a.matrices) m.deserialize({ connections: [...Array(4)].map(() => [Math.floor(azar() * 5), Math.floor(azar() * 5), alguno(azar, COLORES)]) });
    });
    a.historial.clear();
  },
  maestro(a) { a.sesion.tomarMaestro(); },
  candado(a, azar) { a.sesion.ponerCandado(azar() < 0.5); }
};
const PESOS = { girar: 16, seguirGirando: 30, rango: 4, pin: 14, color: 5, tecla: 18, deshacer: 4, rehacer: 2, abrir: 2, maestro: 2, candado: 1 };
const QUE = Object.entries(PESOS).flatMap(([k, n]) => Array(n).fill(k));

/** Toda la sala, lo que ve y lo que suena cada uno. */
function comprobar(as, de) {
  const [a] = as;
  const comoEsta = (x) => Object.fromEntries([...x.enlace.leer()].sort(([p], [q]) => (p < q ? -1 : 1)));
  const ids = new Set(as.map(x => x.id));
  for (const b of as) {
    assert.deepEqual(comoEsta(b), comoEsta(a), `${de}: ${b.id} y ${a.id} ven lo mismo`);
    assert.equal(b.sesion.doc.resumen(), a.sesion.doc.resumen(), `${de}: el mismo documento`);
    for (const [k, v] of b.enlace.leer()) assert.equal(b.sesion.doc.valor(k), v, `${de}: ${b.id}, ${k}, como en el documento`);
    // El audio, como la pantalla
    assert.deepEqual([...b.conectados].sort(), [...b.enlace.leer().keys()].filter(k => /^(audio|control)\//.test(k)).sort(), `${de}: los pines que suenan en ${b.id}`);
    const suena = new Map(b.audio);
    for (const [k, v] of b.enlace.leer()) if (suena.has(k)) assert.equal(suena.get(k), v, `${de}: ${b.id} suena con ${k} en su sitio`);
    for (const l of ['upper', 'lower']) {
      const [m, n] = [b, a].map(x => x.app._keyboardModules[l]);
      assert.deepEqual([m._nota, m._velocidad, m._teclas.size], [n._nota, n._velocidad, 0], `${de}: la nota de ${b.id}`);
    }
    for (const manos of b.pulsados._manos.values()) assert.equal(manos.size, 0, `${de}: nada pulsado en ${b.id}`);
    assert.equal(b.enlace._aplazadas.size, 0);
    assert.deepEqual(b.sesion.maestro(), { ...a.sesion.maestro(), soy: a.sesion.maestro().id === b.id }, `${de}: el mismo máster`);
    assert.deepEqual(b.sesion.aparatos().map(o => o.id).sort(), [...ids].filter(i => i !== b.id).sort());
  }
  assert.ok(ids.has(a.sesion.maestro().id), `${de}: el máster está en la sala`);
}

describe('Sala: un concierto al azar', () => {
  for (const s of SEMILLAS) {
    it(`semilla ${s}`, async () => {
      const azar = azarDe(s), reloj = new RelojSimulado();
      const mala = { perdida: azar() * 0.25, repeticion: 0.1, retardo: [1, 20 + azar() * 300] };
      const red = new RedEnMemoria(reloj, { azar, ...mala });
      let n = 0, manda = null, soltado = false;
      const colgadas = [];
      const as = [];
      const nuevo = () => { const a = aparato(red, `${alguno(azar, [...'qwerty'])}${n++}`); as.push(a); return a; };
      // Las cuatro páginas comparten el document: el gesto es de quien lo está haciendo
      const gesto = () => manda?.historial.commitInteraction();
      document.addEventListener('synth:userInteraction', gesto);
      try {
        for (let i = 0; i < 3; i++) { nuevo(); reloj.avanzar(azar() * 5000); }
        for (let i = 0; i < 260; i++) {
          if (i === 60) nuevo();                                              // uno entra tarde
          if (i === 105) for (const a of as) if (!a.teclas.size) { a.teclas.add('tecla/lower/70'); a.pulsados.pulsar('tecla/lower/70', 90); }
          if (i === 110) {                                                    // otro se cae, con lo que tuviera pulsado
            const [a] = as.splice(Math.floor(azar() * as.length), 1);
            caerse(red, a);
            // Se nota al callar, mucho antes de que lo diga el transporte
            reloj.en(MS_CALLADO + MS_HOLA * 2, () => {
              soltado = true;
              for (const b of as) for (const [k, manos] of b.pulsados._manos) if (manos.has(`sala:${a.id}`)) colgadas.push(`${k} de ${a.id} en ${b.id}`);
            });
          }
          if (i === 140) nuevo();                                             // y recarga la página
          if (i === 170) {                                                    // quien hace sonar se va
            const j = as.findIndex(a => a.sesion.maestro().soy), [a] = as.splice(Math.max(0, j), 1);
            a.pararMuestreo(); a.enlace.detener(); a.sesion.salir();
          }
          if (i % 40 === 20) {                                                // la Wi-Fi se le va a uno, y vuelve
            const a = alguno(azar, as), otros = as.filter(b => b !== a);
            for (const b of otros) red.cortar(a.id, b.id);
            reloj.en(azar() * 15000, () => { for (const b of otros) red.conectar(a.id, b.id); });
          }
          manda = alguno(azar, as);
          HACER[alguno(azar, QUE)](manda, azar);
          manda = null;
          reloj.avanzar(azar() ** 3 * 900);
          await new Promise(setImmediate);
        }
        // Los de la sala siguen ahí, tocando, y del que se cayó no queda nada
        reloj.avanzar(MS_CALLADO + MS_HOLA * 2);
        assert.ok(soltado);
        assert.deepEqual(colgadas, [], `semilla ${s}`);
        const vivos = new Set([AQUI, ...as.map(a => `sala:${a.id}`)]);
        for (const a of as) for (const [k, manos] of a.pulsados._manos) for (const quien of manos.keys()) assert.ok(vivos.has(quien), `semilla ${s}: ${quien} aún tiene ${k}`);
        // Se paran todos
        for (const a of as) {
          manda = a;
          HACER.soltarMando(a);
          for (const k of a.teclas) a.pulsados.soltar(k);
          reloj.avanzar(azar() * 30);
        }
        manda = null;
        red.perdida = 0;
        for (const a of as) for (const b of as) if (a !== b) red.conectar(a.id, b.id);
        reloj.avanzar(30000 + MS_CALLADO + MS_HOLA * 10);
        for (let i = 0; i < 20; i++) { await espera(0); reloj.avanzar(300); }
        comprobar(as, `semilla ${s}`);
      } finally {
        document.removeEventListener('synth:userInteraction', gesto);
        for (const a of as) { a.pararMuestreo(); a.enlace.detener(); }
        document.body.innerHTML = '';
      }
    });
  }
});
