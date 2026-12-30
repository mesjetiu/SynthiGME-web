// Lo que el mono mete en la página: VIGILAR, antes de que cargue la aplicación; DENTRO, con ella ya abierta.

/** Escucha lo que va a la salida, y los worklets que revientan. */
export function VIGILAR() {
  // Lo publicado solo escribe errores en la consola (scripts/build.mjs); src/, patches enteros, y con un guion conectado no se suelta ninguno: la memoria sube sin parar y no es del Synthi
  window.__LOG_LEVEL__ = 1;
  const v = window.__vigila = { fallos: [], worklets: [], oidos: [] };
  const { connect } = AudioNode.prototype, Real = window.AudioWorkletNode;
  AudioNode.prototype.connect = function (a, ...r) {
    if (a instanceof AudioDestinationNode && !v.oidos.some(o => o.de === this)) {
      const oido = new AnalyserNode(this.context, { fftSize: 32768 }); connect.call(this, oido, ...r.slice(0, 1)); v.oidos.push({ de: this, oido, datos: new Float32Array(32768) });
    }
    return connect.call(this, a, ...r);
  };
  window.AudioWorkletNode = class AudioWorkletNode extends Real {
    constructor(c, nombre, o) {
      super(c, nombre, o); this.__nombre = nombre; v.worklets.push(new WeakRef(this));
      this.addEventListener('processorerror', (e) => v.fallos.push({ clase: `worklet roto: ${nombre}`, detalle: e.message || nombre }));
    }
  };
  addEventListener('unhandledrejection', (e) => v.fallos.push({ clase: `promesa sin atender: ${String(e.reason?.message ?? e.reason).replace(/\d+/g, '#').slice(0, 100)}`, detalle: String(e.reason?.stack ?? e.reason).slice(0, 700) }));
}

export async function DENTRO() {
  const app = window._synthApp, V = window.__vigila, espera = (ms) => new Promise(r => setTimeout(r, ms));
  const { mandosDe } = await import('/assets/js/sala/mandos.js'), { undoRedoManager: H } = await import('/assets/js/state/undoRedoManager.js');
  const { savePatch, loadPatch, deletePatch } = await import('/assets/js/state/storage.js'), { SONIDOS } = await import('/assets/js/sonidos/catalogo.js'), { faderThumbCenterY } = await import('/assets/js/utils/panel7Geometry.js'), { closeKeyboard } = await import('/assets/js/ui/keyboardWindow.js');
  const IDS = SONIDOS.map(s => s.id), SOLOS = SONIDOS.filter(s => s.para === 'solo').map(s => s.id), COLORES = ['WHITE', 'GREY', 'GREEN', 'RED', 'BLUE', 'YELLOW', 'CYAN', 'PURPLE'];
  const avisa = (tipo, detail) => document.dispatchEvent(new CustomEvent(tipo, { detail })), tocado = () => avisa('synth:userInteraction');
  const lee = (grabacion = false) => JSON.parse(JSON.stringify(app._serializeCurrentState({ grabacion })));
  const matriz = (x) => (x < 0.6 ? ['audio', app.largeMatrixAudio, () => app._panel3Routing] : ['control', app.largeMatrixControl, () => app._panel6Routing]);
  const elige = (l, x) => l[Math.min(l.length - 1, Math.floor(x * l.length))];
  let mandos, escalas, claves, guardado = null, gesto = null; const pasos = new Set();

  /** Lo que hay distinto entre dos estados: hasta seis sitios. */
  const distinto = (a, b, ruta = '', r = []) => {
    if (r.length > 5 || Object.is(a, b)) return r;
    if (a && b && typeof a === 'object' && typeof b === 'object') for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) distinto(a[k], b[k], `${ruta}/${k}`, r);
    else if (!(typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9)) r.push(`${ruta}: ${JSON.stringify(a)?.slice(0, 60)} → ${JSON.stringify(b)?.slice(0, 60)}`);
    return r;
  };
  // El orden en que se pusieron los pines no cuenta: solo cuáles hay
  const sinOrden = (s) => { const x = JSON.parse(JSON.stringify(s, (k, v) => (v instanceof Map ? [...v] : v))); for (const m of Object.values(x.modules)) for (const [k, l] of Object.entries(m ?? {})) if (Array.isArray(l) && Array.isArray(l[0])) m[k] = Object.fromEntries(l.map(p => [`${p[0]}:${p[1]}`, p.slice(2)])); return x; };
  const compara = (clase, a, b, cuando = '') => { const d = distinto(sinOrden(a), sinOrden(b)); return d.length ? [{ clase: `${clase}: ${d[0].split(':')[0].replace(/\d+/g, '#')}`, detalle: `${cuando}${d.join(' | ')}` }] : []; };

  const quieto = async (tope = 8000) => {
    const t0 = performance.now(); let bien = 0;
    while (bien < 2) {
      bien = !H.isApplying && !app.largeMatrixAudio._turnos.size && !app.largeMatrixControl._turnos.size ? bien + 1 : 0;
      if (performance.now() - t0 > tope) return [{ clase: 'no acaba nunca de aplicar', detalle: `${H.isApplying} ${app.largeMatrixAudio._turnos.size} ${app.largeMatrixControl._turnos.size}` }];
      await espera(8);
    }
    return [];
  };
  /** Un pin dibujado sin conexión, o una conexión sin pin. */
  const pines = () => [0, 1].flatMap(x => {
    const [n, m, rutas] = matriz(x), puestos = new Set(m.pinesPuestos().map(([f, c]) => `${f}:${c}`)), con = new Set(Object.keys(rutas()?.connections ?? {}).filter(k => rutas().connections[k]));
    const mudos = [...puestos].filter(k => !con.has(k)), sueltos = [...con].filter(k => !puestos.has(k));
    return [...mudos.length ? [{ clase: `pin de ${n} dibujado sin conectar`, detalle: mudos.join(' ') }] : [], ...sueltos.length ? [{ clase: `conexión de ${n} sin su pin`, detalle: sueltos.join(' ') }] : []];
  });
  const oir = () => {
    const r = []; let pico = 0;
    for (const { oido, datos } of V.oidos.filter(o => o.de.context.state !== 'closed')) { oido.getFloatTimeDomainData(datos); for (const x of datos) { if (!Number.isFinite(x)) { r.push({ clase: 'la salida da NaN o infinito', detalle: String(x) }); break; } const y = Math.abs(x); if (y > pico) pico = y; } }
    M.pico = Math.max(M.pico, pico); M.ahora = pico;
    if (pico > 100) r.push({ clase: 'la salida se dispara', detalle: `pico ${pico}` });
    return r;
  };
  const nuevos = () => V.fallos.splice(0);

  const M = window.__mono = { pico: 0, ahora: 0, oidas: 0, suenan: 0, gestos: { mueven: 0, no: 0, tapados: 0 }, ruedas: { mueven: 0, no: 0 } };
  M.deFabrica = async () => { document.querySelectorAll('.pip-close').forEach(b => b.click()); avisa('synth:resetToDefaults'); await espera(700); await quieto(); };
  M.empezar = async () => {
    // Firefox sin tarjeta de sonido no acaba nunca de arrancarlo: se sigue sin él, y se dice
    const pasos0 = [() => app.ensureAudio(), () => app.engine.audioCtx.resume(), () => app.engine.ensureWorkletReady()];
    for (const paso of pasos0) await Promise.race([paso(), espera(15000)]);
    M.sinSonido = app.engine.audioCtx?.state !== 'running' && (app.engine.audioCtx?.state ?? 'sin contexto');
    mandos = mandosDe(app); escalas = new Map();
    for (const [k, m] of mandos) if (typeof m.leer() === 'number' && !k.endsWith('retrigger')) { const v = m.leer(); m.poner(-1e6); const min = m.leer(); m.poner(1e6); const max = m.leer(); escalas.set(k, [min, max]); const medio = min + 0.3712 * (max - min); m.poner(medio); if (Math.abs(m.leer() - medio) > (max - min) / 1000) pasos.add(k); m.poner(v); }
    claves = [...mandos.keys()].filter(k => !/memoria|retenida/.test(k));
    const locos = [...escalas].filter(([, [a, b]]) => !(b > a && b < 1e5)); if (locos.length) throw new Error(`escalas: ${JSON.stringify(locos)}`);
    await M.deFabrica(); M.pico = 0;
  };

  const HACER = {
    nada: async (a) => { await espera(500 * a[0]); return ''; },
    mando: (a) => {
      const k = elige(claves, a[0]), m = mandos.get(k), e = escalas.get(k), de = m.leer();
      // Uno de cada seis, a un tope: ahí es donde se rompen las cosas
      const v = e ? e[0] + (e[1] - e[0]) * (a[2] < 0.08 ? 0 : a[2] > 0.92 ? 1 : a[1]) : [true, false, 0, 1, 'hi', 'lo', 'signal', 'control'].find(x => x !== de && m.vale(x));
      if (v !== undefined) m.poner(v); tocado(); return `${k} ${de} → ${m.leer()}`;
    },
    // El gesto lo ha hecho ya el ratón de verdad, desde fuera, donde ha dicho M.apuntar
    arrastra: async () => {
      await espera(40); const { k, m, de, debe, tapado, como } = gesto, a = m.leer(), va = !Object.is(de, a); M.gestos[tapado ? 'tapados' : va ? 'mueven' : 'no']++;
      if (tapado) return `${k} tapado por ${tapado}`;
      if (debe && !va) fallosDe.push({ clase: `el gesto no mueve ${k.replace(/\d+/g, '#')}`, detalle: `${k} sigue en ${de}: ${como} | ${sucesos.join(' | ')}` });
      return `${k} ${de} → ${a} (${como})`;
    },
    // La rueda no gira los mandos: es de la vista, y con Ctrl, del zoom
    rueda: async () => {
      await espera(40); const { k, m, de, tapado, como, vista } = gesto, a = m.leer(), r = m.el().getBoundingClientRect(), va = Math.abs(r.x - vista.x) + Math.abs(r.y - vista.y) + Math.abs(r.width - vista.width) > 0.5; M.ruedas[va ? 'mueven' : 'no']++;
      if (!Object.is(de, a)) fallosDe.push({ clase: 'la rueda gira un mando', detalle: `${k} ${de} → ${a}: ${como}` });
      return `${k} ${como}: la vista ${va ? 'se mueve' : 'no se mueve'}${tapado ? `, tapado por ${tapado}` : ''}`;
    },
    pin: (a) => {
      const [n, m] = matriz(a[0]); let b, f, c;
      for (let i = 0; i < 60 && !b; i++) { f = (Math.floor(a[1] * 63) + i * 7) % 63; c = (Math.floor(a[2] * 67) + i * 11) % 67; b = m.getPinElement(f, c); if (b?.disabled || b?.classList.contains('hidden') || b?.classList.contains('active')) b = null; }
      b?.click(); return b ? `${n} ${f}:${c}` : 'no hay sitio';
    },
    quita: (a) => { const [n, m] = matriz(a[0]), p = elige(m.pinesPuestos(), a[1]); if (p) m.getPinElement(p[0], p[1]).click(); return p ? `${n} ${p[0]}:${p[1]}` : 'no hay'; },
    color: (a) => { const [n, m] = matriz(a[0]), p = elige(m.pinesPuestos(), a[1]), color = elige(COLORES, a[2]); if (p) m._setPinColor(p[0], p[1], color, m.getPinElement(p[0], p[1])); return p ? `${n} ${p[0]}:${p[1]} ${p[2]} → ${color}` : 'no hay'; },
    deshace: (a) => { const n = 1 + Math.floor(a[0] * 4); for (let i = 0; i < n; i++) avisa('synth:undo'); return `${n} veces`; },
    rehace: (a) => { const n = 1 + Math.floor(a[0] * 4); for (let i = 0; i < n; i++) avisa('synth:redo'); return `${n} veces`; },
    tecla: async (a) => {
      const keyboardId = a[1] < 0.5 ? 'keyboard-upper' : 'keyboard-lower', note = 36 + Math.floor(a[0] * 60), da = (type, n) => avisa('synth:keyboardMIDI', { keyboardId, type, note: n, velocity: type === 'noteon' ? 1 + Math.floor(a[2] * 126) : 0 });
      da('noteon', note); await espera(60 * a[3]); if (a[2] > 0.5) da('noteon', note + 4); da('noteoff', note); if (a[2] > 0.5) da('noteoff', note + 4); return `${keyboardId} ${note}`;
    },
    secuencia: async (a) => { const b = elige([...document.querySelectorAll('[data-button-name]')], a[0]); b?.click(); await espera(200 * a[1]); return b?.dataset.buttonName; },
    reinicia: (a) => {
      const paneles = ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'panel-5', 'panel-6', 'panel-7', 'panel-output', 'panel-keyboards'], panelId = elige(paneles, a[0]);
      if (a[2] < 0.5) { avisa('synth:resetContext', { level: 'panel', panelId }); return panelId; }
      const m = elige(paneles.flatMap(p => app._getModulesForPanel(p)), a[1]); avisa('synth:resetContext', { level: 'module', moduleId: m.id }); return `módulo ${m.id}`;
    },
    ventana: async (a) => { const x = elige([...document.querySelectorAll('.pip-menu__item[data-panel-id]')], a[0]); x?.click(); await espera(500); return x?.dataset.panelId; },
    ajustes: async (a) => { const que = a[0] < 0.6 ? 'synth:toggleSettings' : 'synth:togglePatches'; avisa(que); await espera(400); avisa(que); await espera(300); return que; },
    sonido: async (a) => { const id = elige(a[2] < 0 ? SOLOS : IDS, a[0]); avisa('synth:sonidos', { id }); await espera(400 + 2000 * a[1]); return id; },
    guarda: async () => {
      await quieto(); tocado(); if (guardado) await deletePatch(guardado.id); const estado = await app.patchBrowser.onSave();
      guardado = { estado: JSON.parse(JSON.stringify(estado)), id: await savePatch({ name: 'mono', ...estado }) }; return `patch ${guardado.id}`;
    },
    recupera: async () => {
      if (!guardado) await HACER.guarda(); await app.patchBrowser.onLoad(await loadPatch(guardado.id)); await quieto();
      fallosDe.push(...compara('recuperar un patch no lo deja igual', guardado.estado, lee(true))); return `patch ${guardado.id}`;
    },
    fabrica: async () => { avisa('synth:resetToDefaults'); await espera(500); return ''; }
  };
  let fallosDe = [];

  const quien = (e) => (e ? `${e.tagName.toLowerCase()}#${e.id}.${String(e.className?.baseVal ?? e.className).split(' ').slice(0, 2).join('.')}` : 'nada');
  const quietoElSitio = async (el) => { let antes, igual = 0; for (let i = 0; i < 90 && igual < 4; i++) { await new Promise(r => requestAnimationFrame(r)); const r = el.getBoundingClientRect(), d = `${r.x.toFixed(1)} ${r.y.toFixed(1)} ${r.width.toFixed(1)}`; igual = d === antes ? igual + 1 : 0; antes = d; } };
  // Lo que le llega a la página durante un gesto: si el mando no se mueve, dice hasta dónde llegó el ratón y quién lo cortó
  const sucesos = [];
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture', 'dragstart', 'selectstart', 'contextmenu', 'blur'])
    addEventListener(t, (e) => { if (gesto && sucesos.length < 40) sucesos.push(`${Math.round(performance.now() - gesto.t0)} ms ${t} ${e.target?.tagName ? quien(e.target) : 'página'}${e.clientY === undefined ? '' : ` ${Math.round(e.clientX)},${Math.round(e.clientY)} b${e.buttons}`}`); }, true);
  /** Va al panel de un mando, como quien se acerca, y dice por dónde ha de pasar el ratón. */
  M.apuntar = async ({ que, a }) => {
    const con = claves.filter(k => mandos.get(k).el()), k = elige(con, a[0]), m = mandos.get(k), el = m.el(), de = m.leer(), e = escalas.get(k), panel = el.closest('.panel')?.id, puntos = [];
    const giro = que === 'arrastra' && (/\/[xy]$/.test(k) || typeof de === 'number' && e && !pasos.has(k) && !k.endsWith('retrigger')), aLoLargoDeX = /\/x$/.test(k);
    // Nunca contra el tope: que un mando no pase de ahí no dice nada
    const arriba = giro && (de >= e[1] - (e[1] - e[0]) * 0.02 ? false : de <= e[0] + (e[1] - e[0]) * 0.02 ? true : a[1] < 0.5), CORTO = 20;
    // Ni fuera de la página: a Firefox, llevado por un guion, no le llega entonces que se ha soltado el botón, y el mando se queda cogido
    const cabe = ([x, y]) => (aLoLargoDeX ? (arriba ? innerWidth - x : x) : arriba ? y : innerHeight - y) - 3;
    let sitio, tapado;
    for (let intento = 0; intento < 2; intento++) {
      if (intento) { document.querySelectorAll('.pip-close, .invitacion__cerrar').forEach(b => b.click()); closeKeyboard(); }   // lo que estorba, se cierra
      if (panel && (intento || window.__synthGetFocusedPanel() !== panel)) window.__synthAnimateToPanel(panel, 120);
      await espera(150); await quietoElSitio(el);
      const r = el.getBoundingClientRect(), desliza = el.querySelector('input[type=range]'), x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (desliza) {
        const s = desliza.getBoundingClientRect(), alto = parseFloat(getComputedStyle(desliza).getPropertyValue('--oc-fader-cap-h')) || 0;
        sitio = [s.x + s.width / 2, faderThumbCenterY(s, desliza.offsetHeight, alto, (desliza.value - desliza.min) / (desliza.max - desliza.min))];
      } else sitio = pasos.has(k) && !k.startsWith('joystick') ? [x + Math.sin(a[1] * 6.283) * r.width * 0.3, y - Math.cos(a[1] * 6.283) * r.width * 0.3] : [x, y];
      const encima = document.elementFromPoint(...sitio); tapado = encima && el.contains(encima) ? null : quien(encima);
      if (!tapado && giro && cabe(sitio) < CORTO) tapado = 'el borde de la página';
      if (!tapado) break;
    }
    const [x, y] = sitio;
    let debe = !pasos.has(k), como = 'un clic';
    if (que === 'rueda') { como = `rueda${a[3] < 0.5 ? ' con Ctrl' : ''} ${a[1] < 0.5 ? 'arriba' : 'abajo'}`; debe = false; }
    else if (giro) {
      const largo = Math.min(CORTO + a[2] * 130, Math.max(CORTO, cabe(sitio)));
      for (let i = 1; i <= 5; i++) puntos.push([x + (aLoLargoDeX ? (arriba ? 1 : -1) * largo * i / 5 : 0), y + (aLoLargoDeX ? 0 : (arriba ? -1 : 1) * largo * i / 5)]);
      como = `arrastrado ${Math.round(largo)} px hacia ${arriba ? 'arriba' : 'abajo'}`;
    }
    sucesos.length = 0; gesto = { t0: performance.now(), k, m, de, debe, tapado, como, vista: el.getBoundingClientRect() };
    return { x, y, puntos, tapado, ctrl: a[3] < 0.5, rueda: a[1] < 0.5 ? -100 : 100, veces: 1 + Math.floor(a[2] * 6) };
  };

  M.hacer = async ({ que, a, deprisa }) => {
    fallosDe = []; let detalle;
    try { detalle = await HACER[que](a); } catch (e) { fallosDe.push({ clase: `${que} lanza: ${e.message.replace(/\d+/g, '#').slice(0, 90)}`, detalle: e.stack }); }
    if (!deprisa) { fallosDe.push(...await quieto()); await espera(15); }
    const o = oir(); M.oidas++; if (M.ahora > 0.001) M.suenan++;
    return { detalle: detalle ?? '', fallos: [...fallosDe, ...o, ...nuevos()] };
  };

  /** Deshacer todo y rehacer todo: cada paso ha de dejar lo que dice su foto, y al final lo mismo que había. */
  M.revisar = async () => {
    const r = [...await quieto()]; document.querySelector('[data-button-name=stop]')?.click(); await espera(300); tocado(); await quieto();
    const ini = lee(), n = H.undoCount;
    for (const que of ['undo', 'redo']) for (let i = 0; i < n && !r.length; i++) {
      if (!H[que]()) { r.push({ clase: `${que} no quiere`, detalle: `en el paso ${i} de ${n}` }); break; }
      r.push(...await quieto()); await espera(4); r.push(...compara(`${que} no deja lo que dice su foto`, JSON.parse(H._currentSnapshot), lee(), `paso ${i + 1} de ${n}: `), ...pines());
    }
    // Sin rehacer más de lo que se ha deshecho aquí: puede quedar algo por rehacer de antes, y no es de esta prueba
    r.push(...await quieto());
    r.push(...compara('deshacer y rehacer todo no lo deja igual', ini, lee()), ...pines(), ...oir(), ...nuevos());
    return r;
  };

  /** Romper algo adrede, para comprobar que el mono lo ve. Solo en esta página. */
  M.sabotear = (que) => {
    const SABOTAJES = {
      // Reiniciar algo deja un error en la consola
      consola: () => document.addEventListener('synth:resetContext', () => console.error('SABOTAJE: un error en la consola')),
      // Una nota del teclado mete un NaN en lo que va a la salida
      nan: () => document.addEventListener('synth:keyboardMIDI', () => { for (const { de } of V.oidos) if (de.numberOfInputs && de.context.state !== 'closed') { const b = new AudioBuffer({ length: 128, sampleRate: de.context.sampleRate }); b.getChannelData(0).fill(NaN); const s = new AudioBufferSourceNode(de.context, { buffer: b, loop: true }); s.connect(de); s.start(); } }),
      // Deshacer no devuelve el nivel del seno a los osciladores
      deshacer: () => { for (const ui of Object.values(app._oscillatorUIs)) { const mando = ui.knobs[2], real = mando.setValue; mando.setValue = function (...x) { if (!H.isApplying) real.apply(this, x); }; } },
      // El mando gira, y su valor no
      gesto: () => document.addEventListener('pointermove', (e) => e.stopImmediatePropagation(), true)
    };
    if (!SABOTAJES[que]) throw new Error(`sabotaje desconocido: ${que}. Hay ${Object.keys(SABOTAJES).join(', ')}`); SABOTAJES[que]();
  };

  M.alFinal = async () => {
    const r = []; guardado = null; await HACER.guarda();
    fallosDe = []; await M.deFabrica(); await HACER.recupera(); r.push(...fallosDe, ...pines());
    // Cada worklet por separado, aunque no llegue a la salida: uno con NaN dentro se queda así para siempre
    const ctx = app.engine.audioCtx, oidos = V.worklets.map(w => w.deref()).filter(w => w && w.context === ctx).flatMap(w => Array.from({ length: w.numberOfOutputs }, (_, s) => { const o = new AnalyserNode(ctx, { fftSize: 2048 }); w.connect(o, s); return { w, s, o }; }));
    await espera(600); const d = new Float32Array(2048);
    for (const { w, s, o } of oidos) { o.getFloatTimeDomainData(d); const mal = d.find(x => !Number.isFinite(x)); if (mal !== undefined) r.push({ clase: `worklet con ${mal}: ${w.__nombre}`, detalle: `salida ${s}` }); w.disconnect(o, s); }
    await M.deFabrica();
    // De fábrica no suena nada: lo que siga ahí a los pocos segundos no va a bajar
    for (let i = 0; i < 20; i++) { oir(); if (M.ahora < 0.001) break; await espera(500); }
    r.push(...oir()); if (M.ahora > 0.01) r.push({ clase: 'de fábrica, y sigue sonando', detalle: V.oidos.map(({ de, datos }) => `${de.__nombre ?? de.constructor.name}: de ${Math.min(...datos.subarray(0, 9000)).toFixed(4)} a ${Math.max(...datos.subarray(0, 9000)).toFixed(4)}, reloj ${de.context.currentTime.toFixed(1)} ${de.context.state}`).join(' | ') });
    r.push(...compara('de fábrica no es de fábrica', app._estadoDeFabrica, lee()), ...pines(), ...nuevos());
    return r;
  };
}
