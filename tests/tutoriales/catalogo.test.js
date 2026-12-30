/**
 * Todos los tutoriales del catálogo, recorridos de principio a fin sobre un Synthi de mentira: que lo que
 * señalan exista, que ningún paso venga ya hecho, que «Hazlo por mí» lo haga y que no falte un texto.
 * Uno nuevo queda cubierto con solo añadirlo al catálogo.
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { synthiDeFabrica } from './comun.js';
import { Metas, metasDe, pinDe } from '../../src/assets/js/tutoriales/metas.js';
import { celdaDe, numerosDe } from '../../src/assets/js/tutoriales/filas.js';
import { dibujar } from '../../src/assets/js/tutoriales/dibujos.js';
import { Guia } from '../../src/assets/js/tutoriales/guia.js';
import { TUTORIALES, CURSOS, ENLACES } from '../../src/assets/js/tutoriales/catalogo.js';

const { default: es } = await import('../../src/assets/js/tutoriales/textos/es.js');
const { oscillatorConfig } = await import('../../src/assets/js/configs/index.js');
const CARPETA = new URL('../../src/assets/js/tutoriales/', import.meta.url);
const LOG = 'synthigme-fader-linear-response';

describe('Tutoriales: el catálogo', () => {
  afterEach(() => localStorage.clear());

  it('los nombres no se repiten, ni los de los pasos de uno', () => {
    assert.equal(new Set(TUTORIALES.map(t => t.id)).size, TUTORIALES.length);
    for (const t of TUTORIALES) {
      assert.equal(new Set(t.pasos.map(p => p.id)).size, t.pasos.length, t.id);
      assert.ok(t.version >= 1 && t.minutos >= 1 && CURSOS.includes(t.curso), t.id);
      if (t.antes) assert.ok(TUTORIALES.findIndex(o => o.id === t.antes) < TUTORIALES.indexOf(t) && t.antes !== t.id, `${t.id}: antes`);
    }
    for (const c of CURSOS) assert.ok(TUTORIALES.some(t => t.curso === c), c);
  });

  for (const lineal of [true, false]) {
    for (const tutorial of TUTORIALES) {
      it(`«${tutorial.id}» se recorre entero, con los faders ${lineal ? 'lineales' : 'logarítmicos'}`, async () => {
        localStorage.setItem(LOG, String(lineal));
        const { app, leer, poner, vista, fabrica } = synthiDeFabrica();
        const metas = new Metas(app, vista);
        vista.hacer = (clave) => metas.apuntar(clave);
        try {
          const guia = new Guia({ tutorial, metas, leer, poner, fabrica });
          await guia.empezar();
          for (const [i, paso] of tutorial.pasos.entries()) {
            assert.equal(guia.paso, paso);
            for (const m of metasDe(paso)) assert.ok(metas.existe(m), `${paso.id}: no hay lo que pide`);
            guia.comprobar();
            assert.deepEqual(guia.rotos, [], `${paso.id}: lo montado no está`);
            // Mirar no pide nada
            assert.equal(guia.cumplido, !!paso.meta.mira, `${paso.id} ya viene hecho`);
            for (const [n, meta] of metasDe(paso).entries()) {
              assert.equal(guia.cumplido, !!meta.mira, `${paso.id}: hecho antes de acabar`);
              if (!meta.mira) assert.equal(guia.parte, n, `${paso.id}: se señala lo primero que falta`);
              metas.hacer(meta);
              guia.comprobar();
            }
            assert.equal(guia.cumplido, true, `${paso.id}: «Hazlo por mí» no lo hace`);
            assert.deepEqual(guia.rotos, [], `${paso.id} estropea uno de antes`);
            if (paso.compara) {
              const ahora = leer().modules;
              guia.comparar();
              assert.notDeepEqual(leer().modules, ahora, `${paso.id}: comparar no cambia nada`);
              guia.comparar();
              assert.deepEqual(leer().modules, ahora, `${paso.id}: no vuelve de comparar`);
            }
            await guia.siguiente();
            assert.equal(guia.fin, i === tutorial.pasos.length - 1);
          }
        } finally {
          metas.quitar();
        }
      });
    }
  }

  for (const tutorial of TUTORIALES) {
    it(`«${tutorial.id}» se puede dejar en cualquier paso y seguirlo otro día, volver atrás y repetir`, async () => {
      const { app, leer, poner, vista, fabrica } = synthiDeFabrica();
      const metas = new Metas(app, vista);
      vista.hacer = (clave) => metas.apuntar(clave);
      const guiaNueva = () => new Guia({ tutorial, metas, leer, poner, fabrica });
      const empieza = (guia, paso, como) => {
        assert.equal(guia.paso, paso, como);
        assert.deepEqual(guia.rotos, [], `${paso.id}, ${como}: falta lo de antes`);
        // La vista no se guarda: al volver está el Synthi entero, y si es lo que se pedía, ya está
        if (!paso.meta.vista) assert.equal(guia.cumplido, !!paso.meta.mira, `${paso.id}, ${como}: ya viene hecho`);
      };
      try {
        const guia = guiaNueva();
        await guia.empezar();
        for (const [i, paso] of tutorial.pasos.entries()) {
          vista.ir('entero');
          const recienEmpezado = JSON.stringify(guia.apunte());
          for (const meta of metasDe(paso)) { metas.hacer(meta); guia.comprobar(); }
          const hecho = JSON.stringify(guia.apunte());
          for (const [apunte, como] of [[recienEmpezado, 'con su foto'], [JSON.stringify({ paso: paso.id, version: -1 }), 'de otra versión']]) {
            await poner(fabrica);
            vista.ir('entero');
            const otra = guiaNueva();
            await otra.empezar(JSON.parse(apunte));
            empieza(otra, paso, como);
            if (i > 0) {
              await otra.atras();
              empieza(otra, tutorial.pasos[i - 1], `atrás, ${como}`);
            }
          }
          // Dejado con el paso hecho: al volver se puede acabar otra vez
          const otra = guiaNueva();
          await otra.empezar(JSON.parse(hecho));
          for (const meta of metasDe(paso)) { metas.hacer(meta); otra.comprobar(); }
          assert.ok(otra.cumplido, `${paso.id}: no se puede acabar al volver`);
          assert.deepEqual(otra.rotos, [], `${paso.id}: dejado hecho, al volver falta algo`);
          vista.ir('entero');
          await guia.repetir();
          empieza(guia, paso, 'repetido');
          for (const meta of metasDe(paso)) { metas.hacer(meta); guia.comprobar(); }
          await guia.siguiente();
        }
        assert.ok(guia.fin);
      } finally {
        metas.quitar();
      }
    });
  }

  it('todo mando que pide un paso se puede iluminar', () => {
    const { mandos } = synthiDeFabrica();
    for (const t of TUTORIALES) for (const p of t.pasos) for (const { mando, mover } of metasDe(p)) {
      if (mando ?? mover) assert.ok(mandos.get(mando ?? mover).el(), `${t.id}/${p.id}: ${mando ?? mover}`);
    }
  });

  it('lo que piden cabe en el recorrido del mando', () => {
    for (const t of TUTORIALES) {
      const metas = [t, ...t.pasos].flatMap(p => [...(p.monta ?? []), ...(p.compara ?? []), ...(p.meta ? metasDe(p) : [])]);
      for (const meta of metas) {
        if (!(meta.mando || meta.mover) || 'es' in meta || typeof meta.poner === 'string') continue;
        const { mandos } = synthiDeFabrica();
        const clave = meta.mando ?? meta.mover;
        const mando = mandos.get(clave);
        const valores = [...(meta.entre ?? []), ...(meta.log?.entre ?? []), meta.poner, meta.log?.poner, meta.de, meta.a].filter(v => v !== undefined);
        for (const v of valores) {
          mando.poner(v);
          assert.ok(Math.abs(mando.leer() - v) < 1e-9, `${t.id}: ${clave} no llega a ${v}`);
        }
      }
    }
  });

  it('el Synthi de mentira tiene los recorridos de los osciladores de verdad', () => {
    const { mandos } = synthiDeFabrica();
    const knobs = oscillatorConfig.defaults?.knobs ?? oscillatorConfig.knobs;
    for (const [k, clave] of [['sineLevel', 'osc/1/sineLevel'], ['frequency', 'osc/1/frequency']]) {
      const m = mandos.get(clave);
      m.poner(999);
      assert.equal(m.leer(), knobs[k].max, k);
    }
  });

  it('no falta ni sobra un texto', () => {
    assert.deepEqual(Object.keys(es.tutoriales), TUTORIALES.map(t => t.id));
    for (const t of TUTORIALES) {
      const x = es.tutoriales[t.id];
      const suena = t.monta || t.pasos.some(p => !metasDe(p)[0].mira);
      for (const k of ['titulo', 'portada']) assert.ok(x[k], `${t.id}: ${k}`);
      for (const k of ['titulo', 'texto']) assert.ok(x.fin[k], `${t.id}: fin.${k}`);
      assert.equal(!!x.montado, !!t.monta, `${t.id}: lo montado se dice en la portada`);
      // Lo que se tenía puesto se guarda: se dice siempre que algo vaya a cambiar
      if (suena) assert.match(`${x.portada} ${x.montado ?? ''}`, /se guarda y vuelve/, t.id);
      assert.deepEqual(Object.keys(x.pasos), t.pasos.map(p => p.id));
      for (const paso of t.pasos) {
        const { id, compara, dibujo } = paso;
        const metas = metasDe(paso);
        const [meta] = metas;
        const deEste = [
          'titulo', ...(meta.mira ? ['texto'] : ['nombre', 'donde', 'raton', 'dedo', 'hecho']),
          ...(compara ? ['antes', 'ahora'] : []), ...(dibujo ? ['pie'] : [])
        ];
        for (const k of deEste) assert.ok(x.pasos[id][k], `${t.id}/${id}: ${k}`);
        for (const k of Object.keys(x.pasos[id])) assert.ok(k === 'dato' || deEste.includes(k), `${t.id}/${id}: sobra ${k}`);
        if (dibujo) assert.match(dibujar(dibujo), /^<svg/, `${t.id}/${id}: dibujo`);
        // Los números de un pin los pone la matriz: ni escritos a mano, ni huecos donde no hay pin
        // De un paso con varias cosas, en lo que se dice de cada una
        const deCada = ['nombre', 'donde', 'raton', 'dedo'];
        for (const [n, m] of metas.entries()) {
          if (metas.length > 1) for (const k of deCada) assert.equal(x.pasos[id][k].length, metas.length, `${t.id}/${id}: ${k}, uno por cosa`);
          const suyo = Object.entries(x.pasos[id]).map(([k, v]) => (metas.length > 1 && deCada.includes(k) ? v[n] : v));
          const huecos = suyo.join(' ').match(/\{\w+\}/g) ?? [];
          assert.deepEqual([...new Set(huecos)].sort(), pinDe(m) ? ['{columna}', '{fila}'] : [], `${t.id}/${id}, ${n + 1}`);
        }
      }
    }
  });

  it('de la tarjeta, el menú y los avisos no falta un texto, ni sobra ninguno', () => {
    const codigo = readdirSync(CARPETA).filter(f => f.endsWith('.js')).map(f => readFileSync(new URL(f, CARPETA), 'utf8')).join('\n');
    const usados = new Set([...codigo.matchAll(/\b(?:ui|textos|_ui|t)\.(\w+)/g)].map(m => m[1]));
    const pedidos = new Set([...codigo.matchAll(/(?<![\w.])ui\.(\w+)/g)].map(m => m[1]));
    for (const k of pedidos) assert.ok(k in es.ui, `falta ui.${k}`);
    // Los que se eligen por cómo se mira: ui[lejos]
    const elegidos = ['acercate', 'acercateMas'];
    for (const k of Object.keys(es.ui)) assert.ok(usados.has(k) || elegidos.includes(k), `sobra ui.${k}`);
  });

  it('la fuente se cita entera: el libro, con su año o diciendo que no lo lleva, y las páginas', () => {
    assert.deepEqual(Object.keys(es.cursos), CURSOS);
    for (const t of TUTORIALES) for (const { libro, paginas } of t.fuentes ?? []) {
      assert.match(es.fuentes[libro] ?? '', /\b(19|20)\d\d\b|sin fecha/, `${t.id}: ${libro}`);
      assert.ok(paginas.length && paginas.every(Number.isInteger), `${t.id}: páginas`);
    }
  });

  it('una obra se monta desde el Synthi vacío, con cada pin en su paso, y al acabar se ofrece guardarla', () => {
    const obras = TUTORIALES.filter(t => t.curso === 'obras');
    assert.ok(obras.length);
    assert.equal(CURSOS.at(-1), 'obras');
    for (const t of obras) {
      assert.ok(!t.monta.some(m => m.pin), `${t.id}: viene con pines puestos`);
      assert.ok([t.pasos[0].meta].flat().some(m => m.pin?.[2].startsWith('salida/')), `${t.id}: el primer paso no suena`);
      assert.match(es.tutoriales[t.id].fin.texto, new RegExp(es.ui.guardar));
    }
  });

  it('el bajo que se contesta: tres notas, y la derecha sin topar, que es como se ha medido', () => {
    const obra = TUTORIALES.find(t => t.id === 'un-bajo-que-se-contesta');
    const de = (mando) => obra.monta.find(m => m.mando === mando).poner;
    // En 2 la derecha llega a 1; con el pulso del 10 en 0,36 son cuatro notas, y se pisan con la respuesta
    assert.equal(de('salida/2/level'), 1.5);
    assert.equal(de('osc/10/pulseWidth'), 0.34);
    assert.deepEqual(['decay', 'sustain', 'release'].map(k => de(`env/1/${k}`)), [5, 9, 1]);
    assert.ok([obra.pasos.at(-1).meta].flat().every(m => m.mando === 'eco/feedback' && m.entre[1] < 9.5), 'el eco oscilaría solo');
  });

  it('las páginas de fuera tienen nombre y dirección segura, y ninguna sobra', () => {
    const usadas = new Set(TUTORIALES.flatMap(t => [t, ...t.pasos]).flatMap(q => q.enlaces ?? []));
    assert.deepEqual([...usadas].sort(), Object.keys(ENLACES).sort());
    assert.deepEqual(Object.keys(es.enlaces), Object.keys(ENLACES));
    for (const [id, url] of Object.entries(ENLACES)) assert.equal(new URL(url).protocol, 'https:', id);
  });

  it('desde el primero se dice de quién es este Synthi: el Gabinete de Cuenca y la Universidad que lo custodia', () => {
    const [primero] = TUTORIALES;
    assert.ok(primero.enlaces.includes('fuzzygab'));
    for (const texto of [es.tutoriales[primero.id].portada, JSON.stringify(es.tutoriales['el-gabinete-de-cuenca'])]) {
      for (const quien of [/Gabinete de Música Electroacústica de Cuenca/, /Universidad de Castilla-La Mancha/]) assert.match(texto, quien);
    }
    const historia = TUTORIALES.filter(t => t.curso === 'historia');
    assert.ok(historia.some(t => t.id === 'el-gabinete-de-cuenca'));
    for (const t of historia.slice(0, 2)) assert.match(JSON.stringify(es.tutoriales[t.id]), /Universidad de Castilla-La Mancha/, t.id);
  });

  it('los textos de la tarjeta no dejan huecos sin nombre', () => {
    const todo = JSON.stringify(es);
    assert.ok(!/undefined|\{\}/.test(todo));
  });
});
