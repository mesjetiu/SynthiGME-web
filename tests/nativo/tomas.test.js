// Las dieciséis salidas y las catorce entradas del programa, con un JACK de mentira (jackDeMentira.cpp) que da un tono a cada entrada y apunta cada salida.
// Con un PipeWire de verdad: node nativo/tomas.mjs. Compilado con VIGILAR: si el hilo del sonido pide memoria, aborta.
import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONTEXTO } from '../../motor/contexto.js';
import { TOMAS } from '../../src/assets/js/multicanal.js';

const salta = process.platform !== 'linux' ? 'solo en Linux' : spawnSync('g++', ['--version']).status !== 0 ? 'no hay g++ en este ordenador' : false;
const ms = (x) => new Promise(r => setTimeout(r, x));
const NIVELES = TOMAS.salidas.map((_, i) => 1 / (1 + i % 4));
const tono = (k, t, hz) => Math.fround(0.5 * Math.fround(Math.sin(2 * Math.PI * (110 * (k + 1) * t / hz % 1))));
const db = (x) => 20 * Math.log10(x);

describe('las tomas', { skip: salta }, () => {
  let d, programa; const hijos = [];
  before(() => {
    d = mkdtempSync(join(tmpdir(), 'synthi-tomas-')); programa = join(d, 'synthigme-sonido');
    const sin = process.env.ASAN ? '-fsanitize=address,undefined -g' : process.env.TSAN ? '-fsanitize=thread -g' : '-DVIGILAR';
    execFileSync('bash', ['nativo/compilar.sh', 'linux', d], { env: { ...process.env, OPCIONES: sin } });
    execFileSync('g++', ['-std=c++17', '-shared', '-fPIC', '-pthread', 'tests/nativo/jackDeMentira.cpp', '-o', join(d, 'libjack.so.0')]);
  });
  afterEach(() => { for (const p of hijos.splice(0)) p.kill('SIGKILL'); });   // si una prueba falla, que no se quede esperando al programa
  after(() => rmSync(d, { recursive: true, force: true }));

  /** El programa en marcha y la ventana de mentira delante. `manda(hacer, ...antes)`: lo que se haga en el grafo, en una tanda, con esas órdenes del programa delante */
  async function abrir({ hz = 48000, canales = 2, ...env } = {}) {
    const g = mkdtempSync(join(d, 'g-')), l = []; let resto = '';
    const p = spawn(programa, ['--grafo', '--salida', 'jack', '--canales', String(canales)], { env: { ...process.env, LD_LIBRARY_PATH: d, JACK_GRABA: g, JACK_HZ: String(hz), ...env }, stdio: ['pipe', 'pipe', 'inherit'] });
    hijos.push(p); p.stdout.on('data', (x) => { const t = (resto + x).split('\n'); resto = t.pop(); l.push(...t.map(y => JSON.parse(y))); });
    const cerrado = new Promise(r => { p.on('close', r); });
    const llega = async (f) => { for (let i = 0; i < 500; i++) { const x = l.findLast(f); if (x) return x; await ms(10); } throw new Error(`no llega: ${JSON.stringify(l.filter(x => x.hora === undefined).slice(-5))}`); };
    const { listo } = await llega(x => x.listo);
    let lineas = []; const c = CONTEXTO({ frecuencia: hz, canales, hora: () => 0, mandar: (x) => lineas.push(...x) }), ctx = new c.clases.AudioContext();
    return {
      p, ctx, l, llega, listo, cerrado,
      manda(hacer, ...antes) { hacer(); c.vaciar(); p.stdin.write(`${[...antes, ...lineas].join('\n')}\n! ya\n`); lineas = []; },
      fuente: (n) => ctx.createMediaStreamSource({ getAudioTracks: () => [{ getSettings: () => ({ channelCount: n }) }] }),
      async cuentas() { const n = l.length; p.stdin.write('! cuentas\n'); return (await llega(x => x.cuentas && l.indexOf(x) >= n)).cuentas; },
      async cierra() { p.stdin.write('! fin\n'); assert.equal(await cerrado, 0); assert.deepEqual(l.filter(x => x.aviso), []); },
      sale(nombre) { const f = join(g, `${nombre}.f32`); if (!existsSync(f)) return null; const b = readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.length >> 2); },
      cables: () => readFileSync(join(g, 'cables'), 'utf8').trim().split('\n')
    };
  }
  /** Las catorce entradas, cada una a su salida con su nivel; «Send 3», una continua de 0,25, y «Send 4», una de 2 */
  const todas = (v) => {
    const { ctx } = v; ctx.destination.channelCount = 16; ctx.destination.channelInterpretation = 'discrete';
    const juntas = ctx.createChannelMerger(16), sueltas = ctx.createChannelSplitter(14); v.fuente(14).connect(sueltas); juntas.connect(ctx.destination);
    for (let k = 0; k < 14; k++) { const a = ctx.createGain(); a.gain.value = NIVELES[k]; sueltas.connect(a, k); a.connect(juntas, 0, k); }
    for (const [k, x] of [[14, 0.25], [15, 2]]) { const f = ctx.createConstantSource(); f.offset.value = x; f.connect(juntas, 0, k); f.start(); }
  };
  /** A qué retraso va el tono `k` en `x`, y lo más que se aparta, desde `de` */
  const busca = (x, k, nivel, hz, de, cuantas = 4800) => {
    let mejor = { peor: Infinity };
    for (let r = 0; r <= 8192 && mejor.peor > 1e-6; r++) {
      let peor = 0; for (let i = de; i < de + cuantas && peor < mejor.peor; i++) peor = Math.max(peor, Math.abs(x[i] - nivel * tono(k, i - r, hz)));
      if (peor < mejor.peor) mejor = { retraso: r, peor };
    }
    return mejor;
  };

  it('se llaman como en la ventana, y en su orden; el micrófono, a los primeros amplificadores; y quitarlas las quita', async () => {
    const v = await abrir({ JACK_BLOQUE: '256' });
    v.manda(() => todas(v), '! tomas si', '! entradas 14'); await v.llega(x => x.tomas === true); await v.llega(x => x.entradas === 14);
    v.manda(() => {}, '! entradas 0', '! tomas no'); await v.llega(x => x.tomas === false); await ms(200); await v.cierra();
    const c = v.cables(), con = (que) => c.filter(x => x.startsWith(`${que} `)).map(x => x.replace(`${que} SynthiGME:`, ''));
    assert.deepEqual(con('sale'), ['salida_1', 'salida_2', ...TOMAS.salidas]); assert.deepEqual(con('entra'), TOMAS.entradas);
    assert.deepEqual(con('quita').sort(), [...TOMAS.salidas, ...TOMAS.entradas].sort());
    assert.deepEqual(c.filter(x => x.startsWith('une')).slice(2), ['une SynthiGME:Pan 1-4 L > Tarjeta:playback_1', 'une SynthiGME:Pan 1-4 R > Tarjeta:playback_2', 'une Micro:capture_1 > SynthiGME:input_amp_1', 'une Micro:capture_2 > SynthiGME:input_amp_2']);
  });

  for (const [bloque, hz] of [['64', 48000], ['128', 44100], ['256', 48000], ['441', 48000], ['1024', 44100], ['2048', 48000]]) it(`cada una en la suya y nada en las demás, en la misma muestra, con bloque de ${bloque} a ${hz}`, async () => {
    const v = await abrir({ hz, JACK_BLOQUE: bloque });
    v.manda(() => todas(v), '! tomas si', '! entradas 14'); await v.llega(x => x.entradas === 14); await ms(900);
    const { entradas } = await v.cuentas(); await v.cierra();
    const canales = TOMAS.salidas.map(n => v.sale(n)), de = canales[0].length - 9600, retrasos = new Set();
    for (let k = 0; k < 14; k++) { const r = busca(canales[k], k, NIVELES[k], hz, de); assert.ok(r.peor < 1e-7, `${TOMAS.salidas[k]}: se aparta ${db(r.peor)} dB`); retrasos.add(r.retraso); }
    assert.equal(retrasos.size, 1, `van a distinto paso: ${[...retrasos]}`);
    const r = [...retrasos][0], n = +bloque;   // entra y sale en el mismo bloque; si no es múltiplo de 128, lo que el grafo tenga que esperar para juntar los suyos
    if (n % 128) assert.ok(r > 0 && r < 255, `retraso de ${r} muestras`); else assert.equal(r, 0);
    assert.ok(canales[14].subarray(de).every(x => x === 0.25) && canales[15].subarray(de).every(x => x === 2), 'las continuas no salen exactas');   // un 2 sale 2: no se recorta
    assert.ok(v.sale('salida_1').subarray(de).every(x => x === 0) && v.sale('salida_2').subarray(de).every(x => x === 0), 'con las dieciséis, las dos de siempre callan');
    assert.deepEqual([entradas.cortes, entradas.saltos, entradas.perdidas, entradas.rotas], [0, 0, 0, 0]);
  });

  it('de estéreo a las dieciséis y vuelta, sonando: baja y sube en rampa, y no se pierde', async () => {
    const v = await abrir({ JACK_BLOQUE: '256' }); let juntas; const { ctx } = v;
    v.manda(() => { const f = ctx.createConstantSource(); f.offset.value = 0.5; v.f = f; f.connect(ctx.destination); f.start(); }); await ms(300);
    for (let vez = 0; vez < 2; vez++) {
      v.manda(() => { v.f.disconnect(); ctx.destination.channelCount = 16; ctx.destination.channelInterpretation = 'discrete'; juntas = ctx.createChannelMerger(16); juntas.connect(ctx.destination); v.f.connect(juntas, 0, 4); }, '! tomas si'); await ms(300);
      v.manda(() => { v.f.disconnect(); juntas.disconnect(); ctx.destination.channelCount = 2; ctx.destination.channelInterpretation = 'speakers'; v.f.connect(ctx.destination); }, '! tomas no'); await ms(300);
    }
    await v.cierra();
    const a = v.sale('salida_1'), b = v.sale('Out 1'), n = Math.min(a.length, b.length), suma = a.map((x, i) => x + (b[i] ?? 0));
    let salto = 0, callado = 0, peor = 0; const nace = a.findIndex(x => x !== 0);
    for (let i = nace + 1; i < suma.length; i++) { salto = Math.max(salto, Math.abs(suma[i] - suma[i - 1])); callado = suma[i] === 0 ? callado + 1 : 0; peor = Math.max(peor, callado); }
    assert.ok(salto <= 0.5 * Math.PI / 2 / 240 * 1.01, `un salto de ${salto}`);
    assert.ok(peor < 48000 * 0.06, `callado ${peor / 48} ms`); assert.equal(suma.at(-1), 0.5); assert.ok(b.subarray(0, n).some(x => x === 0.5), 'por Out 1 no ha llegado a salir');
  });

  // Así lo hace la ventana: pregunta si puede, y solo entonces monta lo suyo (motor/ventana.js)
  it('pedidas solas, esperan calladas a lo que viene detrás; y si no viene nada, a los 500 ms suben', async () => {
    for (const viene of [true, false]) {
      const v = await abrir({ JACK_BLOQUE: '256' }), { ctx } = v; let juntas;
      v.manda(() => { const f = v.f = ctx.createConstantSource(); f.offset.value = 0.5; f.connect(ctx.destination); f.start(); }); await ms(300);
      v.p.stdin.write('! tomas si\n'); await v.llega(x => x.tomas === true); await ms(viene ? 200 : 900);
      if (viene) { v.manda(() => { v.f.disconnect(); ctx.destination.channelCount = 16; ctx.destination.channelInterpretation = 'discrete'; juntas = ctx.createChannelMerger(16); juntas.connect(ctx.destination); v.f.connect(juntas, 0, 4); }); await ms(300); }
      await v.cierra();
      const a = v.sale('salida_1'), b = v.sale(viene ? 'Out 1' : 'Pan 1-4 L'), calla = a.findLastIndex(x => x !== 0), sube = b.findIndex(x => x !== 0), espera = (sube - calla) / 48;
      assert.ok(a[calla - 480] === 0.5 && sube > 0 && b.at(-1) === 0.5, 'no ha llegado a sonar antes y después');
      if (viene) { assert.ok(espera >= 190 && espera < 400, `callado ${espera} ms`); assert.ok(v.sale('Pan 1-4 L').every(x => x === 0), 'ha subido antes de que llegara lo que venía detrás'); }
      else assert.ok(espera >= 490 && espera < 650, `sin nada detrás, callado ${espera} ms`);
    }
  });

  it('quitadas justo al callar, no repiten lo último que dieron', async () => {
    execFileSync('g++', ['-std=c++17', '-O1', '-pthread', '-D_USE_MATH_DEFINES', 'tests/nativo/quitarTomas.cpp', '-o', join(d, 'quitar'), '-ldl']);
    const g = mkdtempSync(join(d, 'g-')); execFileSync(join(d, 'quitar'), { env: { ...process.env, LD_LIBRARY_PATH: d, JACK_GRABA: g, JACK_BLOQUE: '4096' } });
    const b = readFileSync(join(g, 'Out 1.f32')), x = new Float32Array(b.buffer, b.byteOffset, b.length >> 2); let veces = 0; for (let i = 1; i < x.length; i++) if (x[i] && !x[i - 1]) veces++;
    assert.equal(veces, 1, `«Out 1» ha empezado a sonar ${veces} veces`);
  });

  it('todo a tope: las catorce a ×3,55 con su tope, sumadas en las dieciséis y de vuelta por el cable, poniéndolas y quitándolas sin parar', async () => {
    const v = await abrir({ JACK_BLOQUE: '256', JACK_VUELTA: 'jack' }), { ctx } = v, { destination: sal } = ctx, suma = ctx.createGain();
    const ancho = (n) => { sal.channelCount = n; sal.channelInterpretation = n === 2 ? 'speakers' : 'discrete'; };
    v.manda(() => {   // con el signo cambiado, da vueltas de un tope al otro
      const s = ctx.createChannelSplitter(14); v.fuente(14).connect(s); ancho(16); const juntas = ctx.createChannelMerger(16); juntas.connect(sal); for (let k = 0; k < 16; k++) suma.connect(juntas, 0, k);
      for (let k = 0; k < 14; k++) { const g = ctx.createGain(), t = ctx.createWaveShaper(); g.gain.value = -3.55; t.curve = new Float32Array([-1, 0, 1]); s.connect(g, k); g.connect(t); t.connect(suma); }
      const f = ctx.createConstantSource(); f.offset.value = 0.1; f.connect(suma); f.start();
    }, '! tomas si', '! entradas 14'); await v.llega(x => x.entradas === 14); await ms(300);
    for (let i = 0; i < 12; i++) { v.manda(() => ancho(2), '! tomas no', ...(i % 3 ? [] : ['! entradas 0'])); await ms(i * 3); v.manda(() => ancho(16), '! tomas si', ...(i % 3 ? [] : ['! entradas 14'])); await ms(40 - i * 3); }
    await ms(500); const { entradas, avisos_perdidos } = await v.cuentas(); await v.cierra();
    for (const n of TOMAS.salidas) { const x = v.sale(n); assert.ok(x.every(y => Math.abs(y) <= 14.2), `«${n}» se pasa, o da algo que no es un número`); for (const s of [-1, 1]) assert.ok(x.subarray(-4800).some(y => s * y > 13), `«${n}» no llega al tope de ${s * 14}`); }
    assert.deepEqual([entradas.canales, entradas.cortes, entradas.saltos, entradas.perdidas, entradas.rotas, avisos_perdidos], [14, 0, 0, 0, 0, 0]);
  });

  it('la frecuencia, la de la tarjeta, y no la que se le pide: medio segundo a 44.100 dura lo suyo', async () => {
    const v = await abrir({ hz: 44100, JACK_BLOQUE: '256', JACK_ANTES: '48000' }); assert.equal(v.listo.hz, 44100);
    v.manda(() => { const j = v.ctx.createChannelMerger(2); j.connect(v.ctx.destination); for (const k of [0, 1]) { const f = v.ctx.createConstantSource(); f.offset.value = 0.5; f.connect(j, 0, k); f.start(0.5 + k / 2); } }); await ms(1300); await v.cierra();
    const nace = (n) => v.sale(n).findIndex(x => x === 0.5), dura = nace('salida_2') - nace('salida_1'); assert.ok(Math.abs(dura - 22050) <= 1, `medio segundo dura ${dura} muestras`);
  });

  /** La senoidal de `f` en x[de…]: cuánto tiene, lo que sobra contra ella en dB, y su fase */
  const seno = (x, de, n, f, hz) => {
    let a = 0, b = 0; const w = 2 * Math.PI * f / hz; for (let i = 0; i < n; i++) { a += x[de + i] * Math.cos(w * i); b += x[de + i] * Math.sin(w * i); } a *= 2 / n; b *= 2 / n;
    let r = 0; for (let i = 0; i < n; i++) r += (x[de + i] - a * Math.cos(w * i) - b * Math.sin(w * i)) ** 2; return { nivel: Math.hypot(a, b), sobra: 10 * Math.log10(2 * r / n / (a * a + b * b)), fase: Math.atan2(a, b) };
  };
  for (const [como, dieciseis, mas] of [['las dieciséis', true, {}], ['en estéreo', false, {}], ['sin que avise nadie', false, { JACK_SIN_AVISO: '1' }]]) it(`la tarjeta cambia de frecuencia sonando y se sigue oyendo, afinado: ${como}`, async () => {
    const SALTOS = [44100, 96000, 48000], n = dieciseis ? 16 : 2, f = (k) => k % 2 ? 15000 : 1000, nivel = (k) => Math.fround((k + 2) / 20);
    const suena = async (v, cuanto) => {
      v.manda(() => {
        const j = v.ctx.createChannelMerger(n); if (dieciseis) { v.ctx.destination.channelCount = 16; v.ctx.destination.channelInterpretation = 'discrete'; } j.connect(v.ctx.destination);
        // El motor no tiene osciladores de los del navegador: 384 muestras, que son ciclos enteros de las dos, dando vueltas en un retardo (256 y las 128 del lazo)
        const tonos = [0, 1].map(k => {
          const r = v.ctx.createDelay(1); r.delayTime.value = 256 / 48000; r.connect(r);
          for (let t = 0; t < 8; t++) {                    // a 48 cada una, que en un parámetro caben 64 citas
            const o = v.ctx.createConstantSource(); o.offset.value = 0; o.connect(r); o.start();
            for (let i = 0; i <= 48; i++) o.offset.setValueAtTime(i < 48 ? Math.sin(2 * Math.PI * (f(k) * i / 48000 % 1)) : 0, (28800 + t * 48 + i - 0.5) / 48000);
          }
          return r;
        });
        for (let k = 0; k < n; k++) { const g = v.ctx.createGain(); g.gain.value = nivel(k); tonos[k % 2].connect(g); g.connect(j, 0, k); }
      }, ...(dieciseis ? ['! tomas si'] : []));
      await ms(cuanto);
    };
    const v = await abrir({ JACK_BLOQUE: '256', JACK_SALTA: `${SALTOS}`, ...mas }); await suena(v, 4300); const c = await v.cuentas(); await v.cierra();
    assert.deepEqual(v.l.filter(x => x.frecuencia), SALTOS.map(tarjeta => ({ frecuencia: { tarjeta, motor: 48000 } }))); assert.equal(c.relojes ?? c.otro_reloj, 0); assert.equal(c.saltos, 0);
    const horas = v.l.filter(x => x.hora !== undefined).map(x => x.hora); assert.ok(horas.every((h, i) => !i || h > horas[i - 1]), 'la hora retrocede');
    const cambios = v.cables().filter(x => x.startsWith('cambia ')).map(x => x.split(' ').slice(1).map(Number)); assert.equal(cambios.length, 3);
    for (let k = 0; k < n; k++) {
      const x = v.sale(dieciseis ? TOMAS.salidas[k].nombre ?? TOMAS.salidas[k] : `salida_${k + 1}`);
      for (const [de, hz] of cambios) {
        const A = nivel(k), N = hz / 4, p = seno(x, de + hz * 0.3 | 0, N, f(k), hz), q = seno(x, (de + hz * 0.3 | 0) + N, N, f(k), hz), que = `${como}, canal ${k + 1}, ${hz}`;
        assert.ok(Math.abs(p.nivel / A - 1) < 0.005, `${que}: nivel ${p.nivel}, y es ${A}`); assert.ok(p.sobra < (k % 2 ? -70 : -90), `${que}: sobra ${p.sobra} dB`);
        const giro = (q.fase - p.fase - 2 * Math.PI * f(k) / 4) / (2 * Math.PI), cents = 1200 * Math.log2(1 + (giro - Math.round(giro)) * 4 / f(k)); assert.ok(Math.abs(cents) < 1, `${que}: ${cents} cents`);
        if (process.env.CIFRAS && k < 2) console.log(`${que}: sobra ${p.sobra.toFixed(1)} dB, ${cents.toExponential(1)} cents, nivel ${(20 * Math.log10(p.nivel / A)).toFixed(3)} dB`);
        if (k % 2) continue;
        let salto = 0; for (let i = de - 10; i < de + hz * 0.25; i++) salto = Math.max(salto, Math.abs(x[i] - x[i - 1])); const suyo = A * 2 * Math.PI * 1000 / Math.min(hz, 44100); assert.ok(salto < suyo * 1.1, `${que}: salta ${salto}, y una senoidal así, ${suyo}`);
      }
    }
    if (dieciseis || mas.JACK_SIN_AVISO) return;
    // Antes de cambiar, y al volver a la del motor, las mismas muestras que si no hubiera cambiado nunca
    const w = await abrir({ JACK_BLOQUE: '256' }); await suena(w, 4600); await w.cierra();
    const x = v.sale('salida_1'), y = w.sale('salida_1'), nace = (z) => z.findIndex(s => s !== 0), X = nace(x), Y = nace(y), igual = (a, b, n) => { for (let i = 0; i < n; i++) if (x[a + i] !== y[b + i]) return false; return true; };
    assert.ok(igual(X, Y, cambios[0][0] - X), 'antes de cambiar'); const de = cambios[2][0] + 300; let r = de - 60000; while (r < de && !(r >= 0 && igual(de, r, 9600))) r++;
    assert.ok(r < de, 'al volver a la de siempre');
  });

  /** De la tarjeta a la tarjeta: lo que entra por cada entrada y sale por su canal, tras cada cambio. El retraso, por la fase del tono de 110: hasta 9 ms */
  const retraso = (x, k, f, hz, de, n) => { const t = (seno(x, de, n, f, hz).fase / (2 * Math.PI) - f * de / hz) / -f, p = 1 / f; return (t % p + p) % p; };
  const cambiosDe = (v) => v.cables().filter(x => x.startsWith('cambia ')).map(x => x.split(' ').slice(1).map(Number));
  for (const [como, n, tonoDe] of [['las catorce', 14, 110], ['las catorce, desde 1.000 Hz', 14, 1000], ['en estéreo', 2, 110], ['en estéreo, desde 1.000 Hz', 2, 1000]]) it(`la tarjeta cambia de frecuencia sonando y lo que entra se sigue oyendo: ${como}`, async () => {
    const v = await abrir({ JACK_BLOQUE: '256', JACK_SALTA: '44100,96000,48000', JACK_TONO: `${tonoDe}` });
    if (n === 14) v.manda(() => todas(v), '! tomas si', '! entradas 14'); else v.manda(() => { v.fuente(2).connect(v.ctx.destination); }, '! entradas 2');
    await v.llega(x => x.entradas === n); await ms(4300); const { entradas } = await v.cuentas(); await v.cierra();
    const cambios = cambiosDe(v); assert.equal(cambios.length, 3); assert.deepEqual([entradas.canales, entradas.cortes, entradas.saltos, entradas.perdidas], [n, 0, 0, 0]);
    for (let k = 0; k < n; k++) {
      const x = v.sale(n === 14 ? TOMAS.salidas[k] : `salida_${k + 1}`), A = (n === 14 ? NIVELES[k] : 1) * 0.5, f = tonoDe * (k + 1);
      for (const [de, hz] of cambios) {
        const que = `${como}, canal ${k + 1}, ${hz}`, N = hz / 5, a = de + hz / 2, p = seno(x, a, N, f, hz), q = seno(x, a + N, N, f, hz);
        assert.ok(Math.abs(p.nivel / A - 1) < 0.005, `${que}: nivel ${p.nivel}, y es ${A}`); assert.ok(p.sobra < -90 && q.sobra < -90, `${que}: sobra ${p.sobra} y ${q.sobra} dB`);
        const giro = (q.fase - p.fase - 2 * Math.PI * f / 5) / (2 * Math.PI), cents = 1200 * Math.log2(1 + (giro - Math.round(giro)) * 5 / f); assert.ok(Math.abs(cents) < 1, `${que}: ${cents} cents`);
        // Cuánto tarda en volver, y que ni al irse ni al venir salte más que un tono así con su rampa
        // Cuándo está de vuelta: tras el último hueco. Callado del todo puede no llegar a estar: a 96.000, entre la bajada y la subida caben pocas muestras
        let vuelve = de; for (let i = de, w = Math.ceil(hz / 220); i < a; i += 16) if (!x.subarray(i, i + w).some(y => Math.abs(y) > A * 0.6)) vuelve = i + w;
        let salto = 0; for (let i = de - 10; i < a; i++) salto = Math.max(salto, Math.abs(x[i] - x[i - 1])); const suyo = A * (2 * Math.PI * f / Math.min(hz, 44100) + Math.PI / 2 / (0.005 * Math.min(hz, 44100)));
        assert.ok(vuelve > de && vuelve < a, `${que}: no baja, o no vuelve en medio segundo`); assert.ok(salto < suyo * 1.1, `${que}: salta ${salto}, y un tono así, ${suyo}`);
        const r = retraso(x, k, f, hz, a, N) * 1000; if (!k && tonoDe === 110) assert.ok(r < 5, `${que}: ${r} ms de retraso`);
        if (process.env.CIFRAS && k < 2) console.log(`${que}: sobra ${p.sobra.toFixed(1)} dB, ${cents.toExponential(1)} cents, vuelve a los ${((vuelve - de) / hz * 1000).toFixed(0)} ms, ${tonoDe === 110 ? `${r.toFixed(3)} ms de retraso` : ''}`);
      }
    }
  });

  it('lo que gastan las catorce entradas a 44.100', { skip: !process.env.CIFRAS }, async () => {
    for (const [hz, n] of [[48000, 0], [48000, 14], [44100, 0], [44100, 14]]) {
      const v = await abrir({ JACK_BLOQUE: '256', ...(hz === 48000 ? {} : { JACK_SALTA: `${hz}` }) }); v.manda(() => todas(v), '! tomas si', ...(n ? ['! entradas 14'] : [])); if (hz !== 48000) await v.llega(x => x.frecuencia); await ms(500);
      v.p.stdin.write('! cero\n'); await ms(2000); const c = await v.cuentas(); await v.cierra(); console.log(`gasto a ${hz} con ${n} entradas: ${c.gasto_mediana} %, tarde ${c.tarde}`);
    }
  });

  // Un minuto; con MINUTOS, los que se quiera. En la misma muestra de siempre: si la cola se fuera llenando o vaciando, aunque no llegara a faltar, cambiaría el retraso
  it('a otra frecuencia, rato largo: la cola ni se vacía ni se llena', { timeout: 600000 }, async () => {
    const minutos = +(process.env.MINUTOS ?? 1), v = await abrir({ JACK_BLOQUE: '256', JACK_SALTA: '44100', JACK_PRISA: process.env.TSAN ? '2' : '20' });
    v.manda(() => { v.fuente(2).connect(v.ctx.destination); }, '! entradas 2'); await v.llega(x => x.frecuencia); await ms(1000 + minutos * 3000); const { entradas } = await v.cuentas(); await v.cierra();
    assert.deepEqual([entradas.canales, entradas.cortes, entradas.mudas, entradas.saltos, entradas.perdidas], [2, 0, 0, 0, 0]); const x = v.sale('salida_1'), r = [];
    const [[cambio]] = cambiosDe(v); for (let a = cambio + 44100 * 5; a + 4410 < x.length; a += 44100) { const s = seno(x, a, 4410, 110, 44100); assert.ok(s.sobra < -90, `a los ${a / 44100} s sobra ${s.sobra} dB`); r.push(retraso(x, 0, 110, 44100, a, 4410) * 1000); }
    assert.ok(r.length > minutos * 50, `solo ${r.length} segundos`); assert.ok(Math.max(...r) - Math.min(...r) < 0.001, `el retraso va de ${Math.min(...r)} a ${Math.max(...r)} ms`);
    if (process.env.CIFRAS) console.log(`rato largo: ${r.length} s, el retraso, de ${Math.min(...r).toFixed(5)} a ${Math.max(...r).toFixed(5)} ms`);
  });

  it('el micrófono sin las tomas: dos entradas, que se abren y se cierran; y el bloque cambiando a mitad no lo deja mudo', async () => {
    const v = await abrir({ JACK_BLOQUE: '256,441' }), { ctx } = v;
    v.manda(() => { const s = ctx.createChannelSplitter(2), j = ctx.createChannelMerger(2); v.fuente(2).connect(s); s.connect(j, 0, 1); s.connect(j, 1, 0); j.connect(ctx.destination); }, '! entradas 2 Micro'); await v.llega(x => x.entradas === 2); await ms(1500);
    const { entradas } = await v.cuentas(); v.manda(() => {}, '! entradas 0'); await v.llega(x => x.entradas === 0); await ms(200); await v.cierra();
    const a = v.sale('salida_1'), b = v.sale('salida_2'); let salto = 0; for (let i = 1; i < a.length; i++) salto = Math.max(salto, Math.abs(a[i] - a[i - 1]));
    assert.ok(salto < 0.5 * 2 * Math.PI * 220 / 48000 + 0.5 * Math.PI / 2 / 240 + 1e-3, `un salto de ${salto}`); assert.ok(Math.max(...b.subarray(0, 40000)) > 0.49);
    assert.equal(a.at(-1), 0, 'cerrada, calla'); assert.equal(entradas.canales, 2); assert.ok(entradas.cortes > 0 && entradas.cortes < 10, `${entradas.cortes} cortes`);   // uno, con su rampa, cada vez que la tarjeta cambia de bloque
    assert.ok(Math.max(...a.subarray(-28000, -24000)) > 0.49, 'se ha quedado mudo');
    assert.ok(v.cables().includes('une Micro:capture_2 > SynthiGME:entrada_2'));
  });

  // Los nombres y el orden de los puertos, como los da el JACK de PipeWire: por prioridad, y con el número del puerto detrás si ya hay otro que se llama igual
  describe('el micrófono que se elige', () => {
    const dos = (n, ...x) => ['FL', 'FR'].map((c, k) => `${n}:capture_${c}${x.length ? `-${x[0] + 2 * k}` : ''}`), une = (...p) => p.map((x, k) => `une ${x} > SynthiGME:entrada_${k + 1}`);
    /** Se pide y se mira a quién queda unido y qué contesta */
    const pide = async (micros, orden) => {
      const v = await abrir({ JACK_BLOQUE: '256', JACK_MICROS: micros.join('|') }); v.manda(() => v.fuente(2).connect(v.ctx.destination), `! entradas ${orden}`); const { entradas, ...dice } = await v.llega(x => x.entradas !== undefined); assert.equal(entradas, 2);
      await v.cierra(); return { dice, unidos: v.cables().filter(x => x.startsWith('une ') && x.includes('entrada_')) };
    };
    it('el que se llama así, y no el primero que lo lleva dentro', async () => {
      assert.deepEqual(await pide([...dos('Micro 2'), ...dos('Micro')], '2 Micro'), { dice: { de: 'Micro', iguales: 1, orden: 1 }, unidos: une(...dos('Micro')) });
      assert.deepEqual(await pide([...dos('Micro 2'), ...dos('Mesa  17h/19h: "estéreo"')], '2 Mesa 17h/19h: "estéreo"'), { dice: { de: 'Mesa 17h/19h: "estéreo"', iguales: 1, orden: 1 }, unidos: une(...dos('Mesa  17h/19h: "estéreo"')) });
    });
    it('por un trozo, solo si es uno solo; y dice cuál. Si son más, o ninguno, el de la tarjeta', async () => {
      const casa = dos('*Casa'), suya = une(...dos('Casa'));
      assert.deepEqual(await pide([...casa, ...dos('Micro rojo')], '2 Micro'), { dice: { de: 'Micro rojo', iguales: 0, orden: 1 }, unidos: une(...dos('Micro rojo')) });
      assert.deepEqual(await pide([...dos('Micro rojo'), ...dos('Micro azul'), ...casa], '2 Micro'), { dice: { de: 'Casa', iguales: 0, orden: 1 }, unidos: suya });
      assert.deepEqual(await pide([...dos('Otro'), ...casa], '2 Micro'), { dice: { de: 'Casa', iguales: 0, orden: 1 }, unidos: suya });
      assert.deepEqual(await pide([...dos('Otro'), ...casa], '2'), { dice: { de: 'Casa', iguales: 0, orden: 1 }, unidos: suya });
    });
    it('si no entra nadie, lo dice', async () => { for (const o of ['2 Micro', '2']) assert.deepEqual(await pide(dos('Otro'), o), { dice: { de: '', iguales: 0, orden: 0 }, unidos: [] }); });
    it('de varios iguales, el que se pide, por orden de llegada; el primero si no se dice; y cuántos hay', async () => {
      const hay = [...dos('Par', 73), ...dos('Otro'), ...dos('Par'), ...dos('Par', 91)], es = (orden) => ({ de: 'Par', iguales: 3, orden });
      for (const [o, k, x] of [['2', 1, dos('Par')], ['2:1', 1, dos('Par')], ['2:2', 2, dos('Par', 73)], ['2:3', 3, dos('Par', 91)], ['2:4', 1, dos('Par')]]) assert.deepEqual(await pide(hay, `${o} Par`), { dice: es(k), unidos: une(...x) }, o);
      // Con un solo canal: dos aparatos no son la izquierda y la derecha de uno
      assert.deepEqual(await pide(['Par:capture_MONO', 'Par:capture_MONO-80'], '2:2 Par'), { dice: { de: 'Par', iguales: 2, orden: 2 }, unidos: une('Par:capture_MONO-80') });
      // De otro programa, el número va en el nombre: solo se cuenta si se sabe que hay varios
      assert.deepEqual(await pide([...dos('Par'), ...dos('Par-57')], '2:2 Par'), { dice: { de: 'Par-57', iguales: 2, orden: 2 }, unidos: une(...dos('Par-57')) });
      assert.deepEqual(await pide([...dos('Par-57'), ...dos('Par')], '2 Par'), { dice: { de: 'Par', iguales: 1, orden: 1 }, unidos: une(...dos('Par')) });
    });
    it('unos cascos con el nombre de su micrófono: entra el micrófono, y no lo que suena', async () => {
      assert.deepEqual(await pide(['Cascos:monitor_FL', 'Cascos:monitor_FR', ...dos('Cascos')], '2 Cascos'), { dice: { de: 'Cascos', iguales: 1, orden: 1 }, unidos: une(...dos('Cascos')) });
      assert.deepEqual(await pide(['Cascos:monitor_FL', 'Cascos:monitor_FR'], '2 Cascos'), { dice: { de: '', iguales: 0, orden: 0 }, unidos: [] });
    });
  });

  // Cada puerto de la tarjeta lleva su número, y al volver es otro. A mano: «!», quitado; «+1», unido a «salida_1»
  describe('la tarjeta que se va sonando y vuelve', () => {
    const DOS = (n, ...mas) => [`Tarjeta:playback_1=${n}`, `Tarjeta:playback_2=${n + 1}`, ...mas], FALTA = { esta: false, callado: true, nombre: 'Tarjeta' }, VUELVE = { esta: true, callado: false, nombre: 'Tarjeta' };
    const SUYOS = ['une salida_1 > Tarjeta:playback_1', 'une salida_2 > Tarjeta:playback_2'];
    const abre = async () => {
      const f = join(mkdtempSync(join(d, 't-')), 'tarjetas'), hay = (...l) => { writeFileSync(`${f}.va`, l.join('|')); renameSync(`${f}.va`, f); };   // de una vez, que se lee a cada paso
      hay(...DOS(1)); const v = await abrir({ JACK_BLOQUE: '256', JACK_TARJETAS: `@${f}` }); let mirado = v.cables().length, dicho = 0;
      v.manda(() => { const k = v.ctx.createConstantSource(); k.connect(v.ctx.destination); k.start(); }); await ms(300);
      return Object.assign(v, {
        /** Se cambia, y se espera: qué cables ha puesto, y qué dice */
        async pasa(...l) { hay(...l); return v.mira(); }, hay,
        async mira(t = 900) { await ms(t); assert.equal(v.p.exitCode, null, 'sigue en marcha'); const c = v.cables(), une = c.slice(mirado).map(y => y.replaceAll('SynthiGME:', '')).filter(y => /^une salida/.test(y) || /^une .*> Tarjeta/.test(y)), dice = v.l.slice(dicho).filter(x => x.tarjeta).map(x => x.tarjeta); mirado = c.length; dicho = v.l.length; return { une, dice }; }
      });
    };
    it('en estéreo la espera callado y diciéndolo, y al volver suena por donde sonaba', async () => {
      const v = await abre(); assert.deepEqual(await v.mira(), { une: [], dice: [] });
      for (const n of [11, 21]) { assert.deepEqual(await v.pasa('Otra:playback_1=5'), { une: [], dice: [FALTA] }); assert.deepEqual(await v.pasa('Otra:playback_1=5', ...DOS(n)), { une: SUYOS, dice: [VUELVE] }); }
      await v.cierra();
    });
    it('aunque vuelva entre dos miradas', async () => { const v = await abre(); assert.deepEqual((await v.pasa(...DOS(11))).une, SUYOS); await v.cierra(); });
    it('lo cambiado a mano vuelve como estaba: ni lo quitado, ni de menos', async () => {
      const v = await abre(); assert.deepEqual(await v.pasa('Tarjeta:playback_1=1', 'Tarjeta:playback_2=2!', 'Tarjeta:playback_3=3+2'), { une: [], dice: [] });
      assert.deepEqual(await v.pasa(''), { une: [], dice: [FALTA] });
      assert.deepEqual(await v.pasa(...DOS(11, 'Tarjeta:playback_3=13')), { une: [SUYOS[0], 'une salida_2 > Tarjeta:playback_3'], dice: [VUELVE] }); await v.cierra();
    });
    it('todo quitado a mano: se queda quitado, pero nunca callado sin decirlo', async () => {
      const v = await abre(); assert.deepEqual(await v.pasa('Tarjeta:playback_1=1!', 'Tarjeta:playback_2=2!'), { une: [], dice: [{ ...FALTA, nombre: '' }] });
      assert.deepEqual(await v.pasa('Tarjeta:playback_1=1+1', 'Tarjeta:playback_2=2'), { une: [], dice: [VUELVE] }); await v.cierra();
    });
    it('con las dieciséis no une las tomas ni dice nada, que es de la ventana; y a la vuelta a estéreo ya está en la que ha vuelto', async () => {
      const v = await abre(); v.manda(() => {}, '! tomas si'); await v.mira(); assert.deepEqual(await v.pasa(''), { une: [], dice: [] }); assert.deepEqual(await v.pasa(...DOS(11)), { une: SUYOS, dice: [] });
      v.manda(() => {}, '! tomas no'); assert.deepEqual(await v.mira(), { une: [], dice: [] }); await v.cierra();
    });
    it('a estéreo mientras falta: se la espera, o suena por la que haya', async () => {
      const v = await abre(); v.manda(() => {}, '! tomas si'); await v.mira(); await v.pasa(''); v.manda(() => {}, '! tomas no');
      assert.deepEqual(await v.mira(), { une: [], dice: [FALTA] }); assert.deepEqual(await v.pasa(...DOS(11)), { une: SUYOS, dice: [VUELVE] });
      v.manda(() => {}, '! tomas si'); await v.mira(); await v.pasa('Otra:playback_1=5', 'Otra:playback_2=6'); v.manda(() => {}, '! tomas no');
      assert.deepEqual((await v.mira()).une, ['une salida_1 > Otra:playback_1', 'une salida_2 > Otra:playback_2']); await v.cierra();
    });
  });

  // Cada micrófono da su continua («mic_a», 0,5; «mic_b», 0,25; «mic_c», 0,17), y los puertos no se pueden llamar como otro que ya esté, igual que en JACK y en PipeWire
  describe('el micrófono que cambia sonando', () => {
    const TODOS = ['*mic_a', 'mic_b', 'mic_c'], RAMPA = 0.5 * Math.PI / 2 / 240 * 1.01, oido = (x) => Math.fround(0.5 / (1 + 'abc'.indexOf(x)));
    const abre = async ({ salta, ...env } = {}) => {
      const f = join(mkdtempSync(join(d, 'm-')), 'micros'), hay = (...l) => writeFileSync(f, l.flatMap(x => [`${x}:capture_FL`, `${x}:capture_FR`]).join('|'));
      hay(...TODOS); const v = await abrir({ JACK_BLOQUE: '256', JACK_CABLES: '1', JACK_MICROS: `@${f}`, ...env }); let mirado = v.cables().length;
      v.manda(() => v.fuente(2).connect(v.ctx.destination));
      return Object.assign(v, {
        hay, cambios: () => { const c = v.cables(), x = c.slice(mirado); mirado = c.length; return x.map(y => y.replaceAll('SynthiGME:', '')); },
        /** Lo que contesta, que ha de ser en menos de 2 s; y se deja sonar */
        async pide(orden) { const n = v.l.length, h = performance.now(); v.p.stdin.write(`! entradas ${orden}\n`); const x = await v.llega(y => y.entradas !== undefined && v.l.indexOf(y) >= n); assert.ok(performance.now() - h < 2000, `${orden}: tarda`); await ms(200); return x; },
        async acaba() { v.p.stdin.write('! fin\n'); assert.equal(await v.cerrado, 0); const a = v.sale('salida_1'); let salto = 0; for (let i = 1; i < a.length; i++) salto = Math.max(salto, Math.abs(a[i] - a[i - 1])); assert.ok(salto <= RAMPA * (salta ?? 1), `chasquea: un salto de ${salto}`); return a; }
      });
    };
    /** Por qué niveles ha ido pasando, sin las rampas */
    const pasa = (a) => { const r = []; for (let i = 480; i < a.length; i += 480) if (a[i] === a[i - 480] && a[i] !== r.at(-1)) r.push(a[i]); return r; };
    const es = (n) => ({ entradas: 2, de: n, iguales: 1, orden: 1 }), unida = (n) => [`une ${n}:capture_FL > entrada_1`, `une ${n}:capture_FR > entrada_2`];

    it('entra el nuevo, solo, por las mismas entradas, y sin chasquido', async () => {
      const v = await abre(); assert.deepEqual(await v.pide('2 mic_a'), es('mic_a')); v.cambios();
      for (const n of ['mic_b', 'mic_c', 'mic_a']) { assert.deepEqual(await v.pide(`2 ${n}`), es(n)); assert.deepEqual(v.cambios(), ['suelta entrada_1', 'suelta entrada_2', ...unida(n)]); }
      assert.deepEqual(v.l.filter(x => x.aviso), []); assert.deepEqual(pasa(await v.acaba()).filter(x => x), [...'abca'].map(oido));
    });
    // La tarjeta pasa a 44.100 al segundo de empezar, y a lo que venga, un segundo después. Por el camino, otras frecuencias y otros niveles: a la milésima
    const aMil = (x) => Math.round(x * 1000) / 1000, pasaMas = (a) => pasa(Array.from(a, aMil)).filter(x => x).filter((x, i, l) => x !== l[i - 1]), mil = (x) => aMil(oido(x)), cambiada = (v, hz) => v.llega(x => x.frecuencia?.tarjeta === hz);
    // Al cambiar de frecuencia van a la vez dos rampas, la de lo que entra y la de lo que sale: hasta el doble de cuesta
    it('a otra frecuencia que la del motor, igual: entra el nuevo, y al volver, sigue', async () => {
      const v = await abre({ JACK_SALTA: '44100,48000', salta: 2.2 }); await v.pide('2 mic_a'); await cambiada(v, 44100); await ms(200); v.cambios();
      assert.deepEqual(await v.pide('2 mic_b'), es('mic_b')); assert.deepEqual(v.cambios(), ['suelta entrada_1', 'suelta entrada_2', ...unida('mic_b')]);
      assert.deepEqual(await v.pide('2 mic_b'), es('mic_b')); assert.deepEqual(await v.pide('2 mic_x'), { entradas: false, sigue: 'mic_b' }); await cambiada(v, 48000); await ms(300);
      assert.deepEqual(v.cambios().filter(x => !x.startsWith('cambia')), [], 'al cambiar de frecuencia no se tocan ni puertos ni cables');
      const { entradas } = await v.cuentas(); assert.deepEqual([entradas.canales, entradas.cortes, entradas.saltos], [2, 0, 0]); const a = await v.acaba(); assert.deepEqual(pasaMas(a), [...'ab'].map(mil));
      assert.equal(aMil(a[cambiosDe(v)[1][0] - 10]), mil('b'), 'el nuevo no entra hasta volver a la del motor');
    });
    // Arrancado el micrófono, el de mentira pasa a cero de golpe: aquí el salto no se mira
    it('y si se va con la tarjeta, y vuelven las dos a otra frecuencia', async () => {
      const f = join(mkdtempSync(join(d, 't-')), 'tarjetas'), pon = (k) => writeFileSync(f, k ? [1, 2].map(i => `Tarjeta:playback_${i}=${k * 10 + i}`).join('|') : 'Otra:playback_1=5'); pon(1);
      const v = await abre({ JACK_SALTA: '44100,96000', JACK_TARJETAS: `@${f}`, salta: Infinity }); await v.pide('2 mic_a'); pon(0); v.hay('mic_c'); await cambiada(v, 44100); await ms(300);
      pon(2); v.hay('*mic_a', 'mic_c'); await cambiada(v, 96000); await ms(300); assert.deepEqual(await v.pide('2 mic_a'), es('mic_a')); await ms(300);
      const { entradas } = await v.cuentas(); assert.deepEqual([entradas.canales, entradas.cortes, entradas.saltos], [2, 0, 0]); const a = await v.acaba(); assert.ok(a.subarray(-9600).every(x => Math.abs(x - 0.5) < 1e-4), 'no vuelve a entrar');
    });
    it('al que ya está puesto: no se toca nada', async () => {
      const v = await abre(); await v.pide('2 mic_b'); v.cambios(); assert.deepEqual(await v.pide('2 mic_b'), es('mic_b')); assert.deepEqual(v.cambios(), []);
      assert.deepEqual(v.l.filter(x => x.aviso), []); const a = await v.acaba(); assert.ok(a.subarray(a.findIndex(x => x === 0.25)).every(x => x === 0.25), 'se ha oído');
    });
    it('si el nuevo no está, o no se deja, sigue el de antes y se dice cuál', async () => {
      for (const [n, env] of [['mic_x', {}], ['mic_c', { JACK_TERCO: 'mic_c' }]]) {
        const v = await abre(env); await v.pide('2 mic_b'); assert.deepEqual(await v.pide(`2 ${n}`), { entradas: false, sigue: 'mic_b' }); assert.match(v.l.find(x => x.aviso).aviso, new RegExp(`«${n}»`));
        assert.equal((await v.cuentas()).entradas.canales, 2); assert.deepEqual(await v.pide('2 mic_a'), es('mic_a'));   // y se puede seguir cambiando
        assert.deepEqual(pasa(await v.acaba()).filter((x, i, l) => x && x !== l.slice(0, i).findLast(y => y)), [...'ba'].map(oido));
      }
    });
    it('desenchufado: entra el que queda; si no queda nadie, lo dice; y si vuelve el mismo, entra', async () => {
      const v = await abre(); await v.pide('2 mic_b'); v.hay('*mic_a'); await ms(100); assert.deepEqual(await v.pide('2 mic_a'), es('mic_a'));
      v.hay(); await ms(100); assert.deepEqual(await v.pide('2'), { entradas: 2, de: '', iguales: 0, orden: 0 }); v.cambios();
      v.hay('*mic_a'); assert.deepEqual(await v.pide('2 mic_a'), es('mic_a')); v.hay(); await ms(100); v.hay('*mic_a'); v.cambios(); assert.deepEqual(await v.pide('2 mic_a'), es('mic_a'));
      v.p.stdin.write('! fin\n'); assert.equal(await v.cerrado, 0); assert.equal(v.sale('salida_1').at(-1), 0.5);
    });
    it('de las dos a las catorce y vuelta, una vez y otra, con otro micrófono o con el mismo', async () => {
      const v = await abre(); await v.pide('2 mic_b'); v.cambios();
      for (const n of ['mic_b', 'mic_c']) {
        assert.equal((await v.pide('14')).entradas, 14); let c = v.cambios(); assert.deepEqual(c.filter(x => /^(entra|quita)/.test(x)), [...TOMAS.entradas.map(x => `entra ${x}`), 'quita entrada_1', 'quita entrada_2']);
        assert.equal((await v.pide('14')).entradas, 14); assert.deepEqual(v.cambios(), []);
        assert.deepEqual(await v.pide(`2 ${n}`), es(n)); c = v.cambios(); assert.deepEqual(c, ['entra entrada_1', 'entra entrada_2', ...unida(n), ...TOMAS.entradas.map(x => `quita ${x}`)]);
      }
      assert.equal((await v.pide('0')).entradas, 0); assert.deepEqual(v.l.filter(x => x.aviso), []); assert.deepEqual(pasa(await v.acaba()).filter(x => x), [...'babac'].map(oido));
    });
  });

  // La página olvida las fuentes viejas cuando quiere, y mientras siguen ahí: la que oye es siempre la última que ha nacido
  it('con fuentes viejas sin recoger, las entradas son de la última, una vez y otra', async () => {
    const v = await abrir({ JACK_BLOQUE: '256' }), { ctx } = v, viejas = []; let f = null;
    for (let i = 0; i < 8; i++) {
      v.manda(() => { f?.disconnect(); viejas.push(f); f = v.fuente(2); f.connect(ctx.destination); v.ctx.createGain(); }); const n = v.l.length; v.p.stdin.write('! entradas 2\n'); await v.llega(x => x.entradas === 2 && v.l.indexOf(x) >= n); await ms(150);
    }
    await v.cierra(); const a = v.sale('salida_1'); let calladas = 0, peor = 0; for (let i = a.findIndex(x => x !== 0); i < a.length; i++) peor = Math.max(peor, calladas = a[i] === 0 ? calladas + 1 : 0);
    assert.ok(peor < 48000 * 0.1, `${peor} muestras seguidas calladas`);
  });
  it('si no se pueden abrir, contesta que no, dice por qué, y siguen las de antes', async () => {
    const v = await abrir({ JACK_BLOQUE: '256', JACK_SIN: 'input_amp_5' }); v.manda(() => v.fuente(2).connect(v.ctx.destination), '! entradas 2'); await v.llega(x => x.entradas === 2); await ms(100);
    v.p.stdin.write('! entradas 14\n'); await v.llega(x => x.entradas === false); assert.match(v.l.find(x => x.aviso).aviso, /crear la entrada 5/); await ms(200);
    assert.equal((await v.cuentas()).entradas.canales, 2); v.p.stdin.write('! fin\n'); assert.equal(await v.cerrado, 0); assert.ok(Math.max(...v.sale('salida_1').slice(-4000, -1000)) > 0.49);
  });

  // El cable de Out 1 a input_amp_1, sin pasar por nadie: que llegue, una sola vez, y un bloque después
  for (const [como, bloque] of [['jack', '256'], ['pipewire', '256'], ['pipewire', '1024'], ['pipewire2', '256'], ['pipewire', '256,441'], ['pipewire', '441,256']]) it(`por Out 1 y de vuelta por input_amp_1, como lo da «${como}», con bloque de ${bloque}`, async () => {
    const v = await abrir({ JACK_BLOQUE: bloque, JACK_VUELTA: como }), { ctx } = v; let f;
    v.manda(() => { ctx.destination.channelCount = 16; ctx.destination.channelInterpretation = 'discrete'; const j = ctx.createChannelMerger(16), s = ctx.createChannelSplitter(14); f = ctx.createConstantSource(); f.offset.value = 0; f.start(); f.connect(j, 0, 4); v.fuente(14).connect(s); s.connect(j, 0, 5); j.connect(ctx.destination); }, '! tomas si', '! entradas 14');
    await v.llega(x => x.entradas === 14); await ms(300); v.manda(() => { f.offset.value = 0.5; }); await ms(1000); await v.cierra();
    const sale = v.sale('Out 1').findIndex(x => x === 0.5), b = v.sale('Out 2'), vuelve = b.findIndex(x => x !== 0);
    if (!bloque.includes(',')) { assert.equal(vuelve - sale, +bloque); assert.ok(b.subarray(vuelve).every(x => x === 0.5), 'no llega como salió'); return; }
    let salto = 0; for (let i = vuelve + 1; i < b.length; i++) salto = Math.max(salto, Math.abs(b[i] - b[i - 1]));   // al cambiar de bloque, el corte de siempre, con su rampa
    assert.ok(vuelve > 0 && salto <= 0.5 * Math.PI / 2 / 240 * 1.01, `un salto de ${salto}`); assert.ok(b.every(x => x >= 0 && x <= 0.5)); assert.equal(b.at(-1), 0.5);
  });
});
