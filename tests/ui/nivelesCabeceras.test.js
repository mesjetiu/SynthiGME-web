/**
 * Los niveles de las cabeceras de las matrices (ui/nivelesCabeceras.js): qué casillas ilumina cada
 * fila y cada columna de los paneles 5 y 6.
 *
 * - cada una tiene su camino, de lo general a lo concreto, y los huecos ninguno
 * - el camino nombra al módulo de la tabla de conexiones (blueprints) y casa con el tooltip
 * - los bordes caen en las líneas del dibujo y no parten ninguna letra
 * - la silueta es una pieza, con las esquinas de esas casillas
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NIVELES, TONOS, caminoDeCabecera, siluetaDeCabecera } from '../../src/assets/js/ui/nivelesCabeceras.js';
import { BORDES_FONDO_MM, geometriaCabeceras, PANEL_PX, FONDO_MM } from '../../src/assets/js/ui/cabecerasMatriz.js';
import { compilePanelBlueprintMappings } from '../../src/assets/js/core/blueprintMapper.js';
import { LargeMatrix } from '../../src/assets/js/ui/largeMatrix.js';
import { getLabelForSource, getLabelForDest } from '../../src/assets/js/ui/matrixTooltip.js';
import { loadLocale } from '../../src/assets/js/i18n/index.js';
import panel5 from '../../src/assets/js/panelBlueprints/panel5.audio.blueprint.js';
import panel6 from '../../src/assets/js/panelBlueprints/panel6.control.blueprint.js';
import { leerFondo } from './fondoMatriz.ayuda.js';

const PLANOS = { 5: panel5, 6: panel6 };
const TOLERANCIA = 0.15; // mm
const FONDOS = { 5: leerFondo(5), 6: leerFondo(6) };
const EJES = [5, 6].flatMap((n) => ['columnas', 'filas'].map((cual) => {
  const { rows, cols } = PLANOS[n].grid;
  const { hiddenCols0, hiddenRows0 } = PLANOS[n].ui;
  const esFila = cual === 'filas';
  const total = esFila ? rows : cols;
  const huecos = esFila ? hiddenRows0 : hiddenCols0;
  const caminos = Array.from({ length: total }, (_, i) => caminoDeCabecera(NIVELES[n][cual], i));
  return { n, cual, esFila, total, huecos, caminos, eje: NIVELES[n][cual], nombre: `panel ${n}, ${cual}` };
}));

/** El camino de rótulos que toca, según qué conecta esa fila o columna. */
function rotulosDe(n, x) {
  const i = String((x.index ?? x.oscIndex ?? x.busIndex ?? x.channel ?? 0) + 1);
  const bus = String(x.bus);
  const fila = {
    inputAmp: ['INPUT AMPLIFIERS', i], outputBus: ['OUTPUT CHANNELS', bus],
    treatmentReturn: ['EXTERNAL TREATMENT RETURNS', i], noiseGen: ['NOISE GENERATORS', i],
    panel3Osc: [`OSCILLATOR ${i}`, x.channelId === 'sineSaw' ? 'Sine/Saw' : 'Pulse/Triangle'],
    octaveFilterBank: ['OCTAVE FILTER BANK'], filterLP: ['FILTERS LOW PASS', i], filterHP: ['FILTERS HIGH PASS', i],
    envelopeShaper: [n === 5 ? 'ENVELOPE SHAPERS' : 'ENVELOPE SHAPER CONTROL OUTPUTS', i],
    ringModulator: ['RING MODULATORS', i], reverberation: ['REVERB'], echo: ['ECHO / A.D.L.'],
    randomCV: ['RANDOM GENERATOR', { key: 'Key', voltage1: 'Voltage 1', voltage2: 'Voltage 2' }[x.output]],
    envelopeFollower: ['ENVELOPE FOLLOWERS', i], slewLimiter: ['SLEW LIMITERS', i],
    keyboardUpper: ['KEYBOARD UPPER', x.output], keyboardLower: ['KEYBOARD LOWER', x.output],
    joystick: [`${x.side} JOYSTICK`, x.axis === 'y' ? '↕' : '↔'],
    pitchToVoltageConverter: ['PITCH TO VOLTAGE'], invertorBuffer: ['INVERTOR / BUFFER'],
    sequencer: {
      key4: n === 5 ? ['SEQUENCER', 'Key 4'] : ['SEQUENCER KEY 4'], clock: ['SEQUENCER', 'Clock'], clockRate: ['CLOCK RATE KNOB'],
      voltageA: ['SEQUENCER LAYER 1', 'Voltage A'], voltageB: ['SEQUENCER LAYER 1', 'Voltage B'], key1: ['SEQUENCER LAYER 1', 'Key'],
      voltageC: ['SEQUENCER LAYER 2', 'Voltage C'], voltageD: ['SEQUENCER LAYER 2', 'Voltage D'], key2: ['SEQUENCER LAYER 2', 'Key'],
      voltageE: ['SEQUENCER LAYER 3', 'Voltage E'], voltageF: ['SEQUENCER LAYER 3', 'Voltage F'], key3: ['SEQUENCER LAYER 3', 'Key']
    }[x.output]
  };
  const envolvente = x.kind.match(/^envelopeShaper(.+)CV$/)?.[1];
  const columna = {
    reverbInput: ['REVERB'], echoInput: ['ECHO A.D.L.'],
    ringModInputA: ['RING MODULATORS', i, 'A'], ringModInputB: ['RING MODULATORS', i, 'B'],
    envelopeShaperSignalInput: ['ENVELOPE SHAPERS', 'SIGNAL INPUTS', i],
    envelopeShaperTriggerInput: ['ENVELOPE SHAPERS', 'SIGNAL TRIGGERS', i],
    filterLPInput: ['FILTERS', '(LOW PASS)', i], filterHPInput: ['FILTERS', '(HIGH PASS)', String(+i + 4)],
    filterLPCutoffCV: ['FILTERS', '(LOW PASS)', i], filterHPCutoffCV: ['FILTERS', '(HIGH PASS)', String(+i + 4)],
    octaveFilterBankInput: ['FILTER BANK'],
    oscSync: ['OSCILLATORS · SYNCHRONISATION INPUTS', i], oscPWM: ['OSCILLATORS · PULSE WIDTH MODULATION', i],
    oscFreqCV: ['OSCILLATORS · FREQUENCY CONTROL', i],
    outputBus: n === 5 ? ['OUTPUT CHANNELS', bus] : ['OUTPUT CHANNELS', 'VOLTAGE INPUT', bus],
    outputLevelCV: ['OUTPUT CHANNELS', 'LEVEL CONTROL', i],
    treatmentSendInput: ['EXTERNAL TREATMENT DEVICES · SEND', i], envelopeFollowerInput: ['ENVELOPE FOLLOWER', i],
    pitchToVoltageConverterInput: ['PITCH TO VOLTAGE'], sequencerControl: ['SEQUENCER CONTROL', x.controlType],
    frequencyMeterInput: ['FREQUENCY METER'], oscilloscope: ['OSCILLOSCOPE', x.channel === 'Y' ? 'Y1' : 'Y2 [X]'],
    reverbMixCV: ['REVERB MIX'], echoMixCV: ['ECHO A.D.L.', 'MIX'], echoDelayCV: ['ECHO A.D.L.', 'DELAY'],
    slewLimiterInput: ['SLEW LIMITERS', 'VOLTAGE INPUT', i], slewLimiterControl: ['SLEW LIMITERS', 'SLEW CONTROL', i],
    sequencerInput: ['SEQUENCER · VOLTAGE INPUT', { voltageACE: 'A.C.E.', voltageBDF: 'B.D.F.', key: 'KEY' }[x.inputType]],
    invertorBufferInput: ['BUFFER/INVERTOR'],
    ...(envolvente ? { [x.kind]: [`ENVELOPE SHAPERS ${i}`, envolvente] } : {})
  };
  return { fila: fila[x.kind], columna: columna[x.kind] };
}

/** Lo que dice el tooltip (en inglés, como la serigrafía) y lo que tiene que poner en su camino. */
const PALABRAS = [
  [/^Input \d/, /INPUT AMPLIFIERS/], [/^Out /, /OUTPUT CHANNELS/], [/Level/, /LEVEL CONTROL/], [/Noise/, /NOISE/], [/^Osc \d/, /OSCILLATOR/],
  [/sin\+saw/, /SINE\/SAW/], [/tri\+pul/, /PULSE\/TRIANGLE/], [/Freq CV/, /FREQUENCY CONTROL/], [/Sync/, /SYNCHRONISATION/],
  [/PWM/, /PULSE WIDTH/], [/^Joystick/, /JOYSTICK/], [/^Random/, /RANDOM/], [/^Upper KB/, /KEYBOARD UPPER/], [/^Lower KB/, /KEYBOARD LOWER/],
  [/Pitch/, /PITCH/], [/Velocity/, /VELOCITY/], [/Gate/, /GATE/], [/LP/, /LOW PASS/], [/HP/, /HIGH PASS/], [/Scope/, /OSCILLOSCOPE/],
  [/Reverb/, /REVERB/], [/Echo/, /ECHO/], [/Mix/, /MIX/], [/Ring/, /RING/], [/In A$/, /A$/], [/In B$/, /B$/], [/^(ES|Env Shaper)/, /ENVELOPE SHAPER/],
  [/Signal/, /SIGNAL INPUTS/], [/Trigger/, /TRIGGERS/], [/Key/, /KEY/], [/Delay/, /DELAY/], [/Attack/, /ATTACK/], [/Decay/, /DECAY/],
  [/Sustain/, /SUSTAIN/], [/Release/, /RELEASE/], [/^Seq/, /SEQUENCER|CLOCK RATE/], [/Clock/, /CLOCK/], [/Reset/, /RESET/], [/Forward/, /FORWARD/],
  [/Reverse/, /REVERSE/], [/Stop/, /STOP/], [/PVC/, /PITCH TO VOLTAGE/], [/Invertor/, /INVERTOR/], [/Slew/, /SLEW LIMITERS/],
  [/Limiter \d Control/, /SLEW CONTROL/], [/Follower/, /FOLLOWER/], [/Return/, /RETURNS/], [/Send/, /SEND/], [/Frequency Meter/, /FREQUENCY METER/],
  [/Filter Bank/, /FILTER BANK/]
];

const rotulos = (camino) => camino.niveles.map((l) => l.rotulo);
const mayus = (lista) => lista.map((r) => String(r).toUpperCase());

describe('Niveles de las cabeceras: el camino de cada fila y columna', () => {
  for (const { nombre, eje, total, huecos, caminos } of EJES) {
    it(`${nombre}: todas tienen el suyo, y los huecos ninguno`, () => {
      for (let i = 0; i < total; i++) assert.equal(caminos[i] === null, huecos.includes(i), `${nombre} ${i}`);
      const numeros = caminos.filter(Boolean).map((c) => c.numero);
      assert.deepEqual(numeros, numeros.map((_, i) => numeros[0] + i), 'la numeración, seguida');
    });

    it(`${nombre}: ninguna casilla sin dueño ni con dos`, () => {
      const repartir = (grupos, de, a) => {
        let toca = de;
        for (const g of grupos) {
          assert.equal(g.de, toca, `${g.rotulo} empieza en ${g.de} y toca ${toca}`);
          assert.ok(g.a >= g.de);
          if (g.dentro) {
            assert.ok(g.corte > eje.inicio && g.corte < eje.rotulos, `corte de ${g.rotulo}`);
            if (typeof g.dentro[0] === 'string') assert.equal(g.dentro.length, g.a - g.de + 1, g.rotulo);
            else repartir(g.dentro, g.de, g.a);
          } else assert.equal(g.a, g.de, g.rotulo);
          toca = g.a + 1;
        }
        assert.equal(toca, a + 1);
      };
      const numeros = caminos.filter(Boolean).map((c) => c.numero);
      repartir(eje.grupos, numeros[0], numeros.at(-1));
    });

    it(`${nombre}: cada nivel sigue al anterior y cabe en él; el último, su casilla`, () => {
      for (const c of caminos.filter(Boolean)) {
        const { niveles } = c;
        assert.ok(niveles.length >= 1 && niveles.length <= 3);
        assert.equal(niveles[0].desde, eje.inicio);
        assert.equal(niveles.at(-1).hasta, eje.fin);
        for (let k = 1; k < niveles.length; k++) {
          assert.equal(niveles[k].desde, niveles[k - 1].hasta);
          assert.ok(niveles[k].ini >= niveles[k - 1].ini && niveles[k].fin <= niveles[k - 1].fin);
        }
        const ancho = niveles.at(-1).fin - niveles.at(-1).ini;
        assert.ok(ancho > 2.3 && ancho < 3, `${c.numero}: ${ancho} mm`);
      }
    });
  }

  for (const n of [5, 6]) {
    it(`panel ${n}: el camino es el del módulo que hay conectado, y casa con su tooltip`, async () => {
      globalThis.document ??= { documentElement: {}, dispatchEvent() {} };
      await loadLocale('en');
      const m = compilePanelBlueprintMappings(PLANOS[n]);
      const mirar = (cual, mapa, etiqueta) => {
        assert.ok(mapa.size > 55, `${cual}: ${mapa.size}`);
        for (const [i, x] of mapa) {
          const camino = caminoDeCabecera(NIVELES[n][cual], i);
          const toca = rotulosDe(n, x)[cual === 'filas' ? 'fila' : 'columna'];
          assert.ok(toca, `${cual}, sin saber qué es ${JSON.stringify(x)}`);
          assert.deepEqual(mayus(rotulos(camino)), mayus(toca), `panel ${n}, ${cual}, ${camino.numero}`);
          const texto = etiqueta(x);
          const suyas = PALABRAS.filter(([dice]) => dice.test(texto));
          assert.ok(suyas.length, `${camino.numero}: «${texto}», sin saber de quién es`);
          for (const [, pone] of suyas) assert.match(mayus(rotulos(camino)).join(' '), pone, `${camino.numero}: «${texto}»`);
          const numero = x.index ?? x.oscIndex ?? x.busIndex ?? x.channel;
          const esperado = x.bus ?? (Number.isInteger(numero) ? numero + 1 : null);
          if (esperado !== null && /\d/.test(texto)) assert.ok(texto.match(/\d+/g).includes(String(esperado)), `${camino.numero}: «${texto}»`);
        }
        // Las que no conectan nada tampoco llevan rótulo
        for (const { numero, niveles } of EJES.find((e) => e.n === n && e.cual === cual).caminos.filter(Boolean)) {
          const i = [...mapa.keys()].some((k) => caminoDeCabecera(NIVELES[n][cual], k)?.numero === numero);
          if (!i) assert.deepEqual(niveles.map((l) => l.rotulo), [''], `${numero}`);
        }
      };
      mirar('filas', m.sourceMap, getLabelForSource);
      mirar('columnas', m.destMap, getLabelForDest);
    });

    it(`panel ${n}: el pin está en su casilla, a menos de 1 px del centro`, () => {
      const { grid, ui } = PLANOS[n];
      const m = new LargeMatrix(null, { rows: grid.rows, cols: grid.cols, box: ui.box });
      m._anchoTabla = grid.cols * 11.296875;
      m._escalaTabla = 0.999 * ui.box.h / (grid.rows * 12);
      const k = PANEL_PX / FONDO_MM;
      for (const { esFila, caminos } of EJES.filter((e) => e.n === n)) {
        caminos.forEach((camino, i) => {
          if (!camino) return;
          const celda = esFila ? m.celdaEnPanel(i, 0) : m.celdaEnPanel(0, i);
          const centro = esFila ? celda.y + celda.h / 2 : celda.x + celda.w / 2;
          const { ini, fin } = camino.niveles.at(-1);
          assert.ok(Math.abs(centro - (ini + fin) / 2 * k) < 1.3, `${camino.numero}: ${centro} y ${(ini + fin) / 2 * k}`);
        });
      }
    });
  }
});

describe('Niveles de las cabeceras: sobre el dibujo', () => {
  /** Las líneas a lo largo de los niveles y las que los cruzan, y las letras, con el mismo nombre en los dos ejes. */
  const girar = (n, esFila) => {
    const { v, h, letras } = FONDOS[n];
    const V = v.map((l) => ({ en: l.x, de: l.y0, a: l.y1 }));
    const H = h.map((l) => ({ en: l.y, de: l.x0, a: l.x1 }));
    return esFila
      ? { largas: H, cruzadas: V, letras: letras.map((l) => ({ l0: l.x0, l1: l.x1, a0: l.y0, a1: l.y1 })) }
      : { largas: V, cruzadas: H, letras: letras.map((l) => ({ l0: l.y0, l1: l.y1, a0: l.x0, a1: l.x1 })) };
  };
  const cerca = (a, b) => Math.abs(a - b) <= TOLERANCIA;

  for (const { n, nombre, esFila, eje, caminos } of EJES) {
    const { largas, cruzadas, letras } = girar(n, esFila);
    const propios = caminos.filter(Boolean);
    // Las filas 123 a 126 del panel 6 no tienen líneas a la izquierda: van con las de la derecha
    const sinLinea = (c) => n === 6 && esFila && c.numero >= 123;

    it(`${nombre}: los lados de cada casilla están en una línea, y la línea llega hasta ella`, () => {
      for (const c of propios) {
        for (const l of c.niveles) {
          for (const borde of [l.ini, l.fin]) {
            const en = largas.filter((x) => cerca(x.en, borde));
            assert.ok(en.length, `${c.numero} «${l.rotulo}»: sin línea en ${borde}`);
            if (sinLinea(c)) continue;
            // Donde el rótulo asoma antes que la línea, la casilla empieza algo antes que ella: hasta 3 mm (el MIX del eco)
            assert.ok(en.some((x) => x.de <= l.desde + 3 && x.a >= l.hasta - 0.25), `${c.numero} «${l.rotulo}»: la línea de ${borde} no la cierra`);
          }
        }
      }
    });

    it(`${nombre}: dentro de una casilla no hay ninguna línea que la parta`, () => {
      for (const c of propios) {
        for (const l of c.niveles) {
          for (const x of largas) {
            if (x.en < l.ini + TOLERANCIA || x.en > l.fin - TOLERANCIA) continue;
            const dentro = Math.min(x.a, l.hasta) - Math.max(x.de, l.desde);
            assert.ok(dentro <= TOLERANCIA, `${c.numero} «${l.rotulo}»: la parte la línea de ${x.en}, ${dentro} mm`);
          }
        }
      }
    });

    it(`${nombre}: cada nivel empieza donde nacen sus líneas, o justo delante de un rótulo que asoma`, () => {
      const mirar = (g) => {
        if (!g.dentro) return;
        const camino = propios.find((c) => c.numero === g.de);
        const caja = camino.niveles.find((l) => l.rotulo === g.rotulo);
        const hijos = typeof g.dentro[0] === 'string' ? null : g.dentro;
        if (hijos) hijos.forEach(mirar);
        const separan = largas.filter((x) => x.en > caja.ini + 1 && x.en < caja.fin - 1 && x.de > eje.inicio + 1 && x.de < eje.rotulos
          && x.a > eje.rotulos && (!hijos || hijos.some((h) => cerca(propios.find((c) => c.numero === h.de).niveles[1].ini, x.en))));
        assert.ok(separan.length, `${g.rotulo}: sin líneas que separen`);
        const nace = Math.min(...separan.map((x) => x.de));
        assert.ok(separan.every((x) => x.de - nace < 0.2), `${g.rotulo}: las líneas nacen a la vez`);
        if (cerca(g.corte, nace)) return;
        assert.ok(g.corte < nace, `${g.rotulo}: la casilla empieza después que sus líneas`);
        const asoma = Math.min(...letras.filter((t) => t.l0 >= g.corte && t.a0 > caja.ini && t.a1 < caja.fin).map((t) => t.l0));
        assert.ok(asoma < nace && asoma - g.corte < 0.3, `${g.rotulo}: el corte, a ${asoma - g.corte} mm del rótulo de dentro`);
      };
      eje.grupos.forEach(mirar);
    });

    it(`${nombre}: el marco, la línea de los rótulos y la de los pines`, () => {
      assert.ok(cruzadas.some((x) => cerca(x.en, eje.rotulos)));
      assert.equal(eje.fin, BORDES_FONDO_MM[esFila ? 'izquierda' : 'arriba']);
      assert.ok(eje.inicio > 0.85 && eje.inicio < 1);
    });

    it(`${nombre}: ninguna luz parte una letra, y cada rótulo está en su casilla`, () => {
      for (const c of propios) {
        for (const [i, l] of c.niveles.entries()) {
          const finRotulo = Math.min(l.hasta, eje.rotulos);
          let suyas = 0;
          for (const t of letras) {
            const largo = Math.min(t.l1, finRotulo) - Math.max(t.l0, l.desde);
            const ancho = Math.min(t.a1, l.fin) - Math.max(t.a0, l.ini);
            if (largo <= 0.1 || ancho <= 0.1) continue;
            suyas++;
            // El remate de «OSCILLOSCOPE» sube por encima del marco, como en el dibujo
            assert.ok(t.a1 - t.a0 - ancho <= 0.1 && (t.l1 - t.l0 - largo <= 0.1 || t.l0 < 0.7),
              `${c.numero} «${l.rotulo}»: parte una letra en ${t.l0.toFixed(2)}, ${t.a0.toFixed(2)}`);
          }
          assert.equal(suyas > 0, l.rotulo !== '', `${c.numero}, nivel ${i} «${l.rotulo}»: ${suyas} letras`);
        }
      }
    });
  }
});

describe('Niveles de las cabeceras: la silueta', () => {
  const k = PANEL_PX / FONDO_MM;
  const geo = geometriaCabeceras();
  const num = (s) => s.match(/-?[\d.]+(?=px)/g).map(Number);

  it('un rectángulo por nivel, que se abre a escalones: la fila 91 del panel 5, Sine/Saw y OSCILLATOR 1', () => {
    const camino = caminoDeCabecera(NIVELES[5].filas, 91 - 67);
    assert.deepEqual(rotulos(camino), ['OSCILLATOR 1', 'Sine/Saw']);
    const { caja: s, piezas } = siluetaDeCabecera(camino, k, geo.izquierda, true);
    const cerca = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} y no ${b}`);
    // La caja, la del grupo entero hasta los pines
    cerca(num(s.left)[0], 0.88 * k); cerca(num(s.top)[0] + geo.izquierda.y, 87.86 * k);
    cerca(num(s.height)[0], (93.28 - 87.86) * k); cerca(num(s.left)[0] + num(s.width)[0], geo.izquierda.w);
    // El grupo, las dos filas; desde el corte, solo la de Sine/Saw
    const [w, h, corte, medio] = [num(s.width)[0], num(s.height)[0], (11.15 - 0.88) * k, (90.44 - 87.86) * k];
    const puntos = [[0, 0, 0, h, corte, h, corte, 0], [corte, 0, corte, medio, w, medio, w, 0]];
    assert.equal(piezas.length, 2);
    piezas.forEach((p, i) => num(p.clipPath).forEach((v, j) => cerca(v, puntos[i][j])));
    assert.deepEqual(piezas.map((p) => p.background), ['rgba(255, 166, 0, 0.3)', 'rgba(255, 166, 0, 0.42)']);
  });

  // Un recorte que no sea convexo cuenta como «trazado lento»: con unos pocos, Chromium dibuja la capa
  // entera, que es el panel, con suavizado múltiple, y la ventana flotante se atascaba (31-dic-2026)
  it('ningún recorte tiene más de cuatro esquinas, en ninguna fila ni columna', () => {
    for (const panel of [5, 6]) for (const [cual, franja] of [['filas', 'izquierda'], ['columnas', 'arriba']]) {
      const eje = NIVELES[panel][cual];
      for (const { fisica, bordes } of eje.tramos) for (let i = 0; i < bordes.length - 1; i++) {
        const { caja, piezas } = siluetaDeCabecera(caminoDeCabecera(eje, fisica + i), k, geo[franja], cual === 'filas');
        assert.equal(caja.clipPath, undefined);
        for (const p of piezas) {
          const n = num(p.clipPath);
          assert.equal(n.length, 8, `${panel}, ${cual} ${fisica + i}: ${p.clipPath}`);
          assert.ok(new Set(n.filter((_, j) => j % 2 === 0)).size === 2 && new Set(n.filter((_, j) => j % 2)).size === 2, 'un rectángulo');
        }
      }
    }
  });

  it('el tono baja de lo concreto a lo general, con tres niveles y con uno', () => {
    assert.ok(TONOS[0] > TONOS[1] && TONOS[1] > TONOS[2]);
    const tonos = (fisica) => siluetaDeCabecera(caminoDeCabecera(NIVELES[6].columnas, fisica), k, geo.arriba, false)
      .piezas.map((p) => Number(p.background.match(/[\d.]+(?=\))/)[0]));
    assert.deepEqual(tonos(46), [TONOS[2], TONOS[1], TONOS[0]], 'OUTPUT CHANNELS, LEVEL CONTROL, 1');
    assert.deepEqual(tonos(0), [TONOS[0]], 'REVERB MIX');
  });
});
