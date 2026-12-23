/**
 * La sala con navegadores de verdad y conexión WebRTC real, sin nadie de fuera:
 * el relé es local.
 *
 *   npm run build:web (o build.mjs --outdir=…)
 *   node design/sala/probar_sala.mjs <carpeta compilada> [chromium|firefox|mixto]
 *   … aislado   sin camino directo entre los dos: ha de decirlo en pantalla
 *   … publico   con los relés públicos de Trystero, como en la web
 *
 * Entre dos máquinas, con la web publicada: el segundo aparato es un navegador
 * de otro ordenador, abierto con --remote-debugging-port y traído por un túnel:
 *
 *   WEB=https://… CDP=http://127.0.0.1:9333 node design/sala/probar_sala.mjs docs publico
 *
 * Con la aplicación de escritorio de segundo aparato (o de los dos, con CDP_UNO), abierta con
 * --remote-debugging-port; si es en esta misma máquina vale también el relé local:
 *
 *   ESCRITORIO=1 CDP=http://127.0.0.1:9222 node design/sala/probar_sala.mjs dist-app
 */
import assert from 'node:assert/strict';
import { chromium, firefox } from 'playwright';
import { servir } from './rele_local.mjs';

const [carpeta = 'docs', cual = 'chromium'] = process.argv.slice(2);
const srv = await servir(carpeta);
if (process.env.WEB) srv.web = process.env.WEB;
const motor = { chromium, firefox };
const abiertos = new Map();
const { CDP, CDP_UNO, ESCRITORIO } = process.env;
const navegador = async (n) => {
  if (/^remoto/.test(n) && !abiertos.has(n)) abiertos.set(n, await chromium.connectOverCDP(n === 'remoto' ? CDP : CDP_UNO));
  if (!abiertos.has(n)) abiertos.set(n, await motor[n].launch({ firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 }, args: n === 'chromium' ? ['--autoplay-policy=no-user-gesture-required', ...(cual === 'aislado' ? ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp'] : [])] : [] }));
  return abiertos.get(n);
};
let fallos = 0;
const paso = async (texto, fn) => {
  try { const r = await fn(); console.log('✔', texto, r ?? ''); } catch (e) { fallos++; console.log('✖', texto, '\n   ', e.message.split('\n').slice(0, 6).join('\n    ')); }
};

async function aparato(nombre, n) {
  // La aplicación de escritorio tiene una sola ventana, con su página puesta: se usa esa
  const escritorio = !!ESCRITORIO && /^remoto/.test(n);
  const nav = await navegador(n);
  const ctx = escritorio ? nav.contexts()[0] : await nav.newContext({ viewport: { width: 1100, height: 750 }, locale: 'es-ES' });
  await ctx.addInitScript((rele) => {
    localStorage.setItem('synthigme-language', 'es');
    // Cuánto tarda cada muestreo (MS_MUESTRA, sala/enlaceSynthi.js)
    const real = window.setInterval, m = window.__muestras = { n: 0, ms: 0 };
    window.setInterval = (fn, ms, ...v) => real(ms !== 33 ? fn : () => { const t = performance.now(); fn(); m.ms += performance.now() - t; m.n++; }, ms, ...v);
    if (rele) localStorage.setItem('synthigme-sala-reles', rele);
    localStorage.setItem('synthigme-ask-before-restore', 'false');
  }, cual === 'publico' ? null : srv.rele);
  const page = escritorio ? ctx.pages()[0] : await ctx.newPage();
  const web = escritorio ? `${new URL(page.url()).origin}/` : srv.web;
  // En el escritorio, cerrar sin despedirse es irse de la página
  const cerrar = () => (escritorio ? page.goto('about:blank') : ctx.close());
  const p = { nombre, ctx, page, web, cerrar, pedidos: [], errores: [], sockets: [] };
  page.on('request', r => p.pedidos.push(r.url()));
  page.on('websocket', w => p.sockets.push(w.url()));
  page.on('pageerror', e => p.errores.push(`${nombre}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') p.errores.push(`${nombre}: ${m.text().slice(0, 200)}`); });
  await page.goto(web);
  await page.waitForFunction(() => window._synthApp?.largeMatrixControl?.pinesPuestos && document.getElementById('btnSala'));
  await page.waitForTimeout(2500);
  p.osc = (o, k) => page.evaluate(([o, k]) => window._synthApp._oscillatorUIs[`panel3-osc-${o}`].knobs[k].getValue(), [o, k]);
  p.girar = (o, k, v) => page.evaluate(([o, k, v]) => window._synthApp._oscillatorUIs[`panel3-osc-${o}`].knobs[k].setValue(v), [o, k, v]);
  p.pin = (m, r, c) => page.evaluate(([m, r, c]) => window._synthApp[m].getPinElement(r, c)?.click(), [m, r, c]);
  p.pines = (m) => page.evaluate((m) => JSON.stringify(window._synthApp[m].pinesPuestos().sort()), m);
  p.rango = (o) => page.evaluate((o) => window._synthApp._oscillatorUIs[`panel3-osc-${o}`].rangeState, o);
  p.entrar = async (sala) => {
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('sala:abrir')));
    await page.fill('.sala-dialog input[name=sala]', sala);
    await page.fill('.sala-dialog input[name=aparato]', nombre);
    await page.evaluate(() => document.querySelector('.sala-dialog button[type=submit]').click());
  };
  p.cuantos = (n, ms = 20000) => page.waitForFunction((n) => document.querySelector('.quickbar-sala-cuenta').textContent === String(n), n, { timeout: ms });
  return p;
}
const hasta = async (fn, ms = 4000) => {
  const t0 = Date.now(); let e;
  while (Date.now() - t0 < ms) { try { await fn(); return Date.now() - t0; } catch (x) { e = x; await new Promise(r => setTimeout(r, 20)); } }
  throw e;
};

const [n1, n2] = { chromium: ['chromium', 'chromium'], firefox: ['firefox', 'firefox'], mixto: ['chromium', 'firefox'] }[cual] ?? ['chromium', 'chromium'];
const a = await aparato('Uno', CDP_UNO ? 'remoto uno' : n1);
const b = await aparato('Dos', CDP ? 'remoto' : n2);

await paso('sin entrar en una sala no se carga la librería ni se contacta con nadie', () => {
  for (const p of [a, b]) {
    assert.deepEqual(p.pedidos.filter(u => !u.startsWith(p.web) && !/^(data|blob):/.test(u)), []);
    assert.deepEqual(p.pedidos.filter(u => u.includes('transporteWebrtc')), []);
    assert.deepEqual(p.sockets, []);
  }
});

await a.girar(1, 6, 3.21);
await a.pin('largeMatrixAudio', 3, 4);
await b.pin('largeMatrixAudio', 10, 10);
const azar = cual === 'publico' ? Math.random().toString(36).slice(2, 10) : 'prueba';
await a.entrar(`Sala de  ${azar}`);
// Por debajo de 2 s no hay «primero»: lo decide el identificador (MARGEN_EDAD, sala/sesion.js)
await a.page.waitForTimeout(2500);
await b.entrar(`sala-de-${azar} `);
if (cual === 'aislado') {
  await paso('sin camino directo, se dice en pantalla', async () => {
    const t = Date.now();
    const texto = (p) => p.page.evaluate(() => document.querySelector('.sala-dialog__aviso').textContent);
    await hasta(async () => assert.match(await texto(a) + await texto(b), /no se ha podido conectar directamente/), 60000);
    return `a los ${Math.round((Date.now() - t) / 1000)} s: «${await texto(a)}» / «${await texto(b)}»`;
  });
  for (const n of abiertos.values()) await n.close();
  srv.cerrar();
  process.exit(fallos ? 1 : 0);
}
await paso('se encuentran', async () => { const t = Date.now(); await a.cuantos(2); await b.cuantos(2); return `${Date.now() - t} ms`; });
await paso('quien entra recibe el estado, y pierde su pin', () => hasta(async () => {
  assert.equal(await b.osc(1, 6), 3.21);
  assert.equal(await b.pines('largeMatrixAudio'), await a.pines('largeMatrixAudio'));
  assert.notEqual(await a.pines('largeMatrixAudio'), '[]');
}));
await paso('un giro de a llega a b', async () => {
  await a.girar(5, 2, 0.77);
  return `${await hasta(async () => assert.equal(await b.osc(5, 2), 0.77))} ms`;
});
await paso('y cambia el audio de b, no solo el dibujo', async () => {
  // El estado de audio del oscilador 5, y la ganancia de verdad del nodo conectado a la matriz (pin 3:4)
  const estado = (p) => p.page.evaluate(() => JSON.stringify(window._synthApp._panelAudios[3].state[4]));
  const antes = await estado(b);
  await a.girar(5, 2, 0.31);
  await hasta(async () => { assert.notEqual(await estado(b), antes); assert.equal(await estado(b), await estado(a)); });
  const conexiones = (p) => p.page.evaluate(() => JSON.stringify(Object.keys(window._synthApp._panel3Routing.connections).sort()));
  assert.notEqual(await conexiones(b), '[]');
  assert.equal(await conexiones(b), await conexiones(a));
  return `${await estado(b)} · conexiones ${await conexiones(b)}`;
});
await paso('un pin de b llega a a, y quitarlo también', async () => {
  await b.pin('largeMatrixControl', 6, 8);
  const puesto = await hasta(async () => { assert.match(await a.pines('largeMatrixControl'), /\[6,8,/); });
  await a.pin('largeMatrixControl', 6, 8);
  const quitado = await hasta(async () => { assert.equal(await b.pines('largeMatrixControl'), '[]'); });
  return `${puesto} y ${quitado} ms`;
});
await paso('el rango HI/LO', async () => {
  await a.page.evaluate(() => window._synthApp._oscillatorUIs['panel3-osc-2']._rangeEl.click());
  await hasta(async () => assert.equal(await b.rango(2), await a.rango(2)));
});
await paso('un arrastre de verdad con el ratón: el valor final es el mismo', async () => {
  const caja = await a.page.evaluate(() => {
    const el = window._synthApp._oscillatorUIs['panel3-osc-3'].knobs[0].rootEl.getBoundingClientRect();
    return [el.x + el.width / 2, el.y + el.height / 2];
  });
  await a.page.evaluate(() => {
    const k = window._synthApp._oscillatorUIs['panel3-osc-3'].knobs[0];
    const ev = (t, y) => new PointerEvent(t, { bubbles: true, pointerId: 7, isPrimary: true, button: 0, buttons: 1, clientX: 300, clientY: y });
    k.rootEl.setPointerCapture = () => {};
    k.rootEl.dispatchEvent(ev('pointerdown', 400));
    window.__arrastre = (y) => { k.rootEl.dispatchEvent(ev('pointermove', y)); window.dispatchEvent(ev('pointermove', y)); };
    window.__soltar = (y) => { k.rootEl.dispatchEvent(ev('pointerup', y)); window.dispatchEvent(ev('pointerup', y)); };
  });
  for (let y = 400; y > 330; y -= 2) { await a.page.evaluate((y) => window.__arrastre(y), y); await a.page.waitForTimeout(8); }
  await a.page.evaluate(() => window.__soltar(330));
  const v = await a.osc(3, 0);
  assert.ok(v > 0, `el mando se ha movido (${v}) ${caja}`);
  await hasta(async () => assert.equal(await b.osc(3, 0), await a.osc(3, 0)));
  return v.toFixed(3);
});
await paso('el silencio no viaja', async () => {
  const antes = await b.page.getAttribute('.mobile-quickbar__mute', 'aria-pressed');
  await a.page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:toggleMute')));
  await a.page.waitForTimeout(800);
  assert.equal(await b.page.getAttribute('.mobile-quickbar__mute', 'aria-pressed'), antes);
});
await paso('deshacer en a no quita lo de b', async () => {
  // Deshacer espera al audio, y Firefox sin tarjeta de sonido no lo arranca nunca
  if (await a.page.evaluate(() => window._synthApp.engine.audioCtx?.state) !== 'running') return '(sin probar: aquí no arranca el audio)';
  await b.girar(7, 0, 0.5);
  await hasta(async () => assert.equal(await a.osc(7, 0), 0.5));
  await a.girar(8, 0, 0.6);
  await a.page.waitForTimeout(150);
  await b.girar(7, 1, 0.4);
  await hasta(async () => assert.equal(await a.osc(7, 1), 0.4));
  // Con el menú de ahora el botón queda debajo del diálogo de la sala: se pulsa por dentro
  await a.page.evaluate(() => document.getElementById('btnUndo').click());
  await hasta(async () => assert.equal(await a.osc(8, 0), 0));
  await a.page.waitForTimeout(300);
  assert.equal(await a.osc(7, 0), 0.5);
  assert.equal(await a.osc(7, 1), 0.4);
  await hasta(async () => assert.equal(await b.osc(8, 0), 0));
});
await paso('retardo', async () => {
  // Ida y vuelta medida en un solo reloj: b copia en un mando lo que le llega en otro
  await b.page.evaluate(() => {
    const k = window._synthApp._oscillatorUIs['panel3-osc-9'].knobs;
    window.__copia = setInterval(() => { if (k[4].getValue() !== k[2].getValue()) k[4].setValue(k[2].getValue()); }, 1);
  });
  const t = await a.page.evaluate(async () => {
    const k = window._synthApp._oscillatorUIs['panel3-osc-9'].knobs;
    const t = [];
    for (let i = 0; i < 30; i++) {
      const v = 0.1 + i / 100, ini = performance.now();
      k[2].setValue(v);
      while (k[4].getValue() !== v && performance.now() - ini < 5000) await new Promise(r => setTimeout(r, 1));
      t.push((performance.now() - ini) / 2);
      await new Promise(r => setTimeout(r, 40 + i * 3));
    }
    return t.sort((x, y) => x - y);
  });
  await b.page.evaluate(() => clearInterval(window.__copia));
  return `del mando de uno al del otro: mediana ${Math.round(t[15])} ms, máximo ${Math.round(t[29])} ms`;
});
// Todo lo que guarda un patch, en una lista plana: sitio → valor
const patch = (p) => p.page.evaluate(() => {
  const hojas = {};
  const ir = (v, ruta) => { if (v && typeof v === 'object') for (const k of Object.keys(v)) ir(v[k], `${ruta}/${k}`); else hojas[ruta] = v; };
  const { matrixAudio, matrixControl, ...modulos } = window._synthApp._serializeCurrentState().modules;
  ir(modulos, '');
  return hojas;
});
const iguales = (x, y) => {
  assert.deepEqual(Object.keys(x), Object.keys(y));
  const distintas = Object.keys(x).filter(k => (typeof x[k] === 'number' ? Math.abs(x[k] - y[k]) > 1e-9 : x[k] !== y[k]));
  assert.deepEqual(distintas.map(k => `${k}: ${x[k]} / ${y[k]}`), []);
};
await paso('todos los mandos de todos los módulos', async () => {
  const antes = await patch(a);
  await a.page.evaluate(async () => {
    const estado = window._synthApp._serializeCurrentState();
    const otro = { signal: 'control', control: 'signal', hi: 'lo', lo: 'hi' };
    const ir = (o) => {
      for (const [k, v] of Object.entries(o)) {
        if (v && typeof v === 'object') ir(v);
        else if (typeof v === 'number') o[k] = v >= 1 ? v - 1 : v + 1;
        else if (typeof v === 'boolean') o[k] = !v;
        else o[k] = otro[v] ?? v;
      }
    };
    const { matrixAudio, matrixControl, ...modulos } = estado.modules;
    ir(modulos);
    // Lo grabado es un texto: otro que valga, con los 1024 pasos distintos
    const sec = window._synthApp._sequencerModule, antes = sec.getMemoria();
    sec._escribir(0, Uint8Array.from({ length: 8192 }, (_, i) => (i % 8 === 7 ? 0 : i % 8 === 6 ? (i >> 3) & 15 : (i * 37) >> 2)));
    modulos.sequencer.memoria = sec.getMemoria();
    sec.setMemoria(antes);
    // Cargar un patch espera al audio, que en Firefox sin tarjeta de sonido no arranca nunca
    const { engine } = window._synthApp, dsp = engine.dspEnabled;
    engine.dspEnabled = dsp && engine.audioCtx?.state === 'running';
    await window._synthApp._applyPatch({ modules: modulos });
    engine.dspEnabled = dsp;
  });
  const despues = await patch(a);
  // El desplazamiento de los teclados no tiene mando en el panel
  const quietas = Object.keys(antes).filter(k => antes[k] === despues[k] && !k.endsWith('/pitchOffset'));
  assert.deepEqual(quietas, [], 'la prueba tenía que cambiarlos todos');
  const sinPitchOffset = (h) => Object.fromEntries(Object.entries(h).filter(([k]) => !k.endsWith('/pitchOffset')));
  const ms = await hasta(async () => iguales(sinPitchOffset(await patch(b)), sinPitchOffset(await patch(a))));
  const mudos = (p) => p.page.evaluate(() => JSON.stringify(window._synthApp.engine.outputMutes));
  assert.equal(await mudos(b), await mudos(a));
  return `${Object.keys(antes).length} valores en ${ms} ms`;
});
await paso('teclas, gates y botones: se oyen y se ven en el otro, y se sueltan', async () => {
  await b.page.evaluate(() => {
    const app = window._synthApp, o = window.__oido = [];
    const oir = (m, f, n) => { const real = m[f].bind(m); m[f] = (...v) => { o.push([n, ...v.filter(x => typeof x !== 'object')].join(' ')); return real(...v); }; };
    oir(app._keyboardModules.upper, 'noteOn', 'tecla'); oir(app._keyboardModules.upper, 'noteOff', 'suelta');
    oir(app._panel1EnvelopeShaperModules?.[1] ?? app._envelopeShaperModules[1], 'setGate', 'gate');
    oir(app._sequencerModule, 'pressButton', 'boton');
  });
  const oido = async (que) => { const ms = await hasta(async () => assert.deepEqual(await b.page.evaluate(() => window.__oido), que)); await b.page.evaluate(() => { window.__oido.length = 0; }); return ms; };
  const bajada = () => b.page.evaluate(() => document.getElementById('upper-C4')?.classList.contains('key-pressed-ajena'));
  const tecla = (type) => a.page.evaluate((type) => document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: 'keyboard-upper', type, note: 60, velocity: type === 'noteon' ? 77 : 0 } })), type);
  const t = [];
  await tecla('noteon'); t.push(await oido(['tecla 60 77']));
  await hasta(async () => assert.equal(await bajada(), true));
  await tecla('noteoff'); t.push(await oido(['suelta 60']));
  assert.equal(await bajada(), false);
  const gate = (tipo) => a.page.evaluate((tipo) => document.querySelectorAll('.envelope-shaper__gate-btn')[1].dispatchEvent(new PointerEvent(tipo, { bubbles: true })), tipo);
  await gate('pointerdown'); t.push(await oido(['gate true']));
  await gate('pointerup'); t.push(await oido(['gate false']));
  await a.page.evaluate(() => document.querySelector('[data-button-name=runForward]').click()); t.push(await oido(['boton runForward']));
  // Con una tecla pulsada, b se va de la sala: no se le queda sonando
  await tecla('noteon'); await oido(['tecla 60 77']);
  const boton = (p) => p.page.evaluate(() => { document.dispatchEvent(new CustomEvent('sala:abrir')); document.querySelector('.sala-dialog button[type=submit]').click(); });
  await boton(b); await oido(['suelta 60']);
  await b.entrar(`sala de ${azar}`); await b.cuantos(2);
  // Y al volver, sigue pulsada
  await hasta(async () => assert.equal(await bajada(), true), 8000);
  await tecla('noteoff'); await hasta(async () => assert.equal(await bajada(), false));
  return `${t.join(', ')} ms`;
});
await paso('la nota que retiene el teclado al soltar', async () => {
  const tecla = (p, type, note) => p.page.evaluate(([type, note]) => document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: 'keyboard-upper', type, note, velocity: type === 'noteon' ? 77 : 0 } })), [type, note]);
  const retenida = (p) => p.page.evaluate(() => window._synthApp._keyboardModules.upper.retenida);
  await tecla(a, 'noteon', 67); await tecla(b, 'noteon', 64);
  await Promise.all([tecla(a, 'noteoff', 67), tecla(b, 'noteoff', 64)]);
  await a.page.waitForTimeout(400);
  assert.equal(await retenida(a), await retenida(b));
  assert.match(await retenida(a), /^6[47]\/77$/);
  return await retenida(a);
});
// ── Un solo secuenciador, que lleva el máster ──
const maestro = (p) => p.page.evaluate(() => {
  if (!document.querySelector('.sala-dialog')) document.dispatchEvent(new CustomEvent('sala:abrir'));
  const boton = document.querySelector('.sala-dialog__maestro');
  return { lista: [...document.querySelectorAll('.sala-dialog__lista li')].filter(li => /máster/.test(li.textContent)).map(li => li.textContent), boton: boton.textContent, puede: !boton.disabled };
});
const pulsarMaestro = (p) => p.page.evaluate(() => document.querySelector('.sala-dialog__maestro').click());
const contar = (p) => p.page.evaluate(() => {
  const sec = window._synthApp._sequencerModule, oido = window.__pasos = [];
  const real = sec.onCounterChange;
  sec.onCounterChange = (paso, texto) => { oido.push(paso); real(paso, texto); };
  const alReiniciar = sec.onReset;
  sec.onReset = (paso, texto) => { oido.push(paso); alReiniciar(paso, texto); };
});
const iba = (p) => p.page.evaluate(() => window.__pasos.at(-1) ?? 0);
const boton = (p, b) => p.page.evaluate((b) => document.querySelector(`[data-button-name=${b}]`).click(), b);
const suena = async (p) => (await p.page.evaluate(() => window._synthApp.engine.audioCtx?.state)) === 'running';
await contar(a); await contar(b);
await paso('el máster está a la vista en los dos: el primero', async () => {
  await hasta(async () => {
    assert.match((await maestro(a)).lista.join('|'), /^Uno.*este · máster$/);
    assert.match((await maestro(b)).lista.join('|'), /^Uno.*máster$/);
  });
  return (await maestro(b)).boton;
});
const estrella = (p) => p.page.evaluate(() => !document.querySelector('.quickbar-sala-maestro').hidden);
const soloLaEstrellaDe = async (p, otro) => hasta(async () => assert.deepEqual([await estrella(p), await estrella(otro)], [true, false]));
await paso('con candado el otro no puede; sin él, sí, y vuelve; la estrella de la barra va con él', async () => {
  await soloLaEstrellaDe(a, b);
  await pulsarMaestro(a);
  const ms = await hasta(async () => assert.equal((await maestro(b)).puede, false));
  await pulsarMaestro(b);
  assert.match((await maestro(b)).lista.join('|'), /^Uno.*🔒$/);
  await pulsarMaestro(a);
  await hasta(async () => assert.equal((await maestro(b)).puede, true));
  await pulsarMaestro(b);
  const cambio = await hasta(async () => assert.match((await maestro(a)).lista.join('|'), /^Dos/));
  await soloLaEstrellaDe(b, a);
  await pulsarMaestro(a);
  await hasta(async () => assert.match((await maestro(b)).lista.join('|'), /^Uno/));
  return `candado en ${ms} ms, cambio en ${cambio} ms`;
});
/** Pone un pin por lo que une, con el mando que haga falta. */
const unir = (p, matriz, fila, columna) => p.page.evaluate(([matriz, fila, columna]) => {
  const app = window._synthApp, { sourceMap, destMap } = matriz === 'largeMatrixAudio' ? app._panel3Routing : app._panel6Routing;
  const de = (mapa, que) => [...mapa].find(([, v]) => Object.entries(que).every(([k, x]) => v[k] === x))[0];
  app[matriz].getPinElement(de(sourceMap, fila), de(destMap, columna)).click();
}, [matriz, fila, columna]);
const suenaAlguno = [await suena(a), await suena(b)];
if (!suenaAlguno[0]) console.log('–', 'un solo secuenciador en marcha: sin probar, aquí no arranca el audio del máster');
else {
  await paso('lo arranca b, lo lleva a, y b lo sigue', async () => {
    await boton(a, 'stop'); await boton(a, 'masterReset');
    await a.page.evaluate(() => {
      const app = window._synthApp, sec = app._sequencerModule;
      app._sequencerKnobs.clockRate.setValue(0.83); // unos 17 por segundo
      if (!sec.switches.runClock) document.querySelector('[data-switch-name=runClock]').click();
      for (const k of Object.keys(sec.switches)) if (k !== 'runClock' && sec.switches[k]) document.querySelector(`[data-switch-name=${k}]`).click();
    });
    await unir(a, 'largeMatrixAudio', { kind: 'sequencer', output: 'clock' }, { kind: 'sequencerControl', controlType: 'clock' });
    await a.page.waitForTimeout(500);
    await boton(b, 'runForward');
    await hasta(async () => assert.ok(await iba(b) > 20, `b va por el ${await iba(b)}`), 6000);
    const [x, y] = await Promise.all([iba(a), iba(b)]);
    assert.ok(Math.abs(x - y) <= 2, `${x} y ${y}`);
    assert.equal(await b.page.evaluate(() => window._synthApp._sequencerModule._papel), 'seguidor');
    return `van por el ${x} y el ${y}`;
  });
  await paso('lo que graba el máster lo tiene el otro', async () => {
    await a.page.evaluate(() => {
      const app = window._synthApp;
      app._sequencerModule.setMemoria('');
      app._joystickModules.left.setPosition(0.7, 0.7);
      for (const k of ['rangeX', 'rangeY']) app._joystickKnobs.left[k].knobInstance.setValue(1);
    });
    await unir(a, 'largeMatrixControl', { kind: 'joystick', side: 'left', axis: 'y' }, { kind: 'sequencerInput', inputType: 'voltageACE' }).catch(e => { throw new Error('pin: ' + e.message.split('\n')[0]); });
    await a.page.waitForTimeout(300);
    await b.page.evaluate(() => document.querySelector('[data-switch-name=abKey1]').click());
    await a.page.waitForTimeout(2000);
    await b.page.evaluate(() => document.querySelector('[data-switch-name=abKey1]').click());
    await hasta(async () => {
      const [x, y] = await Promise.all([a, b].map(p => p.page.evaluate(() => window._synthApp._sequencerModule.getMemoria())));
      assert.notEqual(x, '');
      assert.equal(x, y);
    });
    return `${(await a.page.evaluate(() => window._synthApp._sequencerModule._memoria.datos.filter(v => v).length))} bytes grabados`;
  });
  await paso('con el reloj a tope, 50 pasos por segundo', async () => {
    await boton(a, 'resetSequence');
    await a.page.evaluate(() => window._synthApp._sequencerKnobs.clockRate.setValue(1));
    await a.page.waitForTimeout(1000);
    const [x, y] = await Promise.all([iba(a), iba(b)]);
    await boton(b, 'stop');
    await hasta(async () => assert.equal(await iba(a), await iba(b)));
    assert.ok(x > 30, `va por el ${x}`);
    assert.ok(Math.abs(x - y) < 15, `${x} y ${y}`);
    return `van por el ${x} y el ${y}; parados, los dos en el ${await iba(a)}`;
  });
  if (suenaAlguno[1]) await paso('b se hace máster en marcha: sigue desde donde iba', async () => {
    await a.page.evaluate(() => window._synthApp._sequencerKnobs.clockRate.setValue(0.83));
    await boton(a, 'resetSequence'); await boton(a, 'runForward');
    await hasta(async () => assert.ok(await iba(a) > 10));
    const antes = await iba(a);
    await pulsarMaestro(b);
    await hasta(async () => assert.ok(await iba(b) > antes + 10 && await iba(a) > antes + 10), 6000);
    const pasos = await a.page.evaluate((d) => window.__pasos.slice(window.__pasos.lastIndexOf(d)), antes);
    assert.ok(pasos.every((p, i) => !i || Math.abs(p - pasos[i - 1]) <= 3), pasos.join());
    assert.equal(await a.page.evaluate(() => window._synthApp._sequencerModule._papel), 'seguidor');
    await pulsarMaestro(a);
    await hasta(async () => assert.match((await maestro(b)).lista.join('|'), /^Uno/));
    return `en el ${antes}, y siguió`;
  });
  await boton(a, 'stop');
  await a.page.waitForTimeout(500);
}
await paso('lo que cuesta mirar el Synthi treinta veces por segundo', async () => {
  const m = await a.page.evaluate(() => window.__muestras);
  return `${(m.ms / m.n).toFixed(3)} ms cada vez (${m.n} veces)`;
});
await paso('sin tocar nada no hay eco: los dos quedan iguales y quietos', async () => {
  const foto = async (p) => JSON.stringify([await patch(p), await p.page.evaluate(() => [window._synthApp.largeMatrixAudio.serialize(), window._synthApp.largeMatrixControl.serialize()])], (k, v) => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : v)).replace(/"[^"]*pitchOffset":[^,}]*,?/g, '');
  const f = await foto(a);
  await a.page.waitForTimeout(4000);
  assert.equal(await foto(a), f);
  assert.equal(await foto(b), f);
});
if (process.env.CAPTURAS) {
  await a.page.evaluate(() => document.dispatchEvent(new CustomEvent('sala:abrir')));
  await a.page.waitForTimeout(500);
  await a.page.screenshot({ path: `${process.env.CAPTURAS}/dentro.png` });
}
await paso('al irse b, a se entera', async () => { const t = Date.now(); await b.page.evaluate(() => { document.dispatchEvent(new CustomEvent('sala:abrir')); document.querySelector('.sala-dialog button[type=submit]').click(); }); await a.cuantos(1); return `${Date.now() - t} ms`; });
await paso('b vuelve y recibe lo que se tocó entretanto', async () => {
  await a.girar(10, 0, 0.9);
  // Y lo que se haya grabado
  await a.page.evaluate(() => { const sec = window._synthApp._sequencerModule; sec._escribir(0, new Uint8Array(8192).fill(3, 0, 800)); });
  await b.entrar(`sala de ${azar}`);
  await b.cuantos(2).catch(async (e) => {
    for (const p of [a, b]) console.log('   ', p.nombre, await p.page.evaluate(() => document.querySelector('.quickbar-sala-cuenta').textContent + ' | ' + document.querySelector('.sala-dialog').innerText.replace(/\n+/g, ' | ')));
    throw e;
  });
  await hasta(async () => assert.equal(await b.osc(10, 0), 0.9));
  const memoria = (p) => p.page.evaluate(() => window._synthApp._sequencerModule.getMemoria());
  await hasta(async () => { assert.notEqual(await memoria(b), ''); assert.equal(await memoria(b), await memoria(a)); });
});
await paso('cae el máster sin despedirse, con el candado echado: lo lleva el otro', async () => {
  const c = await aparato('Tres', n1);
  await c.entrar(`sala de ${azar}`); await c.cuantos(3);
  // Que lo sea el que va a caer
  await hasta(async () => { if ((await maestro(c)).puede && !/^Tres/.test((await maestro(c)).lista.join())) await pulsarMaestro(c); assert.match((await maestro(a)).lista.join('|'), /^Tres/); });
  await pulsarMaestro(c);
  await hasta(async () => assert.match((await maestro(a)).lista.join('|'), /🔒$/));
  const t = Date.now();
  await c.ctx.close();
  await hasta(async () => { for (const p of [a, b]) assert.match((await maestro(p)).lista.join('|'), /^Uno[^🔒]*$/u); }, 30000);
  return `${Date.now() - t} ms`;
});
await paso('cerrar la página sin despedirse', async () => { const t = Date.now(); await b.cerrar(); await a.cuantos(1, 30000); return `${Date.now() - t} ms`; });
await paso(cual === 'publico' ? 'con quién se ha contactado' : 'solo se ha contactado con el relé propio', () => {
  if (cual === 'publico') return [...new Set([...a.sockets, ...b.sockets])].join(' ');
  for (const p of [a, b]) assert.deepEqual([...new Set(p.sockets)].filter(u => !u.startsWith(srv.rele)), []);
});
console.log('errores de consola:', JSON.stringify([...new Set([...a.errores, ...b.errores])].slice(0, 8), null, 1));
for (const n of abiertos.values()) await n.close();
srv.cerrar();
console.log(fallos ? `${fallos} fallos` : 'Todo bien');
process.exit(fallos ? 1 : 0);
