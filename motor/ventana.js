// La ventana de la aplicación de escritorio con el motor en C++ (electron/motor.cjs): pone el contexto de mentira en el sitio del navegador antes que nada de
// la web, y une sus dos cabos con el programa. Va como texto detrás de contexto.js. Deja window.__motor, para mirar desde la consola:
//   await __motor.cuentas()    los huecos, el gasto y la espera (nativo/LEEME.md);  __motor.faltan, los módulos sin hacer que deberían oírse

/** @param {Object} api - lo de electron/preload.cjs: lo que ha dicho el programa al abrir ({ hz, bloque, bloques, canales } o { error }), mandar, alDecir y alCaer */
export function VENTANA(CONTEXTO, api) {
  const { hz = 48000, bloque = 256, bloques = 2, canales = 2 } = api;
  let b = 0, esperan = [], abriendo = false, guardado = null; const contestan = []; const M = window.__motor = { faltan: [], caido: null };

  const cartel = (id, texto, fondo) => {
    const c = document.getElementById(id) ?? document.body.appendChild(document.createElement('div'));
    c.id = id; c.setAttribute('role', 'alert'); c.textContent = texto;
    c.style.cssText = `position:fixed;top:0;left:0;right:0;z-index:2147483647;padding:12px 16px;background:${fondo};color:#fff;font:15px sans-serif;text-align:center`;
    return c;
  };
  // Algo que no ha podido ser, y el motor sigue: se quita solo
  let quitar = null;
  const letrero = (texto) => { clearTimeout(quitar); const c = cartel('motor-aviso', `${texto}.`, '#7a4b00'); quitar = setTimeout(() => c.remove(), 12000); };
  // Sin motor no suena nada, y se dice y se queda puesto. No se vuelve al del navegador: quien ha pedido este creería que oye este
  const caer = (motivo) => {
    M.caido = motivo; console.error('[Motor]', motivo);
    const pon = () => cartel('motor-caido', `El motor de sonido nuevo no está en marcha, y no suena nada: ${motivo}. Hay que cerrar la aplicación y volver a abrirla.`, '#8b1a1a');
    if (document.body) pon(); else document.addEventListener('DOMContentLoaded', pon);
    for (const { mal } of esperan.splice(0)) mal(new Error(motivo));
  };

  // La hora es la última que ha dicho el programa. No va hacia atrás: el lector lo rechazaría
  const c = M.contexto = CONTEXTO({
    hora: () => b * 128 / hz, frecuencia: hz, canales, latencia: bloque / hz, hastaSonar: bloque * bloques / hz,
    mandar: (l) => {
      if (M.caido) return;
      // Camino de las dieciséis, el destino sigue siendo el de dos hasta que esté todo
      if (abriendo && (l = l.filter(x => !x.startsWith('v 0 '))).length < 2) return;
      // Con el sonido abajo, nada puede subirlo antes de tiempo: va todo en una tanda, con un solo «@»
      if (guardado) { guardado.push(...(guardado.length ? l.slice(1) : l)); if (abriendo) return; l = guardado; guardado = null; }
      api.mandar(`${l.join('\n')}\n! ya\n`);
    }
  });
  M.cuentas = () => (M.caido ? Promise.reject(new Error(M.caido)) : new Promise((bien, mal) => { esperan.push({ bien, mal }); api.mandar('! cuentas\n'); }));
  api.alDecir((dichos) => {
    for (const d of dichos) {
      if (d.hora !== undefined) b = Math.max(b, d.hora);
      else if (d.id !== undefined) { const { id, ...datos } = d; c.aviso(id, datos); }
      else if (d.faltan) { M.faltan = d.faltan; console.warn(`[Motor] Sin hacer todavía, y callan: ${d.faltan.join(', ')}`); }
      else if (d.letrero) letrero(d.letrero);
      else if (d.aviso) console.warn('[Motor]', d.aviso);
      else if (d.tomas !== undefined) contestan.shift()?.(d.tomas);
      else if (d.cuentas) esperan.shift()?.bien(d.cuentas);
    }
  });
  api.alCaer(caer);
  if (api.error) caer(api.error);

  // Las dieciséis salidas (src/assets/js/multicanal.js, que no sabe nada de esto). La web busca dos tarjetas, pone el contexto en una, abre otro para la
  // segunda y los une con «cruce». Aquí las tarjetas son de mentira, las dieciséis van por el mismo programa y «cruce» es una ganancia de dieciséis canales.
  // Lo último que la web espera antes de montarlo es el módulo de la segunda: ahí se le piden al programa, y si dice que no, la web vuelve a estéreo y avisa
  const CANALES = 'synthigme-motor-canales', MEZCLAS = 'synthigme-motor-mezclas', PLAZO = 3000;
  const tomas = () => new Promise((bien, mal) => {
    const plazo = setTimeout(() => mal(new Error('el programa de sonido no contesta')), PLAZO);
    contestan.push((si) => { clearTimeout(plazo); bien(si); });   // en orden: la que llegue tarde no es la de la siguiente
  });
  const abrirTomas = async () => {
    if (M.caido) throw new Error(M.caido);
    c.vaciar(); guardado = [];
    const dicho = tomas(); api.mandar('! tomas si\n');            // sin «! ya»: callado hasta que llegue lo que se monta
    try { if (!await dicho) throw new Error('el programa de sonido no puede abrir las dieciséis salidas'); }
    catch (e) { api.mandar('! tomas no\n! ya\n'); contestan.push(() => {}); dejar(); throw e; }
  };
  /** Ya no se va a las dieciséis: lo guardado, fuera */
  const dejar = () => { abriendo = false; const l = guardado; guardado = null; if (l?.length) api.mandar(`${l.join('\n')}\n! ya\n`); };
  // En estéreo, la web tiene que ver lo mismo que sin las dieciséis: su latencia, sus tarjetas y nada con que cambiarlas. Que se quieren lo dice lo guardado, que
  // Ajustes escribe antes de llamar a quien las pone. Y se siguen dando por puestas hasta que se ha vuelto a la tarjeta, que es lo último que hace la web
  let dado = false, puestas = false, fallado = false;
  const elegidas = () => localStorage.getItem('synthigme-output-mode') === 'multichannel';
  const activo = () => { if (fallado) return false; if (dado && elegidas()) puestas = true; return puestas || elegidas(); };
  const irA = async ({ destination }, id) => {
    if (id === CANALES) { c.vaciar(); abriendo = true;   // lo de antes, con su destino
      destination.maxChannelCount = 8; return; }
    // De vuelta, cualquiera es la del sistema: en estéreo no se ha podido elegir otra
    if (!elegidas()) puestas = false;
    else if (id !== '') throw new DOMException('el motor suena por la tarjeta del sistema', 'NotFoundError');
    destination.maxChannelCount = canales;
  };
  class Muda extends EventTarget { port = { postMessage() {} }; connect() {} disconnect() {} }
  class Otro extends EventTarget {
    state = 'suspended'; sampleRate = hz; destination = { maxChannelCount: 8 }; audioWorklet = { addModule: abrirTomas };
    async resume() { this.state = 'running'; } async suspend() { this.state = 'suspended'; }
    async close() { this.state = 'closed'; if (abriendo) dejar(); }
  }
  const cruce = (ctx) => {
    const { destination } = ctx, dieciseis = { channelCount: 16, channelCountMode: 'explicit', channelInterpretation: 'discrete' };
    abriendo = false; destination.channelCount = 16; destination.channelInterpretation = 'discrete';
    const sale = new c.clases.GainNode(ctx, dieciseis);
    sale.port = { postMessage: () => {                            // «parar»: lo que la web deshace va detrás, en la misma tanda
      c.orden('! tomas no'); destination.maxChannelCount = canales;
      tomas().then((si) => { if (si) throw new Error('siguen puestas'); }).catch((e) => console.error('[Motor] Al volver a estéreo:', e.message));
    } };
    return sale;
  };
  if (api.tomas) Object.defineProperty(window.multicanalAPI, 'activo', { configurable: true, enumerable: true, get: activo, set: (si) => { fallado = !si; } });
  if (api.tomas && globalThis.navigator?.mediaDevices) {
    const { mediaDevices } = navigator, lista = mediaDevices.enumerateDevices.bind(mediaDevices);
    const nuestras = [[CANALES, 'SynthiGME Out 1-8'], [MEZCLAS, 'SynthiGME Pan+Send']].map(([deviceId, label]) => ({ kind: 'audiooutput', deviceId, label, groupId: 'synthigme' }));
    mediaDevices.enumerateDevices = async () => { const van = activo(), suyas = await lista(); return van ? [...suyas, ...nuestras] : suyas; };
  }

  // El del Synthi es el nuestro, y es el que se pide con su colchón y nada más (core/engine.js). El de la prueba de latencia, que llega después, el de las
  // entradas multicanal y el del huevo de Pascua, el del navegador; y las piezas, según de qué contexto sean
  const suyas = Object.fromEntries(Object.keys(c.clases).map(k => [k, window[k]])), { AudioContext } = c.clases;
  c.poner(window);
  const abrir = { construct(C, [o = {}]) {
    if (api.tomas && o.sinkId === MEZCLAS) return new Otro();
    if (dado || !('latencyHint' in o) || 'sinkId' in o || 'sampleRate' in o) return new suyas.AudioContext(o);
    dado = true; const ctx = new C(o), pon = (id) => irA(ctx, id);
    if (api.tomas) Object.defineProperty(ctx, 'setSinkId', { configurable: true, get: () => (activo() || puestas ? pon : undefined) });
    return ctx;
  } };
  const segunCual = (k) => ({ construct(C, a) {
    if (k === 'AudioWorkletNode' && a[0] instanceof Otro) return new Muda();
    if (k === 'AudioWorkletNode' && a[1] === 'cruce-sale' && a[0] instanceof AudioContext) return cruce(a[0]);
    return a[0] instanceof AudioContext || !suyas[k] ? new C(...a) : new suyas[k](...a);
  } });
  window.AudioContext = window.webkitAudioContext = new Proxy(AudioContext, abrir);
  for (const k of Object.keys(c.clases)) if (/Node$|^AudioBuffer$|^PeriodicWave$/.test(k) && k !== 'AudioNode') window[k] = new Proxy(c.clases[k], segunCual(k));
}
